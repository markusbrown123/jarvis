import { create } from 'zustand'
import { closeMusicMic, openMusicMic, peekMic, peekMusicMic } from './audio'
import { BeatTracker } from './beat'
import { useStore } from '../store'

/**
 * Music for the floor pads and the room's lights: listens to whatever Markus
 * is playing, keeps a beat clock locked to it, and publishes `floorBeat` for
 * the station to read each frame (station/beatdrive.ts): one pulse, 0..1, with
 * a quick attack and a smooth decay on every beat, the one count of each bar
 * strongest and 2, 3 and 4 softer. Nothing else moves: no furniture, no
 * screens, no scene changes.
 *
 * On by default, and fully automatic: one switch, no tempo to type. The
 * preferred source is a tab's (or the system's) audio, which he shares with
 * the browser when he switches it on: clean, whatever the room is doing. The
 * fallback is the microphone, opened a second time with echo cancellation,
 * noise suppression and auto gain off (the voice stream has them on, which
 * is built to throw music away) — and only while JARVIS's own mic is open, so
 * a muted mic stays muted. The sound is analysed here and thrown away: no
 * recording, nothing sent anywhere.
 *
 * The tempo (60 to 200) and the beat's phase are found from the kick and
 * bass (40 to 150 Hz) and followed as the music drifts; nothing counts as a
 * beat until those kicks have repeated at a steady tempo for several seconds
 * (beat.ts), so typing, a knock or a voice does not start it. The pulse rides
 * the quarter-beat clock; which beat is the one is the one the kicks land on
 * hardest, counted bar by bar. It stands down while he talks to JARVIS, while JARVIS answers
 * (his own voice is not music), while the mic is muted and while Option is
 * held, and ignores the instant of every key press; the pulses fade out.
 */

export type MusicStatus = 'off' | 'muted' | 'opening' | 'denied' | 'blocked' | 'paused' | 'listening' | 'quiet'

const KEY = 'jarvis.musicSync.v4'
const FFT = 1024

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

interface Saved {
  on: boolean
  /** The beat dot and tempo in the corner are folded away. The sync keeps running. */
  hidden: boolean
  /** He has said the microphone may be used for music even while JARVIS's own mic is muted. */
  mic: boolean
}

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    if (raw) return { on: raw.on === true, hidden: raw.hidden === true, mic: raw.mic === true }
  } catch {
    /* unreadable or blocked — start on, like a first visit */
  }
  return { on: true, hidden: false, mic: false }
}

interface MusicSync extends Saved {
  status: MusicStatus
  /** The tempo found in the music, rounded. 0 until there is one. */
  bpm: number
  locked: boolean
  /** What the audio engine is doing: "running" is the only good answer. */
  engine: AudioContextState | 'none'
  /** Which input it is hearing, as the browser names it. */
  input: string
  /** Why it can't hear anything, when it can't. */
  note: string
  setOn: (on: boolean) => void
  setHidden: (hidden: boolean) => void
  /** Allow (or stop allowing) the microphone for music while JARVIS's own mic is muted. Call it from a click. */
  setMic: (mic: boolean) => void
}

function persist(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ on: s.on, hidden: s.hidden, mic: s.mic }))
  } catch {
    /* per-browser preference only */
  }
}

/** Until when the voice microphone stands in for a music one that would not open (seconds, performance.now()/1000). */
let micFailedUntil = 0
/** Not before when the music microphone may be asked for again. */
let micRetryAt = 0
let micDenied = false

export const useMusicSync = create<MusicSync>((set, get) => ({
  ...load(),
  status: 'off',
  bpm: 0,
  locked: false,
  engine: 'none',
  input: '',
  note: '',
  setOn: (on) => {
    set({ on, note: '' })
    persist(get())
    if (on) {
      // This runs inside his click: the one moment the browser lets the audio engine start and a share picker open.
      micFailedUntil = micRetryAt = 0
      micDenied = false
      prime()
      start()
      if (!liveShare()) void shareAudio()
    } else stop()
  },
  setHidden: (hidden) => {
    set({ hidden })
    persist(get())
  },
  setMic: (mic) => {
    micFailedUntil = micRetryAt = 0
    micDenied = false
    set({ mic, note: '' })
    persist(get())
    if (get().on) prime()
  },
}))

/** What the pads and lights read every frame. All 0..1; `live` is false once everything has faded out. */
export const floorBeat = {
  live: false,
  /** The beat as a pulse: a quick rise on the beat, a smooth fall after it. 1 on the one count of the bar, softer on 2, 3 and 4. */
  pulse: 0,
  /** The beat just fired, for the indicator. */
  beats: 0,
  /** How loud the input is right now, 0..1, for the live meter. */
  level: 0,
}

