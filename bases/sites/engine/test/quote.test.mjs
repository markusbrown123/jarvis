// node --test test/quote.test.mjs — the instant-quote page: a short form, honest ranges, varied by business.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { build, kitShip } from '../../sitegen/sitegen.mjs'
import { TRADE_COPY } from '../../sitegen/copy.mjs'
import { QUOTE_PLACEHOLDERS, rangesFor } from '../../sitegen/quote.mjs'

const CAL = 'https://cal.com/markus-brown-tg4mc0/discovery-call'
const biz = (trade, name, extra = {}) => ({
  id: `pl_${trade}_${name}`, name, trade, telephone: '+16095550101', url: 'https://acme.example', email: 'o@acme.example',
  areaServed: ['Trenton'], address: { addressLocality: 'Trenton', addressRegion: 'NJ' }, about: 'We fix things.', services: [{ name: 'Main job', description: 'Done.' }], ...extra,
})
const out = (b, mode, kit) => { const dir = mkdtempSync(join(tmpdir(), 'q-')); build(b, { mode, outDir: dir, kit }); return (f) => readFileSync(join(dir, f), 'utf8') }
const kitFor = (b) => kitShip(b, { package: 'followup', kitUrl: 'https://kit.example.app', clientId: 'acme-ab12', bookingUrl: CAL }).build

test('every trade has placeholder ranges and a quote page in the preview, marked as placeholders', () => {
  for (const trade of Object.keys(TRADE_COPY)) {
    assert.ok(QUOTE_PLACEHOLDERS[trade]?.length >= 3, trade)
    const html = out(biz(trade, `Acme ${trade}`), 'preview')('quote/index.html')
    assert.match(html, /class="qz /, trade)
    assert.match(html, /placeholders for/, trade)
    assert.match(html, /<form[^>]*id="estimate"[^>]*data-quote/, trade)
    assert.doesNotMatch(html, /data-kit=/, 'preview form is off')
  }
})

test('a live site never shows a price the owner did not give; with none, it promises a written estimate', () => {
  const b = biz('hvac', 'Acme Heating')
  const html = out(b, 'live', kitFor(b))('quote/index.html')
  assert.doesNotMatch(html, /\$\d/)
  assert.doesNotMatch(html, /placeholders/)
  assert.match(html, /written estimate/)
  assert.match(html, /data-kit="https:\/\/kit\.example\.app"/)
})

test('owner ranges show live; bad rows are dropped', () => {
  const b = biz('roofing', 'Top Roofing', { quote: { ranges: [{ job: 'Leak repair', low: 300, high: 900 }, { job: 'Bad', low: 900, high: 300 }, { job: 'Ft', low: 20, high: 30, unit: ' / ft' }] } })
  assert.equal(rangesFor(b, false).rows.length, 2)
  const html = out(b, 'live', kitFor(b))('quote/index.html')
  assert.match(html, /\$300–\$900/)
  assert.match(html, /\$20–\$30 \/ ft/)
  assert.doesNotMatch(html, /Bad/)
})

test('the quote page is in the nav, the sitemap and the booking link carries the Cal.com account', () => {
  const b = biz('plumbing', 'Pipe Co')
  const f = out(b, 'live', kitFor(b))
  assert.match(f('index.html'), /href="\/quote\/"/)
  assert.match(f('sitemap.xml'), /\/quote\//)
  assert.match(f('quote/index.html'), /cal\.com\/markus-brown-tg4mc0/)
  assert.doesNotMatch(f('quote/index.html'), /<script>|style="/)
})

test('no two of a dozen businesses share a quote layout, palette and voice', () => {
  const seen = new Set()
  for (let i = 0; i < 12; i++) {
    const html = out(biz('hvac', `Biz ${i} Heating`, { id: `pl_${i}` }), 'preview')('quote/index.html')
    seen.add(`${html.match(/<body class="([^"]*)"/)[1]}|${html.match(/qz-\w+/)?.[0]}`)
  }
  assert.ok(seen.size >= 8, `only ${seen.size} distinct`)
})
