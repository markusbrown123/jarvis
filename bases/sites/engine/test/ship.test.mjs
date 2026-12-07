// node --test test/*.test.mjs — a client site ships with the assistant, booking and follow-up its package includes.
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { build, kitOption, kitShip } from '../../sitegen/sitegen.mjs'
import { factsFor, featuresFor, PACKAGE_FEATURES } from '../../sitegen/kitconfig.mjs'
import { cleanSiteBlock } from '../../kit/lib/clients.mjs'

const KIT = 'https://kit.example.app'
const CAL = 'https://cal.com/acme-hvac/estimate'
const biz = (trade = 'hvac', extra = {}) => ({
  id: `pl_${trade}_ship`,
  name: 'Acme Heating & Cooling',
  trade,
  telephone: '+16095550101',
  url: 'https://acmehvac.example',
  email: 'owner@acmehvac.example',
  areaServed: ['Trenton', 'Hamilton'],
  address: { addressLocality: 'Trenton', addressRegion: 'NJ' },
  about: 'We have been fixing furnaces in Mercer County since 2009.',
  services: [{ name: 'Furnace repair', description: 'Furnaces repaired.' }, { name: 'AC installation', description: 'New air conditioners installed.' }],
  google: { rating: 4.8, reviews: 61, url: 'https://maps.google.com/?cid=9' },
  hoursText: ['Monday: 7:00 AM – 6:00 PM', 'Sunday: Closed'],
  license: 'NJ HVACR 12345',
  ...extra,
})
const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)).map((x) => join(f, x)) : [f]))
const ship = (pkg, extra = {}, bookingUrl = CAL) => {
  const s = kitShip(biz('hvac', extra), { package: pkg, kitUrl: `${KIT}/`, clientId: 'acme-heating-ab12', bookingUrl })
  const dir = mkdtempSync(join(tmpdir(), `ship-${pkg}-`))
  build(biz('hvac', extra), { mode: 'live', outDir: dir, kit: s.build })
  return { s, dir, html: (f) => readFileSync(join(dir, f), 'utf8'), pages: () => files(dir).filter((f) => f.endsWith('.html')) }
}

test('the three packages switch on exactly the layers PACKAGES.md describes', () => {
  assert.deepEqual(featuresFor('site'), { assistant: false, booking: false, followup: false, textback: false })
  assert.deepEqual(featuresFor('bot'), { assistant: true, booking: true, followup: false, textback: true })
  assert.deepEqual(featuresFor('followup'), { assistant: true, booking: true, followup: true, textback: true })
  assert.throws(() => featuresFor('platinum'), /package is one of/)
  for (const f of Object.values(PACKAGE_FEATURES)) if (f.followup) assert.ok(f.assistant && f.booking)
})

test('site package: no assistant script, no booking link, a form that posts to the kit; the CSP stays as strict as before', () => {
  const { s, html, pages } = ship('site')
  assert.equal(s.admin.site, undefined, 'nothing for the assistant to know')
  assert.deepEqual(s.admin.features, { assistant: false, booking: false, followup: false, textback: false })
  for (const p of pages()) assert.doesNotMatch(html(p), /widget\.js|cal\.com/, p)
  assert.match(html('_headers'), /script-src 'self';/)
  assert.match(html('_headers'), /connect-src 'self' https:\/\/kit\.example\.app;/)
  assert.match(html('contact/index.html'), /data-kit="https:\/\/kit\.example\.app"/)
  assert.doesNotMatch(html('privacy/index.html'), /chat assistant|Cal\.com/)
})

test('bot package: the assistant script on every page from the kit only, a booking link that opens in a new tab, and the CSP allows that one script', () => {
  const { s, html, pages } = ship('bot')
  assert.deepEqual(s.admin.features, { assistant: true, booking: true, followup: false, textback: true })
  assert.equal(pages().length, 9)
  for (const p of pages()) {
    const h = html(p)
    assert.equal([...h.matchAll(/<script\b[^>]*src="https:\/\/kit\.example\.app\/kit\/widget\.js"[^>]*>/g)].length, 1, `${p} loads the widget once`)
    assert.match(h, /data-site="acme-heating-ab12"/)
    const other = [...h.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1]).filter((a) => !/src="\/assets\/(site|cinematic|quote)\.js"|application\/ld\+json|kit\.example\.app\/kit\/widget\.js/.test(a))
    assert.deepEqual(other, [], `${p} has a stray script`)
    assert.doesNotMatch(h, /<style\b|\sstyle="|\son[a-z]+="/i, p)
  }
  assert.match(html('_headers'), /script-src 'self' https:\/\/kit\.example\.app;/)
  assert.match(html('_headers'), /style-src 'self';/)
  assert.match(html('index.html'), /<a class="btn btn-ghost" href="https:\/\/cal\.com\/acme-hvac\/estimate" target="_blank" rel="noopener noreferrer">Book a call/)
  assert.match(html('contact/index.html'), /Book a time/)
  assert.match(html('privacy/index.html'), /chat assistant/)
  assert.match(html('privacy/index.html'), /Cal\.com/)
  assert.match(html('privacy/index.html'), /Anthropic/)
  assert.match(html('index.html'), /href="tel:\+16095550101"/, 'the phone stays the first action')
})

