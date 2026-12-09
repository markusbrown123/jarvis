import { TABLE } from './layout'
import { HIGH_MIN_DRAW, registerHit } from './high'

/**
 * The small pleasures on foot, one item at a time like a game's weapon wheel:
 * a whiskey in the left hand, or a bottle, cigarette, vape cart or bong in
 * the right. The item wheel (itemwheel.ts, Tab) only equips: choosing a slot
 * takes that item, choosing the equipped one again puts it away, and nothing
 * is used. Mouse 1 uses what is equipped (a sip, a pour, a light, then a
 * draw, held as long as you like: SMOKES); Q uses the item in the left hand (the whiskey) and E the one in the
 * right (bottle, smoke, cart, bong), and neither ever takes an item out. The
 * bar table only refills the glass. No text anywhere: the hand is the whole display. Pure state and its
 * rules, with a few "beats" (a sip, a flame, a breath out) that the sound and
 * the particles listen for. balcony.tsx draws it, walk.tsx offers it.
 */

export type Smoke = 'cigarette' | 'cigar' | 'vape' | 'bong'
export type ItemId = Smoke | 'whiskey' | 'bottle'
export type Act = 'none' | 'sip' | 'drag' | 'toss' | 'pour' | 'light'
export type Beat =
  | 'sip'
  | 'swallow'
  | 'clink'
  | 'ice'
  | 'pourStart'
  | 'pourEnd'
  | 'cut'
  | 'lighter'
  | 'lit'
  | 'inhale'
  | 'exhale'
  | 'pull'
  | 'hold'
  | 'breathOut'
  | 'cough'
  | 'ashfall'
  | 'flick'
  | 'tap'
  | 'stub'
  | 'toss'
  | 'tick'
  | 'open'
  | 'close'
  | 'nope'

export const HAND = {
  /** The one item taken from the wheel (or by Q and E), if any. */
  equipped: null as ItemId | null,
  glass: false,
  /** What is in the glass (0..1); `shown` is what the eye sees, easing after it. */
  level: 1,
  shown: 1,
  smoke: null as Smoke | null,
  /** How much of it is left (1 new); ash is the grey column on its end (1 falls off). */
  len: 1,
  ash: 0,
  lit: false,
  /** The butt has left the fingers (mid-flick). */
  released: false,
  act: 'none' as Act,
  t: 0,
  from: 1,
  /** The use button (Mouse 1, or the hand's Q/E) is held down. */
  hold: false,
  /** A draw's stage: raising it to the lips, drawing while held, (the bong: holding the breath), lowering it and breathing out. */
  phase: 'up' as 'up' | 'draw' | 'hold' | 'down',
  /** Seconds drawn in this draw (the breath out is sized by it). */
  drawn: 0,
}

export const SIP_COST = 0.16
const ASH_FALL = 1
const TABLE_REACH = 3.2

type Spec = { up: number; cap: number; cost: number; burn: number; ash: number; butt: number; light: number }
/**
 * Drawing is held, GTA style: hold the use button and it is raised to the lips (`up` s) and drawn for as
 * long as you hold, up to `cap` s, when you cough it out; let go and it comes down while you breathe out,
 * a breath as big as the draw was long. Short taps are small puffs, one long hold a big hit. `cost` is how
 * much burns per second drawn, `burn` how fast it burns by itself, `ash` ash per unit burnt, `butt` where
 * the butt is, `light` seconds to light.
 */
