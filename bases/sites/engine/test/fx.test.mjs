// node --test engine/test/fx.test.mjs — the premium (cinematic) layer: contrast of every direction, seeded variety,
// strict-CSP markup, reveal-safe defaults, honest content, every module renders, real photos replace illustrations.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { contrast } from '../../sitegen/colour.mjs'
import { DIRECTIONS, direction } from '../../sitegen/fx/directions.mjs'
import { TRADE_COPY } from '../../sitegen/copy.mjs'
import { build } from '../../sitegen/sitegen.mjs'

const KIT = { url: 'https://kit.example.app', site: 's', features: { assistant: false, booking: false, followup: false } }
const biz = (trade, i, extra = {}) => ({
  id: `fx_${trade}_${i}`, sample: true, name: `${trade} Sample ${i} Co.`, trade, telephone: '+15555551000', url: 'https://x.example', email: 'a@x.example',
  areaServed: ['Springfield', 'Shelbyville', 'Ogdenville'], address: { addressLocality: 'Springfield', addressRegion: 'IL' }, about: 'A fictional business used in tests. It does honest work and says so plainly.',
  services: (TRADE_COPY[trade]?.services ?? TRADE_COPY.hvac.services).map(([name, description]) => ({ name, description })),
  hoursText: ['Monday: 8:00 AM – 5:00 PM', 'Tuesday: 8:00 AM – 5:00 PM', 'Wednesday: 8:00 AM – 5:00 PM', 'Thursday: 8:00 AM – 5:00 PM'], ...extra,
})
const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)).map((x) => join(f, x)) : [f]))
const make = (b, opts = {}) => { const dir = mkdtempSync(join(tmpdir(), 'fx-')); const r = build(b, { mode: 'live', outDir: dir, kit: KIT, ...opts }); return { dir, r, home: readFileSync(join(dir, 'index.html'), 'utf8'), css: readFileSync(join(dir, 'assets/site.css'), 'utf8') } }
const TRADES = ['realestate', 'hvac', 'roofing', 'plumbing', 'electrical', 'paving', 'remodeling', 'landscaping', 'painting', 'cleaning', 'pest', 'garagedoor']

test('every direction passes contrast for text, muted text, buttons, accents and the closing band', () => {
  for (const trade of TRADES)
    for (let i = 0; i < 24; i++) {
      const d = direction({ id: `c${i}` }, trade)
      const t = d.tokens
      const ok = (a, b, min, what) => assert.ok(contrast(a, b) >= min, `${trade}#${i} ${d.id} ${what}: ${contrast(a, b).toFixed(2)} < ${min}`)
      for (const g of [t.bg, t.surface, t.surface2]) { ok(t.ink, g, 7, 'ink'); ok(t.muted, g, 4.5, 'muted'); ok(t.accentText, g, 4.5, 'accent text') }
      ok(t.onBtn, t.btn, 4.5, 'button')
      ok(t.onAccent, t.accent, 4.5, 'on accent')
      ok(t.onDeep, t.deep, 7, 'on deep')
      ok(t.softDeep, t.deep, 4.5, 'soft on deep')
    }
  assert.equal(Object.keys(DIRECTIONS).length, 6)
})

test('the look is stable per business and varies across businesses: directions, heroes, services, photo layouts, navs', () => {
  const all = TRADES.map((t, i) => direction(biz(t, i), t))
  assert.deepEqual(direction(biz('hvac', 1), 'hvac'), direction(biz('hvac', 1), 'hvac'))
  const seen = (k) => new Set(all.map((d) => d[k])).size
  assert.ok(seen('id') >= 4, 'at least four directions across twelve trades')
  assert.ok(seen('hero') >= 3 && seen('services') >= 2 && seen('photos') >= 3 && seen('nav') >= 2)
  const roofers = new Set(Array.from({ length: 30 }, (_, i) => direction(biz('roofing', i), 'roofing')).map((d) => [d.id, d.hero, d.services, d.photos, d.nav, d.recipe, d.pairKey].join('/')))
  assert.ok(roofers.size >= 10, `${roofers.size} distinct looks across 30 roofers`)
  assert.equal(direction({ id: 'p' }, 'plumbing').tokens.accent === direction({ id: 'p' }, 'plumbing').tokens.accent, true)
})

