import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BEAMS, BENCH, CASES, CEIL, CRATES, DOOR, DRUMS, HERO, LUMINOUS, STORAGE, STRIP_Y, STRIPS, SWITCHES, TOOLS, TYRE_STACKS } from './garage'
import type { ZoneName } from './garagemats'
import { GARAGE, hallToWorld } from './layout'

/**
 * The hall's fixed architecture as a handful of merged meshes, one per
 * material (so it costs a draw call each, and only when you are looking at
 * it). Everything is placed in hall-local terms: `right` of the centre line,
 * `y` up, `deep` in from the near wall (docs/GARAGE.md). Textured surfaces get
 * box-projected UVs in metres, so every wall, beam and slab has the same
 * texel density from one tiled texture.
 */

export type Kind = 'concrete' | 'wall' | 'steel' | 'dark' | 'carbon' | 'rubber' | 'tyre' | 'glass' | 'paintRed' | 'paintYellow' | 'plastic' | 'cool' | 'amber' | 'cyan' | 'blue' | 'purple' | 'red' | 'sky' | 'void'
const TILE: Partial<Record<Kind, number>> = { concrete: 4, wall: 4, steel: 2, dark: 2, carbon: 0.9, rubber: 1.2, tyre: 1.2, paintRed: 1, paintYellow: 1, plastic: 1 }

const HW = GARAGE.half
const L = GARAGE.depth
const H = GARAGE.height
const T = GARAGE.wall
const P = GARAGE.portal.half

/** UVs from where each vertex is in the world, by the face's dominant axis. */
function project(g: THREE.BufferGeometry, tile: number) {
  const p = g.attributes.position
  const n = g.attributes.normal
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const az = Math.abs(n.getZ(i))
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]
    uv[i * 2] = u / tile
    uv[i * 2 + 1] = v / tile
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

export type HallPart = { zone: ZoneName; kind: Kind; geometry: THREE.BufferGeometry }

class Hall {
  /** The zone whose light probe lights what is added next. */
  zone: ZoneName = 'bay'
  private parts = new Map<string, THREE.BufferGeometry[]>()
  private m = new THREE.Matrix4()

  private put(kind: Kind, g: THREE.BufferGeometry, right: number, y: number, deep: number, rz = 0) {
    const [x, z] = hallToWorld(right, deep)
    g.applyMatrix4(this.m.makeRotationZ(rz).setPosition(x, y, z))
    const tile = TILE[kind]
    if (tile) project(g, tile)
    const key = `${this.zone}:${kind}`
    const list = this.parts.get(key) ?? []
    list.push(g)
    this.parts.set(key, list)
  }

  /** Any geometry, placed at (right, y, deep). */
  geo(kind: Kind, g: THREE.BufferGeometry, right: number, y: number, deep: number) {
    this.put(kind, g, right, y, deep)
  }

  /** A box centred at (right, y, deep), `sx` across, `sy` tall, `sz` along the hall; `rz` turns it in the plane of a truss. */
  box(kind: Kind, right: number, y: number, deep: number, sx: number, sy: number, sz: number, rz = 0) {
    this.put(kind, new THREE.BoxGeometry(sx, sy, sz), right, y, deep, rz)
  }

  /** A cylinder along `axis`. */
  cyl(kind: Kind, right: number, y: number, deep: number, r: number, len: number, axis: 'x' | 'y' | 'z' = 'y', segs = 16) {
    const g = new THREE.CylinderGeometry(r, r, len, segs, 1)
    if (axis === 'z') g.rotateX(Math.PI / 2)
    else if (axis === 'x') g.rotateZ(Math.PI / 2)
    this.put(kind, g, right, y, deep)
  }

  /** A flat ring on the floor (or a disc, r0 = 0), facing up (or down). */
  ring(kind: Kind, right: number, y: number, deep: number, r0: number, r1: number, down = false, segs = 64) {
    const g = r0 > 0 ? new THREE.RingGeometry(r0, r1, segs) : new THREE.CircleGeometry(r1, segs)
    g.rotateX(down ? Math.PI / 2 : -Math.PI / 2)
    this.put(kind, g, right, y, deep)
  }

  plane(kind: Kind, right: number, y: number, deep: number, sx: number, sz: number, down = false) {
    const g = new THREE.PlaneGeometry(sx, sz)
    g.rotateX(down ? Math.PI / 2 : -Math.PI / 2)
    this.put(kind, g, right, y, deep)
  }

  done(): HallPart[] {
    return [...this.parts].map(([key, list]) => {
      const geometry = mergeGeometries(list, false)
      geometry.computeBoundingSphere()
      list.forEach((g) => g.dispose())
      const [zone, kind] = key.split(':') as [ZoneName, Kind]
      return { zone, kind, geometry }
    })
  }
}