export const SMOKES: Record<Smoke, Spec> = {
  cigarette: { up: 0.38, cap: 3.2, cost: 0.06, burn: 0.004, ash: 2.3, butt: 0.2, light: 1.5 },
  cigar: { up: 0.45, cap: 4, cost: 0.03, burn: 0.0022, ash: 4.2, butt: 0.16, light: 2.5 },
  vape: { up: 0.32, cap: 3.5, cost: 0, burn: 0, ash: 0, butt: 0, light: 0.6 },
  bong: { up: 0.5, cap: 5, cost: 0, burn: 0, ash: 0, butt: 0, light: 1.6 },
}
/** The shortest draw a tap gives, and the breath out: its length for a draw of `drawn` s. */
const MIN_DRAW = 0.3
const downSeconds = (drawn: number, s: Smoke | null = null) => (s === 'bong' && drawn < SMOKES.bong.cap ? bongOutSeconds(drawn) : 0.7 + 0.55 * drawn)
/** The bong's hit is its own moment: a breath held (the bong comes down and the head starts to tilt back), then a long, slow breath out; held to the limit it is coughed out as before. */
const holdSeconds = (drawn: number) => 0.7 + 0.22 * Math.min(drawn, 4)
const bongOutSeconds = (drawn: number) => 2.6 + 0.7 * Math.min(drawn, 4)
/** Seconds the bong takes to come down from the lips in the hold. */
const LOWER_S = 0.5
/** Seconds between the inhale sounds while a draw is held. */
const INHALE_EVERY = 0.7
/** The cart and the bong never burn down. */
const gadget = (s: Smoke | null) => s === 'vape' || s === 'bong'
const SECONDS = { sip: 2.9, toss: 0.95, pour: 3.4 }
/** Seconds for a sip. */
export const SIP_S = SECONDS.sip

/** Seconds an action takes; a draw has no fixed length (handStep runs it by phase). */
export const actSeconds = (a: Act, s: Smoke | null): number => {
  if (a === 'drag') return Infinity
  if (a === 'light') return SMOKES[s ?? 'cigarette'].light
  return a === 'none' ? 1 : SECONDS[a]
}

/**
 * Where a draw is, for drawing it (balcony.tsx): `lift` 0 at rest .. 1 at the lips; `pull` 1 while drawing
 * (the ember, the bubbles); `fill` the bong's chamber, 0..1 filling as you hold, 1..1.45 clearing as you
 * breathe out; `out` how hard the breath out is right now, 0..1; `amount` the draw's size, 0..1 of the cap;
 * `tilt` 0..1 how far the head is tipped back (only the bong's hit: it starts in the hold, peaks as the breath goes out).
 */
export function dragView() {
  const v = { lift: 0, pull: 0, fill: 0, out: 0, amount: 0, tilt: 0 }
  if (HAND.act !== 'drag') return v
  const k = SMOKES[HAND.smoke ?? 'cigarette']
  v.amount = Math.min(1, HAND.drawn / k.cap)
  if (HAND.phase === 'up') v.lift = ease(clamp01(HAND.t / k.up))
  else if (HAND.phase === 'draw') {
    v.lift = 1
    v.pull = 1
    v.fill = v.amount
  } else if (HAND.phase === 'hold') {
    // The chamber stays full while the bong comes down and the head starts to go back.
    v.lift = 1 - ease(clamp01(HAND.t / LOWER_S))
    v.fill = 1
    v.tilt = 0.45 * ease(clamp01(HAND.t / holdSeconds(HAND.drawn)))
  } else if (HAND.smoke === 'bong' && HAND.drawn < k.cap) {
    // A long, slow breath: it swells softly, thins over most of its length, and the head settles back at the end.
    const u = clamp01(HAND.t / downSeconds(HAND.drawn, 'bong'))
    v.fill = 1 + 0.45 * u
    v.out = (0.4 + 0.6 * v.amount) * ease(clamp01(u / 0.15)) * (1 - ease(clamp01((u - 0.3) / 0.65)))
    v.tilt = 0.45 + 0.55 * ease(clamp01(u / 0.25))
    v.tilt *= 1 - ease(clamp01((u - 0.6) / 0.4))
  } else {
    const u = clamp01(HAND.t / downSeconds(HAND.drawn, HAND.smoke))
    v.lift = 1 - ease(clamp01(u / 0.35))
    v.fill = 1 + 0.45 * u
    v.out = u < 0.85 ? (0.35 + 0.65 * v.amount) * (1 - u / 0.85) : 0
  }
  return v
}

type Ear = (b: Beat, v?: number) => void
const ears = new Set<Ear>()
export const onBeat = (fn: Ear): (() => void) => {
  ears.add(fn)
  return () => void ears.delete(fn)
}
export const beat = (b: Beat, v?: number) => {
  for (const f of ears) f(b, v)
}

