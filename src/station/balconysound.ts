import { ambientMuted } from '../lib/ambient'
import { ambientBus } from '../lib/ambientbus'
import { audioProbe } from '../lib/audiolog'
import { loopNoise } from '../lib/noisebuf'
import type { Beat } from './balconystate'
import { highLevel } from './high'

/**
 * The terrace's small sounds, all made here in Web Audio, nothing to download
 * and nothing to pay for: a soft sip and swallow, glass clink, ice, a pour
 * that climbs in pitch as the glass fills, the lighter, a cigar cutter, a
 * drag's crackle and the breath out, an ash tap, a flicked butt, and the
 * item wheel's ticks. The bong has its own: a lighter's flick and the flame
 * crackling, water bubbling faster and louder the longer the pull, a held
 * breath with a faint rasp, and a long soft breath out. While the high is
 * on (high.ts) they sound a little slower and duller. Its own AudioContext, like the ambient bed (which it
 * follows for mute and for music: silent while music plays): never the
 * microphone or the voice. Everything goes through a 40 Hz high-pass and an
 * 8 kHz low-pass.
 */

let ctx: AudioContext | null = null
let out: GainNode | null = null
let lp: BiquadFilterNode | null = null
/** How high he is as this sound starts, 0..1: it plays a little slower and duller. */
let haze = 0
let hiss: AudioBuffer | null = null
/** Until when (context time) a sound already scheduled is still playing. */
let busyUntil = 0

const MASTER = 0.9
/** The ambient bus is the slider's level times this: the default level (2.5%) is unity, as these sounds always were, and a louder slider lifts them by 3.5 dB at most. */
const BUS_TRIM = 40
const BUS_CAP = 1.5

function ac(): { c: AudioContext; o: GainNode; n: AudioBuffer } | null {
  if (typeof AudioContext === 'undefined' || ambientMuted()) return null
  if (!ctx) {
    try {
      ctx = new AudioContext()
    } catch {
      return null
    }
    out = ctx.createGain()
    out.gain.value = MASTER
    const soft = ctx.createDynamicsCompressor()
    soft.threshold.value = -18
    soft.ratio.value = 3
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 40
    lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 8000
    out.connect(soft).connect(hp).connect(lp).connect(ambientBus(ctx, BUS_TRIM, BUS_CAP))
    hiss = loopNoise(ctx, 'white', 2)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  haze = highLevel()
  lp?.frequency.setTargetAtTime(8000 - 5200 * haze, ctx.currentTime, 0.2)
  return out && hiss ? { c: ctx, o: out, n: hiss } : null
}

type Rig = { c: AudioContext; o: GainNode; n: AudioBuffer }

/** The depth of a wobble follows the sound's own shape (up, hold, down to nothing), so the wobble can't carry on past the end of the sound and be cut off mid-wave. */
function swellEnv(p: AudioParam, at: number, dur: number, peak: number, attack: number, release: number) {
  p.setValueAtTime(0, at)
  p.linearRampToValueAtTime(peak, at + attack)
  p.setValueAtTime(peak, at + Math.max(attack, dur - release))
  p.linearRampToValueAtTime(0, at + dur)
}

/** A burst or swell of filtered noise: [from, to] is the filter sweep in Hz, gain shaped attack / hold / release. */
function noise(r: Rig, at: number, dur: number, type: BiquadFilterType, f0: number, f1: number, q: number, peak: number, attack = 0.02, release = 0.08, wobble = 0) {
  const src = r.c.createBufferSource()
  src.buffer = r.n
  src.loop = true
  src.playbackRate.value = (0.8 + Math.random() * 0.4) * (1 - 0.14 * haze)
  const f = r.c.createBiquadFilter()
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(f0, at)
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur)
  const g = r.c.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.linearRampToValueAtTime(peak, at + attack)
  g.gain.setValueAtTime(peak, at + Math.max(attack, dur - release))
  g.gain.linearRampToValueAtTime(0.0001, at + dur)
  src.connect(f).connect(g).connect(r.o)
  if (wobble > 0) {
    const lfo = r.c.createOscillator()
    const depth = r.c.createGain()
    lfo.frequency.value = wobble
    swellEnv(depth.gain, at, dur, peak * 0.55, attack, release)
    lfo.connect(depth).connect(g.gain)
    lfo.start(at)
    lfo.stop(at + dur + 0.05)
  }
  src.start(at, Math.random() * 1.5)
  src.stop(at + dur + 0.05)
  busyUntil = Math.max(busyUntil, at + dur + 0.05)
}

