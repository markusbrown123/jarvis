// node --test src/lib/startquality.test.mjs — the screen-size default for a first visit; a saved choice is untouched.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, q
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  q = await vite.ssrLoadModule('/src/lib/startquality.ts')
})
after(() => vite.close())

const rank = { low: 0, high: 1, ultra: 2 }

test('a 1440x900 screen starts lower than a 2560x1440 one', () => {
  const laptop = q.startGraphics({ width: 1440, height: 900, dpr: 2 })
  const big = q.startGraphics({ width: 2560, height: 1440, dpr: 2 })
  assert.equal(laptop, 'high')
  assert.equal(big, 'ultra')
  assert.ok(rank[laptop] < rank[big])
})

test('a 1080p monitor stays on ultra, a touch screen starts low, odd sizes fall back to ultra', () => {
  assert.equal(q.startGraphics({ width: 1920, height: 1080 }), 'ultra')
  assert.equal(q.startGraphics({ width: 390, height: 844, touch: true }), 'low')
  assert.equal(q.startGraphics({ width: 0, height: 0 }), 'ultra')
  assert.equal(q.startGraphics({ width: NaN, height: NaN }), 'ultra')
})

test('a saved choice is untouched by the default', async () => {
  const store = new Map([['jarvis.dashboard', JSON.stringify({ graphics: 'low', view: 'overview' })]])
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
  globalThis.window = { screen: { width: 1440, height: 900 }, devicePixelRatio: 2, matchMedia: () => ({ matches: false }) }
  const hub = await vite.ssrLoadModule('/src/hub/client.ts')
  assert.equal(hub.useHub.getState().prefs.graphics, 'low')
})
