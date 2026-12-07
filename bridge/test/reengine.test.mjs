// node --test bridge/test/ — the real estate lead engine inside JARVIS: setup gate, Needs items, signed links, outcome form.
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

process.env.JARVIS_DATA_DIR = mkdtempSync(join(tmpdir(), 'jarvis-'))
process.env.JARVIS_NO_LEADS = '1'
process.env.GOOGLE_PLACES_API_KEY = 'test-key-never-used' // so no Keychain lookup; the tests never arm a search with towns
process.env.RE_SAMPLE_DIR = mkdtempSync(join(tmpdir(), 'sample-'))
const hub = await import('../hub/store.mjs')
const le = await import('../hub/leadengine.mjs')
const re = await import('../hub/reengine.mjs')
const { open, run } = await import('../../bases/realestate/engine/engine.mjs')

// Four agents, already found (as if Google had returned them), no site on their listing.
const store = open(join(hub.DATA_DIR, 'leads-realestate'))
for (const i of [1, 2, 3, 4])
  store.putLead({
    id: `re_T${i}`,
    kind: 'realestate',
    name: `Test ${i} Luxury Properties`,
    phone: `+1212555010${i}`,
    phoneDisplay: `(212) 555-010${i}`,
    city: 'New York',
    state: 'NY',
    reviews: 30,
    rating: 4.8,
    businessStatus: 'OPERATIONAL',
    stage: 'found',
  })
store.save()
await run(store, { shortlistSize: 25, batchSize: 3 })
await re.tick()

