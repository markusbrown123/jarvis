import { useSyncExternalStore } from 'react'
import { audioProbe } from './audiolog'
import { ambientBus, setAmbientBus } from './ambientbus'
import { loopNoise } from './noisebuf'
import { EARS } from '../station/layout'
import { SKY, WEATHER } from '../station/sky'
import { highLevel } from '../station/high'
import { useStore } from '../store'
import { useMusicSync } from './musicsync'
import { masterMuted, onVoiceVolume } from './voicevolume'

/**
 * The room's own sound, very quiet: mountain air and wind. A thin steady
 * breath of air, a broad low wind that rises and falls, and now and then a
 * gust that sweeps across the stereo field with a faint whistle through rock
 * and pine; rain on the glass only while the scene is showing rain. All of it
 * is filtered noise and slow swells in Web Audio, so there is nothing to
 * download and nothing to pay.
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
 * 2.5 percent by default (halved Dec 7). It is meant to be heard only for the
 * rain and the water, outdoors: the air and wind sit far under them, and the
 * whole bed follows EARS.air, a faint trace indoors with the glass shut. The bus is
 * capped at a quarter of full volume whatever the slider, and every change (door,
 * glass, rain, wind) is eased with time constants of 1.5 to 2 seconds.
 */

const KEY = 'jarvis.ambient.v1'
const DEFAULT_LEVEL = 0.025
/** Whole bed trimmed down (0.55 cut by 30%, then about half again, Dec 7); the slider still sets the level. */
const MASTER_TRIM = 0.2
/** The bed's bus never goes above this, whatever the slider says: ambient stays a low bed, about a quarter of full volume at most (Markus, Dec 7). */
const BED_CAP = 0.25
/** Time constants (seconds) for the weather and for where you are: long, so a door, a window or rain starting is a slow fade, never a step. */
const WEATHER_TAU = 2
const ROOM_TAU = 1.5
/** Air, wind and gusts sit this far under the rain (Markus, Dec 6: wind stays low; Dec 7: much quieter). */
const WIND_MIX = 0.25
/** Rain stays clear when it plays. */
const RAIN_MIX = 1.3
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
export const ambientMuted = (): boolean => current.muted || musicPlaying || masterMuted()

/** The slider's level, 0..1, for ambient sounds that scale themselves from it. */
export const ambientLevel = (): number => current.level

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
  /** How much of the outdoors reaches the listener (EARS.air). */
  room: GainNode
  pink: AudioBuffer
  white: AudioBuffer
  gusts: Gust[]
  airGain: GainNode
  windGain: GainNode
  rainGain: GainNode
  /** The glass's drop voices, built the first time it rains (see glassDrops). */
  drops?: DropVoice[]
  /** Drops let fall so far: __jarvisSources() shows it, so a click can be matched to the rain. */
  dropCount: number
  /** The bed's top filter and every noise voice, which the bong's high slows and dulls a little (see haze). */
  top: BiquadFilterNode
  voices: AudioBufferSourceNode[]
}

/** One long-lived voice for drops on the glass: noise that never stops, behind a gain that is opened for each drop. */
type DropVoice = { band: BiquadFilterNode; soft: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode; free: number }

type Gust = { gain: GainNode; whistle: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode; next: number }

let rig: Rig | null = null
let started = false
let speaking = false
let musicPlaying = false
let unlocked = false
let fading: ReturnType<typeof setTimeout> | undefined
let tickTimer: ReturnType<typeof setInterval> | undefined
let musicGoneAt: ReturnType<typeof setTimeout> | undefined

