// node --test src/station/needsalert.test.mjs — the centre-screen needs-you alert: what waits, what shows, dismiss, snooze, clear.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, m
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  m = await vite.ssrLoadModule('/src/station/alertlogic.ts')
})
after(() => vite.close())

const need = { key: 'n1', title: 'Pick the Furman clips', action: 'Say yes to the 62.5 credit run', why: 'waiting', ids: ['n1'] }
const job = (over = {}) => ({ id: 'j1', title: 'Cut the Ridge Rd film', state: 'needs_markus', blocker: 'Needs a music choice' , ...over })
const session = (over = {}) => ({ id: 's1', title: 'Fix the bridge', state: 'approval', approval: { tool: 'Bash' }, ...over })
const ok = { dismissed: [], snoozedUntil: {}, now: 1000, introDone: true, screenUp: false, mode: 'talk' }

test('a seeded waiting item shows its title and what is needed, and clears when it resolves', () => {
  const q = m.waitingQueue(need, [], [])
  const w = m.pickAlert(q, ok)
  assert.equal(w.title, 'Pick the Furman clips')
  assert.equal(w.line, 'Say yes to the 62.5 credit run')
  assert.equal(w.kind, 'need')
  assert.equal(m.pickAlert(m.waitingQueue(null, [], []), ok), null)
})

test('jobs that need him and Claude Code sessions asking come after the Needs item, in order', () => {
  const q = m.waitingQueue(need, [job(), job({ id: 'j2', state: 'running' })], [session(), session({ id: 's2', state: 'working' })])
  assert.deepEqual(q.map((x) => x.kind), ['need', 'job', 'code'])
  assert.equal(q[1].line, 'Needs a music choice')
  assert.equal(q[2].line, 'Asking to use Bash')
  assert.deepEqual(m.waitingQueue(null, [job()], [session()]).map((x) => x.key), ['job:j1', 'code:s1'])
})

test('dismiss hides that item and the next waiting one shows; snooze hides it until its time', () => {
  const q = m.waitingQueue(need, [job()], [])
  assert.equal(m.pickAlert(q, { ...ok, dismissed: ['n1'] }).key, 'job:j1')
  assert.equal(m.pickAlert(q, { ...ok, dismissed: ['n1', 'job:j1'] }), null)
  assert.equal(m.pickAlert(q, { ...ok, snoozedUntil: { n1: 5000 } }).key, 'job:j1')
  assert.equal(m.pickAlert(q, { ...ok, snoozedUntil: { n1: 500 } }).key, 'n1')
})

test('it shows in Talk, Walk, Clean and Focus, but not in the opening flight, the idle cinematic mode or a desk screen', () => {
  const q = m.waitingQueue(need, [], [])
  for (const mode of ['talk', 'walk', 'command']) assert.ok(m.pickAlert(q, { ...ok, mode }))
  assert.equal(m.pickAlert(q, { ...ok, introDone: false }), null)
  assert.equal(m.pickAlert(q, { ...ok, mode: 'cinematic' }), null)
  assert.equal(m.pickAlert(q, { ...ok, screenUp: true }), null)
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
