import { TABLE } from './layout'

/**
 * The small pleasures on foot, one item at a time like a game's weapon wheel:
 * a whiskey in the left hand, or a bottle, cigarette, vape cart or bong in
 * the right. The item wheel (itemwheel.ts, Tab) only equips: choosing a slot
 * takes that item, choosing the equipped one again puts it away, and nothing
 * is used. Mouse 1 uses what is equipped (a sip, a pour, a light, then a
 * draw); Q uses the item in the left hand (the whiskey) and E the one in the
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
  | 'ashfall'
  | 'flick'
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
}

export const SIP_COST = 0.16
const ASH_FALL = 1
const TABLE_REACH = 3.2

type Spec = { drag: number; cost: number; burn: number; ash: number; butt: number; light: number }
/** Seconds per draw, how much a draw burns, how fast it burns by itself, ash per unit burnt, where the butt is, seconds to light. */
export const SMOKES: Record<Smoke, Spec> = {
  cigarette: { drag: 5, cost: 0.13, burn: 0.004, ash: 2.3, butt: 0.2, light: 1.5 },
  cigar: { drag: 6.6, cost: 0.075, burn: 0.0022, ash: 4.2, butt: 0.16, light: 2.5 },
  vape: { drag: 4.2, cost: 0, burn: 0, ash: 0, butt: 0, light: 0.6 },
  bong: { drag: 5.6, cost: 0, burn: 0, ash: 0, butt: 0, light: 1.6 },
}
/** The cart and the bong never burn down. */
const gadget = (s: Smoke | null) => s === 'vape' || s === 'bong'
const SECONDS = { sip: 2.9, toss: 0.95, pour: 3.4 }
/** Seconds for a sip, and for a draw on a cigarette (a cigar or vape: actSeconds). */
export const SIP_S = SECONDS.sip
export const DRAG_S = SMOKES.cigarette.drag

export const actSeconds = (a: Act, s: Smoke | null): number => {
  if (a === 'drag') return SMOKES[s ?? 'cigarette'].drag
  if (a === 'light') return SMOKES[s ?? 'cigarette'].light
  return a === 'none' ? 1 : SECONDS[a]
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

export function handReset() {
  Object.assign(HAND, { equipped: null, glass: false, level: 1, shown: 1, smoke: null, len: 1, ash: 0, lit: false, released: false, act: 'none', t: 0, from: 1 })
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
  const k = SMOKES[s ?? 'cigarette']
  if (a === 'sip') {
    if (cross(0.12)) beat('clink', 0.35)
    if (cross(0.3)) beat('ice')
    if (cross(0.36)) beat('sip')
    if (cross(0.46)) HAND.level = Math.max(0, HAND.level - SIP_COST)
    if (cross(0.6)) beat('swallow')
    if (cross(0.74)) beat('swallow', 0.6)
  } else if (a === 'drag') {
    if (cross(0.17)) beat('inhale', d * 0.2)
    if (cross(0.37) && s && !gadget(s)) {
      HAND.len = Math.max(k.butt, HAND.len - k.cost)
      // The ash grows with the draw; it drops once the smoke is lowered again (handStep), not at the lips.
      HAND.ash += k.cost * k.ash
    }
    if (cross(0.5)) beat('exhale', d * 0.3)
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
  if (HAND.act !== 'none') {
    const d = actSeconds(HAND.act, HAND.smoke)
    const p0 = HAND.t / d
    HAND.t += dt
    const p1 = Math.min(1, HAND.t / d)
    fire(HAND.act, p0, p1, d)
    if (HAND.t >= d) {
      if (HAND.act === 'drag' && HAND.ash >= ASH_FALL) dropAsh()
      if (HAND.act === 'pour') HAND.level = 1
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
  Object.assign(HAND, { equipped: null, glass: false, smoke: null, len: 1, ash: 0, lit: false, released: false, act: 'none', t: 0 })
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
  return true
}

function nope(): false {
  beat('nope')
  return false
}

/** Mouse 1, or Q or E for the hand holding it: use what is equipped. A sip or a pour, a light and then a draw, a burnt butt flicked away. */
export function activate(): boolean {
  if (HAND.act !== 'none' || !HAND.equipped) return false
  if (HAND.equipped === 'whiskey') return drink()
  if (HAND.equipped === 'bottle') return pour()
  return puff(HAND.equipped)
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
