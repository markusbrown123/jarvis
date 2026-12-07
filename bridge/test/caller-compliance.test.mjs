// node --test bridge/test/caller-compliance.test.mjs — the outbound caller's gate: do-not-call, hours, daily cap, one-yes batch approval.
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addDnc, approvalCheck, approveBatch, batchApprovalItem, callsToday, capCheck, gate, hoursCheck,
  normalizePhone, onDncList, revokeBatch, wantsNoMoreCalls,
} from '../caller/compliance.mjs'

const NOON = new Date('2026-12-07T17:00:00Z') // Monday 12:00 in New York
const NIGHT = new Date('2026-12-08T03:00:00Z') // Monday 22:00 in New York
const SUNDAY = new Date('2026-12-06T17:00:00Z')
const lead = (over = {}) => ({ id: 'a1', name: 'Rivera Roofing', phone: '+16095550111', state: 'NJ', ...over })
const batch = { id: 'b1', n: 1, leadIds: ['a1', 'a2'] }
const yes = approveBatch({}, batch, NOON)

test('phone numbers compare across formats', () => {
  assert.equal(normalizePhone('(609) 555-0111'), '+16095550111')
  assert.equal(normalizePhone('1-609-555-0111'), '+16095550111')
  assert.equal(normalizePhone('555-0111'), null)
})

test('do not call: honoured at once, in any number format, and it beats every other check', () => {
  const dnc = new Set()
  const l = lead()
  assert.equal(gate({ lead: l, dnc, approvals: yes, now: NOON }).ok, true)
  assert.equal(addDnc(dnc, '(609) 555-0111'), true)
  assert.equal(addDnc(dnc, '+16095550111'), false)
  const g = gate({ lead: l, dnc, approvals: yes, now: NOON })
  assert.equal(g.ok, false)
  assert.deepEqual(g.reasons, ['on the do-not-call list'])
  assert.equal(onDncList(lead({ stage: 'dnc', phone: '+16095550999' }), new Set()), true)
  assert.equal(onDncList(lead({ outcome: 'do_not_call', phone: '+16095550999' }), new Set()), true)
})

test('anything that asks not to be called again is caught', () => {
  for (const s of ["don't call me again", 'Stop calling this number', 'take me off your list', 'remove my number', 'I will report you'])
    assert.equal(wantsNoMoreCalls(s), true, s)
  for (const s of ['call me back tomorrow', 'not interested right now', 'who is this?']) assert.equal(wantsNoMoreCalls(s), false, s)
})

test('calling hours follow the lead\'s own time zone, never Sunday, and need a state', () => {
  assert.equal(hoursCheck(lead(), NOON).ok, true)
  assert.equal(hoursCheck(lead(), NIGHT).ok, false)
  assert.equal(hoursCheck(lead(), SUNDAY).ok, false)
  // 17:00Z is 09:00 in California (open); 15:30Z is 07:30 there (closed) but 10:30 in New Jersey (open).
  assert.equal(hoursCheck(lead({ state: 'CA' }), new Date('2026-12-07T17:00:00Z')).ok, true)
  assert.equal(hoursCheck(lead({ state: 'CA' }), new Date('2026-12-07T15:30:00Z')).ok, false)
  assert.equal(hoursCheck(lead({ state: 'NJ' }), new Date('2026-12-07T15:30:00Z')).ok, true)
  assert.equal(hoursCheck(lead({ state: undefined }), NOON).ok, false)
})

test('daily cap counts calls on Markus\'s New York day only', () => {
  const at = (iso) => ({ at: iso })
  const ledger = [at('2026-12-07T14:00:00Z'), at('2026-12-07T15:00:00Z'), at('2026-12-06T15:00:00Z')]
  assert.equal(callsToday(ledger, NOON), 2)
  assert.equal(capCheck(ledger, { cap: 2, now: NOON }).ok, false)
  assert.equal(capCheck(ledger, { cap: 3, now: NOON }).ok, true)
  const full = Array.from({ length: 10 }, () => at('2026-12-07T14:00:00Z'))
  assert.equal(gate({ lead: lead(), dnc: new Set(), ledger: full, approvals: yes, now: NOON }).ok, false)
})

test('one yes approves the whole batch, only that batch, and only for 24 hours', () => {
  const item = batchApprovalItem(batch, [lead(), lead({ id: 'a2', name: 'Ace Plumbing' })])
  assert.equal(item.id, 'caller:batch:b1')
  assert.match(item.title, /2 businesses/)
  assert.equal(approvalCheck({}, lead(), NOON).ok, false)
  assert.equal(approvalCheck(yes, lead(), NOON).ok, true)
  assert.equal(approvalCheck(yes, lead({ id: 'a2' }), NOON).ok, true)
  assert.equal(approvalCheck(yes, lead({ id: 'zz' }), NOON).ok, false)
  const later = new Date(NOON.getTime() + 25 * 3600 * 1000)
  assert.match(approvalCheck(yes, lead(), later).reason, /expired/)
  assert.equal(approvalCheck(revokeBatch(yes, 'b1'), lead(), NOON).ok, false)
})

test('gate reports every reason, and recording needs its notice', () => {
  const g = gate({ lead: lead(), dnc: new Set(), approvals: {}, now: NIGHT, recording: true })
  assert.equal(g.ok, false)
  assert.equal(g.reasons.length, 3)
  assert.equal(gate({ lead: lead(), dnc: new Set(), approvals: yes, now: NOON, recording: true }).ok, false)
  assert.equal(gate({ lead: lead(), dnc: new Set(), approvals: yes, now: NOON, recording: true, recordingNoticeSpoken: true }).ok, true)
  assert.equal(gate({ lead: lead({ phone: 'n/a' }), dnc: new Set(), approvals: yes, now: NOON }).ok, false)
})
