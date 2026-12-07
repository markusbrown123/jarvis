// node --test test/*.test.mjs — no network: Places and websites are stubbed.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { discover, open, previews, rescore, run } from '../engine.mjs'
import { recordOutcome } from '../../../sites/engine/lib/batch.mjs'
import { sheet, script } from '../lib/brief.mjs'
import { analyze, probe } from '../lib/probe.mjs'
import { build, findings, KIT_EXPLORER, standaloneExplorer } from '../lib/preview.mjs'
import { priceTier, QUERIES, score, STARTING_TOWNS } from '../lib/score.mjs'

const fresh = () => open(mkdtempSync(join(tmpdir(), 'reengine-')))

// ---- a fake Google Places
const place = (i, o = {}) => ({
  id: `P${i}`,
  displayName: { text: o.name ?? `Agent ${i} Luxury Properties` },
  formattedAddress: `${i} Park Ave, New York, NY 10016, USA`,
  addressComponents: [
    { longText: 'New York', shortText: 'New York', types: ['locality'] },
    { longText: 'New York', shortText: 'NY', types: ['administrative_area_level_1'] },
    { longText: '10016', shortText: '10016', types: ['postal_code'] },
  ],
  nationalPhoneNumber: o.phone === null ? undefined : `(212) 555-01${String(i).padStart(2, '0')}`,
  internationalPhoneNumber: o.phone === null ? undefined : `+1 212-555-01${String(i).padStart(2, '0')}`,
  websiteUri: o.website,
  rating: 4.8,
  userRatingCount: 30,
  businessStatus: o.status ?? 'OPERATIONAL',
  googleMapsUri: `https://maps.google.com/?cid=${i}`,
})
function placesApi(places) {
  const seen = []
  const fetchImpl = async (url, opts) => {
    const body = JSON.parse(opts.body)
    seen.push({ url, body })
    return { ok: true, status: 200, json: async () => ({ places }) }
  }
  return { fetchImpl, seen }
}

// ---- fake agent sites
const listing = (i, price) => `<a href="/listings/${i}-park-avenue-penthouse">Listing</a><span>$${price}</span>`
const PAGES = {
  // many listings, high prices, no video, old footer
  'https://novideo.example/': `<html><head><title>NV</title></head><body>© 2016 ${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => listing(i, `${6 + i},500,000`)).join('')} full-floor residences</body></html>`,
  // modern site with video
  'https://video.example/': `<html><head><meta name="viewport" content="width=device-width"></head><body><a href="tel:+12125550102">c</a>© 2026 <video src="/tour.mp4"></video>${listing(1, '3,200,000')}${listing(2, '2,900,000')}</body></html>`,
  'https://tiny.example/': '<html><body>Hello</body></html>',
}
const siteFetch = async (url) => {
  const body = PAGES[url]
  return { status: body ? 200 : 500, headers: { get: () => null }, text: async () => body ?? 'error', body: null }
}
const publicDns = async () => [{ address: '93.184.216.34' }]
const siteOpts = { fetchImpl: siteFetch, resolve: publicDns }

test('the starting towns are NJ, NYC and Philadelphia, and the queries are luxury agents and brokerages', () => {
  assert.deepEqual(STARTING_TOWNS, ['New Jersey', 'New York, NY', 'Philadelphia, PA'])
  assert.ok(QUERIES.every((q) => /luxury real estate/.test(q)))
})

test('analyze: prices, listing links, video, full-floor; rents and fees are not prices', () => {
  const a = analyze(`<body>${listing(1, '4,500,000')}${listing(2, '1,250,000')}<p>Rent $4,500 a month. Fee $250.</p> Own a full-floor residence. <iframe src="https://www.youtube.com/embed/x"></iframe></body>`)
  assert.deepEqual(a.prices.sort((x, y) => x - y), [1250000, 4500000])
  assert.equal(a.listings, 2)
  assert.equal(a.video, true)
  assert.equal(a.fullFloor, true)
  assert.equal(analyze('<body>$4.5M penthouse</body>').prices[0], 4500000)
  const b = analyze('<body><a href="/about">About</a> no prices</body>')
  assert.deepEqual([b.listings, b.video, b.fullFloor], [0, false, false])
})