/** A small hand tool, hung on the pegboard: a wrench, a hammer, a screwdriver or pliers. */
function tool(h: Hall, type: number, deep: number, y: number) {
  const x = -(HW - 0.08)
  switch (type % 4) {
    case 0: // spanner: shaft and an open jaw
      h.box('steel', x, y, deep, 0.03, 0.62, 0.05)
      h.box('steel', x, y + 0.33, deep, 0.03, 0.14, 0.15)
      h.box('dark', x, y + 0.34, deep, 0.032, 0.07, 0.07)
      break
    case 1: // hammer
      h.box('dark', x, y, deep, 0.035, 0.6, 0.045)
      h.box('steel', x, y + 0.27, deep, 0.05, 0.1, 0.22)
      break
    case 2: // screwdriver
      h.box('steel', x, y - 0.12, deep, 0.015, 0.34, 0.015)
      h.box('amber', x, y + 0.16, deep, 0.035, 0.2, 0.05)
      break
    default: // pliers
      h.box('dark', x, y - 0.1, deep - 0.03, 0.03, 0.3, 0.035)
      h.box('dark', x, y - 0.1, deep + 0.03, 0.03, 0.3, 0.035)
      h.box('steel', x, y + 0.1, deep, 0.03, 0.14, 0.12)
  }
}