test('a forced choice (b.fx) is honoured only when it is one of the direction\'s own options; a brand colour replaces the accent', () => {
  const d = direction({ id: 'z', fx: { direction: 'forge', hero: 'film', nav: 'nonsense' } }, 'roofing')
  assert.equal(d.id, 'forge'); assert.equal(d.hero, 'film'); assert.ok(['hud', 'bar'].includes(d.nav))
  assert.equal(direction({ id: 'z', accent: '#336699' }, 'hvac').tokens.accent, '#336699')
})

test('every module renders for every trade, with one h1, no undefined or NaN, and the strict CSP intact', () => {
  for (const hero of ['film', 'iris', 'arch', 'poster'])
    for (const services of ['story', 'missions', 'rows'])
      for (const photos of ['bento', 'filmstrip', 'offset', 'diptych']) {
        const dirId = { film: 'noir', iris: 'coldheat', arch: 'editorial', poster: 'forge' }[hero]
        const { home, dir } = make(biz('roofing', 1, { fx: { direction: dirId, hero, services, photos, recipe: 'A' } }))
        const tag = `${hero}/${services}/${photos}`
        assert.equal((home.match(/<h1[\s>]/g) ?? []).length, 1, `${tag} one h1`)
        assert.doesNotMatch(home, /undefined|NaN/, tag)
        assert.doesNotMatch(home, /<style\b|\sstyle="|\son[a-z]+="|javascript:/i, `${tag} no inline style or script`)
        for (const m of home.matchAll(/<(?:a|script|img|form|iframe)\b[^>]*?\b(?:src|href|action)="(https?:[^"]*)"/g)) assert.match(m[1], /^https:\/\/(maps\.google\.com|kit\.example\.app)\//, `${tag} loads ${m[1]}`)
        assert.ok(existsSync(join(dir, 'assets/cinematic.js')))
      }
})

test('markup from the business is escaped in every hero', () => {
  for (const hero of ['film', 'iris', 'arch', 'poster']) {
    const dirId = { film: 'noir', iris: 'coldheat', arch: 'editorial', poster: 'forge' }[hero]
    const { home } = make(biz('hvac', 2, { name: 'A "quoted" <b>x</b> & Sons', fx: { direction: dirId, hero } }))
    assert.doesNotMatch(home, /<b>x<\/b>/, hero)
    assert.match(home, /&lt;b&gt;x&lt;\/b&gt;/, hero)
  }
})

