// The property explorer: the data file, its model, the placeholder pipeline and the assistant's facts. node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, existsSync, writeFileSync, mkdirSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { validate, indexProperty, makeFormat, totals, floorSummary, slotList, imageryLabel, fill } from '../public/explorer/model.mjs'
import { isoFit } from '../public/explorer/iso.mjs'
import { generate, slotState } from '../tools/explorer-placeholders.mjs'
import { explorerFacts } from '../lib/explorer-facts.mjs'
import { getSite } from '../lib/sites.mjs'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const DIR = join(KIT, 'public/explorer')
const load = () => JSON.parse(readFileSync(join(DIR, 'property.json'), 'utf8'))

test('the demo property file is valid and every image path it names is relative', () => {
  const { errors, warnings } = validate(load())
  assert.deepEqual(errors, [])
  assert.deepEqual(warnings, [])
})

test('the check catches the mistakes a data swap makes', () => {
  const bad = (fn) => {
    const p = load()
    fn(p)
    return validate(p).errors.join('\n')
  }
  assert.match(bad((p) => p.floors[5].units[0].id = p.floors[6].units[0].id), /duplicate id/)
  assert.match(bad((p) => (p.floors[5].units[0].slot = 'Z')), /slot "Z"/)
  assert.match(bad((p) => delete p.floors[5].units[0].price) + bad((p) => { p.floors[5].units[0].status = 'available'; delete p.floors[5].units[0].price }), /needs a price/)
  assert.match(bad((p) => (p.types.A.rooms[0].rect = [0, 0, 99, 99])), /leaves the residence footprint/)
  assert.match(bad((p) => (p.hero.image = '../secret.png')), /relative/)
  assert.match(bad((p) => (p.hero.image = 'https://example.com/x.jpg')), /relative/)
  assert.match(bad((p) => (p.theme.palette.accent = 'gold')), /not a colour/)
  assert.match(bad((p) => (p.disclosure.imagery = 'nice')), /disclosure.imagery/)
  assert.match(bad((p) => delete p.booking), /booking.site/)
  assert.match(bad((p) => (p.plates.typical.slots.C.origin = [90, 0])), /does not fit/)
})

test('units resolve with their type, plate and rooms, and totals add up', () => {
  const ix = indexProperty(load())
  const t = totals(ix)
  assert.equal(t.floors, 30)
  assert.equal(t.residences, ix.units.size)
  const u = ix.units.get('21A')
  assert.equal(u.name, 'Residence A')
  assert.equal(u.beds, 2)
  assert.equal(u.area, 1450)
  assert.equal(u.level, 21)
  assert.deepEqual(u.rooms.filter((r) => r.hotspot).map((r) => [r.number, r.id]), [[1, 'living'], [2, 'primary'], [3, 'bath']])
  for (const r of u.rooms.filter((r) => r.hotspot)) assert.ok(r.hotspot.x > 0 && r.hotspot.x < 100 && r.hotspot.y > 0 && r.hotspot.y < 100)
  assert.equal(floorSummary(ix.byLevel.get(21)).available, 3)
  assert.equal(floorSummary(ix.byLevel.get(1)).units, 0)
})

test('a hotspot lands inside its room on the cutaway: the same projection the placeholder draws', () => {
  const p = load()
  const ix = indexProperty(p)
  const { project } = isoFit(p.plates.typical.footprint)
  const u = ix.units.get('21B')
  const living = u.rooms.find((r) => r.id === 'living')
  const [ox, oy] = p.plates.typical.slots.B.origin
  const [x, y] = project(ox + living.rect[0] + living.rect[2] / 2, oy + living.rect[1] + living.rect[3] / 2, 1.5)
  assert.ok(Math.abs(living.hotspot.x - (x / 1600) * 100) < 0.01)
  assert.ok(Math.abs(living.hotspot.y - (y / 1000) * 100) < 0.01)
  // an explicit hotspot in the file wins over the computed one
  p.plates.typical.slots.B.hotspots = { living: { x: 12.5, y: 34.5 } }
  assert.deepEqual(indexProperty(p).units.get('21B').rooms.find((r) => r.id === 'living').hotspot, { x: 12.5, y: 34.5 })
})

