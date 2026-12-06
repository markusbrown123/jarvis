// node --test src/lib/voice-noninterrupt.test.mjs — while JARVIS talks, only his name cuts him off.
// The real voice.ts, vad.ts and tts.ts run (loaded through Vite so import.meta.env works); only the
// browser devices and the network are faked. Loud audio is a level spike on the fake microphone.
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

const world = {
  level: 0, // what the microphone is "hearing", as an amplitude
  stt: 'what time is it', // what the transcriber returns for the next segment
  sttCalls: 0,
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
  resume() { return Promise.resolve() }
  close() { this.state = 'closed'; return Promise.resolve() }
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
  play() {
    setTimeout(() => { this.onplaying?.(); setTimeout(() => this.onended?.(), 10) }, 5)
    return Promise.resolve()
  }
  pause() {}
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
  g.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
  g.speechSynthesis = { getVoices: () => [], addEventListener() {}, resume() {}, pause() {}, cancel() {}, speak() {} }
  Object.defineProperty(g, 'navigator', {
    configurable: true,
    value: {
      mediaDevices: {
        enumerateDevices: async () => [],
        async getUserMedia() {
          const track = { readyState: 'live', label: 'Test Microphone', muted: false, stop() { this.readyState = 'ended' } }
          return { getAudioTracks: () => [track], getTracks: () => [track] }
        },
      },
    },
  })
  URL.revokeObjectURL = () => {}
  g.fetch = async (url) => {
    url = String(url)
    if (url.endsWith('/health')) return json({ stt: true, tts: true })
    if (url.endsWith('/stt')) {
      world.sttCalls++
      return json({ text: world.stt })
    }
    if (url.endsWith('/tts')) return { ok: true, status: 200, blob: async () => new Blob([new Uint8Array(10)]) }
    throw new Error(`unexpected fetch ${url}`)
  }
}
const json = (body) => ({ ok: true, status: 200, json: async () => body })

let vite, voiceMod, ttsMod, voice
const seen = { speechStarts: 0, utterances: [], wakes: [] }

before(async () => {
  installBrowser()
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  const caps = await vite.ssrLoadModule('/src/lib/capabilities.ts')
  voiceMod = await vite.ssrLoadModule('/src/lib/voice.ts')
  ttsMod = await vite.ssrLoadModule('/src/lib/tts.ts')
  await caps.probeCapabilities()
  voice = await voiceMod.startVoice({
    mode: () => 'guard', // he is talking
    onWake: (t) => seen.wakes.push(t),
    onSpeechStart: () => seen.speechStarts++,
    onPartial() {},
    onUtterance: (t) => seen.utterances.push(t),
    onError() {},
  })
  await sleep(300) // let the noise floor settle on a quiet room
})

after(async () => {
  voice?.stop()
  await vite?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

/** Loud audio on the microphone for `ms`, then quiet, then wait for the segment to be dealt with. */
async function spike(ms, text) {
  world.stt = text
  const calls = world.sttCalls
  world.level = 0
  await sleep(150)
  world.level = 0.4
  await sleep(ms)
  world.level = 0
  if (ms >= 200) await until(() => world.sttCalls > calls, 5000, 'the segment to be transcribed')
  await sleep(300)
}

test('a keyboard clatter or click on the mic never cuts him off', async () => {
  const sessions = voiceMod.diag.sessions
  await spike(60, '') // one hard keystroke: too short to count as speech at all
  assert.equal(voiceMod.diag.sessions, sessions, 'a click is not even recorded')
  await spike(600, '[keyboard clicking]') // a loud burst of typing
  assert.equal(seen.speechStarts, 0)
})

test('loud ordinary speech over him does not cut him off', async () => {
  await spike(600, 'what time is it')
  assert.equal(seen.speechStarts, 0, 'no interruption')
  assert.deepEqual(seen.utterances, [], 'and it is not kept as the next request')
  assert.match(voiceMod.diag.dropped, /not his name/)
})

test('his own voice coming back through the mic does not cut him off', async () => {
  const echo = async (said) => {
    const sp = ttsMod.createSpeaker()
    sp.push('Jarvis is online and ready, sir. ')
    await sp.end()
    await spike(600, said)
  }
  await echo('Jarvis is online and ready')
  assert.equal(seen.speechStarts, 0)
  await echo('hey jarvis') // his name inside his own sentence, echoed: not the wake phrase
  assert.equal(seen.speechStarts, 0)
})

test('"Hey Jarvis" cuts him off', async () => {
  await sleep(2600) // past the echo tail of his last sentence
  await spike(600, 'Hey Jarvis, stop')
  assert.equal(seen.speechStarts, 1)
})
