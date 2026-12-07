// Walk mode: the tours file, the graph and the keys. node --test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildGraph, move, reachable, keyToDir, clipFor, validateTour } from '../public/explorer/walk/nav.mjs'

const tours = JSON.parse(readFileSync(fileURLToPath(new URL('../public/explorer/walk/tours.json', import.meta.url)), 'utf8')).tours
const clone = (id) => structuredClone(tours.find((t) => t.id === id))

test('both property tours are valid, labelled and fully reachable', () => {
  assert.deepEqual(tours.map((t) => t.id), ['ridge-rd', 'furman-st'])
  for (const t of tours) {
    const { errors, warnings } = validateTour(t)
    assert.deepEqual(errors, [], t.id)
    assert.deepEqual(warnings, [], t.id)
    assert.equal(reachable(buildGraph(t), t.start).size, t.nodes.length)
  }
})

test('every written link also walks back, and S always retraces the way you came', () => {
  const t = clone('ridge-rd')
  const g = buildGraph(t)
  assert.equal(move(g, 'exterior', 'forward'), 'entry')
  assert.equal(move(g, 'entry', 'back'), 'exterior')
  assert.equal(move(g, 'gallery', 'left'), 'study')
  assert.equal(move(g, 'study', 'right'), 'gallery')
  assert.equal(move(g, 'study', 'back'), 'gallery')
  assert.equal(move(g, 'powder', 'back'), 'gallery')
  assert.equal(move(g, 'billiard', 'forward'), null)
  assert.equal(move(g, 'exterior', 'back'), null)
})

test('a reverse link never overwrites one the data wrote', () => {
  const t = clone('ridge-rd')
  t.nodes.find((n) => n.id === 'entry').links.back = 'hall'
  assert.equal(move(buildGraph(t), 'entry', 'back'), 'hall')
})

test('the keys: arrows and WASD map to the four directions, nothing else does', () => {
  const m = { ArrowUp: 'forward', w: 'forward', W: 'forward', ArrowDown: 'back', s: 'back', ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right' }
  for (const [k, d] of Object.entries(m)) assert.equal(keyToDir(k), d, k)
  for (const k of ['q', 'Enter', ' ', 'v', 'm', 'Tab']) assert.equal(keyToDir(k), null, k)
})

test('clips are one-way and only for links the data wrote', () => {
  const t = clone('ridge-rd')
  assert.equal(clipFor(t, 'exterior', 'entry'), 'media/ridge-rd/t-01.mp4')
  assert.equal(clipFor(t, 'entry', 'exterior'), null)
  t.clips['entry>billiard'] = 'media/ridge-rd/x.mp4'
  assert.match(validateTour(t).errors.join('\n'), /no matching link/)
})

test('the check catches the mistakes a data edit makes', () => {
  const bad = (fn, re) => {
    const t = clone('ridge-rd')
    fn(t)
    assert.match(validateTour(t).errors.join('\n'), re)
  }
  bad((t) => (t.nodes[1].id = 'exterior'), /duplicate node id/)
  bad((t) => (t.nodes[0].links.forward = 'nowhere'), /unknown node/)
  bad((t) => (t.nodes[0].links.up = 'entry'), /not a direction/)
  bad((t) => (t.start = 'nowhere'), /start/)
  bad((t) => (t.nodes[2].level = 'attic'), /unknown level/)
  bad((t) => (t.nodes[0].image = '/etc/passwd'), /inside the walk folder/)
  bad((t) => (t.nodes[0].image = 'media/../../x.jpg'), /inside the walk folder/)
  bad((t) => delete t.nodes[0].alt, /alt are required/)
  bad((t) => (t.levels[1].entry = 'exterior'), /entry/)
  bad((t) => { t.nodes[1].links = {}; t.clips = {} }, /cannot be reached/)
})

test('a tour with no disclosure label is warned about', () => {
  const t = clone('furman-st')
  delete t.disclosure
  assert.match(validateTour(t).warnings.join('\n'), /disclosure/)
})

// ---- tower: floor, residence, rooms, then walk
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync as readF } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { indexProperty } from '../public/explorer/model.mjs'
import { unitTour, walkable, turn, defaultUnit } from '../public/explorer/walk/tower.mjs'
import { clipSource, scaffoldTour } from '../tools/walk-lib.mjs'

