// node --test bridge/test/proactive.test.mjs — JARVIS speaks first: one short line, batched, rate limited, to the page or the phone, never the held names.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

process.env.JARVIS_DATA_DIR = mkdtempSync(join(tmpdir(), 'jarvis-proactive-'))
const p = await import('../hub/proactive.mjs')

const job = (id, state, over = {}) => ({ id, source: 'jarvis', project: 'jarvis', title: id, state, updatedAt: 1, ...over })
const item = (id, over = {}) => ({ id, source: 'test', project: 'jarvis', title: id, priority: 'P2', state: 'open', ...over })

function rig({ clients = 1, proactive = true, quiet = false, lastSeenAt = null, phone = {}, before = () => {} } = {}) {
  const r = { t: 1_000_000, timers: [], sent: [], texts: [], calls: [], activity: [], jobs: {}, items: {}, listeners: [], codeListeners: [], answer: 'shown' }
  r.state = () => ({ jobs: r.jobs, items: r.items, presence: { lastSeenAt: lastSeenAt ?? r.t }, phone: { proactive, awayMinutes: 10, reportWhen: 'away', reports: { jobs: true, needs: true }, telegram: { paired: true }, ...phone } })
  r.hub = {
    snapshot: () => r.state(),
    subscribe: (fn) => void r.listeners.push(fn),
    nextNeed: () => ({ queue: Object.values(r.items) }),
    activity: (a) => void r.activity.push(a.title),
  }
  r.code = { subscribe: (fn) => void r.codeListeners.push(fn) }
  const socket = { readyState: 1 }
  const open = Array.from({ length: clients }, () => ({ socket }))
  r.room = {
    size: clients,
    all: () => open,
    target: () => open[0],
    sendTo: (c, msg) => {
      r.sent.push(msg)
      queueMicrotask(() => r.answer && r.pro.ack({ id: msg.id, result: r.answer }))
    },
  }
  r.pro = p.createProactive({
    hub: r.hub,
    code: r.code,
    room: r.room,
    notify: async (a) => (r.texts.push(a), { sent: ['telegram'] }),
    call: async (a) => (r.calls.push(a), { placed: true, done: Promise.resolve() }),
    quiet: () => quiet,
    now: () => r.t,
    timers: {
      set: (fn, ms) => {
        const t = { fn, ms }
        r.timers.push(t)
        return t
      },
      clear: (t) => void (r.timers = r.timers.filter((x) => x !== t)),
    },
  })
  before(r)
  r.pro.start()
  r.change = () => r.listeners.forEach((fn) => fn(r.state()))
  r.desk = (op, session, extra = {}) => r.codeListeners.forEach((fn) => fn({ op, session: { project: 'jarvis', cwd: '/x/jarvis', title: 'Fix the lamp', id: 'code-1', approval: null, ...session }, ...extra }))
  r.fire = async () => {
    const t = r.timers.shift()
    await t.fn()
  }
  return r
}

test('the words: one short line, "Sir", no paths or file names, batches summarised', () => {
  assert.equal(p.plain('Cloud build: Fix /Users/markus/jarvis/src/a.ts and bridge/server.mjs now'), 'Fix and now')
  assert.equal(p.plain('x'.repeat(200)).length > 0, true)
  const one = p.describe([{ kind: 'done', subject: 'job', title: 'Render the lobby' }])
  assert.equal(one, 'Sir, the job Render the lobby is finished.')
  const many = p.describe([
    { kind: 'done', subject: 'job', title: 'A' },
    { kind: 'failed', subject: 'build', title: 'B' },
    { kind: 'needs', title: 'Sign the form' },
    { kind: 'done', subject: 'job', title: 'D' },
  ])
  assert.match(many, /^Sir, you are needed: Sign the form, the cloud build B failed, the job A is finished, and 1 more\.$/)
  assert.equal(many.match(/[.!?]/g).length, 1)
})

