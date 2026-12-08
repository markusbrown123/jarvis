// The owner-route check (tools/owner-route-lib.mjs) run against the real handlers in process: in-memory store, stand-in Resend.
import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { deps as mail } from '../lib/mail.mjs'
import admin from '../netlify/functions/admin.mjs'
import lead from '../netlify/functions/lead.mjs'
import feed from '../netlify/functions/feed.mjs'
import draft from '../netlify/functions/draft.mjs'
import { approvePage, ownerRoute, reviewLink } from '../tools/owner-route-lib.mjs'

const ADMIN = 'k'.repeat(32)
const KIT = 'https://kit.example'
const ORIGIN = 'https://harbor.example'
const OWNER = 'test-owner@example.com'
const routes = { '/api/admin/clients': admin, '/api/lead': lead, '/api/feed': feed }
const env0 = { ...process.env }
let sent, id

const kitFetch = async (url, init = {}) => {
  const u = new URL(url)
  const h = u.pathname.startsWith('/d/') ? draft : routes[u.pathname]
  return h(new Request(u, init), { ip: '127.0.0.1' })
}
const asAdmin = (body) => kitFetch(`${KIT}/api/admin/clients`, { method: 'POST', headers: { authorization: `Bearer ${ADMIN}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })

beforeEach(async () => {
  globalThis.__kitMemory = {}
  Object.assign(process.env, { KIT_ADMIN_KEY: ADMIN, URL: KIT })
  sent = []
  mail.fetch = async (_u, init) => (sent.push(JSON.parse(init.body)), { ok: true, status: 200 })
  id = (await (await asAdmin({ name: 'Harbor Line Heating & Air', plan: 'launch', oneTimeCents: 100 })).json()).id
  await asAdmin({ id, origins: [ORIGIN], features: { assistant: true, booking: true, followup: false } })
})
afterEach(() => {
  for (const k of ['RESEND_API_KEY', 'KIT_NOTIFY_FROM', 'KIT_ADMIN_KEY', 'URL']) delete process.env[k]
  Object.assign(process.env, env0)
})
const get = async () => (await kitFetch(`${KIT}/api/admin/clients?id=${id}`, { headers: { authorization: `Bearer ${ADMIN}` } })).json()

test('no key on the kit: the check says so, sends nothing, and puts the client back', async () => {
  const { checks, route } = await ownerRoute({ kit: KIT, adminKey: ADMIN, clientId: id, owner: OWNER, fetch: kitFetch })
  assert.equal(route, 'markus')
  assert.ok(checks.some((c) => !c.ok && /not set on the live kit/.test(c.msg)))
  assert.equal(sent.length, 0)
  const c = await get()
  assert.equal(c.features.followup, false)
  assert.equal(c.notifyEmail ?? null, null)
})

test('key and sender set: owner route, one email to the test owner only, client restored, approve page works', async () => {
  Object.assign(process.env, { RESEND_API_KEY: 're_stand_in', KIT_NOTIFY_FROM: 'Automaton <leads@example.test>' })
  const { checks, route } = await ownerRoute({ kit: KIT, adminKey: ADMIN, clientId: id, owner: OWNER, fetch: kitFetch })
  assert.deepEqual(checks.filter((c) => !c.ok), [])
  assert.equal(route, 'owner')
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0].to, [OWNER])
  const c = await get()
  assert.equal(c.features.followup, false)
  assert.equal(c.notifyEmail ?? null, null)

  const link = reviewLink(sent[0].html)
  assert.match(link, /^https:\/\/kit\.example\/d\/[0-9a-f]{32}$/)
  const page = await approvePage({ link, siteName: 'Harbor Line', fetch: kitFetch })
  assert.deepEqual(page.checks.filter((x) => !x.ok), [])
})

test('reviewLink finds the link in text and html, and returns null without one', () => {
  assert.equal(reviewLink('go to https://k.example/d/' + 'a'.repeat(32) + ' now'), 'https://k.example/d/' + 'a'.repeat(32))
  assert.equal(reviewLink('<a href="https://k.example/d/' + 'b'.repeat(32) + '">x</a>'), 'https://k.example/d/' + 'b'.repeat(32))
  assert.equal(reviewLink('nothing here'), null)
})
