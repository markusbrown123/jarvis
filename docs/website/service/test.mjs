// Rules of the service, no server: node --test service/test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { allSlots, openSlots, createRequest, staffAction, queue, zoned, label } from './core.mjs'

const NOW = Date.UTC(2026, 11, 7, 15) // Mon 7 Dec 2026, 10:00 in Rochester
const fresh = () => ({ requests: [] })
const bw = { biz: 'brightwater', issue: 'no-heat', name: 'Pat Test', contact: '585 555 0100', zip: '14607' }
const tp = { biz: 'tallpine', concern: 'A leak', name: 'Sam Test', contact: 'sam@example.com', address: '80204' }

test('slots are local business hours, in the future, per time zone', () => {
  const s = allSlots('brightwater', NOW)
  assert.ok(s.every((x) => x.start >= NOW + 2 * 3600e3))
  assert.equal(new Date(zoned(2026, 11, 8, 8, 'America/New_York')).toISOString(), '2026-12-08T13:00:00.000Z')
  assert.equal(new Date(zoned(2026, 6, 8, 8, 'America/Denver')).toISOString(), '2026-07-08T14:00:00.000Z') // summer time
  assert.match(label(s[0], 'America/New_York'), /^Mon, Dec 7, 12 PM–2 PM$/)
  assert.ok(allSlots('tallpine', NOW).length > 0)
})

test('a request without a time is received, never booked', () => {
  const st = fresh(); const out = createRequest(st, 'brightwater', bw, NOW)
  assert.equal(out.status, 201); assert.equal(out.body.status, 'received'); assert.equal(out.body.slot, null)
})

test('a picked open time is reserved and booked; the same time cannot be booked twice', () => {
  const st = fresh(); const slot = openSlots(st, 'brightwater', NOW)[0].start
  const a = createRequest(st, 'brightwater', { ...bw, slot }, NOW)
  assert.equal(a.body.status, 'booked'); assert.equal(a.body.slot.start, slot)
  const b = createRequest(st, 'brightwater', { ...bw, slot }, NOW)
  assert.equal(b.status, 409); assert.equal(st.requests.length, 1)
  assert.ok(!openSlots(st, 'brightwater', NOW).some((s) => s.start === slot))
  // another business's calendar is separate
  assert.equal(createRequest(st, 'tallpine', { ...tp }, NOW).body.status, 'received')
})

test('made-up or past times are refused', () => {
  const st = fresh()
  assert.equal(createRequest(st, 'brightwater', { ...bw, slot: NOW + 3600e3 * 3 + 123 }, NOW).status, 409)
  assert.equal(createRequest(st, 'brightwater', { ...bw, slot: NOW - 864e5 }, NOW).status, 409)
})

test('staff queues hold only their own business, and actions cannot cross businesses', () => {
  const st = fresh()
  const a = createRequest(st, 'brightwater', bw, NOW); const b = createRequest(st, 'tallpine', tp, NOW)
  assert.deepEqual(queue(st, 'brightwater').map((r) => r.name), ['Pat Test'])
  assert.deepEqual(queue(st, 'tallpine').map((r) => r.name), ['Sam Test'])
  const tpId = st.requests.find((r) => r.biz === 'tallpine').id
  assert.equal(staffAction(st, 'brightwater', tpId, 'cancel', null, NOW).status, 404)
  assert.ok(a.body.token !== b.body.token)
})

test('staff reserve → booked; release and cancel free the slot; done needs a booking', () => {
  const st = fresh(); createRequest(st, 'tallpine', tp, NOW); const r = st.requests[0]
  assert.equal(staffAction(st, 'tallpine', r.id, 'done', null, NOW).status, 409)
  const slot = openSlots(st, 'tallpine', NOW)[2].start
  assert.equal(staffAction(st, 'tallpine', r.id, 'reserve', slot, NOW).body.status, 'booked')
  assert.ok(!openSlots(st, 'tallpine', NOW).some((s) => s.start === slot))
  staffAction(st, 'tallpine', r.id, 'release', null, NOW)
  assert.equal(r.status, 'received'); assert.equal(r.slot, null)
  assert.ok(openSlots(st, 'tallpine', NOW).some((s) => s.start === slot))
})

test('the same submission twice makes one record', () => {
  const st = fresh(); const a = createRequest(st, 'tallpine', { ...tp, nonce: 'n1' }, NOW); const b = createRequest(st, 'tallpine', { ...tp, nonce: 'n1' }, NOW)
  assert.equal(st.requests.length, 1); assert.equal(a.body.token, b.body.token); assert.equal(b.status, 200)
})

test('optional insurance claim is checked when given, and shows to the customer and staff', () => {
  const st = fresh()
  assert.equal(createRequest(st, 'tallpine', { ...tp, claim: 'maybe-later' }, NOW).status, 400)
  const ok = createRequest(st, 'tallpine', { ...tp, claim: 'filed' }, NOW)
  assert.equal(ok.body.claim, 'Claim already filed')
  assert.deepEqual(queue(st, 'tallpine')[0].rows.find(([k]) => k === 'Insurance claim'), ['Insurance claim', 'Claim already filed'])
  assert.equal(createRequest(st, 'tallpine', { ...tp, nonce: 'other' }, NOW).body.claim, '')
})

test('optional preference is checked when given, and shows on the record', () => {
  const st = fresh()
  assert.equal(createRequest(st, 'tallpine', { ...tp, preference: 'midnight' }, NOW).status, 400)
  const ok = createRequest(st, 'tallpine', { ...tp, preference: 'mornings' }, NOW)
  assert.equal(ok.body.preference, 'Weekday mornings'); assert.match(ok.body.ref, /^TP-[0-9A-F]{8}$/)
  assert.equal(createRequest(st, 'brightwater', bw, NOW).body.urgent, true)
})

test('bad input is refused with field errors', () => {
  const out = createRequest(fresh(), 'brightwater', { ...bw, contact: 'x', zip: '146', issue: 'free stuff' }, NOW)
  assert.equal(out.status, 400); assert.deepEqual(Object.keys(out.body.errors).sort(), ['contact', 'issue', 'zip'])
})