const srv = createServer(async (req, res) => {
  if (await re.serve(req, res, new URL(req.url, 'http://x').pathname)) return
  res.writeHead(418)
  res.end()
})
await new Promise((r) => srv.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${srv.address().port}`
test.after(() => srv.close())

test('nothing is searched or spent until Markus sets it up; a setup item says how', async () => {
  assert.equal(re.config().armed, false)
  assert.deepEqual(re.config().areas, ['New Jersey', 'New York, NY', 'Philadelphia, PA'])
  assert.equal(hub.getItem('leads:re:setup').state, 'open')
  const st = await re.tick({ discover: true })
  assert.match(st.detail, /not searched \(not set up yet/)
  assert.equal(re.engineStore().readLog().filter((e) => e.type === 'discover').length, 0)
  re.setConfig({ armed: true, areas: [] })
  await re.tick()
  assert.equal(hub.getItem('leads:re:setup').state, 'resolved')
  re.setConfig({ armed: false, areas: ['New Jersey', 'New York, NY', 'Philadelphia, PA'] })
  await re.tick()
  assert.equal(hub.getItem('leads:re:setup').state, 'open')
})

test('the open batch is on Needs: 3 items with sheet, preview and call links, held like the other calls', () => {
  const items = Object.values(hub.snapshot().items ?? {}).filter((i) => i.id.startsWith('leads:call:re_'))
  assert.equal(items.length, 3)
  const it = items[0]
  assert.equal(it.project, 'realestate')
  assert.match(it.title, /^Call Test \d Luxury Properties \(luxury real estate, New York\): batch 1$/)
  assert.deepEqual(it.actions.map((a) => a.label), ['Call sheet', 'Preview', 'Call'])
  assert.match(it.actions[0].url, /^\/api\/relead\/[0-9a-f]{32}\/re_T\d\/sheet$/)
  assert.match(it.instructions, /Nothing is sent to them/)
})

test('signed links work; a wrong or borrowed signature, or a path outside the preview, gets nothing', async () => {
  const id = 're_T1'
  const sheet = await fetch(base + re.sheetUrl(id))
  assert.equal(sheet.status, 200)
  assert.match(sheet.headers.get('content-security-policy'), /default-src 'none'/)
  assert.equal(sheet.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.match(await sheet.text(), /This is Markus with Automaton/)
  assert.equal((await fetch(base + re.sheetUrl(id).replace(/[0-9a-f]{32}/, '0'.repeat(32)))).status, 404)
  assert.equal((await fetch(base + re.sheetUrl('re_T2').replace('re_T2', id))).status, 404)
  assert.equal((await fetch(base + le.sheetUrl(id).replace('/api/leads/', '/api/relead/'))).status, 404, "the trade engine's signature does not open a real estate lead")

  const prev = await fetch(base + re.previewUrl(id))
  assert.equal(prev.status, 200)
  assert.match(prev.headers.get('content-security-policy'), /frame-ancestors 'self'/)
  const html = await prev.text()
  assert.match(html, /prepared for Test 1 Luxury Properties/)
  assert.match(html, /fictional AI-made house/)
  const explorer = await fetch(base + re.previewUrl(id) + 'explorer/explorer.js')
  assert.equal(explorer.status, 200)
  assert.match(explorer.headers.get('content-type'), /javascript/)
  assert.equal((await fetch(base + re.previewUrl(id) + 'explorer/aurelle/property.json')).status, 200)
  assert.equal((await fetch(base + re.previewUrl(id) + '%2e%2e%2f%2e%2e%2f%2e%2e%2fleads.json')).status, 404)
  assert.equal((await fetch(base + re.previewUrl(id) + '..%2F..%2Fdnc.json')).status, 404)
})

test('the sample video is served with byte ranges once the approved walkthrough exists', async () => {
  const id = 're_T3'
  assert.equal((await fetch(base + re.previewUrl(id) + 'sample/walkthrough.mp4')).status, 404, 'no sample until one is approved and dropped in')
  writeFileSync(join(process.env.RE_SAMPLE_DIR, 'walkthrough-16x9.mp4'), '0123456789')
  await re.tick()
  const full = await fetch(base + re.previewUrl(id) + 'sample/walkthrough.mp4')
  assert.equal(full.status, 200)
  assert.equal(full.headers.get('content-type'), 'video/mp4')
  assert.equal(full.headers.get('accept-ranges'), 'bytes')
  const part = await fetch(base + re.previewUrl(id) + 'sample/walkthrough.mp4', { headers: { range: 'bytes=2-5' } })
  assert.equal(part.status, 206)
  assert.equal(part.headers.get('content-range'), 'bytes 2-5/10')
  assert.equal(await part.text(), '2345')
  assert.equal((await fetch(base + re.previewUrl(id) + 'sample/walkthrough.mp4', { headers: { range: 'bytes=50-60' } })).status, 416)
  assert.match(await (await fetch(base + re.previewUrl(id))).text(), /<video controls/)
})

test('the outcome form: bad input refused; interested → a P1 item; callback snoozes; the batch item resolves', async () => {
  const id = 're_T1'
  const url = base + re.sheetUrl(id).replace(/sheet$/, 'outcome')
  const post = (form) => fetch(url, { method: 'POST', body: new URLSearchParams(form), redirect: 'manual' })
  assert.equal((await post({ outcome: 'maybe' })).status, 400)
  assert.equal((await post({ outcome: 'callback', callbackAt: '' })).status, 400)
  const r = await post({ outcome: 'interested', note: 'Text the link to this number' })
  assert.equal(r.status, 303)
  assert.match(r.headers.get('location'), /^\/api\/relead\/[0-9a-f]{32}\/re_T1\/sheet\?saved=interested$/)
  assert.equal(hub.getItem('leads:call:re_T1').state, 'resolved')
  const it = hub.getItem('leads:interested:re_T1')
  assert.equal(it.priority, 'P1')
  assert.match(it.why, /Text the link/)
  assert.match(it.instructions, /Nothing is sent for you/)

  assert.equal((await post({ outcome: 'callback', callbackAt: '2099-01-05T09:30' })).status, 303)
  const cb = hub.getItem('leads:callback:re_T1')
  assert.equal(cb.state, 'snoozed')
  assert.equal(new Date(cb.snoozedUntil).toISOString(), '2099-01-05T14:30:00.000Z')
  assert.equal(hub.getItem('leads:interested:re_T1').state, 'resolved')
})

test('do not call is final at once, and also goes on the trade engine list', async () => {
  const id = 're_T2'
  const phone = re.findLead(id).phone
  const url = base + re.sheetUrl(id).replace(/sheet$/, 'outcome')
  assert.equal((await fetch(url, { method: 'POST', body: new URLSearchParams({ outcome: 'do_not_call' }), redirect: 'manual' })).status, 303)
  assert.equal(re.findLead(id).stage, 'dnc')
  assert.ok(re.engineStore().dnc.has(phone))
  assert.ok(le.engineStore().dnc.has(phone), 'the trade engine will never shortlist that number either')
  assert.equal(hub.getItem('leads:call:re_T2').state, 'resolved')
})

test('by voice: findLead matches part of a name; summary names the batch, the setup state and the sample', () => {
  assert.equal(re.findLead('test 3 lux').id, 're_T3')
  const s = re.summary()
  assert.match(s, /Open batch 1: /)
  assert.match(s, /not set up yet/)
  assert.match(s, /Sample walkthrough in previews: attached/)
})

test('signed pages skip the Origin check; the real estate ones are covered, nothing else is', () => {
  const sig = '0123456789abcdef0123456789abcdef'
  assert.ok(le.isSignedPage(`/api/relead/${sig}/re_T1/outcome`))
  assert.ok(le.isSignedPage(re.sheetUrl('re_T1') + '?saved=voicemail'))
  for (const u of ['/api/relead/', '/api/relead/short/re_T1/sheet', `/x/api/relead/${sig}/a`]) assert.ok(!le.isSignedPage(u), u)
})