test('followup package: everything in bot, and the follow-up switch is on in what the kit stores', () => {
  const { s } = ship('followup')
  assert.deepEqual(s.admin.features, { assistant: true, booking: true, followup: true, textback: true })
  assert.equal(s.admin.id, 'acme-heating-ab12')
  assert.equal(s.admin.site.reminder.signoff, 'Acme Heating & Cooling')
})

test('what the kit stores passes the kit\'s own validation unchanged, with the site\'s own accent and theme', () => {
  const { s } = ship('bot')
  const clean = cleanSiteBlock(s.admin.site)
  assert.deepEqual(clean, { ...s.admin.site, facts: s.admin.site.facts.trim() })
  assert.match(clean.accent, /^#[0-9a-f]{6}$/)
  assert.ok(['light', 'dark'].includes(clean.theme))
  assert.equal(clean.booking.url, CAL)
  assert.ok(clean.facts.length < 12_000)
  assert.equal(clean.suggestions.length, 3)
  assert.match(clean.suggestions[1], /Trenton/)
})

test('the assistant\'s facts come only from the business record: services, area, hours, licence, reviews; no price, no promise', () => {
  const f = ship('bot').s.admin.site.facts
  for (const must of ['Acme Heating & Cooling', 'Furnace repair', 'AC installation', 'Trenton', 'NJ HVACR 12345', '4.8 out of 5 from 61 reviews', 'Sunday: Closed', 'since 2009', '(609) 555-0101'])
    assert.ok(f.includes(must), `facts mention ${must}`)
  assert.doesNotMatch(f, /\$\d|\bfree estimate\b|\bguarantee|\b24\/7\b|same[- ]day|years of experience|family[- ]owned|insured/i, 'nothing the owner did not say')
  assert.match(f, /No price, discount, timeline or appointment time is quoted in chat/)
  const withInsured = factsFor({ ...kitModel(), insured: true })
  assert.match(withInsured, /Insured: yes/)
  const faq = factsFor({ ...kitModel(), faq: [{ q: 'Do you do emergency repairs?', a: 'Call us; we answer after hours.' }], pricingNotes: 'Diagnostic visits are $89, credited to a repair.' })
  assert.match(faq, /Q: Do you do emergency repairs\?\nA: Call us; we answer after hours\./)
  assert.match(faq, /Diagnostic visits are \$89/)
  assert.doesNotMatch(faq, /No price, discount/)
})
const kitModel = () => ({ name: 'X Co', noun: 'plumbing', city: 'Trenton', st: 'NJ', areaText: 'Trenton', areas: ['Trenton'], phone: '(609) 555-0101', services: [{ name: 'Leaks', description: 'Leaks fixed.' }] })

test('a package that needs booking refuses to build without the client\'s Cal.com link, and follow-up needs both layers', () => {
  assert.ok(kitShip(biz(), { package: 'bot', kitUrl: KIT, clientId: 'x', bookingUrl: undefined }).build.bookingUrl, 'no link given: the discovery-call default is used')
  assert.throws(() => kitShip(biz(), { package: 'bot', kitUrl: KIT, clientId: 'x', bookingUrl: 'http://cal.com/x' }), /booking link/)
  assert.throws(() => kitOption({ url: KIT, site: 'x', features: { assistant: false, booking: true, followup: true }, bookingUrl: CAL }), /follow-up needs/)
  assert.equal(kitShip(biz(), { package: 'site', kitUrl: KIT, clientId: 'x' }).build.features.booking, false, 'the site package needs no link')
  assert.equal(kitOption(null), null)
  assert.deepEqual(kitOption({ url: `${KIT}/`, site: 'x' }).features, { assistant: false, booking: false, followup: false }, 'a kit option without a package is the old form-only behaviour')
})

test('a preview never carries the assistant or booking, whatever the package', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ship-preview-'))
  const { build: kit } = kitShip(biz(), { package: 'followup', kitUrl: KIT, clientId: 'x', bookingUrl: CAL })
  build(biz(), { mode: 'preview', outDir: dir, kit })
  for (const p of files(dir).filter((f) => f.endsWith('.html'))) assert.doesNotMatch(readFileSync(join(dir, p), 'utf8'), /widget\.js|cal\.com/, p)
  assert.doesNotMatch(readFileSync(join(dir, '_headers'), 'utf8'), /kit\.example\.app/)
})

test('every trade builds with the assistant and booking, and the markup escapes what the owner typed', () => {
  for (const trade of ['hvac', 'roofing', 'plumbing', 'electrical', 'paving', 'remodeling', 'landscaping', 'tree', 'other']) {
    const extra = { name: `A "quoted" <b>${trade}</b> & Sons`, trade }
    const dir = mkdtempSync(join(tmpdir(), `ship-${trade}-`))
    const { build: kit } = kitShip(biz(trade, extra), { package: 'followup', kitUrl: KIT, clientId: 'x-1', bookingUrl: CAL, bookingLabel: 'Book "a" <time>' })
    build(biz(trade, extra), { mode: 'live', outDir: dir, kit })
    for (const p of files(dir).filter((f) => f.endsWith('.html'))) {
      const h = readFileSync(join(dir, p), 'utf8')
      assert.doesNotMatch(h, /<b>|Book "a" <time>/, `${trade}/${p}`)
    }
    assert.match(readFileSync(join(dir, 'index.html'), 'utf8'), /Book &quot;a&quot; &lt;time&gt;/)
  }
})
