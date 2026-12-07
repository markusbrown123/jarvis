import { create } from 'zustand'
import { closeMusicMic, openMusicMic, peekMic, peekMusicMic } from './audio'
import { audioProbe, logActiveSources } from './audiolog'
import { BeatPulser, BeatTracker } from './beat'
import { useStore } from '../store'
import { wantSysAudio, watchSysAudio, type SysAudioState } from './bridge'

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
 * a muted mic stays muted. Ahead of the microphone, and behind a shared tab,
 * is the Mac's own sound: the bridge listens natively and streams a spectrum
 * (bridge/sysaudio.mjs), so Spotify's desktop app and anything else works
 * with no sharing at all once macOS has allowed it. The sound is analysed here and thrown away: no
 * recording, nothing sent anywhere.
 *
 * The tempo (60 to 200) and the beat's phase are found from the kick and
 * bass (40 to 150 Hz) and followed as the music drifts. It flashes at once:
 * the first kick that holds starts the clock on a provisional tempo (the last
 * good one, or 120), the first kicks snap its phase and their gaps set its
 * tempo, and the steady-tempo search takes over without a jump (beat.ts); a
 * click, a knock or a voice is never a kick, so they start nothing. When the
 * kicks are lost mid-song the clock coasts at the last tempo and keeps
 * listening; only silence stops it. Which beat is the one is the one the kicks
 * land on hardest, counted bar by bar.
 *
 * A record on the station's turntable is a known source. It plays in a
 * YouTube embed, which no page can tap (another origin), so when it starts —
 * or the music switch is turned on while it plays — and nothing better is
 * heard (a shared tab, the Mac's own sound), this tab's own sound is asked for
 * with this tab preselected. Until there is something to hear, and between
 * tracks, the pulse runs on a free clock at the last tempo (or 120), so the
 * room is never dark while the record plays.
 *
 * It stands down while he talks to JARVIS, while JARVIS answers (his own
 * voice is not music), while the mic is muted (unless a record is playing:
 * that is not the mic) and while Option is held, and ignores the instant of
 * every key press; the pulses fade out.
 */

export type MusicStatus = 'off' | 'muted' | 'opening' | 'denied' | 'blocked' | 'paused' | 'listening' | 'quiet'

/** Where "Sync to a tab" stands: `tab` is a live share with sound; `no-audio` is a share that came without any. */
export type ShareState = 'idle' | 'asking' | 'tab' | 'no-audio' | 'cancelled' | 'ended' | 'failed' | 'unsupported'

const TAB_STEPS = 'Choose the Chrome Tab, pick the Spotify tab and tick "Share tab audio".'

const KEY = 'jarvis.musicSync.v4'
const FFT = 1024

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

interface Saved {
  on: boolean
  /** The beat dot and tempo in the corner are folded away. The sync keeps running. */
  hidden: boolean
  /** He has said the microphone may be used for music even while JARVIS's own mic is muted. */
  mic: boolean
  /** Half time: the room pulses on every other beat (the one and the three), for slow-feeling music like jazz. */
  half: boolean
}

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    if (raw) return { on: raw.on === true, hidden: raw.hidden === true, mic: raw.mic === true, half: raw.half === true }
  } catch {
    /* unreadable or blocked — start on, like a first visit */
  }
  return { on: true, hidden: false, mic: false, half: false }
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
  share: ShareState
  /** The Mac's own sound, as the bridge's helper reports it. Only `running` is used as a source. */
  system: SysAudioState['state']
  /** What the helper says about itself when it is not running (the permission to allow, the build error). */
  sysNote: string
  /** A tab's sound is flowing into the analyser right now. */
  tab: boolean
  /** The "Sync to a tab" card is open: instructions, the level meter, the fallbacks. */
  guide: boolean
  /** Music is being heard: a locked tempo, or sound arriving from a shared tab. The ambient bed stands down on this. */
  music: boolean
  setGuide: (guide: boolean) => void
  setOn: (on: boolean) => void
  setHidden: (hidden: boolean) => void
  /** Allow (or stop allowing) the microphone for music while JARVIS's own mic is muted. Call it from a click. */
  setMic: (mic: boolean) => void
  setHalf: (half: boolean) => void
}

