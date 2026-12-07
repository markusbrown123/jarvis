// Follow-up drafts for a client's owner: routing, the emailed link, the approve page, reminders, retries.
// npm test — in-memory store, a stand-in for Resend, no network.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { deps as mail } from '../lib/mail.mjs'
import { deps as botDeps } from '../lib/bot.mjs'
import { followupRoute, draftLeadReply, sweep, MAX_TRIES } from '../lib/drafts.mjs'
import { resolveSite } from '../lib/clients.mjs'
import { signed } from '../netlify/functions/booking.mjs'
import admin from '../netlify/functions/admin.mjs'
import lead from '../netlify/functions/lead.mjs'
import booking from '../netlify/functions/booking.mjs'
import feed from '../netlify/functions/feed.mjs'
import draft from '../netlify/functions/draft.mjs'
import { webhookSecretFor } from '../lib/sites.mjs'
import { createHmac } from 'node:crypto'

const ADMIN = 'k'.repeat(32)
const ORIGIN = 'https://acme-hvac.example'
const KIT = 'https://kit.example'
let sent, mailOk

beforeEach(() => {
  globalThis.__kitMemory = {}
  sent = []
  mailOk = true
  mail.fetch = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization })
    return { ok: mailOk, status: mailOk ? 200 : 500 }
  }
  botDeps.client = null
  Object.assign(process.env, { KIT_ADMIN_KEY: ADMIN, CAL_WEBHOOK_SECRET: 'whsec-master', URL: KIT, RESEND_API_KEY: 're_test', KIT_NOTIFY_FROM: 'Automaton <leads@automaton.example>' })
  delete process.env.KIT_COPY_TO
  delete process.env.KIT_PUBLIC_URL
})