const calder = JSON.parse(readFileSync(fileURLToPath(new URL('../public/explorer/property.json', import.meta.url)), 'utf8'))
const ix = () => indexProperty(structuredClone(calder))

test('turn: east then south is a right turn, east then north a left, and so on', () => {
  assert.equal(turn([1, 0], [1, 0]), 'forward')
  assert.equal(turn([1, 0], [0, 1]), 'right')
  assert.equal(turn([1, 0], [0, -1]), 'left')
  assert.equal(turn([1, 0], [-1, 0]), 'back')
  assert.equal(turn([0, 1], [-1, 0]), 'right')
})

test('every walkable Calder residence makes a valid, labelled tour that reaches every room', () => {
  const x = ix()
  let n = 0
  for (const u of x.units.values()) {
    if (!walkable(u)) continue
    const t = unitTour(x, u.id)
    const { errors } = validateTour(t)
    assert.deepEqual(errors, [], u.id)
    assert.equal(t.id, `calder-${u.id}`)
    assert.equal(reachable(buildGraph(t), t.start).size, t.nodes.length)
    assert.ok(t.disclosure.label.length > 0)
    assert.match(t.back.href, /#\/u\/.+\/\{node\}$/)
    n++
  }
  assert.equal(n, x.units.size)
})

test('Residence A walks living, primary bedroom, bath: east then south of the bedroom is a right turn', () => {
  const t = unitTour(ix(), '21A')
  assert.deepEqual(t.nodes.map((n) => n.id), ['living', 'primary', 'bath'])
  const g = buildGraph(t)
  assert.equal(move(g, 'living', 'forward'), 'primary')
  assert.equal(move(g, 'primary', 'right'), 'bath')
  assert.equal(move(g, 'bath', 'back'), 'primary')
  assert.equal(t.nodes[0].image, '../img/rooms/A-living.svg')
  assert.equal(t.nodes[0].placeholder, true)
  assert.match(t.place, /Floor 21/)
})

test('rooms without a view are not stood in, and a unit with fewer than two views has no walk', () => {
  const x = ix()
  assert.ok(x.units.get('21A').rooms.length > 3)
  const raw = structuredClone(calder)
  for (const r of raw.types.A.rooms) if (r.id !== 'living') delete r.image
  const y = indexProperty(raw)
  assert.equal(unitTour(y, '21A'), null)
  assert.equal(unitTour(y, 'nope'), null)
})

test('clips named in the property file carry over, under the walk folder', () => {
  const raw = structuredClone(calder)
  raw.walk = { clips: { A: { 'living>primary': 'walk/media/calder/A-1.mp4' } } }
  const t = unitTour(indexProperty(raw), '21A')
  assert.deepEqual(t.clips, { 'living>primary': '../walk/media/calder/A-1.mp4' })
  assert.deepEqual(validateTour(t).errors, [])
  assert.equal(clipFor(t, 'living', 'primary'), '../walk/media/calder/A-1.mp4')
})

test('the tower tab opens the cheapest residence still on sale that can be walked', () => {
  const x = ix()
  const id = defaultUnit(x)
  const u = x.units.get(id)
  assert.equal(u.status, 'available')
  for (const o of x.units.values()) if (o.status === 'available' && walkable(o)) assert.ok(u.price <= o.price)
})

test('clipSource prefers the Kling clip, falls back to the draft, else nothing', () => {
  const dirs = { kling: '/k', work: '/w' }
  const has = (set) => (p) => set.includes(p)
  assert.deepEqual(clipSource('03', dirs, has(['/k/t-03.mp4', '/w/draft-t-03.mp4'])), { from: '/k/t-03.mp4', kind: 'kling' })
  assert.deepEqual(clipSource('03', dirs, has(['/w/draft-t-03.mp4'])), { from: '/w/draft-t-03.mp4', kind: 'draft' })
  assert.equal(clipSource('03', dirs, has([])), null)
})

test('scaffoldTour turns arrived photos into a valid walk that still says its rooms need naming', () => {
  const furman = clone('furman-st')
  const t = scaffoldTour(furman, ['photo-10.jpg', 'photo-2.jpg', 'notes.txt', 'photo-1.jpg'])
  assert.deepEqual(t.nodes.map((n) => n.image), ['media/furman-st/photo-1.jpg', 'media/furman-st/photo-2.jpg', 'media/furman-st/photo-10.jpg'])
  const { errors, warnings } = validateTour(t)
  assert.deepEqual(errors, [])
  assert.match(warnings.join('\n'), /placeholder names/)
  assert.equal(t.id, 'furman-st')
  assert.equal(scaffoldTour(furman, []), null)
  assert.equal(t.nodes.some((n) => n.placeholder), false)
})

test('scaffoldTour makes one room per photo when a webp original sits beside its jpg', () => {
  const t = scaffoldTour(clone('furman-st'), ['p02.webp', 'p01.jpg', 'p01.webp', 'p02.jpg', 'p03.webp'])
  assert.deepEqual(t.nodes.map((n) => n.image), ['media/furman-st/p01.jpg', 'media/furman-st/p02.jpg', 'media/furman-st/p03.webp'])
})

test('walk.mjs scaffold rewrites only the named tour and leaves the file alone when no photos arrived', () => {
  const dir = mkdtempSync(join(tmpdir(), 'walk-'))
  const data = join(dir, 'tours.json')
  copyFileSync(fileURLToPath(new URL('../public/explorer/walk/tours.json', import.meta.url)), data)
  const inbox = join(dir, 'inbox')
  mkdirSync(join(inbox, 'furman-st'), { recursive: true })
  const run = () => execFileSync('node', [fileURLToPath(new URL('../tools/walk.mjs', import.meta.url)), 'scaffold', 'furman-st', '--data', data, '--inbox', inbox], { encoding: 'utf8' })
  const before = readF(data, 'utf8')
  assert.match(run(), /nothing changed/)
  assert.equal(readF(data, 'utf8'), before)
  writeFileSync(join(inbox, 'furman-st', 'photo-1.jpg'), 'x')
  writeFileSync(join(inbox, 'furman-st', 'photo-2.jpg'), 'x')
  assert.match(run(), /2 rooms/)
  const after = JSON.parse(readF(data, 'utf8'))
  assert.equal(after.tours.find((t) => t.id === 'furman-st').nodes.length, 2)
  assert.equal(after.tours.find((t) => t.id === 'ridge-rd').nodes.length, 11)
  assert.deepEqual(after.towers, JSON.parse(before).towers)
})

import { klingNote } from '../tools/walk-lib.mjs'

test('klingNote names Kling once real clips are staged, and says how many when it is a mix', () => {
  const draft = "Built from photos. The video transitions are free draft crossfades, not Kling clips."
  assert.match(klingNote(draft, 10, 10), /are Kling start\/end-frame clips/)
  assert.doesNotMatch(klingNote(draft, 10, 10), /free draft/)
  const mix = klingNote(draft, 3, 10)
  assert.match(mix, /3 of 10 video transitions are Kling/)
  assert.match(klingNote(mix, 10, 10), /are Kling start\/end-frame clips/)
  assert.doesNotMatch(klingNote(mix, 10, 10), /3 of 10/)
  assert.equal(klingNote(draft, 0, 10), draft)
})

test('stage copies Kling clips over drafts and rewrites the disclosure note', () => {
  const d = mkdtempSync(join(tmpdir(), 'walkstage-'))
  const inbox = join(d, 'Inbox/ridge-rd')
  mkdirSync(join(inbox, 'walkthrough/work'), { recursive: true })
  const kling = join(d, 'kling')
  mkdirSync(kling)
  const src = JSON.parse(readF(fileURLToPath(new URL('../public/explorer/walk/tours.json', import.meta.url)), 'utf8'))
  const t = src.tours.find((x) => x.id === 'ridge-rd')
  const clips = Object.values(t.clips)
  writeFileSync(join(d, 'tours.json'), JSON.stringify({ tours: [t] }))
  for (const c of clips) writeFileSync(join(inbox, 'walkthrough/work', `draft-t-${c.match(/t-(\d+)/)[1]}.mp4`), 'draft')
  writeFileSync(join(kling, `t-${clips[0].match(/t-(\d+)/)[1]}.mp4`), 'kling')
  const out = execFileSync('node', [fileURLToPath(new URL('../tools/walk.mjs', import.meta.url)), 'stage', '--data', join(d, 'tours.json'), '--inbox', join(d, 'Inbox'), '--kling', kling, '--control', join(d, 'no-control')], { encoding: 'utf8' })
  assert.match(out, new RegExp(`1 Kling, ${clips.length - 1} free draft`))
  assert.equal(readF(join(d, clips[0]), 'utf8'), 'kling')
  assert.equal(readF(join(d, clips[1]), 'utf8'), 'draft')
  const after = JSON.parse(readF(join(d, 'tours.json'), 'utf8')).tours[0]
  assert.match(after.disclosure.note, new RegExp(`1 of ${clips.length} video transitions are Kling`))
})

import { chainPlan, draftNote } from '../tools/walk-lib.mjs'

test('chainPlan chains each room\'s forward link, cuts between chains, and names clips by the start still\'s position', () => {
  const n = (id, forward, extra = {}) => ({ id, name: id.toUpperCase(), image: `media/x/${id}.jpg`, links: forward ? { forward, left: 'z' } : { left: 'z' }, ...extra })
  const tour = { id: 'x', nodes: [n('a', 'b'), n('b', 'c'), n('c'), n('d', 'e'), n('e'), n('z')] }
  const { shots, clips } = chainPlan(tour)
  assert.deepEqual(shots.map((s) => s.file), ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg'])
  assert.deepEqual(shots.map((s) => !!s.cut_before), [false, false, false, true, false])
  assert.deepEqual(clips, { 'a>b': 'media/x/t-01.mp4', 'b>c': 'media/x/t-02.mp4', 'd>e': 'media/x/t-04.mp4' })
})

test('chainPlan ends a chain at a room another chain already reached, and ignores lone rooms', () => {
  const n = (id, forward) => ({ id, name: id, image: `media/x/${id}.jpg`, links: forward ? { forward } : {} })
  const { shots, clips } = chainPlan({ id: 'x', nodes: [n('a', 'c'), n('b', 'c'), n('c'), n('lone')] })
  assert.deepEqual(shots.map((s) => s.file), ['a.jpg', 'c.jpg', 'b.jpg', 'c.jpg'])
  assert.deepEqual(Object.keys(clips), ['a>c', 'b>c'])
})

test('draftNote swaps "no transition clips" for the draft sentence only when drafts exist', () => {
  const note = 'Built from photos. No transition clips yet, so rooms change with a plain cut.'
  assert.match(draftNote(note, 10), /free draft crossfades, not Kling clips/)
  assert.equal(draftNote(note, 0), note)
  assert.equal(draftNote('Something else.', 5), 'Something else.')
})

test('clipSource uses the free crossfade control when there is no Kling clip and no inbox draft', () => {
  const has = (l) => (p) => l.includes(p)
  assert.deepEqual(clipSource('01', { kling: '/k', control: '/c', work: '/w' }, has(['/c/t-01.mp4'])), { from: '/c/t-01.mp4', kind: 'draft' })
  assert.equal(clipSource('01', { kling: '/k', control: '/c', work: '/w' }, has(['/k/t-01.mp4', '/c/t-01.mp4'])).kind, 'kling')
})
