// node --test bridge/test/*.test.mjs — Roblox is paused: stored, but left out of what anyone sees.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

process.env.JARVIS_DATA_DIR = mkdtempSync(join(tmpdir(), 'jarvis-rb-'))
const hub = await import('../hub/store.mjs')
const { createRunner } = await import('../hub/runner.mjs')

const now = Date.now()
hub.upsertJob({ id: 'roblox:T1', source: 'roblox', project: 'roblox', title: 'Queued studio task', state: 'queued', createdAt: now, updatedAt: now })
hub.upsertJob({ id: 'jarvis:a', source: 'jarvis', project: 'automaton', title: 'Site job', state: 'running', createdAt: now, updatedAt: now })
hub.upsertItem({ id: 'roblox:need', project: 'roblox', title: 'Approve the build', state: 'open', priority: 'P1' })
hub.upsertItem({ id: 'automaton:need', project: 'automaton', title: 'Approve the site', state: 'open', priority: 'P1' })
hub.setProject('roblox', { id: 'roblox', name: 'Roblox Studio', games: [] })
hub.setPreview({ id: 'roblox:p', project: 'roblox', kind: 'ASSET', title: 'render' })
hub.activity({ id: 'rb-act', source: 'roblox', project: 'roblox', title: 'Studio queue read' })
hub.activity({ id: 'am-act', source: 'jarvis', project: 'automaton', title: 'Site built' })

test('the default snapshot leaves Roblox out', () => {
  const s = hub.snapshot()
  assert.deepEqual(Object.keys(s.jobs), ['jarvis:a'])
  assert.deepEqual(Object.keys(s.items), ['automaton:need'])
  assert.equal(s.projects.roblox, undefined)
  assert.deepEqual(Object.keys(s.previews), [])
  assert.ok(s.activity.some((a) => a.id === 'am-act'))
  assert.ok(!s.activity.some((a) => a.project === 'roblox' || a.source === 'roblox'))
})

test('it stays stored and comes back when a page asks', () => {
  const s = hub.snapshot({ roblox: true })
  assert.ok(s.jobs['roblox:T1'])
  assert.ok(s.items['roblox:need'])
  assert.ok(s.projects.roblox)
  assert.ok(s.previews['roblox:p'])
  assert.ok(s.activity.some((a) => a.id === 'rb-act'))
})

test('subscribers get the filtered snapshot unless they ask for Roblox', async () => {
  const got = {}
  hub.subscribe((s) => (got.plain = s))
  hub.subscribe((s) => (got.roblox = s), { roblox: true })
  hub.activity({ id: 'tick', source: 'jarvis', project: 'jarvis', title: 'tick' })
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(got.plain.jobs['roblox:T1'], undefined)
  assert.ok(got.roblox.jobs['roblox:T1'])
})

test('no run is started for Roblox', () => {
  const runner = createRunner({ model: 'x', effort: 'low', canUseTool: () => true, mcpServers: {} })
  assert.throws(() => runner.start({ title: 't', project: 'roblox', instructions: 'x' }), /Roblox is paused/)
})
