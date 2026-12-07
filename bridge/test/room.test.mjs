// node --test bridge/test/room.test.mjs — the Mac and the iPhone open at once.
// Real WebSocket sockets (two clients on one server) and the real room; only the agent is a stand-in
// that follows the same room calls server.mjs makes for each turn.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { WebSocket } from 'ws'
import { startRoomServer } from './roomserver.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(check, what, ms = 2000) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (check()) return
    await sleep(10)
  }
  assert.fail(`timed out waiting for: ${what}`)
}

const { url, room, agent, close } = await startRoomServer()

/** A page: records every frame, notes if it was ever closed from the other end. */
async function page() {
  const ws = new WebSocket(url)
  const p = { ws, frames: [], closed: false }
  ws.on('message', (raw) => p.frames.push(JSON.parse(raw.toString())))
  ws.on('close', () => (p.closed = true))
  await new Promise((r) => ws.once('open', r))
  p.ask = (text, id) => ws.send(JSON.stringify({ type: 'ask', text, id }))
  p.of = (type) => p.frames.filter((f) => f.type === type)
  p.text = (filter = () => true) =>
    p.frames.filter((f) => f.type === 'text' && filter(f)).map((f) => f.delta).join('')
  return p
}

after(close)

let mac, phone
before(async () => {
  mac = await page()
  await until(() => mac.of('ready').length === 1, 'the Mac to be greeted')
})

test('the first page starts the session and is not told it is joining one', () => {
  assert.equal(agent.started, 1)
  assert.equal(mac.of('ready')[0].resumed, false)
  assert.equal(mac.of('sync').length, 0)
})

test('a second page joins beside the first: nobody is kicked, no new session', async () => {
  phone = await page()
  await until(() => phone.of('ready').length === 1, 'the phone to be greeted')
  await sleep(100)
  assert.equal(mac.closed, false)
  assert.equal(phone.closed, false)
  assert.equal(room.size, 2)
  assert.equal(agent.started, 1)
  assert.equal(phone.of('ready')[0].resumed, true)
})

test('either page can ask; the asker hears its own id, the other sees the same turn as remote', async () => {
  mac.ask('what time is it', 'a1')
  await until(() => mac.of('done').length === 1 && phone.of('done').length === 1, 'both pages to get the answer')

  // The Mac asked: its frames carry its own id and are not marked remote.
  assert.ok(mac.frames.filter((f) => f.type === 'text').every((f) => f.ask === 'a1' && !f.remote))
  // The phone sees the question and the same answer, marked remote, under an id that cannot be one of its own.
  const heard = phone.of('heard')
  assert.equal(heard.length, 1)
  assert.equal(heard[0].text, 'what time is it')
  assert.ok(heard[0].remote)
  assert.ok(phone.frames.filter((f) => f.type === 'text').every((f) => f.remote && f.ask === heard[0].ask))
  assert.notEqual(heard[0].ask, 'a1')
  assert.equal(phone.text(), mac.text())
  assert.equal(mac.text(), 'Answer to what time is it. More.')
  assert.equal(phone.of('tool')[0].name, 'mcp__x__look')

  // And the other way round.
  const before = mac.frames.length
  phone.ask('and the weather', 'a1') // the same local id on both pages must not collide
  await until(() => phone.of('done').length === 2 && mac.of('done').length === 2, 'the second answer')
  assert.equal(mac.frames.slice(before).filter((f) => f.type === 'heard')[0].text, 'and the weather')
  assert.ok(phone.frames.filter((f) => f.type === 'text' && !f.remote).every((f) => f.ask === 'a1'))
  assert.equal(room.size, 2)
  assert.equal(mac.closed || phone.closed, false)
})

test('panels, blades and interface commands reach every page', async () => {
  room.send({ type: 'panel', panel: { id: 'p1', hold: 'turn', title: 'Weather' } })
  room.send({ type: 'panel', panel: { id: 'p2', hold: 'sticky', title: 'Pinned' } })
  room.send({ type: 'blade', blade: { id: 'b1', hold: 'sticky', title: 'Article' } })
  room.send({ type: 'ui', op: 'theme', args: { name: 'red' } })
  await until(() => phone.of('panel').length === 2 && mac.of('panel').length === 2, 'panels on both pages')
  assert.equal(mac.of('blade').length, 1)
  assert.equal(phone.of('blade').length, 1)
  assert.equal(mac.of('ui').length, 1)
  assert.equal(phone.of('ui').length, 1)
})

test('a page that opens later catches up: the conversation, and the cards still up', async () => {
  const tablet = await page()
  await until(() => tablet.of('sync').length === 1, 'the catch-up')
  const sync = tablet.of('sync')[0]
  assert.deepEqual(
    sync.turns.map((t) => [t.role, t.text]),
    [
      ['user', 'what time is it'],
      ['jarvis', 'Answer to what time is it. More.'],
      ['user', 'and the weather'],
      ['jarvis', 'Answer to and the weather. More.'],
    ],
  )
  assert.deepEqual(sync.panels.map((p) => p.id), ['p1', 'p2'])
  assert.deepEqual(sync.blades.map((b) => b.id), ['b1'])
  assert.equal(mac.closed || phone.closed, false)
  tablet.ws.close()
  await until(() => room.size === 2, 'the tablet to leave')
  assert.equal(agent.closed, 0, 'one page leaving does not end the session')
})

