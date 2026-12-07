// Procedural buildings for the explorer hero: pure geometry specs, no Three.js and no DOM, so the page, the
// poster tool and the tests all read the same numbers. Metres; x right, y up, z toward the viewer (south).
//
// Two kinds, driven by `hero.model` in property.json:
//   tower  floors on a plate with a podium, setbacks, wrap-around cantilevered balconies and a crown
//   villa  concentric curved levels stepping up a headland: board-formed slabs, curved glass, a wavy roof
//
// Every spec carries what the browser needs to draw it and what the checks need to prove nothing floats,
// pokes through or leaves its support (`checkSpec`). `heroLayout` projects the same spec through the same
// camera the 3D view uses, so the hover bands in the page land on the floors that were drawn.

export const KINDS = ['tower', 'villa']
const TAU = Math.PI * 2
const rad = (d) => (d * Math.PI) / 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

export function rng(seed) {
  let a = (seed >>> 0) || 1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// value noise on a lattice, deterministic from the seed, 0..1
function noise2(seed) {
  const h = (ix, iz) => {
    let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed | 0, 1274126177)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  return (x, z) => {
    const ix = Math.floor(x)
    const iz = Math.floor(z)
    const fx = x - ix
    const fz = z - iz
    const u = fx * fx * (3 - 2 * fx)
    const v = fz * fz * (3 - 2 * fz)
    const a = h(ix, iz)
    const b = h(ix + 1, iz)
    const c = h(ix, iz + 1)
    const d = h(ix + 1, iz + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
}

// ---------------------------------------------------------------- outlines
/** A rounded rectangle as a counter-clockwise polygon of [x, z] points (seen from above, x right, z down the page). */
export function rrect(cx, cz, w, d, r, seg = 8) {
  const rr = clamp(r, 0, Math.min(w, d) / 2 - 1e-6)
  const hx = w / 2 - rr
  const hz = d / 2 - rr
  const pts = []
  const corners = [
    [hx, hz, 0],
    [-hx, hz, Math.PI / 2],
    [-hx, -hz, Math.PI],
    [hx, -hz, Math.PI * 1.5],
  ]
  // walk the corners so the polygon runs x+z+ (south-east) -> south-west -> north-west -> north-east
  for (const [ox, oz, a0] of corners) {
    if (rr < 1e-3) pts.push([cx + ox + Math.sign(ox) * 0, cz + oz])
    else for (let i = 0; i <= seg; i++) pts.push([cx + ox + Math.cos(a0 + (i / seg) * (Math.PI / 2)) * rr, cz + oz + Math.sin(a0 + (i / seg) * (Math.PI / 2)) * rr])
  }
  return pts
}

export function polyArea(pts) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i]
    const [x2, z2] = pts[(i + 1) % pts.length]
    a += x1 * z2 - x2 * z1
  }
  return a / 2
}

export function pointInPoly([x, z], pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i]
    const [xj, zj] = pts[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

function distToSeg([px, pz], [ax, az], [bx, bz]) {
  const dx = bx - ax
  const dz = bz - az
  const l2 = dx * dx + dz * dz
  const t = l2 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz))
}
export const distToPoly = (p, pts) => pts.reduce((m, a, i) => Math.min(m, distToSeg(p, a, pts[(i + 1) % pts.length])), Infinity)

/** Signed clearance: positive when `p` is inside `pts` by that distance, negative when outside. */
export const clearance = (p, pts) => (pointInPoly(p, pts) ? 1 : -1) * distToPoly(p, pts)

const SIDE_DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }

/** Runs of a closed outline whose outward normal faces one of `sides` (n, s, e, w), for balustrades. */
export function outlineRuns(pts, sides, thresh = 0.35) {
  const ccw = polyArea(pts) > 0
  const runs = []
  let cur = null
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const l = Math.hypot(dx, dz) || 1
    // outward normal of a closed polygon: for ccw (math sense) it is (dz, -dx); the page's z runs down, so flip by area sign
    const n = ccw ? [dz / l, -dx / l] : [-dz / l, dx / l]
    const face = sides.some((s) => n[0] * SIDE_DIR[s][0] + n[1] * SIDE_DIR[s][1] > thresh)
    if (face) {
      if (!cur) runs.push((cur = [a]))
      cur.push(b)
    } else cur = null
  }
  if (runs.length > 1 && runs[0][0] === runs.at(-1).at(-1)) {
    const last = runs.pop()
    runs[0] = [...last, ...runs[0].slice(1)]
  }
  return runs
}

// ---------------------------------------------------------------- the tower
export const TOWER_DEFAULTS = {
  seed: 7,
  floorHeight: 3.7,
  lobbyHeight: 6.6,
  lobbyInset: 2.6,
  slab: 0.5,
  plate: { w: 34, d: 25, corner: 0.42 },
  podium: { floors: 2, w: 50, d: 34, corner: 0.22 },
  setbacks: [{ from: 22, w: 29, d: 21.5, dx: -1.2, dz: -0.6, corner: 0.5 }],
  balcony: { depth: 2.3, sides: ['s', 'e'], from: 3, rail: 1.1 },
  crown: { kind: 'pergola', mast: 16 },
  reveal: 0.35,
  camera: { az: 24, dist: 330, height: 26, targetY: 0.47, fov: 25 },
  sky: ['#1d1b4a', '#6b3d84', '#f08a6d', '#ffd29a'],
  led: '#7fb4ff',
  skyline: true,
}