/** A ringing tone that dies away, with an optional pitch slide. */
function tone(r: Rig, at: number, f0: number, f1: number, dur: number, peak: number, type: OscillatorType = 'sine') {
  const o = r.c.createOscillator()
  o.type = type
  const slow = 1 - 0.12 * haze
  o.frequency.setValueAtTime(f0 * slow, at)
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1 * slow, at + dur)
  const g = r.c.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(peak, at + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(r.o)
  o.start(at)
  o.stop(at + dur + 0.02)
  busyUntil = Math.max(busyUntil, at + dur + 0.02)
}

const jitter = (v: number, k = 0.02) => v * (1 + (Math.random() - 0.5) * 2 * k)

/** One bubble of water: a short tone that rises in pitch as it pops, a big one lower and longer than a small one, with a tick of noise. */
function bubble(r: Rig, at: number, size: number, loud: number) {
  const f = 1700 - 1400 * size
  tone(r, at, f * 0.7, f * 1.9, 0.02 + 0.05 * size, 0.05 * loud * (0.5 + 0.5 * size))
  noise(r, at, 0.01, 'bandpass', f * 1.5, f * 1.5, 1.5, 0.015 * loud, 0.001, 0.007)
}

function clink(r: Rig, at: number, gain: number) {
  for (const [f, d, g] of [
    [2870, 0.55, 1],
    [4210, 0.32, 0.6],
    [6120, 0.18, 0.35],
  ])
    tone(r, at, jitter(f), jitter(f, 0.004), d, 0.07 * gain * g)
  noise(r, at, 0.018, 'bandpass', 5200, 5200, 1.2, 0.05 * gain, 0.001, 0.01)
}

function ice(r: Rig, at: number, n: number, gain: number) {
  for (let i = 0; i < n; i++) {
    const t = at + i * (0.05 + Math.random() * 0.07)
    noise(r, t, 0.02, 'highpass', 3200, 3200, 0.7, 0.05 * gain, 0.001, 0.012)
    tone(r, t, jitter(3600, 0.08), jitter(3000, 0.08), 0.1, 0.035 * gain)
  }
}

