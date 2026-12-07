// The room graph behind a walk: what each room is, which rooms touch, where to stand and look.
// Pure functions, shared by the page, tools/walk.mjs and the tests. Data lives in rooms/<tour>.rooms.json
// (schema roomgraph/1) for the listings, and is built from a tower's plan by tower.mjs.

export const KINDS = ['outdoor', 'entry', 'hall', 'living', 'dining', 'kitchen', 'bedroom', 'bath', 'study', 'games', 'terrace', 'amenity', 'other']
export const KIND_LABEL = { outdoor: 'Outdoors', entry: 'Entry', hall: 'Hall', living: 'Living', dining: 'Dining', kitchen: 'Kitchen', bedroom: 'Bedroom', bath: 'Bath', study: 'Study', games: 'Games room', terrace: 'Terrace', amenity: 'Amenity', other: 'Room' }
export const VIAS = ['door', 'arch', 'open', 'opening', 'french-door', 'glass-door', 'stair', 'adjacent']
export const EVIDENCE = ['seen', 'plan', 'inferred', 'guess']
export const EVIDENCE_LABEL = { seen: 'seen in a photo', plan: 'on the floor plan', inferred: 'inferred', guess: 'a guess' }
const RANK = { guess: 0, inferred: 1, plan: 2, seen: 3 }
const weaker = (a, b) => (a == null || RANK[b] < RANK[a] ? b : a)

export function indexGraph(g) {
  const byId = new Map(g.rooms.map((r) => [r.id, r]))
  const byNode = new Map()
  for (const r of g.rooms) for (const v of r.views ?? []) byNode.set(v.node, { room: r, view: v })
  const adj = new Map(g.rooms.map((r) => [r.id, []]))
  for (const c of g.connections ?? []) {
    adj.get(c.a)?.push({ to: c.b, via: c.via, evidence: c.evidence, note: c.note })
    adj.get(c.b)?.push({ to: c.a, via: c.via, evidence: c.evidence, note: c.note })
  }
  return { g, byId, byNode, adj }
}

/** The view to stand in for a room: its best one, else its first. */
export const bestView = (room) => room.views?.find((v) => v.best) ?? room.views?.[0] ?? null

/** Everything the walk shows about the room a view node belongs to. */
export function describe(ix, nodeId) {
  const hit = ix.byNode.get(nodeId)
  if (!hit) return null
  const { room, view } = hit
  const best = bestView(room)
  const links = (ix.adj.get(room.id) ?? []).map((a) => {
    const to = ix.byId.get(a.to)
    const target = bestView(to)
    return { room: to.id, name: to.name, kind: to.kind, via: a.via, evidence: a.evidence, note: a.note, node: target?.node ?? null }
  })
  return { room, view, isBest: best === view, bestNode: best?.node ?? null, facing: view.facing, links }
}

/**
 * Can the camera go from one room to the next? Same room is a reframe; a direct connection, or one that passes only through
 * indoor rooms with no photo (a foyer nobody photographed), is a move through; anything else is a cut: a clip there would
 * dissolve through a wall.
 */
export function classifyMove(ix, fromNode, toNode) {
  const a = ix.byNode.get(fromNode)?.room
  const b = ix.byNode.get(toNode)?.room
  if (!a || !b) return { type: 'unknown' }
  if (a.id === b.id) return { type: 'reframe' }
  const seen = new Map([[a.id, { via: [], ev: null }]])
  const queue = [a.id]
  while (queue.length) {
    const id = queue.shift()
    const here = seen.get(id)
    for (const n of ix.adj.get(id) ?? []) {
      if (seen.has(n.to)) continue
      const to = ix.byId.get(n.to)
      const ev = weaker(here.ev, n.evidence)
      if (to.id === b.id) return { type: 'through', via: here.via, evidence: ev }
      if (to.kind !== 'outdoor' && !(to.views?.length > 0)) {
        seen.set(to.id, { via: [...here.via, to.name], ev })
        queue.push(to.id)
      }
    }
  }
  return { type: 'cut' }
}

