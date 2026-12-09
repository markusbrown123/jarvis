// node --test src/lib/voice-quota.test.mjs — ElevenLabs answers 401 (out of credits): speech-to-text hands over to the
// browser recogniser with a visible chip, and text-to-speech goes to the backup voice at once, end to end.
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
  sttMode: 'quota', // 'quota': /stt answers 401 quota_exceeded
  recognisers: [], // browser SpeechRecognition sessions started
  ttsMode: 'quota', // 'quota': /tts answers 401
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

class FakeRecognition {
  constructor() { world.recognisers.push(this) }
  start() { setTimeout(() => this.onstart?.(), 5) }
  abort() { this.aborted = true; setTimeout(() => this.onend?.(), 5) }
  say(text) {
    const result = Object.assign([{ transcript: text }], { isFinal: true })
    this.onresult?.({ results: [result] })
  }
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
  g.SpeechRecognition = FakeRecognition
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
      return { ok: false, status: 401, text: async () => '{"detail":{"status":"quota_exceeded"}}', json: async () => ({}) }
    }
    if (url.endsWith('/tts')) {
      world.ttsCalls.push(JSON.parse(init.body))
      return { ok: false, status: 401, blob: async () => new Blob([]) }
    }
    throw new Error(`unexpected fetch ${url}`)
  }
}
const json = (body) => ({ ok: true, status: 200, json: async () => body })

// ---- harness -------------------------------------------------------------

let vite, voiceMod, ttsMod, capsMod, voice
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
  ttsMod = await vite.ssrLoadModule('/src/lib/tts.ts')
  await capsMod.probeCapabilities()
  voice = await voiceMod.startVoice(handlers)
})

after(async () => {
  voice?.stop()
  await vite?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

test('speech-to-text 401: a chip says what failed, and the browser recogniser takes over and is heard', async () => {
  assert.equal(voiceMod.diag.engine, 'elevenlabs')
  world.level = 0
  await sleep(500)
  world.level = 0.3
  await sleep(500)
  world.level = 0
  await until(() => world.recognisers.length > 0, 5000, 'the browser recogniser to start')
  const chip = events.warns.findLast((w) => w !== null)
  assert.match(chip, /Speech-to-text failed: ElevenLabs is out of credits/)
  assert.match(chip, /Say that again|say that again/)
  assert.equal(voiceMod.diag.engine, 'browser')
  assert.equal(world.sttCalls, 1, 'the dead service is asked once, not sentence after sentence')
  assert.equal(capsMod.caps().stt, false)

  world.recognisers.at(-1).say('what is on my list today')
  await until(() => events.utterances.length > 0, 8000, 'the browser to deliver the sentence')
  assert.equal(events.utterances.at(-1), 'what is on my list today')
  assert.equal(events.warns.at(-1), null, 'the chip clears once words get through')
})

test('text-to-speech 401: the backup voice speaks at once, and the dead cloud voice is not asked again', async () => {
  const first = ttsMod.createSpeaker()
  first.say('Good evening, sir.')
  await first.end()
  assert.equal(world.ttsCalls.length, 1, 'refused once, no retries')
  assert.ok(world.spoken.some((t) => /Good evening/.test(t)), 'the browser voice said it')
  assert.match(ttsMod.cloudVoiceRefusal(), /backup voice/)

  const second = ttsMod.createSpeaker()
  second.say('Another line, sir.')
  await second.end()
  assert.equal(world.ttsCalls.length, 1, 'no round trip before the next line')
  assert.ok(world.spoken.some((t) => /Another line/.test(t)))
})
