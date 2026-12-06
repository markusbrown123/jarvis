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
