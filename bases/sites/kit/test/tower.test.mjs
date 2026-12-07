import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildModel, makeLinks, renderPage, renderDocument, validateSite, roomSpans, cardSpans, rangeLabel, SECTIONS } from '../public/explorer/tower/landing.mjs'
import { validate } from '../public/explorer/model.mjs'
import { buildStatic } from '../tools/tower-site.mjs'

const load = (p) => JSON.parse(readFileSync(new URL(`../public/explorer/${p}`, import.meta.url), 'utf8'))
// Aurelle's own file runs as the architectural tour (test/tour.test.mjs); these tests drive the classic climb page with
// the same data, which is what a tower without `site.mode: "tour"` gets.
const aurelleFile = () => load('aurelle/property.json')
const aurelle = () => {
  const r = aurelleFile()
  delete r.site.mode
  return r
}
const model = (raw = aurelle(), o = {}) => buildModel(raw, { links: makeLinks({ base: '../', p: raw.property.id, propertyId: raw.property.id }), ...o })

test('grid spans never leave a hole', () => {
  for (let n = 1; n <= 14; n++) {
    const s = roomSpans(n)
    assert.equal(s.length, n)
    let row = 0
    for (const w of s) {
      row += w
      assert.ok(row <= 6, `room row overflow at n=${n}`)
      if (row === 6) row = 0
    }
    assert.equal(row, 0, `room grid for ${n} tiles ends mid-row`)
    for (const cols of [2, 3]) {
      const c = cardSpans(n, cols)
      let r = 0
      for (const w of c) {
        r += w
        if (r === 6) r = 0
      }
      assert.equal(r, 0, `card grid for ${n} cards in ${cols} columns ends mid-row`)
    }
  }
})

test('rangeLabel compresses runs of levels', () => {
  assert.deepEqual(rangeLabel([5, 3, 4, 9, 11, 12]), [[3, 5], [9], [11, 12]])
})

test('the Aurelle file passes the data checks and the site checks, as the tour and as the classic page', () => {
  assert.deepEqual(validate(aurelleFile()).errors, [])
  const t = validateSite(aurelleFile())
  assert.deepEqual(t.errors, [])
  assert.deepEqual(t.warnings, ['no site.brochure: Download brochure is left out until an approved PDF exists'])
  const v = validateSite(aurelle())
  assert.deepEqual(v.errors, [])
  assert.deepEqual(v.warnings, [])
})

test('site checks catch the mistakes a new tower makes', () => {
  const bad = (edit) => {
    const r = aurelle()
    edit(r.site)
    return validateSite(r).errors.join(' | ')
  }
  assert.match(bad((s) => (s.sections = ['hero', 'zoo'])), /not a section/)
  assert.match(bad((s) => (s.chapters[1].levels = [3, 99])), /outside the building/)
  assert.match(bad((s) => (s.chapters[1].body = 'Faces {plan.Z.view}')), /unresolved/)
  assert.match(bad((s) => (s.walk = { level: 1 })), /not a residence floor/)
  assert.match(bad((s) => (s.facts = ['pizzas'])), /not a fact/)
})

test('the model resolves the tower from the data alone', () => {
  const m = model()
  assert.equal(m.plans.length, 3)
  assert.equal(m.ledger.length, 26)
  assert.equal(m.ledger[0].level, 28)
  assert.equal(m.stack.length, 29)
  assert.equal(m.stack[0].level, 29)
  assert.equal(m.stack[0].kind, 'amenity')
  assert.equal(m.stack[1].kind, 'residence')
  assert.equal(m.fromPrice, 2650000)
  assert.deepEqual(m.facts.map((x) => x.key), ['residences', 'floors', 'from', 'area'])
  assert.equal(m.facts.find((x) => x.key === 'from').value, '$2.65M')
  for (const ch of m.chapters) assert.ok(!/\{[\w.]+\}/.test(ch.title + ch.body + ch.eyebrow), 'chapter token left unresolved')
  assert.match(m.chapters[1].body, /3,460 sf/)
  const metric = model(aurelle(), { system: 'm' })
  assert.match(metric.chapters[1].body, /m²/)
})

