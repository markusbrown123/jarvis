// The tower as an architectural tour (Aurelle, site.mode "tour"): five chapters in order with direct links, the
// elevation drawn from the same floor edges as the photograph, the selection and its plan, the compare table, the
// chosen residence's rooms, the visit with Request a viewing, and the checks.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildModel, makeLinks, renderPage, validateSite } from '../public/explorer/tower/landing.mjs'
import { tourModel, renderCompare, renderSelection, renderInsideStage, renderInsidePanel, renderElevation, validateTour, TOUR } from '../public/explorer/tower/tour.mjs'

const raw = () => JSON.parse(readFileSync(new URL('../public/explorer/aurelle/property.json', import.meta.url), 'utf8'))
const model = (r = raw(), o = {}) => buildModel(r, { links: makeLinks({ base: '../', p: r.property.id, propertyId: r.property.id }), ...o })

test('the tour page: one h1, the five chapters in order, a direct link to each, Residences in the header and Inquire beside it, once', () => {
  const m = model()
  assert.equal(m.tour, true)
  const html = renderPage(m)
  assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1)
  const order = [...html.matchAll(/data-sec="t-(\w+)"/g)].map((x) => x[1])
  assert.deepEqual(order, TOUR)
  for (const id of ['top', 'architecture', 'residences', 'inside', 'visit', 'inquiry']) assert.match(html, new RegExp(`id="${id}"`), `#${id}`)
  const nav = html.match(/<nav id="lp-nav"[\s\S]*?<\/nav>/)[0]
  assert.match(nav, /href="#residences"/)
  assert.doesNotMatch(nav, /href="#inquiry"/)
  const header = html.match(/<header class="lp-top"[\s\S]*?<\/header>/)[0]
  assert.equal((header.match(/href="#inquiry"/g) ?? []).length, 1)
  const hero = html.match(/<div class="t-hero-copy"[\s\S]*?<\/div>\s*<\/div>/)[0]
  assert.doesNotMatch(hero, /href="#inquiry"/)
  assert.match(html, /class="btn primary" href="#residences">Explore residences</)
  assert.match(html, /<form class="iq" id="lp-iq" data-site="aurelle"/)
  assert.match(html, /class="lp-dock"/)
})

test('the elevation has one button per residence floor, placed on the photograph\'s floor edges, with one floor selected', () => {
  const m = model()
  const tm = tourModel(m)
  const html = renderElevation(m, tm, tm.selected.id)
  const buttons = [...html.matchAll(/<button type="button" class="t-fl" data-s="(\w+)" data-unit="([\w-]+)"/g)]
  assert.equal(buttons.length, m.ix.units.size)
  assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 1)
  assert.equal((html.match(/class="t-fl amen"/g) ?? []).length, m.ix.floors.length - m.ix.units.size)
  const tops = [...html.matchAll(/style="top:([\d.]+)%;height:([\d.]+)%"/g)].map((x) => [Number(x[1]), Number(x[2])])
  assert.equal(tops.length, m.ix.floors.length)
  assert.ok(Math.abs(tops.at(-1)[0] + tops.at(-1)[1] - 100) < 0.01, 'the floors fill the drawing')
  assert.equal(tm.selected.status, 'available', 'the tour opens on an available residence')
})

test('the selection shows size, outdoor space and the plan, one primary action into the floor, then inquire and details; a sold floor cannot be inquired about', () => {
  const m = model()
  const tm = tourModel(m)
  const u = tm.selected
  const html = renderSelection(m, tm, u.id)
  assert.match(html, /Loggia|balconies|terrace/)
  assert.match(html, /data-act="res"/)
  assert.equal((html.match(/class="btn primary/g) ?? []).length, 1, 'one primary action')
  assert.match(html, /class="btn primary small" href="[^"]*from=tour#\/u\//)
  // the floor stepper points at the real neighbouring floors
  const lv = [...m.ix.units.values()].map((x) => x.level).sort((a, b) => a - b)
  const i = lv.indexOf(u.level)
  if (i > 0) assert.match(html, new RegExp(`data-d="-1" data-unit="[^"]+" aria-label="[^"]*${lv[i - 1]}"`))
  if (i < lv.length - 1) assert.match(html, new RegExp(`data-d="1" data-unit="[^"]+" aria-label="[^"]*${lv[i + 1]}"`))
  assert.match(html, new RegExp(`data-act="inquire" data-unit="${u.id}"`))
  assert.match(html, /class="t-plan"/)
  const sold = [...m.ix.units.values()].find((x) => x.status === 'sold')
  assert.ok(!renderSelection(m, tm, sold.id).includes('data-act="inquire"'))
  // a reserved floor can still be explored, and says so beside its actions
  const reserved = [...m.ix.units.values()].find((x) => x.status === 'reserved')
  if (reserved) {
    const r = renderSelection(m, tm, reserved.id)
    assert.match(r, /class="btn primary small" href=/)
    assert.match(r, /<div class="cta">.*class="chip" data-s="reserved"/s)
  }
})

test('compare lists only available residences and sorts by beds, area and outdoor space; a missing price reads Price on request', () => {
  const r = raw()
  const fl = r.floors.find((f) => f.status === 'available' && f.price != null && f.plan === 'A')
  delete fl.price
  const m = model(r)
  const tm = tourModel(m)
  const ids = (html) => [...html.matchAll(/<tr data-unit="([\w-]+)"/g)].map((x) => x[1])
  const byLevel = ids(renderCompare(m, tm, 'level'))
  assert.equal(byLevel.length, tm.available.length)
  for (const id of byLevel) assert.equal(m.ix.units.get(id).status, 'available')
  const byOutdoor = ids(renderCompare(m, tm, 'outdoor'))
  assert.equal(m.ix.units.get(byOutdoor[0]).typeKey, 'P', 'the biggest terrace first')
  const byArea = ids(renderCompare(m, tm, 'area'))
  assert.ok(m.ix.units.get(byArea[0]).area >= m.ix.units.get(byArea.at(-1)).area)
  assert.match(renderCompare(m, tm, 'level'), /Price on request/)
})

test('inside follows the choice: the chosen residence\'s rooms, and an inquiry about that residence', () => {
  const m = model()
  const tm = tourModel(m)
  const p = [...m.ix.units.values()].find((u) => u.typeKey === 'P' && u.status === 'available')
  const stage = renderInsideStage(m, tm, p.id)
  assert.match(stage, /P-library\.svg/)
  assert.ok(!stage.includes('A-living.svg'))
  assert.match(renderInsidePanel(m, tm, p.id), new RegExp(`data-act="inquire" data-unit="${p.id}"`))
})

test('the visit ends on Request a viewing; Download brochure appears only when an approved PDF is set', () => {
  const html = renderPage(model())
  assert.match(html, /data-act="viewing">Request a viewing</)
  assert.ok(!html.includes('Download brochure'))
  const r = raw()
  r.site.brochure = { href: 'brochure.pdf' }
  assert.match(renderPage(model(r)), /href="brochure\.pdf" download>Download brochure</)
})

test('tour checks catch a missing image, an unknown chapter and floor edges that do not match the floors', () => {
  const bad = (edit) => {
    const r = raw()
    edit(r)
    return validateTour(r).errors.join(' | ')
  }
  assert.match(bad((r) => (r.site.tour.arrival.frames[0].image = 'nope')), /image "nope"/)
  assert.match(bad((r) => (r.site.tour.sections = ['arrival', 'spa'])), /not a chapter/)
  assert.match(bad((r) => r.hero.tower.edges.pop()), /edges/)
  assert.deepEqual(validateSite(raw()).errors, [])
})
