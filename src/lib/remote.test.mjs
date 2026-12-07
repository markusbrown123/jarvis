// node --test src/lib/remote.test.mjs — the Mac and the iPhone on one conversation, seen from one page.
// The real bridge.ts, remote.ts, store and speaker run (through Vite, so import.meta.env works) against the
// real room and a real WebSocket server; only the browser devices and the agent are stand-ins.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'
import { WebSocket } from 'ws'
import { startRoomServer } from '../../bridge/test/roomserver.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(check, what, ms = 3000) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (check()) return
    await sleep(15)
  }
  assert.fail(`timed out waiting for: ${what}`)
}

class FakeAudio {
  play() {
    setTimeout(() => { this.onplaying?.(); setTimeout(() => this.onended?.(), 10) }, 5)
    return Promise.resolve()
  }
  pause() {}
}
const json = (body) => ({ ok: true, status: 200, json: async () => body })

function installBrowser(bridgeUrl) {
  const g = globalThis
  g.window = g
  g.location = { hostname: 'localhost', port: '5180' }
  g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  g.matchMedia = () => ({ matches: false })
  g.Audio = FakeAudio
  g.WebSocket = WebSocket
  g.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16)
  g.cancelAnimationFrame = (id) => clearTimeout(id)
  g.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
  g.speechSynthesis = { getVoices: () => [], addEventListener() {}, resume() {}, pause() {}, cancel() {}, speak() {} }
  Object.defineProperty(g, 'navigator', { configurable: true, value: {} })
  URL.revokeObjectURL = () => {}
  g.fetch = async (url) => {
    url = String(url)
    if (url.endsWith('/health')) return json({ stt: true, tts: true })
    if (url.endsWith('/tts')) return { ok: true, status: 200, blob: async () => new Blob([new Uint8Array(10)]) }
    throw new Error(`unexpected fetch ${url}`)
  }
  process.env.VITE_BRIDGE_URL = bridgeUrl
}

let bridge, server, vite, store, remote, tts, caps
const events = { connection: [], syncs: [], settled: 0, takeovers: 0 }
let turnNo = 0

before(async () => {
  server = await startRoomServer()
  installBrowser(server.url)
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  caps = await vite.ssrLoadModule('/src/lib/capabilities.ts')
  tts = await vite.ssrLoadModule('/src/lib/tts.ts')
  store = (await vite.ssrLoadModule('/src/store.ts')).useStore
  bridge = await vite.ssrLoadModule('/src/lib/bridge.ts')
  remote = await vite.ssrLoadModule('/src/lib/remote.ts')
  await caps.probeCapabilities()

  store.getState().setPhase('dormant')
  bridge.watchConnection((s) => events.connection.push(s))
  bridge.watchSync((c) => events.syncs.push(c))
  bridge.watchRemote(
    remote.createRemoteTurns({
      takeOver: () => (events.takeovers++, ++turnNo),
      turn: () => turnNo,
      settled: () => {
        events.settled++
        store.getState().setPhase('dormant')
      },
    }),
  )
  await bridge.warmBridge()
})