test('the rendered page: one h1, sections in the file order, every link goes to a real unit', () => {
  const raw = aurelle()
  const m = model(raw)
  const html = renderPage(m)
  assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1)
  const order = [...html.matchAll(/data-sec="(\w+)"/g)].map((x) => x[1]).filter((v, i, a) => a.indexOf(v) === i)
  assert.deepEqual(order, ['hero', 'architecture', 'facts', 'tower', 'residences', 'ledger', 'rooms', 'walk', 'amenities', 'neighbourhood', 'inquiry', 'footer'])
  const ids = new Set(m.ledger.map((r) => r.id))
  for (const [, id] of html.matchAll(/href="\.\.\/\?p=aurelle#\/u\/([\w-]+)(?:\/[\w-]+)?"/g)) assert.ok(ids.has(id), `link to unknown unit ${id}`)
  for (const [, id] of html.matchAll(/href="\.\.\/walk\/#\/aurelle-([\w-]+)/g)) assert.ok(ids.has(id), `walk link to unknown unit ${id}`)
  assert.ok(!/\{[\w.]+\}/.test(html), 'a {token} reached the page')
  assert.match(html, /Concept demo/)
})

test('the section list reorders and drops sections per client', () => {
  const raw = aurelle()
  raw.site.sections = ['hero', 'tower', 'residences', 'visit']
  const html = renderPage(model(raw))
  const order = [...html.matchAll(/data-sec="(\w+)"/g)].map((x) => x[1]).filter((v, i, a) => a.indexOf(v) === i)
  assert.deepEqual(order, ['hero', 'tower', 'residences', 'visit', 'footer'])
  assert.match(html, /<i>01<\/i>/)
  assert.match(html, /<i>03<\/i>/)
  assert.ok(!/<i>05<\/i>/.test(html))
})

test('voice is per client: site.copy and theme copy change the words', () => {
  const raw = aurelle()
  raw.site.copy.heroCta = 'Begin the ascent'
  raw.copy.tour = 'Request a viewing'
  const html = renderPage(model(raw))
  assert.match(html, /Begin the ascent/)
  assert.match(html, /Request a viewing/)
})

test('text from the file is escaped', () => {
  const raw = aurelle()
  raw.property.name = 'A <script>alert(1)</script> Tower'
  raw.types.A.name = '"><img src=x onerror=1>'
  const html = renderPage(model(raw))
  assert.ok(!html.includes('<script>alert'))
  assert.ok(!html.includes('"><img src=x'))
})

test('the static document: concept builds are noindex with no structured data, a real building gets both', () => {
  const concept = buildStatic(aurelle(), { key: 'aurelle' })
  assert.match(concept, /<meta name="robots" content="noindex">/)
  assert.ok(!concept.includes('application/ld+json'))
  assert.match(concept, /data-prerendered/)
  assert.match(concept, /<title>Aurelle Tower/)
  const real = aurelle()
  real.disclosure = { imagery: 'placeholder', concept: false }
  const html = buildStatic(real, { key: 'aurelle' })
  assert.ok(!html.includes('noindex'))
  assert.match(html, /"@type":"ApartmentComplex"/)
})

test('a building with several residences per floor (Calder) builds too', () => {
  const raw = load('property.json')
  const v = validateSite(raw)
  assert.deepEqual(v.errors, [])
  const m = buildModel(raw, { links: makeLinks({ propertyId: raw.property.id }) })
  const html = renderPage(m)
  assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1)
  assert.ok(!/\{[\w.]+\}/.test(html))
  assert.ok(m.plans.length >= 2)
  assert.ok(m.stack.some((s) => s.kind === 'residence' && !s.single))
})

test('every section name the tool accepts has a renderer', () => {
  const raw = aurelle()
  raw.site.sections = SECTIONS
  const html = renderPage(model(raw))
  for (const s of SECTIONS) assert.ok(html.includes(`data-sec="${s}"`), `section ${s} missing`)
})

test('the editorial path: hero to residences, every residence has details and an inquiry route', () => {
  const m = model()
  const html = renderPage(m)
  assert.match(html, /<a class="btn primary" href="#residences">Explore residences<\/a>/)
  // every ledger row opens that residence's details
  for (const r of m.ledger) assert.ok(html.includes(`data-act="res" data-unit="${r.id}"`), `no details for ${r.id}`)
  // the form offers every residence that is not sold, and posts to the kit's lead endpoint for this site
  const notSold = m.ledger.filter((r) => r.status !== 'sold').length
  assert.equal((html.match(/<option value="[\w-]+"/g) ?? []).length, notSold)
  assert.match(html, /<form class="iq" id="lp-iq" data-site="aurelle" data-endpoint="\/api\/lead"/)
  // the phone action bar and the dialog shell are there
  assert.match(html, /class="lp-dock"/)
  assert.match(html, /<dialog class="lp-res" id="lp-res"/)
})

test('a residence with no price shows Price on request, never an invented number', async () => {
  const { renderResidence } = await import('../public/explorer/tower/landing.mjs')
  const raw = aurelle()
  const fl = raw.floors.find((f) => f.status === 'available' && f.price != null)
  delete fl.price
  const m = model(raw)
  const u = [...m.ix.units.values()].find((x) => x.level === fl.level)
  const html = renderResidence(m, u.id)
  assert.match(html, /Price on request/)
  assert.match(html, /data-act="inquire"/)
  assert.ok(!/\$\d/.test(html.replace(/Elevation[^<]*/, '')), 'a price appeared')
  assert.match(renderPage(m), /<span class="por">Price on request<\/span>/)
})

test('a sold residence is not offered in the form and its details have no inquire button', async () => {
  const { renderResidence } = await import('../public/explorer/tower/landing.mjs')
  const m = model()
  const sold = m.ledger.find((r) => r.status === 'sold')
  assert.ok(sold)
  assert.ok(!renderPage(m).includes(`<option value="${sold.id}"`))
  assert.ok(!renderResidence(m, sold.id).includes('data-act="inquire"'))
})

test('a file without the new blocks keeps the original page (Calder)', () => {
  const raw = load('property.json')
  const html = renderPage(buildModel(raw, { links: makeLinks({ propertyId: raw.property.id }) }))
  assert.ok(!html.includes('data-sec="architecture"'))
  assert.ok(!html.includes('data-sec="inquiry"'))
  assert.ok(html.includes('data-sec="visit"'))
})

test('the served tower page is the current prerender (rebuild with tools/tower-site.mjs build --out public/explorer/tower)', () => {
  const served = readFileSync(new URL('../public/explorer/tower/index.html', import.meta.url), 'utf8')
  assert.equal(served, buildStatic(aurelleFile(), { key: 'aurelle' }))
})
