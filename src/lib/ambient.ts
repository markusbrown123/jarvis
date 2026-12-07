import { useSyncExternalStore } from 'react'
import { useHub } from '../hub/client'
import { audioProbe } from './audiolog'
import { SKY, WEATHER } from '../station/sky'
import { useStation } from '../station/stationStore'
import { useStore } from '../store'
import { useMusicSync } from './musicsync'

/**
 * The room's own sound, very quiet, made from what the view shows: waves
 * lapping and breaking at a distance, wind past the glass, a faint city hum,
 * the odd car or plane far off after dark (when the night view has them), and
 * rain only while the scene is showing rain. All of it is filtered noise and
 * slow swells in Web Audio, so there is nothing to download and nothing to pay.
 *
 * It has an AudioContext of its own that nothing else connects to: not the
 * microphone, not the beat-sync detector, not the voice's output, so it cannot
 * interrupt or colour speech. It starts on the first click, key or touch
 * (browsers refuse earlier) and drops further while JARVIS is speaking. While
 * the music sync hears music the whole bed fades out over about a second and
 * its context is closed (every noise node stopped and disconnected, not just
 * muted); it is built afresh a few seconds after the music is gone. It plays on
 * in Clean view because nothing here looks at the view.
 *
 * Level and mute are kept in this browser only. The level is the gain itself:
 * 5 percent by default.
 */

const KEY = 'jarvis.ambient.v1'
const DEFAULT_LEVEL = 0.05
/** Whole bed trimmed down (Markus, Dec 7: after the waves, wind and rain were raised). The slider still sets the level. */
const MASTER_TRIM = 0.55
/** How far it drops while he speaks. */
const DUCK = 0.35
/** Seconds the bed takes to fade out before it is stopped for music (Markus, Dec 7: hiss under the music). */
const MUSIC_FADE = 0.9
/** Seconds the music must be gone before the bed comes back, so a gap between tracks does not pump it. */
const MUSIC_HOLD = 3
/** Top of the whole bed: nothing in it needs more, and it takes the hiss off the noise voices. */
const BED_LOWPASS = 6500
/** Bottom of the whole bed: takes any offset or sub-bass rumble out of the looped noise. */
const BED_HIGHPASS = 40

type Setting = { level: number; muted: boolean }

function clamp(n: number, lo = 0, hi = 1): number {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo
}

function load(): Setting {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Setting> | null
    if (raw) return { level: clamp(Number(raw.level ?? DEFAULT_LEVEL)), muted: raw.muted === true }
  } catch {
    /* unreadable or blocked — start at the default */
  }
  return { level: DEFAULT_LEVEL, muted: false }
}

let current: Setting = load()
const listeners = new Set<() => void>()

function commit(next: Setting) {
  current = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* per-browser preference only */
  }
  for (const l of listeners) l()
  apply()
}

export function setAmbientLevel(level: number): void {
  // Moving the slider is a request to hear it again.
  commit({ level: clamp(level), muted: false })
}

export function toggleAmbientMuted(): void {
  commit({ ...current, muted: !current.muted })
}

function onAmbient(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/** For other small sounds in the room (the terrace's), which follow the same mute, and stay silent while music plays. */
export const ambientMuted = (): boolean => current.muted || musicPlaying

export function useAmbient(): Setting {
  return useSyncExternalStore(onAmbient, () => current)
}

// ---------------------------------------------------------------------------
// The sound
// ---------------------------------------------------------------------------

type Rig = {
  ctx: AudioContext
  master: GainNode
  duck: GainNode
  pink: AudioBuffer
  white: AudioBuffer
  waves: Wave[]
  windGain: GainNode
  humGain: GainNode
  rainGain: GainNode
}

type Wave = { gain: GainNode; foam: GainNode; tone: BiquadFilterNode; next: number }

let rig: Rig | null = null
let started = false
let speaking = false
let musicPlaying = false
let unlocked = false
let fading: ReturnType<typeof setTimeout> | undefined
let tickTimer: ReturnType<typeof setInterval> | undefined
let musicGoneAt: ReturnType<typeof setTimeout> | undefined
let nextCar = 0
let nextPlane = 0
let nextHorn = 0

const rand = (a: number, b: number) => a + Math.random() * (b - a)

function noiseBuffer(ctx: AudioContext, seconds: number, pink: boolean): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  const d = buf.getChannelData(0)
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let b3 = 0
  let b4 = 0
  let b5 = 0
  let b6 = 0
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1
    if (!pink) {
      d[i] = w * 0.3
      continue
    }
    b0 = 0.99886 * b0 + w * 0.0555179
    b1 = 0.99332 * b1 + w * 0.0750759
    b2 = 0.969 * b2 + w * 0.153852
    b3 = 0.8665 * b3 + w * 0.3104856
    b4 = 0.55 * b4 + w * 0.5329522
    b5 = -0.7616 * b5 - w * 0.016898
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09
    b6 = w * 0.115926
  }
  return buf
}

