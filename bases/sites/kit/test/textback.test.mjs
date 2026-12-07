// Missed-call text-back stub: Twilio's signature, the kept call, the drafted text for the owner, and that nothing is sent.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { deps as mail } from '../lib/mail.mjs'
import { twilioSignature, callerPhone, draftTextback, MISSED } from '../lib/textback.mjs'
import admin from '../netlify/functions/admin.mjs'
import missed from '../netlify/functions/missed-call.mjs'
import feed from '../netlify/functions/feed.mjs'
import draft from '../netlify/functions/draft.mjs'

const ADMIN = 'k'.repeat(32)
const KIT = 'https://kit.example'
const TOKEN = 'twilio-auth-token'
let sent

beforeEach(() => {
  globalThis.__kitMemory = {}
  sent = []
  mail.fetch = async (url, init) => (sent.push({ url, body: JSON.parse(init.body) }), { ok: true, status: 200 })
  Object.assign(process.env, { KIT_ADMIN_KEY: ADMIN, URL: KIT, TWILIO_AUTH_TOKEN: TOKEN, RESEND_API_KEY: 're_test', KIT_NOTIFY_FROM: 'A <a@automaton.example>' })
  delete process.env.KIT_PUBLIC_URL
})

const asAdmin = (b) => admin(new Request(`${KIT}/api/admin/clients`, { method: 'POST', headers: { authorization: `Bearer ${ADMIN}`, 'content-type': 'application/json' }, body: JSON.stringify(b) }))
async function client(features = { assistant: true, booking: true, followup: true, textback: true }, extra = {}) {
  const c = await (await asAdmin({ name: 'Acme HVAC', plan: 'premium', oneTimeCents: 100 })).json()
  return (await asAdmin({ id: c.id, origins: ['https://acme.example'], features, site: { facts: 'Acme.', booking: { url: 'https://cal.com/markus-brown-tg4mc0/discovery-call', label: 'Book' } }, notifyEmail: 'dana@acme.example', ...extra })).json()
}
const call = (c, params, { token = TOKEN, sig } = {}) => {
  const url = `${KIT}/api/missed-call?site=${c.id}`
  const body = new URLSearchParams(params).toString()
  return missed(new Request(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': sig ?? twilioSignature(token, url, params) }, body }))
}
const RING = { CallSid: 'CA1', From: '+16095550100', To: '+17244425261', CallStatus: 'no-answer' }

test('callerPhone keeps US numbers and drops everything else', () => {
  assert.equal(callerPhone('(609) 555-0100'), '+16095550100')
  assert.equal(callerPhone('+16095550100'), '+16095550100')
  assert.equal(callerPhone('anonymous'), null)
  assert.equal(callerPhone('12345'), null)
  assert.ok(MISSED.has('busy') && !MISSED.has('completed'))
})

test('the text names the business and carries the booking link; it promises no price or time', () => {
  const { body } = draftTextback({ id: 'x', client: true, name: 'Acme HVAC', features: { booking: true }, booking: { url: 'https://cal.com/a/b' } })
  assert.match(body, /Acme HVAC/)
  assert.match(body, /https:\/\/cal\.com\/a\/b/)
  assert.doesNotMatch(body, /\$|\d{1,2}:\d\d/)
})

test('not set up without the Twilio token, and a wrong signature is refused', async () => {
  const c = await client()
  delete process.env.TWILIO_AUTH_TOKEN
  assert.equal((await call(c, RING)).status, 503)
  process.env.TWILIO_AUTH_TOKEN = TOKEN
  assert.equal((await call(c, RING, { sig: 'nope' })).status, 403)
  assert.equal((await call(c, RING, { token: 'other' })).status, 403)
})

test('a missed call is kept, put on the feed, and drafted for the owner; nothing goes to the caller', async () => {
  const c = await client()
  const res = await call(c, RING)
  assert.equal(res.status, 200)
  assert.match(await res.text(), /<Response\/>/)
  const events = (await (await feed(new Request(`${KIT}/api/feed?since=0`, { headers: { authorization: `Bearer ${ADMIN}` } }))).json()).events
  assert.ok(events.some((e) => e.type === 'missed_call' && e.site === c.id))
  assert.equal(sent.length, 1, 'one email, to the owner')
  assert.match(JSON.stringify(sent[0].body.to), /dana@acme\.example/)
  assert.ok(sent.every((x) => !JSON.stringify(x.body.to).includes('+1609')))
  const t = /\/d\/([0-9a-f]{32})/.exec(sent[0].body.text)[1]
  const page = await (await draft(new Request(`${KIT}/d/${t}`))).text()
  assert.match(page, /Text back a missed call/)
  assert.match(page, /sms:\+16095550100/)
  assert.match(page, /Nothing has been sent/)
})

test('the same caller ringing twice in a few hours gets one draft; answered calls and the business\'s own number get none', async () => {
  const c = await client()
  await call(c, RING)
  await call(c, { ...RING, CallSid: 'CA2' })
  assert.equal(sent.length, 1)
  await call(c, { ...RING, CallSid: 'CA3', From: '+16095550111', CallStatus: 'completed' })
  await call(c, { ...RING, CallSid: 'CA4', From: '+17244425261' })
  await call(c, { ...RING, CallSid: 'CA5', From: 'anonymous' })
  assert.equal(sent.length, 1)
})

test('a client without the text-back switch is not found; a markus-routed client gets no email', async () => {
  const off = await client({ assistant: true, booking: true, followup: true })
  assert.equal((await call(off, RING)).status, 404)
  const m = await client(undefined, { followupTo: 'markus' })
  assert.equal((await call(m, { ...RING, CallSid: 'CA9' })).status, 200)
  assert.equal(sent.length, 0)
})
