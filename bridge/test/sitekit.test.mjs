// node --test bridge/test/sitekit.test.mjs — leads and bookings from a client's trade site land on Needs with a drafted reply (never sent).
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

process.env.JARVIS_DATA_DIR = mkdtempSync(join(tmpdir(), 'jarvis-sitekit-'))
process.env.JARVIS_NO_LEADS = '1'
const hub = await import('../hub/store.mjs')
const { take } = await import('../hub/sitekit.mjs')

const runner = () => {
  const jobs = []
  return { jobs, start: (j) => jobs.push(j) }
}
const lead = (site, features, ref) => ({
  type: 'lead', site, ref,
  siteInfo: { name: 'Acme Heating', features },
  record: { name: 'Pat Doe', phone: '+16095550123', message: 'Quote request: AC installation\nWhere: Trenton', page: '/quote/' },
})

test('a lead on a follow-up trade site becomes a P1 Needs item and a draft job; nothing is sent', () => {
  const r = runner()
  take(lead('acme-ab12', { assistant: true, booking: true, followup: true }, 'L1'), r)
  const item = hub.getItem('sites:lead:L1')
  assert.equal(item.priority, 'P1')
  assert.match(item.title, /Acme Heating/)
  assert.match(item.instructions, /Quote request: AC installation/)
  assert.ok(item.actions.some((a) => a.label === 'Call them'))
  assert.equal(r.jobs.length, 1)
  assert.match(r.jobs[0].instructions, /give no prices/)
  assert.match(r.jobs[0].instructions, /Don't send anything/)
})

test('a lead on a site without the follow-up package only shows in the activity feed', () => {
  const r = runner()
  take(lead('plain-site', { assistant: false, booking: false, followup: false }, 'L2'), r)
  assert.ok(!hub.getItem('sites:lead:L2'))
  assert.equal(r.jobs.length, 0)
})

test('a booking from a trade site becomes a Needs item with a draft confirming the time', () => {
  const r = runner()
  take({ type: 'booking_created', site: 'acme-ab12', siteInfo: { name: 'Acme Heating', features: { followup: true } }, record: { uid: 'B1', name: 'Pat Doe', email: 'pat@example.com', title: 'Walkthrough demo', start: '2026-12-10T15:00:00Z' } }, r)
  const item = hub.getItem('sites:booking:B1')
  assert.equal(item.priority, 'P2')
  assert.match(item.title, /Call booked/)
  assert.equal(r.jobs.length, 1)
})

test('the text-back keys are one Needs item, added once and left as Markus set it', async () => {
  const { ensureTextbackNeed } = await import('../hub/sitekit.mjs')
  ensureTextbackNeed()
  const item = hub.getItem('sites:textback-keys')
  assert.match(item.instructions, /TWILIO_ACCOUNT_SID/)
  assert.doesNotMatch(JSON.stringify(item), /sk_|AC[0-9a-f]{32}/)
  hub.upsertItem({ id: item.id, state: 'resolved' })
  ensureTextbackNeed()
  assert.equal(hub.getItem(item.id).state, 'resolved')
})
