// node --test src/station/mission.test.mjs — mission control sorts the focus into five tiles; every number is a count of something real.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const NOW = 1_000_000_000_000
const job = (id, over = {}) => ({ id, source: 'jarvis', project: 'realestate', title: id, state: 'running', createdAt: NOW - 60000, updatedAt: NOW - 1000, heartbeatAt: NOW - 1000, ...over })
const item = (id, over = {}) => ({ id, source: 'jarvis', project: 'automaton', title: id, priority: 'P2', state: 'open', createdAt: NOW - 5000, updatedAt: NOW - 5000, ...over })
const ms = (text, done = false, waiting = false) => ({ done, text, waiting })
const stream = (id, milestones) => ({ id, name: id, project: id, line: '', base: `bases/${id}`, status: '', milestones, history: [], brief: '' })
const by = (jobs = [], items = [], streams = []) => ({ jobs: Object.fromEntries(jobs.map((j) => [j.id, j])), items: Object.fromEntries(items.map((i) => [i.id, i])), sessions: [], streams })

let vite, feed, mission
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  feed = await vite.ssrLoadModule('/src/station/feed.ts')
  mission = await vite.ssrLoadModule('/src/station/mission.ts')
})
after(() => vite.close())

const tile = (tiles, id) => tiles.find((t) => t.id === id)

test('work is sorted into the five tiles', () => {
  assert.equal(feed.tileOf({ project: 'realestate', title: 'Kling transitions for Elm St' }), 'higgsfield')
  assert.equal(feed.tileOf({ project: 'realestate', title: 'Stitch the cuts' }), 'pipeline')
  assert.equal(feed.tileOf({ project: 'automaton', title: 'Calder tower floors' }), 'explorer')
  assert.equal(feed.tileOf({ project: 'automaton', title: 'Cal.com webhook test' }), 'automaton')
  assert.equal(feed.tileOf({ project: 'automaton', title: 'Roofing site for Smith & Sons' }), 'premium')
  assert.equal(feed.tileOf({ project: 'roblox', title: 'Premium roofing' }), null)
})

test('working rows go to their tile; a job that needs Markus moves to waiting', () => {
  const t = mission.buildMission(by([job('a', { title: 'Kling clips', stage: 'rendering', last: 'Clip 2 of 4' }), job('b', { title: 'Stitch' }), job('c', { project: 'automaton', state: 'needs_markus', title: 'Netlify login', blocker: 'Needs the login' })]), NOW)
  assert.deepEqual(tile(t, 'higgsfield').working.map((r) => [r.id, r.stage, r.last]), [['a', 'rendering', 'Clip 2 of 4']])
  assert.deepEqual(tile(t, 'pipeline').working.map((r) => r.id), ['b'])
  assert.deepEqual(tile(t, 'automaton').working, [])
  assert.deepEqual(tile(t, 'automaton').needs.map((n) => [n.kind, n.title, n.why]), [['job', 'Netlify login', 'Needs the login']])
})

test('open Needs items and waiting milestones count as waiting; snoozed and resolved do not', () => {
  const t = mission.buildMission(
    by([], [item('i1', { title: 'Pick the Calder floors' }), item('i2', { state: 'snoozed', title: 'Calder later' }), item('i3', { state: 'resolved', title: 'Calder done' })], [stream('sites', [ms('Deploy the kit to Netlify', false, true)])]),
    NOW,
  )
  assert.deepEqual(tile(t, 'explorer').needs.map((n) => n.itemId), ['i1'])
  assert.deepEqual(tile(t, 'automaton').needs.map((n) => [n.kind, n.title]), [['milestone', 'Deploy the kit to Netlify']])
})

test('finished jobs: newest first, failed marked, a week at most, capped', () => {
  const jobs = [job('old', { state: 'completed', updatedAt: NOW - mission.RECENT_MS - 1 }), job('ok', { state: 'completed', updatedAt: NOW - 60000, last: 'Wrote out/a.mp4' }), job('bad', { state: 'failed', updatedAt: NOW - 1000, blocker: 'ffmpeg exited 1' }), job('q', { state: 'queued' })]
  for (let n = 0; n < 8; n++) jobs.push(job(`x${n}`, { state: 'completed', updatedAt: NOW - 120000 - n }))
  const done = tile(mission.buildMission(by(jobs), NOW), 'pipeline').finished
  assert.equal(done.length, 6)
  assert.deepEqual(done.slice(0, 2).map((d) => [d.id, d.ok, d.last]), [['bad', false, 'ffmpeg exited 1'], ['ok', true, 'Wrote out/a.mp4']])
  assert.ok(!done.some((d) => d.id === 'old' || d.id === 'q'))
})

test('progress is ticked over total from the brief, dropped milestones left out', () => {
  const real = stream('realestate', [ms('Harness built', true), ms('Higgsfield as a provider — keys', true), ms('Wire transitions.py into walkthrough', false), ms('~~Old idea~~ — dropped', true), ms('Voiceover', false)])
  const t = mission.buildMission(by([], [], [real]), NOW)
  assert.deepEqual(tile(t, 'pipeline').progress, { done: 2, total: 4, pct: 50, next: 'Wire transitions.py into walkthrough' })
  assert.deepEqual(tile(t, 'higgsfield').progress, { done: 1, total: 2, pct: 50, next: 'Wire transitions.py into walkthrough' })
})

test('the sites brief splits between explorer, premium and Automaton on each milestone name', () => {
  const sites = stream('sites', [
    ms('Where it stands — read the repos', true),
    ms('Meetings: discovery calls', true),
    ms('Premium site playbook: the loop', true),
    ms('Premium property explorer: a template', true),
    ms('Explorer walk mode: click a floor', true),
    ms('Link walk mode into the Calder tower explorer', false),
    ms('Packages and proposal', true),
    ms('Deploy the kit to Netlify', false),
    ms('One price ladder', false),
  ])
  const t = mission.buildMission(by([], [], [sites]), NOW)
  const p = (id) => tile(t, id).progress
  assert.deepEqual([p('explorer').done, p('explorer').total], [2, 3])
  assert.deepEqual([p('premium').done, p('premium').total], [2, 3])
  assert.deepEqual([p('automaton').done, p('automaton').total], [2, 3])
})

test('with no brief to read the bar says so instead of showing zero', () => {
  const t = mission.buildMission(by(), NOW)
  for (const x of t) assert.equal(x.progress, null)
  assert.equal(t.length, 5)
})
