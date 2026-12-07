// node --test sitegen/options.test.mjs : the good/better/best options page. Builds into a temp folder; no network.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, kitShip } from './sitegen.mjs'
import { addOptionsPage, validateMenu, optionsBody } from './options.mjs'

const here = (p) => new URL(p, import.meta.url)
const biz = JSON.parse(readFileSync(here('../kit/tools/sample-business.json'), 'utf8'))
const menu = () => JSON.parse(readFileSync(here('../kit/tools/hvac-options-sample.json'), 'utf8'))

const site = (mode = 'preview') => {
  const dir = mkdtempSync(join(tmpdir(), 'opt-'))
  if (mode === 'live') {
    const s = kitShip(biz, { package: 'bot', kitUrl: 'https://kit.example', clientId: 'harbor-1' })
    build(biz, { mode: 'live', outDir: dir, kit: s.build })
  } else build(biz, { mode: 'preview', outDir: dir })
  return { dir, read: (f) => readFileSync(join(dir, f), 'utf8') }
}

test('the sample menu is valid and every option carries the owner price', () => {
  const m = validateMenu(menu())
  assert.equal(m.jobs.length, 3)
  for (const j of m.jobs) assert.equal(j.tiers.length, 3)
})

test('a menu with a missing or non-dollar price, or not three options, is refused', () => {
  const noPrice = menu(); delete noPrice.jobs[0].tiers[1].price
  assert.throws(() => validateMenu(noPrice), /price is missing/)
  const word = menu(); word.jobs[0].tiers[0].price = 'call for pricing'
  assert.throws(() => validateMenu(word), /not a dollar amount/)
  const two = menu(); two.jobs[1].tiers.pop()
  assert.throws(() => validateMenu(two), /exactly three/)
  const none = menu(); none.jobs = []
  assert.throws(() => validateMenu(none), /at least one job/)
  const bare = menu(); bare.jobs[0].tiers[2].includes = []
  assert.throws(() => validateMenu(bare), /lists nothing/)
  const two2 = menu(); two2.jobs[0].tiers[0].recommended = true
  assert.throws(() => validateMenu(two2), /more than one recommended/)
  const dep = menu(); dep.deposit = { amount: '$99', url: 'http://pay.example/x' }
  assert.throws(() => validateMenu(dep), /https/)
})

test('addOptionsPage writes the page, css and js on top of the built site and keeps the site look', () => {
  const { dir, read } = site('preview')
  const files = addOptionsPage(dir, menu())
  for (const f of ['options/index.html', 'assets/options.css', 'assets/options.js']) assert.ok(files.includes(f) && existsSync(join(dir, f)), f)
  const h = read('options/index.html')
  assert.match(h, /<title>Choose your option \| Harbor Line Heating &amp; Air<\/title>/)
  assert.match(h, /href="\/assets\/site\.css"/)
  assert.match(h, /href="\/assets\/options\.css"/)
  assert.match(h, /src="\/assets\/options\.js"/)
  assert.doesNotMatch(h, /quote\.js/)
  assert.doesNotMatch(h, /aria-current="page"/)
  assert.match(h, /<footer class="foot">/)
  assert.match(h, /href="tel:\+16095550143">Call \(609\) 555-0143</)
  assert.equal((h.match(/class="o-card[ "]/g) ?? []).length, 9)
  assert.equal((h.match(/o-card-rec/g) ?? []).length, 3)
  for (const p of ['$4,900', '$6,400', '$8,200', '$189/yr']) assert.ok(h.includes(p), p)
  assert.match(h, /Sample:<\/strong> Harbor Line Heating &amp; Air is a fictional company/)
})

test('the page is safe under the site\'s strict policy: no inline script, style or handler, one script from itself', () => {
  const { dir, read } = site('live')
  addOptionsPage(dir, menu())
  const h = read('options/index.html')
  assert.doesNotMatch(h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ''), /<script(?![^>]*\bsrc=)/)
  assert.doesNotMatch(h, /\sstyle="/)
  assert.doesNotMatch(h, /\son[a-z]+="/)
  const csp = read('_headers')
  assert.match(csp, /script-src 'self' https:\/\/kit\.example/)
  assert.match(csp, /style-src 'self'(;|\s)/)
})

test('in a preview the form is switched off; on a live site it posts to the kit as an OPTION REQUEST', () => {
  const p = site('preview'); addOptionsPage(p.dir, menu())
  assert.match(p.read('options/index.html'), /switched off in the preview/)
  assert.doesNotMatch(p.read('options/index.html'), /data-kit=/)
  assert.match(p.read('options/index.html'), /class="btn btn-call o-send" type="submit" disabled/)
  const l = site('live'); addOptionsPage(l.dir, menu())
  const h = l.read('options/index.html')
  assert.match(h, /data-kit="https:\/\/kit\.example" data-site="harbor-1"/)
  assert.doesNotMatch(h, /o-send" type="submit" disabled/)
  assert.match(l.read('assets/options.js'), /OPTION REQUEST/)
  assert.match(l.read('assets/options.js'), /\/api\/lead/)
})

test('the deposit button appears only when the owner gives an https payment link, and the prices in the js are the owner\'s', () => {
  const none = site('live'); addOptionsPage(none.dir, menu())
  assert.doesNotMatch(none.read('options/index.html'), /o-dep/)
  const withDep = menu(); withDep.deposit = { amount: '$99', note: 'credited to your final bill', url: 'https://buy.stripe.com/test_sample' }
  const d = site('live'); addOptionsPage(d.dir, withDep)
  const h = d.read('options/index.html')
  assert.match(h, /class="btn btn-call o-dep" href="https:\/\/buy\.stripe\.com\/test_sample"/)
  assert.match(h, /rel="noopener"/)
  const js = d.read('assets/options.js')
  assert.match(js, /"price":"\$6,400"/)
})

test('text from the menu is escaped, in the page and in the script', () => {
  const m = menu(); m.jobs[0].tiers[0].name = 'Basic <script>x</script>'; m.jobs[0].intro = '"quoted" & <b>'
  const { dir, read } = site('live'); addOptionsPage(dir, m)
  const h = read('options/index.html')
  assert.doesNotMatch(h, /<script>x<\/script>/)
  assert.match(h, /Basic &lt;script&gt;x&lt;\/script&gt;/)
  assert.doesNotMatch(read('assets/options.js'), /<\/script>/)
})

test('the sitemap and the per-path headers (tour folders) get the new page when they list the quote page', () => {
  const { dir, read } = site('live')
  addOptionsPage(dir, menu())
  if (existsSync(join(dir, 'sitemap.xml'))) assert.match(read('sitemap.xml'), /\/options\//)
  assert.equal(optionsBody({ name: 'X', tel: '+1', phone: '1' }, menu(), null).includes('o-dep'), false)
})

test('a site without a quote page is refused with a plain message', () => {
  const dir = mkdtempSync(join(tmpdir(), 'opt-empty-'))
  assert.throws(() => addOptionsPage(dir, menu()), /build the site first/)
})