const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** A looping noise voice from a random point in the buffer, so two voices never match. */
function noise(r: Rig, buffer: AudioBuffer): AudioBufferSourceNode {
  const src = r.ctx.createBufferSource()
  src.buffer = buffer
  src.loop = true
  src.start(0, Math.random() * buffer.duration)
  r.voices.push(src)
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
  const master = ambientBus(ctx, MASTER_TRIM, BED_CAP)
  const duck = gain(ctx, 1)
  const room = gain(ctx, EARS.air)
  const top = filter(ctx, 'lowpass', BED_LOWPASS)
  duck.connect(room).connect(filter(ctx, 'highpass', BED_HIGHPASS)).connect(top).connect(master)
  const pink = loopNoise(ctx, 'pink', 6)
  const white = loopNoise(ctx, 'white', 4, 0.3)
  const r = { ctx, master, duck, room, pink, white, dropCount: 0, top, voices: [] as AudioBufferSourceNode[] } as Rig

  // Thin mountain air: a wide, soft hush that breathes slowly.
  r.airGain = gain(ctx, 0.0001)
  noise(r, pink).connect(filter(ctx, 'bandpass', 1100, 0.3)).connect(filter(ctx, 'lowpass', 3400)).connect(r.airGain).connect(panner(ctx, 0)).connect(duck)
  lfo(ctx, 0.041, 0.05, r.airGain.gain)

  // The wind itself: broad and low, rising and easing in strength and pitch.
  const windBand = filter(ctx, 'bandpass', 380, 0.4)
  r.windGain = gain(ctx, 0.0001)
  const windPan = panner(ctx, 0)
  noise(r, pink).connect(windBand).connect(filter(ctx, 'lowpass', 1200)).connect(r.windGain).connect(windPan).connect(duck)
  lfo(ctx, 0.067, 120, windBand.frequency)
  lfo(ctx, 0.037, 0.07, r.windGain.gain)
  lfo(ctx, 0.023, 0.35, windPan.pan)

  // Gusts: a swell of wind that sweeps across, with a faint whistle high in it.
  r.gusts = [-0.5, 0.5].map((side, i) => {
    const tone = filter(ctx, 'bandpass', 520, 0.9)
    const body = gain(ctx, 0.0001)
    const pan = panner(ctx, side)
    noise(r, pink).connect(tone).connect(filter(ctx, 'lowpass', 2200)).connect(body).connect(pan).connect(duck)
    const whistle = gain(ctx, 0.0001)
    noise(r, pink).connect(filter(ctx, 'bandpass', 1900 + i * 500, 7)).connect(whistle).connect(pan)
    return { gain: body, whistle, tone, pan, next: ctx.currentTime + 2 + i * 6 }
  })

  // Rain on the glass and the terrace: only while the scene shows rain.
  r.rainGain = gain(ctx, 0.0001)
  noise(r, white).connect(filter(ctx, 'highpass', 1500)).connect(filter(ctx, 'lowpass', 6000)).connect(r.rainGain).connect(duck)
  return r
}

function gust(g: Gust, at: number) {
  const strength = clamp(0.6 + WEATHER.wind / 14, 0.6, 1.4)
  const rise = rand(2.5, 5)
  const fall = rand(3.5, 7)
  const peak = rand(0.6, 1) * strength * 1.8 * WIND_MIX
  g.gain.gain.setTargetAtTime(peak, at, rise / 3)
  g.gain.gain.setTargetAtTime(0.0001, at + rise, fall / 3)
  g.tone.frequency.setTargetAtTime(rand(600, 950), at, rise / 3)
  g.tone.frequency.setTargetAtTime(380, at + rise, fall / 3)
  g.whistle.gain.setTargetAtTime(peak * 0.1, at + rise * 0.4, rise / 3)
  g.whistle.gain.setTargetAtTime(0.0001, at + rise + 0.5, fall / 3)
  const side = rand(-0.8, 0.8)
  g.pan.pan.setTargetAtTime(side, at, rise / 2)
  g.pan.pan.setTargetAtTime(-side * 0.6, at + rise, fall / 2)
  g.next = at + rise + fall * 0.7 + rand(1, 6)
}

/** Drop voices: each is a steady noise through its filters, silent until a drop opens its gain, so nothing is created per drop and no filter is ever started cold. */
const DROP_VOICES = 5

function dropVoices(r: Rig): DropVoice[] {
  return (r.drops ??= Array.from({ length: DROP_VOICES }, () => {
    const band = filter(r.ctx, 'bandpass', 1200, 0.35)
    const soft = filter(r.ctx, 'lowpass', 3000)
    const g = gain(r.ctx, 0)
    const pan = panner(r.ctx, 0)
    noise(r, r.white).connect(band).connect(soft).connect(g).connect(pan).connect(r.duck)
    return { band, soft, gain: g, pan, free: 0 }
  }))
}

/**
 * Drops landing on the glass. Each is a short soft burst of filtered noise, not a tone:
 * a dull tap of water on pane (a few hundred hertz to two kilohertz, wide band) with now and
 * then a heavier splat, so nothing rings or chimes. A few a second, spread out rather than
 * dropped in a clump, each fading in over a few milliseconds and out on a curve, so none of
 * them is a click.
 */
