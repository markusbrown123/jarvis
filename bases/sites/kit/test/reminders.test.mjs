// The reminder drafts: when they fall due, and what they say. node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { draftReminder, reminderAt, reminderId, reminderItem, reminderState, zonedToUtc } from '../lib/reminders.mjs'
import { getSite } from '../lib/sites.mjs'

const NY = 'America/New_York'
const b = (over = {}) => ({ uid: 'bk_1', site: 'automaton', status: 'booked', title: 'Discovery call', start: '2026-12-10T19:00:00Z', end: '2026-12-10T19:15:00Z', name: 'sam rivera', email: 'sam@roofs.com', timeZone: 'America/Chicago', answers: {}, joinUrl: '', ...over })

test('the reminder falls at 09:00 owner time the day before, across daylight saving', () => {
  assert.equal(new Date(reminderAt(Date.parse('2026-12-10T19:00:00Z'), NY)).toISOString(), '2026-12-09T14:00:00.000Z') // EST, UTC-5
  assert.equal(new Date(reminderAt(Date.parse('2026-07-10T19:00:00Z'), NY)).toISOString(), '2026-07-09T13:00:00.000Z') // EDT, UTC-4
  // a 02:00 ET call on the day after clocks go back still reminds the previous morning
  assert.equal(new Date(reminderAt(Date.parse('2026-11-02T07:00:00Z'), NY)).toISOString(), '2026-11-01T14:00:00.000Z')
  // the owner's own midnight, not UTC's: 23:30 ET on the 10th is the 11th in UTC
  assert.equal(new Date(reminderAt(Date.parse('2026-12-11T04:30:00Z'), NY)).toISOString(), '2026-12-09T14:00:00.000Z')
  assert.equal(new Date(zonedToUtc({ y: 2026, m: 3, d: 8, h: 9 }, NY)).toISOString(), '2026-03-08T13:00:00.000Z') // the spring-forward day
})

test('state: later, due, too late, cancelled, past', () => {
  const call = b()
  const at = reminderAt(Date.parse(call.start), NY)
  assert.equal(reminderState(call, at - 1, NY).state, 'later')
  assert.equal(reminderState(call, at, NY).state, 'due')
  assert.equal(reminderState(call, Date.parse(call.start) - 3600_000, NY).state, 'too_late')
  assert.equal(reminderState(call, Date.parse(call.start) + 1, NY).state, 'none')
  assert.equal(reminderState(b({ status: 'cancelled' }), at, NY).state, 'none')
  assert.equal(reminderState(b({ start: 'nonsense' }), at, NY).state, 'none')
  // booked the evening before: due at once
  assert.equal(reminderState(call, Date.parse('2026-12-09T23:00:00Z'), NY).state, 'due')
})

test('a moved call is a new reminder', () => {
  assert.notEqual(reminderId(b()), reminderId(b({ start: '2026-12-11T19:00:00Z' })))
})

test('the draft: their time zone, what the call covers, a join link only if https, no invented promises', () => {
  const d = draftReminder(b({ joinUrl: 'https://app.cal.com/video/abc' }), getSite('automaton'), { tz: NY })
  assert.match(d.body, /^Hi Sam,/)
  assert.match(d.body, /15-minute discovery call on Thursday, December 10 at 1:00 PM CST/)
  assert.equal(d.whenForOwner, 'Thursday, December 10 at 2:00 PM EST')
  assert.match(d.body, /You can join here: https:\/\/app\.cal\.com\/video\/abc/)
  assert.match(d.body, /Google Business Profile/)
  assert.match(d.subject, /^Reminder: our discovery call, Thursday at 1:00 PM CST$/)
  assert.doesNotMatch(d.body, /\$\d/)
  assert.doesNotMatch(draftReminder(b({ joinUrl: 'javascript:alert(1)' }), getSite('automaton')).body, /join here/)
  assert.doesNotMatch(draftReminder(b({ joinUrl: 'http://x.example' }), getSite('automaton')).body, /join here/)
  // no name, odd zone, unknown site: still a sane note
  const odd = draftReminder(b({ name: '', timeZone: 'Mars/Base' }), null, { tz: NY })
  assert.match(odd.body, /^Hi there,/)
  assert.match(odd.body, /our 15-minute call on Thursday, December 10 at 2:00 PM EST/)
  assert.match(draftReminder(b({ site: 'walkthroughs' }), getSite('walkthroughs')).body, /walkthrough demo/)
})

