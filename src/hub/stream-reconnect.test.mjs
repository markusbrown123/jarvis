// node --test src/hub/stream-reconnect.test.mjs — the dashboard's live stream drops, stalls, and is redialled by itself.
// The real client.ts runs (through Vite) against a fake EventSource and fake clocks.
import assert from 'node:assert/strict'
import test, { after, before, mock } from 'node:test'
import { createServer } from 'vite'

class FakeES {
  static all = []
  static CLOSED = 2
  constructor(url) {
    this.url = url
    this.readyState = 0
    this.listeners = {}
    FakeES.all.push(this)
  }
  addEventListener(name, fn) {
    ;(this.listeners[name] ??= []).push(fn)
  }
  close() {
    this.readyState = 2
  }
  emit(name, data = '{}') {
    for (const fn of this.listeners[name] ?? []) fn({ data })
  }
  open() {
    this.readyState = 1
    this.onopen?.()
  }
  fail(closed) {
    if (closed) this.readyState = 2
    this.onerror?.()
  }
}
const live = () => FakeES.all.filter((e) => e.readyState !== 2)

let vite, hub, client
const doc = { visibilityState: 'visible', handlers: {}, addEventListener(n, f) { this.handlers[n] = f } }
const win = {}

before(async () => {
  const g = globalThis
  g.window = g
  g.document = doc
  g.EventSource = FakeES
  g.location = { hostname: 'localhost', port: '5180' }
  g.localStorage = { getItem: () => null, setItem() {} }
  g.addEventListener = (n, f) => (win[n] = f)
  g.fetch = async () => ({ ok: true, json: async () => ({}) })
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  client = await vite.ssrLoadModule('/src/hub/client.ts')
  hub = client.useHub
})

after(async () => {
  mock.timers.reset()
  await vite?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

test('a stream the browser gave up on is dialled again on a backoff, and goes live', () => {
  client.connectHub()
  assert.equal(live().length, 1)
  live()[0].open()
  assert.equal(hub.getState().link, 'live')

  FakeES.all[0].fail(true) // the bridge went away and the browser will not retry
  assert.equal(hub.getState().link, 'down')
  assert.equal(live().length, 0)
  mock.timers.tick(1000)
  assert.equal(live().length, 1, 'one redial after the first delay')
  live()[0].fail(true)
  mock.timers.tick(1000)
  assert.equal(live().length, 0, 'the second wait is longer')
  mock.timers.tick(1000)
  assert.equal(live().length, 1)
  live()[0].open()
  live()[0].emit('state', JSON.stringify({ version: 1, jobs: {}, items: {}, projects: {}, previews: {}, activity: [] }))
  assert.equal(hub.getState().link, 'live')
})

test('a stream that is open but has stopped beating is cut and redialled', () => {
  const before = FakeES.all.length
  const es = live()[0]
  es.emit('beat')
  mock.timers.tick(30000)
  es.emit('beat') // beating, and well
  assert.equal(FakeES.all.length, before)
  mock.timers.tick(60000) // then nothing at all, though the socket claims to be open
  assert.equal(hub.getState().link, 'down')
  assert.equal(es.readyState, 2, 'the stalled stream is let go')
  assert.equal(live().length, 1)
  assert.ok(FakeES.all.length > before)
})

test('coming back to the tab while down dials at once', () => {
  live()[0].fail(false)
  assert.equal(hub.getState().link, 'down')
  const n = FakeES.all.length
  doc.handlers.visibilitychange()
  assert.equal(FakeES.all.length, n + 1)
  live()[0].open()
  assert.equal(hub.getState().link, 'live')
})