export function buildHall(): HallPart[] {
  const h = new Hall()

  // ---- shell: side walls, the near wall with the portal, the far wall with the door, the roof deck
  h.box('wall', -(HW + T / 2), H / 2, L / 2, T, H, L + 2 * T)
  h.box('wall', HW + T / 2, H / 2, L / 2, T, H, L + 2 * T)
  for (const s of [-1, 1]) {
    h.box('wall', s * ((HW + T + P) / 2), H / 2, -T / 2, HW + T - P, H, T)
    h.box('wall', s * ((HW + DOOR.half) / 2), H / 2, L + T / 2, HW - DOOR.half, H, T)
  }
  h.box('wall', 0, (GARAGE.portal.h + H) / 2, -T / 2, 2 * P, H - GARAGE.portal.h, T)
  h.box('wall', 0, (DOOR.h + H) / 2, L + T / 2, 2 * DOOR.half, H - DOOR.h, T)
  h.box('dark', 0, H + 0.15, L / 2, 2 * (HW + T), 0.3, L + 2 * T)

  // ---- the portal's lining (it also covers the cut edge in the house's wall) and its threshold
  for (const s of [-1, 1]) {
    h.box('steel', s * P, GARAGE.portal.h / 2, -0.6, 0.3, GARAGE.portal.h + 0.3, 1.5)
    h.box('blue', s * (P - 0.17), GARAGE.portal.h / 2 - 0.05, 0.12, 0.03, GARAGE.portal.h - 0.3, 0.06)
  }
  h.box('steel', 0, GARAGE.portal.h, -0.6, 2 * P + 0.3, 0.3, 1.5)
  h.box('blue', 0, GARAGE.portal.h - 0.2, 0.12, 2 * P - 0.3, 0.03, 0.06)
  h.box('rubber', 0, 0.015, -0.55, 2 * P - 0.3, 0.06, 1.5)

  // ---- amber coves along the display wall and either side of the portal
  h.box('amber', -(HW - 0.03), 3.9, L / 2, 0.04, 0.05, L - 1)
  h.box('amber', -(HW - 0.03), 0.3, L / 2, 0.04, 0.05, L - 1)
  for (const s of [-1, 1]) h.box('amber', s * ((HW + P + 0.3) / 2), 0.3, 0.05, HW - P - 0.8, 0.05, 0.04)

  // ---- the ceiling: black tiles (garageroom.tsx), a luminous section with dark beams down its length, bright panels
  for (const r of BEAMS) h.box('void', r, CEIL - 0.19, L / 2, 0.26, 0.38, L - 1)
  const lw = LUMINOUS.wid / 2 + 0.06
  const ll = LUMINOUS.len / 2 + 0.06
  for (const k of [-1, 1]) {
    h.box('void', LUMINOUS.right + k * lw, CEIL - 0.04, LUMINOUS.deep, 0.14, 0.08, 2 * ll)
    h.box('void', LUMINOUS.right, CEIL - 0.04, LUMINOUS.deep + k * ll, 2 * lw, 0.08, 0.14)
  }
  for (const s of STRIPS.slice(1)) {
    h.box(s.tone, s.right, STRIP_Y, s.deep, s.wid, 0.05, s.len)
    h.box('void', s.right, STRIP_Y + 0.03, s.deep, s.wid + 0.2, 0.05, s.len + 0.2)
  }

  // ---- LED coves: dim slate under the ceiling and along the walls, a steel line along the floor edge (no lit aisle lines: a workshop, not a runway)
  for (const k of [-1, 1]) {
    h.box('purple', k * (HW - 0.3), CEIL - 0.13, L / 2, 0.06, 0.04, L - 1)
    h.box('purple', k * (HW - 0.04), 5.3, L / 2, 0.04, 0.06, L - 1.5)
  }
  h.box('blue', HW - 0.04, 0.1, L / 2, 0.04, 0.05, L - 2)
  for (const k of [-1, 1]) h.box('purple', k * (HW - 2.4), 6.15, L - 0.06, 3.6, 0.05, 0.04)
  // Steel pilasters up the right wall and a cable tray along each wall.
  for (const d of [0.9, 12.2]) h.box('dark', HW - 0.17, H / 2, d, 0.34, H, 0.4)
  for (const k of [-1, 1]) {
    h.box('dark', k * (HW - 0.25), 5.7, L / 2, 0.3, 0.05, L - 1)
    h.box('plastic', k * (HW - 0.25), 5.74, L / 2, 0.22, 0.03, L - 1)
  }

  // ---- the two wall switches by the entrance: a plate, a rocker, and a lamp that follows the lights it controls
  for (const sw of SWITCHES) {
    h.box('dark', sw.right, sw.y, 0.025, 0.3, 0.5, 0.05)
    h.box('steel', sw.right, sw.y - 0.02, 0.06, 0.15, 0.26, 0.04)
    h.box('plastic', sw.right, sw.y + 0.03, 0.085, 0.11, 0.1, 0.02)
    h.box(sw.kind === 'led' ? 'blue' : 'cool', sw.right, sw.y + 0.18, 0.06, 0.12, 0.025, 0.012)
  }

  // ---- the hero turntable
  h.cyl('carbon', HERO[0], 0.06, HERO[1], 2.7, 0.12, 'y', 64)
  h.ring('purple', HERO[0], 0.125, HERO[1], 2.42, 2.52)
  h.ring('blue', HERO[0], 0.125, HERO[1], 2.64, 2.7)

  // ---- the display wall: four glass cases (lit by the amber probe)
  h.zone = 'wall'
  const wall = -HW
  for (const d of CASES) {
    const c = wall + 0.55
    h.box('carbon', c, 0.175, d, 1.1, 0.35, 2.9)
    h.box('steel', wall + 0.05, 1.98, d, 0.06, 3.3, 2.8)
    h.box('dark', c, 3.78, d, 1.15, 0.3, 2.9)
    h.box('cool', c + 0.05, 3.61, d, 0.6, 0.03, 2.4)
    for (const k of [-1, 1]) {
      h.box('steel', c, 1.98, d + k * 1.45, 1.1, 3.5, 0.1)
      h.box('amber', c + 0.5, 1.98, d + k * 1.39, 0.03, 3.2, 0.03)
    }
    h.box('glass', wall + 1.12, 1.98, d, 0.02, 3.25, 2.8)
  }

  // ---- the tool wall: pegboard in an amber frame, tools by the row, a roller chest below
  const tw = TOOLS.width
  h.box('steel', wall + 0.03, 2.35, TOOLS.deep, 0.05, 2.5, tw)
  for (const y of [1.08, 3.62]) h.box('amber', wall + 0.07, y, TOOLS.deep, 0.03, 0.04, tw + 0.1)
  for (const k of [-1, 1]) h.box('amber', wall + 0.07, 2.35, TOOLS.deep + k * (tw / 2 + 0.03), 0.03, 2.56, 0.04)
  let n = 0
  for (const y of [3.1, 2.6, 2.1, 1.6]) {
    for (let d = TOOLS.deep - tw / 2 + 0.3; d < TOOLS.deep + tw / 2 - 0.2; d += 0.36) tool(h, n++ + Math.floor(y * 2), d, y)
  }
  h.box('dark', wall + 0.4, 0.5, TOOLS.deep, 0.75, 1.0, 2.2)
  h.box('carbon', wall + 0.4, 1.02, TOOLS.deep, 0.78, 0.05, 2.25)
  for (const y of [0.2, 0.4, 0.6, 0.8]) h.box('steel', wall + 0.78, y, TOOLS.deep, 0.02, 0.012, 2.0)

  storageWall(h)

  // ---- the workbench: rubber floor, glass partitions, island, bench run, stools (the blue probe)
  h.zone = 'bench'
  const { right0: r0, right1: r1, deep0: d0, deep1: d1 } = BENCH
  h.box('rubber', (r0 + r1) / 2, 0.012, (d0 + d1) / 2, r1 - r0, 0.024, d1 - d0)
  const pane = (right: number, deep: number, sx: number, sz: number) => {
    h.box('glass', right, 1.75, deep, sx > sz ? sx : 0.02, 3.2, sx > sz ? 0.02 : sz)
    h.box('dark', right, 3.42, deep, sx > sz ? sx : 0.09, 0.1, sx > sz ? 0.09 : sz)
    h.box('dark', right, 0.1, deep, sx > sz ? sx : 0.09, 0.2, sx > sz ? 0.09 : sz)
  }
  const posts: [number, number][] = []
  for (const [a, b] of [
    [d0, 18.6],
    [20.2, d1],
  ] as const) {
    pane(r0, (a + b) / 2, 0.02, b - a)
    for (let d = a; d <= b + 0.01; d += (b - a) / Math.round((b - a) / 1.35)) posts.push([r0, d])
  }
  pane((r0 + r1) / 2, d0, r1 - r0, 0.02)
  for (let r = r0; r <= r1 + 0.01; r += (r1 - r0) / 4) posts.push([r, d0])
  for (const [r, d] of posts) h.box('steel', r, 1.75, d, 0.09, 3.4, 0.09)
  h.box('cyan', r0 + 0.03, 3.5, (d0 + 18.6) / 2, 0.03, 0.03, 18.6 - d0)
  h.box('cyan', r0 + 0.03, 3.5, (20.2 + d1) / 2, 0.03, 0.03, d1 - 20.2)

  const [ir, id] = BENCH.island
  h.box('dark', ir, 0.425, id, 1.5, 0.85, 4.2)
  h.box('carbon', ir, 0.89, id, 1.62, 0.08, 4.32)
  h.box('steel', ir, 0.86, id, 1.66, 0.03, 4.36)
  h.box('cyan', ir, 0.07, id, 1.56, 0.03, 4.26)
  h.cyl('dark', ir, 0.935, id, 0.78, 0.02, 'y', 48)
  for (const k of [-1, 1]) for (const j of [-1, 1]) {
    h.cyl('carbon', ir + k * 1.35, 0.62, id + j * 1.0, 0.19, 0.06, 'y', 20)
    h.cyl('steel', ir + k * 1.35, 0.3, id + j * 1.0, 0.03, 0.6, 'y', 8)
    h.cyl('steel', ir + k * 1.35, 0.02, id + j * 1.0, 0.2, 0.04, 'y', 20)
  }

  const run = HW - 0.35
  h.box('dark', run, 0.45, 19.3, 0.7, 0.9, 10.2)
  for (let d = 14.6; d < 24.4; d += 0.95) h.box('steel', run - 0.36, 0.48, d + 0.45, 0.02, 0.78, 0.86)
  h.box('carbon', run, 0.93, 19.3, 0.74, 0.06, 10.3)
  h.box('steel', HW - 0.03, 1.7, 19.3, 0.04, 1.4, 10.2)
  h.box('dark', HW - 0.22, 2.55, 19.3, 0.36, 0.05, 10.2)
  h.box('cyan', HW - 0.4, 2.5, 19.3, 0.03, 0.03, 10)
  h.box('cyan', HW - 0.4, 1.02, 19.3, 0.03, 0.02, 10)

  // ---- the far end: behind the locked roll-up door (garageroom.tsx) a recess of pure black; its frame, purple LED outline and lock lamp
  h.zone = 'bay'
  h.box('void', 0, DOOR.h / 2, L + 0.2, 2 * DOOR.half, DOOR.h, 0.4)
  for (const s of [-1, 1]) {
    h.box('dark', s * (DOOR.half + 0.14), DOOR.h / 2 + 0.1, L - 0.1, 0.28, DOOR.h + 0.2, 0.3)
    h.box('purple', s * (DOOR.half - 0.02), DOOR.h / 2, L - 0.2, 0.04, DOOR.h - 0.1, 0.03)
  }
  h.box('dark', 0, DOOR.h + 0.14, L - 0.1, 2 * DOOR.half + 0.56, 0.3, 0.3)
  h.box('purple', 0, DOOR.h - 0.06, L - 0.2, 2 * DOOR.half - 0.1, 0.04, 0.03)
  h.box('plastic', DOOR.half + 0.9, 1.45, L - 0.04, 0.34, 0.5, 0.05)
  h.box('red', DOOR.half + 0.9, 1.58, L - 0.07, 0.16, 0.05, 0.015)

  // ---- the near wall's flanks: lockers
  for (const s of [-1, 1]) {
    h.box('dark', s * 7.3, 1.1, 0.4, 2.8, 2.2, 0.55)
    for (let i = 0; i < 4; i++) h.box('steel', s * (6.25 + i * 0.7), 1.1, 0.7, 0.62, 2.0, 0.02)
    h.box('carbon', s * 7.3, 2.24, 0.4, 2.9, 0.06, 0.6)
  }
  // ---- the equipment corner at the far left: stacks of tyres, drums, crates
  const tyre = new THREE.LatheGeometry(
    [[0.18, -0.12], [0.3, -0.12], [0.345, -0.08], [0.355, 0], [0.345, 0.08], [0.3, 0.12], [0.18, 0.12], [0.18, -0.12]].map(([x, y]) => new THREE.Vector2(x, y)),
    28,
  )
  for (const [right, deep, n] of TYRE_STACKS)
    for (let i = 0; i < n; i++) h.geo('tyre', tyre.clone().rotateY(i * 1.9), right + ((i * 37) % 5 - 2) * 0.012, 0.12 + i * 0.24, deep + ((i * 53) % 5 - 2) * 0.012)
  tyre.dispose()
  for (const [right, deep] of DRUMS) {
    h.cyl('dark', right, 0.45, deep, 0.29, 0.9, 'y', 20)
    for (const y of [0.2, 0.7]) h.cyl('steel', right, y, deep, 0.3, 0.035, 'y', 20)
    h.cyl('steel', right, 0.905, deep, 0.28, 0.02, 'y', 20)
  }
  for (const [right, deep, level] of CRATES) {
    h.box('dark', right, 0.3 + level * 0.62, deep, 0.9, 0.6, 0.65)
    h.box('carbon', right, 0.62 + level * 0.62, deep, 0.94, 0.04, 0.69)
  }
  props(h)
  return h.done()
}

