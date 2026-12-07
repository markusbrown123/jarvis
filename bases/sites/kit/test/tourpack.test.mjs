// A client's built site carries the property tour under /tour/, in the client's look, with their booking. npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, kitShip } from '../../sitegen/sitegen.mjs'
import { packTour, themeFor } from '../tools/tourpack.mjs'

const KIT = 'https://kit.example.app'
const CAL = 'https://cal.com/harborline/viewing'
const biz = (id = 'pl_realty_a', extra = {}) => JSON.parse(readFileSync(new URL('../tools/example-agent.json', import.meta.url), 'utf8')) && { ...JSON.parse(readFileSync(new URL('../tools/example-agent.json', import.meta.url), 'utf8')), id, ...extra }
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)).map((x) => join(f, x)) : [f]))

function ship(pkg, { id, tour = true, extra } = {}) {
  const b = biz(id, extra)
  const s = kitShip(b, { package: pkg, kitUrl: KIT, clientId: 'harborline-ab12', bookingUrl: pkg === 'site' ? undefined : CAL })
  const siteDir = mkdtempSync(join(tmpdir(), `tour-${pkg}-`))
  build(b, { mode: 'live', outDir: siteDir, kit: s.build, tour: tour ? { href: '/tour/', label: 'Tour' } : null })
  const packed = tour ? packTour({ business: b, siteDir, kit: s.build }) : null
  return { b, s, siteDir, packed, read: (f) => readFileSync(join(siteDir, f), 'utf8') }
}

test('a site built without a tour is exactly what it was: one strict policy on everything, no Tour link', () => {
  const { read, siteDir } = ship('bot', { tour: false })
  assert.match(read('_headers'), /^\/\*\n {2}Content-Security-Policy: .*style-src 'self'; /)
  assert.doesNotMatch(read('_headers'), /unsafe-inline/)
  assert.doesNotMatch(read('index.html'), /href="\/tour\/"/)
  assert.doesNotMatch(read('sitemap.xml'), /tour/)
  assert.equal(existsSync(join(siteDir, 'tour')), false)
})

test('with a tour: a Tour link in the nav and footer on every page, and the tour in the sitemap', () => {
  const { read, siteDir } = ship('bot')
  for (const f of walk(siteDir).filter((x) => x.endsWith('.html') && !x.startsWith('tour'))) assert.match(read(f), /<a href="\/tour\/">Tour<\/a>/, f)
  assert.match(read('sitemap.xml'), /<loc>https:\/\/harborline-realty\.example\/tour\/<\/loc>/)
})

test('the tour folder alone may use inline style attributes; every other page keeps the strict policy; nothing else loosens', () => {
  const h = ship('bot').read('_headers')
  assert.doesNotMatch(h, /^\/\*$/m, 'a /* rule would add a second policy to the tour, and both would apply')
  const blocks = h.split(/\n\n+/).map((b) => b.trim()).filter((b) => /^\//.test(b))
  const csp = (b) => b.match(/Content-Security-Policy: (.*)/)[1]
  const tour = blocks.find((b) => b.startsWith('/tour/*'))
  assert.match(csp(tour), /style-src 'self' 'unsafe-inline'/)
  for (const b of blocks.filter((x) => /^\/(?:|index\.html|services|about|contact|privacy|terms|accessibility|404\.html)(?:\/\*)?\n/.test(x))) assert.match(csp(b), /style-src 'self'; /, b.split('\n')[0])
  for (const b of blocks.filter((x) => /Content-Security-Policy/.test(x))) {
    assert.match(csp(b), /default-src 'self'/)
    assert.match(csp(b), /script-src 'self' https:\/\/kit\.example\.app;/)
    assert.doesNotMatch(csp(b), /script-src[^;]*unsafe/)
    assert.match(csp(b), /frame-ancestors 'none'/)
  }
  for (const page of ['/', '/services/*', '/about/*', '/contact/*', '/privacy/*', '/terms/*', '/accessibility/*', '/404.html', '/assets/*']) assert.ok(blocks.some((b) => b.startsWith(page + '\n')), page)
})

test('the tour carries the explorer and walk mode, and nothing that is only on this machine', () => {
  const { siteDir } = ship('bot')
  const have = new Set(walk(join(siteDir, 'tour')))
  for (const f of ['index.html', 'explorer.js', 'explorer.css', 'model.mjs', 'property.json', 'walk/index.html', 'walk/walk.js', 'walk/walk.css', 'walk/nav.mjs', 'walk/tours.json', 'img/hero.svg']) assert.ok(have.has(f), f)
  assert.ok([...have].every((f) => !f.startsWith('walk/media') && !f.startsWith('themes')), 'no listing photos, no preview themes')
  assert.ok([...have].every((f) => !/\.(jpe?g|png|mp4)$/i.test(f)), 'no photographs or clips are copied by default')
})

test("the tour wears the client's palette and type, from the same record that makes the site", () => {
  const { b, read } = ship('bot')
  const p = JSON.parse(read('tour/property.json'))
  assert.deepEqual(p.theme.palette, themeFor(b).palette)
  assert.match(p.theme.palette.line, /^rgba\(\d+, \d+, \d+, 0\.18\)$/)
  assert.equal(p.theme.fonts.files, undefined, 'system fonts only: a client page loads no font file and the style-src stays tight')
  assert.notDeepEqual(themeFor(biz('pl_realty_a')).palette, themeFor(biz('pl_realty_b')).palette, 'two clients do not share a palette')
})

test("booking: the bot package points Book a Call at the client's own link and the assistant at their kit site; the site package has neither", () => {
  const bot = JSON.parse(ship('bot').read('tour/property.json'))
  assert.deepEqual(bot.booking, { site: 'harborline-ab12', assistant: true, kit: KIT, url: CAL, label: 'Book a call' })
  assert.equal(bot.property.contact.email, 'hello@harborline-realty.example')
  const plain = JSON.parse(ship('site').read('tour/property.json'))
  assert.deepEqual(plain.booking, { site: 'harborline-ab12', assistant: false, kit: '' })
})

test('the tour is labelled for what it is: the concept demo stays labelled concept, and the page title names the client', () => {
  const { packed, read } = ship('bot')
  assert.equal(packed.concept, true)
  assert.equal(JSON.parse(read('tour/property.json')).disclosure.concept, true)
  assert.match(read('tour/index.html'), /<title>Calder Tower \| Harborline Realty<\/title>/)
  assert.match(read('tour/walk/index.html'), /<title>Walk through Calder Tower \| Harborline Realty<\/title>/)
})

test('a folder with no property file is refused', () => {
  const b = biz()
  assert.throws(() => packTour({ business: b, tourDir: tmpdir(), siteDir: mkdtempSync(join(tmpdir(), 'x-')), kit: { site: 'x', features: {} } }), /property file/)
})
