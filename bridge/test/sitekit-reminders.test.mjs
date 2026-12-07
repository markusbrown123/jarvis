// node --test bridge/test/sitekit-reminders.test.mjs — a booked call gets a reminder item the day before; a moved or cancelled one withdraws it.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

process.env.JARVIS_DATA_DIR = mkdtempSync(join(tmpdir(), 'jarvis-rem-'))
process.env.KIT_OWNER_TZ = 'America/New_York'
const hub = await import('../hub/store.mjs')
const sitekit = await import('../hub/sitekit.mjs')

const rec = (over = {}) => ({ uid: 'bk_9', status: 'booked', title: 'Discovery call', start: '2026-12-10T19:00:00Z', end: '2026-12-10T19:15:00Z', name: 'Sam Rivera', email: 'sam@roofs.com', timeZone: 'America/Chicago', answers: {}, joinUrl: '', ...over })
const ev = (type, r) => ({ type, site: 'automaton', ref: r.uid, record: r })
const at = (iso) => Date.parse(iso)
const ID = (start) => `sites:reminder:bk_9:${start}`

test('nothing before the day before; then one item with the draft, once; moved or cancelled withdraws it', () => {
  sitekit.take(ev('booking', rec()), null)
  sitekit.remind(at('2026-12-09T13:59:00Z')) // 08:59 in New York
  assert.equal(hub.getItem(ID('2026-12-10T19:00:00Z')), null)

  sitekit.remind(at('2026-12-09T14:00:00Z')) // 09:00
  const item = hub.getItem(ID('2026-12-10T19:00:00Z'))
  assert.equal(item.state, 'open')
  assert.match(item.title, /Send a reminder: Sam Rivera, Thursday, December 10 at 2:00 PM EST/)
  assert.match(item.instructions, /^To: sam@roofs\.com\nSubject: Reminder: our discovery call/)
  assert.equal(item.actions.find((a) => a.label === 'Copy the reminder').kind, 'copy')

  hub.upsertItem({ id: item.id, state: 'resolved' }, { fromSource: false }) // Markus sent it
  sitekit.remind(at('2026-12-09T15:00:00Z'))
  assert.equal(hub.getItem(item.id).state, 'resolved') // not drafted again

  // moved: the new time gets its own reminder
  sitekit.take(ev('booking_rescheduled', rec({ status: 'rescheduled', start: '2026-12-11T19:00:00Z', end: '2026-12-11T19:15:00Z' })), null)
  sitekit.remind(at('2026-12-10T14:00:00Z'))
  assert.equal(hub.getItem(ID('2026-12-11T19:00:00Z')).state, 'open')

  // cancelled: the open reminder is withdrawn
  sitekit.take(ev('booking_cancelled', rec({ status: 'cancelled', start: '2026-12-11T19:00:00Z' })), null)
  sitekit.remind(at('2026-12-10T15:00:00Z'))
  assert.equal(hub.getItem(ID('2026-12-11T19:00:00Z')).state, 'canceled')
})

test('a call under two hours away gets no reminder', () => {
  sitekit.take(ev('booking', rec({ uid: 'bk_10', start: '2026-12-20T19:00:00Z' })), null)
  sitekit.remind(at('2026-12-20T18:00:00Z'))
  assert.equal(hub.getItem('sites:reminder:bk_10:2026-12-20T19:00:00Z'), null)
})

const client = (over = {}) => ({ name: 'Acme HVAC', client: true, features: { assistant: true, booking: true, followup: true }, reminder: { call: 'estimate call', covers: "We'll look at the job.", bring: 'The address.', signoff: 'Acme HVAC' }, ...over })
const cev = (type, r, info) => ({ type, site: 'acme-hvac-ab12', ref: r.uid, record: r, siteInfo: info })

test('a client site with follow-up on: the lead and the booking reach Needs, drafted in the business\'s voice, and the reminder is signed by the business', () => {
  const briefs = []
  const runner = { start: (o) => briefs.push(o.instructions) }
  sitekit.take({ ...cev('lead', { name: 'Pat', phone: '609 555 0100', message: 'Furnace is out' }, client()), ref: 'ld_1' }, runner)
  const lead = hub.getItem('sites:lead:ld_1')
  assert.ok(lead, 'a Needs item for the lead')
  assert.match(lead.title, /New lead on Acme HVAC: Pat/)
  assert.match(briefs[0], /in the voice of Acme HVAC, signed by them and not by Markus/)

  sitekit.take(cev('booking', rec({ uid: 'bk_c1', start: '2026-12-10T19:00:00Z', end: '2026-12-10T19:15:00Z' }), client()), runner)
  assert.match(briefs[1], /in the voice of Acme HVAC/)
  sitekit.remind(at('2026-12-09T14:00:00Z'))
  const item = hub.getItem('sites:reminder:bk_c1:2026-12-10T19:00:00Z')
  assert.match(item.title, /^Acme HVAC: Send a reminder: Sam Rivera/)
  assert.match(item.instructions, /our 15-minute estimate call/)
  assert.match(item.instructions, /Acme HVAC$/)
  assert.doesNotMatch(item.instructions, /Markus/)
})

test('a client site without follow-up: nothing on Needs, nothing drafted, no reminder', () => {
  let started = 0
  const runner = { start: () => started++ }
  const off = client({ features: { assistant: true, booking: true, followup: false } })
  sitekit.take(cev('lead', { name: 'Quinn', phone: '609 555 0111' }, off), runner)
  sitekit.take(cev('booking', rec({ uid: 'bk_c2', start: '2026-12-10T19:00:00Z' }), off), runner)
  sitekit.remind(at('2026-12-09T14:00:00Z'))
  assert.equal(started, 0)
  assert.equal(hub.getItem('sites:reminder:bk_c2:2026-12-10T19:00:00Z'), null)
  assert.equal(hub.getItem('sites:booking:bk_c2'), null)
})
