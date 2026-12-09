// node --test bridge/test/luxmarket.test.mjs — luxury-market station on a temp store.
// The collector is driven by an in-memory fetch (no network); the real ~/.jarvis/luxmarket store is never touched.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

process.env.LUXMARKET_DIR = mkdtempSync(join(tmpdir(), 'luxmarket-'))
process.env.LUXMARKET_BASE = 'https://market.test'
delete process.env.LUXMARKET_RETRY_BLOCKED

const S = await import('../luxmarket/store.mjs')
const C = await import('../luxmarket/collect.mjs')
const { match, introDraft } = await import('../luxmarket/match.mjs')
const { addInquiry, listings } = await import('../luxmarket/server.mjs')
const { cardToRow } = await import('../luxmarket/parse.mjs')

const card = (id, { title = `Boat ${id}`, city = 'Miami', price = 1000, cat = 'Yacht', period = '' } = {}) =>
  `<div class="ListingCard" data-id="${id}" data-price="${price}" data-price-usd="${price}" data-currency="USD" data-city="${city}" data-country="United States" data-category="${cat}" data-lat="25.77" data-lng="-80.19" data-office-id="9">` +
  `<a href="/yachts/x/y/boat-${id}" title="${title}">${title}</a><span class="ListingCard__price">$${price}</span>${period ? `<span class="ListingCard__price-period">${period}</span>` : ''} View 5 photos</div>`
const page = (cards) => `<html><h1>1 - 2 of 3 yachts for sale</h1>${cards.join('')}</html>`
// page 2 repeats card 2 (marketplaces shift results between pages)
const PAGES = { '/fixture': page([card(1), card(2)]), '/fixture?page=2': page([card(2), card(3)]) }
const VIEW = { key: 'fixture', label: 'Fixture yachts', path: '/fixture', category: 'yachts', rental: false, budget: 5 }

function fakeFetch({ onPage } = {}) {
  const calls = []
  const fn = async (url, opts) => {
    const u = new URL(url)
    calls.push({ path: u.pathname + u.search, ua: opts?.headers?.['user-agent'] })
    if (u.pathname === '/robots.txt') return { ok: true, status: 200, headers: new Map(), text: async () => 'User-agent: *\nDisallow: /contact-phone\n' }
    const html = PAGES[u.pathname + u.search]
    onPage?.(u.pathname + u.search)
    return html ? { ok: true, status: 200, headers: new Map(), text: async () => html } : { ok: false, status: 404, headers: new Map(), text: async () => '' }
  }
  return { fn, calls }
}
const quiet = () => {}

test('robots.txt rules: longest match wins, disallowed paths are refused', () => {
  const rules = C.parseRobots('User-agent: *\nDisallow: /contact\nAllow: /contact/office\nDisallow: /*?phone=\n')
  assert.equal(C.allowed(rules, '/contact/x'), false)
  assert.equal(C.allowed(rules, '/contact/office'), true)
  assert.equal(C.allowed(rules, '/yachts?phone=1'), false)
  assert.equal(C.allowed(rules, '/yachts'), true)
})

test('pause, then resume from the checkpoint without duplicates', async () => {
  const f1 = fakeFetch({ onPage: (p) => p === '/fixture' && C.setPaused(true) })
  const a = await C.run({ views: [VIEW], delay: 0, fetchImpl: f1.fn, log: quiet })
  assert.equal(a.stopped, 'paused')
  assert.equal(S.readCheckpoint().views.fixture.next_page, 2, 'checkpoint points at the next page')
  assert.ok(f1.calls.every((c) => !/Jarvis|markus|@/i.test(c.ua)), 'generic user agent, no personal details')

  C.setPaused(false)
  const f2 = fakeFetch()
  const b = await C.run({ views: [VIEW], delay: 0, fetchImpl: f2.fn, log: quiet })
  assert.equal(b.stopped, 'complete')
  assert.ok(!f2.calls.some((c) => c.path === '/fixture'), 'page 1 is not fetched again')
  const db = S.open()
  const rows = db.prepare("SELECT listing_id FROM listings WHERE views LIKE '%fixture%'").all()
  assert.deepEqual(rows.map((r) => r.listing_id).sort(), ['1', '2', '3'], 'card 2 seen twice is stored once')
  const cp = S.readCheckpoint().views.fixture
  assert.equal(cp.published_total, 3)
  assert.equal(cp.last_ok_page, 2)

  // a third run has nothing left to do
  const f3 = fakeFetch()
  await C.run({ views: [VIEW], delay: 0, fetchImpl: f3.fn, log: quiet })
  assert.equal(f3.calls.filter((c) => c.path !== '/robots.txt').length, 0)
})