/** The last beats, newest last: when each fell on the clock and when its frame fired (seconds, performance.now()/1000). */
export const beatLog: { beat: number; fired: number }[] = []
const LOG = 128


// ---------------------------------------------------------------- audio

let ctx: AudioContext | null = null
let analyser: AnalyserNode | null = null
let node: MediaStreamAudioSourceNode | null = null
let bound: MediaStream | null = null
let spectrum: Uint8Array<ArrayBuffer> | null = null
let wave: Uint8Array<ArrayBuffer> | null = null
let tracker: BeatTracker | null = null
let shared: MediaStream | null = null

function liveShare(): MediaStream | null {
  return shared && shared.getAudioTracks().some((t) => t.readyState === 'live') ? shared : null
}

function engine() {
  ctx ??= new AudioContext()
  ctx.onstatechange = () => useMusicSync.setState({ engine: ctx?.state ?? 'none' })
  return ctx
}

/** Make the audio engine and ask it to run. Only a click, tap or key press can make a suspended one start. */
function prime() {
  const c = engine()
  void c.resume().then(() => useMusicSync.setState({ engine: c.state }))
  useMusicSync.setState({ engine: c.state })
}

function wake() {
  if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {})
}

function bind(stream: MediaStream) {
  unbind()
  const c = engine()
  wake()
  if (!analyser) {
    analyser = c.createAnalyser()
    analyser.fftSize = FFT
    analyser.smoothingTimeConstant = 0
    analyser.minDecibels = -90
    analyser.maxDecibels = -20
    spectrum = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
    wave = new Uint8Array(new ArrayBuffer(analyser.fftSize))
    tracker = new BeatTracker(c.sampleRate, analyser.frequencyBinCount)
  }
  node = c.createMediaStreamSource(stream)
  node.connect(analyser)
  bound = stream
  tracker?.reset()
  useMusicSync.setState({ input: stream.getAudioTracks()[0]?.label ?? '' })
}

function unbind() {
  node?.disconnect()
  node = null
  bound = null
}

function closeAudio() {
  unbind()
  if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {})
  ctx = null
  analyser = null
  spectrum = null
  wave = null
  tracker = null
}

function dropShare() {
  shared?.getTracks().forEach((t) => t.stop())
  shared = null
}

/**
 * Ask the browser for a tab's or the system's audio. Must be called from a
 * click. The picture is not wanted and is stopped at once.
 */
export async function shareAudio(): Promise<void> {
  const set = useMusicSync.setState
  try {
    // Chrome will not share audio alone; a one-pixel picture is asked for and dropped. Music must reach the analyser untouched.
    const opts = {
      video: { width: 1, height: 1, frameRate: 1 },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      selfBrowserSurface: 'exclude',
      systemAudio: 'include',
    } as DisplayMediaStreamOptions
    const s = await navigator.mediaDevices.getDisplayMedia(opts)
    s.getVideoTracks().forEach((t) => t.stop())
    if (!s.getAudioTracks().length) {
      s.getTracks().forEach((t) => t.stop())
      set({ note: 'No sound was shared (tick "Also share tab audio"): listening through the microphone.' })
      return
    }
    dropShare()
    shared = s
    s.getAudioTracks()[0].addEventListener('ended', () => {
      if (shared !== s) return
      shared = null
      unbind()
      set({ note: 'Tab audio stopped: listening through the microphone.' })
    })
    set({ note: '' })
    unbind()
    prime()
  } catch (err) {
    // Closing the picker is a choice, not a failure.
    set({ note: err instanceof DOMException && err.name === 'NotAllowedError' ? 'No tab audio shared: listening through the microphone.' : 'The browser would not share audio: listening through the microphone.' })
  }
}

// ---------------------------------------------------------------- loop

let raf = 0
let altDown = false
/** The last key press (seconds, performance.now()/1000): its click is not music. */
let typedAt = -10
let wasListening = false
let lastT = 0
let lastNote = 0
let heardAt = -10
let openingMic = false
let graceUntil = 0
let flatFor = 0
/** The music microphone is being opened afresh because it went dead: still "no audio heard", not "opening". */
let reopening = false
/** How strongly each count of the bar lands, from the one. */
const ACCENT = [1, 0.45, 0.6, 0.45]
/** The pulse leaves this much of itself by the next beat (e^-DECAY) and takes this long to rise (seconds). */
const DECAY = 3.5
const ATTACK = 0.025
/** The beat count, and how hard the kicks have landed on each of the four counts lately: the heaviest is the one. */
let beatNo = 0
let downSlot = 0
const slotScore = [0, 0, 0, 0]
let barLocked = false
let peak = 0
let env = 0
const SENSITIVITY = 0.5
/** How long nothing may be heard before it is called out, and how long a stream may be digital silence before it is opened afresh. */
const TYPING_HOLD = 0.25
const QUIET_AFTER = 3
const DEAD_AFTER = 4

