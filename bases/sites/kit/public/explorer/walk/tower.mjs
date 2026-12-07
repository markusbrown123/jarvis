// A tower's residence as a walk tour: the rooms that have a view, in plan order, linked by which way the plan turns.
// Pure functions over the explorer's resolved property (model.mjs), so the page, the tool and the tests share them.
import { imageryLabel } from '../model.mjs'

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

/**
 * The walk tour for one residence. `ix` is indexProperty(raw). Rooms without an image are not stood in;
 * the route follows the order the plan lists the rooms that have one, and every link is written the way
 * the plan actually turns (a room east of the last one, then one south of that, is forward then right).
 * Clips come from `walk.clips[typeKey]["from>to"]` in the property file, paths relative to the explorer folder.
 */
export function unitTour(ix, unitId, { backHref = '../index.html' } = {}) {
  const u = ix.units.get(unitId)
  if (!u || !walkable(u)) return null
  const P = ix.p.property
  const stops = u.rooms.filter((r) => r.image)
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
    return { id: r.id, level: 'unit', name: r.name, image: `../${r.image}`, alt: r.alt ?? r.name, blurb: r.blurb ?? '', at: at(r), links, ...(ix.p.disclosure?.imagery === 'placeholder' ? { placeholder: true } : {}) }
  })
  const clips = {}
  for (const [key, path] of Object.entries(ix.p.walk?.clips?.[u.typeKey] ?? {})) clips[key] = `../${path}`
  const facts = `${u.beds === 0 ? 'Studio' : `${u.beds} bed`}, ${u.baths} bath, ${u.area.toLocaleString('en-US')} sq ft. ${ix.p.disclosure?.note ?? ''}`.trim()
  return {
    id: `${P.id}-${u.id}`,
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
    ...(Object.keys(clips).length ? { clips } : {}),
  }
}

/** The residence a bare tower tab opens: the cheapest one still available that can be walked, else any that can. */
export function defaultUnit(ix) {
  const all = [...ix.units.values()].filter(walkable)
  const open = all.filter((u) => u.status === 'available').sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
  return (open[0] ?? all[0])?.id ?? null
}
