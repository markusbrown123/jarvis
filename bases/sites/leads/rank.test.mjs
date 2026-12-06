// node --test rank.test.mjs — no network.
import assert from 'node:assert/strict'
import test from 'node:test'
import { fromEngine, fromLegacy, parseCSV, rankAll, rowOf, scoreProspect } from './rank.mjs'

const eng = (o = {}) => fromEngine({ id: 'pl_1', name: 'Rivera Roofing', trade: 'roofing', city: 'Trenton', state: 'NJ', phone: '+16095550101', reviews: 60, rating: 4.8, ...o })

test('no website beats a good site, and verified beats unknown', () => {
  const none = scoreProspect(eng())
  const ok = scoreProspect(eng({ site: { status: 'ok', notes: [] }, website: 'https://x.example' }))
  const unknown = scoreProspect(fromLegacy({ 'Business Name': 'Rivera Roofing', Phone: '(609) 555-0101', Category: 'roofers', City: 'Trenton NJ', Reviews: '60', Rating: '4.8' }))
  assert.ok(none.total > unknown.total && unknown.total > ok.total)
  assert.ok(none.total >= 70)
})

test('excluded: no phone, chain, toll-free, DNC, already called, fake risk, off-target trade', () => {
  assert.match(scoreProspect(eng({ phone: '' })).excluded, /phone/)
  assert.match(scoreProspect(eng({ name: 'Roto-Rooter Plumbing' })).excluded, /chain/)
  assert.match(scoreProspect(eng({ phone: '+18005550101' })).excluded, /toll-free/)
  assert.match(scoreProspect(eng(), { dnc: new Set(['+16095550101']) }).excluded, /Do-Not-Call/)
  assert.match(scoreProspect(eng({ calls: [{ outcome: 'not_interested' }] })).excluded, /contacted/)
  assert.match(scoreProspect({ ...eng(), fakeRisk: 55 }).excluded, /fake/)
  assert.match(scoreProspect(eng({ trade: 'pest' })).excluded, /first six/)
  assert.equal(scoreProspect(eng({ trade: 'pest' }), { allCategories: true }).excluded, null)
})

test('a giant review count is worth less than a mid-size one; same name in 3 places is marked down', () => {
  assert.ok(scoreProspect(eng({ reviews: 60 })).total > scoreProspect(eng({ reviews: 900 })).total)
  const a = eng(), b = eng({ id: 'pl_2', phone: '+16095550102' }), c = eng({ id: 'pl_3', phone: '+16095550103' })
  const { scored } = rankAll([a, b, c], {})
  assert.ok(scored[0].s.total < scoreProspect(eng()).total)
})

test('duplicates by phone are dropped; CSV fields with commas and quotes survive', () => {
  const { scored } = rankAll([eng(), eng({ id: 'pl_dup' })], {})
  assert.equal(scored.length, 1)
  const row = parseCSV(`a,b\n"${rowOf(scored[0], 1).replace(/"/g, '""')}",x\n`)
  assert.ok(row[0].a.startsWith('1,'))
})