test('ft and m: areas, room sizes and prices format from the file', () => {
  const p = load()
  const ft = makeFormat(p, 'ft')
  const m = makeFormat(p, 'm')
  assert.equal(ft.area(1450), '1,450 sf')
  assert.equal(m.area(1450), '135 m²')
  assert.equal(ft.dims([21, 26]), '21′ × 26′')
  assert.equal(m.dims([21, 26]), '6.4 × 7.9 m')
  assert.equal(ft.price(1560000), '$1,560,000')
  assert.equal(ft.priceShort(1560000), '$1.56M')
  assert.equal(ft.beds(1), '1 bed')
  assert.equal(ft.beds(0), 'Studio')
  assert.equal(ft.baths(2), '2 baths')
  const euro = { ...p, property: { ...p.property, currency: 'EUR', locale: 'de-DE' } }
  assert.match(makeFormat(euro, 'm').price(1560000), /1\.560\.000\s€/)
})

test('the page says what its imagery is, and says it in the file\'s own words if given', () => {
  const p = load()
  assert.match(imageryLabel(p), /placeholder/)
  p.disclosure.imagery = 'ai-generated'
  assert.equal(imageryLabel(p), 'Concept demo, AI-generated imagery')
  p.disclosure.label = 'Fictional building. Renders by Studio X.'
  assert.equal(imageryLabel(p), 'Fictional building. Renders by Studio X.')
  assert.equal(fill('Tour of {unit}', { unit: '21A' }), 'Tour of 21A')
})

test('the slot list names hero, a cutaway per plate and a view per room, once each', () => {
  const slots = slotList(load())
  assert.equal(slots.filter((s) => s.kind === 'hero').length, 1)
  assert.equal(slots.filter((s) => s.kind === 'cutaway').length, 2)
  assert.equal(slots.filter((s) => s.kind === 'room').length, 12)
  assert.equal(new Set(slots.map((s) => s.path)).size, slots.length)
  const p = load()
  p.floors.find((f) => f.level === 21).cutaway = { image: 'img/floors/f21.svg', alt: 'Floor 21' }
  assert.ok(slotList(p).some((s) => s.id === 'floor-21'))
})

test('placeholders need no key: a bare folder gets every image, real files are never overwritten', () => {
  const dir = mkdtempSync(join(tmpdir(), 'explorer-'))
  const p = load()
  const out = generate(p, dir)
  assert.equal(out.filter((o) => o.action === 'written').length, slotList(p).length)
  for (const s of slotList(p)) {
    assert.ok(existsSync(join(dir, s.path)), s.path)
    assert.equal(slotState(dir, s), 'placeholder')
    const svg = readFileSync(join(dir, s.path), 'utf8')
    assert.match(svg, /<svg[^>]*viewBox/)
    assert.doesNotMatch(svg, /undefined|NaN/)
  }
  // a real render dropped over a placeholder is kept, even with --force
  const hero = slotList(p).find((s) => s.kind === 'hero')
  writeFileSync(join(dir, hero.path), '<svg xmlns="http://www.w3.org/2000/svg"/>')
  assert.equal(slotState(dir, hero), 'real')
  const again = generate(p, dir, { force: true })
  assert.equal(again.find((o) => o.id === 'hero').action, 'kept')
  assert.equal(again.find((o) => o.id === 'A-living').action, 'written')
  // a slot pointing at a .jpg that is not there is reported, not faked
  p.hero.image = 'img/hero.jpg'
  const jpg = generate(p, dir).find((o) => o.id === 'hero')
  assert.match(jpg.action, /needs a render/)
})

test('placeholders follow the client\'s palette: a different theme draws different images', () => {
  const a = mkdtempSync(join(tmpdir(), 'explorer-a-'))
  const b = mkdtempSync(join(tmpdir(), 'explorer-b-'))
  const p = load()
  generate(p, a)
  p.theme.palette.accent = '#3a7bd5'
  p.theme.placeholder = { sky: ['#101830', '#a0c0ff'], glass: '#88aacc', glow: '#ffffff' }
  generate(p, b)
  assert.notEqual(readFileSync(join(a, 'img/hero.svg'), 'utf8'), readFileSync(join(b, 'img/hero.svg'), 'utf8'))
  assert.notEqual(readFileSync(join(a, 'img/rooms/A-primary.svg'), 'utf8'), readFileSync(join(b, 'img/rooms/A-primary.svg'), 'utf8'))
})

