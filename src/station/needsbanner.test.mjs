// node --test src/station/needsbanner.test.mjs — when the Needs-you banner shows, dismisses and clears.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, m
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  m = await vite.ssrLoadModule('/src/station/bannerlogic.ts')
})
after(() => vite.close())

const base = { cardKey: 'need-1', dismissed: [], introDone: true, screenUp: false }

test('an open Needs item shows the banner, in any mode', () => {
  assert.equal(m.bannerVisible(base), true)
})

test('dismissing hides that item but a different one shows; no item clears it', () => {
  assert.equal(m.bannerVisible({ ...base, dismissed: ['need-1'] }), false)
  assert.equal(m.bannerVisible({ ...base, cardKey: 'need-2', dismissed: ['need-1'] }), true)
  assert.equal(m.bannerVisible({ ...base, cardKey: null }), false)
  assert.equal(m.bannerVisible({ ...base, cardKey: undefined }), false)
})

test('it waits out the opening flight and a desk screen', () => {
  assert.equal(m.bannerVisible({ ...base, introDone: false }), false)
  assert.equal(m.bannerVisible({ ...base, screenUp: true }), false)
})

test('dismissed keys survive in sessionStorage and a broken storage reads as empty', () => {
  const store = new Map()
  globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }
  m.saveDismissed(['a', 'b'])
  assert.deepEqual(m.loadDismissed(), ['a', 'b'])
  globalThis.sessionStorage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.deepEqual(m.loadDismissed(), [])
  assert.doesNotThrow(() => m.saveDismissed(['x']))
})