test('probe: the site check plus the real estate read; an unreachable site has no read', async () => {
  const nv = await probe('https://novideo.example/', siteOpts)
  assert.equal(nv.re.listings, 8)
  assert.equal(nv.re.video, false)
  assert.equal(nv.re.fullFloor, true)
  assert.equal((await probe(null, siteOpts)).status, 'none')
  assert.equal((await probe('https://down.example/', siteOpts)).re, undefined)
})

test('score: price tier, active listings and weak marketing each count, with a reason in words', async () => {
  const strong = { name: 'Alba Luxury Estates', phone: '+12125550101', businessStatus: 'OPERATIONAL', city: 'New York', address: '1 Park Avenue, New York', reviews: 40, rating: 4.9, site: await probe('https://novideo.example/', siteOpts) }
  const good = { ...strong, name: 'Ok Realty', site: await probe('https://video.example/', siteOpts) }
  const s = score(strong)
  const g = score(good)
  assert.equal(s.tier, 'ultra')
  assert.ok(s.total > g.total, 'many listings, no video, weak old site beats a strong site with video')
  const text = s.reasons.map((r) => r.text).join(' | ')
  assert.match(text, /\$5M and up/)
  assert.match(text, /About 8 active listings/)
  assert.match(text, /No video on their home page/)
  assert.match(text, /full-floor/)
  assert.ok(s.reasons.every((r) => typeof r.text === 'string' && r.text.length > 5))
  assert.match(g.reasons.map((r) => r.text).join(' '), /already show video/)
  // No site at all: marketing is as weak as it gets, and a no-site lead still scores.
  const none = score({ ...strong, site: await probe(null) })
  assert.ok(none.total > 0 && !none.excluded)
})

test('score: a town sets the tier only as an estimate; a big brokerage is marked down; exclusions hold', () => {
  const base = { name: 'Quiet Agent', phone: '+12125550111', businessStatus: 'OPERATIONAL', city: 'Rumson', address: 'Rumson, NJ', site: { status: 'ok', re: { prices: [], listings: 0, video: false } } }
  assert.deepEqual(priceTier(base), { tier: 'high', from: 'market' })
  assert.match(score(base).reasons.map((r) => r.text).join(' '), /estimate/)
  assert.equal(priceTier({ ...base, city: 'Dullsville', address: 'Dullsville, NJ' }).tier, 'unknown')
  const big = score({ ...base, name: 'Douglas Elliman Real Estate' })
  assert.ok(big.reasons.some((r) => r.pts < 0 && /large brokerage/.test(r.text)))
  assert.equal(score({ ...base, phone: null }).excluded, 'no phone number')
  assert.equal(score({ ...base, businessStatus: 'CLOSED_PERMANENTLY' }).excluded, 'not operating')
  assert.equal(score(base, { dnc: new Set([base.phone]) }).excluded, 'on the Do-Not-Call list')
  assert.equal(score({ ...base, calls: [{ outcome: 'not_interested' }] }).excluded, 'already called')
})

test('discover: luxury queries per town, ids stay in this engine, the request cap holds, spend is logged', async () => {
  const store = fresh()
  const { fetchImpl, seen } = placesApi([place(1), place(2, { website: 'https://novideo.example' })])
  const out = await discover(store, { key: 'k', areas: STARTING_TOWNS, maxRequests: 4, pages: 1, fetchImpl })
  assert.equal(seen.length, 4, 'stopped at the cap: 6 queries wanted, 4 allowed')
  assert.match(seen[0].body.textQuery, /^luxury real estate agent in New Jersey$/)
  assert.match(seen[1].body.textQuery, /^luxury real estate brokerage in New Jersey$/)
  assert.equal(out.requests, 4)
  assert.ok(out.errors.some((e) => /request cap/.test(e)))
  assert.ok(Object.keys(store.leads()).every((id) => id.startsWith('re_')))
  const log = store.readLog().find((e) => e.type === 'discover')
  assert.equal(log.kind, 'realestate')
  assert.equal(log.requests, 4)
  assert.ok(log.usd > 0)
})

