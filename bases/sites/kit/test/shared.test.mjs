// The parts the tower site and the studio template share: the inquiry form (checks, payload, markup) and that what it
// sends is exactly what the kit's lead endpoint accepts.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { renderInquiry, checkInquiry, inquiryPayload } from '../public/shared/inquiry.mjs'
import lead from '../netlify/functions/lead.mjs'

beforeEach(() => {
  globalThis.__kitMemory = {}
})

test('checkInquiry asks for an email or a phone and checks both the way the endpoint does', () => {
  assert.equal(checkInquiry({ name: 'A' }).ok, false)
  assert.ok(checkInquiry({ name: 'A' }).errors.email)
  assert.equal(checkInquiry({ email: 'a@b.co' }).ok, true)
  assert.equal(checkInquiry({ phone: '555 010 0199' }).ok, true)
  assert.ok(checkInquiry({ email: 'a@b' }).errors.email)
  assert.ok(checkInquiry({ phone: '12' }).errors.phone)
  assert.ok(checkInquiry({ phone: 'call me' }).errors.phone)
})

test('inquiryPayload leads with the topic and keeps the trap field', () => {
  const p = inquiryPayload({ name: ' Ana ', email: 'ana@x.co', message: 'Hello', website: '' }, { site: 'aurelle', page: '/explorer/tower/', topicLabel: 'Floor 12 · The Quay Residence' })
  assert.equal(p.site, 'aurelle')
  assert.equal(p.name, 'Ana')
  assert.equal(p.message, 'About: Floor 12 · The Quay Residence\n\nHello')
  assert.equal(p.website, '')
  assert.equal(inquiryPayload({ email: 'a@b.co' }, { site: 's' }).message, '')
})

test('renderInquiry: labelled fields, the topic list, a live status region, everything escaped', () => {
  const html = renderInquiry({ id: 'f', site: 'x"y', topics: [{ value: '12', label: 'Floor <12>' }], topic: '12', contact: 'hello@example.com' })
  for (const k of ['name', 'email', 'phone', 'topic', 'message']) assert.match(html, new RegExp(`<label for="f-${k}"`), `no label for ${k}`)
  assert.match(html, /<option value="12" selected>Floor &lt;12&gt;<\/option>/)
  assert.match(html, /data-site="x&quot;y"/)
  assert.match(html, /role="status" aria-live="polite"/)
  assert.match(html, /name="website" tabindex="-1"/)
  assert.ok(!renderInquiry({ site: 's' }).includes('<select'), 'no topic list without topics')
})

test('what the form sends is accepted by the real lead endpoint, for both site families', async () => {
  for (const site of ['aurelle', 'automaton']) {
    const body = inquiryPayload({ name: 'Test', email: 'test@example.com', message: 'Hi' }, { site, page: '/x', topicLabel: 'Floor 3' })
    const res = await lead(new Request('https://kit.example/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), { ip: '127.0.0.1' })
    const out = await res.json()
    assert.equal(res.status, 200, `${site}: ${JSON.stringify(out)}`)
    assert.equal(out.ok, true)
  }
  const kept = [...globalThis.__kitMemory.leads.values()].map((v) => JSON.parse(v))
  assert.equal(kept.length, 2)
  assert.match(kept[0].message, /^About: Floor 3/)
})
