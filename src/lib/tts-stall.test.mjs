// node --test src/lib/tts-stall.test.mjs — a clip that never ends must not keep him "speaking" (and the mic gated) for ever.
// The real tts.ts runs (loaded through Vite); only the audio element, the speech service and the network are faked.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const world = { played: 0, resumed: 0 }

// An element whose output context is suspended: play() "succeeds", the playhead never moves, nothing ever ends.
class StalledAudio {
  currentTime = 0
  paused = false
  play() {
    world.played++
    return Promise.resolve()
  }
  pause() {
    this.paused = true
    this.onpause?.()
  }
}

class FakeAudioContext {
  state = 'suspended'
  destination = {}
  currentTime = 0
  createGain() { return { gain: { value: 1, setTargetAtTime() {} }, connect() {} } }
  createMediaElementSource() { return { connect() {} } }
  createAnalyser() { return { fftSize: 0, frequencyBinCount: 8, connect() {}, getByteFrequencyData() {} } }
  resume() { world.resumed++; return Promise.resolve() }
}

const json = (body) => ({ ok: true, status: 200, json: async () => body })

let vite, ttsMod
before(async () => {
  const g = globalThis
  g.window = g
  g.location = { hostname: 'localhost' }
  g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  g.AudioContext = FakeAudioContext
  g.Audio = StalledAudio
  g.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16)
  g.cancelAnimationFrame = (id) => clearTimeout(id)
  g.speechSynthesis = { getVoices: () => [], addEventListener() {}, resume() {}, pause() {}, cancel() {}, speak() {} }
  Object.defineProperty(g, 'navigator', { configurable: true, value: { mediaDevices: {} } })
  URL.revokeObjectURL = () => {}
  g.fetch = async (url) => {
    url = String(url)
    if (url.endsWith('/health')) return json({ stt: true, tts: true })
    if (url.endsWith('/tts')) return { ok: true, status: 200, blob: async () => new Blob([new Uint8Array(10)]) }
    throw new Error(`unexpected fetch ${url}`)
  }
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  const caps = await vite.ssrLoadModule('/src/lib/capabilities.ts')
  ttsMod = await vite.ssrLoadModule('/src/lib/tts.ts')
  await caps.probeCapabilities()
})

after(async () => {
  await vite?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

test('a clip that never plays gives up, so end() settles and the speaking state clears', async () => {
  const sp = ttsMod.createSpeaker()
  sp.say('Good evening, sir.')
  const t0 = Date.now()
  await Promise.race([sp.end(), new Promise((_, rej) => setTimeout(() => rej(new Error('end() hung')), 12000))])
  assert.ok(world.played >= 1, 'the clip was started')
  assert.ok(world.resumed >= 1, 'the output context was nudged before giving up')
  assert.equal(ttsMod.diag.lastError, 'audio-stalled')
  assert.equal(ttsMod.speakingSince(), 0, 'nothing is "being spoken" any more')
  assert.ok(Date.now() - t0 < 10000, `settled in ${Date.now() - t0}ms`)
})