/** Check a graph against its tour. */
export function validateGraph(g, tour) {
  const errors = []
  const warnings = []
  if (g?.schema !== 'roomgraph/1') errors.push('schema must be roomgraph/1')
  if (g?.tour !== tour.id) errors.push(`graph is for "${g?.tour}", tour is "${tour.id}"`)
  const ids = new Set()
  const nodeIds = new Set(tour.nodes.map((n) => n.id))
  const levelIds = new Set(tour.levels.map((l) => l.id))
  const claimed = new Map()
  for (const r of g.rooms ?? []) {
    if (!r.id || ids.has(r.id)) errors.push(`duplicate or missing room id "${r.id}"`)
    ids.add(r.id)
    if (!KINDS.includes(r.kind)) errors.push(`${r.id}: kind "${r.kind}" is not one of ${KINDS.join(', ')}`)
    if (!r.name) errors.push(`${r.id}: no name`)
    if (!levelIds.has(r.level)) errors.push(`${r.id}: level "${r.level}" is not a level of the tour`)
    const views = r.views ?? []
    if (views.length && views.filter((v) => v.best).length !== 1) errors.push(`${r.id}: exactly one view must be best`)
    for (const v of views) {
      if (!nodeIds.has(v.node)) errors.push(`${r.id}: view node "${v.node}" is not in the tour`)
      else if (tour.nodes.find((n) => n.id === v.node).level !== r.level) errors.push(`${r.id}: view "${v.node}" is on another level than the room`)
      if (claimed.has(v.node)) errors.push(`view node "${v.node}" belongs to both ${claimed.get(v.node)} and ${r.id}`)
      claimed.set(v.node, r.id)
      if (!v.facing) warnings.push(`${r.id}/${v.node}: no facing (the direction to look)`)
    }
    if (r.pin && !levelPlanImage(g, r.level)) errors.push(`${r.id}: has a pin but its level has no plan image`)
  }
  for (const n of tour.nodes) if (!claimed.has(n.id)) errors.push(`tour node "${n.id}" has no room in the graph`)
  const seenPair = new Set()
  for (const c of g.connections ?? []) {
    if (!ids.has(c.a) || !ids.has(c.b)) errors.push(`connection ${c.a} to ${c.b}: unknown room`)
    if (c.a === c.b) errors.push(`connection ${c.a} to itself`)
    if (!VIAS.includes(c.via)) errors.push(`connection ${c.a} to ${c.b}: via "${c.via}"`)
    if (!EVIDENCE.includes(c.evidence)) errors.push(`connection ${c.a} to ${c.b}: evidence "${c.evidence}"`)
    const key = [c.a, c.b].sort().join('|')
    if (seenPair.has(key)) errors.push(`connection ${c.a} to ${c.b} is written twice`)
    seenPair.add(key)
    if (c.evidence === 'guess') warnings.push(`${c.a} to ${c.b} is a guess (no photo or plan shows it)`)
  }
  for (const [lid, l] of Object.entries(g.levels ?? {})) {
    if (!levelIds.has(lid)) errors.push(`level "${lid}" is not a level of the tour`)
    const p = l.plan
    if (p && (!p.image || !p.size || !p.crop)) errors.push(`level ${lid}: a plan needs image, size and crop`)
    if (p?.crop && p.size && (p.crop[0] < 0 || p.crop[1] < 0 || p.crop[0] + p.crop[2] > p.size[0] || p.crop[1] + p.crop[3] > p.size[1])) errors.push(`level ${lid}: crop leaves the image`)
    for (const r of g.rooms) {
      if (r.level === lid && r.pin && p?.crop && (r.pin[0] < p.crop[0] || r.pin[0] > p.crop[0] + p.crop[2] || r.pin[1] < p.crop[1] || r.pin[1] > p.crop[1] + p.crop[3])) errors.push(`${r.id}: pin is outside its level's crop`)
    }
  }
  return { errors, warnings }
}

const levelPlanImage = (g, level) => g.levels?.[level]?.plan?.image

/** Every move the tour makes (its links and its clips), sorted into reframe / through / cut. */
export function auditMoves(ix, tour) {
  const rows = []
  const seen = new Set()
  const add = (from, to, source) => {
    const key = `${from}>${to}`
    if (seen.has(key) && source === 'link') return
    seen.add(key)
    rows.push({ from, to, source, ...classifyMove(ix, from, to) })
  }
  for (const key of Object.keys(tour.clips ?? {})) {
    const [from, to] = key.split('>')
    add(from, to, 'clip')
  }
  for (const n of tour.nodes) for (const to of Object.values(n.links ?? {})) add(n.id, to, 'link')
  return rows
}

/**
 * What the plan panel draws for one level: the listing's plan image with pins, or, with no plan, a schematic of the room rectangles
 * (feet in the property file, or the layout's grid for a house with no plan). Pins and rectangles carry the node to walk to.
 */
export function levelPlan(ix, levelId) {
  const g = ix.g
  const plan = g.levels?.[levelId]?.plan
  const rooms = g.rooms.filter((r) => r.level === levelId)
  if (plan?.image) {
    const [cx, cy, cw, ch] = plan.crop
    return {
      kind: 'image',
      image: plan.image,
      label: plan.label ?? '',
      real: !!plan.real,
      aspect: cw / ch,
      img: { w: (plan.size[0] / cw) * 100, x: (-cx / cw) * 100, y: (-cy / ch) * 100, h: (plan.size[1] / ch) * 100 },
      pins: rooms.filter((r) => r.pin && bestView(r)).map((r) => ({ room: r.id, name: r.name, node: bestView(r).node, x: ((r.pin[0] - cx) / cw) * 100, y: ((r.pin[1] - cy) / ch) * 100 })),
      noPhoto: rooms.filter((r) => !bestView(r) && r.pin).map((r) => r.name),
    }
  }
  const boxed = rooms.filter((r) => r.rect)
  if (!boxed.length) return null
  const x0 = Math.min(...boxed.map((r) => r.rect[0]))
  const y0 = Math.min(...boxed.map((r) => r.rect[1]))
  const x1 = Math.max(...boxed.map((r) => r.rect[0] + r.rect[2]))
  const y1 = Math.max(...boxed.map((r) => r.rect[1] + r.rect[3]))
  return {
    kind: 'schematic',
    label: g.schematicLabel ?? 'Schematic from the photos, not to scale',
    viewBox: [x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2],
    // plan y runs north in the layout files and down the page in the property files; the page draws y down
    flipY: !!g.flipY,
    rooms: boxed.map((r) => ({ room: r.id, name: r.name, kind: r.kind, rect: r.rect, node: bestView(r)?.node ?? null })),
  }
}