const mergeDeep = (a, b) => {
  const out = { ...a }
  for (const [k, v] of Object.entries(b ?? {})) out[k] = v && typeof v === 'object' && !Array.isArray(v) && a?.[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? mergeDeep(a[k], v) : v
  return out
}

/**
 * @param model  hero.model from property.json (kind: 'tower')
 * @param levels the property's floors, lowest first: [{ level, residence }] (a residence has a plan, an amenity floor does not)
 */
export function towerSpec(model, levels) {
  const m = mergeDeep(TOWER_DEFAULTS, model)
  const levs = []
  let y = 0
  const tiers = [...(m.setbacks ?? [])].sort((a, b) => a.from - b.from)
  const tierKey = (t) => [t.w, t.d, t.dx ?? 0, t.dz ?? 0, t.corner].join(',')
  let prevTier = null
  levels.forEach((lv, i) => {
    const L = lv.level
    const lobby = i === 0
    const podium = L <= m.podium.floors
    let tier = podium ? { ...m.podium, dx: 0, dz: 0 } : { ...m.plate, dx: 0, dz: 0 }
    if (!podium) for (const t of tiers) if (L >= t.from) tier = { ...tier, ...t }
    const h = lobby ? m.lobbyHeight : m.floorHeight + (tiers.length && L >= tiers.at(-1).from ? 0.25 : 0)
    const corner = tier.corner ?? m.plate.corner
    const stepped = i > 0 && tierKey(tier) !== tierKey(prevTier)
    const st = stepped ? prevTier : tier
    const slab = rrect(st.dx ?? 0, st.dz ?? 0, st.w, st.d, (st.corner ?? m.plate.corner) * Math.min(st.w, st.d) * 0.5, 10)
    const sides = !podium && lv.residence && L >= (m.balcony.from ?? 1) ? m.balcony.sides : []
    const bd = m.balcony.depth
    const ins = lobby ? m.lobbyInset : 0.32
    const gx0 = -tier.w / 2 + (sides.includes('w') ? bd : ins)
    const gx1 = tier.w / 2 - (sides.includes('e') ? bd : ins)
    const gz0 = -tier.d / 2 + (sides.includes('n') ? bd : ins)
    const gz1 = tier.d / 2 - (sides.includes('s') ? bd : ins)
    const gw = gx1 - gx0
    const gd = gz1 - gz0
    const slabR = corner * Math.min(tier.w, tier.d) * 0.5
    const glass = rrect((tier.dx ?? 0) + (gx0 + gx1) / 2, (tier.dz ?? 0) + (gz0 + gz1) / 2, gw, gd, Math.max(0.8, slabR - ins), 10)
    levs.push({
      level: L,
      index: i,
      kind: lobby ? 'lobby' : podium ? 'podium' : lv.residence ? 'residence' : 'amenity',
      floorTop: y + m.slab,
      y0: y,
      h,
      slabT: m.slab,
      yTop: y + h,
      slab,
      glass,
      sides,
      tier,
      stepped,
      lit: i % 9 === 4 ? 0.62 : 0.34 + ((i * 37) % 11) / 40,
    })
    prevTier = tier
    y += h
  })
  const lobby = levs[0]
  const lobbyColumns = []
  if (lobby) {
    const pts = lobby.slab
    let acc = 0
    const step = 5.4
    for (let k = 0; k < pts.length; k++) {
      const a = pts[k]
      const b = pts[(k + 1) % pts.length]
      acc += Math.hypot(b[0] - a[0], b[1] - a[1])
      if (acc >= step) {
        acc = 0
        const [cx, cz] = [lobby.tier.dx ?? 0, lobby.tier.dz ?? 0]
        const dx = a[0] - cx
        const dz = a[1] - cz
        const l = Math.hypot(dx, dz) || 1
        lobbyColumns.push({ x: a[0] - (dx / l) * 1.05, z: a[1] - (dz / l) * 1.05, y0: lobby.floorTop, y1: levs[1] ? levs[1].y0 : lobby.yTop })
      }
    }
  }
  const top = levs.at(-1)
  const crown = { ...m.crown, y: top.yTop, slabT: m.slab, outline: rrect(top.tier.dx ?? 0, top.tier.dz ?? 0, top.tier.w, top.tier.d, top.tier.corner * Math.min(top.tier.w, top.tier.d) * 0.5, 10) }
  const gl = top.glass
  const gb = bbox(gl)
  crown.pergola = { x0: gb.x0 + 4, x1: gb.x1 - 4, z0: gb.z0 + 4, z1: gb.z1 - 4, h: 3.6 }
  crown.pool = { x0: gb.x0 + 3, x1: gb.x0 + (gb.x1 - gb.x0) * 0.44, z0: gb.z1 - 8, z1: gb.z1 - 3.2, y: top.yTop }
  crown.columns = [
    [crown.pergola.x0, crown.pergola.z0],
    [crown.pergola.x1, crown.pergola.z0],
    [crown.pergola.x0, crown.pergola.z1],
    [crown.pergola.x1, crown.pergola.z1],
  ].map(([x, z]) => ({ x, z, y0: top.yTop + m.slab, y1: top.yTop + m.slab + crown.pergola.h }))
  crown.mastBase = { x: (gb.x0 + gb.x1) / 2 + 3, z: (gb.z0 + gb.z1) / 2 - 3 }
  return { kind: 'tower', model: m, levels: levs, lobbyColumns, crown, height: y + m.slab + crown.pergola.h + (m.crown.mast ?? 0), roofY: y }
}

function bbox(pts) {
  const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }
  for (const [x, z] of pts) {
    b.x0 = Math.min(b.x0, x)
    b.x1 = Math.max(b.x1, x)
    b.z0 = Math.min(b.z0, z)
    b.z1 = Math.max(b.z1, z)
  }
  return b
}

