// node --test bridge/test/*.test.mjs — Needs Markus shown one step at a time (needsfocus.mjs).
import assert from 'node:assert/strict'
import test from 'node:test'
import { SKIP_MS, rankNeeds } from '../hub/needsfocus.mjs'

const NOW = 1_000_000_000_000
const item = (id, title, over = {}) => ({ id, title, project: 'automaton', priority: 'P2', state: 'open', createdAt: NOW - 1000, ...over })
const list = (...xs) => Object.fromEntries(xs.map((x) => [x.id, x]))
const rank = (items, focus) => rankNeeds(items, focus, NOW)

test('sites and demos come before other projects, then priority', () => {
  const items = list(item('a', 'Pick a name', { project: 'realestate', priority: 'P1' }), item('b', 'Add the Cal.com link', { priority: 'P3' }), item('c', 'Merge the sites branch'))
  assert.deepEqual(rank(items).queue.map((i) => i.id), ['c', 'b', 'a'])
})

test('calls are hidden and counted until testing is finished, then last', () => {
  const items = list(item('leads:call:1', 'Call Acme Plumbing (plumber, Tampa): batch 2', { priority: 'P1' }), item('leads:callback:2', 'Call Bo back (Tue 9:00 AM)'), item('x', 'Go live on Netlify', { priority: 'P3' }))
  const hidden = rank(items)
  assert.deepEqual(hidden.queue.map((i) => i.id), ['x'])
  assert.equal(hidden.held.calls, 2)
  const shown = rank(items, { testingFinished: true })
  assert.deepEqual(shown.queue.map((i) => i.id), ['x', 'leads:call:1', 'leads:callback:2'])
})

test('a skipped step goes behind the rest, but never behind calls, and comes back after a while', () => {
  const items = list(item('a', 'Add the Cal.com link', { priority: 'P1' }), item('b', 'Approve the demo preview'), item('leads:call:1', 'Call Acme: batch 1'))
  const skipped = { a: NOW - 1000 }
  assert.equal(rank(items, { skipped }).next.id, 'b')
  assert.deepEqual(rank(items, { skipped, testingFinished: true }).queue.map((i) => i.id), ['b', 'a', 'leads:call:1'])
  assert.equal(rankNeeds(items, { skipped }, NOW + SKIP_MS + 1).next.id, 'a')
})

test('keys and payments only when a run is blocked on them', () => {
  const items = list(item('k', 'Add a Runway API key', { project: 'realestate' }), item('p', 'Pay the hosting invoice', { project: 'jarvis' }), item('s', 'Send the site photos', { project: 'automaton' }))
  const idle = rank(items)
  assert.deepEqual(idle.queue.map((i) => i.id), ['s'])
  assert.equal(idle.held.keys, 2)
  assert.deepEqual(rank(items, { blocked: ['realestate'] }).queue.map((i) => i.id), ['s', 'k'])
})

test('snoozed and resolved items never show; nothing waiting gives no next', () => {
  const none = rank(list(item('a', 'Old thing', { state: 'snoozed' }), item('b', 'Done thing', { state: 'resolved' })))
  assert.equal(none.next, null)
  assert.deepEqual(none.held, { calls: 0, keys: 0 })
})

test('a later step of a sequence waits until the step before it is done', () => {
  const items = list(item('kit', 'Put the kit live', { after: 'cal' }), item('cal', 'Sign up for Cal.com', { priority: 'P3' }))
  assert.deepEqual(rank(items).queue.map((i) => i.id), ['cal'])
  assert.deepEqual(rank(items, { skipped: { cal: NOW - 1000 } }).queue.map((i) => i.id), ['cal'])
  assert.deepEqual(rank(list(items.kit)).queue.map((i) => i.id), ['kit'])
  assert.deepEqual(rank(list(items.kit, { ...items.cal, state: 'resolved' })).queue.map((i) => i.id), ['kit'])
})

test('paused streams never show, and the same step from two sources counts once', () => {
  const items = list(
    item('rb', 'Approve the Roblox build', { project: 'roblox' }),
    item('fi', 'Pick a broker', { project: 'finance' }),
    item('in', 'Approve the reel', { project: 'influencer' }),
    item('yt', 'Watch the pilot', { project: 'youtube' }),
    item('q:1', 'Add the Cal.com link', { createdAt: NOW - 500 }),
    item('job:1', 'Add the Cal.com link!', { createdAt: NOW - 900 }),
    item('x', 'Approve the demo preview'),
  )
  const r = rank(items)
  assert.deepEqual(r.queue.map((i) => i.id).sort(), ['job:1', 'x'])
})