function onKey(e: KeyboardEvent) {
  if (e.type === 'keydown') typedAt = performance.now() / 1000
  if (e.key === 'Alt') altDown = e.type === 'keydown'
}

function onBlur() {
  altDown = false
}

function openMic(t: number) {
  if (openingMic || t < micRetryAt) return
  openingMic = true
  const hadVoice = Boolean(peekMic())
  openMusicMic()
    .then(() => {
      micDenied = false
      useMusicSync.setState({ note: '' })
      // Two streams from one microphone should live side by side. If opening this one took the voice one with it, say so and stand down for a while.
      if (hadVoice && !peekMic()) {
        closeMusicMic()
        micRetryAt = micFailedUntil = performance.now() / 1000 + 30
        useMusicSync.setState({ note: "Opening the microphone a second time cut off JARVIS's own. Use tab audio instead." })
      }
    })
    .catch((err: unknown) => {
      const now = performance.now() / 1000
      const name = err instanceof DOMException ? err.name : ''
      micDenied = name === 'NotAllowedError' || name === 'SecurityError'
      // Asked again every few seconds, so allowing the microphone in the browser (or plugging one in) is picked up without a refresh.
      micRetryAt = now + (micDenied ? 3 : 5)
      micFailedUntil = hadVoice ? now + 30 : 0
      useMusicSync.setState({
        note: micDenied
          ? 'The browser is blocking the microphone: allow it from the address bar and this picks up by itself.'
          : hadVoice
            ? 'The microphone could not be opened without voice processing; listening through the voice microphone instead (tab audio works much better).'
            : 'No microphone could be opened; trying again.',
      })
    })
    .finally(() => {
      openingMic = false
    })
}

function listen(t: number): { stream: MediaStream | null; status: MusicStatus } {
  const phase = useStore.getState().phase
  // Tab or system audio when he has shared it; otherwise the room, through the microphone.
  let stream = liveShare()
  if (stream) closeMusicMic()
  else {
    const voice = peekMic()
    // A muted mic stays muted unless he has said, once, that music may use it.
    if (!voice && !useMusicSync.getState().mic) {
      closeMusicMic()
      return { stream: null, status: 'muted' }
    }
    stream = peekMusicMic() ?? (voice && t < micFailedUntil ? voice : null)
    if (!stream) {
      openMic(t)
      return { stream: null, status: micDenied ? 'denied' : reopening ? 'quiet' : 'opening' }
    }
  }
  // He is talking to JARVIS, or JARVIS is talking: that is not the music.
  if (phase === 'listening' || phase === 'waking' || phase === 'speaking' || altDown) return { stream, status: 'paused' }
  return { stream, status: 'listening' }
}