test('reveals are safe: hidden and pinned states exist only under html.fx:not(.still); the runtime sets fx and falls back on any error', () => {
  const { css, dir } = make(biz('realestate', 3, { fx: { direction: 'noir', hero: 'film' } }))
  const rules = css.slice(css.indexOf('@view-transition')).split('}').filter((r) => !/@keyframes/.test(r) &&  /\[data-rv[^{]*opacity:0|translate3d\(0,28px|translate3d\(0,112%|clip-path:circle\(var\(--ir\)|height:var\(--runway\)|\.st-p \.w\{opacity|\.tl\{--p:0/.test(r))
  assert.ok(rules.length >= 5)
  for (const r of rules) assert.match(r, /html\.fx:not\(\.still\)/, `unguarded: ${r.slice(0, 120)}`)
  assert.doesNotMatch(css, /(^|})\s*\[data-rv\][^{]*\{[^}]*opacity:0/, 'no unconditional hidden state')
  const js = readFileSync(join(dir, 'assets/cinematic.js'), 'utf8')
  assert.match(js, /classList\.add\('fx'/); assert.match(js, /catch \(err\)[\s\S]*classList\.remove\('fx'/)
  assert.match(js, /prefers-reduced-motion: reduce/)
  assert.match(js, /r\.top < vh \* 0\.94/, 'anything on screen or already scrolled past is revealed, so a jump never leaves a gap')
})

test('fonts are self-hosted: every @font-face points at a file that is in the build, with the display font preloaded', () => {
  for (const t of TRADES) {
    const { css, dir, home } = make(biz(t, 4))
    const faces = [...css.matchAll(/url\(fonts\/([a-z0-9-]+\.woff2)\)/g)].map((m) => m[1])
    assert.ok(faces.length >= 2, t)
    for (const f of faces) assert.ok(existsSync(join(dir, 'assets/fonts', f)), `${t} ships ${f}`)
    assert.match(home, /rel="preload" href="\/assets\/fonts\/[a-z0-9-]+\.woff2" as="font"/)
    assert.doesNotMatch(css, /@import|url\(\s*["']?https?:/i)
  }
})

test('honest content: no invented rating, reviews or counts; counters come only from facts the record holds', () => {
  const { home } = make(biz('hvac', 5, { fx: { direction: 'coldheat', hero: 'poster', recipe: 'A' }, hoursText: undefined, areaServed: ['Springfield'] }))
  assert.doesNotMatch(home, /data-fmt="dec"|Google rating|reviews/i, 'no rating without a google record')
  const withRating = make(biz('hvac', 5, { google: { rating: 4.7, reviews: 31, url: 'https://maps.google.com/?cid=1' }, fx: { direction: 'coldheat', hero: 'poster', recipe: 'A' } })).home
  assert.match(withRating, /data-count="4\.7"/); assert.match(withRating, /31 reviews/)
  const stat = make(biz('roofing', 6, { fx: { direction: 'forge', hero: 'poster', recipe: 'A' } })).home
  assert.match(stat, /data-count="6"/, 'service count from the record')
})

test('real photos replace the drawn stand-ins; a live site without photos gets no gallery; a sample shows labelled illustrations', () => {
  const photos = Array.from({ length: 4 }, (_, i) => ({ src: `/assets/job${i}.jpg`, alt: `Finished roof ${i}`, width: 1200, height: 900 }))
  const real = make(biz('roofing', 7, { sample: false, photos, fx: { direction: 'forge', hero: 'poster', photos: 'bento', recipe: 'A' } })).home
  assert.match(real, /<img src="\/assets\/job0\.jpg" alt="Finished roof 0"/)
  assert.doesNotMatch(real, /Illustration/)
  const bare = make(biz('roofing', 8, { sample: false, fx: { direction: 'forge', hero: 'poster', photos: 'bento', recipe: 'A' } })).home
  assert.doesNotMatch(bare, /class="band work/, 'no recent-work section without photos on a live site')
  const sample = make(biz('roofing', 9, { fx: { direction: 'forge', hero: 'poster', photos: 'bento', recipe: 'A' } })).home
  assert.match(sample, /class="band work/); assert.match(sample, /Illustration/)
})

test('the classic generator is unchanged with premium switched off, and inner pages carry no runtime', () => {
  const { dir, home } = make(biz('hvac', 10), { premium: false })
  assert.doesNotMatch(home, /cinematic\.js|class="film|data-rv/)
  assert.ok(!existsSync(join(dir, 'assets/cinematic.js')))
  const p = make(biz('hvac', 10))
  const services = readFileSync(join(p.dir, 'services/index.html'), 'utf8')
  assert.doesNotMatch(services, /cinematic\.js/)
  assert.ok(files(p.dir).some((f) => f.endsWith('cinematic.js')))
})

test('a real-estate agent gets real-estate copy, schema and a Book a tour action', () => {
  const { home, dir } = make(biz('realestate', 11, { fx: { direction: 'noir', hero: 'film' } }))
  assert.match(home, /Book a tour/); assert.match(home, /Buying a home/)
  assert.match(readFileSync(join(dir, 'index.html'), 'utf8'), /"@type":"RealEstateAgent"/)
  assert.doesNotMatch(home, /Furnace|Roof repair/)
})