test('re-ingesting the same capture changes nothing; a price change is kept as history and flagged', () => {
  const psv = (price) => `#view=fixture_psv&page=1&total=1&category=yachts&url=https://market.test/psv\nid|href|title|price|priceUsd|currency|city|country|category|officeId\n77|/yachts/x/y/boat-77|Boat 77|${price}|${price}|USD|Miami|United States|Yacht|9`
  C.ingest(psv(5000))
  C.ingest(psv(5000))
  const db = S.open()
  assert.equal(db.prepare("SELECT COUNT(*) n FROM listings WHERE listing_id='77'").get().n, 1)
  assert.equal(db.prepare("SELECT COUNT(*) n FROM history WHERE listing_id='77'").get().n, 0)
  C.ingest(psv(4500))
  const row = db.prepare("SELECT price, conflicts FROM listings WHERE listing_id='77'").get()
  assert.equal(row.price, 4500)
  assert.equal(JSON.parse(row.conflicts)[0].was, '5000')
})

test('a bot challenge is recorded and the source marked blocked, not circumvented', async () => {
  const before = S.readCheckpoint()
  const calls = []
  const fetchImpl = async (url) => {
    calls.push(url)
    if (url.endsWith('/robots.txt')) return { ok: true, status: 200, headers: new Map(), text: async () => '' }
    return { ok: false, status: 403, headers: new Map([['cf-mitigated', 'challenge']]), text: async () => '' }
  }
  const r = await C.run({ views: [{ ...VIEW, key: 'blocked_view' }], delay: 1, maxBackoff: 5, fetchImpl, log: quiet })
  assert.equal(r.stopped, 'blocked')
  assert.equal(calls.length, 4, 'robots + three attempts, then stop')
  assert.equal(S.readCheckpoint().sources.jamesedition.status, 'blocked')
  const again = await C.run({ views: [VIEW], delay: 0, fetchImpl, log: quiet })
  assert.equal(again.stopped, 'blocked')
  assert.equal(calls.length, 4, 'a blocked source is not retried')
  S.writeCheckpoint(before)
})

test('transaction type: a sale is never turned into a rental or charter without evidence', () => {
  const rental = { key: 'yacht_rentals', label: 'Yacht rentals', rental: true }
  assert.equal(cardToRow({ id: 1, title: 'Twin-engine helicopter', category: 'Helicopter' }, { key: 'helicopters', rental: false }).txn, 'sale')
  assert.equal(cardToRow({ id: 2, title: 'Crewed charter yacht', period: 'per week', price: '1' }, rental).txn, 'charter')
  assert.equal(cardToRow({ id: 3, title: 'Day boat', period: 'per day', price: '1' }, rental).txn, 'rent')
  assert.equal(cardToRow({ id: 4, title: 'Penthouse', priceText: 'Price on request', price: '0' }, { key: 'real_estate' }).price_on_request, true)
})