/** A looping noise voice from a random point in the buffer, so two voices never match. */
function noise(r: Rig, buffer: AudioBuffer): AudioBufferSourceNode {
  const src = r.ctx.createBufferSource()
  src.buffer = buffer
  src.loop = true
  src.start(0, Math.random() * buffer.duration)
  return src
}

function filter(ctx: AudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  return f
}

function gain(ctx: AudioContext, value: number): GainNode {
  const g = ctx.createGain()
  g.gain.value = value
  return g
}

/** A slow sine that moves a parameter by ±depth around the value it already has. */
function lfo(ctx: AudioContext, hz: number, depth: number, target: AudioParam): OscillatorNode {
  const o = ctx.createOscillator()
  o.frequency.value = hz
  o.connect(gain(ctx, depth)).connect(target)
  o.start()
  return o
}

function panner(ctx: AudioContext, pan: number): StereoPannerNode {
  const p = ctx.createStereoPanner()
  p.pan.value = pan
  return p
}

function build(ctx: AudioContext): Rig {
  const master = gain(ctx, 0)
  const duck = gain(ctx, 1)
  duck.connect(filter(ctx, 'highpass', BED_HIGHPASS)).connect(filter(ctx, 'lowpass', BED_LOWPASS)).connect(master).connect(ctx.destination)
  const pink = noiseBuffer(ctx, 6, true)
  const white = noiseBuffer(ctx, 4, false)
  const r = { ctx, master, duck, pink, white } as Rig

  // Waves: low-pass for distance, each a swell that rises, crests with a little
  // hiss where it breaks and sinks back. Two voices on either side drift about.
  r.waves = [-0.55, 0.55].map((side, i) => {
    const tone = filter(ctx, 'lowpass', 380, 0.5)
    const body = gain(ctx, 0.0001)
    const pan = panner(ctx, side)
    noise(r, pink).connect(tone).connect(body).connect(pan).connect(duck)
    const foam = gain(ctx, 0.0001)
    noise(r, pink).connect(filter(ctx, 'bandpass', 2000, 0.6)).connect(filter(ctx, 'lowpass', 3200)).connect(foam).connect(pan)
    lfo(ctx, 0.031 + i * 0.012, 0.4, pan.pan)
    return { gain: body, foam, tone, next: ctx.currentTime + i * 4 }
  })

  // Wind past the glass: band-passed noise that breathes in strength and pitch.
  const windBand = filter(ctx, 'bandpass', 520, 0.55)
  r.windGain = gain(ctx, 0.0001)
  const windPan = panner(ctx, 0)
  noise(r, pink).connect(windBand).connect(filter(ctx, 'lowpass', 1400)).connect(r.windGain).connect(windPan).connect(duck)
  lfo(ctx, 0.083, 150, windBand.frequency)
  lfo(ctx, 0.047, 0.04, r.windGain.gain)
  lfo(ctx, 0.029, 0.5, windPan.pan)

  // The city's hum: low and wide, with a slow wobble.
  r.humGain = gain(ctx, 0.0001)
  const hum = gain(ctx, 1)
  noise(r, pink).connect(filter(ctx, 'bandpass', 120, 0.7)).connect(hum)
  noise(r, pink).connect(filter(ctx, 'bandpass', 310, 0.5)).connect(gain(ctx, 0.5)).connect(hum)
  hum.connect(r.humGain).connect(duck)
  lfo(ctx, 0.05, 0.015, r.humGain.gain)

  // Rain on the glass and the terrace: only while the scene shows rain.
  r.rainGain = gain(ctx, 0.0001)
  noise(r, white).connect(filter(ctx, 'highpass', 1500)).connect(filter(ctx, 'lowpass', 6000)).connect(r.rainGain).connect(duck)
  return r
}