const asAdmin = (body) => admin(new Request(`${KIT}/api/admin/clients`, { method: 'POST', headers: { authorization: `Bearer ${ADMIN}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const SITE = { facts: 'Acme HVAC, Trenton NJ.', booking: { url: 'https://cal.com/acme/estimate', label: 'Book' }, reminder: { call: 'estimate call', covers: "We'll look at the job.", bring: 'The address.', signoff: 'Dana at Acme HVAC' } }

async function client({ features = { assistant: true, booking: true, followup: true }, notifyEmail = 'dana@acme.example', followupTo } = {}) {
  const c = await (await asAdmin({ name: 'Acme HVAC', plan: 'premium', oneTimeCents: 100 })).json()
  return (await asAdmin({ id: c.id, origins: [ORIGIN], features, site: SITE, notifyEmail, ...(followupTo ? { followupTo } : {}) })).json()
}
const lead_ = (id, body = {}) => lead(new Request(`${KIT}/api/lead`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: JSON.stringify({ site: id, name: 'Sam Rivera', email: 'sam@home.example', phone: '609 555 0100', message: 'Furnace is making a banging noise', ...body }) }))
const hook = (c, uid, start, trigger = 'BOOKING_CREATED') => {
  const raw = JSON.stringify({ triggerEvent: trigger, payload: { uid, title: 'Estimate', startTime: start, endTime: new Date(Date.parse(start) + 1800_000).toISOString(), attendees: [{ name: 'Pat Lee', email: 'pat@home.example', timeZone: 'America/Chicago' }], metadata: { videoCallUrl: 'https://cal.com/video/abc' } } })
  return booking(new Request(`${KIT}/api/booking?site=${c.id}`, { method: 'POST', headers: { 'x-cal-signature-256': createHmac('sha256', webhookSecretFor(c.id, 'whsec-master')).update(raw).digest('hex') }, body: raw }))
}
const tokenIn = (m) => /\/d\/([0-9a-f]{32})/.exec(m.body.text)[1]
const get = (t) => draft(new Request(`${KIT}/d/${t}`))
const done = (t, form) => draft(new Request(`${KIT}/d/${t}/done`, { method: 'POST', body: new URLSearchParams(form).toString() }))

test('route: the owner when the package has follow-up and they can be emailed; Markus otherwise; none without follow-up', async () => {
  const c = await client()
  assert.equal(followupRoute(await resolveSite(c.id)), 'owner')
  const noMail = await client({ notifyEmail: '' })
  assert.equal(followupRoute(await resolveSite(noMail.id)), 'markus')
  assert.equal(followupRoute(await resolveSite((await client({ followupTo: 'markus' })).id)), 'markus')
  assert.equal(followupRoute(await resolveSite((await client({ features: { assistant: true, booking: true } })).id)), 'none')
  delete process.env.RESEND_API_KEY
  assert.equal(followupRoute(await resolveSite(c.id)), 'markus', 'no Resend key: the owner cannot be emailed yet')
  assert.equal(followupRoute({ id: 'automaton', name: 'A' }), 'markus', "Markus's own sites stay with him")
})

test('a lead on an owner-route site: one email to the owner with the link, the reply stored, nothing to the visitor, Markus copied', async () => {
  process.env.KIT_COPY_TO = 'business@example.com'
  const c = await client()
  assert.equal((await lead_(c.id)).status, 200)
  assert.equal(sent.length, 1)
  const m = sent[0]
  assert.deepEqual(m.body.to, ['dana@acme.example'])
  assert.deepEqual(m.body.bcc, ['business@example.com'])
  assert.equal(m.body.reply_to, 'sam@home.example')
  assert.match(m.body.html, /Furnace is making a banging noise/)
  assert.match(m.body.html, new RegExp(`${KIT}/d/[0-9a-f]{32}`))
  const page = await (await get(tokenIn(m))).text()
  assert.match(page, /Nothing has been sent/)
  assert.match(page, /Hi Sam,/)
  assert.match(page, /https:\/\/cal\.com\/acme\/estimate/)
  assert.match(page, /Dana at Acme HVAC/)
  assert.match(page, /mailto:sam@home\.example\?subject=/)
  assert.match(page, /sms:6095550100/)
  assert.ok(sent.every((s) => s.body.to[0] === 'dana@acme.example'), 'only ever to the owner')
})

test('the page: private headers, a script only by hash, reading changes nothing, "I sent it" records the edit once', async () => {
  const c = await client()
  await lead_(c.id)
  const t = tokenIn(sent[0])
  const res = await get(t)
  assert.match(res.headers.get('x-robots-tag'), /noindex/)
  assert.match(res.headers.get('cache-control'), /no-store/)
  const csp = res.headers.get('content-security-policy')
  const html = await res.text()
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1]
  assert.ok(csp.includes(`'sha256-${createHash('sha256').update(script).digest('base64')}'`))
  assert.doesNotMatch(csp, /script-src[^;]*unsafe/)
  await get(t)
  assert.match(await (await get(t)).text(), /I sent it/, 'still pending after reads')

  const r = await done(t, { action: 'sent', body: 'Hi Sam, edited by Dana' })
  assert.equal(r.status, 303)
  const after = await (await get(t)).text()
  assert.match(after, /Marked as sent/)
  assert.match(after, /edited by Dana/)
  await done(t, { action: 'skip' })
  assert.match(await (await get(t)).text(), /Marked as sent/, 'a second answer does not undo the first')
})

test('what a visitor typed is escaped on the page and in the email', async () => {
  const c = await client()
  await lead_(c.id, { name: '<img src=x onerror=alert(1)>', message: '"><script>alert(2)</script>' })
  const html = await (await get(tokenIn(sent[0]))).text()
  assert.doesNotMatch(html, /<img src=x|<script>alert/)
  assert.doesNotMatch(sent[0].body.html, /<script>alert|<img src=x/)
})

test('bad or foreign tokens find nothing', async () => {
  assert.equal((await get('0'.repeat(32))).status, 404)
  assert.equal((await get('nope')).status, 404)
  assert.equal((await draft(new Request(`${KIT}/d/${'0'.repeat(32)}/done`, { method: 'POST', body: 'action=sent' }))).status, 404)
})

test('a booking: confirmation drafted once for the owner; a cancelled call gets none and the page says so', async () => {
  const c = await client()
  const start = new Date(Date.now() + 5 * 86400_000).toISOString()
  assert.equal((await hook(c, 'bk1', start)).status, 200)
  assert.equal(sent.length, 1)
  assert.match(sent[0].body.subject, /Call booked: Pat Lee/)
  const t = tokenIn(sent[0])
  assert.match(await (await get(t)).text(), /confirm our estimate call/)
  await hook(c, 'bk1', start) // same delivery again
  assert.equal(sent.length, 1)
  await hook(c, 'bk1', start, 'BOOKING_CANCELLED')
  assert.equal(sent.length, 1)
  assert.match(await (await get(t)).text(), /cancelled, so there is nothing to send/)
})

test('reminders: due at 09:00 the day before, once, drafted for the owner with the join link; none for Markus-route sites', async () => {
  const c = await client()
  const mine = await client({ followupTo: 'markus' })
  const start = '2026-12-20T19:00:00Z'
  await hook(c, 'bk2', start)
  await hook(mine, 'bk3', start)
  sent.length = 0
  const resolve = resolveSite
  assert.deepEqual(await sweep({ now: Date.parse('2026-12-19T13:59:00Z'), resolveSite: resolve, base: KIT }), { reminders: 0, emailed: 0, undelivered: 0 })
  const r = await sweep({ now: Date.parse('2026-12-19T14:00:00Z'), resolveSite: resolve, base: KIT })
  assert.equal(r.reminders, 1)
  assert.equal(sent.length, 1)
  const html = await (await get(tokenIn(sent[0]))).text()
  assert.match(html, /A quick reminder/)
  assert.match(html, /https:\/\/cal\.com\/video\/abc/)
  assert.match(html, /Saturday, December 19|Sunday, December 20 at 1:00 PM CST/)
  assert.equal((await sweep({ now: Date.parse('2026-12-19T18:00:00Z'), resolveSite: resolve, base: KIT })).reminders, 0, 'once')
})

test('an email that fails is retried by the sweep, then put on the feed for Markus after three tries', async () => {
  const c = await client()
  mailOk = false
  await lead_(c.id)
  assert.equal(sent.length, 1)
  const t = tokenIn(sent[0])
  const now = Date.now() + 3600_000
  await sweep({ now, resolveSite, base: KIT })
  await sweep({ now, resolveSite, base: KIT })
  await sweep({ now, resolveSite, base: KIT })
  assert.equal(sent.length, MAX_TRIES, 'three tries in all, no more')
  const events = await (await feed(new Request(`${KIT}/api/feed`, { headers: { authorization: `Bearer ${ADMIN}` } }))).json()
  const stuck = events.events.find((e) => e.type === 'draft_undelivered')
  assert.equal(stuck.record.token, t)
  assert.match(stuck.record.body, /Hi Sam/)
  mailOk = true
  const c2 = await client()
  await lead_(c2.id)
  assert.equal(sent.at(-1).body.to[0], 'dana@acme.example')
  assert.equal(sent.filter((s) => /d\//.test(s.body.text)).length, MAX_TRIES + 1)
})

test('the feed tells JARVIS each site\'s route so it drafts only for Markus-route sites', async () => {
  const c = await client()
  const m = await client({ followupTo: 'markus' })
  await lead_(c.id)
  await lead_(m.id)
  const { events } = await (await feed(new Request(`${KIT}/api/feed`, { headers: { authorization: `Bearer ${ADMIN}` } }))).json()
  const routes = Object.fromEntries(events.filter((e) => e.type === 'lead').map((e) => [e.site, e.siteInfo.route]))
  assert.equal(routes[c.id], 'owner')
  assert.equal(routes[m.id], 'markus')
  assert.equal(sent.length, 2, 'the Markus-route site still sends the owner the plain enquiry email, no draft link')
  assert.doesNotMatch(sent[1].body.html, /\/d\//)
})

test('the lead reply says only what the site has: its booking link or a question, never a price', () => {
  const a = draftLeadReply({ id: 'acme', name: 'Acme', reminder: { signoff: 'Dana' } }, { name: 'sam', phone: '', email: 'a@b.co' })
  assert.match(a.body, /^Hi Sam,/)
  assert.match(a.body, /What time today or tomorrow/)
  assert.match(a.body, /Reply with a number/)
  assert.doesNotMatch(a.body, /\$|free|guarantee/i)
})