function glassDrops(r: Rig, rain: number) {
  const voices = dropVoices(r)
  // No floor: faint rain is a drop or none a second, so rain starting is a few drops that thicken, not a burst.
  const count = Math.floor(rain * 11 + Math.random())
  const t0 = r.ctx.currentTime
  for (let i = 0; i < count; i++) {
    const at = t0 + (i + Math.random() * 0.8) / count
    // A voice still ringing out its last drop is left alone: a drop is skipped rather than stacked.
    const v = voices.find((x) => x.free <= at)
    if (!v) continue
    const heavy = Math.random() < 0.12
    v.band.frequency.setValueAtTime(heavy ? rand(350, 700) : rand(700, 2100), at)
    v.soft.frequency.setValueAtTime(heavy ? 1600 : 3000, at)
    v.pan.pan.setValueAtTime(rand(-0.9, 0.9), at)
    const peak = (heavy ? rand(0.2, 0.4) : rand(0.06, 0.2)) * (0.25 + 0.75 * rain) * RAIN_MIX
    const attack = heavy ? 0.014 : 0.008
    const len = heavy ? rand(0.05, 0.1) : rand(0.02, 0.045)
    const g = v.gain.gain
    g.setValueAtTime(0, at)
    g.linearRampToValueAtTime(peak, at + attack)
    g.setTargetAtTime(0, at + attack, len / 3)
    v.free = at + attack + len * 2.5
    r.dropCount++
  }
}

function tick() {
  const r = rig
  if (!r || r.ctx.state !== 'running') return
  const t = r.ctx.currentTime
  for (const g of r.gusts) if (g.next < t + 1.5) gust(g, Math.max(g.next, t))
  const wind = clamp(0.4 + WEATHER.wind / 12, 0.4, 1.3)
  r.airGain.gain.setTargetAtTime((0.32 + 0.1 * wind) * WIND_MIX, t, WEATHER_TAU)
  r.windGain.gain.setTargetAtTime(1.1 * wind * WIND_MIX, t, WEATHER_TAU)
  // Rain follows its intensity continuously (no on/off threshold); how exposed you are is the room gain.
  const rain = clamp(SKY.uRain.value)
  r.rainGain.gain.setTargetAtTime(rain * RAIN_MIX, t, WEATHER_TAU)
  if (rain > 0.01) glassDrops(r, rain)
}

/** Follow where the listener is: out on the terrace it is all heard, indoors with the glass shut next to nothing, and between the two a slow fade. */
function listen() {
  const r = rig
  if (r && r.ctx.state === 'running') r.room.gain.setTargetAtTime(EARS.air, r.ctx.currentTime, ROOM_TAU)
}

/** The bong's high (station/high.ts) as the bed last had it. */
let hazed = 0

/** While he is high the bed plays a little slower and duller: the top filter comes down and the noise voices slow by up to 13%. It eases back by itself as the high fades. */
function haze() {
  const r = rig
  if (!r || r.ctx.state !== 'running') return
  const k = highLevel()
  if (Math.abs(k - hazed) < 0.01 && (k > 0 || hazed === 0)) return
  hazed = k
  const t = r.ctx.currentTime
  r.top.frequency.setTargetAtTime(BED_LOWPASS - 4300 * k, t, 0.6)
  for (const v of r.voices) v.playbackRate.setTargetAtTime(1 - 0.13 * k, t, 0.6)
}

let beat = 0
/** A quarter-second pulse: the room follows the listener at once, the weather and gusts once a second. */
function step() {
  listen()
  haze()
  if (beat++ % 4 === 0) tick()
}

/** Put every ambient bus (this bed's, the pool's, the terrace's) and the ducking where the setting and the voice want them. */
function apply() {
  const quiet = current.muted || current.level === 0 || masterMuted()
  // Music: the bed goes to nothing (and is then stopped, see hush) however the slider stands.
  setAmbientBus(current.level, quiet || musicPlaying, musicPlaying ? MUSIC_FADE / 4 : undefined)
  const r = rig
  if (!r) return
  r.duck.gain.setTargetAtTime(speaking ? DUCK : 1, r.ctx.currentTime, 0.4)
  // Nothing to compute while it can't be heard.
  if (quiet && r.ctx.state === 'running') {
    const ctx = r.ctx
    setTimeout(() => {
      if (current.muted || current.level === 0 || masterMuted()) void ctx.suspend().catch(() => {})
    }, 1500)
  } else if (!quiet && r.ctx.state === 'suspended') {
    void r.ctx.resume().catch(() => {})
  }
}

onVoiceVolume(apply)
apply()

function open() {
  if (rig) return
  try {
    const ctx = new AudioContext({ latencyHint: 'playback' })
    rig = build(ctx)
    hazed = 0
    void ctx.resume().catch(() => {})
    apply()
    tickTimer = setInterval(step, 250)
    tick()
  } catch {
    /* no Web Audio here: the room stays quiet */
  }
}

/** Fade the bed out, then close its context: every noise, gust, wind and rain node is stopped and disconnected, not just muted. */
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
    tickTimer = setInterval(step, 250)
    apply()
  } else if (!rig) open()
}

audioProbe('ambient:bed', () => (rig && rig.ctx.state !== 'closed' ? `mountain air, wind${SKY.uRain.value > 0.05 ? `, rain (${rig.dropCount} drops on the glass)` : ''}; context ${rig.ctx.state}, master ${rig.master.gain.value.toFixed(3)}` : null))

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
