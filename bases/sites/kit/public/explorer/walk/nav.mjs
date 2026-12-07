// Walk mode navigation: the tour data, its graph, and the keys. Shared by the page, the tool and the tests.
export const DIRS = ['forward', 'back', 'left', 'right']
export const OPPOSITE = { forward: 'back', back: 'forward', left: 'right', right: 'left' }
export const DIR_LABEL = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right' }

const KEYS = {
  ArrowUp: 'forward', w: 'forward', W: 'forward',
  ArrowDown: 'back', s: 'back', S: 'back',
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
}
export const keyToDir = (key) => KEYS[key] ?? null

// Every link written in the data also exists in reverse (forward <-> back, left <-> right) unless that
// direction is already taken, so a tour is written as a route and walks both ways. A room you entered
// sideways can also be left by "back", so S always retraces your steps.
export function buildGraph(tour) {
  const byId = new Map(tour.nodes.map((n) => [n.id, n]))
  const links = new Map(tour.nodes.map((n) => [n.id, { ...(n.links ?? {}) }]))
  for (const n of tour.nodes) {
    for (const [dir, to] of Object.entries(n.links ?? {})) {
      const back = OPPOSITE[dir]
      if (back && links.has(to) && !links.get(to)[back]) links.get(to)[back] = n.id
      if (links.has(to) && !links.get(to).back) links.get(to).back = n.id
    }
  }
  return { byId, links }
}

export function move(graph, from, dir) {
  return graph.links.get(from)?.[dir] ?? null
}

export function reachable(graph, start) {
  const seen = new Set([start])
  const stack = [start]
  while (stack.length) {
    for (const to of Object.values(graph.links.get(stack.pop()) ?? {})) {
      if (!seen.has(to)) {
        seen.add(to)
        stack.push(to)
      }
    }
  }
  return seen
}

// The clip is for one direction of travel only (from > to). Walking back uses the page's own camera move.
export const clipFor = (tour, from, to) => tour.clips?.[`${from}>${to}`] ?? null

export function validateTour(tour) {
  const errors = []
  const warnings = []
  const t = tour?.id ?? '(tour)'
  if (!tour?.id || !tour.name) errors.push(`${t}: id and name are required`)
  if (!Array.isArray(tour?.nodes) || tour.nodes.length === 0) return { errors: [...errors, `${t}: no nodes`], warnings }
  const ids = tour.nodes.map((n) => n.id)
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) errors.push(`${t}: duplicate node id "${id}"`)
  const levelIds = new Set((tour.levels ?? []).map((l) => l.id))
  if (!levelIds.size) errors.push(`${t}: at least one level is required`)
  for (const l of tour.levels ?? []) {
    const own = tour.nodes.filter((n) => n.level === l.id)
    if (!own.length) errors.push(`${t}: level "${l.id}" has no nodes`)
    else if (!own.some((n) => n.id === l.entry)) errors.push(`${t}: level "${l.id}" entry "${l.entry}" is not one of its nodes`)
  }
  for (const n of tour.nodes) {
    const w = `${t}/${n.id}`
    if (!n.name || !n.image || !n.alt) errors.push(`${w}: name, image and alt are required`)
    if (/^(\/|[a-z]+:)/i.test(n.image ?? '') || ((n.image ?? '').includes('..') && !n.image.startsWith('../img/'))) errors.push(`${w}: image path must stay inside the walk folder`)
    if (!levelIds.has(n.level)) errors.push(`${w}: unknown level "${n.level}"`)
    for (const [dir, to] of Object.entries(n.links ?? {})) {
      if (!DIRS.includes(dir)) errors.push(`${w}: "${dir}" is not a direction`)
      else if (!ids.includes(to)) errors.push(`${w}: ${dir} goes to unknown node "${to}"`)
    }
  }
  if (!ids.includes(tour.start)) errors.push(`${t}: start "${tour.start}" is not a node`)
  for (const key of Object.keys(tour.clips ?? {})) {
    const [a, b] = key.split('>')
    const link = Object.entries(tour.nodes.find((n) => n.id === a)?.links ?? {}).some(([, to]) => to === b)
    if (!link) errors.push(`${t}: clip "${key}" has no matching link written from ${a}`)
  }
  if (!errors.length) {
    const g = buildGraph(tour)
    const seen = reachable(g, tour.start)
    for (const id of ids) if (!seen.has(id)) errors.push(`${t}: "${id}" cannot be reached from the start`)
  }
  if (tour.nodes.some((n) => n.needsNaming)) warnings.push(`${t}: rooms still have placeholder names and descriptions`)
  if (!tour.disclosure?.label) warnings.push(`${t}: no disclosure label; the page would not say what its images are`)
  return { errors, warnings }
}
