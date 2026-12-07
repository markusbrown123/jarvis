// node --test bridge/test/queue.test.mjs — the session queue: a limit on heavy sessions at once, a line in priority order, a load guard, and a limit that survives a restart.
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createQueue, DEFAULT_LIMIT, FIX, FOCUS, LATER, MAX_LIMIT, tierFor } from '../hub/queue.mjs'

const make = (opts = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'jarvis-queue-'))
  const env = { load: 0.5, cores: 10 }
  const q = createQueue({ file: join(dir, 'queue.json'), load: () => env.load, cores: () => env.cores, ...opts })
  const started = []
  const add = (id, tier = FIX) => q.submit({ id, tier, title: id, start: () => started.push(id) })
  return { q, env, started, add, file: join(dir, 'queue.json') }
}

test('three run at once, the rest wait and start as slots free, in the order they came', () => {
  const { q, started, add } = make()
  assert.equal(q.limit(), DEFAULT_LIMIT)
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => add(`s${n}`).queued), [false, false, false, true, true])
  assert.deepEqual(started, ['s1', 's2', 's3'])
  assert.equal(q.status().running, 3)
  assert.deepEqual(q.status().waiting.map((w) => [w.id, w.position]), [['s4', 1], ['s5', 2]])
  q.release('s2')
  assert.deepEqual(started, ['s1', 's2', 's3', 's4'])
  q.release('s1')
  q.release('s3')
  assert.deepEqual(started, ['s1', 's2', 's3', 's4', 's5'])
  assert.equal(q.status().waiting.length, 0)
})

test('focus first, then fixes, then research, each in arrival order', () => {
  const { q, started, add } = make()
  for (const n of [1, 2, 3]) add(`run${n}`)
  add('research-a', LATER)
  add('fix-a', FIX)
  add('research-b', LATER)
  add('focus-a', FOCUS)
  add('fix-b', FIX)
  add('focus-b', FOCUS)
  assert.deepEqual(q.status().waiting.map((w) => w.id), ['focus-a', 'focus-b', 'fix-a', 'fix-b', 'research-a', 'research-b'])
  for (const id of ['run1', 'run2', 'run3']) q.release(id)
  assert.deepEqual(started.slice(3), ['focus-a', 'focus-b', 'fix-a'])
})

test('a waiting session is told its place whenever it changes', () => {
  const { q, add } = make()
  for (const n of [1, 2, 3]) add(`r${n}`)
  const seen = []
  q.submit({ id: 'w', tier: LATER, title: 'w', start: () => {}, wait: (p) => seen.push(p.position) })
  q.submit({ id: 'f', tier: FOCUS, title: 'f', start: () => {} })
  assert.deepEqual(seen, [1, 2])
})

test('load above the core count holds the line, checked on every tick, and nothing running is touched', () => {
  const { q, env, started, add } = make()
  for (const n of [1, 2, 3, 4]) add(`s${n}`)
  env.load = 37
  q.release('s1')
  assert.deepEqual(started, ['s1', 's2', 's3'], 'a free slot is not enough while the Mac is overloaded')
  assert.equal(q.status().running, 2)
  assert.equal(q.status().loadHigh, true)
  q.drain()
  assert.deepEqual(started, ['s1', 's2', 's3'])
  env.load = 10
  q.drain()
  assert.deepEqual(started, ['s1', 's2', 's3', 's4'], 'load equal to the core count is fine')
})

test('a new start goes behind what already waits, even if a slot is free', () => {
  const { q, env, started, add } = make()
  for (const n of [1, 2, 3, 4]) add(`s${n}`)
  env.load = 40
  q.release('s1')
  assert.equal(add('late', FOCUS).queued, true)
  env.load = 1
  q.drain()
  assert.deepEqual(started.slice(3), ['late'], 'his focus takes the one free slot, ahead of the older fix')
  assert.deepEqual(q.status().waiting.map((w) => w.id), ['s4'])
})

test('a limit change only decides new starts: nothing running is stopped, a raise starts waiting ones', () => {
  const { q, started, add } = make()
  for (const n of [1, 2, 3, 4, 5, 6]) add(`s${n}`)
  q.setLimit(1)
  assert.equal(q.status().running, 3, 'still three running')
  q.release('s1')
  q.release('s2')
  assert.deepEqual(started, ['s1', 's2', 's3'], 'two over the new limit: no start until it is under')
  q.release('s3')
  assert.deepEqual(started, ['s1', 's2', 's3', 's4'])
  q.setLimit(4)
  assert.deepEqual(started, ['s1', 's2', 's3', 's4', 's5', 's6'])
})

test('the limit is kept across a restart, bounded, and bad values are refused', () => {
  const { q, file } = make()
  q.setLimit(5)
  assert.equal(createQueue({ file }).limit(), 5)
  assert.equal(q.setLimit(99), MAX_LIMIT)
  assert.throws(() => q.setLimit(0), /number from 1/)
  assert.throws(() => q.setLimit('lots'), /number from 1/)
  writeFileSync(file, 'not json')
  assert.equal(createQueue({ file }).limit(), DEFAULT_LIMIT)
})

test('cancelling a waiting session takes it out of the line; releasing one that never ran does nothing', () => {
  const { q, started, add } = make()
  for (const n of [1, 2, 3, 4, 5]) add(`s${n}`)
  assert.equal(q.cancel('s4'), true)
  assert.equal(q.cancel('s4'), false)
  assert.equal(q.release('s4'), false)
  q.release('s1')
  assert.deepEqual(started.slice(3), ['s5'])
})

test('a queued start that throws is reported and the next one still starts', () => {
  const { q, started, add } = make()
  for (const n of [1, 2, 3]) add(`s${n}`)
  const failed = []
  q.submit({ id: 'bad', tier: FOCUS, title: 'bad', start: () => { throw new Error('no cwd') }, failed: (e) => failed.push(e.message) })
  add('good')
  q.release('s1')
  assert.deepEqual(failed, ['no cwd'])
  assert.deepEqual(started.slice(3), ['good'])
  assert.equal(q.status().running, 3)
})

test('the same id cannot be queued twice', () => {
  const { add } = make()
  add('a')
  assert.throws(() => add('a'), /already in the queue/)
})

test('tiers: his focus first, fixes he asked for, research and the autopilot last', () => {
  assert.equal(tierFor({ project: 'realestate', title: 'Aurelle walkthrough: stitch the lobby' }), FOCUS)
  assert.equal(tierFor({ project: 'jarvis', title: 'Self build', text: 'Add the tower explorer to the station' }), FOCUS)
  assert.equal(tierFor({ project: 'automaton', title: 'Premium sites: new hero' }), FOCUS)
  assert.equal(tierFor({ project: 'realestate', title: 'Next milestone' , origin: 'auto' }), FOCUS)
  assert.equal(tierFor({ project: 'jarvis', title: 'Fix the lights flicker', text: 'The lights flicker.' }), FIX)
  assert.equal(tierFor({ project: 'jarvis', title: 'Self-review: what he asked for, what\'s missing', text: 'He said walkthrough and tower all week', origin: 'auto' }), LATER)
  assert.equal(tierFor({ project: 'other', title: 'Research competitors' }), LATER)
  assert.equal(tierFor({ project: 'youtube', title: 'Channel: next milestone', origin: 'auto' }), LATER)
})
