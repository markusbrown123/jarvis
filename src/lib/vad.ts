import { getMic } from './audio'

/**
 * Voice-activity detection and segment capture.
 *
 * This is the piece that makes the assistant reliable, and it exists because
 * the browser's SpeechRecognition does not. That API dies silently under
 * always-on use — Chrome throttles it, it stops firing events, and nothing you
 * can catch tells you it has gone deaf. Detecting that a human is speaking is
 * not a language problem, though; it is an energy problem, and energy on the
 * microphone signal is something we can measure ourselves, every frame, with no
 * black box that can quietly stop answering.
 *
 * So: a running-mean noise floor, a threshold above it, and a hysteresis gate.
 * When the signal crosses the threshold a fresh recorder starts; when it falls
 * quiet for long enough the recorder stops and hands back one self-contained
 * audio blob for the bridge to transcribe. The detection is instant and local
 * — that is what makes barge-in feel natural — and the words come back a moment
 * later from a real transcriber that cannot silently fail the way the browser
 * one did.
 *
 * Hearing himself is the one hard part. The microphone picks up JARVIS's own
 * voice through the speakers, and raw energy cannot tell that from the user.
 * Two things handle it: getUserMedia is asked for echo cancellation, which
 * removes most of the playback, and while he is speaking the trigger threshold
 * is raised so the residue that leaks through does not cross it. A text check
 * after transcription is the final backstop, in voice.ts.
 */

export type VadHandlers = {
  /** The signal crossed into speech. Instant. While he is talking this does not
   *  cut him off; the words are checked for his name once transcribed. */
  onStart: () => void
  /** Speech ended. The blob is one complete, decodable audio file. */
  onEnd: (audio: Blob, ms: number) => void
  /** 0..1 smoothed input level, for the caption/orb while capturing. */
  onLevel: (v: number) => void
  /** Capture is impossible — no microphone, or no MediaRecorder support. */
  onError: (message: string) => void
}

export type Vad = {
  stop: () => void
  /** End the segment being recorded now, as if the speaker had gone quiet.
   *  Resolves once its audio has been handed to onEnd (at once if there is
   *  none). Push-to-talk needs this: the key press is the end of the thought,
   *  and waiting out SILENCE_MS would lose the last words or delay the turn. */
  cut: () => Promise<void>
  /** Throw away the segment being recorded, unsent, and start listening
   *  fresh. Used when the mic starts to count for the user, so a recording
   *  that began on JARVIS's voice or room noise is not sent with their words. */
  drop: () => void
  /** Raise the trigger bar while JARVIS speaks, so his own playback leaking
   *  past echo cancellation does not register as the user talking. */
  setGuard: (on: boolean) => void
  live: () => boolean
  /** Live internals, for the diagnostics panel. */
  meter: () => { energy: number; floor: number; threshold: number; speaking: boolean }
  /** Whether the capture graph is actually alive. A detector that is not
   *  running looks exactly like a quiet room, so this is what tells them apart. */
  health: () => VadHealth
}

export type VadHealth = {
  ctx: AudioContextState | 'none'
  /** The microphone track: live, ended (device gone), or absent. */
  track: 'live' | 'ended' | 'none'
  /** The track is open but the OS is delivering no audio into it. */
  muted: boolean
  /** Milliseconds since the detector last took a reading. */
  stepAgeMs: number
  /** Milliseconds the AudioContext has been something other than running. */
  notRunningMs: number
}

const DEAD_VAD: Vad = {
  stop: () => {},
  cut: async () => {},
  drop: () => {},
  setGuard: () => {},
  live: () => false,
  meter: () => ({ energy: 0, floor: 0, threshold: 0, speaking: false }),
  health: () => ({ ctx: 'none', track: 'none', muted: false, stepAgeMs: 0, notRunningMs: 0 }),
}

// ---------------------------------------------------------------------------
// Tuning
// ---------------------------------------------------------------------------

