// node --test src/lib/chatmemory.test.mjs — the chat and the unsent draft come back within the window, expire after it, and are capped.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, g
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  g = await vite.ssrLoadModule('/src/lib/chatmemory.ts')
})
after(() => vite.close())

const mem = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }
}
const H = 60 * 60 * 1000
const turn = (i) => ({ id: `t${i}`, role: i % 2 ? 'user' : 'jarvis', text: `line ${i}` })

test('the chat comes back inside the window and not after it', () => {
  const st = mem()
  g.saveChat([turn(1), turn(2)], st, 1000)
  assert.equal(g.loadChat(st, 1000 + 3 * H).length, 2)
  assert.equal(g.loadChat(st, 1000 + 5 * H).length, 0)
  assert.equal(st.getItem('jarvis.chat.v1'), null)
})

test('the window setting is 1 to 4 hours, default 4', () => {
  const st = mem()
  assert.equal(g.windowHours(st), 4)
  g.setWindowHours(1, st)
  g.saveChat([turn(1)], st, 0)
  assert.equal(g.loadChat(st, 2 * H).length, 0)
  g.setWindowHours(9, st)
  assert.equal(g.windowHours(st), 4)
})

test('only the latest 50 are kept', () => {
  const st = mem()
  g.saveChat(Array.from({ length: 80 }, (_, i) => turn(i)), st, 0)
  const back = g.loadChat(st, 1)
  assert.equal(back.length, 50)
  assert.equal(back[0].id, 't30')
  assert.equal(back.at(-1).id, 't79')
})

test('the draft is saved, expires with the window and is cleared when emptied', () => {
  const st = mem()
  g.saveDraft('half a thought', st, 0)
  assert.equal(g.loadDraft(st, H), 'half a thought')
  assert.equal(g.loadDraft(st, 5 * H), '')
  g.saveDraft('again', st, 0)
  g.saveDraft('', st, 1)
  assert.equal(g.loadDraft(st, 2), '')
})

test('damaged or foreign storage is ignored', () => {
  const st = mem()
  st.setItem('jarvis.chat.v1', '{nope')
  assert.deepEqual(g.loadChat(st, 0), [])
  st.setItem('jarvis.chat.v1', JSON.stringify({ at: 0, turns: [turn(1), { id: 1 }, null] }))
  assert.equal(g.loadChat(st, 1).length, 1)
})
