// node --test src/lib/voice-recovery.test.mjs — a dropped mic / speech session, end to end.
// The real voice.ts, vad.ts, audio.ts and tts.ts run (loaded through Vite so import.meta.env works);
// only the browser devices and the network are faked. Nothing leaves the machine.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(check, ms, what) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (check()) return
    await sleep(25)
  }
  assert.fail(`timed out waiting for: ${what}`)
}

// ---- fake browser --------------------------------------------------------

const world = {
  level: 0, // what the microphone is "hearing", as an amplitude
  streams: [],
  micFailures: 0, // getUserMedia rejects this many times before working again
  micFailWith: 'NotFoundError',
  sttFailures: 0, // /stt answers 502 this many times
  sttCalls: 0,
  ttsMode: 'ok', // 'ok' | 'down'
  ttsCalls: [],
  spoken: [], // what the system voice was asked to say
  played: 0, // cloud audio elements started
  openedMics: 0,
}

function fakeTrack() {
  return { readyState: 'live', label: 'MacBook Pro Microphone', muted: false, stop() { this.readyState = 'ended' } }
}

class FakeAudioContext {
  state = 'running'
  destination = {}
  createMediaStreamSource() { return { connect() {}, disconnect() {} } }
  createMediaElementSource() { return { connect() {}, disconnect() {} } }
  createAnalyser() {
    return {
      fftSize: 1024,
      frequencyBinCount: 512,
      smoothingTimeConstant: 0,
      connect() {},
      getFloatTimeDomainData(buf) { buf.fill(world.level) },
      getByteFrequencyData(buf) { buf.fill(0) },
    }
  }
  resume() { this.state = 'running'; return Promise.resolve() }
  close() {
    if (this.state === 'closed') return Promise.reject(new DOMException('already closed', 'InvalidStateError'))
    this.state = 'closed'
    return Promise.resolve()
  }
}

class FakeMediaRecorder {
  static isTypeSupported() { return true }
  state = 'inactive'
  mimeType = 'audio/webm'
  start() { this.state = 'recording' }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob([new Uint8Array(20000)]) })
    this.onstop?.()
  }
}

class FakeAudio {
  constructor() { this.paused = false }
  play() {
    world.played++
    setTimeout(() => { this.onplaying?.(); setTimeout(() => this.onended?.(), 10) }, 5)
    return Promise.resolve()
  }
  pause() {}
}

class FakeUtterance {
  constructor(text) { this.text = text }
}

function installBrowser() {
  const g = globalThis
  g.window = g
  g.location = { hostname: 'localhost' }
  g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  g.AudioContext = FakeAudioContext
  g.MediaRecorder = FakeMediaRecorder
  g.Audio = FakeAudio
  g.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16)
  g.cancelAnimationFrame = (id) => clearTimeout(id)
  g.SpeechSynthesisUtterance = FakeUtterance
  g.speechSynthesis = {
    getVoices: () => [],
    addEventListener() {},
    resume() {},
    pause() {},
    cancel() {},
    speak(u) { world.spoken.push(u.text); setTimeout(() => { u.onstart?.(); setTimeout(() => u.onend?.(), 5) }, 5) },
  }
  Object.defineProperty(g, 'navigator', {
    configurable: true,
    value: {
      mediaDevices: {
        enumerateDevices: async () => [],
        async getUserMedia() {
          if (world.micFailures > 0) {
            world.micFailures--
            throw new DOMException('no such device', world.micFailWith)
          }
          world.openedMics++
          const track = fakeTrack()
          const stream = { getAudioTracks: () => [track], getTracks: () => [track], track }
          world.streams.push(stream)
          return stream
        },
      },
    },
  })
  URL.revokeObjectURL = () => {}
  g.fetch = async (url, init) => {
    url = String(url)
    if (url.endsWith('/health')) return json({ stt: true, tts: true })
    if (url.endsWith('/stt')) {
      world.sttCalls++
      if (world.sttFailures > 0) {
        world.sttFailures--
        return { ok: false, status: 502, json: async () => ({}) }
      }
      return json({ text: 'what time is it' })
    }
    if (url.endsWith('/tts')) {
      world.ttsCalls.push(JSON.parse(init.body))
      if (world.ttsMode === 'down') return { ok: false, status: 502, blob: async () => new Blob([]) }
      return { ok: true, status: 200, blob: async () => new Blob([new Uint8Array(10)]) }
    }
    throw new Error(`unexpected fetch ${url}`)
  }
}
const json = (body) => ({ ok: true, status: 200, json: async () => body })

