// The post-job Google review request: drafted for the owner, the same words for every customer, nothing sent to the customer.
// npm test — in-memory store, a stand-in for Resend, no network.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { deps as mail } from '../lib/mail.mjs'
import { draftReviewRequest, getDraft } from '../lib/drafts.mjs'
import { cleanSiteBlock } from '../lib/clients.mjs'
import admin from '../netlify/functions/admin.mjs'
import review from '../netlify/functions/review-request.mjs'
import draft from '../netlify/functions/draft.mjs'
import { siteBlock } from '../../sitegen/kitconfig.mjs'

const ADMIN = 'k'.repeat(32)
const KIT = 'https://kit.example'
const REVIEW = 'https://search.google.com/local/writereview?placeid=ChIJ_dummy_place_id_0001'
let sent

beforeEach(() => {
  globalThis.__kitMemory = {}
  sent = []
  mail.fetch = async (url, init) => {
    sent.push(JSON.parse(init.body))
    return { ok: true, status: 200 }
  }
  Object.assign(process.env, { KIT_ADMIN_KEY: ADMIN, URL: KIT, RESEND_API_KEY: 're_test', KIT_NOTIFY_FROM: 'Automaton <leads@automaton.example>' })
  delete process.env.KIT_COPY_TO
})

const asAdmin = (body) => admin(new Request(`${KIT}/api/admin/clients`, { method: 'POST', headers: { authorization: `Bearer ${ADMIN}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const ask = (body, key = ADMIN) => review(new Request(`${KIT}/api/admin/review-request`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }))
async function client(site = { review: { url: REVIEW }, reminder: { signoff: 'Dana at Acme HVAC' } }) {
  const c = await (await asAdmin({ name: 'Acme HVAC', plan: 'premium', oneTimeCents: 100 })).json()
  return (await asAdmin({ id: c.id, origins: ['https://acme-hvac.example'], features: { assistant: true, booking: true, followup: true }, notifyEmail: 'dana@acme.example', site })).json()
}

test('every customer gets the same request: no gating, nothing offered, no review written for them', () => {
  const site = { name: 'Acme HVAC', review: { url: REVIEW }, reminder: { signoff: 'Dana' } }
  const a = draftReviewRequest(site, { name: 'Sam Rivera' })
  const b = draftReviewRequest(site, { name: 'Pat Lee' })
  assert.equal(a.body.replace('Sam', 'X'), b.body.replace('Pat', 'X'), 'the same words whoever the customer is')
  assert.ok(a.body.includes(REVIEW))
  assert.match(a.body, /good or bad/)
  assert.match(a.body, /neighbors/, 'US spelling')
  assert.doesNotMatch(a.body, /discount|gift|reward|free|coupon|5[- ]star|five[- ]star|if you were happy|if you('| a)re (happy|satisfied)/i)
  assert.equal(draftReviewRequest({ name: 'Acme' }, { name: 'Sam' }), null, 'no Google review link, no request')
})

test('the site block keeps only a Google write-a-review link', () => {
  assert.equal(cleanSiteBlock({ review: { url: REVIEW } }).review.url, REVIEW)
  assert.equal(cleanSiteBlock({ review: { url: 'https://g.page/r/CdummyReview01/review' } }).review.url, 'https://g.page/r/CdummyReview01/review')
  for (const bad of ['https://evil.example/review', 'http://search.google.com/local/writereview?placeid=ChIJ_dummy_place_id_0001', 'javascript:alert(1)'])
    assert.equal(cleanSiteBlock({ review: { url: bad } }).review.url, '', bad)
  const m = { name: 'Acme', noun: 'HVAC', city: 'Tampa', services: [], areas: [], look: { pal: { theme: 'light' } }, google: { reviewUrl: REVIEW } }
  assert.equal(siteBlock(m).review.url, REVIEW, 'sitegen hands the kit the review link')
  assert.equal(siteBlock({ ...m, google: null }).review, undefined)
})

test('a finished job: one draft for the owner, made once, the owner emailed the link, nothing to the customer', async () => {
  const c = await client()
  assert.equal((await ask({ site: c.id, name: 'Sam Rivera', email: 'sam@home.example' }, 'x'.repeat(32))).status, 401)
  const r = await ask({ site: c.id, name: 'Sam Rivera', email: 'sam@home.example', phone: '609 555 0100', job: 'a new AC unit' })
  assert.equal(r.status, 201)
  const out = await r.json()
  assert.equal(out.route, 'owner')
  const d = await getDraft(out.token)
  assert.equal(d.kind, 'review')
  assert.equal(d.state, 'pending')
  assert.match(d.body, /a new AC unit/)
  assert.ok(d.body.includes(REVIEW))
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0].to, ['dana@acme.example'], 'only the owner is written to')
  assert.ok(!JSON.stringify(sent).includes('"sam@home.example"]'), 'the customer is never a recipient')
  const again = await ask({ site: c.id, name: 'Sam Rivera', email: 'sam@home.example', phone: '609 555 0100', job: 'a new AC unit' })
  assert.equal(again.status, 200)
  assert.equal((await again.json()).created, false, 'one request per job')
  assert.equal(sent.length, 1)
  const page = await (await draft(new Request(`${KIT}/d/${out.token}`))).text()
  assert.match(page, /Ask for a Google review/)
  assert.match(page, /Nothing has been sent/)
})

test('no review link or no way to reach the customer: refused, nothing drafted', async () => {
  const c = await client({ reminder: { signoff: 'Dana' } })
  assert.equal((await ask({ site: c.id, name: 'Sam', email: 'sam@home.example' })).status, 409)
  const ok = await client()
  assert.equal((await ask({ site: ok.id, name: 'Sam' })).status, 400)
  assert.equal((await ask({ site: 'nope', name: 'Sam', email: 'sam@home.example' })).status, 404)
  assert.equal(sent.length, 0)
})

test('a package without follow-up: refused before anything about the customer is stored', async () => {
  const c = await (await asAdmin({ name: 'Acme HVAC', plan: 'launch', oneTimeCents: 100 })).json()
  await asAdmin({ id: c.id, origins: ['https://acme-hvac.example'], features: { assistant: false, booking: false, followup: false }, notifyEmail: 'dana@acme.example', site: { review: { url: REVIEW } } })
  const r = await ask({ site: c.id, name: 'Sam Rivera', email: 'sam@home.example', phone: '609 555 0100' })
  assert.equal(r.status, 409)
  assert.doesNotMatch(JSON.stringify(globalThis.__kitMemory), /sam@home\.example|609 555 0100/, 'no draft, no event, no customer details kept')
  assert.equal(sent.length, 0)
})