function step(now: number) {
  raf = requestAnimationFrame(step)
  const t = now / 1000
  const dt = Math.min(0.1, Math.max(0.001, t - lastT))
  lastT = t
  const st = useMusicSync.getState()
  const { stream, status: heard } = listen(t)
  // The audio engine can be closed from under us (a device change, a sleep): build it again.
  if (ctx?.state === 'closed') closeAudio()
  let status: MusicStatus = heard
  let bpm = 0
  let locked = false

  if (!stream && bound) unbind()
  if (stream && heard === 'listening') {
    if (stream !== bound) {
      bind(stream)
      graceUntil = reopening ? t : t + QUIET_AFTER
      flatFor = 0
      reopening = false
    } else if (!wasListening) {
      tracker?.reset()
      graceUntil = t + QUIET_AFTER
    }
  }
  wasListening = heard === 'listening'
  if (wasListening && ctx && ctx.state !== 'running') {
    wake()
    status = 'blocked'
    wasListening = false
  }

  if (wasListening && analyser && wave && spectrum && tracker) {
    analyser.getByteFrequencyData(spectrum)
    analyser.getByteTimeDomainData(wave)
    let sq = 0
    for (let i = 0; i < wave.length; i++) {
      const v = (wave[i] - 128) / 128
      sq += v * v
    }
    const db = 20 * Math.log10(Math.sqrt(sq / wave.length) + 1e-6)
    const level = clamp((db + 66) / 66, 0, 1)
    floorBeat.level += (level - floorBeat.level) * (1 - Math.exp(-dt / (level > floorBeat.level ? 0.03 : 0.12)))
    // A stream that delivers nothing at all, not even room noise, has died under us (the device was pulled, the Mac slept): open it afresh.
    let dev = 0
    for (let i = 0; i < wave.length; i++) dev = Math.max(dev, Math.abs(wave[i] - 128))
    flatFor = dev === 0 ? flatFor + dt : 0
    if (flatFor > DEAD_AFTER && stream === peekMusicMic()) {
      flatFor = 0
      closeMusicMic()
      unbind()
      reopening = true
      micRetryAt = t + 3
    }

    tracker.sensitivity = SENSITIVITY
    const f = tracker.push(spectrum, t, t - typedAt < TYPING_HOLD)
    if (level > 0.08 && !f.silent) heardAt = t
    const hearing = t - heardAt < 1.5
    locked = f.locked && hearing
    bpm = f.bpm

    if (locked) {
      const period = 60 / bpm
      if (!barLocked) {
        barLocked = true
        beatNo = downSlot = 0
        slotScore.fill(0)
      }
      if (f.beat) {
        beatNo++
        for (let i = 0; i < 4; i++) slotScore[i] *= 0.96
        beatLog.push({ beat: t - f.phase * period, fired: t })
        if (beatLog.length > LOG) beatLog.shift()
        floorBeat.beats++
      }
      // A kick belongs to the beat it is nearest; the count it lands on hardest is the one.
      if (f.onset.bass > 0) {
        slotScore[(beatNo + (f.phase > 0.5 ? 1 : 0)) & 3] += f.onset.bass
        let best = 0
        for (let i = 1; i < 4; i++) if (slotScore[i] > slotScore[best]) best = i
        if (slotScore[best] > slotScore[downSlot] * 1.25 + 0.3) downSlot = best
      }
      if (f.beat) {
        peak = ACCENT[(beatNo - downSlot) & 3]
      }
      peak *= Math.exp((-dt * DECAY) / period)
    } else {
      // No tempo yet, or none to find: a lone hit is not music, so nothing moves.
      barLocked = false
      peak *= Math.exp(-dt * 6)
    }
    if (!hearing && t > graceUntil) status = 'quiet'
  } else {
    barLocked = false
    peak *= Math.exp(-dt * 6)
    floorBeat.level *= Math.exp(-dt * 4)
  }

  // Up in a few frames, down as smoothly as the beat's own fall: never a jump, never a flicker.
  env = peak > env ? env + (peak - env) * (1 - Math.exp(-dt / ATTACK)) : peak
  floorBeat.pulse = env
  floorBeat.live = env > 0.004

  // The panels show this; they do not need it sixty times a second.
  if (t - lastNote > 0.25 || status !== st.status) {
    lastNote = t
    const rounded = Math.round(bpm)
    const state = ctx?.state ?? 'none'
    if (status !== st.status || rounded !== st.bpm || locked !== st.locked || state !== st.engine) {
      useMusicSync.setState({ status, bpm: rounded, locked, engine: state })
    }
  }
}

function start() {
  if (raf) return
  window.addEventListener('keydown', onKey, { capture: true })
  window.addEventListener('keyup', onKey, { capture: true })
  window.addEventListener('blur', onBlur)
  window.addEventListener('pointerdown', wake, { capture: true })
  window.addEventListener('keydown', wake, { capture: true })
  window.addEventListener('focus', wake)
  document.addEventListener('visibilitychange', wake)
  wasListening = false
  lastT = performance.now() / 1000
  raf = requestAnimationFrame(step)
}

function stop() {
  cancelAnimationFrame(raf)
  raf = 0
  window.removeEventListener('keydown', onKey, { capture: true })
  window.removeEventListener('keyup', onKey, { capture: true })
  window.removeEventListener('blur', onBlur)
  window.removeEventListener('pointerdown', wake, { capture: true })
  window.removeEventListener('keydown', wake, { capture: true })
  window.removeEventListener('focus', wake)
  document.removeEventListener('visibilitychange', wake)
  dropShare()
  closeMusicMic()
  closeAudio()
  altDown = false
  peak = env = 0
  barLocked = false
  floorBeat.pulse = floorBeat.level = 0
  floorBeat.live = false
  reopening = false
  beatLog.length = 0
  useMusicSync.setState({ status: 'off', bpm: 0, locked: false, engine: 'none', input: '', note: '' })
}

if (useMusicSync.getState().on) start()