// ---------------------------------------------------------------- the villa
export const VILLA_DEFAULTS = {
  seed: 11,
  R0: 34,
  depth: 10.5,
  sweep: 62,
  dSweep: 7,
  dR: 5.5,
  floorHeight: 3.5,
  slab: 0.5,
  overhang: 3.4,
  terrace0: 8.5,
  Y0: 7,
  wave: { amp: 0.62, count: 2.3 },
  drum: { r: 3.3, rise: 2.4 },
  pool: { from: -0.05, to: 0.92, width: 4.3 },
  lawn: { from: -1.1, to: -0.5 },
  camera: { az: -14, dist: 175, height: 40, target: [3, 10, 24], fov: 27 },
  sky: ['#241d52', '#8a4a8f', '#f28d78', '#ffd8a6'],
  led: '#5aa4ff',
}

/** Position on level `i`'s arc: radius r, angle t (radians from +z toward +x). */
const polar = (r, t) => [r * Math.sin(t), r * Math.cos(t)]

export function villaSpec(model, levels) {
  const m = mergeDeep(VILLA_DEFAULTS, model)
  const n = levels.length
  const rnd = rng(m.seed)
  const lv = []
  for (let i = 0; i < n; i++) {
    const floorTop = m.Y0 + i * m.floorHeight
    const R = m.R0 - i * m.dR
    const phi = rad(m.sweep - i * m.dSweep)
    lv.push({ level: levels[i].level, index: i, floorTop, slabBottom: floorTop - m.slab, R, back: R - m.depth / 2, glassR: R + m.depth / 2, phi, residence: levels[i].residence })
  }
  // slab F_i: floor of level i; F_n is the roof. F_i reaches glassR(i-1)+overhang (the lower level's cantilevered roof)
  const slabs = []
  for (let i = 0; i <= n; i++) {
    const below = lv[i - 1]
    const own = lv[Math.min(i, n - 1)]
    const outer = i === 0 ? lv[0].glassR + m.terrace0 : below.glassR + m.overhang
    const phi = (i === 0 ? lv[0].phi : Math.max(below.phi, own.phi)) + (i === 0 ? 0.1 : m.overhang / below.R)
    const inner = (i === n ? lv[n - 1].back : lv[i].back) - 0.5
    const top = i === n ? lv[n - 1].floorTop + m.floorHeight : lv[i].floorTop
    slabs.push({ i, top, bottom: top - m.slab, inner, outer, phi, wave: i === n })
  }
  const roofY = (t, base) => base + m.wave.amp * Math.sin((t / lv[n - 1].phi) * Math.PI * m.wave.count) * (0.55 + 0.45 * Math.cos((t / slabs[n].phi) * Math.PI * 0.5))
  const spec = { kind: 'villa', model: m, levels: lv, slabs, roofY, n, height: slabs[n].top + m.wave.amp }
  spec.shelf = slabs[0].bottom - 0.01
  const nz = noise2(m.seed)
  const nz2 = noise2(m.seed + 91)
  const cliffR = slabs[0].outer - 2.2
  spec.cliffR = cliffR
  spec.terrain = (x, z) => {
    const r = Math.hypot(x, Math.max(z, 0))
    // stepped hillside: each level's slab sits on its own cut shelf; the riser behind a shelf is that level's back wall
    let y = spec.shelf
    for (let i = 1; i < n; i++) {
      const edge = lv[i].back - 0.5
      y = lerp(y, slabs[i].bottom - 0.01, smooth(edge + 1.1, edge, r))
    }
    const top = lv[n - 1].back - 0.5
    y = lerp(y, slabs[n].bottom - 0.01, smooth(top + 1.1, top, r))
    y += Math.max(0, top - r) * 0.55 // hill behind the top level
    if (z < 0) y = Math.max(y, slabs[n].bottom - 0.01 + -z * 0.42 - 6)
    // headland falls to the sea past the terrace edge
    const past = r - cliffR
    if (past > 0) {
      const rock = (nz(x * 0.19, z * 0.19) - 0.5) * 3.2 + (nz2(x * 0.62, z * 0.62) - 0.5) * 1.3
      y -= smooth(0, 5, past) * 5 + smooth(2, 24, past) * 22 - rock * smooth(0.5, 6, past)
    }
    if (z < 0) {
      const rock = (nz(x * 0.15, z * 0.15) - 0.5) * 4 * smooth(0, -22, z)
      y += rock
    }
    return Math.max(y, -4)
  }
  // glass top follows the wavy roof underside on the top level, otherwise it meets the next slab
  spec.glassTop = (i, t) => (i === n - 1 ? roofY(t, slabs[n].bottom) : slabs[i + 1].bottom)
  // leaning concrete columns under the lowest roof overhang, set on the terrace slab
  spec.columns = []
  const phi0 = lv[0].phi
  for (let k = 0; k < 6; k++) {
    const t = (-0.78 + (k / 5) * 1.5) * phi0
    const r = slabs[1].outer - 0.9
    const [x, z] = polar(r, t)
    spec.columns.push({ x, z, y0: slabs[0].top, y1: slabs[1].bottom, r: 0.32, t, rad: r })
  }
  // the drum: a concrete cylinder rising through the roof above the top level
  const dt = 0.42 * lv[n - 1].phi
  const dr = lv[n - 1].R - 0.3
  const [dx, dz] = polar(dr, dt)
  spec.drum = { x: dx, z: dz, r: m.drum.r, y0: lv[0].floorTop, y1: slabs[n].top + m.wave.amp + m.drum.rise, t: dt, rad: dr }
  // pool and lawn on the lowest terrace
  const g0 = lv[0].glassR
  spec.pool = { rIn: g0 + 1.6, rOut: g0 + 1.6 + m.pool.width, t0: m.pool.from * phi0, t1: m.pool.to * phi0, y: slabs[0].top + 0.42, base: slabs[0].top }
  spec.lawn = { rIn: g0 + 1.2, rOut: slabs[0].outer - 0.9, t0: m.lawn.from * phi0, t1: m.lawn.to * phi0, y: slabs[0].top + 0.04 }
  spec.boulders = []
  for (let k = 0; k < 5; k++) {
    const t = lerp(spec.lawn.t0, spec.lawn.t1, rnd())
    const r = lerp(spec.lawn.rIn + 1, spec.lawn.rOut - 0.5, rnd())
    const [bx, bz] = polar(r, t)
    spec.boulders.push({ x: bx, z: bz, s: 0.9 + rnd() * 1.1, y: spec.lawn.y })
  }
  return spec
}
const lerp = (a, b, t) => a + (b - a) * t