/** Everything standing along the walls: shelving with crates and tyres, helmets, wheels on the wall, red roller cabinets, extinguishers. */
/**
 * The storage wall on the far wall's left, beside the tool wall: two tall closed cabinets (cases and
 * accessories), a backlit glass-front display (replica rifles, helmets, collector pieces), and a 2 m
 * workbench on a drawer base with a pegboard. Dark brushed metal and carbon, soft cool LED edges.
 * Its front is 0.6 m off the wall; the walkway in front of it and round the turntable stays clear.
 */
function storageWall(h: Hall) {
  const back = L
  const D = STORAGE.depth
  const front = back - D
  const mid = back - D / 2
  const TOP = STORAGE.top
  // Plinth and a continuous top, so the run reads as one piece of joinery.
  h.box('carbon', (STORAGE.r0 + STORAGE.r1) / 2, 0.05, mid, STORAGE.r1 - STORAGE.r0, 0.1, D - 0.04)
  // A tall cabinet: two doors, a recessed pull each, a shadow gap between them.
  let r = STORAGE.r0
  {
    const w = 0.9
    const c = r + w / 2
    h.box('dark', c, 0.1 + (TOP - 0.1) / 2, mid, w - 0.01, TOP - 0.1, D)
    for (const k of [-1, 1]) {
      h.box('steel', c + k * (w / 4), 0.1 + (TOP - 0.1) / 2, front - 0.005, w / 2 - 0.02, TOP - 0.16, 0.012)
      h.box('dark', c + k * 0.035, 1.15, front - 0.02, 0.018, 0.5, 0.02)
    }
    r += w
  }
  // The gun wall, gun-shop style: a slatwall panel with replica rifles hung level in rows on pegs,
  // lit from a strip along its head, over a glass display counter with pistols and ammunition boxes.
  const dw = 3.2
  const dc = r + dw / 2
  const COUNTER = 0.95
  const slat0 = COUNTER + 0.08
  // Slatwall: a brushed panel with a dark groove every 10 cm, in a dark frame.
  h.box('steel', dc, (slat0 + TOP) / 2, back - 0.02, dw - 0.08, TOP - slat0, 0.03)
  for (let y = slat0 + 0.08; y < TOP - 0.04; y += 0.1) h.box('dark', dc, y, back - 0.04, dw - 0.1, 0.012, 0.012)
  for (const k of [-1, 1]) h.box('dark', dc + k * (dw / 2 - 0.03), (slat0 + TOP) / 2 + 0.02, back - 0.04, 0.06, TOP - slat0 + 0.04, 0.06)
  h.box('dark', dc, TOP + 0.01, back - 0.09, dw, 0.06, 0.18)
  h.box('cool', dc, TOP - 0.03, back - 0.15, dw - 0.12, 0.012, 0.014)
  // Rifles, muzzles to the right, on two pegs each. Two patterns: a carbine (collapsed stock, long
  // handguard, curved magazine, optic) and a precision rifle (solid stock, long barrel, box magazine, big scope).
  const gun = (y: number, at: number, len: number, kind: number) => {
    const d = back - 0.09
    const furn = kind % 3 === 2 ? 'rubber' : 'dark'
    for (const k of [-1, 1]) h.box('steel', at + k * len * 0.2, y - 0.08, back - 0.05, 0.018, 0.018, 0.09)
    if (kind % 2 === 0) {
      // Carbine.
      h.geo(furn, new THREE.BoxGeometry(len * 0.2, 0.12, 0.045).rotateZ(-0.06), at - len * 0.39, y - 0.01, d)
      h.box('dark', at - len * 0.12, y + 0.015, d, len * 0.34, 0.09, 0.055)
      h.box(furn, at + len * 0.19, y + 0.015, d, len * 0.3, 0.08, 0.06)
      for (let i = 0; i < 5; i++) h.box('steel', at + len * (0.07 + i * 0.055), y + 0.015, d + 0.031, 0.02, 0.03, 0.004)
      h.cyl('steel', at + len * 0.42, y + 0.02, d, 0.013, len * 0.18, 'x', 8)
      h.geo('dark', new THREE.BoxGeometry(0.05, 0.17, 0.03).rotateZ(-0.28), at - len * 0.02, y - 0.1, d)
      h.geo('dark', new THREE.BoxGeometry(0.04, 0.1, 0.035).rotateZ(0.3), at - len * 0.23, y - 0.07, d)
      h.cyl('dark', at - len * 0.1, y + 0.1, d, 0.026, len * 0.17, 'x', 12)
      h.box('dark', at - len * 0.1, y + 0.07, d, 0.05, 0.03, 0.03)
    } else {
      // Precision rifle.
      h.geo(furn, new THREE.BoxGeometry(len * 0.36, 0.12, 0.05).rotateZ(0.06), at - len * 0.31, y - 0.02, d)
      h.box('dark', at - len * 0.04, y + 0.015, d, len * 0.22, 0.07, 0.05)
      h.cyl('steel', at + len * 0.3, y + 0.02, d, 0.016, len * 0.42, 'x', 8)
      h.box('dark', at + len * 0.505, y + 0.02, d, 0.05, 0.04, 0.04)
      h.box('dark', at - len * 0.03, y - 0.06, d, 0.07, 0.07, 0.035)
      h.cyl('dark', at - len * 0.05, y + 0.105, d, 0.03, len * 0.28, 'x', 12)
      for (const k of [-1, 1]) h.cyl('dark', at - len * 0.05 + k * len * 0.15, y + 0.105, d, 0.04, 0.04, 'x', 14)
      h.box('dark', at - len * 0.05, y + 0.065, d, 0.04, 0.035, 0.03)
    }
  }
  let g = 0
  for (const y of [1.32, 1.74, 2.14])
    for (let c = 0; c < 3; c++) {
      const len = [1.0, 0.86, 1.06][(g + c) % 3]
      gun(y, dc + (c - 1) * 1.02, len, g)
      g++
    }
  // The counter: a dark plinth, a glass case on steel posts with a glass top, lit under its front
  // edge; inside on dark felt, pistols in a row and boxes of rounds.
  const cf = front + 0.02
  h.box('dark', dc, 0.15, mid, dw - 0.04, 0.2, D - 0.02)
  h.box('carbon', dc, 0.27, mid, dw - 0.08, 0.03, D - 0.06)
  h.box('glass', dc, (0.28 + COUNTER) / 2, cf, dw - 0.06, COUNTER - 0.29, 0.012)
  h.box('glass', dc, COUNTER, mid, dw - 0.04, 0.015, D - 0.02)
  for (const k of [-1, 1]) h.box('glass', dc + k * (dw / 2 - 0.03), (0.28 + COUNTER) / 2, mid, 0.012, COUNTER - 0.29, D - 0.04)
  for (const k of [-1, 0, 1]) h.box('steel', dc + k * (dw / 2 - 0.02), (0.28 + COUNTER) / 2, cf, 0.025, COUNTER - 0.27, 0.025)
  h.box('steel', dc, COUNTER + 0.012, cf, dw, 0.02, 0.025)
  h.box('cool', dc, COUNTER - 0.03, cf + 0.03, dw - 0.1, 0.01, 0.012)
  h.box('carbon', dc, 0.58, mid, dw - 0.1, 0.02, D - 0.1)
  for (let i = 0; i < 8; i++) {
    const at = dc - dw / 2 + 0.25 + i * 0.38
    const z = mid - 0.04
    if (i % 4 === 3) {
      for (const [k, kind] of [[-0.07, 'paintRed'], [0.07, 'paintYellow']] as const) h.box(kind, at + k, 0.63, z, 0.12, 0.08, 0.18)
      continue
    }
    h.box('dark', at, 0.6, z, 0.2, 0.025, 0.045)
    h.geo('dark', new THREE.BoxGeometry(0.035, 0.025, 0.09).rotateY(0.25), at - 0.08, 0.6, z + 0.05)
    h.box('steel', at + 0.03, 0.62, z, 0.12, 0.012, 0.04)
  }
  // Lower shelf: boxes of rounds stacked two deep.
  for (let i = 0; i < 12; i++) h.box(i % 3 === 0 ? 'paintRed' : i % 3 === 1 ? 'plastic' : 'paintYellow', dc - dw / 2 + 0.2 + i * 0.255, 0.34, mid, 0.18, 0.1, 0.24)
  r += dw
  // The workbench: drawer base (eight drawers in two stacks), a thick worktop, a pegboard behind with a light under its shelf.
  const bw = STORAGE.r1 - r
  const bc = r + bw / 2
  h.box('dark', bc, 0.47, mid + 0.03, bw - 0.02, 0.74, D - 0.06)
  for (const k of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const y = 0.22 + i * 0.18
      h.box('steel', bc + k * (bw / 4), y, front + 0.02, bw / 2 - 0.06, 0.15, 0.012)
      h.box('dark', bc + k * (bw / 4), y + 0.03, front + 0.005, 0.22, 0.016, 0.02)
    }
  // Worktop: deeper than the base so you can stand at it, its front edge in steel.
  h.box('carbon', bc, 0.9, back - 0.36, bw, 0.05, 0.72)
  h.box('steel', bc, 0.9, back - 0.72, bw, 0.05, 0.02)
  h.box('steel', bc, 1.55, back - 0.02, bw - 0.1, 1.1, 0.02)
  h.box('dark', bc, 2.12, back - 0.13, bw - 0.1, 0.03, 0.24)
  h.box('cool', bc, 2.1, back - 0.24, bw - 0.2, 0.01, 0.012)
  let n = 7
  for (const y of [1.85, 1.45]) for (let d = r + 0.25; d < STORAGE.r1 - 0.2; d += 0.32) farTool(h, n++, d, y, back - 0.05)
  // A vise at one end of the worktop, a parts tray at the other.
  h.box('steel', r + 0.3, 1.0, back - 0.62, 0.16, 0.12, 0.2)
  h.box('dark', STORAGE.r1 - 0.4, 0.95, back - 0.4, 0.4, 0.05, 0.28)
}

