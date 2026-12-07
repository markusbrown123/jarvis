// node --test src/station/tasks.test.mjs — the Tasks sidebar's model: real progress only, plain failure reasons, a Retry only where one can start.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const NOW = 1_000_000_000_000
const job = (id, over = {}) => ({ id, source: 'jarvis', project: 'realestate', title: id, state: 'running', createdAt: NOW - 60000, updatedAt: NOW - 1000, heartbeatAt: NOW - 1000, ...over })

let vite, t, feed
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  t = await vite.ssrLoadModule('/src/station/tasks.ts')
  feed = await vite.ssrLoadModule('/src/station/feed.ts')
})
after(() => vite.close())

test('progress is the job\'s own step count, or nothing', () => {
  assert.deepEqual(t.progressOf({ done: 3, total: 8 }), { done: 3, total: 8 })
  assert.deepEqual(t.progressOf({ done: 9, total: 8 }), { done: 8, total: 8 })
  assert.equal(t.progressOf({}), null)
  assert.equal(t.progressOf({ done: 2, total: 0 }), null)
  const { active } = t.buildTasks({ a: job('a', { done: 2, total: 4 }), b: job('b') }, [], NOW)
  assert.deepEqual(active.find((r) => r.id === 'a').progress, { done: 2, total: 4 })
  assert.equal(active.find((r) => r.id === 'b').progress, null)
})

test('failure reasons read in plain words', () => {
  assert.equal(t.reasonOf({ stage: 'ended: error_max_turns' }), 'Hit the turn limit')
  assert.equal(t.reasonOf({ stage: 'stopped: JARVIS restarted mid-run' }), 'JARVIS restarted mid-run')
  assert.equal(t.reasonOf({ stage: 'error: 401 Unauthorized' }), 'Sign-in or key problem')
  assert.equal(t.reasonOf({ stage: 'error: 429 rate limit' }), 'Hit a usage limit')
  assert.equal(t.reasonOf({ stage: 'ended without a result' }), 'Ended without a result')
  assert.equal(t.reasonOf({ stage: 'error: disk is full' }), 'Disk is full')
  assert.equal(t.reasonOf({}), 'Ended early')
})

test('finished jobs: last hour only, newest first; Retry only for a failed JARVIS job with instructions', () => {
  const jobs = {
    ok: job('ok', { state: 'completed', updatedAt: NOW - 5000 }),
    bad: job('bad', { state: 'failed', stage: 'ended: error_max_turns', summary: 'Do the thing', updatedAt: NOW - 2000 }),
    foreign: job('foreign', { state: 'failed', source: 'roblox', summary: 'x', updatedAt: NOW - 3000 }),
    old: job('old', { state: 'completed', updatedAt: NOW - t.FINISHED_MS - 1 }),
  }
  const { finished } = t.buildTasks(jobs, [], NOW)
  assert.deepEqual(finished.map((r) => r.id), ['bad', 'foreign', 'ok'])
  assert.equal(finished[0].reason, 'Hit the turn limit')
  assert.equal(finished[0].retry.instructions, 'Do the thing')
  assert.equal(finished[1].retry, null)
  assert.equal(finished[2].reason, '')
  assert.equal(finished[0].durationMs, 58000)
})

test('a clipped brief is flagged when retrying', () => {
  const long = 'x'.repeat(400)
  const { finished } = t.buildTasks({ a: job('a', { state: 'failed', stage: 'ended: x', summary: long }) }, [], NOW)
  assert.match(finished[0].retry.instructions, /cut off/)
  assert.ok(finished[0].retry.instructions.endsWith(long))
})

test('running: needs-you first, quiet ones with no recent activity, long-silent ones dropped', () => {
  const jobs = {
    a: job('a', { stage: 'using Bash — run tests' }),
    n: job('n', { state: 'needs_markus', blocker: 'Pick a photo set', heartbeatAt: NOW - 50000 }),
    q: job('q', { stale: true }),
    gone: job('gone', { heartbeatAt: NOW - feed.QUIET_MS - 1 }),
    queued: job('queued', { state: 'queued' }),
  }
  const { active } = t.buildTasks(jobs, [], NOW)
  assert.deepEqual(active.map((r) => r.id), ['n', 'a', 'q'])
  assert.equal(active[0].status, 'Pick a photo set')
  assert.equal(active[1].status, 'Using Bash — run tests')
  assert.equal(active[2].status, 'No recent activity')
})

test('timers', () => {
  assert.equal(t.clockOf(222000), '3:42')
  assert.equal(t.clockOf(3909000), '1:05:09')
  assert.equal(t.durationOf(42000), '42s')
  assert.equal(t.durationOf(192000), '3m 12s')
  assert.equal(t.durationOf(3900000), '1h 05m')
  assert.equal(t.durationOf(null), '')
})