// ---- harness -------------------------------------------------------------

let vite, voiceMod, ttsMod, capsMod, audioMod, voice
const events = { utterances: [], warns: [], errors: [] }
const handlers = {
  mode: () => 'command',
  talking: () => false,
  onWake() {},
  onSpeechStart() {},
  onPartial() {},
  onUtterance: (t) => events.utterances.push(t),
  onError: (m) => events.errors.push(m),
  onWarn: (m) => events.warns.push(m),
}

before(async () => {
  installBrowser()
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  capsMod = await vite.ssrLoadModule('/src/lib/capabilities.ts')
  voiceMod = await vite.ssrLoadModule('/src/lib/voice.ts')
  audioMod = await vite.ssrLoadModule('/src/lib/audio.ts')
  ttsMod = await vite.ssrLoadModule('/src/lib/tts.ts')
  await capsMod.probeCapabilities()
  voice = await voiceMod.startVoice(handlers)
})

after(async () => {
  voice?.stop()
  await vite?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

/** Say something into the (fake) microphone and wait for the words to come out. */
async function speak() {
  const before = events.utterances.length
  world.level = 0
  await sleep(500)
  world.level = 0.3
  await sleep(500)
  world.level = 0
  await until(() => events.utterances.length > before, 5000, 'a transcript to arrive')
}

const lastWarn = () => events.warns.findLast((w) => w !== null)

// ---- the tests -----------------------------------------------------------

test('baseline: speech becomes a transcript', async () => {
  assert.equal(voiceMod.diag.running, true)
  await speak()
  assert.equal(events.utterances.at(-1), 'what time is it')
})

test('mic device drops: the stream is re-acquired and transcripts resume', async () => {
  const opened = world.openedMics
  world.streams.at(-1).track.stop() // device unplugged / taken over
  await until(() => voiceMod.diag.running === false || world.openedMics > opened, 4000, 'the drop to be noticed')
  await until(() => voiceMod.diag.running && world.openedMics > opened, 8000, 'a fresh microphone stream')

  assert.equal(world.streams.at(-1).track.readyState, 'live', 'new stream is live')
  assert.notEqual(world.streams.at(-1), world.streams.at(-2), 'a new stream, not the dead one')
  assert.ok(events.warns.some((w) => /reconnecting the microphone/i.test(w ?? '')), 'HUD said it was reconnecting')
  assert.equal(events.errors.length, 0, 'no final error was shown')
  await speak()
  assert.equal(events.utterances.length, 2, 'transcripts resumed after the reconnect')
})

test('mic will not reopen at first: recovery keeps retrying until it does', async () => {
  const opened = world.openedMics
  const recoveries = voiceMod.diag.recoveries
  world.micFailures = 2
  world.streams.at(-1).track.stop()
  await until(() => voiceMod.diag.recoveries > recoveries, 15000, 'recovery to start')
  await until(() => voiceMod.diag.running && world.openedMics > opened, 20000, 'the mic to come back after failed attempts')

  assert.equal(world.micFailures, 0, 'the failed attempts were really made')
  assert.equal(events.errors.length, 0, 'failed attempts were not reported as final errors')
  await speak()
  assert.equal(events.utterances.length, 3, 'transcripts resumed after retries')
})

test('speech service drops for one request: the segment is retried, not lost', async () => {
  const calls = world.sttCalls
  world.sttFailures = 1
  await speak()
  assert.equal(world.sttCalls - calls, 2, 'one failed upload, one retry')
  assert.equal(events.utterances.at(-1), 'what time is it')
})

test('voice: ElevenLabs is retried with the same request before anything falls back', async () => {
  const downs = []
  const off = ttsMod.onCloudVoice((d) => downs.push(d))
  world.ttsCalls.length = 0
  world.spoken.length = 0
  world.ttsMode = 'down'
  const sp = ttsMod.createSpeaker()
  sp.push('Good evening, sir. ')
  setTimeout(() => { world.ttsMode = 'ok' }, 500) // recovers within the retry window
  await sp.end()

  assert.ok(world.ttsCalls.length >= 2, 'it retried')
  assert.ok(world.ttsCalls.every((c) => c.text === world.ttsCalls[0].text), 'same request every time')
  assert.equal(world.spoken.length, 0, 'the system voice never spoke')
  assert.deepEqual(downs, [], 'no fallback was announced')
  assert.equal(ttsMod.currentVoiceName(), 'ElevenLabs')
  off()
})

test('voice: when ElevenLabs truly fails, the fallback is shown, and he returns to his voice', async () => {
  const downs = []
  const off = ttsMod.onCloudVoice((d) => downs.push(d))
  world.ttsCalls.length = 0
  world.ttsMode = 'down'
  const sp = ttsMod.createSpeaker()
  sp.push('Still down, sir. ')
  await sp.end()

  assert.equal(world.ttsCalls.length, 3, 'three tries at the same voice first')
  assert.deepEqual(downs, [true], 'the HUD was told')
  assert.match(ttsMod.currentVoiceName(), /System voice/)
  assert.equal(world.spoken.length, 1, 'only then did the system voice speak')

  world.ttsMode = 'ok'
  const sp2 = ttsMod.createSpeaker()
  sp2.push('Back again, sir. ')
  await sp2.end()
  assert.deepEqual(downs, [true, false], 'told again when his voice returned')
  assert.equal(ttsMod.currentVoiceName(), 'ElevenLabs')
  assert.equal(world.spoken.length, 1, 'no further system-voice lines')
  off()
  assert.ok(lastWarn() !== undefined)
})

// ---- start-up, permission and the "tap to reconnect" fallback ---------------

/** Start a fresh voice with no microphone stream held, as after a restart or a sleep. */
async function coldStart() {
  voice.stop()
  audioMod.releaseMic()
  voice = await voiceMod.startVoice(handlers)
}

test('mic will not open at start-up: voice keeps trying and starts once it does', async () => {
  const opened = world.openedMics
  const errors = events.errors.length
  const heard = events.utterances.length
  world.micFailures = 2
  await coldStart()
  assert.equal(voiceMod.diag.running, false, 'red while it waits')
  await until(() => voiceMod.diag.running && world.openedMics > opened, 15000, 'the mic to open after failed attempts')

  assert.equal(world.micFailures, 0, 'the failed attempts were really made')
  assert.equal(events.errors.length, errors, 'never reported as a final error')
  assert.ok(events.warns.some((w) => /Microphone unavailable/.test(w ?? '')), 'HUD said it was reconnecting')
  assert.equal(events.warns.at(-1), null, 'and the warning cleared once it worked')
  await speak()
  assert.equal(events.utterances.length, heard + 1, 'transcripts flow after the late start')
})

test('tap to reconnect skips the wait', async () => {
  world.micFailures = 3 // the natural backoff would take about eight seconds
  const t0 = Date.now()
  await coldStart()
  await until(() => {
    voiceMod.reconnectVoice()
    return voiceMod.diag.running
  }, 6000, 'the tapped retries to get through')
  assert.ok(Date.now() - t0 < 5000, `reconnected in ${Date.now() - t0}ms, well under the backoff`)
  assert.equal(world.micFailures, 0)
})

test('permission refused: it waits for a tap rather than hammering, then recovers', async () => {
  world.micFailures = 1
  world.micFailWith = 'NotAllowedError'
  await coldStart()
  const opened = world.openedMics
  await sleep(2500)
  assert.equal(world.openedMics, opened, 'no retry without a tap')
  assert.equal(voiceMod.diag.running, false)
  assert.ok(events.warns.some((w) => /tap to reconnect/.test(w ?? '')), 'HUD said what to do')

  world.micFailWith = 'NotFoundError'
  voiceMod.reconnectVoice()
  await until(() => voiceMod.diag.running && world.openedMics > opened, 5000, 'the tap to reopen the mic')
  await speak()
})

test('mid-session: a refused permission waits for a tap, not for ever', async () => {
  const opened = world.openedMics
  world.micFailures = 1
  world.micFailWith = 'NotAllowedError'
  world.streams.at(-1).track.stop()
  await until(() => events.warns.at(-1)?.includes('tap to reconnect'), 6000, 'the denial to be shown')
  assert.equal(voiceMod.diag.running, false)
  world.micFailWith = 'NotFoundError'
  voiceMod.reconnectVoice()
  await until(() => voiceMod.diag.running && world.openedMics > opened, 6000, 'the tap to reopen the mic')
  await speak()
})