export const atTable = (x: number, z: number) => Math.hypot(x - TABLE.x, z - TABLE.z) < TABLE_REACH
/** Where you last stood, for the keys. */
const at = { x: 0, z: 0 }

/**
 * The heavy glass ashtray on the bar table (balcony.tsx BarTable): the grey flecks tapped into it and the
 * stubs put out in it, newest last. It keeps them for the session.
 */
export const ASHTRAY = { flecks: 0, stubs: [] as ('cigarette' | 'cigar')[] }
const MAX_FLECKS = 24
const MAX_STUBS = 6

/** The bottle was taken up off the bar table to pour (barTable): when the pour ends it goes back and the glass stays in hand. */
let fromBar = false

export function handReset() {
  fromBar = false
  ASHTRAY.flecks = 0
  ASHTRAY.stubs = []
  Object.assign(HAND, { equipped: null, glass: false, level: 1, shown: 1, smoke: null, len: 1, ash: 0, lit: false, released: false, act: 'none', t: 0, from: 1, hold: false, phase: 'up', drawn: 0 })
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const ease = (v: number) => v * v * (3 - 2 * v)

function start(a: Act) {
  HAND.act = a
  HAND.t = 0
}

function dropAsh() {
  beat('ashfall', HAND.ash)
  HAND.ash = 0
}

/** Moments inside each action, by how far through it is (p0 → p1 this frame). */
function fire(a: Act, p0: number, p1: number, d: number) {
  const cross = (m: number) => p0 < m && p1 >= m
  const s = HAND.smoke
  if (a === 'sip') {
    if (cross(0.12)) beat('clink', 0.35)
    if (cross(0.3)) beat('ice')
    if (cross(0.36)) beat('sip')
    if (cross(0.46)) HAND.level = Math.max(0, HAND.level - SIP_COST)
    if (cross(0.6)) beat('swallow')
    if (cross(0.74)) beat('swallow', 0.6)
  } else if (a === 'toss') {
    if (cross(0.38)) {
      HAND.released = true
      beat('toss')
    }
  } else if (a === 'pour') {
    HAND.level = HAND.from + (1 - HAND.from) * ease(clamp01((p1 - 0.22) / 0.55))
    if (cross(0.2)) beat('pourStart', 0.58 * d)
    if (cross(0.8)) beat('pourEnd')
  } else if (a === 'light') {
    if (s === 'cigar') {
      if (cross(0.12)) beat('cut')
      if (cross(0.4)) beat('lighter')
      if (cross(0.62)) {
        HAND.lit = true
        beat('lit')
      }
    } else if (s === 'cigarette') {
      if (cross(0.2)) beat('lighter')
      if (cross(0.5)) {
        HAND.lit = true
        beat('lit')
      }
    } else {
      if (s === 'bong' && cross(0.1)) beat('lighter')
      if (cross(0.3)) {
        HAND.lit = true
        beat('lit')
      }
    }
  }
}

/** Advance whatever is happening. What is in hand stays there wherever you walk; walk.tsx putting it down is leaving walk mode (balcony.tsx HandProps). */
export function handStep(dt: number, x: number, z: number) {
  at.x = x
  at.z = z
  if (HAND.act === 'drag') drawStep(dt)
  else if (HAND.act !== 'none') {
    const d = actSeconds(HAND.act, HAND.smoke)
    const p0 = HAND.t / d
    HAND.t += dt
    const p1 = Math.min(1, HAND.t / d)
    fire(HAND.act, p0, p1, d)
    if (HAND.t >= d) {
      if (HAND.act === 'pour') {
        HAND.level = 1
        // Poured at the bar table: the bottle goes back on it and you are left holding the glass.
        if (fromBar && HAND.equipped === 'bottle') HAND.equipped = 'whiskey'
        fromBar = false
      }
      if (HAND.act === 'toss') Object.assign(HAND, { equipped: null, smoke: null, released: false, len: 1, ash: 0, lit: false })
      if (HAND.act === 'light') HAND.lit = true
      HAND.act = 'none'
      HAND.t = 0
    }
  }
  // It burns by itself, slowly, and the ash grows and falls.
  const s = HAND.smoke
  if (s && HAND.lit && !gadget(s) && !HAND.released) {
    const k = SMOKES[s]
    if (HAND.len > k.butt) {
      const b = Math.min(k.burn * dt, HAND.len - k.butt)
      HAND.len -= b
      HAND.ash += b * k.ash
      if (HAND.ash >= ASH_FALL && HAND.act === 'none') dropAsh()
    }
  }
}

/** A held draw: up to the lips, drawing (burning, ash growing) while held, then down with the breath out. */
function drawStep(dt: number) {
  const s = HAND.smoke ?? 'cigarette'
  const k = SMOKES[s]
  HAND.t += dt
  if (HAND.phase === 'up') {
    if (HAND.t >= k.up) {
      HAND.phase = 'draw'
      HAND.t = 0
      if (s === 'bong') beat('pull', 0)
      else beat('inhale', INHALE_EVERY)
    }
    return
  }
  if (HAND.phase === 'draw') {
    const before = HAND.drawn
    HAND.drawn += dt
    if (Math.floor(HAND.drawn / INHALE_EVERY) > Math.floor(before / INHALE_EVERY)) {
      // The bong's pull is water bubbling faster and louder the longer it goes; the rest breathe in.
      if (s === 'bong') beat('pull', HAND.drawn)
      else beat('inhale', INHALE_EVERY)
    }
    // It burns as you draw on it: length and ash go by the time drawn, not by the click.
    if (!gadget(s) && HAND.len > k.butt) {
      const b = Math.min(k.cost * dt, HAND.len - k.butt)
      HAND.len -= b
      HAND.ash += b * k.ash
    }
    const capped = HAND.drawn >= k.cap
    if (capped || (!HAND.hold && HAND.drawn >= MIN_DRAW) || (!gadget(s) && HAND.len <= k.butt)) {
      HAND.t = 0
      if (s === 'bong' && HAND.drawn >= HIGH_MIN_DRAW) registerHit()
      if (s === 'bong' && !capped) {
        HAND.phase = 'hold'
        beat('hold', holdSeconds(HAND.drawn))
        return
      }
      HAND.phase = 'down'
      if (capped) beat('cough', Math.min(1, HAND.drawn / k.cap))
      // Held to the limit, the bong is coughed out: no soft breath over the barks.
      if (s !== 'bong') beat('exhale', 0.6 + 0.7 * HAND.drawn)
    }
    return
  }
  if (HAND.phase === 'hold') {
    // A breath held: nothing is breathed out until it is let go.
    if (HAND.t >= holdSeconds(HAND.drawn)) {
      HAND.phase = 'down'
      HAND.t = 0
      beat('breathOut', downSeconds(HAND.drawn, 'bong'))
    }
    return
  }
  if (HAND.t >= downSeconds(HAND.drawn, s)) {
    if (HAND.ash >= ASH_FALL) dropAsh()
    HAND.act = 'none'
    HAND.t = 0
    HAND.drawn = 0
    HAND.phase = 'up'
  }
}

/** The use button is let go: a draw being held stops and is breathed out. */
export function releaseUse() {
  HAND.hold = false
}

/** The glass takes the level in the glass over a second or so, so a sip is seen going down and a pour coming up. */
export function easeShown(dt: number) {
  const rate = HAND.act === 'pour' ? 12 : 2.4
  HAND.shown += (HAND.level - HAND.shown) * Math.min(1, dt * rate)
  if (Math.abs(HAND.level - HAND.shown) < 0.0005) HAND.shown = HAND.level
}

const isSmoke = (id: ItemId | null): id is Smoke => id === 'cigarette' || id === 'cigar' || id === 'vape' || id === 'bong'
const buttOf = (s: Smoke) => !gadget(s) && HAND.len <= SMOKES[s].butt + 0.001

/** Puts away whatever is in hand, whatever it was doing. */
function holster() {
  fromBar = false
  Object.assign(HAND, { equipped: null, glass: false, smoke: null, len: 1, ash: 0, lit: false, released: false, act: 'none', t: 0, phase: 'up', drawn: 0 })
}

/** Takes an item into the hand (putting away what was there). It is only held: nothing is used. */
export function equip(id: ItemId) {
  holster()
  HAND.equipped = id
  if (isSmoke(id)) {
    HAND.smoke = id
    // A cart has no flame: it is ready to draw on as soon as it is in hand.
    if (id === 'vape') HAND.lit = true
  }
  else if (id === 'whiskey') {
    HAND.glass = true
    beat('clink', 0.6)
  }
}

export function unequip() {
  holster()
}

/** The wheel's choice: the item, or empty hands if it is the one already held. */
export function selectItem(id: ItemId) {
  if (HAND.equipped === id) unequip()
  else equip(id)
}

function drink(): boolean {
  if (HAND.level >= 0.04) {
    start('sip')
    return true
  }
  return atTable(at.x, at.z) ? pour() : nope()
}

function pour(): boolean {
  if (HAND.level > 0.97) return nope()
  if (!HAND.glass) {
    HAND.glass = true
    beat('clink', 0.6)
  }
  HAND.from = HAND.level
  start('pour')
  return true
}

function puff(s: Smoke): boolean {
  if (!HAND.lit) {
    start('light')
    return true
  }
  if (buttOf(s)) {
    start('toss')
    return true
  }
  start('drag')
  HAND.phase = 'up'
  HAND.drawn = 0
  return true
}

function nope(): false {
  beat('nope')
  return false
}

/** Mouse 1, or Q or E for the hand holding it: use what is equipped. A sip or a pour, a light and then a draw, a burnt butt flicked away. */
export function activate(): boolean {
  HAND.hold = true
  if (HAND.act !== 'none' || !HAND.equipped) return false
  if (HAND.equipped === 'whiskey') return drink()
  if (HAND.equipped === 'bottle') return pour()
  return puff(HAND.equipped)
}

/**
 * E (or a click) at the bar table, facing it (walk.tsx). With a lit cigarette or cigar in hand it is the
 * ashtray's: the ash column taps off into it, or, with no ash to tap or burnt to the butt, it is put out
 * there. With the whiskey in hand it is a sip (an empty glass is poured). Otherwise the Johnnie Walker is
 * taken up off the table and a glass poured; the bottle goes back and the glass stays in hand.
 */
export function barTable(): boolean {
  if (HAND.act !== 'none') return false
  const s = HAND.smoke
  if ((s === 'cigarette' || s === 'cigar') && HAND.lit && !HAND.released) {
    if (HAND.ash >= 0.08 && !buttOf(s)) {
      ASHTRAY.flecks = Math.min(MAX_FLECKS, ASHTRAY.flecks + Math.max(1, Math.round(HAND.ash * 4)))
      HAND.ash = 0
      beat('tap')
    } else {
      ASHTRAY.stubs = [...ASHTRAY.stubs, s].slice(-MAX_STUBS)
      ASHTRAY.flecks = Math.min(MAX_FLECKS, ASHTRAY.flecks + 2)
      holster()
      beat('stub')
    }
    return true
  }
  // An unlit one is not put down for the bottle: E lights it as anywhere else (walk.tsx).
  if (s === 'cigarette' || s === 'cigar') return false
  if (HAND.equipped === 'whiskey') return drink()
  // Not holding the glass: the one on the table, poured from empty.
  equip('bottle')
  HAND.level = 0
  HAND.shown = 0
  fromBar = true
  return pour()
}

/** The glass is held in the left hand; the bottle, the smokes, the cart and the bong in the right. */
export const handOf = (id: ItemId): 'left' | 'right' => (id === 'whiskey' ? 'left' : 'right')

/** Uses the equipped item only if it is in this hand. It never takes anything out: nothing equipped, or the other hand's item, does nothing. */
function fromHand(hand: 'left' | 'right'): boolean {
  if (HAND.act !== 'none' || !HAND.equipped || handOf(HAND.equipped) !== hand) return false
  return activate()
}

/** E: the right hand uses what it holds (the bottle, a smoke, the cart, the bong). Works anywhere on foot. */
export const itemE = () => fromHand('right')

/** Q: the left hand uses what it holds (the whiskey glass). Works anywhere on foot. */
export const itemQ = () => fromHand('left')

export { doorTarget } from './door'