function swell(w: Wave, at: number) {
  const rough = clamp(0.7 + WEATHER.wind / 18 + SKY.uRain.value * 0.2, 0.7, 1.3)
  const rise = rand(3, 5.5)
  const fall = rand(4, 7)
  const peak = rand(0.55, 1) * rough * 2.4 // waves louder (Markus, Dec 7)
  w.gain.gain.setTargetAtTime(peak, at, rise / 3)
  w.gain.gain.setTargetAtTime(0.12, at + rise, fall / 3)
  w.tone.frequency.setTargetAtTime(rand(520, 760), at, rise / 3)
  w.tone.frequency.setTargetAtTime(340, at + rise, fall / 3)
  // The break: a short hiss at the crest.
  w.foam.gain.setTargetAtTime(peak * 0.28, at + rise * 0.7, 0.5)
  w.foam.gain.setTargetAtTime(0.0001, at + rise + 0.4, 1.4)
  w.next = at + rise + fall * 0.6 + rand(0.5, 3)
}

/** A bell of loudness over `dur` seconds, sweeping across the stereo field. */
function pass(r: Rig, source: AudioNode, dur: number, peak: number, from: number, to: number, startIn = 0) {
  const t = r.ctx.currentTime + startIn
  const g = gain(r.ctx, 0.0001)
  const p = panner(r.ctx, from)
  source.connect(g).connect(p).connect(r.duck)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + dur * 0.45)
  g.gain.linearRampToValueAtTime(0.0001, t + dur)
  p.pan.setValueAtTime(from, t)
  p.pan.linearRampToValueAtTime(to, t + dur)
  return { g, end: t + dur }
}

function car(r: Rig) {
  const dir = Math.random() < 0.5 ? -1 : 1
  const dur = rand(5, 8)
  const src = noise(r, r.pink)
  const band = filter(r.ctx, 'bandpass', 900, 1.4)
  const t = r.ctx.currentTime
  band.frequency.setValueAtTime(900, t)
  band.frequency.linearRampToValueAtTime(560, t + dur)
  src.connect(band)
  const { end } = pass(r, band, dur, rand(0.35, 0.6), dir * 0.8, -dir * 0.8)
  src.stop(end + 0.1)
}

function plane(r: Rig) {
  const heli = Math.random() < 0.25
  const dir = Math.random() < 0.5 ? -1 : 1
  const dur = heli ? rand(35, 55) : rand(55, 80)
  const src = noise(r, r.pink)
  const t = r.ctx.currentTime
  const band = filter(r.ctx, 'bandpass', heli ? 90 : 170, 0.8)
  src.connect(band)
  let node: AudioNode = band
  let thump: OscillatorNode | null = null
  if (heli) {
    const beat = gain(r.ctx, 0.55)
    thump = lfo(r.ctx, 11, 0.45, beat.gain)
    band.connect(beat)
    node = beat
  } else {
    const rumble = filter(r.ctx, 'lowpass', 700)
    band.connect(rumble)
    node = rumble
    rumble.frequency.setValueAtTime(500, t)
    rumble.frequency.linearRampToValueAtTime(260, t + dur)
  }
  const { end } = pass(r, node, dur, heli ? 0.45 : 0.4, dir * 0.85, -dir * 0.85)
  src.stop(end + 0.1)
  thump?.stop(end + 0.1)
}