/** A tool hung on the far wall's pegboard, facing into the room (`tool` hangs them on the left wall). */
function farTool(h: Hall, type: number, right: number, y: number, deep: number) {
  switch (type % 4) {
    case 0:
      h.box('steel', right, y, deep, 0.03, 0.26, 0.02)
      h.box('steel', right, y + 0.14, deep, 0.07, 0.04, 0.02)
      break
    case 1:
      h.box('paintRed', right, y - 0.06, deep, 0.035, 0.12, 0.03)
      h.box('steel', right, y + 0.06, deep, 0.012, 0.13, 0.012)
      break
    case 2:
      h.box('steel', right, y, deep, 0.025, 0.22, 0.015)
      h.box('dark', right, y - 0.1, deep, 0.05, 0.06, 0.03)
      break
    default:
      h.box('paintYellow', right, y - 0.04, deep, 0.06, 0.1, 0.04)
      h.box('dark', right, y + 0.06, deep, 0.04, 0.08, 0.03)
  }
}

function props(h: Hall) {
  h.zone = 'bay'
  const rnd = (i: number) => {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
    return x - Math.floor(x)
  }
  // Shelving down the right wall between the entrance and the workbench: three bays, four shelves.
  const sx = HW - 0.34
  const bays = [3.5, 6.4, 9.3]
  const shelves = [0.4, 1.05, 1.7, 2.35]
  for (const d of [bays[0] - 1.45, ...bays.map((b) => b + 1.45)]) for (const dx of [-0.25, 0.25]) h.box('dark', sx + dx, 1.3, d, 0.05, 2.6, 0.05)
  let n = 0
  for (const d of bays) {
    for (const y of shelves) {
      h.box('steel', sx, y, d, 0.55, 0.035, 2.9)
      let at = d - 1.3
      while (at < d + 1.2) {
        const r = rnd(++n)
        const w = 0.22 + r * 0.3
        const t = Math.floor(rnd(n + 91) * 4)
        const hh = 0.14 + rnd(n + 7) * 0.26
        if (y === shelves[0] && t === 3) h.geo('tyre', new THREE.TorusGeometry(0.27, 0.11, 8, 20).rotateY(Math.PI / 2), sx, y + 0.17, at + 0.12)
        else if (t === 0) h.box('paintRed', sx, y + 0.02 + hh / 2, at + w / 2, 0.4, hh, w)
        else if (t === 1) h.box('plastic', sx, y + 0.02 + hh / 2, at + w / 2, 0.42, hh, w)
        else if (t === 2) h.box('paintYellow', sx, y + 0.02 + hh / 2, at + w / 2, 0.38, hh * 0.8, w)
        else h.geo('carbon', new THREE.SphereGeometry(0.13, 14, 10), sx, y + 0.16, at + 0.13)
        at += w + 0.06 + rnd(n + 3) * 0.12
      }
    }
  }
  // Alloy wheels on the wall above the shelves.
  const wheel = new THREE.LatheGeometry([[0.2, -0.1], [0.32, -0.1], [0.36, -0.06], [0.37, 0], [0.36, 0.06], [0.32, 0.1], [0.2, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 28).rotateZ(Math.PI / 2)
  for (let i = 0; i < 5; i++) {
    const d = 2.4 + i * 1.7
    h.geo('tyre', wheel.clone(), HW - 0.14, 3.35, d)
    h.cyl('steel', HW - 0.14, 3.35, d, 0.22, 0.12, 'x', 20)
    h.cyl('dark', HW - 0.08, 3.35, d, 0.06, 0.06, 'x', 12)
  }
  wheel.dispose()
  // Red roller cabinets by the entrance on the display-wall side, with a worktop and drawer fronts.
  for (const d of [1.1, 1.95]) {
    const r = -(HW - 0.45)
    h.box('paintRed', r, 0.5, d, 0.62, 1.0, 0.8)
    h.box('carbon', r, 1.02, d, 0.66, 0.045, 0.84)
    for (const y of [0.2, 0.4, 0.6, 0.8]) h.box('steel', r + 0.32, y, d, 0.015, 0.012, 0.5)
    for (const y of [0.3, 0.5, 0.7, 0.9]) h.box('dark', r + 0.315, y - 0.1, d, 0.012, 0.01, 0.76)
  }
  // Fire extinguishers on the walls.
  for (const [r, d] of [[HW - 0.12, 11.5], [-(HW - 0.13), 4.0]] as const) {
    h.cyl('paintRed', r, 0.95, d, 0.075, 0.42, 'y', 14)
    h.cyl('steel', r, 1.2, d, 0.03, 0.08, 'y', 10)
    h.box('dark', r, 1.1, d, 0.02, 0.04, 0.1)
  }
  // A trolley jack and a few jerrycans by the shelving.
  h.box('paintRed', HW - 1.3, 0.13, 11.8, 0.28, 0.16, 0.8)
  h.cyl('steel', HW - 1.3, 0.22, 11.4, 0.05, 0.3, 'z', 10)
  for (let i = 0; i < 3; i++) h.box('paintYellow', HW - 1.1, 0.22, 12.6 + i * 0.28, 0.2, 0.44, 0.22)
}

/** The polished floor, with UVs for four-metre tiles. */
export function floorGeometry() {
  const g = new THREE.PlaneGeometry(2 * HW, L)
  g.rotateX(-Math.PI / 2)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * HW) / 4, (uv.getY(i) * L) / 4)
  g.translate(0, 0, GARAGE.z0 + L / 2)
  return g
}