function seedPilots() {
  const db = S.open()
  S.upsertListing(db, {
    source: 'jamesedition', listing_id: '900001', url: 'https://market.test/test-vessel', title: 'M/S TEST VESSEL', category: 'Yacht', txn: 'charter', txn_evidence: 'operator listing text',
    city: 'Split', country: 'Croatia', lat: 43.5, lng: 16.44, price: 155000, currency: 'EUR', price_usd: 168433, rate_unit: 'week', seller_name: 'Test Charter Co',
    detail: { guests_sleeping: 12, guests_cruising: null, home_port: 'Split, Croatia', features: ['sundeck dining table for twelve under shade sails'] },
  }, 'test')
  S.upsertListing(db, {
    source: 'jamesedition', listing_id: '900002', url: 'https://market.test/test-heli', title: 'Test Helicopter', category: 'Helicopter', txn: 'sale', txn_evidence: 'for-sale view',
    city: 'Fort Lauderdale', country: 'United States', lat: 26.07, lng: -80.15, price_on_request: true, seller_name: 'Test Aviation Sales',
  }, 'test')
  return db
}

test('buyer brief: one sourced match, with consent-gated introduction', () => {
  const db = seedPilots()
  const m = match(listings(db, { limit: 1e6 }), 'Split, Croatia, ten guests, one week on the water, shaded dining, budget $200,000')
  assert.equal(m.matches[0].title, 'M/S TEST VESSEL')
  assert.ok(m.matches[0].checks.every((c) => c.state === 'met' && c.src), 'every requirement met and sourced')
  assert.match(m.matches[0].question, /dates/)
  const withheld = introDraft(m.matches[0], m.req, { name: 'Test Buyer', email: 'buyer@example.test' })
  assert.ok(!withheld.body.includes('buyer@example.test'), 'no buyer details without consent')
  const shared = introDraft(m.matches[0], m.req, { name: 'Test Buyer', email: 'buyer@example.test', consent: true })
  assert.ok(shared.body.includes('Test Buyer'))
})