/** A big hauler's horn far out at sea: a low two-note blast, sometimes two in a row. */
function horn(r: Rig) {
  const side = Math.random() < 0.5 ? -0.6 : 0.6
  const blasts = Math.random() < 0.4 ? 2 : 1
  const base = rand(58, 72)
  let at = r.ctx.currentTime
  for (let i = 0; i < blasts; i++) {
    const dur = rand(2.6, 3.6)
    const tone = filter(r.ctx, 'lowpass', 420)
    const out = gain(r.ctx, 0.0001)
    const p = panner(r.ctx, side)
    tone.connect(out).connect(p).connect(r.duck)
    for (const ratio of [1, 1.5, 2.01]) {
      const o = r.ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = base * ratio
      const g = gain(r.ctx, ratio === 1 ? 0.5 : ratio === 1.5 ? 0.32 : 0.12)
      o.connect(g).connect(tone)
      o.start(at)
      o.stop(at + dur + 0.6)
    }
    // Slow swell, long held note, a soft tail as it carries off over the water.
    out.gain.setValueAtTime(0.0001, at)
    out.gain.linearRampToValueAtTime(0.5, at + 0.5)
    out.gain.setValueAtTime(0.5, at + dur - 0.2)
    out.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.5)
    at += dur + rand(0.9, 1.6)
  }
}

/**
 * Drops landing on the glass. Each is a tiny burst of filtered noise, not a tone:
 * a dull tap of water on pane (a few hundred hertz to two kilohertz, wide band,
 * very short) with now and then a heavier splat, so nothing rings or chimes.
 */
function glassDrops(r: Rig, rain: number) {
  const count = Math.round(5 + rain * 26)
  const t0 = r.ctx.currentTime
  for (let i = 0; i < count; i++) {
    const at = t0 + Math.random() * 1.0
    const heavy = Math.random() < 0.12
    const src = r.ctx.createBufferSource()
    src.buffer = r.white
    const body = filter(r.ctx, 'bandpass', heavy ? rand(350, 700) : rand(700, 2100), 0.35)
    const soft = filter(r.ctx, 'lowpass', heavy ? 1600 : 3000)
    const g = gain(r.ctx, 0.0001)
    const p = panner(r.ctx, rand(-0.9, 0.9))
    src.connect(body).connect(soft).connect(g).connect(p).connect(r.duck)
    const peak = (heavy ? rand(0.25, 0.5) : rand(0.08, 0.26)) * (0.5 + rain)
    const len = heavy ? rand(0.05, 0.1) : rand(0.015, 0.045)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.linearRampToValueAtTime(peak, at + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, at + len)
    src.start(at, Math.random() * 3)
    src.stop(at + len + 0.02)
  }
}

/** The night view's lights, as the coast and the aircraft decide them. */
function night(): number {
  return clamp((SKY.uExposure.value - 1.5) / 4)
}

function tick() {
  const r = rig
  if (!r || r.ctx.state !== 'running') return
  const t = r.ctx.currentTime
  for (const w of r.waves) if (w.next < t + 1.5) swell(w, Math.max(w.next, t))
  const dusk = night()
  const wind = clamp(0.3 + WEATHER.wind / 12, 0.3, 1.3)
  r.windGain.gain.setTargetAtTime(1.3 * wind, t, 3) // wind louder (Markus, Dec 7)
  r.humGain.gain.setTargetAtTime(0.35 + 0.35 * dusk, t, 3)
  const rain = SKY.uRain.value > 0.05 ? clamp(SKY.uRain.value) : 0
  r.rainGain.gain.setTargetAtTime(rain * 1.0, t, 4) // rain louder (Markus, Dec 7)
  if (rain > 0) glassDrops(r, rain) // rain against the glass (Markus, Dec 7)
  if (nextHorn === 0) nextHorn = t + rand(30, 90)
  if (t > nextHorn) {
    horn(r)
    nextHorn = t + rand(150, 300)
  }
  if (dusk > 0.6) {
    if (nextCar === 0) nextCar = t + rand(8, 25)
    if (t > nextCar) {
      car(r)
      nextCar = t + rand(20, 50)
    }
    // Planes are in the sky only where the room is drawn (not Focus, not reduced motion).
    const shown = !useStation.getState().focus && !useHub.getState().prefs.reducedMotion
    if (nextPlane === 0) nextPlane = t + rand(20, 60)
    if (shown && t > nextPlane) {
      plane(r)
      nextPlane = t + rand(80, 150)
    }
  }
}