test('discover keeps our own work on a business it finds again', async () => {
  const store = fresh()
  const { fetchImpl } = placesApi([place(1)])
  await discover(store, { key: 'k', areas: ['New York, NY'], queries: ['luxury real estate agent'], pages: 1, fetchImpl })
  store.putLead({ id: 're_P1', stage: 'in_batch', batchId: 'b1', calls: [{ outcome: 'no_answer' }] })
  const again = await discover(store, { key: 'k', areas: ['New York, NY'], queries: ['luxury real estate agent'], pages: 1, fetchImpl })
  assert.equal(again.added, 0)
  assert.equal(store.lead('re_P1').stage, 'in_batch')
  assert.equal(store.lead('re_P1').calls.length, 1)
})

test('the full run: check, score, shortlist the best, a preview each, a batch of 2 to 3; only Places and public sites are fetched', async () => {
  const store = fresh()
  const places = [
    place(1, { website: 'https://novideo.example' }),
    place(2, { website: 'https://video.example' }),
    place(3, { website: 'https://tiny.example' }),
    place(4),
    place(5, { phone: null }),
    place(6, { status: 'CLOSED_PERMANENTLY' }),
  ]
  const { fetchImpl, seen } = placesApi(places)
  const sitesSeen = []
  const out = await run(store, {
    key: 'k', areas: ['New York, NY'], queries: ['luxury real estate agent'], pages: 1, discoverToo: true, fetchImpl, batchSize: 3, shortlistSize: 25,
    siteOpts: { fetchImpl: async (u, o) => (sitesSeen.push([u, o?.method ?? 'GET']), siteFetch(u)), resolve: publicDns },
  })
  assert.equal(out.discover.added, 6)
  assert.equal(out.shortlist, 4, 'no phone and closed are left off')
  assert.ok(seen.every((s) => /places\.googleapis\.com/.test(s.url)))
  assert.ok(sitesSeen.length >= 3 && sitesSeen.every(([, m]) => m === 'GET'), 'sites are only read')
  assert.equal(out.batch.leadIds.length, 3)
  assert.equal(out.batch.status, 'open')
  const first = store.lead(out.batch.leadIds[0])
  assert.equal(first.stage, 'in_batch')
  assert.equal(first.id, 're_P1', 'the best-scoring one leads: many listings, no video, weak site')
  assert.ok(existsSync(join(first.preview.dir, 'index.html')))
  assert.equal(store.lead('re_P5').stage, 'found')
  assert.ok(store.lead('re_P5').score.excluded)
  // Running again opens nothing new while the batch is open.
  const again = await run(store, { areas: ['New York, NY'], siteOpts })
  assert.equal(again.batch.id, out.batch.id)
})

test('do not call is recorded at once and keeps the number out of every later score', async () => {
  const store = fresh()
  const { fetchImpl } = placesApi([place(1, { website: 'https://novideo.example' }), place(2, { website: 'https://video.example' }), place(3, { website: 'https://tiny.example' })])
  const out = await run(store, { key: 'k', areas: ['New York, NY'], queries: ['luxury real estate agent'], pages: 1, discoverToo: true, fetchImpl, siteOpts })
  const id = out.batch.leadIds[0]
  const phone = store.lead(id).phone
  recordOutcome(store, id, 'do_not_call', { dnc: store.dnc })
  store.save()
  assert.equal(store.lead(id).stage, 'dnc')
  assert.ok(store.dnc.has(phone))
  assert.ok(JSON.parse(readFileSync(join(store.dir, 'dnc.json'), 'utf8')).includes(phone), 'on disk straight away after save')
  const reopened = open(store.dir)
  assert.ok(reopened.dnc.has(phone))
  // A number from the other engine's list is excluded too.
  const l = store.lead(out.batch.leadIds[1])
  rescore(store, { dnc: [l.phone] })
  assert.equal(store.lead(l.id).score.excluded, 'on the Do-Not-Call list')
})

