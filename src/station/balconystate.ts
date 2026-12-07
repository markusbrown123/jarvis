import { TABLE } from './layout'

/**
 * The small pleasures on foot: a whiskey in the left hand, and a cigarette,
 * vape cart or bong in the right. Chosen from the item wheel (itemwheel.ts,
 * Tab) or taken with the keys, anywhere you walk: E takes the whiskey and
 * sips, Q lights a cigarette and draws, R taps the ash. The bar table only
 * refills the glass. Pure state and its rules, with a few "beats" (a sip, a
 * flame, a breath out) that the sound and the particles listen for.
 * balcony.tsx draws it, walk.tsx offers it.
 */

export type Smoke = 'cigarette' | 'cigar' | 'vape' | 'bong'
export type ItemId = Smoke | 'whiskey' | 'bottle'
export type Act = 'none' | 'sip' | 'drag' | 'flick' | 'toss' | 'pour' | 'light'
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
  toast: '',
  toastT: 0,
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
const SECONDS = { sip: 2.9, flick: 0.6, toss: 0.95, pour: 3.4 }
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
  Object.assign(HAND, { glass: false, level: 1, shown: 1, smoke: null, len: 1, ash: 0, lit: false, released: false, act: 'none', t: 0, from: 1, toast: '', toastT: 0 })
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const ease = (v: number) => v * v * (3 - 2 * v)

function toast(text: string) {
  HAND.toast = text
  HAND.toastT = 2.4
  beat('nope')
}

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
      HAND.ash += k.cost * k.ash
      if (HAND.ash >= ASH_FALL) dropAsh()
      if (HAND.len <= k.butt) toast('Burnt down. R flicks the butt away')
    }
    if (cross(0.5)) beat('exhale', d * 0.3)
  } else if (a === 'flick') {
    if (cross(0.4)) {
      beat('flick')
      if (HAND.ash > 0.02) dropAsh()
    }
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
  HAND.toastT = Math.max(0, HAND.toastT - dt)
  if (HAND.act !== 'none') {
    const d = actSeconds(HAND.act, HAND.smoke)
    const p0 = HAND.t / d
    HAND.t += dt
    const p1 = Math.min(1, HAND.t / d)
    fire(HAND.act, p0, p1, d)
    if (HAND.t >= d) {
      if (HAND.act === 'pour') HAND.level = 1
      if (HAND.act === 'toss') Object.assign(HAND, { smoke: null, released: false, len: 1, ash: 0, lit: false })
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
      if (HAND.ash >= ASH_FALL) dropAsh()
    }
  }
}

/** The glass takes the level in the glass over a second or so, so a sip is seen going down and a pour coming up. */
export function easeShown(dt: number) {
  const rate = HAND.act === 'pour' ? 12 : 2.4
  HAND.shown += (HAND.level - HAND.shown) * Math.min(1, dt * rate)
  if (Math.abs(HAND.level - HAND.shown) < 0.0005) HAND.shown = HAND.level
}

export function sip(): boolean {
  if (HAND.act !== 'none') return false
  if (!HAND.glass) return pickItem('whiskey')
  if (HAND.level < 0.04) {
    toast(atTable(at.x, at.z) ? 'The glass is empty. E refills it' : 'The glass is empty. Refill it at the bar table')
    return false
  }
  start('sip')
  return true
}

export function draw(): boolean {
  if (HAND.act !== 'none' || !HAND.smoke) return false
  if (!HAND.lit) return false
  if (!gadget(HAND.smoke) && HAND.len <= SMOKES[HAND.smoke].butt + 0.001) {
    toast('Burnt down. R flicks the butt away')
    return false
  }
  start('drag')
  return true
}

/** R: tap the ash off, or flick away what is left. */
export function flick(): boolean {
  if (HAND.act !== 'none' || !HAND.smoke) return false
  if (gadget(HAND.smoke)) {
    toast('Nothing to flick on that')
    return false
  }
  if (HAND.len <= SMOKES[HAND.smoke].butt + 0.001) {
    start('toss')
    return true
  }
  if (HAND.ash > 0.04) {
    start('flick')
    return true
  }
  toast('No ash yet')
  return false
}

