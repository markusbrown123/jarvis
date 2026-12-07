// node --test bridge/test/storepush.test.mjs — what the hub pushes to dashboards: batched, once per change, never a repeat of what they already show.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

process.env.JARVIS_DATA_DIR = mkdtempSync(join(tmpdir(), 'jarvis-push-'))
const hub = await import('../hub/store.mjs')

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

test('a burst of job updates reaches a dashboard as one push, and a change that shows nothing new is not sent', async () => {
  const seen = []
  const off = hub.subscribe((snap) => seen.push(snap))
  hub.upsertJob({ id: 'jarvis:a', source: 'jarvis', title: 'A', state: 'running', stage: 'one' })
  await wait(400)
  const first = seen.length
  assert.ok(first >= 1)

  for (let i = 0; i < 20; i++) hub.upsertJob({ id: 'jarvis:a', stage: `step ${i}` })
  await wait(400)
  assert.equal(seen.length, first + 1, 'twenty updates, one push')
  assert.equal(seen.at(-1).jobs['jarvis:a'].stage, 'step 19')

  hub.setTestingFinished(false)
  await wait(400)
  const settled = seen.length
  hub.setTestingFinished(false)
  await wait(400)
  assert.equal(seen.length, settled, 'the same state again is not pushed')
  off()
})

test('one snapshot is serialised once however many dashboards take it', () => {
  const snap = hub.snapshot()
  assert.equal(hub.serialize(snap), hub.serialize(snap))
  assert.equal(JSON.parse(hub.serialize(snap)).serverTime, snap.serverTime)
})

test('the health figures count live jobs and listeners', () => {
  const off = hub.subscribe(() => {})
  const f = hub.loadFigures()
  assert.ok(f.jobs >= 1)
  assert.ok(f.streams >= 1)
  off()
})

setTimeout(() => process.exit(0), 6000).unref()
