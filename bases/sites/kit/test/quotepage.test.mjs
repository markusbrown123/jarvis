// What every shipped trade site now carries: the instant quote page, the booking button, the text-back wording.
// npm test — builds sites into a temp folder; no network.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, kitShip } from '../../sitegen/sitegen.mjs'
import { DEFAULT_BOOKING_URL, PACKAGE_FEATURES } from '../../sitegen/kitconfig.mjs'
import { look } from '../../sitegen/look.mjs'

const base = JSON.parse(readFileSync(new URL('../tools/example-business.json', import.meta.url), 'utf8'))
const biz = (o = {}) => ({ ...base, ...o })
const live = (b, pkg = 'followup', clientId = 'acme-1') => {
  const s = kitShip(b, { package: pkg, kitUrl: 'https://kit.example', clientId })
  const dir = mkdtempSync(join(tmpdir(), 'qp-'))
  build(b, { mode: 'live', outDir: dir, kit: s.build })
  return { s, dir, read: (f) => readFileSync(join(dir, f), 'utf8') }
}

test('every package ships the quote page; the booking and text-back switches follow the package', () => {
  assert.deepEqual(PACKAGE_FEATURES.site, { assistant: false, booking: false, followup: false, textback: false })
  assert.equal(PACKAGE_FEATURES.bot.textback, true)
  assert.equal(PACKAGE_FEATURES.followup.textback, true)
  for (const pkg of ['site', 'bot', 'followup']) {
    const { read, dir } = live(biz(), pkg)
    assert.ok(existsSync(join(dir, 'quote/index.html')), pkg)
    assert.match(read('index.html'), /href="\/quote\/"/)
    assert.match(read('sitemap.xml'), /\/quote\//)
    assert.match(read('_headers'), /connect-src 'self' https:\/\/kit\.example/)
  }
})

test('with no booking link of their own, the site ships with the discovery call', () => {
  const { s, read } = live(biz(), 'bot')
  assert.equal(DEFAULT_BOOKING_URL, 'https://cal.com/markus-brown-tg4mc0/discovery-call')
  assert.equal(s.admin.site.booking.url, DEFAULT_BOOKING_URL)
  assert.match(read('index.html'), /href="https:\/\/cal\.com\/markus-brown-tg4mc0\/discovery-call"/)
  assert.match(read('quote/index.html'), /q-done[\s\S]*cal\.com\/markus-brown-tg4mc0\/discovery-call/)
  const own = kitShip(biz(), { package: 'bot', kitUrl: 'https://kit.example', clientId: 'a', bookingUrl: 'https://cal.com/acme/estimate' })
  assert.equal(own.admin.site.booking.url, 'https://cal.com/acme/estimate')
})

test('the quote page posts to the client\'s own kit site and states no price the owner did not give', () => {
  const { read } = live(biz(), 'followup', 'acme-9')
  const q = read('quote/index.html')
  assert.match(q, /data-kit="https:\/\/kit\.example" data-site="acme-9"/)
  assert.match(q, /do not guess a price/i)
  assert.doesNotMatch(q, /\$\d/)
  assert.match(read('assets/quote.js'), /const ranges = \{\}/)
  assert.match(q, /Furnace repair/)
  assert.match(q, /Something else/)
})

test('an owner-approved range appears on its job and in the script; markup cannot break out of the script', () => {
  const { read } = live(biz({ quote: { ranges: { 'Furnace repair': '$150 to $600 </script>' } } }))
  assert.match(read('quote/index.html'), /\$150 to \$600 &lt;\/script&gt;/)
  assert.match(read('assets/quote.js'), /\$150 to \$600 \\u003c\/script>/)
  assert.match(read('quote/index.html'), /Ranges shown are typical/)
})

test('text-back wording is on the pages only when it is switched on, and the privacy page says what the number is used for', () => {
  const on = live(biz(), 'followup')
  assert.match(on.read('contact/index.html'), /Missed us\?/)
  assert.match(on.read('privacy/index.html'), /one text message to the number you called from/)
  const off = live(biz(), 'site')
  assert.doesNotMatch(off.read('contact/index.html'), /Missed us\?/)
  assert.doesNotMatch(off.read('privacy/index.html'), /text message/)
})

test('quote layouts and palettes vary across businesses', () => {
  const ids = Array.from({ length: 24 }, (_, i) => look({ ...base, id: `pl_v${i}`, trade: ['hvac', 'roofing', 'plumbing', 'electrical'][i % 4] }))
  assert.equal(new Set(ids.map((l) => l.quote)).size, 3)
  assert.ok(new Set(ids.map((l) => l.signature)).size >= 18)
  assert.match(live(biz({ id: 'pl_q1', trade: 'plumbing' })).read('quote/index.html'), /quote q-panel/)
})
