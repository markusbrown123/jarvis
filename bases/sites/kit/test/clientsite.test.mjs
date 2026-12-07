// A paying client's site with the assistant, booking and follow-up switched on from its client record: no code per client.
// npm test — in-memory store and a stand-in model.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { deps } from '../lib/bot.mjs'
import { cleanFeatures, cleanSiteBlock, resolveSite } from '../lib/clients.mjs'
import { bookingFor, featuresOf, publicConfig, webhookSecretFor } from '../lib/sites.mjs'
import { draftReminder } from '../lib/reminders.mjs'
import admin from '../netlify/functions/admin.mjs'
import { agreement, PLANS } from '../lib/agreement.mjs'
import { kitShip } from '../../sitegen/sitegen.mjs'
import chat from '../netlify/functions/chat.mjs'
import site from '../netlify/functions/site.mjs'
import booking from '../netlify/functions/booking.mjs'
import feed from '../netlify/functions/feed.mjs'
import lead from '../netlify/functions/lead.mjs'

const ADMIN = 'k'.repeat(32)
const MASTER = 'whsec-master'
const ORIGIN = 'https://acme-hvac.example'
let calls

beforeEach(() => {
  globalThis.__kitMemory = {}
  calls = []
  deps.client = { beta: { messages: { create: async (r) => (calls.push(r), { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ reply: 'We serve Trenton.', action: 'booking' }) }] }) } } }
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'test', KIT_ADMIN_KEY: ADMIN, CAL_WEBHOOK_SECRET: MASTER, URL: 'https://kit.example' })
})