export function pickItem(id: ItemId): boolean {
  if (HAND.act !== 'none') {
    toast('One thing at a time')
    return false
  }
  if (id === 'cigarette' || id === 'cigar' || id === 'vape' || id === 'bong') {
    if (HAND.smoke === id) return draw()
    Object.assign(HAND, { smoke: id, len: 1, ash: 0, lit: false, released: false })
    start('light')
    return true
  }
  if (id === 'whiskey') {
    if (!HAND.glass) {
      HAND.glass = true
      beat('clink', 0.6)
      if (HAND.level < 0.05) toast('The glass is empty. Refill it at the bar table')
      return true
    }
    return sip()
  }
  if (HAND.level > 0.97) {
    if (HAND.glass) toast('The glass is full')
    else {
      HAND.glass = true
      beat('clink', 0.6)
      toast('The glass is full. E sips it')
    }
    return false
  }
  if (!HAND.glass) {
    HAND.glass = true
    beat('clink', 0.6)
  }
  HAND.from = HAND.level
  start('pour')
  return true
}

/** What each wheel slot says about itself right now. */
export function itemStatus(id: ItemId): string {
  if (id === 'whiskey') return HAND.glass ? (HAND.level < 0.04 ? 'Empty' : `In hand · ${Math.round(HAND.level * 100)}%`) : HAND.level < 0.04 ? 'Empty glass' : 'Take a glass'
  if (id === 'bottle') return HAND.level > 0.97 ? 'Glass is full' : 'Pour a measure'
  if (HAND.smoke !== id) return id === 'vape' ? 'Take a hit' : id === 'bong' ? 'Pack a bowl' : 'Light one'
  if (gadget(id)) return 'In hand'
  return HAND.len <= SMOKES[id].butt + 0.001 ? 'Burnt down' : `${Math.round(((HAND.len - SMOKES[id].butt) / (1 - SMOKES[id].butt)) * 100)}% left`
}

const buttOf = (s: Smoke) => !gadget(s) && HAND.len <= SMOKES[s].butt + 0.001

/** E: take the whiskey and sip it; at the bar table, refill an empty glass. Works anywhere on foot. */
export function itemE(): boolean {
  if (HAND.act !== 'none') return false
  if (!HAND.glass) {
    pickItem('whiskey')
    return HAND.level > 0.04 && sip()
  }
  if (HAND.level < 0.04 && atTable(at.x, at.z)) return pickItem('bottle')
  return sip()
}

/** Q: light a cigarette, then draw on whatever is lit (a burnt-down butt is flicked away). Works anywhere on foot. */
export function itemQ(): boolean {
  if (HAND.act !== 'none') return false
  if (!HAND.smoke) return pickItem('cigarette')
  if (!HAND.lit) return false
  return buttOf(HAND.smoke) ? flick() : draw()
}

/** The line of hints for the keys that work right now. `eTaken`: E is doing something else here (a screen, the desk, a zone). */
export function itemHint(eTaken: boolean): string {
  if (HAND.toastT > 0) return HAND.toast
  const parts: string[] = []
  const s = HAND.smoke
  const busy = HAND.act !== 'none'
  if (!eTaken) {
    if (!HAND.glass) parts.push('E  ·  take the whiskey')
    else if (HAND.level > 0.04) parts.push(busy ? 'E  ·  …' : 'E  ·  sip')
    else parts.push(atTable(at.x, at.z) ? 'E  ·  refill the glass' : 'Glass empty  ·  refill at the bar table')
  }
  if (!s) parts.push('Q  ·  light a cigarette')
  else if (!HAND.lit || busy) parts.push('Q  ·  …')
  else if (buttOf(s)) parts.push('Q  ·  flick the butt')
  else parts.push(s === 'vape' ? 'Q  ·  hit the cart' : s === 'bong' ? 'Q  ·  hit the bong' : 'Q  ·  draw')
  if (s && !gadget(s) && HAND.ash > 0.35 && !busy) parts.push('R  ·  tap the ash')
  parts.push('Tab  ·  items')
  return parts.join('     ')
}

export { doorTarget } from './door'