after(async () => {
  await vite?.close()
  server?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

/** The iPhone: a plain socket on the same bridge. */
async function phone() {
  const ws = new WebSocket(server.url)
  const p = { ws, frames: [] }
  ws.on('message', (raw) => p.frames.push(JSON.parse(raw.toString())))
  await new Promise((r) => ws.once('open', r))
  p.ask = (text, id) => ws.send(JSON.stringify({ type: 'ask', text, id }))
  p.of = (t) => p.frames.filter((f) => f.type === t)
  return p
}

const turns = () => store.getState().turns.map((t) => [t.role, t.text])
const noAsk = { onText() {}, onTool() {} }

test('the first connection of the page is announced as opened, not rejoined', () => {
  assert.deepEqual(events.connection, ['open'])
})

let iphone
test('a question asked on the iPhone shows up here, and he is "talking" for as long as the answer lasts — silently', async () => {
  iphone = await phone()
  iphone.ask('tell me a long story', 'a1')
  await until(() => store.getState().phase === 'thinking' || store.getState().phase === 'tooling' || store.getState().phase === 'speaking', 'the question to arrive')
  assert.deepEqual(turns()[0], ['user', 'tell me a long story'])
  await until(() => store.getState().phase === 'speaking', 'the answer to start')
  assert.equal(remote.isTalking(), true, 'typing here now waits for him to finish')
  assert.equal(tts.speakingSince(), 0, 'nothing is spoken on this device: the one that heard the question answers it')
  assert.equal(turns().at(-1)[0], 'jarvis')
  assert.match(turns().at(-1)[1], /^Answer to tell me a long story\./)

  // The user hits keys here while he talks: nothing on this page, and nothing sent to the bridge, stops him.
  const interrupted = server.agent.interrupted
  await sleep(150)
  assert.equal(store.getState().phase, 'speaking')
  assert.equal(server.agent.interrupted, interrupted)

  server.agent.release()
  await until(() => events.settled === 1, 'the answer to end')
  assert.equal(remote.isTalking(), false, 'and once he stops, a typed message may go')
  assert.equal(turns().at(-1)[1], 'Answer to tell me a long story. More.')
})

test('this page can ask too: the iPhone sees it, and it is not shown twice here', async () => {
  const before = turns().length
  const got = []
  const { text } = await bridge.ask('what time is it', { onText: (d) => got.push(d), onTool() {} })
  assert.equal(text, 'Answer to what time is it. More.')
  await until(() => iphone.frames.some((f) => f.type === 'done' && f.remote), 'the iPhone to get the answer')
  assert.equal(iphone.of('heard').at(-1).text, 'what time is it')
  // The asking path owns its own transcript (App.respond); the remote path must not add to it.
  assert.equal(turns().length, before)
  assert.equal(events.takeovers, 1)
})

test('a whole answer relayed from the iPhone is never spoken here, however it arrives', async () => {
  const settled = events.settled
  const spoken = tts.diag.spoken
  const fetched = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url, ...rest) => (fetched.push(String(url)), realFetch(url, ...rest))
  iphone.ask('and now', 'a2')
  await until(() => events.settled === settled + 1, 'the answer to end')
  globalThis.fetch = realFetch
  assert.equal(turns().at(-1)[1], 'Answer to and now. More.')
  assert.equal(tts.diag.spoken, spoken, 'no sentence was handed to an engine')
  assert.deepEqual(fetched.filter((u) => u.endsWith('/tts')), [], 'and none was sent for synthesis')
  assert.equal(tts.speakingSince(), 0)
})

test('a question from the iPhone while this page is waiting on its own settles it quietly', async () => {
  const mine = bridge.ask('tell me a long story again', noAsk)
  await until(() => iphone.of('heard').some((f) => f.text === 'tell me a long story again'), 'the bridge to take it')
  iphone.ask('never mind, the news', 'a3')
  const { text } = await mine // resolves with what was said so far, not an error
  assert.match(text, /^Answer to tell me a long story again\./)
  await until(() => turns().some(([, t]) => t === 'never mind, the news'), 'the iPhone question to show here')
  assert.equal(server.room.size, 2)
})

test('an iPhone that leaves and comes back is not turned away, and this page is not disturbed', async () => {
  iphone.ws.close()
  await until(() => server.room.size === 1, 'the iPhone to go')
  assert.equal(bridge.isConnected(), true)
  const back = await phone()
  await until(() => back.of('ready').length === 1, 'it to be greeted')
  assert.equal(back.of('ready')[0].resumed, true)
  assert.equal(back.of('sync').length, 1)
  assert.equal(server.room.size, 2)
  assert.equal(bridge.isConnected(), true)
  back.ws.close()
})

test('this page dropping while the iPhone is still on rejoins the same conversation, and says so', async () => {
  const other = await phone()
  await until(() => server.room.size === 2, 'two pages')
  const started = server.agent.started
  server.room.all()[0].socket.terminate() // this page joined first
  await until(() => events.connection.includes('lost'), 'the loss to be noticed')
  await until(() => events.connection.at(-1) === 'rejoined', 'the page to rejoin', 6000)
  assert.equal(server.agent.started, started, 'no new conversation was started')
  assert.equal(other.ws.readyState, WebSocket.OPEN, 'the iPhone stayed connected throughout')
  other.ws.close()
})

test('a Telegram line lands in the chat at once, once, and touches neither his voice nor the phase', async () => {
  const seen = []
  bridge.watchFeed((epoch, item) =>
    store.getState().pushTurn({ id: `feed-${epoch}-${item.seq}`, role: item.role, text: item.text, source: item.source }),
  )
  const before = store.getState().turns.length
  const phase = store.getState().phase
  const takeovers = events.takeovers
  server.room.mirror({ source: 'phone', role: 'user', text: 'status?' })
  server.room.mirror({ source: 'phone', role: 'jarvis', text: 'All quiet, sir.' })
  await until(() => store.getState().turns.length === before + 2, 'both lines in the chat')
  const [u, j] = store.getState().turns.slice(-2)
  assert.deepEqual([u.role, u.text, u.source], ['user', 'status?', 'phone'])
  assert.deepEqual([j.role, j.text, j.source], ['jarvis', 'All quiet, sir.', 'phone'])
  assert.equal(store.getState().phase, phase)
  assert.equal(events.takeovers, takeovers)
  assert.equal(tts.speakingSince(), 0)
  seen.push(u.id, j.id)
  assert.equal(new Set(seen).size, 2)
})

test('after a reconnect the replayed lines are not shown twice, and a missed one is', async () => {
  const before = store.getState().turns.length
  // The page's socket drops; the bridge says something while it is away.
  for (const c of server.room.all()) c.socket.terminate()
  server.room.mirror({ source: 'job', role: 'jarvis', text: 'Job done while you were away.' })
  await until(() => store.getState().turns.length === before + 1, 'the missed line, replayed on reconnect', 8000)
  await sleep(200)
  const added = store.getState().turns.slice(before)
  assert.equal(added.length, 1, 'the two lines it already had were not repeated')
  assert.equal(added[0].text, 'Job done while you were away.')
  assert.equal(added[0].source, 'job')
})
