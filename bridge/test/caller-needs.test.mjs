// node --test bridge/test/caller-needs.test.mjs — the single keys Needs item for the outbound caller.
import assert from 'node:assert/strict'
import test from 'node:test'
import { WHY_WORDS } from '../hub/needline.mjs'
import { KEYS, KEYS_NEED_ID, callerKeysNeed, syncCallerNeeds } from '../caller/needs.mjs'

test('the keys item lists every key with where it comes from, and keeps its why short', () => {
  const item = callerKeysNeed()
  assert.equal(item.id, KEYS_NEED_ID)
  assert.ok(item.why.split(/\s+/).length <= WHY_WORDS, 'why stays under twenty words')
  for (const k of KEYS) {
    assert.match(item.instructions, new RegExp(k.name))
    assert.ok(item.actions.some((a) => a.value === `jarvis-secret set ${k.name}`), k.name)
  }
  assert.match(item.title, /6 keys/)
  assert.equal(KEYS.length, 6)
})

test('it never carries a secret value', () => {
  assert.doesNotMatch(JSON.stringify(callerKeysNeed()), /sk-[A-Za-z0-9]|AC[0-9a-f]{32}/)
})

test('it is created once and never reopened after Markus clears it', () => {
  const items = new Map()
  const hub = { getItem: (id) => items.get(id) ?? null, upsertItem: (p) => items.set(p.id, p) }
  syncCallerNeeds(hub)
  assert.equal(items.size, 1)
  items.set(KEYS_NEED_ID, { ...items.get(KEYS_NEED_ID), state: 'resolved' })
  syncCallerNeeds(hub)
  assert.equal(items.get(KEYS_NEED_ID).state, 'resolved')
})