test('the item carries the address, subject and body; a different zone is spelled out', () => {
  const it = reminderItem(b(), getSite('automaton'), { tz: NY })
  assert.equal(it.id, 'sites:reminder:bk_1:2026-12-10T19:00:00Z')
  assert.match(it.title, /Send a reminder: sam rivera, Thursday, December 10 at 2:00 PM EST/)
  assert.match(it.why, /1:00 PM CST for them/)
  assert.match(it.instructions, /^To: sam@roofs\.com\nSubject: Reminder:/)
})

test('tools/reminders.mjs: reads a saved feed page, uses each booking\'s latest state, prints only what is due', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rem-'))
  const f = join(dir, 'feed.json')
  const ev = (type, r) => ({ type, site: 'automaton', ref: r.uid, record: r })
  writeFileSync(f, JSON.stringify({ events: [ev('booking', b()), ev('booking', b({ uid: 'bk_2', name: 'Cancelled Cal', status: 'cancelled' })), ev('booking_cancelled', b({ uid: 'bk_2', name: 'Cancelled Cal', status: 'cancelled' })), ev('booking', b({ uid: 'bk_3', name: 'Far Future', start: '2026-12-30T19:00:00Z' })), { type: 'lead', site: 'automaton', record: { name: 'x' } }] }))
  const run = (...a) => execFileSync('node', ['tools/reminders.mjs', '--file', f, ...a], { cwd: new URL('..', import.meta.url), encoding: 'utf8' })
  const out = run('--now', '2026-12-09T15:00:00Z')
  assert.match(out, /Sam|sam rivera/)
  assert.match(out, /DUE NOW/)
  assert.doesNotMatch(out, /Cancelled Cal|Far Future/)
  assert.match(run('--now', '2026-12-09T15:00:00Z', '--all'), /Far Future/)
  assert.match(run('--now', '2026-12-08T15:00:00Z'), /No reminders due/)
})

test('a Cal.com booking body (shape read from Cal.com\'s source): link and attendee zone reach the draft', () => {
  const fixture = join(import.meta.dirname, 'fixtures', 'cal-booking-created.json')
  const out = execFileSync('node', [join(import.meta.dirname, '..', 'tools', 'check-booking.mjs'), '--payload', fixture], { encoding: 'utf8' })
  assert.doesNotMatch(out, /FAIL|WARN/)
  assert.match(out, /Their time: Thursday, December 10 at 1:00 PM CST/)
  assert.match(out, /You can join here: https:\/\/app\.cal\.com\/video\//)

  const dir = mkdtempSync(join(tmpdir(), 'kit-'))
  const bad = JSON.parse(execFileSync('cat', [fixture], { encoding: 'utf8' }))
  delete bad.payload.metadata
  bad.payload.location = 'integrations:daily'
  bad.payload.attendees[0].timeZone = ''
  const f = join(dir, 'bad.json')
  writeFileSync(f, JSON.stringify(bad))
  let failed
  try {
    execFileSync('node', [join(import.meta.dirname, '..', 'tools', 'check-booking.mjs'), '--payload', f], { encoding: 'utf8', stdio: 'pipe' })
  } catch (e) {
    failed = e
  }
  assert.equal(failed?.status, 1)
  assert.match(failed.stdout, /FAIL  payload\.metadata\.videoCallUrl/)
  assert.match(failed.stdout, /FAIL  payload\.attendees\[0\]\.timeZone/)
})

test('a join link on an unfamiliar host is kept out of the draft and flagged to Markus', () => {
  const odd = b({ joinUrl: 'https://evil.example/join' })
  assert.doesNotMatch(draftReminder(odd, getSite('automaton')).body, /evil\.example/)
  assert.match(reminderItem(odd, getSite('automaton')).why, /unfamiliar site/)
  assert.match(draftReminder(b({ joinUrl: 'https://meet.google.com/abc-defg-hij' }), getSite('automaton')).body, /meet\.google\.com/)
  assert.doesNotMatch(draftReminder(b({ joinUrl: 'https://notcal.com.evil.example/x' }), getSite('automaton')).body, /join here/)
  assert.doesNotMatch(reminderItem(b({ joinUrl: 'https://app.cal.com/video/x' }), getSite('automaton')).why, /unfamiliar/)
})
