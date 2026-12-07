// A tower's residence as a walk tour: the rooms that have a view, in plan order, linked by which way the plan turns.
// Pure functions over the explorer's resolved property (model.mjs), so the page, the tool and the tests share them.
import { imageryLabel, fill, makeFormat } from '../model.mjs'

const KIND = { living: 'living', bed: 'bedroom', bath: 'bath', laundry: 'other', other: 'other' }

const centre = (r) => [r.rect[0] + r.rect[2] / 2, r.rect[1] + r.rect[3] / 2]

/** A unit can be walked when at least two of its rooms have a view to stand in. */
export const walkable = (unit) => unit.rooms.filter((r) => r.image).length >= 2

/** Which way the next room lies, seen from the way you are already facing (plan y runs down the page). */
export function turn(heading, delta) {
  const dot = heading[0] * delta[0] + heading[1] * delta[1]
  const cos = dot / (Math.hypot(...heading) * Math.hypot(...delta) || 1)
  if (cos >= 0.5) return 'forward'
  if (cos <= -0.5) return 'back'
  return heading[0] * delta[1] - heading[1] * delta[0] > 0 ? 'right' : 'left'
}

/** Two plan rectangles [x, y, w, d] share a wall when an edge of one lies along an edge of the other for at least 2 ft. */
export function sharedWall(a, b) {
  const lap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0)
  const touchX = Math.abs(a[0] + a[2] - b[0]) < 0.01 || Math.abs(b[0] + b[2] - a[0]) < 0.01
  const touchY = Math.abs(a[1] + a[3] - b[1]) < 0.01 || Math.abs(b[1] + b[3] - a[1]) < 0.01
  return (touchX && lap(a[1], a[1] + a[3], b[1], b[1] + b[3]) >= 2) || (touchY && lap(a[0], a[0] + a[2], b[0], b[0] + b[2]) >= 2)
}

/**
 * A residence's room graph, in the same shape as a listing's (rooms.mjs): every room in the plan with its kind and rectangle,
 * and a connection wherever two rooms share a wall. The plan does not draw doors, so the evidence is the plan and the way is "adjacent".
 */
export function unitGraph(u, tourId) {
  const rooms = u.rooms.map((r) => ({
    id: r.id,
    name: r.name,
    kind: KIND[r.kind] ?? 'other',
    level: 'unit',
    rect: r.rect,
    size: { label: `${r.rect[2]} × ${r.rect[3]} ft`, ft: r.rect.slice(2), from: 'plan' },
    views: r.image ? [{ node: r.id, best: true, ...(r.kind === 'living' && u.view ? { facing: `toward the ${String(u.view).toLowerCase()}` } : {}) }] : [],
  }))
  const connections = []
  for (let i = 0; i < u.rooms.length; i++)
    for (let j = i + 1; j < u.rooms.length; j++)
      if (sharedWall(u.rooms[i].rect, u.rooms[j].rect)) connections.push({ a: u.rooms[i].id, b: u.rooms[j].id, via: 'adjacent', evidence: 'plan', note: 'They share a wall in the plan; the plan does not draw the door.' })
  return { schema: 'roomgraph/1', tour: tourId, source: { note: 'Built from the residence plan in the property file.' }, schematicLabel: 'Schematic of the plan, to scale in feet', levels: {}, rooms, connections }
}

/**
 * The walk tour for one residence. `ix` is indexProperty(raw). Rooms without an image are not stood in;
 * the route follows the order the plan lists the rooms that have one, and every link is written the way
 * the plan actually turns (a room east of the last one, then one south of that, is forward then right).
 * Clips come from `walk.clips[typeKey]["from>to"]` in the property file, paths relative to the property file's folder (`assetBase` is that folder as seen from walk/).
 */