test('buyer brief: honest zero-match for a four-hour Miami cruise', () => {
  const db = seedPilots()
  const m = match(listings(db, { limit: 1e6 }), 'Miami, eight guests, four hours on the water, shaded dining, budget $5,000')
  assert.equal(m.matches.length, 0)
  assert.match(m.zero, /^No stored listing meets this brief/)
  assert.match(m.zero, /Closest: .+ \(source: https:\/\/market\.test\//, 'the zero-match names its nearest miss and the page that rules it out')
  assert.ok(m.closest[0].fails.every((f) => f.src))
})

test('charter budget: a four-hour brief against a weekly-only rate stays a candidate with budget unknown', () => {
  const db = seedPilots()
  const m = match(listings(db, { limit: 1e6 }), 'Split, Croatia, ten guests, four hours on the water, budget $5,000')
  const c = m.matches.find((x) => x.title === 'M/S TEST VESSEL')
  assert.ok(c, 'kept as a candidate: location, charter and guests do not rule it out')
  const b = c.checks.find((x) => x.req === 'budget')
  assert.equal(b.state, 'unknown')
  assert.match(b.why, /^Four-hour rate requires operator confirmation\./)
  assert.equal(m.matches[0].question, 'What would 4 hours cost, all in, for 10 guests?')
})

test('charter budget: an operator-published minimum that rules out four hours is shown as the reason', async () => {
  const db = seedPilots()
  S.upsertListing(db, { source: 'jamesedition', listing_id: '900001', detail: { guests_sleeping: 12, home_port: 'Split, Croatia', min_duration: { value: 1, unit: 'week', text: 'minimum charter one week', src: 'https://market.test/test-vessel#terms' } } }, 'test')
  const m = match(listings(db, { limit: 1e6 }), 'Split, Croatia, ten guests, four hours on the water, budget $5,000')
  assert.ok(!m.matches.some((x) => x.title === 'M/S TEST VESSEL'))
  const row = listings(db, { limit: 1e6 }).find((l) => l.listing_id === '900001')
  const { evaluate, parseBrief } = await import('../luxmarket/match.mjs')
  {
    const e = evaluate(parseBrief('Split, Croatia, ten guests, four hours on the water, budget $5,000'), row)
    const min = e.checks.find((x) => x.req === 'booking of 4 hours')
    assert.equal(min.state, 'not met')
    assert.match(min.why, /publishes a minimum booking of 1 week \("minimum charter one week"\), which rules out 4 hours/)
    assert.equal(min.src, 'https://market.test/test-vessel#terms')
    assert.equal(e.checks.find((x) => x.req === 'budget').state, 'unknown', 'budget fit is still not guessed')
    // and a one-week brief passes the same minimum
    const week = evaluate(parseBrief('Split, Croatia, ten guests, one week on the water, budget $200,000'), row)
    assert.equal(week.checks.find((x) => x.req === 'booking of 1 week').state, 'met')
  }
})

test('local test inquiry: held, not sent; routed by transaction; personal details only with consent', () => {
  const db = seedPilots()
  const a = addInquiry(db, { kind: 'charter', listing_id: '900001', dates: 'from 2027-07-12', duration: '7 nights', party: '10 sleeping', name: 'Test Buyer' })
  assert.equal(a.status, 'held locally — test, not sent')
  assert.equal(a.payload.route_to, 'charter operator (self-described, not verified): Test Charter Co')
  assert.equal(a.payload.name, undefined, 'name withheld without consent')
  const b = addInquiry(db, { kind: 'charter', listing_id: '900001', name: 'Test Buyer', consent: true })
  assert.equal(b.payload.name, 'Test Buyer')
  const c = addInquiry(db, { kind: 'charter', listing_id: '900002' })
  assert.match(c.error, /for sale/, 'a helicopter sale cannot take a charter inquiry')
  const d = addInquiry(db, { kind: 'purchase', listing_id: '900002' })
  assert.equal(d.payload.route_to, 'selling broker: Test Aviation Sales')
  const row = db.prepare('SELECT test, status FROM inquiries WHERE id=?').get(a.id)
  assert.deepEqual({ ...row }, { test: 1, status: 'held locally — test, not sent' })
})

test('consent means consent: the string "false" does not count, and contacts in notes are withheld', () => {
  const db = seedPilots()
  const a = addInquiry(db, { kind: 'charter', listing_id: '900001', consent: 'false', email: 'buyer@example.test', note: 'reach me at buyer@example.test or +1 305 555 0100' })
  assert.equal(a.payload.email, undefined)
  assert.ok(!JSON.stringify(a.payload).includes('buyer@example.test'))
  assert.ok(!a.payload.note.includes('555'))
  const intro = introDraft({ title: 'x', url: 'u', seller: 's' }, {}, { name: 'B', email: 'buyer@example.test', consent: 'false' })
  assert.ok(!intro.body.includes('buyer@example.test'))
})

test('local server: refuses foreign Host names, non-JSON writes and GET captures; no path traversal', async () => {
  const { makeServer } = await import('../luxmarket/server.mjs')
  const srv = makeServer().listen(0, '127.0.0.1')
  await new Promise((r) => srv.once('listening', r))
  const port = srv.address().port
  const { request } = await import('node:http')
  const call = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((res) => {
    const r = request({ host: '127.0.0.1', port, path, method, headers }, (x) => { let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => res({ status: x.statusCode, body: b })) })
    if (body) r.write(body)
    r.end()
  })
  try {
    assert.equal((await call('/api/inquiries', { headers: { host: 'evil.test' } })).status, 403, 'DNS-rebinding host refused')
    assert.equal((await call('/api/inquiry', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415)
    assert.equal((await call('/api/inquiry', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.test' }, body: '{}' })).status, 403)
    assert.equal((await call('/capture/detail')).status, 405, 'opening a capture URL changes nothing')
    assert.equal((await call('/walkthrough/../station.sqlite3')).status, 404)
    assert.equal((await call('/api/state')).status, 200)
  } finally { srv.close() }
})

test('robots: our own agent group wins over *, and an unreadable robots.txt stops the run', async () => {
  const rules = C.parseRobots('User-agent: *\nAllow: /\n\nUser-agent: market-research\nDisallow: /yachts\n')
  assert.equal(C.allowed(rules, '/yachts/all'), false)
  const calls = []
  const r = await C.run({ views: [{ ...VIEW, key: 'robots503' }], delay: 0, log: quiet, fetchImpl: async (url) => { calls.push(url); return { ok: false, status: 503, headers: new Map(), text: async () => '' } } })
  assert.equal(r.stopped, 'robots-unavailable')
  assert.equal(calls.length, 1, 'no listing page requested without the rules')
})

test('redirects are not followed, and refusals count across restarts', async () => {
  const before = S.readCheckpoint()
  const seen = []
  const redirecting = async (url, opts) => {
    seen.push({ url, redirect: opts?.redirect })
    if (url.endsWith('/robots.txt')) return { ok: true, status: 200, headers: new Map(), text: async () => '' }
    return { ok: false, status: 301, headers: new Map([['location', '/contact-phone']]), text: async () => '' }
  }
  await C.run({ views: [{ ...VIEW, key: 'redir' }], delay: 0, log: quiet, fetchImpl: redirecting })
  assert.equal(seen[1].redirect, 'manual')
  assert.equal(seen.length, 2)
  assert.equal(S.readCheckpoint().views.redir.status, 'redirected')

  const limited = async (url) => (url.endsWith('/robots.txt') ? { ok: true, status: 200, headers: new Map(), text: async () => '' } : { ok: false, status: 429, headers: new Map(), text: async () => '' })
  const v = { ...VIEW, key: 'limited', budget: 1 }
  await C.run({ views: [v], delay: 1, maxBackoff: 2, log: quiet, fetchImpl: limited }) // budget 1: one refusal, then the run ends
  assert.equal(S.readCheckpoint().sources.jamesedition.strikes, 1)
  S.writeCheckpoint({ ...S.readCheckpoint(), views: { ...S.readCheckpoint().views, limited: {} } })
  await C.run({ views: [v], delay: 1, maxBackoff: 2, log: quiet, fetchImpl: limited })
  assert.equal(S.readCheckpoint().sources.jamesedition.strikes, 2, 'the count carried over the restart')
  S.writeCheckpoint(before)
})

test('matching: a purchase brief does not return rentals; "no pool" is not a pool; Hollywood, CA is not South Florida', async () => {
  const db = seedPilots()
  S.upsertListing(db, { source: 'jamesedition', listing_id: '900003', url: 'u3', title: 'Rental boat', category: 'Yacht', txn: 'rent', city: 'Miami', country: 'United States', lat: 25.77, lng: -80.19, price: 5000, price_usd: 5000, rate_unit: 'day', detail: { description: 'no pool on board' } }, 'test')
  const buy = match(listings(db, { limit: 1e6 }), 'Miami, purchase a yacht, budget $5,000,000')
  assert.ok(!buy.matches.some((m) => m.listing_id === '900003'))
  const { evaluate, parseBrief } = await import('../luxmarket/match.mjs')
  const pool = evaluate(parseBrief('Miami, a boat with a pool'), listings(db, { limit: 1e6 }).find((l) => l.listing_id === '900003')).checks.find((c) => c.req === 'pool')
  assert.equal(pool.state, 'not met')
  assert.equal(parseBrief('Miami, twenty-one guests').party, 21)
  const { inSaved } = await import('../luxmarket/views.mjs')
  assert.equal(inSaved('south_florida', { city: 'Hollywood', subdivision: 'California', lat: 34.1, lng: -118.33 }), false)
  assert.equal(inSaved('south_florida', { city: 'Hollywood', subdivision: 'Florida' }), true)
})