/** Put the master and the ducking where the setting and the voice want them. */
function apply() {
  const r = rig
  if (!r) return
  const quiet = current.muted || current.level === 0
  // Music: the bed goes to nothing (and is then stopped, see hush) however the slider stands.
  r.master.gain.setTargetAtTime(quiet || musicPlaying ? 0 : current.level * MASTER_TRIM, r.ctx.currentTime, musicPlaying ? MUSIC_FADE / 4 : 0.15)
  r.duck.gain.setTargetAtTime(speaking ? DUCK : 1, r.ctx.currentTime, 0.4)
  // Nothing to compute while it can't be heard.
  if (quiet && r.ctx.state === 'running') {
    const ctx = r.ctx
    setTimeout(() => {
      if (current.muted || current.level === 0) void ctx.suspend().catch(() => {})
    }, 600)
  } else if (!quiet && r.ctx.state === 'suspended') {
    void r.ctx.resume().catch(() => {})
  }
}

function open() {
  if (rig) return
  try {
    const ctx = new AudioContext({ latencyHint: 'playback' })
    rig = build(ctx)
    // A new clock: the old schedule means nothing to it.
    nextCar = nextPlane = nextHorn = 0
    void ctx.resume().catch(() => {})
    apply()
    tickTimer = setInterval(tick, 1000)
    tick()
  } catch {
    /* no Web Audio here: the room stays quiet */
  }
}

/** Fade the bed out, then close its context: every noise, wave, wind, hum and rain node is stopped and disconnected, not just muted. */
function hush() {
  const r = rig
  if (!r || fading !== undefined) return
  apply()
  clearInterval(tickTimer)
  fading = setTimeout(() => {
    fading = undefined
    if (rig !== r) return
    rig = null
    void r.ctx.close().catch(() => {})
  }, MUSIC_FADE * 1000 + 200)
}

/** Bring the bed to where the music says it should be: gone while music plays, built afresh once it has gone. */
function settle() {
  if (!unlocked) return
  if (musicPlaying) hush()
  else if (fading !== undefined) {
    // Music came back to nothing mid-fade: keep the bed that is still there.
    clearTimeout(fading)
    fading = undefined
    tickTimer = setInterval(tick, 1000)
    apply()
  } else if (!rig) open()
}

audioProbe('ambient:bed', () => (rig && rig.ctx.state !== 'closed' ? `waves, wind, hum${SKY.uRain.value > 0.05 ? ', rain' : ''}; context ${rig.ctx.state}, master ${rig.master.gain.value.toFixed(3)}` : null))

/**
 * Begin once, from the first click, key or touch. Safe to call again.
 * Until a gesture the browser would refuse, so nothing is created before it.
 */
export function startAmbient(): void {
  if (started) return
  started = true
  const events = ['pointerdown', 'keydown', 'touchstart'] as const
  const go = () => {
    for (const e of events) window.removeEventListener(e, go, true)
    unlocked = true
    settle()
  }
  for (const e of events) window.addEventListener(e, go, true)
  useStore.subscribe((s) => {
    const now = s.phase === 'speaking'
    if (now === speaking) return
    speaking = now
    apply()
  })
  // Music heard by the sync (a locked tempo, or sound from a shared tab; typing and speech do not count) stops the bed; it is built again once the music has been gone a while.
  useMusicSync.subscribe((s) => {
    const now = s.on && s.music
    if (now) {
      clearTimeout(musicGoneAt)
      musicGoneAt = undefined
      if (!musicPlaying) {
        musicPlaying = true
        settle()
      }
    } else if (musicPlaying && musicGoneAt === undefined) {
      musicGoneAt = setTimeout(() => {
        musicGoneAt = undefined
        musicPlaying = false
        settle()
      }, MUSIC_HOLD * 1000)
    }
  })
}