export function unitTour(ix, unitId, { backHref = '../index.html', assetBase = '..' } = {}) {
  const u = ix.units.get(unitId)
  if (!u || !walkable(u)) return null
  const P = ix.p.property
  const stops = u.rooms.filter((r) => r.image)
  const bookVars = { name: P.name, residence: u.name, level: u.level, unit: u.id }
  const [fw, fd] = [Math.max(...u.rooms.map((r) => r.rect[0] + r.rect[2])), Math.max(...u.rooms.map((r) => r.rect[1] + r.rect[3]))]
  const s = 76 / Math.max(fw, fd)
  const at = (r) => {
    const [cx, cy] = centre(r)
    return [+(50 + (cx - fw / 2) * s).toFixed(1), +(50 + (cy - fd / 2) * s).toFixed(1)]
  }
  let heading = null
  const nodes = stops.map((r, i) => {
    const next = stops[i + 1]
    const links = {}
    if (next) {
      const [a, b] = [centre(r), centre(next)]
      const delta = [b[0] - a[0], b[1] - a[1]]
      heading ??= delta
      links[turn(heading, delta)] = next.id
      heading = delta
    }
    return { id: r.id, level: 'unit', name: r.name, image: `${assetBase}/${r.image}`, alt: r.alt ?? r.name, blurb: r.blurb ?? '', at: at(r), links, ...(ix.p.disclosure?.imagery === 'placeholder' ? { placeholder: true } : {}) }
  })
  const clips = {}
  for (const [key, path] of Object.entries(ix.p.walk?.clips?.[u.typeKey] ?? {})) clips[key] = `${assetBase}/${path}`
  const facts = `${u.beds === 0 ? 'Studio' : `${u.beds} bed`}, ${u.baths} bath, ${u.area.toLocaleString('en-US')} sq ft. ${ix.p.disclosure?.note ?? ''}`.trim()
  const fmt = makeFormat(ix.p, P.units === 'm' ? 'm' : 'ft')
  const card = {
    status: fmt.status(u.status),
    price: u.price != null ? fmt.price(u.price) : '',
    size: [u.beds === 0 ? 'Studio' : fmt.beds(u.beds), fmt.baths(u.baths), fmt.area(u.area)].join(' · '),
    view: u.view ?? '',
    exposure: (u.exposure ?? []).join(' · '),
    elevation: u.elevation != null ? fmt.elev(u.elevation) : '',
    ppsf: u.ppsf != null ? `${fmt.ppsf(u.ppsf)} / ${P.units === 'm' ? 'm²' : 'sq ft'}` : '',
    amenities: (ix.p.amenities ?? []).slice(0, 5).map((a) => a.name),
  }
  return {
    id: `${P.id}-${u.id}`,
    card,
    towerId: P.id,
    unitId: u.id,
    name: P.name,
    short: P.name,
    place: `Floor ${u.level} · ${u.name}, unit ${u.id}`,
    facts,
    disclosure: { label: imageryLabel(ix.p), note: ix.p.disclosure?.note ?? '' },
    levelsLabel: 'Residence',
    levels: [{ id: 'unit', name: u.name, blurb: `Floor ${u.level}, unit ${u.id}. The rooms the plan has a view of.`, entry: nodes[0].id }],
    back: { href: `${backHref}#/u/${u.id}/{node}`, label: 'Back to the floor plan' },
    start: nodes[0].id,
    nodes,
    graph: unitGraph(u, `${P.id}-${u.id}`),
    booking: {
      site: ix.p.booking?.site,
      kit: (ix.p.booking?.kit ?? '').replace(/\/$/, ''),
      label: ix.p.copy.book,
      question: fill(ix.p.copy.tourQuestion, bookVars),
      note: `${fill(ix.p.copy.bookNote, bookVars)} Looking at: {room}.`,
    },
    ...(Object.keys(clips).length ? { clips } : {}),
  }
}

/** The residence a bare tower tab opens: the cheapest one still available that can be walked, else any that can. */
export function defaultUnit(ix) {
  const all = [...ix.units.values()].filter(walkable)
  const open = all.filter((u) => u.status === 'available').sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
  return (open[0] ?? all[0])?.id ?? null
}
