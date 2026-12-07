// node --test src/lib/bridge-reconnect.test.mjs — the bridge goes away for longer than one retry and comes back.
// The real bridge.ts runs (through Vite, so import.meta.env works) against a bare WebSocket server that is
// closed and then reopened on the same port, the way a self-restart or a build looks from the page.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'
import { WebSocketServer } from 'ws'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(check, ms, what) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (check()) return
    await sleep(25)
  }
  assert.fail(`timed out waiting for: ${what}`)
}

async function listen(port) {
  const wss = new WebSocketServer({ port, host: '127.0.0.1' })
  await new Promise((r) => wss.once('listening', r))
  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'ready', servers: [] }))
    // A bridge that answers the page's heartbeat, until `mute` makes it go quiet without closing.
    ws.on('message', (raw) => {
      if (!mute && raw.toString().includes('"ping"')) ws.send(JSON.stringify({ type: 'pong' }))
    })
  })
  return wss
}

let vite, bridge, wss, port
let mute = false
const states = []

before(async () => {
  wss = await listen(0)
  port = wss.address().port
  const g = globalThis
  g.window = g
  g.location = { hostname: 'localhost', port: '5180' }
  g.WebSocket = (await import('ws')).WebSocket
  process.env.VITE_BRIDGE_URL = `ws://127.0.0.1:${port}`
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  bridge = await vite.ssrLoadModule('/src/lib/bridge.ts')
  bridge.watchConnection((s) => states.push(s))
  await bridge.warmBridge()
})

after(async () => {
  wss?.close()
  await vite?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

test('the bridge is down for longer than the first retries: the page still gets back on its own', async () => {
  assert.equal(bridge.isConnected(), true)
  for (const c of wss.clients) c.terminate()
  wss.close()
  await until(() => states.includes('lost'), 3000, 'the drop to be noticed')

  await sleep(4500) // several failed dials — the old client made one and stopped
  assert.equal(bridge.isConnected(), false)

  wss = await listen(port)
  await until(() => bridge.isConnected(), 12000, 'the page to redial the restarted bridge')
  await until(() => states.includes('reconnected'), 3000, 'the reconnect to be announced')
})

test('a link that stays open but goes silent is cut by the heartbeat and redialled', async () => {
  bridge.tuneHeartbeat({ pingMs: 150, deadMs: 600, probeMs: 300 })
  // A fresh connection, so it runs on the short beat.
  const lostBefore = states.filter((s) => s === 'lost').length
  for (const c of wss.clients) c.terminate()
  await until(() => states.filter((s) => s === 'lost').length > lostBefore && bridge.isConnected(), 6000, 'a fresh connection on the short heartbeat')

  mute = true // still open on both ends, nothing answers
  const lost = states.filter((s) => s === 'lost').length
  const t0 = Date.now()
  assert.equal(bridge.isConnected(), true, 'looks fine until the heartbeat says otherwise')
  await until(() => states.filter((s) => s === 'lost').length > lost, 3000, 'the heartbeat to notice the stall')
  assert.ok(Date.now() - t0 >= 300, 'cut by the silence, not by a close from the server')
  assert.equal(bridge.isConnected(), false)

  mute = false
  await until(() => bridge.isConnected(), 6000, 'the page to redial by itself')
  assert.equal(states.at(-1), 'reconnected')
})