function persist(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ on: s.on, hidden: s.hidden, mic: s.mic, half: s.half }))
  } catch {
    /* per-browser preference only */
  }
}

const OFFSET_KEY = 'jarvis.musicSync.offsetMs'
/** Settings → Beat offset runs from -this to +this (milliseconds). */
export const BEAT_OFFSET_MAX = 200

/** Beat offset, ms: a trim on top of the latency the sync measures for itself. Positive puts the pulse later, negative earlier. 0 is the measured alignment. */
let offsetMs = (() => {
  try {
    const v = Number(localStorage.getItem(OFFSET_KEY))
    if (localStorage.getItem(OFFSET_KEY) !== null && Number.isFinite(v)) return clamp(Math.round(v), -BEAT_OFFSET_MAX, BEAT_OFFSET_MAX)
  } catch {
    /* unreadable or blocked: no trim */
  }
  return 0
})()

export function beatOffsetMs(): number {
  return offsetMs
}

export function setBeatOffsetMs(ms: number): void {
  offsetMs = clamp(Math.round(Number.isFinite(ms) ? ms : 0), -BEAT_OFFSET_MAX, BEAT_OFFSET_MAX)
  try {
    localStorage.setItem(OFFSET_KEY, String(offsetMs))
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
  share: 'idle',
  system: 'stopped',
  sysNote: '',
  tab: false,
  guide: false,
  music: false,
  setGuide: (guide) => set({ guide }),
  setOn: (on) => {
    set({ on, note: '' })
    persist(get())
    if (on) {
      // This runs inside his click: the one moment the browser lets the audio engine start and a share picker open.
      micFailedUntil = micRetryAt = 0
      micDenied = false
      prime()
      start()
      if (!liveShare()) void shareAudio(recordOn)
    } else stop()
  },
  setHidden: (hidden) => {
    set({ hidden })
    persist(get())
  },
  setHalf: (half) => {
    set({ half })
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

/** The Mac's sound, newest frame: the bridge sends the first 256 bins of a 1024-point spectrum at 48 kHz, as the page's own analyser would give. */
const SYS_RATE = 48000
/** `lag`: how old the newest sample of that spectrum is when it reaches the page (seconds): what the bridge reports plus SYS_CHUNK. */
const sys = { spec: new Uint8Array(512), db: -120, at: -10, running: false, lag: 0.03 }
/** ScreenCaptureKit hands the helper its audio in chunks of about this long before the bridge can see it. An assumption, not measured on this Mac: Beat offset trims it. */
const SYS_CHUNK = 0.02
let sysTracker: BeatTracker | null = null
let boundSys = false

watchSysAudio(
  (spectrum, db, lag) => {
    sys.spec.set(spectrum.subarray(0, 512))
    sys.db = db
    sys.at = performance.now() / 1000
    if (lag !== undefined) sys.lag += (lag + SYS_CHUNK - sys.lag) * 0.1
  },
  (s) => {
    sys.running = s.state === 'running'
    useMusicSync.setState({ system: s.state, sysNote: s.state === 'running' || s.state === 'stopped' ? '' : (s.message ?? '') })
  },
)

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
 * Ask the browser for a tab's audio (the Chrome Tab choice is preselected;
 * `self`, while a record plays: this tab, whose sound has the record in it).
 * Must be called from a click. The picture is not wanted and is stopped at
 * once; the sound goes to the analyser and nowhere else, never to the speakers.
 */
export async function shareAudio(self = recordOn): Promise<void> {
  const set = useMusicSync.setState
  if (!navigator.mediaDevices?.getDisplayMedia) {
    set({ share: 'unsupported', guide: true, note: "This browser cannot share a tab's sound. Use Chrome, or the microphone." })
    return
  }
  prime()
  set({ share: 'asking', guide: true, note: '' })
  // Chrome will not share audio alone; a one-pixel picture is asked for and dropped. Music must reach the analyser untouched.
  const ask = (video: MediaTrackConstraints | boolean) =>
    navigator.mediaDevices.getDisplayMedia({
      video,
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      selfBrowserSurface: self ? 'include' : 'exclude',
      preferCurrentTab: self,
      systemAudio: 'include',
    } as DisplayMediaStreamOptions)
  try {
    let s: MediaStream
    try {
      s = await ask({ displaySurface: 'browser', width: 1, height: 1, frameRate: 1 } as MediaTrackConstraints)
    } catch (err) {
      // A browser that dislikes the picture hints is asked again plainly.
      const name = (err as { name?: string } | null)?.name
      if (name !== 'OverconstrainedError' && name !== 'TypeError') throw err
      s = await ask(true)
    }
    const surface = (s.getVideoTracks()[0]?.getSettings() as { displaySurface?: string } | undefined)?.displaySurface
    s.getVideoTracks().forEach((t) => t.stop())
    if (!s.getAudioTracks().length) {
      s.getTracks().forEach((t) => t.stop())
      set({
        share: 'no-audio',
        guide: true,
        note:
          surface === 'window' || surface === 'monitor'
            ? `That was a ${surface === 'window' ? 'window' : 'screen'}, and Chrome only shares sound from a tab. ${TAB_STEPS}`
            : `That share had no sound. ${TAB_STEPS}`,
      })
      return
    }
    dropShare()
    shared = s
    s.getAudioTracks()[0].addEventListener('ended', () => {
      if (shared !== s) return
      shared = null
      unbind()
      set({ share: 'ended', tab: false, guide: true, note: 'The shared tab stopped (closed, or sharing was ended). Sync to a tab again to carry on.' })
    })
    set({ share: 'tab', tab: true, note: '' })
    unbind()
    prime()
  } catch (err) {
    // Closing the picker is a choice, not a failure.
    const cancelled = err instanceof DOMException && err.name === 'NotAllowedError'
    set({
      share: cancelled ? 'cancelled' : 'failed',
      guide: true,
      note: cancelled ? `No tab was shared. ${TAB_STEPS}` : 'The browser would not share a tab. Try again, or use the microphone.',
    })
  }
}

/** The Spotify desktop app is not a tab and cannot be captured; its web player is. Call from a click. */
export function openSpotifyWeb(): void {
  window.open('https://open.spotify.com', '_blank', 'noopener')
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
let musicWas = false
let lastSources = 0
/** The music microphone is being opened afresh because it went dead: still "no audio heard", not "opening". */
let reopening = false
/** How strongly each count of the bar lands, from the one. */
const ACCENT = [1, 0.45, 0.6, 0.45]
/** The pulse leaves this much of itself by the next beat (e^-DECAY) and takes this long to rise (seconds): never a jump. */
const DECAY = 3.5
const ATTACK = 0.025
/** A confirmed kick (beat.ts) reaches the tracker about this long after it sounded: which beat it belongs to is found by looking back this far. */
const ONSET_LATE = 0.085
/** The beats this frame is shown against: a smoothed frame time (seconds), the screen's share of the delay. */
let frameEma = 1 / 60
const pulser = new BeatPulser()
/** The beat count, and how hard the kicks have landed on each of the four counts lately: the heaviest is the one. */
let beatNo = 0
let downSlot = 0
const slotScore = [0, 0, 0, 0]
let barLocked = false
let peak = 0
let env = 0
const SENSITIVITY = 0.5
/** How fast the pulse comes up when the clock starts (no waiting for a lock: it flashes at once) and fades when it stands down (seconds). */
const GATE_IN = 0.08
const GATE_OUT = 0.6
let gate = 0
/** A record is playing on the station's turntable (musicPlaying). */
let recordOn = false
/** The last tempo the clock ran at: where the free clock runs. */
let lastBpm = 0
/** The free clock: while a record plays and nothing can be heard of it yet (blind), or the beat has gone between tracks (idle). */
const freePulser = new BeatPulser()
let freeAnchor = -1
let lastShot = -10
const FREE_BPM = 120
const BLIND = 0.6
const IDLE = 0.25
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

function listen(t: number): { stream: MediaStream | null; status: MusicStatus; system: boolean } {
  const phase = useStore.getState().phase
  // A shared tab first (clean, and the one he chose); then the Mac's own sound; otherwise the room, through the microphone.
  let stream = liveShare()
  const system = !stream && sys.running && t - sys.at < 1.5
  if (stream || system) closeMusicMic()
  if (!system && !stream) {
    const voice = peekMic()
    // A muted mic stays muted unless he has said, once, that music may use it.
    if (!voice && !useMusicSync.getState().mic) {
      closeMusicMic()
      return { stream: null, status: 'muted', system: false }
    }
    stream = peekMusicMic() ?? (voice && t < micFailedUntil ? voice : null)
    if (!stream) {
      openMic(t)
      return { stream: null, status: micDenied ? 'denied' : reopening ? 'quiet' : 'opening', system: false }
    }
  }
  // He is talking to JARVIS, or JARVIS is talking: that is not the music.
  if (phase === 'listening' || phase === 'waking' || phase === 'speaking' || altDown) return { stream, status: 'paused', system }
  return { stream, status: 'listening', system }
}

/**
 * Seconds the pulse sits after its beat so it is drawn as the beat is heard. The beat's time is when the
 * kick reached the analyser; the kick is heard `out` later (the speakers: the output device's own latency,
 * which Web Audio reports; none when the microphone hears the room), it is drawn a frame and a bit after
 * the pulse fires, and the Mac's own sound reaches the page `sys.lag` late. Beat offset is added on top.
 */
function latencyShift(system: boolean, acoustic: boolean): number {
  const out = acoustic ? 0 : ctx && ctx.outputLatency > 0 ? ctx.outputLatency + ctx.baseLatency : 0.03
  const screen = frameEma + 0.008
  return clamp(out - screen - (system ? sys.lag : 0), -0.3, 0.4) + offsetMs / 1000
}

function step(now: number) {
  raf = requestAnimationFrame(step)
  const t = now / 1000
  const dt = Math.min(0.1, Math.max(0.001, t - lastT))
  lastT = t
  if (dt < 0.05) frameEma += (dt - frameEma) * 0.05
  const st = useMusicSync.getState()
  const { stream, status: heard, system } = listen(t)
  // The audio engine can be closed from under us (a device change, a sleep): build it again.
  if (ctx?.state === 'closed') closeAudio()
  let status: MusicStatus = heard
  let bpm = 0
  let locked = false
  let hearing = false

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
  if (system && heard === 'listening') {
    sysTracker ??= new BeatTracker(SYS_RATE, 512)
    if (!boundSys || !wasListening) {
      if (!boundSys) useMusicSync.setState({ input: 'System audio (everything this Mac plays)' })
      boundSys = true
      sysTracker.reset()
      graceUntil = t + QUIET_AFTER
      flatFor = 0
    }
  } else boundSys = false
  wasListening = heard === 'listening'
  if (wasListening && !system && ctx && ctx.state !== 'running') {
    wake()
    status = 'blocked'
    wasListening = false
  }

  let spec: Uint8Array | null = null
  let trk: BeatTracker | null = null
  let db = -120
  if (wasListening && system && sysTracker) {
    spec = sys.spec
    trk = sysTracker
    db = sys.db
  } else if (wasListening && analyser && wave && spectrum && tracker) {
    analyser.getByteFrequencyData(spectrum)
    analyser.getByteTimeDomainData(wave)
    let sq = 0
    for (let i = 0; i < wave.length; i++) {
      const v = (wave[i] - 128) / 128
      sq += v * v
    }
    db = 20 * Math.log10(Math.sqrt(sq / wave.length) + 1e-6)
    spec = spectrum
    trk = tracker
  }

  if (spec && trk) {
    const level = clamp((db + 66) / 66, 0, 1)
    floorBeat.level += (level - floorBeat.level) * (1 - Math.exp(-dt / (level > floorBeat.level ? 0.03 : 0.12)))
    // A stream that delivers nothing at all, not even room noise, has died under us (the device was pulled, the Mac slept): open it afresh.
    let dev = 1
    if (!system && wave) {
      dev = 0
      for (let i = 0; i < wave.length; i++) dev = Math.max(dev, Math.abs(wave[i] - 128))
    }
    flatFor = dev === 0 ? flatFor + dt : 0
    if (flatFor > DEAD_AFTER && stream === peekMusicMic()) {
      flatFor = 0
      closeMusicMic()
      unbind()
      reopening = true
      micRetryAt = t + 3
    }

    trk.sensitivity = SENSITIVITY
    const f = trk.push(spec, t, !system && t - typedAt < TYPING_HOLD)
    if (level > 0.08 && !f.silent) heardAt = t
    hearing = t - heardAt < 1.5
    // The clock runs from the first kick (provisional, then locked) and coasts through a lost stretch; the tracker stops it on silence.
    locked = f.running
    bpm = f.bpm

    if (locked) {
      lastBpm = bpm
      freeAnchor = -1
      const period = 60 / bpm
      if (!barLocked) {
        barLocked = true
        beatNo = downSlot = 0
        slotScore.fill(0)
      }
      peak *= Math.exp((-dt * DECAY) / period)
      // Each pulse is placed on the kick that was heard (or the kick-steered grid when none was) and moved by the measured latency and Beat offset.
      const shot = pulser.push(f, t, dt, latencyShift(system, stream !== null && stream !== liveShare()))
      if (shot) {
        beatNo++
        for (let i = 0; i < 4; i++) slotScore[i] *= 0.96
        beatLog.push({ beat: shot.at, fired: t })
        if (beatLog.length > LOG) beatLog.shift()
        if (!offBeat()) floorBeat.beats++
        lastShot = shot.at
      }
      // A kick belongs to the beat it is nearest; the count it lands on hardest is the one.
      if (f.onset.bass > 0) {
        const w = pulser.beatOf(t - ONSET_LATE)
        if (w >= 0) {
          slotScore[(beatNo + w) & 3] += f.onset.bass
          let best = 0
          for (let i = 1; i < 4; i++) if (slotScore[i] > slotScore[best]) best = i
          if (slotScore[best] > slotScore[downSlot] * 1.25 + 0.3) downSlot = best
        }
      }
      if (shot && !offBeat()) peak = ACCENT[(beatNo - downSlot) & 3]
    } else {
      // No kick yet, or the music has stopped: a lone hit is not music, so nothing moves (but see the free clock below).
      barLocked = false
      pulser.reset()
      peak *= Math.exp(-dt * 6)
    }
    if (!hearing && t > graceUntil) status = 'quiet'
  } else {
    barLocked = false
    pulser.reset()
    peak *= Math.exp(-dt * 6)
    floorBeat.level *= Math.exp(-dt * 4)
  }

  // A record is playing but no beat is coming from it (nothing to hear yet, or between tracks): the free clock keeps the room moving at the last tempo, carrying on from the last pulse. Never while he or JARVIS is talking or Option is held.
  const phase = useStore.getState().phase
  const standDown = altDown || phase === 'listening' || phase === 'waking' || phase === 'speaking' || heard === 'paused'
  const free = recordOn && st.on && !locked && !standDown
  if (free) {
    const fb = lastBpm || FREE_BPM
    if (freeAnchor < 0) freeAnchor = t - lastShot < 2 ? lastShot : t
    const blind = !spec
    const shot = freePulser.push({ running: true, locked: false, bpm: fb, anchor: freeAnchor, kick: 0, kickAt: 0, ticks: 0, beat: false, phase: 0, silent: false, level: { bass: 0, mid: 0, high: 0 }, onset: { bass: 0, mid: 0, high: 0 } }, t, dt, 0)
    peak *= Math.exp((-dt * DECAY * fb) / 60)
    if (shot) {
      beatNo++
      lastShot = shot.at
      if (!offBeat()) {
        floorBeat.beats++
        peak = ACCENT[beatNo & 3] * (blind ? BLIND : IDLE)
      }
    }
  } else {
    freePulser.reset()
    if (!locked) freeAnchor = -1
  }

  // Up at once when the clock starts, eased away when it stands down.
  const open = (locked && !standDown) || free
  gate += ((open ? 1 : 0) - gate) * (1 - Math.exp(-dt / (open ? GATE_IN : GATE_OUT)))

  // Up in a few frames, down as smoothly as the beat's own fall: never a jump, never a flicker; at most 1, added on top of the room's own light.
  env = peak > env ? env + (peak - env) * (1 - Math.exp(-dt / ATTACK)) : peak
  floorBeat.pulse = Math.min(1, env) * gate
  floorBeat.live = floorBeat.pulse > 0.004

  // Sound from a shared tab is the music itself (the bed is not in it; the Mac's whole output is not that clean, so it needs a locked tempo like the microphone), so hearing it is enough; from the microphone only a locked tempo counts, since the room's own sound would otherwise be heard back.
  const tab = stream !== null && stream === liveShare()
  const music = wasListening && (locked || (tab && hearing))
  if (music) {
    // While music plays: say which audio sources are alive, once on arrival and then every 20 seconds.
    if (!musicWas || t - lastSources > 20) {
      lastSources = t
      logActiveSources(musicWas ? 'music still playing' : 'music started')
    }
  }
  musicWas = music

  // The panels show this; they do not need it sixty times a second.
  if (t - lastNote > 0.25 || status !== st.status) {
    lastNote = t
    const rounded = Math.round(bpm)
    const state = ctx?.state ?? 'none'
    if (status !== st.status || rounded !== st.bpm || locked !== st.locked || state !== st.engine || tab !== st.tab || music !== st.music) {
      useMusicSync.setState({ status, bpm: rounded, locked, engine: state, tab, music })
    }
  }
}

/**
 * A record starts or stops on the turntable. The sync is already on unless he switched it off (that stays his
 * choice). Starting the record wakes the audio engine, starts the free clock at once, and, when nothing better is
 * heard (a shared tab, the Mac's own sound) and this runs inside his click or key press, asks for this tab's sound,
 * which has the record in it. Stopping it ends the free clock; the pulse eases out by itself.
 */
export function musicPlaying(playing: boolean): void {
  recordOn = playing
  if (!playing || !useMusicSync.getState().on) return
  micFailedUntil = micRetryAt = 0
  prime()
  start()
  const now = performance.now() / 1000
  const system = sys.running && now - sys.at < 1.5
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation
  if (!liveShare() && !system && activation?.isActive) void shareAudio(true)
}

/** A tap on the one count (the Music popover): the clock takes `bpm` (0 keeps the tempo found) and counts this moment as the one. False when nothing is listening yet. */
export function tapBeat(bpm: number): boolean {
  const trk = boundSys ? sysTracker : tracker
  if (!trk || !trk.setTempo(bpm, performance.now() / 1000)) return false
  barLocked = true
  beatNo = downSlot = 0
  slotScore.fill(0)
  pulser.mark(performance.now() / 1000)
  peak = ACCENT[0]
  return true
}

/** Forget the taps: the tempo and the beat are found from the music again. */
export function unTapBeat(): void {
  const trk = boundSys ? sysTracker : tracker
  trk?.release()
  barLocked = false
}

/** In half time, the two and the four are not pulsed: only the one and the three are. */
function offBeat(): boolean {
  return useMusicSync.getState().half && ((beatNo - downSlot) & 1) !== 0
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
  wantSysAudio(true)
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
  wantSysAudio(false)
  boundSys = false
  altDown = false
  peak = env = gate = 0
  freeAnchor = -1
  freePulser.reset()
  barLocked = false
  floorBeat.pulse = floorBeat.level = 0
  floorBeat.live = false
  reopening = false
  musicWas = false
  beatLog.length = 0
  useMusicSync.setState({ status: 'off', bpm: 0, locked: false, engine: 'none', input: '', note: '', share: 'idle', system: 'stopped', sysNote: '', tab: false, guide: false, music: false })
}

if (useMusicSync.getState().on) start()

// The music analysis only listens: whatever it is fed ends at the analyser, which is connected to nothing.
audioProbe('musicsync:analyser', () => {
  if (boundSys) return 'system audio (macOS capture helper) -> analyser only, not connected to the speakers'
  if (!node || !bound) return null
  const kind = bound === shared ? 'tab capture' : bound === peekMusicMic() ? 'microphone (raw)' : 'voice microphone'
  return `${kind} "${useMusicSync.getState().input}" -> analyser only, not connected to the speakers`
})
