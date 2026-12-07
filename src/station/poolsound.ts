import { ambientLevel, ambientMuted } from '../lib/ambient'
import { ambientBus } from '../lib/ambientbus'
import { audioProbe } from '../lib/audiolog'
import { loopNoise } from '../lib/noisebuf'
import { EARS, HOUSE } from './layout'

/**
 * The pool's own sound, made here in Web Audio (nothing to download or pay
 * for) in a context of its own, like the ambient bed and the terrace's small
 * sounds: water lapping at the edge, a thin trickle where it spills over the
 * far side, and splashes when you wade. It is only heard on foot, louder the
 * nearer you are, dull behind the glass, and it ends in an ambient bus, so the
 * ambient slider and mute scale and silence all of it, a splash in flight
 * included; while music plays (ambientMuted) the context is closed so no node
 * is left running. Never the microphone or the voice.
 */

/** The bus is the slider's level times this: what the water's own gains used to be multiplied by. */
const BUS_TRIM = 1.5
/** The water's bus never goes above this, so even the slider at full leaves the waves a low bed (Markus, Dec 7: waves too loud). */
const BUS_CAP = 0.5
/** The water's own level, under the bus (Markus, Dec 7: waves much lower again, the water only clear when outside). */
const POOL_MIX = 0.25
/** Time constant (seconds) for the water following where you stand and how outside you are: a slow fade, never a step. */
const WATER_TAU = 1.5
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** How far a floor point is outside the pool's outline (0 over the water). */
export function poolDistance(x: number, z: number) {
  const p = HOUSE.pool
  const r = Math.hypot(x, z)
  const a = Math.atan2(-z, x)
  const dr = Math.max(p.r0 - r, r - p.r1, 0)
  const da = Math.max(p.a0 - a, a - p.a1, 0) * r
  return Math.hypot(dr, da)
}

type Rig = {
  c: AudioContext
  lap: GainNode
  slosh: GainNode
  edge: GainNode
  tone: BiquadFilterNode
  out: GainNode
  noise: AudioBuffer
  stop: () => void
}

let rig: Rig | null = null
let failed = false
let lastCheck = 0
let level01 = 0
let splashAt = 0

function build(): Rig | null {
  if (failed || typeof AudioContext === 'undefined') return null
  let c: AudioContext
  try {
    c = new AudioContext()
  } catch {
    failed = true
    return null
  }
  // Slightly brown noise, so the water has body and no hiss; it loops without a seam (a cut-off loop ticked once a lap).
  const noise = loopNoise(c, 'brown', 3)
  const out = c.createGain()
  out.gain.value = 0
  const tone = c.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 5200
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 50
  out.connect(tone).connect(hp).connect(ambientBus(c, BUS_TRIM, BUS_CAP))
  const stops: (() => void)[] = []
  // One voice: noise through a filter, a slow swell, then its level.
  const loop = (type: BiquadFilterType, f: number, q: number, offset: number, rate: number, swellHz: number) => {
    const src = c.createBufferSource()
    src.buffer = noise
    src.loop = true
    src.playbackRate.value = rate
    const filter = c.createBiquadFilter()
    filter.type = type
    filter.frequency.value = f
    filter.Q.value = q
    const swell = c.createGain()
    swell.gain.value = 0.65
    const g = c.createGain()
    g.gain.value = 0
    src.connect(filter).connect(swell).connect(g).connect(out)
    src.start(0, offset)
    stops.push(() => src.stop())
    if (swellHz > 0) {
      const o = c.createOscillator()
      o.frequency.value = swellHz
      const k = c.createGain()
      k.gain.value = 0.35
      o.connect(k).connect(swell.gain)
      o.start()
      stops.push(() => o.stop())
    }
    return { g, filter }
  }
  // The lap: a band of noise whose colour and swell drift with slow, unrelated beats.
  const lap = loop('bandpass', 900, 0.8, 0.3, 0.9, 0.37)
  {
    const o = c.createOscillator()
    o.frequency.value = 0.23
    const k = c.createGain()
    k.gain.value = 260
    o.connect(k).connect(lap.filter.frequency)
    o.start()
    stops.push(() => o.stop())
  }
  const slosh = loop('bandpass', 320, 0.9, 1.4, 0.7, 0.17)
  const edge = loop('bandpass', 3400, 0.6, 2.1, 1.1, 0)
  return {
    c,
    lap: lap.g,
    slosh: slosh.g,
    edge: edge.g,
    tone,
    out,
    noise,
    stop: () => {
      for (const s of stops) {
        try {
          s()
        } catch {
          /* already stopped */
        }
      }
      void c.close()
    },
  }
}