test('a job finishing is said in the page; a muted microphone is not a reason to stay quiet, and the page answers', async () => {
  const r = rig()
  r.jobs.a = job('a', 'running')
  r.change()
  r.jobs.a = job('a', 'completed')
  r.change()
  assert.equal(r.timers[0].ms, p.SETTLE_MS)
  await r.fire()
  assert.equal(r.sent.length, 1)
  assert.equal(r.sent[0].text, 'Sir, the job a is finished.')
  assert.deepEqual(r.texts, [])
  assert.match(r.activity.at(-1), /^Spoke up/)
})

test('page away or silent: a text instead, and never twice for what the phone report already sends', async () => {
  const r = rig({ lastSeenAt: 0, phone: { reportWhen: 'away' } })
  r.answer = 'away'
  r.jobs.a = job('a', 'completed')
  r.change()
  await r.fire()
  assert.deepEqual(r.texts, [], 'a finished job is already texted by the away report')
  assert.match(r.activity.at(-1), /Left to the phone report/)

  const s = rig({ phone: { reports: { jobs: false, needs: false } } })
  s.answer = 'away'
  s.jobs.b = job('b', 'completed')
  s.change()
  await s.fire()
  assert.equal(s.texts.length, 1)
  assert.equal(s.texts[0].message, 'Sir, the job b is finished.')
  assert.equal(s.texts[0].force, true)

  const quietClient = rig({ clients: 0, phone: { reports: { jobs: false } } })
  quietClient.jobs.c = job('c', 'failed')
  quietClient.change()
  await quietClient.fire()
  assert.equal(quietClient.sent.length, 0)
  assert.equal(quietClient.texts.length, 1, 'no page open: text')
  assert.deepEqual(quietClient.calls, [], 'a failure is not a blocker')
})

test('no answer from the page within a moment counts as away', async () => {
  const r = rig({ phone: { reports: { jobs: false } } })
  r.answer = null
  r.jobs.a = job('a', 'failed')
  r.change()
  const flushed = r.fire()
  await new Promise((ok) => setImmediate(ok))
  await r.timers.shift().fn() // the ack timeout
  await flushed
  assert.equal(r.texts.length, 1)
})

test('only a blocker rings, never urgent, and only once he has been gone a while', async () => {
  const gone = rig({ clients: 0, lastSeenAt: 0 })
  gone.items.i = item('i', { priority: 'P1' })
  gone.change()
  await gone.fire()
  assert.equal(gone.calls.length, 1)
  assert.equal(gone.calls[0].urgent, false)
  assert.match(gone.calls[0].message, /^Sir, you are needed: i\.$/)
  assert.deepEqual(gone.texts, [], 'the call texts by itself if it is held or missed')

  const nearby = rig({ phone: { reports: { needs: false } } })
  nearby.answer = 'away'
  nearby.items.i = item('i', { priority: 'P1' })
  nearby.change()
  await nearby.fire()
  assert.deepEqual(nearby.calls, [], 'idle at the desk is a text, not a call')
  assert.equal(nearby.texts.length, 1)

  const p2 = rig({ clients: 0, lastSeenAt: 0 })
  p2.items.i = item('i', { priority: 'P2' })
  p2.change()
  await p2.fire()
  assert.deepEqual(p2.calls, [], 'a P2 item is not a blocker')
})

test('events within thirty seconds are one line; no chatter after it', async () => {
  const r = rig()
  r.jobs.a = job('a', 'completed')
  r.change()
  r.jobs.b = job('b', 'failed')
  r.jobs.c = job('c', 'completed')
  r.change()
  await r.fire()
  assert.equal(r.sent.length, 1)
  assert.match(r.sent[0].text, /^Sir, the job b failed, the job a is finished and the job c is finished\.$/)

  r.t += 5000
  r.jobs.d = job('d', 'completed')
  r.change()
  assert.equal(r.timers[0].ms, p.BATCH_MS - 5000, 'the next one waits out the thirty seconds')
})