/** What can't be walked through, as circles (x, z, r): the cases, the tool chest, the bench and island, the glass. */
export function hallSolids() {
  const out: [number, number, number][] = []
  const at = (right: number, deep: number, r: number) => {
    const [x, z] = hallToWorld(right, deep)
    out.push([x, z, r])
  }
  const line = (r0: number, d0: number, r1: number, d1: number, rad: number, step: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(r1 - r0, d1 - d0) / step))
    for (let i = 0; i <= n; i++) at(r0 + ((r1 - r0) * i) / n, d0 + ((d1 - d0) * i) / n, rad)
  }
  for (const d of CASES) line(-HW + 0.55, d - 1.2, -HW + 0.55, d + 1.2, 0.6, 0.8)
  line(-HW + 0.4, TOOLS.deep - 1.1, -HW + 0.4, TOOLS.deep + 1.1, 0.45, 0.7)
  line(HW - 0.4, 14.2, HW - 0.4, 24.4, 0.5, 0.8)
  line(BENCH.island[0], BENCH.island[1] - 1.9, BENCH.island[0], BENCH.island[1] + 1.9, 0.85, 0.7)
  line(BENCH.right0, BENCH.deep0, BENCH.right0, 18.6, 0.22, 0.5)
  line(BENCH.right0, 20.2, BENCH.right0, BENCH.deep1, 0.22, 0.5)
  line(BENCH.right0, BENCH.deep0, BENCH.right1, BENCH.deep0, 0.22, 0.5)
  for (const s of [-1, 1]) line(s * 6.2, 0.45, s * 8.4, 0.45, 0.5, 0.8)
  line(HW - 0.45, 2.0, HW - 0.45, 10.8, 0.45, 0.7)
  line(-(HW - 0.45), 1.1, -(HW - 0.45), 1.95, 0.5, 0.5)
  line(STORAGE.r0 + 0.3, L - 0.42, STORAGE.r1 - 0.3, L - 0.42, 0.42, 0.6)
  for (const [right, deep] of TYRE_STACKS) at(right, deep, 0.5)
  for (const [right, deep] of DRUMS) at(right, deep, 0.45)
  for (const [right, deep] of CRATES) at(right, deep, 0.7)
  return out
}
