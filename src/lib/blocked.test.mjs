// node --test src/lib/blocked.test.mjs — on the page, nothing naming Ridge Rd or Furman St opens as a blade or panel, shows in the chat, or reaches a speaker (until tomorrow morning).
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const mem = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }
}
const DAY = new Date(2026, 11, 7, 12).getTime()
const realNow = Date.now

let vite, store, san, blocked
before(async () => {
  globalThis.window = globalThis
  globalThis.localStorage = mem()
  Date.now = () => DAY
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  store = (await vite.ssrLoadModule('/src/store.ts')).useStore
  san = await vite.ssrLoadModule('/src/ui/sanitise.ts')
  blocked = await vite.ssrLoadModule('/src/lib/blocked.ts')
})
after(() => {
  Date.now = realNow
  return vite.close()
})

test('a blade or panel that names them is dropped before it is stored', () => {
  const s = () => store.getState()
  s().pushBlade({ id: 'b1', title: 'Rooms', kind: 'image', url: '/Users/m/RealEstate/Inbox/ridge-rd/photo-01.jpg', hold: 'turn' })
  s().pushBlade({ id: 'b2', title: 'Kitchen', kind: 'markup', html: '<p>Furman St kitchen</p>', hold: 'turn' })
  s().pushPanel({ id: 'p1', title: 'Furman St', html: '<p>x</p>', hold: 'turn' })
  assert.equal(s().blades.length, 0)
  assert.equal(s().panels.length, 0)
  s().pushBlade({ id: 'b3', title: 'Miami', kind: 'image', url: '/Users/m/RealEstate/Inbox/miami/p1.jpg', hold: 'turn' })
  assert.equal(s().blades.length, 1)
})

test('the chat shows nothing of them, even when the name arrives in pieces', () => {
  const s = () => store.getState()
  s().pushTurn({ id: 't1', role: 'jarvis', text: '' })
  for (const d of ['The Miami demo is ready. The Rid', 'ge R', 'd cuts are in. Next is Penfield.']) s().appendToTurn('t1', d)
  const t = s().turns.find((x) => x.id === 't1').text
  assert.ok(!/ridge/i.test(t), t)
  assert.match(t, /Miami demo is ready/)
  assert.match(t, /Penfield/)
})

test('markup naming them sanitises to nothing', () => {
  assert.equal(san.sanitisePanelHtml('<img src="/Users/m/RealEstate/Inbox/furman-st/p01.jpg">'), '')
})

test('the speaker drops a sentence that names them before it is queued or synthesised', async () => {
  const tts = await vite.ssrLoadModule('/src/lib/tts.ts')
  const calls = []
  const spoken = []
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text
    }
  }
  globalThis.speechSynthesis = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [],
    cancel() {},
    resume() {},
    addEventListener() {},
    speak(u) {
      spoken.push(u.text)
      setTimeout(() => u.onend?.({}), 1)
    },
  }
  globalThis.requestAnimationFrame ??= (f) => setTimeout(() => f(Date.now()), 5)
  globalThis.cancelAnimationFrame ??= (id) => clearTimeout(id)
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    calls.push(String(init?.body ?? url))
    throw new Error('no network in tests')
  }
  try {
    const spk = tts.createSpeaker()
    spk.say('Ridge Rd looks great.')
    spk.push('The Furman St kitchen is done. ')
    spk.flush()
    await new Promise((r) => setTimeout(r, 50))
    assert.deepEqual([...calls, ...spoken].filter((c) => /ridge|furman/i.test(c)), [])
    assert.equal(tts.speakingNow(), '')
    spk.say('Miami looks great.')
    await new Promise((r) => setTimeout(r, 50))
    assert.ok(calls.length + spoken.length > 0 || tts.speakingNow() !== '', 'the control sentence did reach the speaker')
    spk.cancel()
  } finally {
    globalThis.fetch = realFetch
  }
})