test('the CLI: check passes the demo, and refuses AI wording while the images are placeholders', () => {
  const run = (...args) => execFileSync('node', [join(KIT, 'tools/explorer.mjs'), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  assert.match(run('check', '--strict'), /0 error/)
  const dir = mkdtempSync(join(tmpdir(), 'explorer-cli-'))
  cpSync(DIR, dir, { recursive: true })
  const p = JSON.parse(readFileSync(join(dir, 'property.json'), 'utf8'))
  p.disclosure.imagery = 'ai-generated'
  writeFileSync(join(dir, 'property.json'), JSON.stringify(p))
  assert.throws(() => run('check', '--data', join(dir, 'property.json')), (e) => /still placeholders/.test(e.stderr))
  mkdirSync(join(dir, 'x'), { recursive: true })
})

test('the assistant\'s facts come only from the file: every listed price and unit is in the data', () => {
  const p = load()
  const facts = explorerFacts(p)
  const ix = indexProperty(p)
  const open = [...ix.units.values()].filter((u) => u.status === 'available')
  for (const u of open) assert.ok(facts.includes(`${u.id}: ${u.name}, floor ${u.level}`) && facts.includes(makeFormat(p).price(u.price)), u.id)
  for (const u of [...ix.units.values()].filter((u) => u.status !== 'available')) assert.ok(!facts.includes(`- ${u.id}:`), `${u.id} must not be offered`)
  const prices = new Set([...facts.matchAll(/\$[\d,]+/g)].map((m) => m[0]))
  const known = new Set(open.map((u) => makeFormat(p).price(u.price)))
  for (const pr of prices) assert.ok(known.has(pr), `${pr} is not a price in the file`)
  assert.match(facts, /fictional building/)
  const site = getSite('calder')
  assert.equal(site.id, p.booking.site)
  assert.equal(site.facts, facts)
})

// ---- full-floor buildings: one residence per floor, the floor is the whole layout (Aurelle Tower)
import { isFullFloor, normalizeFullFloor } from '../public/explorer/model.mjs'
import { unitTour, defaultUnit } from '../public/explorer/walk/tower.mjs'
const FF_DIR = join(DIR, 'aurelle')
const loadFF = () => JSON.parse(readFileSync(join(FF_DIR, 'property.json'), 'utf8'))

test('the full-floor demo is valid, every file it names exists, and calling it full-floor is explicit', () => {
  const p = loadFF()
  assert.equal(isFullFloor(p), true)
  assert.equal(isFullFloor(load()), false)
  const { errors, warnings } = validate(p, { exists: (f) => existsSync(join(FF_DIR, f)) })
  assert.deepEqual(errors, [])
  assert.deepEqual(warnings, [])
  assert.equal(p.disclosure.concept, true)
  assert.match(p.disclosure.note, /fictional/)
  assert.match(imageryLabel(p), /fictional/)
})

test('a full-floor file is written without plates or units and resolves to one unit per floor', () => {
  const p = loadFF()
  assert.equal(p.plates, undefined)
  assert.ok(p.floors.every((f) => !f.units))
  const ix = indexProperty(p)
  const resFloors = p.floors.filter((f) => f.plan)
  assert.equal(ix.units.size, resFloors.length)
  for (const f of ix.floors) assert.ok((f.resolved ?? []).length <= 1, `floor ${f.level}`)
  const u = ix.units.get('21')
  assert.equal(u.level, 21)
  assert.equal(u.name, 'The Meridian Residence')
  assert.equal(u.beds, 4)
  assert.equal(u.area, 4100)
  assert.equal(u.fullFloor, true)
  assert.match(u.view, /South-east/)
  assert.equal(u.image, 'img/plates/B.webp')
  assert.deepEqual(u.rooms.filter((r) => r.hotspot).map((r) => r.id), ['living', 'kitchen', 'primary', 'bath'])
  for (const r of u.rooms.filter((r) => r.hotspot)) assert.ok(r.hotspot.x > 0 && r.hotspot.x < 100 && r.hotspot.y > 0 && r.hotspot.y < 100)
  // the view can differ floor by floor inside one type, and a floor can rename its residence
  assert.notEqual(ix.units.get('3').view, ix.units.get('14').view)
  assert.equal(ix.units.get('3').typeKey, ix.units.get('14').typeKey)
  assert.match(ix.units.get('24').name, /Crown Penthouse/)
  // what the hover card needs is on the unit: floor, name, size, view and price
  const open = [...ix.units.values()].find((x) => x.status === 'available')
  assert.ok(open.level && open.name && open.area && open.view && open.price > 0)
})

test('a file that is not full-floor passes through the normaliser untouched', () => {
  const p = load()
  assert.equal(normalizeFullFloor(p), p)
  assert.equal(indexProperty(p).units.get('21A').fullFloor, false)
})

test('the full-floor check catches the mistakes a swap makes', () => {
  const bad = (fn) => {
    const p = loadFF()
    fn(p)
    return validate(p).errors.join('\n')
  }
  assert.match(bad((p) => (p.floors.find((f) => f.plan).plan = 'Z')), /plan "Z" is not in types/)
  assert.match(bad((p) => (p.floors.find((f) => f.plan).units = [{ id: 'x', slot: 'R', status: 'sold' }])), /either "plan"/)
  assert.match(bad((p) => delete p.types.A.image), /needs its floor-plan cutaway/)
  assert.match(bad((p) => delete p.types.A.alt), /alt/)
  assert.match(bad((p) => delete p.floors.find((f) => f.plan && f.status === 'available').price), /needs a price/)
  assert.match(bad((p) => (p.floors.find((f) => f.plan).status = 'maybe')), /status must be/)
  assert.match(bad((p) => (p.floors.find((f) => f.level === 5).id = p.floors.find((f) => f.level === 6).id = 'dup')), /duplicate id/)
  assert.match(bad((p) => (p.types.A.rooms[0].rect = [0, 0, 200, 9])), /leaves the residence footprint/)
  assert.match(bad((p) => (p.floors.push({ level: 40, plate: 'A', units: [] }))), /one residence per floor|plate/)
})

test('full-floor assistant facts: one residence per floor, the view on each, no sold floor offered', () => {
  const p = loadFF()
  const facts = explorerFacts(p)
  const ix = indexProperty(p)
  const f = makeFormat(p)
  assert.match(facts, /whole floor/)
  assert.match(facts, /fictional building/)
  const open = [...ix.units.values()].filter((u) => u.status === 'available')
  assert.ok(open.length > 5)
  for (const u of open) assert.ok(facts.includes(`- ${u.id}: ${u.name}, floor ${u.level}`) && facts.includes(f.price(u.price)) && facts.includes(`faces ${u.view}`), u.id)
  for (const u of [...ix.units.values()].filter((u) => u.status !== 'available')) assert.ok(!facts.includes(`- ${u.id}:`), `${u.id} must not be offered`)
  const known = new Set(open.map((u) => f.price(u.price)))
  for (const pr of new Set([...facts.matchAll(/\$\d[\d,]*\d/g)].map((m) => m[0]))) assert.ok(known.has(pr), `${pr} is not a price in the file`)
  const site = getSite('aurelle')
  assert.equal(site.id, p.booking.site)
  assert.equal(site.facts, facts)
  assert.notEqual(getSite('calder').facts, facts)
})

test('a full-floor residence walks: its rooms in plan order, images beside the property file, back to the right floor', () => {
  const ix = indexProperty(loadFF())
  const t = unitTour(ix, '21', { backHref: '../index.html?p=aurelle', assetBase: '../aurelle' })
  assert.equal(t.id, 'aurelle-21')
  assert.deepEqual(t.nodes.map((n) => n.id), ['living', 'kitchen', 'primary', 'bath'])
  assert.ok(t.nodes.every((n) => n.image.startsWith('../aurelle/img/')))
  assert.ok(t.nodes.some((n) => n.image.endsWith('/rooms/B-kitchen.jpg')) && t.nodes.some((n) => n.image.endsWith('/rooms/primary.jpg')))
  assert.equal(t.back.href, '../index.html?p=aurelle#/u/21/{node}')
  assert.equal(t.nodes[0].links.forward, 'kitchen')
  const best = defaultUnit(ix)
  const open = [...ix.units.values()].filter((u) => u.status === 'available').sort((a, b) => a.price - b.price)
  assert.equal(best, open[0].id)
  assert.ok(ix.units.size >= 20 && [...ix.units.keys()].every((id) => unitTour(ix, id)))
})

test('a walked residence carries its price, view, exposure and amenities for the walk panel', () => {
  const ix = indexProperty(loadFF())
  const open = [...ix.units.values()].find((u) => u.status === 'available' && u.price)
  const c = unitTour(ix, open.id).card
  assert.match(c.price, /^\$[\d,]+$/)
  assert.ok(c.view && c.exposure && c.amenities.length >= 1)
  const sold = [...ix.units.values()].find((u) => u.status === 'sold')
  assert.equal(unitTour(ix, sold.id).card.price, '')
})

test('the full-floor demo draws its own look: placeholders, a stepped crown, and the CLI check passes strictly', () => {
  const p = loadFF()
  p.hero.image = 'img/hero.svg' // the demo's real hero is a render now; this test is about the placeholder drawing
  for (const t of Object.values(p.types)) t.image = t.image.replace(/\.(jpg|webp)$/, '.svg') // so are the plates
  p.types.B.rooms.find((r) => r.id === 'kitchen').image = 'img/rooms/B-kitchen.svg' // and the kitchen, a render now: this checks its drawing
  const dir = mkdtempSync(join(tmpdir(), 'explorer-ff-'))
  generate(p, dir)
  const hero = readFileSync(join(dir, 'img/hero.svg'), 'utf8')
  const calderDir = mkdtempSync(join(tmpdir(), 'explorer-calder-'))
  generate(load(), calderDir)
  assert.notEqual(hero, readFileSync(join(calderDir, 'img/hero.svg'), 'utf8'))
  const kitchen = readFileSync(join(dir, 'img/rooms/B-kitchen.svg'), 'utf8')
  assert.match(kitchen, /<svg[^>]*viewBox/)
  assert.doesNotMatch(kitchen, /undefined|NaN/)
  assert.doesNotMatch(readFileSync(join(dir, 'img/plates/P.svg'), 'utf8'), /undefined|NaN/)
  const run = (...args) => execFileSync('node', [join(KIT, 'tools/explorer.mjs'), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  assert.match(run('check', '--strict', '--data', join(FF_DIR, 'property.json')), /0 error/)
  assert.match(run('slots', '--data', join(FF_DIR, 'property.json'), '--out', join(dir, 'out')), /plate-B/)
})

test('buyer data: exposure, elevation from the floor height, and price per sq ft come from the file, in ft or m', () => {
  const p = loadFF()
  const ix = indexProperty(p)
  const u = ix.units.get('3')
  assert.deepEqual(u.exposure, ['East'])
  assert.equal(u.elevation, Math.round(p.property.baseElevationFt + 2 * p.property.floorHeightFt))
  assert.equal(u.ppsf, Math.round(u.price / u.area))
  assert.ok(ix.units.get('4').ppsf == null, 'a reserved floor with no price has no price per sq ft')
  const ft = makeFormat(p, 'ft')
  const m = makeFormat(p, 'm')
  assert.match(ft.elev(45), /^45′$/)
  assert.match(m.elev(45), /^14 m$/)
  assert.ok(m.ppsf(1000) !== ft.ppsf(1000), 'per m² is a different number from per sq ft')
  // a file without the optional fields still resolves, with nothing invented
  const bare = structuredClone(p)
  delete bare.property.baseElevationFt
  delete bare.property.floorHeightFt
  for (const t of Object.values(bare.types)) delete t.exposure
  const b = indexProperty(bare).units.get('3')
  assert.equal(b.elevation, null)
  assert.deepEqual(b.exposure, [])
  assert.deepEqual(validate(bare, { exists: () => true }).errors, [])
})

test('the check catches bad buyer data', () => {
  const p = loadFF()
  const bad = structuredClone(p)
  bad.property.baseElevationFt = 'high'
  bad.types.A.exposure = 'East'
  const { errors } = validate(bad, { exists: () => true })
  assert.ok(errors.some((e) => /baseElevationFt/.test(e)))
  assert.ok(errors.some((e) => /exposure/.test(e)))
})