/** A level's glass ribbon on its arc, sampled at `steps` angles. */
export const villaArc = (spec, r, phi, steps = 64) => Array.from({ length: steps + 1 }, (_, k) => {
  const t = -phi + (2 * phi * k) / steps
  return { t, p: polar(r, t) }
})

export const specFor = (model, levels) => {
  if (model?.kind === 'tower') return towerSpec(model, levels)
  if (model?.kind === 'villa') return villaSpec(model, levels)
  throw new Error(`hero.model.kind must be ${KINDS.join(' or ')}`)
}

/** The page's floors, lowest first, as the spec wants them. */
export const levelsOf = (floors) => [...floors].sort((a, b) => a.level - b.level).map((f) => ({ level: f.level, residence: !!(f.plan ?? f.units?.length) }))

// ---------------------------------------------------------------- the camera and the layout
export function heroCamera(spec) {
  const c = spec.model.camera
  const az = rad(c.az)
  if (spec.kind === 'tower') {
    const H = spec.roofY
    const target = [0, H * c.targetY, 0]
    return { pos: [Math.sin(az) * c.dist, c.height, Math.cos(az) * c.dist], target, fov: c.fov }
  }
  return { pos: [Math.sin(az) * c.dist, c.height, Math.cos(az) * c.dist], target: c.target, fov: c.fov }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => {
  const l = Math.hypot(...a) || 1
  return a.map((v) => v / l)
}

/** Project a world point through the hero camera to [u, v], fractions of the frame (v runs down). */
export function projector(cam, aspect) {
  const f = norm(sub(cam.target, cam.pos))
  const r = norm(cross(f, [0, 1, 0]))
  const u = cross(r, f)
  const th = Math.tan(rad(cam.fov) / 2)
  return ([x, y, z]) => {
    const d = sub([x, y, z], cam.pos)
    const zc = dot(d, f)
    return [0.5 + (0.5 * dot(d, r)) / (zc * th * aspect), 0.5 - (0.5 * dot(d, u)) / (zc * th)]
  }
}

/** hero.tower for the file: x extent, y extent and one edge per floor boundary, top to bottom. */
export function heroLayout(spec, aspect = 16 / 9) {
  const P = projector(heroCamera(spec), aspect)
  const pts = []
  let edges
  if (spec.kind === 'tower') {
    for (const lv of spec.levels) for (const [x, z] of lv.slab) pts.push(P([x, lv.y0, z]), P([x, lv.yTop, z]))
    const e = spec.levels.map((lv) => P([0, lv.y0, 0])[1])
    e.push(P([0, spec.roofY, 0])[1])
    edges = e.reverse()
  } else {
    for (const s of spec.slabs) for (const { p } of villaArc(spec, s.outer, s.phi, 24)) pts.push(P([p[0], s.top, p[1]]), P([p[0], s.bottom, p[1]]))
    const front = (r) => polar(r, 0)
    // band for level i: from the fascia top of the slab above it down to its own slab top, taken at the front of each slab
    const E = spec.slabs.map((s) => P([front(s.outer)[0], s.top, front(s.outer)[1]])[1])
    edges = E.slice().reverse()
  }
  const us = pts.map((p) => p[0])
  const vs = pts.map((p) => p[1])
  const pad = 0.004
  const r3 = (v) => Math.round(v * 1000) / 1000
  const top = edges[0]
  return { x: [r3(Math.min(...us) - pad), r3(Math.max(...us) + pad)], y: [r3(top), r3(edges.at(-1))], edges: edges.map(r3), vmin: Math.min(...vs), vmax: Math.max(...vs) }
}

// ---------------------------------------------------------------- the checks
/** Problems that would show as a floating slab, glass through rock, a column off its footing: [] when it is sound. */
export function checkSpec(spec) {
  const bad = []
  const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e
  if (spec.kind === 'tower') {
    const { levels, crown, model } = spec
    levels.forEach((lv, i) => {
      const w = `level ${lv.level}`
      if (i === 0 && !near(lv.y0, 0)) bad.push(`${w}: does not start on the ground`)
      if (i > 0 && !near(lv.y0, levels[i - 1].yTop)) bad.push(`${w}: floats ${(lv.y0 - levels[i - 1].yTop).toFixed(3)} m off the level below`)
      if (i > 0) {
        const below = levels[i - 1].slab
        for (const p of lv.slab) if (clearance(p, below) < -0.01) bad.push(`${w}: slab overhangs the level below at ${p.map((v) => v.toFixed(1))}`)
      }
      for (const p of lv.glass) if (clearance(p, lv.slab) < 0.25) bad.push(`${w}: glass is not set back from the slab edge at ${p.map((v) => v.toFixed(1))}`)
      if (lv.sides.length) {
        const gap = Math.min(...lv.sides.map((s) => minGap(lv, s)))
        if (gap < model.balcony.depth - 0.5) bad.push(`${w}: balcony is ${gap.toFixed(2)} m deep, wanted ${model.balcony.depth}`)
      }
      if (lv.h < 3.2) bad.push(`${w}: floor-to-floor ${lv.h} m is too low`)
    })
    for (const c of crown.columns) if (clearance([c.x, c.z], crown.outline) < 1) bad.push('crown column stands too near the roof edge')
    if (!near(crown.columns[0].y0, crown.y + crown.slabT)) bad.push('crown columns are not on the roof slab')
    if (clearance([crown.mastBase.x, crown.mastBase.z], crown.outline) < 2) bad.push('mast stands too near the roof edge')
  } else {
    const { levels, slabs, terrain, n } = spec
    slabs.forEach((s, i) => {
      if (i > 0 && !near(s.top, levels[i - 1].floorTop + spec.model.floorHeight)) bad.push(`slab ${i}: not at the next floor height`)
      if (i > 0 && s.outer >= slabs[i - 1].outer) bad.push(`slab ${i}: reaches farther out than the slab below it (floating)`)
      if (i > 0 && s.phi > slabs[i - 1].phi + 1e-6) bad.push(`slab ${i}: wider than the slab below it`)
    })
    // nothing floats: columns stand on their slab and reach the underside of the next
    for (const c of spec.columns) {
      if (!near(c.y0, slabs[0].top) || !near(c.y1, slabs[1].bottom)) bad.push('a column is not tied top and bottom')
      if (c.rad > slabs[0].outer - 0.2 || c.rad < levels[0].glassR) bad.push('a column stands off the terrace')
    }
    // nothing pokes through: rock stays under every slab and below the glass, except the back strip where the slab is cut into the hill
    for (let i = 0; i < n; i++) {
      const s = slabs[i]
      for (let k = 0; k <= 24; k++) {
        const t = -s.phi + (2 * s.phi * k) / 24
        for (const r of [lerp(levels[i].back, s.outer, 0.2), levels[i].glassR - 0.5, levels[i].glassR + 0.5, s.outer - 0.4]) {
          if (r > s.outer || r < s.inner) continue
          const [x, z] = polar(r, t)
          const ty = terrain(x, z)
          if (ty > s.bottom + 1e-3) bad.push(`level ${i + 1}: rock rises ${(ty - s.bottom).toFixed(2)} m into the slab at radius ${r.toFixed(1)}, angle ${((t * 180) / Math.PI).toFixed(0)}`)
        }
      }
      // the lowest slab rests on the shelf: no gap under it where it meets the ground
      if (i === 0) {
        const [bx, bz] = polar(levels[0].back + 1, 0)
        if (Math.abs(terrain(bx, bz) - s.bottom) > 0.05) bad.push('lowest slab is not seated on its shelf')
      }
    }
    // the drum stays inside the house and reaches from the ground slab through the roof
    const d = spec.drum
    if (d.rad - d.r < levels[n - 1].back || d.rad + d.r > levels[n - 1].glassR) bad.push('drum is not inside the top level')
    if (d.y1 <= slabs[n].top) bad.push('drum does not rise above the roof')
    // the pool is inside the terrace slab
    const p = spec.pool
    if (p.rOut > slabs[0].outer - 0.4) bad.push('pool runs to the terrace edge')
    if (p.rIn < levels[0].glassR + 0.5) bad.push('pool touches the glass')
    for (const b of spec.boulders) {
      const r = Math.hypot(b.x, b.z)
      if (r > slabs[0].outer - 0.2 || r < levels[0].glassR) bad.push('a boulder is off the terrace')
    }
  }
  return bad
}

function minGap(lv, side) {
  // distance from the glass outline to the slab outline on one side, measured at the middle of that side
  const bs = bbox(lv.slab)
  const bg = bbox(lv.glass)
  return { n: bg.z0 - bs.z0, s: bs.z1 - bg.z1, w: bg.x0 - bs.x0, e: bs.x1 - bg.x1 }[side]
}

/** hero.model sanity for the data check; returns messages. */
export function checkModel(model, floors) {
  const bad = []
  if (!model || typeof model !== 'object') return ['hero.model must be an object']
  if (!KINDS.includes(model.kind)) bad.push(`hero.model.kind must be ${KINDS.join(' or ')}`)
  else {
    try {
      bad.push(...checkSpec(specFor(model, levelsOf(floors))))
    } catch (e) {
      bad.push(`hero.model: ${e.message}`)
    }
  }
  return bad
}