test('the preview: demo material only, no remote loads, an honest placeholder until the approved sample exists', async () => {
  const store = fresh()
  const lead = { id: 're_X', name: 'Alba <b>Luxury</b> Estates', site: await probe('https://novideo.example/', siteOpts) }
  const dir = join(store.dir, 'p1')
  assert.equal(build(lead, { outDir: dir }).hasSample, false)
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
  assert.match(html, /being made/)
  assert.doesNotMatch(html, /<video/)
  assert.match(html, /fictional house/)
  assert.match(html, /Aurelle Tower/)
  assert.match(html, /Alba &lt;b&gt;Luxury&lt;\/b&gt; Estates/, 'their name is escaped')
  assert.doesNotMatch(html, /(src|href)="https?:/, 'nothing loads from or links to anywhere else')
  assert.match(html, /about 8 listings/)
  assert.match(html, /no video on your home page/)
  assert.doesNotMatch(html, /per listing|one[- ]time|a month|monthly|our price|\bfee\b/i, 'no price of ours is on the page')
  assert.doesNotMatch(html, /Park Avenue|\/listings\//, 'none of their listing text or links is copied, only counts and a price range')
  for (const f of ['explorer/index.html', 'explorer/explorer.js', 'explorer/model.mjs', 'explorer/aurelle/property.json']) assert.ok(existsSync(join(dir, f)), f)
  const js = readFileSync(join(dir, 'explorer/explorer.js'), 'utf8')
  assert.doesNotMatch(js, /widget\.js|\/api\/site/, 'the preview explorer does not call the kit')
  assert.ok(!existsSync(join(dir, 'sample')))
  assert.ok(!existsSync(join(dir, 'explorer', 'walk')), "the kit's walk folder (a client's photos and video) is never copied")
  for (const m of js.matchAll(/(?:from|import\()\s*['"](\.[^'"]+)['"]/g)) assert.ok(existsSync(join(dir, 'explorer', m[1])), `explorer.js imports ${m[1]}, which the preview must carry`)

  // With the approved sample dropped in, the page plays it.
  const video = join(store.dir, 'w.mp4')
  writeFileSync(video, 'fake')
  assert.equal(build(lead, { outDir: join(store.dir, 'p2'), sample: { video, poster: join(store.dir, 'none.jpg') } }).hasSample, true)
  const withSample = readFileSync(join(store.dir, 'p2', 'index.html'), 'utf8')
  assert.match(withSample, /<video controls[^>]*src="sample\/walkthrough\.mp4"/)
  assert.doesNotMatch(withSample, /poster=/)
})

test('previews upgrade once the approved sample walkthrough is attached', async () => {
  const store = fresh()
  store.putLead({ id: 're_U', name: 'U Realty', phone: '+12125550199', stage: 'shortlisted', site: await probe(null) })
  previews(store, {})
  assert.equal(store.lead('re_U').preview.hasSample, false)
  const video = join(store.dir, 'w.mp4')
  writeFileSync(video, 'fake')
  assert.equal(previews(store, { sample: { video } }).upgraded, 1)
  assert.ok(existsSync(join(store.lead('re_U').preview.dir, 'sample', 'walkthrough.mp4')))
  assert.equal(previews(store, { sample: { video } }).upgraded, 0)
})

test("the kit explorer's booking code is still the shape the preview copy removes", () => {
  const js = readFileSync(join(KIT_EXPLORER, 'explorer.js'), 'utf8')
  assert.doesNotThrow(() => standaloneExplorer(js))
  assert.throws(() => standaloneExplorer('nothing here'), /explorer changed/)
})

test('the call sheet: script and facts, outcome buttons with do not call, never a price, never their listing', async () => {
  const lead = { id: 're_S', name: 'Alba Luxury', phone: '+12125550101', phoneDisplay: '(212) 555-0101', city: 'New York', state: 'NY', website: 'https://novideo.example', site: await probe('https://novideo.example/', siteOpts), score: { total: 80, reasons: [{ pts: 40, text: 'Their listings run to $5M and up.' }] } }
  assert.match(script(lead).opener, /I didn't see any video/)
  assert.match(script(lead).opener, /sample home, not your listings/)
  const html = sheet(lead, { previewUrl: '/p/', outcomeUrl: '/o' })
  for (const v of ['interested', 'callback', 'not_interested', 'no_answer', 'voicemail', 'wrong_number', 'do_not_call']) assert.match(html, new RegExp(`value="${v}"`))
  assert.match(html, /href="tel:\+12125550101"/)
  assert.match(html, /fictional AI-made house/i)
  assert.match(html, /never take photos from their site/i)
  assert.doesNotMatch(html, /<script/)
  assert.doesNotMatch(html, /\$\d+ one time|\$299/, 'no price from the trade engine leaks in')
  assert.match(html, /I don't quote on a first call/)
  assert.ok(findings(lead).length >= 2)
})
