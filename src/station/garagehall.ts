import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BEAMS, BENCH, CASES, CEIL, CRATES, DOOR, DRUMS, HERO, LUMINOUS, STRIP_Y, STRIPS, TOOLS, TYRE_STACKS } from './garage'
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

export type Kind = 'concrete' | 'wall' | 'steel' | 'dark' | 'carbon' | 'rubber' | 'tyre' | 'glass' | 'cool' | 'amber' | 'cyan' | 'blue' | 'red' | 'sky' | 'void'
const TILE: Partial<Record<Kind, number>> = { concrete: 4, wall: 4, steel: 2, dark: 2, carbon: 0.9, rubber: 1.2, tyre: 1.2 }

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

  // ---- the hero turntable
  h.cyl('carbon', HERO[0], 0.06, HERO[1], 2.7, 0.12, 'y', 64)
  h.ring('cyan', HERO[0], 0.125, HERO[1], 2.42, 2.52)
  h.ring('cool', HERO[0], 0.125, HERO[1], 2.64, 2.68)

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

  // ---- the far end: where the roll-up door was, a recess of pure black, the end of the hall lost in the dark
  h.zone = 'bay'
  h.box('void', 0, DOOR.h / 2, L + 0.2, 2 * DOOR.half, DOOR.h, 0.4)
  h.box('void', 0, DOOR.h / 2, L - 0.05, 2 * DOOR.half + 0.2, DOOR.h + 0.2, 0.02)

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
  return h.done()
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
  for (const [right, deep] of TYRE_STACKS) at(right, deep, 0.5)
  for (const [right, deep] of DRUMS) at(right, deep, 0.45)
  for (const [right, deep] of CRATES) at(right, deep, 0.7)
  return out
}
