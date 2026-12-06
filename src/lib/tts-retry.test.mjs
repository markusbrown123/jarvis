// node --test src/lib/tts-retry.test.mjs — a sentence the OS voice is slow to start is spoken once, not twice.
// The un-wedge cancels and speaks again; the cancelled attempt's 'canceled' must not send the sentence to the
// cloud voice as well, or he says it over himself ("hey hey sir").
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const json = (body) => ({ ok: true, status: 200, json: async () => body })
const fetched = []
const heard = []
let pending = []
let vite, tts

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
    fetched.push(String(url))
    if (String(url).endsWith('/health')) return json({ stt: false, tts: false })
    throw new Error('no cloud voice in this test')
  }
  // The engine swallows the first utterance for a while (a voice still loading), then speaks whatever it is given.
  g.speechSynthesis = {
    getVoices: () => [],
    addEventListener() {},
    resume() {},
    pause() {},
    cancel() {
      for (const u of pending) setTimeout(() => u.onerror?.({ error: 'canceled' }), 5)
      pending = []
    },
    speak(u) {
      if (!heard.length && !pending.length && !g.__slowOnce) {
        g.__slowOnce = true
        pending.push(u)
        return
      }
      heard.push(u.text)
      setTimeout(() => u.onstart?.(), 5)
      setTimeout(() => u.onend?.(), 30)
    },
  }
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  await (await vite.ssrLoadModule('/src/lib/capabilities.ts')).probeCapabilities()
  tts = await vite.ssrLoadModule('/src/lib/tts.ts')
})

after(async () => {
  await vite?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

test('an utterance the engine is slow to start is spoken once, by the system voice', async () => {
  fetched.length = 0
  const spk = tts.createSpeaker()
  spk.say('Hey sir.')
  await spk.end()
  assert.deepEqual(heard, ['Hey, sir.'])
  assert.deepEqual(fetched.filter((u) => u.endsWith('/tts')), [], 'and not again over the cloud voice')
  assert.equal(tts.diag.nativeBroken, false)
})