test('the next question takes down the cards that were not pinned, as the page does', async () => {
  mac.ask('thanks', 'a2')
  await until(() => mac.of('done').length === 3, 'the answer')
  const late = await page()
  await until(() => late.of('sync').length === 1, 'the catch-up')
  assert.deepEqual(late.of('sync')[0].panels.map((p) => p.id), ['p2'])
  late.ws.close()
  await until(() => room.size === 2, 'the page to leave')
})

test('the same page asking again is a barge-in of its own, not another page cutting in', async () => {
  const stopped = agent.interrupted
  mac.ask('one', 'a3')
  mac.ask('two', 'a4')
  await until(() => mac.of('done').length >= 5, 'both answers')
  assert.equal(agent.interrupted, stopped)
})

test('a question from the other page while one is being answered supersedes it, and the first page settles', async () => {
  const stopped = agent.interrupted
  const doneBefore = mac.of('done').length
  mac.ask('tell me a long story', 'a5')
  await until(() => mac.text((f) => f.ask === 'a5') !== '', 'the story to start')
  const own = phone.of('done').filter((f) => !f.remote).length
  phone.ask('actually the news', 'a2')
  await until(() => phone.of('done').filter((f) => !f.remote).length > own, 'the phone to be answered')
  assert.equal(agent.interrupted, stopped + 1)
  // The Mac was told its turn is over, under its own id, so its page settles instead of failing.
  const told = mac.frames.slice(-12).filter((f) => f.type === 'done' && f.ask === 'a5')
  assert.ok(mac.of('done').length > doneBefore)
  assert.ok(told.length >= 1)
  assert.equal(mac.of('error').length, 0)
})

test('a page that reconnects joins the running session; closing the last one ends it, the next starts fresh', async () => {
  const startedBefore = agent.started
  mac.ws.close()
  await until(() => room.size === 1, 'the Mac to leave')
  assert.equal(phone.closed, false, 'the phone is not disturbed by the Mac leaving')
  assert.equal(agent.closed, 0)

  const mac2 = await page()
  await until(() => mac2.of('ready').length === 1, 'the Mac to come back')
  assert.equal(mac2.of('ready')[0].resumed, true, 'it is told the conversation carried on')
  assert.equal(mac2.of('sync').length, 1)
  assert.equal(agent.started, startedBefore, 'no new session')
  assert.equal(phone.closed, false)

  mac2.ask('still there?', 'a1')
  await until(() => mac2.of('done').length === 1 && phone.of('heard').some((f) => f.text === 'still there?'), 'the reply')

  phone.ws.close()
  mac2.ws.close()
  await until(() => room.size === 0, 'everyone to leave')
  assert.equal(agent.closed, 1)

  const fresh = await page()
  await until(() => fresh.of('ready').length === 1, 'a fresh page')
  assert.equal(agent.started, startedBefore + 1)
  assert.equal(fresh.of('ready')[0].resumed, false)
  assert.equal(fresh.of('sync').length, 0)
  fresh.ws.close()
  await until(() => room.size === 0, 'it to leave')
})

test('the camera is asked of the page he is talking to; turning the hands on is too', async () => {
  const a = await page()
  const b = await page()
  await until(() => room.size === 2 && b.of('ready').length === 1, 'two pages')
  b.ask('look at this', 'a1')
  await until(() => b.of('done').length === 1, 'the reply')
  assert.equal(room.target().socket.readyState, 1)
  room.send({ type: 'ui', op: 'hands', args: { enabled: true } })
  await sleep(50)
  assert.equal(b.of('ui').filter((f) => f.op === 'hands').length, 1)
  assert.equal(a.of('ui').filter((f) => f.op === 'hands').length, 0)
  a.ws.close()
  b.ws.close()
})

test('a line from another channel reaches every page at once, and a page that joins later is caught up', async () => {
  const a = await page()
  const b = await page()
  await until(() => room.size === 2 && b.of('ready').length === 1, 'two pages')
  room.mirror({ source: 'phone', role: 'user', text: 'how is the build?' })
  room.mirror({ source: 'phone', role: 'jarvis', text: 'Green, sir.' })
  await until(() => a.of('feed').length === 2 && b.of('feed').length === 2, 'both pages to get both lines')
  const line = a.of('feed')[1]
  assert.deepEqual(line.items.map((i) => [i.source, i.role, i.text]), [['phone', 'jarvis', 'Green, sir.']])
  assert.ok(line.items[0].seq > a.of('feed')[0].items[0].seq)
  assert.equal(a.of('done').length, 0, 'it is not a turn: nothing to answer or interrupt')

  const late = await page()
  await until(() => late.of('feed').length === 1, 'the late page to be caught up')
  assert.ok(late.of('feed')[0].items.some((i) => i.text === 'Green, sir.'))
  assert.equal(late.of('feed')[0].epoch, line.epoch)
  a.ws.close()
  b.ws.close()
  late.ws.close()
  await until(() => room.size === 0, 'everyone to leave')

  const back = await page()
  await until(() => back.of('feed').length === 1, 'a page that connects with nobody else there still gets them')
  back.ws.close()
})