test('the switch, quiet hours and the hourly limit', async () => {
  const off = rig({ proactive: false })
  off.jobs.a = job('a', 'completed')
  off.change()
  assert.equal(off.timers.length, 0)

  const q = rig({ quiet: true })
  q.jobs.a = job('a', 'completed')
  q.change()
  await q.fire()
  assert.equal(q.sent.length + q.texts.length + q.calls.length, 0)

  const lim = rig()
  for (let i = 0; i < p.PER_HOUR + 2; i++) {
    lim.jobs[`j${i}`] = job(`j${i}`, 'completed')
    lim.change()
    lim.t += p.BATCH_MS + 1
    await lim.fire()
  }
  assert.equal(lim.sent.length, p.PER_HOUR)
})

test('desk sessions: finished, failed, a held decision, and stuck for ten minutes; a stop by him is silent', async () => {
  const r = rig()
  r.desk('meta', { state: 'working' })
  r.desk('meta', { state: 'ready', updatedAt: 5 })
  await r.fire()
  assert.equal(r.sent.at(-1).text, 'Sir, the desk session Fix the lamp is finished.')

  r.t += 60_000
  r.desk('meta', { state: 'working' })
  r.desk('line', { state: 'working' }, { line: { kind: 'error', text: 'Ended early: error_max_turns' } })
  r.desk('meta', { state: 'ready', updatedAt: 6 })
  await r.fire()
  assert.match(r.sent.at(-1).text, /failed\.$/)

  r.t += 60_000
  r.desk('meta', { state: 'working' })
  r.desk('meta', { state: 'approval', approval: { id: 'ask1', tool: 'Bash(rm)' } })
  await r.fire()
  assert.match(r.sent.at(-1).text, /waiting on your decision\.$/)

  r.t += 60_000
  r.desk('meta', { state: 'working' })
  r.desk('line', { state: 'working' }, { line: { kind: 'note', text: 'Stopped.' } })
  r.desk('meta', { state: 'ready', updatedAt: 7 })
  assert.equal(r.timers.length, 0)

  r.t += 60_000
  r.desk('meta', { state: 'working' })
  r.t += p.STUCK_MS + 1000
  r.pro.sweep()
  r.pro.sweep()
  assert.equal(r.timers.length, 1, 'once per stall')
  await r.fire()
  assert.match(r.sent.at(-1).text, /has made no progress for ten minutes\.$/)
})

test('a cloud build question and a running job gone quiet', async () => {
  const r = rig()
  r.jobs['build:7'] = job('build:7', 'queued', { title: 'Cloud build: Add a thing', worker: 'Claude Code (cloud)' })
  r.change()
  r.jobs['build:7'] = job('build:7', 'needs_markus', { title: 'Cloud build: Add a thing', worker: 'Claude Code (cloud)' })
  r.change()
  await r.fire()
  assert.equal(r.sent.at(-1).text, 'Sir, the cloud build Add a thing has a question for you.')

  r.t += 60_000
  r.jobs.slow = job('slow', 'running', { updatedAt: r.t - p.STUCK_MS - 1000 })
  r.pro.sweep()
  await r.fire()
  assert.equal(r.sent.at(-1).text, 'Sir, the job slow has made no progress for ten minutes.')
})

test('Ridge Rd and Furman St are never said or sent, whatever the date', async () => {
  const r = rig()
  r.jobs.a = job('a', 'completed', { title: 'Walkthrough for Ridge Rd' })
  r.jobs.b = job('b', 'failed', { title: 'Render', project: 'furman-st' })
  r.jobs.c = job('c', 'failed', { title: 'Render', stage: 'Furman St photos' })
  r.items.i = item('i', { title: 'Pick the Ridge Road hero shot', priority: 'P1' })
  r.change()
  assert.equal(r.timers.length, 0)
  r.desk('meta', { state: 'working', title: 'Edit Ridge Rd listing' })
  r.desk('meta', { state: 'ready', title: 'Edit Ridge Rd listing', updatedAt: 9 })
  assert.equal(r.timers.length, 0)
})

test('what was already true at start-up is not news', () => {
  const r = rig({
    before: (x) => {
      x.jobs.a = job('a', 'completed')
      x.jobs.b = job('b', 'failed')
      x.items.i = item('i', { priority: 'P1' })
    },
  })
  r.change()
  assert.equal(r.timers.length, 0)
})