/** How far above the noise floor the signal must rise to count as speech.
 *  The floor tracks the room, so this is a ratio, not an absolute level. */
const TRIGGER_OVER_FLOOR = 2.6
/** While he is speaking, demand this much more, so echo, keys and room noise
 *  are not even recorded. Only a clearly raised voice ("Hey Jarvis") gets in. */
const GUARD_BOOST = 4
/** Falling back below trigger×this ends the segment. Hysteresis stops a single
 *  dip mid-word from cutting a sentence in half. */
const RELEASE_RATIO = 0.6

/** Sustained energy for this long confirms speech rather than a knock or click. */
const START_MS = 110
/**
 * Quiet for this long ends the SEGMENT — which is no longer the same thing as
 * ending the turn.
 *
 * It used to be both, which is why this number was impossible to set: long
 * enough not to clip someone thinking mid-sentence meant every completed
 * question also sat waiting for nothing. Deciding whether the thought is
 * actually finished now happens a layer up, on the words rather than the
 * energy (see makeAssembler in voice.ts), so this can go back to being what it
 * should always have been — a cheap "have they stopped making noise" — and the
 * shorter window gets the transcript moving sooner.
 */
export const SILENCE_MS = 650
/** Nobody speaks one segment for this long; cut it and transcribe what we have. */
const MAX_MS = 20000

/** The floor adapts slowly upward (a fan spinning up) and quickly downward (a
 *  door closing), so it settles to genuine ambient noise without chasing speech. */
const FLOOR_UP = 0.0008
const FLOOR_DOWN = 0.02

function pickMime(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ]
  for (const m of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return m
    }
  }
  return ''
}

