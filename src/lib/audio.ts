/**
 * A single shared microphone stream plus an analyser, so the reactor can pulse
 * with the user's voice. Opening the mic more than once causes Chrome to drop
 * the earlier stream, so everything that needs audio goes through here.
 */

import { audioProbe } from './audiolog'

let stream: MediaStream | null = null
let ctx: AudioContext | null = null
let analyser: AnalyserNode | null = null
let buf: Uint8Array | null = null

const VOICE = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
}

const open = (deviceId?: string) =>
  navigator.mediaDevices.getUserMedia({
    audio: deviceId ? { ...VOICE, deviceId: { exact: deviceId } } : VOICE,
  })

/**
 * macOS hands the default input to a nearby iPhone (Continuity) whenever it
 * can, and that microphone is often unavailable by the time the page asks for
 * it — or it works, and JARVIS listens to a phone in another room. Prefer the
 * Mac's own microphone; any other input that isn't a phone will do.
 */
const PHONE = /iphone|ipad/i

const BUILT_IN = /macbook|built-in/i

async function localMic(): Promise<MediaDeviceInfo | null> {
  const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) =>
      d.kind === 'audioinput' &&
      d.deviceId !== 'default' &&
      d.deviceId !== 'communications' &&
      !PHONE.test(d.label),
  )
  return inputs.find((d) => BUILT_IN.test(d.label)) ?? inputs[0] ?? null
}

/** The request in flight, so two callers at once share one microphone. */
let opening: Promise<MediaStream> | null = null

export function getMic(): Promise<MediaStream> {
  // A device that was unplugged or taken over leaves a dead stream behind, and
  // handing that back is what made every "reconnect" reopen nothing.
  if (stream && stream.getAudioTracks().every((t) => t.readyState === 'ended')) releaseMic()
  if (stream) return Promise.resolve(stream)
  opening ??= openMic().finally(() => {
    opening = null
  })
  return opening
}

async function openMic(): Promise<MediaStream> {
  let s: MediaStream
  try {
    s = await open()
  } catch (err) {
    // A refused permission is final. Anything else may be the phone's mic
    // having gone away, so try the Mac's own before giving up.
    if (err instanceof DOMException && err.name === 'NotAllowedError') throw err
    const mic = await localMic()
    if (!mic) throw err
    s = await open(mic.deviceId)
  }
  // Always the built-in mic when there is one, whatever macOS chose as the
  // default (a phone, AirPods, a webcam). With no built-in, only move off a
  // phone.
  const label = s.getAudioTracks()[0]?.label ?? ''
  if (!BUILT_IN.test(label)) {
    const mic = await localMic()
    if (mic && (BUILT_IN.test(mic.label) || PHONE.test(label))) {
      try {
        const own = await open(mic.deviceId)
        s.getTracks().forEach((t) => t.stop())
        s = own
      } catch {
        // What macOS picked works; better than nothing.
      }
    }
  }
  stream = s
  return stream
}

/**
 * Let go of the microphone entirely, so the system's mic indicator goes out.
 * The next getMic() opens it afresh, and startAnalyser() rebuilds its graph.
 */
export function releaseMic(): void {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  void ctx?.close()
  ctx = null
  analyser = null
  buf = null
}

/** The microphone stream if it is open right now. Never opens it, so a muted mic stays muted. */
export function peekMic(): MediaStream | null {
  return stream && stream.getAudioTracks().some((t) => t.readyState === 'live') ? stream : null
}

/**
 * A second, unprocessed stream from the same microphone, for listening to music
 * (lib/musicsync.ts). The voice stream's echo cancellation, noise suppression
 * and auto gain are made to remove everything but speech, which is exactly
 * what hides a beat. Only opened while the voice mic is open, so a muted mic
 * stays muted.
 */
let music: MediaStream | null = null

export async function openMusicMic(): Promise<MediaStream> {
  if (music && music.getAudioTracks().some((t) => t.readyState === 'live')) return music
  const id = stream?.getAudioTracks()[0]?.getSettings().deviceId
  music = await navigator.mediaDevices.getUserMedia({
    audio: { ...(id ? { deviceId: { exact: id } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  })
  return music
}

export function peekMusicMic(): MediaStream | null {
  return music && music.getAudioTracks().some((t) => t.readyState === 'live') ? music : null
}

export function closeMusicMic(): void {
  music?.getTracks().forEach((t) => t.stop())
  music = null
}

/** Which microphone is actually open, for the diagnostics panel. */
export function micName(): string {
  return stream?.getAudioTracks()[0]?.label ?? ''
}

export async function startAnalyser(): Promise<void> {
  if (analyser) return
  const s = await getMic()
  ctx = new AudioContext()
  const src = ctx.createMediaStreamSource(s)
  analyser = ctx.createAnalyser()
  analyser.fftSize = 512
  analyser.smoothingTimeConstant = 0.75
  src.connect(analyser)
  buf = new Uint8Array(analyser.frequencyBinCount)
}

/** 0..1 loudness. Returns 0 before the analyser is up. */
export function micLevel(): number {
  if (!analyser || !buf) return 0
  analyser.getByteFrequencyData(buf as Uint8Array<ArrayBuffer>)
  let sum = 0
  // Skip the lowest bins — they're mostly rumble and mains hum.
  for (let i = 4; i < buf.length; i++) sum += buf[i]
  const avg = sum / (buf.length - 4) / 255
  // Voice sits low in this range; stretch it so the visuals actually move.
  return Math.min(1, avg * 3.2)
}

/** Analyser fed from an <audio> element, so the orb reacts while JARVIS talks. */
export function attachOutputAnalyser(el: HTMLAudioElement): () => number {
  const c = new AudioContext()
  const src = c.createMediaElementSource(el)
  const a = c.createAnalyser()
  a.fftSize = 512
  a.smoothingTimeConstant = 0.7
  src.connect(a)
  a.connect(c.destination)
  const b = new Uint8Array(a.frequencyBinCount)
  return () => {
    a.getByteFrequencyData(b as Uint8Array<ArrayBuffer>)
    let sum = 0
    for (let i = 2; i < b.length; i++) sum += b[i]
    return Math.min(1, sum / (b.length - 2) / 255 * 3)
  }
}

// Both microphone streams only feed analysers and the recogniser; neither is connected to the speakers.
audioProbe('mic:voice', () => (peekMic() ? `${micName()} (voice processing on) -> recogniser and analysers only` : null))
audioProbe('mic:music', () => (peekMusicMic() ? 'raw microphone -> beat analyser only' : null))