export function sfx(beat: Beat, v?: number): void {
  const r = ac()
  if (!r) return
  const t = r.c.currentTime + 0.01
  switch (beat) {
    case 'sip':
      // A slurp: band-passed noise that rises and wobbles, with a lip tick at the start.
      noise(r, t, 0.46, 'bandpass', 1300, 2600, 2.4, 0.13, 0.08, 0.2, 17)
      noise(r, t, 0.02, 'bandpass', 3000, 3000, 1.5, 0.05, 0.001, 0.01)
      break
    case 'swallow':
      tone(r, t, 165, 92, 0.16, 0.2 * (v ?? 1))
      noise(r, t, 0.14, 'lowpass', 420, 180, 0.8, 0.07 * (v ?? 1), 0.02, 0.1)
      break
    case 'clink':
      clink(r, t, v ?? 1)
      break
    case 'ice':
      ice(r, t, 2 + Math.floor(Math.random() * 2), 1)
      break
    case 'pourStart': {
      // A stream into a glass: hiss on top, a gurgle underneath whose pitch climbs as the glass fills.
      const d = v ?? 1.9
      noise(r, t, d, 'bandpass', 2300, 3000, 1.1, 0.085, 0.18, 0.28, 11)
      noise(r, t, d, 'lowpass', 900, 1100, 0.7, 0.07, 0.25, 0.3, 6)
      const o = r.c.createOscillator()
      const g = r.c.createGain()
      o.type = 'sine'
      o.frequency.setValueAtTime(230, t)
      o.frequency.exponentialRampToValueAtTime(820, t + d)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.03, t + 0.3)
      g.gain.setValueAtTime(0.03, t + d - 0.25)
      g.gain.linearRampToValueAtTime(0.0001, t + d)
      const lfo = r.c.createOscillator()
      const depth = r.c.createGain()
      lfo.frequency.value = 8
      swellEnv(depth.gain, t, d, 0.02, 0.3, 0.25)
      lfo.connect(depth).connect(g.gain)
      o.connect(g).connect(r.o)
      o.start(t)
      lfo.start(t)
      o.stop(t + d + 0.05)
      lfo.stop(t + d + 0.05)
      ice(r, t + 0.2, 2, 0.5)
      break
    }
    case 'pourEnd':
      noise(r, t, 0.12, 'bandpass', 1800, 900, 1.5, 0.04, 0.005, 0.1)
      clink(r, t + 0.05, 0.5)
      break
    case 'cut':
      noise(r, t, 0.05, 'highpass', 4200, 4200, 0.8, 0.07, 0.002, 0.03)
      tone(r, t, 1900, 1500, 0.08, 0.05, 'triangle')
      noise(r, t + 0.07, 0.03, 'highpass', 5000, 5000, 0.8, 0.04, 0.001, 0.02)
      break
    case 'lighter': {
      // The hood's click and the flint's scrape, the flame catching, then its soft hiss and a low flutter, with small crackles.
      tone(r, t, 3300, 2500, 0.04, 0.03, 'triangle')
      noise(r, t + 0.05, 0.09, 'highpass', 2600, 4200, 0.9, 0.08, 0.005, 0.05)
      noise(r, t + 0.15, 0.012, 'bandpass', 2400, 2400, 2, 0.14, 0.001, 0.008)
      noise(r, t + 0.17, 0.7, 'highpass', 3800, 5200, 0.6, 0.04, 0.05, 0.4)
      noise(r, t + 0.17, 0.6, 'bandpass', 360, 520, 0.6, 0.02, 0.06, 0.3, 14)
      for (let i = 0; i < 7; i++) noise(r, t + 0.22 + Math.random() * 0.5, 0.006 + Math.random() * 0.01, 'highpass', 2800 + Math.random() * 3200, 4000, 0.8, 0.02 + Math.random() * 0.035, 0.001, 0.005)
      break
    }
    case 'lit':
      noise(r, t, 0.25, 'bandpass', 900, 1800, 1.4, 0.04, 0.03, 0.15, 24)
      break
    case 'inhale': {
      const d = Math.max(0.5, v ?? 1)
      noise(r, t, d, 'bandpass', 700, 2100, 1.2, 0.075, d * 0.4, d * 0.35)
      for (let i = 0; i < 6; i++) noise(r, t + Math.random() * d * 0.9, 0.012, 'bandpass', 1500 + Math.random() * 1500, 2000, 1.5, 0.045, 0.001, 0.008)
      break
    }
    case 'exhale':
      noise(r, t, v ?? 1.1, 'highpass', 700, 500, 0.6, 0.065, 0.1, 0.7)
      noise(r, t, v ?? 1.1, 'lowpass', 1500, 600, 0.6, 0.04, 0.12, 0.7)
      break
    case 'pull': {
      // Water bubbling as the bong is drawn: pops that come faster, bigger and louder the longer it goes, over a low gurgle, a thin rush of air and a few crackles from the herb.
      const k = Math.min(1, (v ?? 0) / 3.5)
      const len = 0.8
      const loud = 0.5 + 0.9 * k
      const n = Math.round((7 + 20 * k) * 0.7)
      for (let i = 0; i < n; i++) bubble(r, t + ((i + Math.random()) / n) * 0.7, Math.random() ** 1.5 * (0.5 + 0.5 * k), loud)
      noise(r, t, len, 'bandpass', 170 + 60 * k, 250 + 120 * k, 1.6, 0.06 * loud, 0.12, 0.2, 5 + 6 * k)
      noise(r, t, len, 'lowpass', 380, 320, 0.7, 0.04 * loud, 0.12, 0.2)
      noise(r, t, len, 'bandpass', 900 + 700 * k, 1500 + 900 * k, 0.9, 0.012 + 0.03 * k, 0.15, 0.25)
      for (let i = 0; i < 1 + Math.floor(k * 3); i++) noise(r, t + Math.random() * 0.7, 0.008, 'highpass', 3500, 4500, 0.8, 0.02 + 0.02 * k, 0.001, 0.006)
      break
    }
    case 'hold': {
      // The breath held: the last faint rasp of air at the throat, then nothing.
      noise(r, t, 0.5, 'bandpass', 1500, 2200, 1.4, 0.03, 0.1, 0.25, 62)
      break
    }
    case 'breathOut': {
      // A long, slow, airy release: broad and low, swelling softly and falling away over seconds, nothing like the inhale's narrow rising hiss.
      const d = Math.max(1.5, v ?? 3)
      noise(r, t, d, 'highpass', 900, 450, 0.5, 0.048, d * 0.16, d * 0.55, 3)
      noise(r, t, d, 'lowpass', 1500, 500, 0.5, 0.034, d * 0.2, d * 0.55)
      noise(r, t + d * 0.05, d * 0.9, 'bandpass', 2600, 1800, 0.5, 0.012, d * 0.2, d * 0.5, 5)
      break
    }
    case 'cough': {
      // Held past the limit: three hard barks, the last weakest.
      const k = 0.6 + 0.4 * (v ?? 1)
      for (let i = 0; i < 3; i++) noise(r, t + i * 0.32, 0.22, 'bandpass', 520, 380, 1.1, 0.11 * k * (1 - i * 0.22), 0.01, 0.16)
      break
    }
    case 'ashfall':
      noise(r, t, 0.03, 'highpass', 3000, 3000, 0.7, 0.03, 0.001, 0.02)
      break
    case 'flick':
      noise(r, t, 0.03, 'bandpass', 2800, 2200, 1.2, 0.05, 0.001, 0.02)
      break
    case 'tap':
      // Ash tapped off on the ashtray's glass rim: two light knocks.
      for (let i = 0; i < 2; i++) noise(r, t + i * 0.09, 0.025, 'bandpass', 3200, 2600, 2, 0.05 - i * 0.015, 0.001, 0.02)
      break
    case 'stub':
      // Put out in the ashtray: a grinding press, then a soft hiss.
      noise(r, t, 0.28, 'bandpass', 700, 420, 0.9, 0.06, 0.02, 0.12)
      noise(r, t + 0.05, 0.4, 'highpass', 4200, 3000, 0.7, 0.02, 0.05, 0.3)
      break
    case 'toss':
      noise(r, t, 0.34, 'bandpass', 900, 280, 1, 0.07, 0.05, 0.2)
      break
    case 'tick':
      tone(r, t, 1500, 1200, 0.03, 0.03)
      break
    case 'open':
      noise(r, t, 0.22, 'bandpass', 500, 1800, 0.8, 0.035, 0.04, 0.12)
      tone(r, t, 520, 880, 0.12, 0.025)
      break
    case 'close':
      noise(r, t, 0.18, 'bandpass', 1500, 450, 0.8, 0.03, 0.03, 0.1)
      break
    case 'nope':
      tone(r, t, 240, 190, 0.12, 0.04, 'triangle')
      break
  }
}

audioProbe('terrace:sfx', () => (ctx && ctx.state === 'running' && ctx.currentTime < busyUntil ? 'one-shot sound playing' : null))