const asAdmin = (body) => admin(new Request('https://kit.example/api/admin/clients', { method: 'POST', headers: { authorization: `Bearer ${ADMIN}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const FACTS = 'Acme HVAC is a heating and cooling business in Trenton, NJ.\n\nSERVICES\n- Furnace repair: Furnaces repaired.'
const SITE = { facts: FACTS, greeting: 'Hi, ask about Acme HVAC.', suggestions: ['What do you do?'], accent: '#1F4FBF', theme: 'light', booking: { url: 'https://cal.com/acme-hvac/estimate', label: 'Book a call' }, reminder: { call: 'estimate call', covers: "We'll look at the job.", bring: 'The address.', signoff: 'Acme HVAC' } }

async function published(features = { assistant: true, booking: true, followup: true }, siteBlock = SITE) {
  const c = await (await asAdmin({ name: 'Acme HVAC', plan: 'launch', oneTimeCents: 29900 })).json()
  const u = await (await asAdmin({ id: c.id, origins: [ORIGIN], features, site: siteBlock })).json()
  return u
}
const post = (path, body, headers = {}) => new Request(`https://kit.example${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers }, body: JSON.stringify(body) })

test('cleanSiteBlock: bounds and drops what does not belong; a field left out stays out', () => {
  const b = cleanSiteBlock({ facts: 'x'.repeat(20_000), suggestions: ['a', 'b', 'c', 'd', 'e', '', 5], accent: 'red', theme: 'neon', booking: { url: 'http://insecure.example' }, reminder: { call: 'c', covers: 'v' }, evil: 1, origins: ['https://x.example'] })
  assert.equal(b.facts.length, 12_000)
  assert.deepEqual(b.suggestions, ['a', 'b', 'c', 'd'])
  assert.equal(b.accent, '')
  assert.equal(b.theme, 'dark')
  assert.deepEqual(b.booking, { url: '', label: 'Book a call' })
  assert.equal(b.evil, undefined)
  assert.equal(b.origins, undefined)
  assert.deepEqual(Object.keys(cleanSiteBlock({ greeting: 'hi' })), ['greeting'])
  assert.deepEqual(cleanFeatures({ assistant: 'yes', booking: true }), { assistant: false, booking: true, followup: false, textback: false })
})

test('a client with nothing switched on has no assistant, no booking and no follow-up; a built-in site has all three', async () => {
  const c = await published({}, {})
  const s = await resolveSite(c.id)
  assert.deepEqual(featuresOf(s), { assistant: false, booking: false, followup: false, textback: false })
  assert.equal(bookingFor(s), null)
  assert.deepEqual(featuresOf((await import('../lib/sites.mjs')).getSite('automaton')), { assistant: true, booking: true, followup: true, textback: true })
  const res = await chat(post('/api/chat', { site: c.id, messages: [{ role: 'user', content: 'hi' }] }), { ip: '1.1.1.1' })
  assert.equal(res.status, 404)
  assert.equal(calls.length, 0, 'no model call for a site without the assistant')
  assert.equal((await site(new Request(`https://kit.example/api/site?site=${c.id}`, { headers: { origin: ORIGIN } }))).status, 404)
})

test('a client with the assistant answers from its own facts; booking link comes from its record', async () => {
  const c = await published()
  const res = await chat(post('/api/chat', { site: c.id, messages: [{ role: 'user', content: 'Do you work in Trenton?' }] }), { ip: '1.1.1.1' })
  assert.equal(res.status, 200)
  const out = await res.json()
  assert.equal(out.booking.url, 'https://cal.com/acme-hvac/estimate')
  assert.match(calls[0].system[0].text, /Acme HVAC is a heating and cooling business in Trenton/)
  assert.match(calls[0].system[0].text, /Never invent prices/)
  const cfg = await (await site(new Request(`https://kit.example/api/site?site=${c.id}`, { headers: { origin: ORIGIN } }))).json()
  assert.equal(cfg.theme, 'light')
  assert.equal(cfg.accent, '#1f4fbf')
  assert.equal(cfg.facts, undefined, 'the facts are never sent to the page')
  assert.equal(cfg.reminder, undefined)
  assert.equal((await chat(post('/api/chat', { site: c.id, messages: [{ role: 'user', content: 'hi' }] }, { origin: 'https://evil.example' }), { ip: '1.1.1.2' })).status, 403)
})

test('assistant without booking never offers a call; the switch is the package, so it changes without redeploying', async () => {
  const c = await published({ assistant: true, booking: false, followup: false })
  assert.equal(bookingFor(await resolveSite(c.id)), null)
  const out = await (await chat(post('/api/chat', { site: c.id, messages: [{ role: 'user', content: 'hi' }] }), { ip: '1.1.1.3' })).json()
  assert.equal(out.action, 'lead_form')
  assert.equal(out.booking, null)
  await asAdmin({ id: c.id, features: { assistant: true, booking: true, followup: false } })
  assert.equal(bookingFor(await resolveSite(c.id)).url, 'https://cal.com/acme-hvac/estimate')
})

test('an unpublished client (no origins yet) has no assistant: it only goes live with the site', async () => {
  const c = await (await asAdmin({ name: 'Acme', plan: 'launch', oneTimeCents: 100 })).json()
  await asAdmin({ id: c.id, features: { assistant: true, booking: true, followup: true }, site: SITE })
  assert.equal(await resolveSite(c.id), null)
})

test('booking webhook: a client\'s own calendar signs with its derived secret, and the booking is kept under the client', async () => {
  const c = await published()
  const payload = { triggerEvent: 'BOOKING_CREATED', payload: { uid: 'bk1', title: 'Estimate', startTime: '2026-12-20T15:00:00Z', endTime: '2026-12-20T15:15:00Z', attendees: [{ name: 'Pat', email: 'pat@example.com', timeZone: 'America/Chicago' }], metadata: { videoCallUrl: 'https://app.cal.com/video/abc' } } }
  const raw = JSON.stringify(payload)
  const send = (secret, id = c.id) => booking(new Request(`https://kit.example/api/booking?site=${id}`, { method: 'POST', body: raw, headers: { 'x-cal-signature-256': createHmac('sha256', secret).update(raw).digest('hex') } }))
  assert.equal((await send('wrong')).status, 401)
  assert.equal((await send(webhookSecretFor('someone-else', MASTER))).status, 401, 'another client\'s secret does not work here')
  assert.equal((await send(webhookSecretFor(c.id, MASTER))).status, 200)
  const events = await (await feed(new Request('https://kit.example/api/feed', { headers: { authorization: `Bearer ${ADMIN}` } }))).json()
  const e = events.events.find((x) => x.type === 'booking')
  assert.equal(e.site, c.id)
  assert.equal(e.record.site, c.id)
  assert.equal(e.siteInfo.name, 'Acme HVAC')
  assert.deepEqual(e.siteInfo.features, { assistant: true, booking: true, followup: true, textback: false })
  assert.equal(e.siteInfo.reminder.call, 'estimate call')
  assert.equal(e.siteInfo.client, true)
})

test('the master secret still signs for the kit\'s own sites, and a client without booking cannot use a derived secret', async () => {
  const c = await published({ assistant: true, booking: false, followup: false })
  const raw = JSON.stringify({ triggerEvent: 'BOOKING_CREATED', payload: { uid: 'bk2', startTime: '2026-12-20T15:00:00Z', attendees: [{ name: 'A', email: 'a@example.com' }] } })
  const sign = (s) => createHmac('sha256', s).update(raw).digest('hex')
  const send = (id, s) => booking(new Request(`https://kit.example/api/booking?site=${id}`, { method: 'POST', body: raw, headers: { 'x-cal-signature-256': sign(s) } }))
  assert.equal((await send('automaton', MASTER)).status, 200)
  assert.equal((await send(c.id, webhookSecretFor(c.id, MASTER))).status, 401)
})

test('the reminder for a client\'s booked call uses its wording and is signed by the business, not by Markus', async () => {
  const c = await published()
  const s = await resolveSite(c.id)
  const d = draftReminder({ name: 'Pat Lee', email: 'pat@example.com', start: '2026-12-20T15:00:00Z', end: '2026-12-20T15:15:00Z', timeZone: 'America/Chicago', joinUrl: 'https://app.cal.com/video/abc' }, s)
  assert.match(d.body, /Hi Pat,/)
  assert.match(d.body, /our 15-minute estimate call on/)
  assert.match(d.body, /We'll look at the job\./)
  assert.match(d.body, /Acme HVAC$/)
  assert.doesNotMatch(d.body, /Markus/)
})

test('a lead on a client site still reaches the feed with the site\'s switches', async () => {
  const c = await published({ assistant: false, booking: false, followup: false }, {})
  const res = await lead(post('/api/lead', { site: c.id, name: 'Pat', phone: '609 555 0100' }))
  assert.equal(res.status, 200)
  const events = await (await feed(new Request('https://kit.example/api/feed', { headers: { authorization: `Bearer ${ADMIN}` } }))).json()
  const e = events.events.find((x) => x.type === 'lead')
  assert.deepEqual(e.siteInfo.features, { assistant: false, booking: false, followup: false, textback: false })
})

test('publicConfig never carries the facts or the reminder', async () => {
  const c = await published()
  const cfg = publicConfig(await resolveSite(c.id))
  assert.deepEqual(Object.keys(cfg).sort(), ['accent', 'booking', 'contact', 'greeting', 'id', 'name', 'suggestions', 'thanks', 'theme'])
})

test('each package ships with the agreement plan that describes it: the middle one is sold as assistant and booking, with no follow-up promised', async () => {
  const biz = JSON.parse((await import('node:fs')).readFileSync(new URL('../tools/example-business.json', import.meta.url), 'utf8'))
  const ship = (pkg) => kitShip(biz, { package: pkg, kitUrl: 'https://kit.example', clientId: 'acme', bookingUrl: 'https://cal.com/acme/estimate' }).admin
  assert.deepEqual(['site', 'bot', 'followup'].map((p) => ship(p).plan), ['launch', 'assist', 'premium'])
  for (const p of ['site', 'bot', 'followup']) assert.ok(PLANS[ship(p).plan], `${p} maps to a real plan`)
  const text = (plan) => JSON.stringify(agreement({ name: 'Acme', plan, oneTimeCents: 49900, monthlyCents: 4900 }))
  assert.match(text('assist'), /Assistant & Booking/)
  assert.match(text('assist'), /Calls booked from the site/)
  assert.doesNotMatch(text('assist'), /follow-up drafted/)
  assert.match(text('premium'), /follow-up drafted/)
  assert.doesNotMatch(text('launch'), /assistant on the site/)
  // the admin function takes the plan on create and on update while nothing is accepted
  const c = await (await asAdmin({ name: 'Acme HVAC', plan: 'assist', oneTimeCents: 49900, monthlyCents: 4900 })).json()
  assert.equal(c.plan, 'assist')
  const u = await (await asAdmin({ id: c.id, plan: ship('followup').plan, features: ship('followup').features })).json()
  assert.equal(u.plan, 'premium')
  const bad = await asAdmin({ name: 'Acme', plan: 'gold', oneTimeCents: 1 })
  assert.equal(bad.status, 400)
  assert.match((await bad.json()).error, /launch\|assist\|premium/)
})
