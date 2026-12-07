// node --test src/station/feed.test.mjs — the live activity feed shows only the current focus, only what is active.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const NOW = 1_000_000_000_000
const job = (id, over = {}) => ({ id, source: 'jarvis', project: 'realestate', title: id, state: 'running', createdAt: NOW - 60000, updatedAt: NOW - 1000, heartbeatAt: NOW - 1000, ...over })
const desk = (id, over = {}) => ({ id, project: 'automaton', cwd: '/Users/m/jarvis/bases/sites', title: id, state: 'working', approval: null, cost: 0, createdAt: NOW - 90000, updatedAt: NOW - 500, lines: [], ...over })

let vite, feed
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  feed = await vite.ssrLoadModule('/src/station/feed.ts')
})
after(() => vite.close())

test('the three focus areas are shown, told apart', () => {
  assert.equal(feed.focusOf({ project: 'realestate', title: 'Stitch the Elm St clips' }), 'walkthroughs')
  assert.equal(feed.focusOf({ project: 'automaton', title: 'Pick the Calder Tower floors' }), 'explorer')
  assert.equal(feed.focusOf({ project: 'automaton', title: 'Build the roofing demo' }), 'websites')
  assert.equal(feed.focusOf({ project: 'jarvis', cwd: '/Users/m/jarvis/bases/sites/kit', title: 'Claude Code · kit' }), 'websites')
  assert.equal(feed.focusOf({ project: 'jarvis', cwd: '/Users/m/jarvis/bases/realestate', title: 'Claude Code · realestate' }), 'walkthroughs')
})

test('paused streams and everything else are hidden', () => {
  for (const project of ['roblox', 'finance', 'influencer', 'youtube', 'jarvis', 'other']) assert.equal(feed.focusOf({ project, title: 'Claude Code · x', cwd: '/Users/m/jarvis' }), null, project)
  const jobs = Object.fromEntries([job('r', { project: 'roblox' }), job('f', { project: 'finance' }), job('i', { project: 'influencer' }), job('ok')].map((j) => [j.id, j]))
  assert.deepEqual(feed.buildFeed(jobs, [], NOW).map((r) => r.id), ['ok'])
})

test('only what is active: finished, idle, queued and long-silent work is left out', () => {
  const jobs = Object.fromEntries(
    [job('run'), job('done', { state: 'completed' }), job('failed', { state: 'failed' }), job('queued', { state: 'queued' }), job('waiting', { state: 'waiting' }), job('old', { heartbeatAt: NOW - feed.QUIET_MS - 1, updatedAt: NOW - feed.QUIET_MS - 1 })].map((j) => [j.id, j]),
  )
  assert.deepEqual(feed.buildFeed(jobs, [desk('idle', { state: 'ready' })], NOW).map((r) => r.id), ['run'])
})

test('a row carries state, stage, last line and when it started', () => {
  const [r] = feed.buildFeed({ a: job('a', { stage: 'using Bash — ffmpeg stitch', last: 'Cut 2 of 4 written', lease: { worker: 'w', claimedAt: NOW - 30000, expiresAt: NOW } }) }, [], NOW)
  assert.deepEqual({ focus: r.focus, state: r.state, stage: r.stage, last: r.last, since: r.since, kind: r.kind }, { focus: 'walkthroughs', state: 'running', stage: 'using Bash — ffmpeg stitch', last: 'Cut 2 of 4 written', since: NOW - 30000, kind: 'job' })
})

test('a job with no heartbeat says so, and one waiting on Markus is put first', () => {
  const rows = feed.buildFeed({ a: job('a', { stale: true }), b: job('b', { project: 'automaton', state: 'needs_markus', blocker: 'Needs the Netlify login', heartbeatAt: NOW - 5 * 60000 }), c: job('c') }, [], NOW)
  assert.deepEqual(rows.map((r) => [r.id, r.state]), [['b', 'needs'], ['a', 'quiet'], ['c', 'running']])
  assert.equal(rows[0].last, 'Needs the Netlify login')
})

test('a desk Claude Code session shows its last tool, last words and turn start', () => {
  const lines = [
    { n: 1, kind: 'you', text: 'add walk mode', at: NOW - 40000 },
    { n: 2, kind: 'tool', text: 'Edit(public/explorer/walk/walk.js)', at: NOW - 3000 },
    { n: 3, kind: 'text', text: 'Wiring the arrow keys.\nThen the floor picker.', at: NOW - 1000 },
  ]
  const [r] = feed.buildFeed({}, [desk('s1', { title: 'Explorer walk', lines })], NOW)
  assert.deepEqual({ kind: r.kind, focus: r.focus, state: r.state, stage: r.stage, last: r.last, since: r.since }, { kind: 'desk', focus: 'explorer', state: 'running', stage: 'Edit(public/explorer/walk/walk.js)', last: 'Then the floor picker.', since: NOW - 40000 })
  const [a] = feed.buildFeed({}, [desk('s2', { state: 'approval', approval: { id: 'x', tool: 'Bash', detail: '' } })], NOW)
  assert.deepEqual([a.state, a.stage], ['needs', 'asking to use Bash'])
})

test('lastLine takes the final non-empty line and trims it', () => {
  assert.equal(feed.lastLine('a\n\n  b  \n\n'), 'b')
  assert.equal(feed.lastLine('x'.repeat(300), 20), `${'x'.repeat(19)}…`)
  assert.equal(feed.lastLine(undefined), '')
})
