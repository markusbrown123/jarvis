/**
 * The bong's high, GTA style: a few hits in a few minutes and the view goes soft and warm for about half a minute,
 * a little more with each further hit, then fades by itself. Pure state: balconystate.ts counts the hits,
 * walk.tsx reads `highView` for the camera, highfx.ts for the picture, ambient.ts and balconysound.ts for the
 * sound. Nothing here is saved, and one setting (prefs.highEffect, kept in `setHighEnabled`) turns all of it off.
 */

/** Hits count while they are this recent (s). */
export const HIGH_WINDOW = 180
/** The third hit in the window brings it on. */
export const HIGH_THRESHOLD = 3
/** A draw shorter than this (s) is a tap, not a hit. */
export const HIGH_MIN_DRAW = 0.8
/** Seconds to climb to a new peak (the time constant). */
const RISE = 4
/** Where it ends, 30 s for the first hit past the threshold and 6 s more for each after, up to 60. */
const durOf = (n: number) => Math.min(60, 30 + 6 * (n - HIGH_THRESHOLD))
/** How strong, 0..1: half at the threshold, a bit more with each hit, never beyond 1. */
const peakOf = (n: number) => Math.min(1, 0.5 + 0.15 * (n - HIGH_THRESHOLD))

const s = { on: true, hits: [] as number[], peak: 0, base: 0, t0: 0, dur: 0 }

const clock = () => performance.now() / 1000
const smooth = (a: number, b: number, v: number) => {
  const x = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

export function setHighEnabled(on: boolean) {
  s.on = on
}

export function highReset() {
  Object.assign(s, { on: true, hits: [], peak: 0, base: 0, t0: 0, dur: 0 })
}

/** How high he is, 0..1: climbs after the hit that brings it on, holds a while, then eases away to nothing by itself. */
export function highLevel(now = clock()): number {
  if (!s.on || s.dur === 0) return 0
  const dt = now - s.t0
  if (dt >= s.dur) return 0
  const rise = s.peak - (s.peak - s.base) * Math.exp(-Math.max(0, dt) / RISE)
  return rise * (1 - smooth(0.35 * s.dur, s.dur, dt))
}

/** One real hit has been taken (a bong draw of HIGH_MIN_DRAW s or more). From the threshold on, each one lifts the peak and starts the fade again from where it is. */
export function registerHit(now = clock()) {
  if (!s.on) return
  s.hits = s.hits.filter((t) => now - t < HIGH_WINDOW)
  s.hits.push(now)
  const n = s.hits.length
  if (n < HIGH_THRESHOLD) return
  s.base = highLevel(now)
  s.peak = peakOf(n)
  s.dur = durOf(n)
  s.t0 = now
}

/** What the camera and the picture are doing this frame; set by highView. */
export const HIGH_VIEW = { k: 0, roll: 0, yaw: 0, pitch: 0, zoom: 0, echoX: 0, echoY: 0 }

let prev: { yaw: number; pitch: number } | null = null

/** The camera stopped being driven (walking ended): nothing of the sway or the echo stays on the view. */
export function highViewReset() {
  prev = null
  Object.assign(HIGH_VIEW, { k: 0, roll: 0, yaw: 0, pitch: 0, zoom: 0, echoX: 0, echoY: 0 })
}

/**
 * Once a frame, from the walking camera: the slow sway and zoom pulse (not with Reduced motion), and the faint echo, which trails behind
 * the view as it turns (`yaw` and `pitch` are where it looks, `fov` its vertical field in radians).
 */
export function highView(dt: number, time: number, yaw: number, pitch: number, fov: number, aspect: number, still: boolean) {
  const v = HIGH_VIEW
  const k = highLevel()
  v.k = k
  const p = prev
  prev = { yaw, pitch }
  if (k === 0 || still) {
    v.roll = v.yaw = v.pitch = v.zoom = 0
    v.echoX *= 0.8
    v.echoY *= 0.8
    return
  }
  v.roll = 0.011 * k * Math.sin(time * 0.52)
  v.yaw = 0.007 * k * Math.sin(time * 0.31 + 1)
  v.pitch = 0.005 * k * Math.sin(time * 0.43 + 2)
  v.zoom = 0.018 * k * Math.sin(time * 0.8)
  // The echo is where the picture was a moment ago: opposite to the turn, easing back to a faint sway.
  const turn = p ? Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) : 0
  const lift = p ? pitch - p.pitch : 0
  const rate = dt > 0 ? Math.min(1, dt / 0.12) : 1
  const wantX = Math.max(-0.03, Math.min(0.03, (-turn / (fov * aspect)) * 3)) + 0.0012 * Math.sin(time * 0.9)
  const wantY = Math.max(-0.03, Math.min(0.03, (lift / fov) * 3)) + 0.0012 * Math.cos(time * 0.7)
  v.echoX += (wantX - v.echoX) * rate
  v.echoY += (wantY - v.echoY) * rate
}
