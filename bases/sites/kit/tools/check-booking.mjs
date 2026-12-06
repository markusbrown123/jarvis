#!/usr/bin/env node
/**
 * Check that a real Cal.com booking arrives the way the kit expects: the join link
 * (payload.metadata.videoCallUrl) and the attendee's time zone (payload.attendees[0].timeZone).
 * Nothing is sent and nothing leaves this machine except the optional feed read.
 *
 *   node tools/check-booking.mjs --payload body.json     # one webhook body, exactly as received
 *   node tools/check-booking.mjs --file feed.json        # a saved feed page (bookings the kit already holds)
 *   KIT_URL=… KIT_ADMIN_KEY=… node tools/check-booking.mjs   # the live feed, newest booking
 *
 * --payload runs the raw body through the kit's own booking function (signed with a throwaway
 * secret) and then the reminder drafter, so what you see is what the kit would keep and say.
 * Exit code 1 if anything it relies on is missing.
 */
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { getSite } from '../lib/sites.mjs'
import { draftReminder, knownJoinLink, ownerZone } from '../lib/reminders.mjs'

const args = process.argv.slice(2)
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const tz = ownerZone()
const zoneOk = (z) => {
  try {
    return !!z && new Intl.DateTimeFormat('en-US', { timeZone: z }) && true
  } catch {
    return false
  }
}
const iso = (s) => /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)$/.test(String(s)) && !Number.isNaN(Date.parse(s))

const rows = []
const check = (ok, what, detail = '', warn = false) => rows.push({ ok, what, detail, warn })

/** Where the raw body carries the link and the zone, before the kit touches it. */
function checkBody(raw) {
  let hook
  try {
    hook = JSON.parse(raw)
  } catch {
    check(false, 'body is JSON')
    return null
  }
  const p = hook.payload ?? {}
  check(['BOOKING_CREATED', 'BOOKING_RESCHEDULED', 'BOOKING_CANCELLED'].includes(hook.triggerEvent), 'triggerEvent is one the kit handles', String(hook.triggerEvent))
  check(!!p.uid, 'payload.uid (the booking id)', p.uid ?? 'missing')
  check(iso(p.startTime) && iso(p.endTime), 'payload.startTime / endTime are ISO times', `${p.startTime} → ${p.endTime}`)
  const z = p.attendees?.[0]?.timeZone
  check(zoneOk(z), 'payload.attendees[0].timeZone is a real IANA zone', String(z))
  const m = p.metadata?.videoCallUrl
  check(/^https:\/\/\S+$/.test(m ?? ''), 'payload.metadata.videoCallUrl is an https link', String(m ?? 'missing'))
  if (!m) check(/^https:\/\/\S+$/.test(p.location ?? ''), 'fallback: payload.location is a link', String(p.location), true)
  return hook
}

/** What the kit kept (or would keep) for that booking, and the reminder it would draft. */
function checkRecord(b) {
  check(!!b.email && !!b.name, 'name and email kept', `${b.name} <${b.email}>`)
  check(zoneOk(b.timeZone), 'kept timeZone is usable (else the reminder falls back to your zone)', b.timeZone || 'empty')
  check(!!b.joinUrl, 'kept joinUrl is an https link', b.joinUrl || 'empty')
  if (b.joinUrl) check(!!knownJoinLink(b.joinUrl), 'join link is on a known call host (else it is left out of the draft for you to check)', b.joinUrl, true)
  if (iso(b.start)) {
    const d = draftReminder(b, getSite(b.site), { tz })
    check(!b.joinUrl || d.body.includes(b.joinUrl) || !knownJoinLink(b.joinUrl), 'the draft carries the join link', '')
    console.log(`\nThe reminder it would draft (nothing is sent):\n  Subject: ${d.subject}\n  Their time: ${d.whenForThem}\n  Your time:  ${d.whenForOwner}\n\n${d.body.replace(/^/gm, '  ')}\n`)
  }
}

async function viaKit(raw) {
  globalThis.__kitMemory = {}
  const secret = 'check-booking-throwaway-secret'
  process.env.CAL_WEBHOOK_SECRET = secret
  const { default: booking } = await import('../netlify/functions/booking.mjs')
  const sig = createHmac('sha256', secret).update(raw).digest('hex')
  const res = await booking(new Request('https://kit.local/api/booking?site=automaton', { method: 'POST', headers: { 'x-cal-signature-256': sig }, body: raw }))
  check(res.status === 200, 'the kit accepts it', `HTTP ${res.status}`)
  const uid = JSON.parse(raw).payload?.uid
  const stored = globalThis.__kitMemory.bookings?.get(uid)
  return stored ? JSON.parse(stored) : null
}

async function feedRecords() {
  if (opt('--file')) return JSON.parse(readFileSync(opt('--file'), 'utf8')).events ?? []
  const { KIT_URL, KIT_ADMIN_KEY } = process.env
  if (!KIT_URL || !KIT_ADMIN_KEY) throw new Error('Give --payload <file>, --file <feed.json>, or set KIT_URL and KIT_ADMIN_KEY.')
  const res = await fetch(`${KIT_URL.replace(/\/+$/, '')}/api/feed?since=0`, { headers: { authorization: `Bearer ${KIT_ADMIN_KEY}` } })
  if (!res.ok) throw new Error(`the kit answered ${res.status}`)
  return (await res.json()).events ?? []
}

if (opt('--payload')) {
  const raw = readFileSync(opt('--payload'), 'utf8')
  if (checkBody(raw)) {
    const rec = await viaKit(raw)
    if (rec) checkRecord(rec)
  }
} else {
  const bookings = (await feedRecords()).filter((e) => e.type?.startsWith('booking') && e.record?.uid)
  if (!bookings.length) check(false, 'a booking in the feed', 'none yet: make a test booking on the Cal.com event first')
  else {
    const e = bookings[bookings.length - 1]
    console.log(`Newest booking: ${e.record.uid} (${e.type}, site ${e.site})`)
    checkRecord({ ...e.record, site: e.site })
  }
}

for (const r of rows) console.log(`${r.ok ? 'PASS' : r.warn ? 'WARN' : 'FAIL'}  ${r.what}${r.detail ? `  [${r.detail}]` : ''}`)
process.exit(rows.some((r) => !r.ok && !r.warn) ? 1 : 0)
