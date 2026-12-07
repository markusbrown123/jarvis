// The room graph behind the walk: both listings, every tower residence, the move audit and the plan data. node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { indexGraph, describe, classifyMove, validateGraph, auditMoves, levelPlan, bestView, KINDS } from '../public/explorer/walk/rooms.mjs'
import { indexProperty } from '../public/explorer/model.mjs'
import { unitTour, unitGraph, sharedWall, walkable } from '../public/explorer/walk/tower.mjs'

const at = (p) => fileURLToPath(new URL(p, import.meta.url))
const walk = JSON.parse(readFileSync(at('../public/explorer/walk/tours.json'), 'utf8'))
const tour = (id) => walk.tours.find((t) => t.id === id)
const graph = (id) => JSON.parse(readFileSync(at(`../public/explorer/walk/${tour(id).layout}`), 'utf8'))
const ix = (id) => indexGraph(graph(id))

test('both listings have a valid room graph; every photo belongs to exactly one room', () => {
  for (const t of walk.tours) {
    const { errors, warnings } = validateGraph(graph(t.id), t)
    assert.deepEqual(errors, [], t.id)
    if (t.id === 'furman-st') assert.deepEqual(warnings, [])
    else assert.deepEqual(warnings, ['foyer to powder is a guess (no photo or plan shows it)'])
    const views = graph(t.id).rooms.flatMap((r) => r.views.map((v) => v.node))
    assert.deepEqual([...views].sort(), t.nodes.map((n) => n.id).sort(), `${t.id}: views cover the tour's nodes exactly`)
  }
})

test('each room says what it is, which way is best, and every unseen room is honest about it', () => {
  for (const id of ['ridge-rd', 'furman-st']) {
    for (const r of graph(id).rooms) {
      assert.ok(KINDS.includes(r.kind), `${id}/${r.id}`)
      for (const v of r.views) assert.ok(v.facing.length > 8, `${id}/${v.node} needs a facing`)
      if (!r.views.length) assert.ok(!r.pin || id === 'furman-st')
    }
  }
  const f = ix('furman-st')
  assert.equal(bestView(f.byId.get('master')).node, 'primary')
  assert.match(bestView(f.byId.get('master')).facing, /river/)
  assert.equal(bestView(f.byId.get('master-bath')).node, 'primary-bath')
  assert.equal(f.byId.get('den').confidence, 'low', 'the den match is flagged as unsure')
})

test('Furman sizes are the floor plan\'s own and every plan pin is inside its crop', () => {
  const g = graph('furman-st')
  assert.equal(g.rooms.find((r) => r.id === 'kitchen').size.label, `16' 0" x 16' 9"`)
  assert.equal(g.rooms.find((r) => r.id === 'roof').size.label, `32' 0" x 62' 6"`)
  for (const [lid, l] of Object.entries(g.levels)) {
    if (!l.plan) continue
    const [cx, cy, cw, ch] = l.plan.crop
    for (const r of g.rooms.filter((x) => x.level === lid && x.pin)) {
      assert.ok(r.pin[0] >= cx && r.pin[0] <= cx + cw && r.pin[1] >= cy && r.pin[1] <= cy + ch, `${lid}/${r.id}`)
    }
  }
})

test('the move audit reproduces what watching the Ridge Rd clips showed', () => {
  const a = Object.fromEntries(auditMoves(ix('ridge-rd'), tour('ridge-rd')).filter((m) => m.source === 'clip').map((m) => [`${m.from}>${m.to}`, m.type]))
  assert.deepEqual(a, {
    'exterior>entry': 'through',
    'entry>hall': 'reframe',
    'hall>gallery': 'reframe',
    'gallery>study': 'through',
    'study>study-b': 'reframe',
    'family>fireplace': 'reframe',
    'fireplace>sitting': 'through',
    'sitting>billiard': 'cut',
  })
})

test('the move audit flags the Furman clips that would dissolve through a wall, and passes through an unphotographed foyer', () => {
  const rows = auditMoves(ix('furman-st'), tour('furman-st')).filter((m) => m.source === 'clip')
  const cuts = rows.filter((m) => m.type === 'cut').map((m) => `${m.from}>${m.to}`)
  assert.deepEqual(cuts, ['living>primary', 'bedroom>bath', 'gym-2>playroom'])
  const e = rows.find((m) => m.from === 'exterior')
  assert.equal(e.type, 'through')
  assert.deepEqual(e.via, ['Foyer'])
  assert.equal(e.evidence, 'inferred', 'a route is only as sure as its weakest opening')
})

