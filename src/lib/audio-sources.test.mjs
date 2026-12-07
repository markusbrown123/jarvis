// node --test src/lib/audio-sources.test.mjs — one reply is one audible source, and a speaker that was cancelled
// (a greeting replaced by the answer) never starts afterwards. Every audio start is logged with its source.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const json = (body) => ({ ok: true, status: 200, json: async () => body })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let live = new Set()
let vite, tts, log

before(async () => {
  const g = globalThis
  g.window = g
  g.location = { hostname: 'localhost', port: '5180' }
  g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  g.matchMedia = () => ({ matches: false })
  g.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16)
  g.cancelAnimationFrame = (id) => clearTimeout(id)
  g.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
  Object.defineProperty(g, 'navigator', { configurable: true, value: {} })
  g.fetch = async (url) => {
    if (String(url).endsWith('/health')) return json({ stt: false, tts: false })
    throw new Error('no cloud voice in this test')
  }
  g.speechSynthesis = {
    getVoices: () => [],
    addEventListener() {},
    resume() {},
    pause() {},
    cancel() {
      for (const u of live) {
        clearTimeout(u.t1)
        clearTimeout(u.t2)
        setTimeout(() => u.onerror?.({ error: 'canceled' }), 1)
      }
      live = new Set()
    },
    speak(u) {
      live.add(u)
      u.t1 = setTimeout(() => u.onstart?.(), 10)
      u.t2 = setTimeout(() => {
        live.delete(u)
        u.onend?.()
      }, 40)
    },
  }
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  await (await vite.ssrLoadModule('/src/lib/capabilities.ts')).probeCapabilities()
  tts = await vite.ssrLoadModule('/src/lib/tts.ts')
  log = await vite.ssrLoadModule('/src/lib/audiolog.ts')
})

after(async () => {
  await vite?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

test('one reply plays from one source, and nothing starts after it ends', async () => {
  const before = log.audioStarts().length
  const reply = tts.createSpeaker()
  for (const d of ['Good morning, sir. ', 'The markets are open. ', 'Shall I read the headlines?']) reply.push(d)
  await reply.end()
  await wait(250)

  const starts = log.audioStarts().slice(before)
  console.log(starts.map((s) => `${s.source}  ${s.detail}`).join('\n'))
  assert.equal(starts.length, 3, 'three sentences, three starts')
  assert.equal(new Set(starts.map((s) => s.source)).size, 1, 'all from the one speaker')
  assert.match(starts[0].source, /^speech:system#\d+$/)
})

test('a greeting cancelled by the answer never plays after it', async () => {
  const before = log.audioStarts().length
  const greeting = tts.createSpeaker()
  greeting.say('Hey sir.')
  const reply = tts.createSpeaker()
  greeting.cancel()
  reply.push('Right away, sir.')
  await reply.end()
  await wait(250)

  const starts = log.audioStarts().slice(before)
  assert.deepEqual(starts.map((s) => s.detail), ['Right away, sir.'], 'only the answer is ever heard')
})