/** Close everything: leaving walk mode, or music taking over. */
export function poolSoundStop() {
  const r = rig
  rig = null
  if (!r) return
  // Fade out first: stopping the voices at their level is a pop.
  const t = r.c.currentTime
  r.out.gain.cancelScheduledValues(t)
  r.out.gain.setValueAtTime(r.out.gain.value, t)
  r.out.gain.linearRampToValueAtTime(0, t + 1.2)
  setTimeout(r.stop, 1400)
}

/** One splash: a wet burst, `v` 0..1 for how hard (a step, a stride). */
export function poolSplash(v = 0.6) {
  if (!rig || ambientMuted()) return
  const { c, out, noise } = rig
  const now = c.currentTime
  if (now - splashAt < 0.12) return
  splashAt = now
  const src = c.createBufferSource()
  src.buffer = noise
  src.playbackRate.value = 1.2 + Math.random() * 0.5
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 0.9
  f.frequency.setValueAtTime(500 + Math.random() * 300, now)
  f.frequency.exponentialRampToValueAtTime(2600, now + 0.22)
  const g = c.createGain()
  // Louder than the lap by a fixed amount at low levels (the bus already carries the slider).
  const peak = 0.55 * v * Math.max(8, 0.4 / BUS_TRIM / Math.max(level01, 0.001))
  g.gain.setValueAtTime(0.0001, now)
  g.gain.linearRampToValueAtTime(peak, now + 0.025)
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42)
  src.connect(f).connect(g).connect(out)
  src.start(now, Math.random() * 2)
  src.stop(now + 0.5)
}

/** Call every frame while on foot: where you stand (x, z), and how deep you are wading (0..1 of the shelf). */
export function poolSoundStep(x: number, z: number, wade: number, nowMs: number) {
  if (ambientMuted()) {
    if (rig) poolSoundStop()
    return
  }
  if (nowMs - lastCheck < 250 && rig) return
  lastCheck = nowMs
  level01 = ambientLevel()
  if (level01 <= 0) {
    if (rig) poolSoundStop()
    return
  }
  rig ??= build()
  if (!rig) return
  const { c } = rig
  if (c.state === 'suspended') void c.resume()
  const dist = poolDistance(x, z)
  // Near the water it is clear; across the terrace it thins; indoors it is a faint trace through the glass, a little more with the door open (EARS.air).
  const near = 1 - smooth(0.5, 17, dist)
  const room = EARS.air
  const gain = near * near * room
  const wading = 1 + wade * 2.2
  const t = c.currentTime
  const to = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, WATER_TAU)
  to(rig.out.gain, POOL_MIX)
  to(rig.lap.gain, 0.9 * gain * wading)
  to(rig.slosh.gain, 0.7 * gain * wading)
  // The spill over the far edge carries further and stays steady; it's heard where the far edge is near.
  const p = HOUSE.pool
  const far = Math.max(0, Math.hypot(x, z) - p.r1)
  const spill = 1 - smooth(0, 14, Math.hypot(far, poolDistance(x, z) * 0.5))
  to(rig.edge.gain, 0.18 * spill * room * (1 - 0.6 * wade))
  to(rig.tone.frequency, 700 + 4500 * room)
}

audioProbe('terrace:water', () => (rig && rig.c.state === 'running' && rig.out.gain.value > 0.001 ? 'pool water' : null))