export async function startVad(h: VadHandlers): Promise<Vad> {
  let stream: MediaStream
  try {
    stream = await getMic()
  } catch (err) {
    h.onError(
      err instanceof DOMException && err.name === 'NotAllowedError'
        ? 'Microphone access denied — voice input is unavailable.'
        : 'No microphone available.',
    )
    return DEAD_VAD
  }

  if (typeof MediaRecorder === 'undefined') {
    h.onError('This browser cannot record audio — voice input is unavailable.')
    return DEAD_VAD
  }

  const mime = pickMime()
  const ctx = new AudioContext()
  // Some browsers start an AudioContext suspended even after a gesture; resume
  // is a no-op when it is already running.
  void ctx.resume()
  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  analyser.smoothingTimeConstant = 0.35
  source.connect(analyser)
  const buf = new Float32Array(analyser.fftSize)

  let stopped = false
  let guard = false
  let floor = 0.01
  let smoothEnergy = 0
  let threshold = 0

  // Segment state.
  let recorder: MediaRecorder | null = null
  let parts: Blob[] = []
  let armedAt = 0 // energy first rose; recording may be pre-rolling
  let speaking = false
  let speechStartedAt = 0
  let lastLoud = 0
  let raf = 0
  let lastStep = performance.now()
  let notRunningSince = 0
  let lastResume = 0

  const rms = (): number => {
    analyser.getFloatTimeDomainData(buf)
    let sum = 0
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
    return Math.sqrt(sum / buf.length)
  }

  const startRecorder = () => {
    parts = []
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
    } catch {
      recorder = new MediaRecorder(stream)
    }
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) parts.push(e.data)
    }
    recorder.start()
  }

  const discardRecorder = () => {
    if (!recorder) return
    try {
      recorder.ondataavailable = null
      if (recorder.state !== 'inactive') recorder.stop()
    } catch {
      /* already gone */
    }
    recorder = null
    parts = []
  }

  const endSegment = (done?: () => void) => {
    const rec = recorder
    const startedAt = speechStartedAt
    speaking = false
    speechStartedAt = 0
    if (!rec) {
      done?.()
      return
    }
    recorder = null

    const finalise = () => {
      const type = rec.mimeType || mime || 'audio/webm'
      const blob = new Blob(parts, { type })
      parts = []
      const ms = startedAt ? performance.now() - startedAt : 0
      h.onEnd(blob, ms)
      done?.()
    }
    rec.onstop = finalise
    try {
      if (rec.state !== 'inactive') rec.stop()
      else finalise()
    } catch {
      finalise()
    }
  }

  const step = () => {
    const now = performance.now()
    lastStep = now

    // Chrome suspends an AudioContext on its own (an output device change, the
    // tab going to the background) and a suspended analyser reads as silence
    // for ever — the mic light stays on and nothing is ever heard.
    if (ctx.state !== 'running') {
      if (!notRunningSince) notRunningSince = now
      if (now - lastResume > 1000) {
        lastResume = now
        void ctx.resume().catch(() => {})
      }
    } else {
      notRunningSince = 0
    }

    const energy = rms()
    smoothEnergy += (energy - smoothEnergy) * 0.5
    h.onLevel(Math.min(1, smoothEnergy * 12))

    // Adapt the floor only when we are confident this is not speech.
    if (!speaking && armedAt === 0) {
      const rate = smoothEnergy > floor ? FLOOR_UP : FLOOR_DOWN
      floor += (smoothEnergy - floor) * rate
      floor = Math.max(floor, 0.0015)
    }

    threshold = floor * TRIGGER_OVER_FLOOR * (guard ? GUARD_BOOST : 1)
    const release = threshold * RELEASE_RATIO

    if (!speaking) {
      if (smoothEnergy > threshold) {
        if (armedAt === 0) {
          // Onset: start recording immediately so the first phoneme is captured,
          // before we have even confirmed this is speech. If it turns out to be
          // a blip, the recorder is discarded and nothing was lost.
          armedAt = now
          startRecorder()
        } else if (now - armedAt >= START_MS) {
          // Confirmed. This is the moment barge-in fires.
          speaking = true
          speechStartedAt = armedAt
          lastLoud = now
          h.onStart()
        }
      } else if (armedAt !== 0) {
        // Rose and fell without confirming — a knock, a click, a lip smack.
        armedAt = 0
        discardRecorder()
      }
    } else {
      if (smoothEnergy > release) lastLoud = now
      const quietFor = now - lastLoud
      const runFor = now - speechStartedAt
      if (quietFor >= SILENCE_MS || runFor >= MAX_MS) {
        armedAt = 0
        endSegment()
      }
    }
  }

  const tick = () => {
    if (stopped) return
    raf = requestAnimationFrame(tick)
    step()
  }

  tick()

  // requestAnimationFrame does not run in a hidden or occluded window, which
  // would freeze detection while the mic light stays on. A slow timer takes
  // over whenever the frame loop has gone quiet.
  const fallback = setInterval(() => {
    if (!stopped && performance.now() - lastStep > 300) step()
  }, 250)

  return {
    stop: () => {
      if (stopped) return
      stopped = true
      cancelAnimationFrame(raf)
      clearInterval(fallback)
      discardRecorder()
      try {
        source.disconnect()
        ctx.close().catch(() => {})
      } catch {
        /* noop */
      }
    },
    cut: () =>
      new Promise<void>((resolve) => {
        armedAt = 0
        if (!speaking) {
          // Nothing confirmed as speech yet: at most a pre-roll blip.
          discardRecorder()
          resolve()
          return
        }
        endSegment(resolve)
      }),
    drop: () => {
      discardRecorder()
      speaking = false
      speechStartedAt = 0
      armedAt = 0
    },
    setGuard: (on) => {
      guard = on
    },
    live: () => !stopped,
    meter: () => ({ energy: smoothEnergy, floor, threshold, speaking }),
    health: () => {
      const track = stream.getAudioTracks()[0]
      return {
        ctx: ctx.state,
        track: !track ? 'none' : track.readyState === 'live' ? 'live' : 'ended',
        muted: Boolean(track?.muted),
        stepAgeMs: performance.now() - lastStep,
        notRunningMs: notRunningSince ? performance.now() - notRunningSince : 0,
      }
    },
  }
}