test('an outdoor room is not a way through: the sitting room and the billiard room only meet across the lawn', () => {
  assert.equal(classifyMove(ix('ridge-rd'), 'sitting', 'billiard').type, 'cut')
  assert.equal(classifyMove(ix('ridge-rd'), 'exterior', 'nope').type, 'unknown')
})

test('describe gives the walk what to show: kind, facing, best view and the doors out', () => {
  const d = describe(ix('furman-st'), 'kitchen-living')
  assert.equal(d.room.id, 'breakfast-living')
  assert.equal(d.isBest, true)
  assert.deepEqual(d.links.map((l) => l.room).sort(), ['kitchen', 'terrace'])
  assert.equal(d.links.find((l) => l.room === 'terrace').node, 'terrace')
  const tub = describe(ix('furman-st'), 'tub')
  assert.equal(tub.isBest, false)
  assert.equal(tub.bestNode, 'primary-bath')
  const foyerLinks = describe(ix('ridge-rd'), 'hall').links
  assert.ok(foyerLinks.some((l) => l.name === 'Dining room' && l.node === null), 'a room with no photo is listed, with no node to go to')
})

test('plan data: Furman draws its own floor plan with pins on the rooms that have photos; Ridge Rd falls back to a schematic', () => {
  const p = levelPlan(ix('furman-st'), 'entry')
  assert.equal(p.kind, 'image')
  assert.equal(p.real, true)
  assert.deepEqual(p.pins.map((q) => q.room).sort(), ['breakfast-living', 'dining', 'kitchen', 'terrace'])
  assert.deepEqual(p.noPhoto.sort(), ['Foyer', 'Powder room'])
  for (const q of p.pins) assert.ok(q.x > 0 && q.x < 100 && q.y > 0 && q.y < 100)
  assert.ok(p.aspect > 0.4 && p.aspect < 0.7)
  assert.equal(levelPlan(ix('furman-st'), 'amenities'), null)
  const s = levelPlan(ix('ridge-rd'), 'main')
  assert.equal(s.kind, 'schematic')
  assert.equal(s.flipY, true)
  assert.match(s.label, /not to scale/)
  assert.ok(s.rooms.find((r) => r.room === 'dining' && r.node === null))
})

test('sharedWall: touching along at least 2 ft', () => {
  assert.equal(sharedWall([0, 0, 10, 10], [10, 0, 10, 10]), true)
  assert.equal(sharedWall([0, 0, 10, 10], [10, 9, 10, 10]), false, 'a 1 ft overlap is a corner, not a wall')
  assert.equal(sharedWall([0, 0, 10, 10], [11, 0, 10, 10]), false)
  assert.equal(sharedWall([0, 0, 10, 10], [0, 10, 5, 4]), true)
})

test('every walkable Calder residence gets a valid graph, built from its plan, and a Book a Call on its tour', () => {
  const raw = JSON.parse(readFileSync(at('../public/explorer/property.json'), 'utf8'))
  const p = indexProperty(raw)
  let n = 0
  for (const u of p.units.values()) {
    if (!walkable(u)) continue
    const t = unitTour(p, u.id)
    const { errors } = validateGraph(t.graph, t)
    assert.deepEqual(errors, [], u.id)
    assert.ok(t.graph.connections.length > 0, `${u.id} has rooms that touch`)
    assert.equal(t.booking.site, 'calder')
    assert.equal(t.booking.label, 'Book a Call')
    assert.match(t.booking.note, new RegExp(`${u.id}`))
    assert.match(t.booking.note, /\{room\}/)
    assert.match(t.booking.question, /private tour/)
    assert.equal(levelPlan(indexGraph(t.graph), 'unit').kind, 'schematic')
    n++
  }
  assert.equal(n, 74)
  const g = unitGraph([...p.units.values()][0], 'x')
  assert.ok(g.rooms.every((r) => r.size.label.endsWith(' ft')))
})

test('the tours file carries a booking for the listings, and the rooms command runs free', () => {
  assert.equal(walk.booking.site, 'walkthroughs')
  assert.match(walk.booking.note, /\{room\}/)
  const out = execFileSync('node', [at('../tools/walk.mjs'), 'rooms', 'furman-st'], { encoding: 'utf8' })
  assert.match(out, /3 across a wall/)
  assert.match(out, /18\.75 credits/)
})
