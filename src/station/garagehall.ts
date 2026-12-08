import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ARCADE, BEAMS, CASES, CEIL, CRATES, DOOR, DRUMS, HERO, LUMINOUS, STORAGE, STRIP_Y, STRIPS, SWITCHES, TOOLS, TYRE_STACKS, WORKBAY } from './garage'
import { GUN_LENGTH, hook, longGun, pistol, placed, type GunKind, type Part } from './garageguns'
import type { ZoneName } from './garagemats'
import { GARAGE, hallToWorld, type Solid } from './layout'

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

/** Mirror a geometry front to back (local z), keeping its faces the right way out. */
function mirrorZ(g: THREE.BufferGeometry) {
  g.scale(1, 1, -1)
  const idx = g.index
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1)
      idx.setX(i + 1, idx.getX(i + 2))
      idx.setX(i + 2, b)
    }
    return
  }
  for (const attr of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    for (let i = 0; i + 2 < attr.count; i += 3) {
      for (let c = 0; c < attr.itemSize; c++) {
        const b = attr.getComponent(i + 1, c)
        attr.setComponent(i + 1, c, attr.getComponent(i + 2, c))
        attr.setComponent(i + 2, c, b)
      }
    }
  }
}

class Hall {
  /** The zone whose light probe lights what is added next. */
  zone: ZoneName = 'bay'
  private parts = new Map<string, THREE.BufferGeometry[]>()
  private m = new THREE.Matrix4()

  /** While set, what is added is mirrored in `deep` about this line's half (deep → flip - deep): the storage wall, built for the far wall, stands on the near one. */
  flip: number | null = null

  private put(kind: Kind, g: THREE.BufferGeometry, right: number, y: number, deep: number, rz = 0) {
    if (this.flip !== null) {
      mirrorZ(g)
      deep = this.flip - deep
    }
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

/** The gun wall's labels: their text and where they hang (world), facing the room. Filled by buildHall. */
export const GUN_LABELS: { text: string; x: number; y: number; z: number }[] = []

export function buildHall(): HallPart[] {
  const h = new Hall()

  // ---- shell: side walls, the near wall with the portal, the far wall with the door, the roof deck
  h.box('wall', -(HW + T / 2), H / 2, L / 2, T, H, L + 2 * T)
  h.box('wall', HW + T / 2, H / 2, L / 2, T, H, L + 2 * T)
  const DR = DOOR.right
  for (const s of [-1, 1]) h.box('wall', s * ((HW + T + P) / 2), H / 2, -T / 2, HW + T - P, H, T)
  // The far wall either side of the door, which is on the drive aisle's line, not the middle.
  for (const [a, b] of [[-HW - T, DR - DOOR.half], [DR + DOOR.half, HW + T]]) h.box('wall', (a + b) / 2, H / 2, L + T / 2, b - a, H, T)
  h.box('wall', 0, (GARAGE.portal.h + H) / 2, -T / 2, 2 * P, H - GARAGE.portal.h, T)
  h.box('wall', DR, (DOOR.h + H) / 2, L + T / 2, 2 * DOOR.half, H - DOOR.h, T)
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

  // ---- the Tumbler's turntable, flush in its recess (7.2 m across)
  h.cyl('carbon', HERO[0], 0.01, HERO[1], 3.6, 0.02, 'y', 72)
  h.ring('purple', HERO[0], 0.022, HERO[1], 3.25, 3.33)
  h.ring('blue', HERO[0], 0.022, HERO[1], 3.52, 3.6)

  // ---- the walking path: a rubber strip from the portal down the right of the drive aisle, steel edges
  {
    const r0 = 2.4
    const r1 = 4.8
    const d1 = 26.5
    h.box('rubber', (r0 + r1) / 2, 0.006, d1 / 2, r1 - r0, 0.012, d1)
    for (const r of [r0, r1]) h.box('steel', r, 0.008, d1 / 2, 0.06, 0.016, d1)
  }

  // ---- the armour: a full-height glass case in its own niche against the near wall, front to the hall (the amber probe)
  h.zone = 'wall'
  for (const { right: c, deep: d } of CASES) {
    const m = d + 0.55
    h.box('dark', c, 2.3, d + 0.03, 2.7, 4.6, 0.06)
    h.box('carbon', c, 0.175, m, 2.3, 0.35, 1.1)
    h.box('steel', c, 1.98, d + 0.05, 2.2, 3.3, 0.06)
    h.box('dark', c, 3.78, m, 2.35, 0.3, 1.15)
    h.box('cool', c, 3.61, m + 0.05, 1.9, 0.03, 0.6)
    for (const k of [-1, 1]) {
      h.box('steel', c + k * 1.2, 1.98, m, 0.1, 3.5, 1.1)
      h.box('amber', c + k * 1.14, 1.98, m + 0.5, 0.03, 3.2, 0.03)
    }
    h.box('glass', c, 1.98, d + 1.12, 2.3, 3.25, 0.02)
  }
  const wall = -HW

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

  // The storage and gun wall is built for a far wall: mirrored, it stands on the work bay's near wall.
  h.flip = L
  storageWall(h)
  h.flip = null

  workBay(h)
  // ---- the far end: behind the locked roll-up door (garageroom.tsx) a recess of pure black; its frame, purple LED outline and lock lamp
  h.zone = 'bay'
  h.box('void', DR, DOOR.h / 2, L + 0.2, 2 * DOOR.half, DOOR.h, 0.4)
  for (const s of [-1, 1]) {
    h.box('dark', DR + s * (DOOR.half + 0.14), DOOR.h / 2 + 0.1, L - 0.1, 0.28, DOOR.h + 0.2, 0.3)
    h.box('purple', DR + s * (DOOR.half - 0.02), DOOR.h / 2, L - 0.2, 0.04, DOOR.h - 0.1, 0.03)
  }
  h.box('dark', DR, DOOR.h + 0.14, L - 0.1, 2 * DOOR.half + 0.56, 0.3, 0.3)
  h.box('purple', DR, DOOR.h - 0.06, L - 0.2, 2 * DOOR.half - 0.1, 0.04, 0.03)
  h.box('plastic', DR + DOOR.half + 0.9, 1.45, L - 0.04, 0.34, 0.5, 0.05)
  h.box('red', DR + DOOR.half + 0.9, 1.58, L - 0.07, 0.16, 0.05, 0.015)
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
  GUN_LABELS.length = 0
  const back = L
  const D = STORAGE.depth
  const front = back - D
  const mid = back - D / 2
  const TOP = STORAGE.top
  // A gun's label, in the world (drawn by garageroom.tsx): the storage wall is built mirrored onto the near wall.
  const label = (text: string, right: number, y: number, deep: number) => {
    const [x, z] = hallToWorld(right, h.flip !== null ? h.flip - deep : deep)
    GUN_LABELS.push({ text, x, y, z })
  }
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
  // Rifles, muzzles to the right, each resting on two slatwall hooks with a label under it: a carbine (red dot,
  // curved magazine), a precision rifle (long scope, chassis stock, folded bipod) and a pump shotgun (garageguns.ts).
  const turn = new THREE.Matrix4()
  const setParts = (parts: Part[], right: number, y: number, deep: number) => {
    for (const [kind, g] of parts) h.geo(kind, g, right, y, deep)
  }
  // Where each kind's underside meets a hook (local x, y), and what its label says.
  const REST: Record<GunKind, [number, number][]> = {
    carbine: [[-0.34, -0.045], [0.2, -0.009]],
    precision: [[-0.42, -0.09], [0.25, -0.047]],
    shotgun: [[-0.35, -0.088], [0.3, -0.034]],
  }
  const NAME: Record<GunKind, string> = { carbine: 'CARBINE  ·  5.56  ·  14.5 IN', precision: 'PRECISION  ·  .308  ·  24 IN', shotgun: 'PUMP  ·  12 GA  ·  18.5 IN' }
  const LEN: Record<GunKind, number> = { carbine: 0.84, precision: 1.05, shotgun: 0.92 }
  const wallFace = back - 0.036
  const ROWS: GunKind[][] = [
    ['carbine', 'precision', 'shotgun'],
    ['shotgun', 'precision', 'carbine'],
    ['carbine', 'precision', 'carbine'],
  ]
  ;[1.32, 1.74, 2.14].forEach((y, row) =>
    ROWS[row].forEach((kind, c) => {
      const at = dc + (c - 1) * 1.02
      const k = LEN[kind] / GUN_LENGTH[kind]
      // The gun's +z side (bolt, ports) faces the room: turned half round, muzzle to the right.
      setParts(placed(longGun(kind, LEN[kind]), turn.makeRotationY(Math.PI)), at, y, back - 0.105)
      for (const [x, under] of REST[kind]) setParts(placed(hook(), turn.makeRotationY(Math.PI)), at + x * k, y + under * k + 0.007, wallFace)
      label(NAME[kind], at, y - 0.255, wallFace - 0.004)
    }),
  )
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
    // A pistol lying on its left side on the felt, turned a little each.
    setParts(placed(pistol(), turn.makeRotationY(Math.PI + (i % 2 ? 0.18 : -0.12)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))), at, 0.603, z)
  }
  // Lower shelf: boxes of rounds stacked two deep.
  for (let i = 0; i < 12; i++) h.box(i % 3 === 0 ? 'paintRed' : i % 3 === 1 ? 'plastic' : 'paintYellow', dc - dw / 2 + 0.2 + i * 0.255, 0.34, mid, 0.18, 0.1, 0.24)
  // On the counter, kept low so the bottom row stays in view: a precision rifle laid on its left side on two
  // felt blocks, and an open pistol case with its lid laid flat towards you.
  {
    const top = COUNTER + 0.008
    const flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
    for (const x of [-0.3, 0.25]) h.box('rubber', dc - 0.72 + x, top + 0.012, mid + 0.02, 0.06, 0.024, 0.1)
    setParts(placed(longGun('precision', 1.0), turn.makeRotationY(Math.PI + 0.1).multiply(flat)), dc - 0.72, top + 0.052, mid + 0.02)
    const cr = dc + 0.85
    h.box('plastic', cr, top + 0.035, mid + 0.14, 0.4, 0.07, 0.27)
    h.box('rubber', cr, top + 0.072, mid + 0.14, 0.38, 0.006, 0.25)
    setParts(placed(pistol(), turn.makeRotationY(Math.PI - 0.1).multiply(flat)), cr, top + 0.088, mid + 0.14)
    h.box('plastic', cr, top + 0.025, mid - 0.14, 0.4, 0.05, 0.27)
    h.box('rubber', cr, top + 0.052, mid - 0.14, 0.38, 0.006, 0.25)
    for (const k of [-1, 1]) h.box('steel', cr + k * 0.12, top + 0.05, mid, 0.04, 0.02, 0.02)
  }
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
  // On the worktop: a bench vise at its gun-wall end, a socket tray, a torque wrench, a mug, and a parts organiser against the pegboard.
  const wt = 0.925
  {
    const vr = r + 0.3
    const vd = back - 0.6
    h.box('dark', vr, wt + 0.015, vd + 0.04, 0.17, 0.03, 0.2)
    h.box('dark', vr, wt + 0.075, vd + 0.04, 0.1, 0.09, 0.16)
    for (const k of [-1, 1]) h.box('steel', vr, wt + 0.115, vd - 0.04 + k * 0.025, 0.16, 0.06, 0.02)
    h.cyl('steel', vr, wt + 0.075, vd - 0.12, 0.012, 0.12, 'z', 10)
    h.cyl('steel', vr, wt + 0.075, vd - 0.18, 0.006, 0.24, 'x', 8)
    for (const k of [-1, 1]) h.geo('steel', new THREE.SphereGeometry(0.014, 10, 8), vr + k * 0.12, wt + 0.075, vd - 0.18)
  }
  {
    const tr = r + 0.75
    const td = back - 0.42
    h.box('paintRed', tr, wt + 0.012, td, 0.34, 0.024, 0.13)
    for (let i = 0; i < 9; i++)
      for (const [k, s0] of [[-1, 0.008], [1, 0.011]] as const) h.cyl('steel', tr - 0.15 + i * 0.037, wt + 0.03 + s0, td + k * 0.03, s0 + i * 0.0012, 0.03 + s0, 'y', 10)
    h.cyl('steel', tr + 0.05, wt + 0.012, back - 0.62, 0.008, 0.46, 'x', 8)
    h.cyl('rubber', tr + 0.24, wt + 0.014, back - 0.62, 0.014, 0.12, 'x', 10)
    h.box('dark', tr - 0.19, wt + 0.014, back - 0.62, 0.05, 0.022, 0.04)
  }
  {
    const mr = STORAGE.r1 - 0.75
    const md = back - 0.55
    h.cyl('plastic', mr, wt + 0.048, md, 0.04, 0.095, 'y', 16)
    h.geo('plastic', new THREE.TorusGeometry(0.026, 0.007, 8, 14, Math.PI).rotateZ(-Math.PI / 2), mr + 0.04, wt + 0.05, md)
  }
  {
    const or = STORAGE.r1 - 0.35
    const od = back - 0.12
    h.box('plastic', or, wt + 0.11, od, 0.34, 0.22, 0.16)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        h.box(j === 1 ? 'paintYellow' : 'paintRed', or - 0.12 + j * 0.12, wt + 0.03 + i * 0.05, od - 0.081, 0.1, 0.04, 0.004)
        h.box('steel', or - 0.12 + j * 0.12, wt + 0.03 + i * 0.05, od - 0.085, 0.03, 0.006, 0.006)
      }
  }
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
  // Alloy wheels on the wall over the Tumbler's recess.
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
  // A trolley jack and a few jerrycans in the work bay, by the tool wall.
  h.box('paintRed', -(HW - 1.3), 0.13, 8.2, 0.28, 0.16, 0.8)
  h.cyl('steel', -(HW - 1.3), 0.22, 7.8, 0.05, 0.3, 'z', 10)
  for (let i = 0; i < 3; i++) h.box('paintYellow', -(HW - 0.5), 0.22, 7.6 + i * 0.28, 0.2, 0.44, 0.22)
}

/**
 * The work bay on the left as you come in: a rubber floor, an empty two-post lift in its own hatched
 * clearance, a painted kerb line between the lift and the strip along the near wall (where the
 * storage and gun wall and the arcade machine stand, with room to stand and play), lit by the blue probe.
 */
function workBay(h: Hall) {
  h.zone = 'bench'
  const { right0: r0, right1: r1, deep0: d0, deep1: d1, kerb } = WORKBAY
  h.box('rubber', (r0 + r1) / 2, 0.006, (d0 + d1) / 2, r1 - r0, 0.012, d1 - d0)
  h.box('paintYellow', (r0 + r1) / 2, 0.014, kerb, r1 - r0 - 0.6, 0.012, 0.12)

  // The lift: two posts with an overhead beam, carriages, two swing arms each with rubber pads, all lowered; a hatched clearance round it.
  const [lr, ld] = WORKBAY.lift
  const span = 1.75
  for (const k of [-1, 1]) {
    const r = lr + k * span
    h.box('steel', r, 0.02, ld, 0.7, 0.04, 0.7)
    h.box('paintRed', r, 1.9, ld, 0.32, 3.8, 0.38)
    h.box('dark', r - k * 0.22, 0.75, ld, 0.14, 0.5, 0.5)
    for (const j of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.12, 0.08, 1.5)
      g.rotateY(j * k * 0.45)
      h.geo('steel', g, r - k * 0.75, 0.55, ld + j * 0.62)
      h.box('rubber', r - k * 1.3, 0.61, ld + j * 1.15, 0.22, 0.05, 0.22)
    }
  }
  h.box('paintRed', lr, 3.85, ld, 2 * span + 0.32, 0.22, 0.3)
  const cl = { r0: lr - 3.1, r1: lr + 3.1, d0: ld - 2.6, d1: ld + 2.6 }
  for (const [r, d, sx, sz] of [
    [(cl.r0 + cl.r1) / 2, cl.d0, cl.r1 - cl.r0, 0.1],
    [(cl.r0 + cl.r1) / 2, cl.d1, cl.r1 - cl.r0, 0.1],
    [cl.r0, (cl.d0 + cl.d1) / 2, 0.1, cl.d1 - cl.d0],
    [cl.r1, (cl.d0 + cl.d1) / 2, 0.1, cl.d1 - cl.d0],
  ] as const)
    h.box('paintYellow', r, 0.016, d, sx, 0.012, sz)

  // The arcade machine: a cabinet with a lit screen, a marquee, a control deck and two stools' worth of room in front.
  const { right: ar, deep: ad } = ARCADE
  h.box('dark', ar, 0.95, ad, 0.78, 1.9, 0.8)
  h.box('carbon', ar, 1.55, ad + 0.36, 0.7, 0.62, 0.12)
  h.box('blue', ar, 1.56, ad + 0.43, 0.56, 0.44, 0.01)
  h.box('purple', ar, 2.02, ad + 0.38, 0.7, 0.16, 0.04)
  h.box('carbon', ar, 1.0, ad + 0.55, 0.76, 0.08, 0.4)
  for (const k of [-1, 1]) {
    h.cyl('red', ar + k * 0.17, 1.07, ad + 0.6, 0.03, 0.06, 'y', 10)
    h.cyl('steel', ar + k * 0.17, 1.1, ad + 0.5, 0.012, 0.14, 'y', 8)
  }
  h.box('paintRed', ar - 0.41, 0.95, ad, 0.03, 1.9, 0.8)
  h.box('paintRed', ar + 0.41, 0.95, ad, 0.03, 1.9, 0.8)
  tyreRack(h)
  toolChest(h)
  h.zone = 'bay'
}

/** The tyre rack against the work bay's side wall, past the jack: two steel end frames, three levels of bars, a set of tyres standing on each. */
export const TYRE_RACK = { right: -(HW - 0.32), deep: 10.3, len: 1.9, depth: 0.6 }
function tyreRack(h: Hall) {
  const { right: rr, deep: rd, len } = TYRE_RACK
  for (const k of [-1, 1]) {
    for (const s of [-1, 1]) h.box('dark', rr + s * 0.26, 1.1, rd + k * (len / 2), 0.05, 2.2, 0.05)
    for (const y of [0.15, 0.9, 1.65]) h.box('dark', rr, y, rd + k * (len / 2), 0.57, 0.04, 0.05)
  }
  const tyre = new THREE.LatheGeometry([[0.2, -0.1], [0.3, -0.1], [0.33, -0.06], [0.34, 0], [0.33, 0.06], [0.3, 0.1], [0.2, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 24).rotateX(Math.PI / 2)
  for (const y of [0.15, 0.9, 1.65]) {
    for (const s of [-1, 1]) h.cyl('steel', rr + s * 0.14, y, rd, 0.016, len, 'z', 8)
    for (let i = 0; i < 6; i++) h.geo('tyre', tyre.clone(), rr, y + 0.35, rd - len / 2 + 0.2 + i * 0.3)
  }
  tyre.dispose()
}

/** A mechanic's rolling tool chest by the lift, drawers towards it: a roller cabinet with a top chest, steel pulls, casters. */
export const TOOL_CHEST = { right: -7.65, deep: 7.2, w: 1.0, d: 0.48 }
function toolChest(h: Hall) {
  const { right: cr, deep: cd, w, d } = TOOL_CHEST
  const face = cr - d / 2
  h.box('paintRed', cr, 0.52, cd, d, 0.84, w)
  h.box('carbon', cr, 0.955, cd, d + 0.02, 0.03, w + 0.02)
  h.box('paintRed', cr + 0.03, 1.18, cd, d - 0.06, 0.42, w - 0.02)
  h.box('dark', cr + 0.03, 1.405, cd, d - 0.04, 0.03, w)
  for (const [y0, n, hgt] of [[0.18, 5, 0.15], [1.0, 4, 0.085]] as const)
    for (let i = 0; i < n; i++) {
      const y = y0 + i * (hgt + 0.01) + hgt / 2
      const f = y0 > 0.5 ? face + 0.03 : face
      h.box('dark', f - 0.002, y - hgt / 2 - 0.004, cd, 0.006, 0.006, w - 0.04)
      h.box('steel', f - 0.012, y + hgt * 0.25, cd, 0.014, 0.014, w * 0.7)
    }
  for (const k of [-1, 1]) for (const s of [-1, 1]) h.cyl('dark', cr + s * 0.17, 0.05, cd + k * 0.42, 0.045, 0.035, 'z', 12)
  h.cyl('steel', cr + d / 2 + 0.04, 0.85, cd, 0.012, w - 0.1, 'z', 8)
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
  const out: Solid[] = []
  const at = (right: number, deep: number, r: number) => {
    const [x, z] = hallToWorld(right, deep)
    out.push([x, z, r])
  }
  // A run of things (cases, shelving) is one capsule, so its face is smooth to slide along.
  const line = (r0: number, d0: number, r1: number, d1: number, rad: number) => {
    const [x0, z0] = hallToWorld(r0, d0)
    const [x1, z1] = hallToWorld(r1, d1)
    out.push([x0, z0, x1, z1, rad])
  }
  // A box (rounded by `r`) round a footprint `wr` across by `wd` deep, so its corners stop you where they are seen.
  const box = (right: number, deep: number, wr: number, wd: number, r: number) => {
    const [x, z] = hallToWorld(right, deep)
    out.push([x, z, 1, 0, wr / 2 - r, wd / 2 - r, r])
  }
  // The armour case from its back to its glass, post to post.
  for (const c of CASES) box(c.right, c.deep + 0.57, 2.5, 1.14, 0.05)
  // The roller chest under the tool wall, and the two red roller cabinets by the entrance.
  box(-HW + 0.4, TOOLS.deep, 0.8, 2.27, 0.05)
  box(-(HW - 0.45), 1.525, 0.68, 1.7, 0.05)
  line(STORAGE.r0 + 0.3, 0.42, STORAGE.r1 - 0.3, 0.42, 0.42)
  // The arcade cabinet from its back to the front of its control deck; you stand at the deck to play.
  box(ARCADE.right, ARCADE.deep + 0.175, 0.84, 1.15, 0.05)
  // The tyre rack and the rolling tool chest.
  box(TYRE_RACK.right, TYRE_RACK.deep, TYRE_RACK.depth, TYRE_RACK.len + 0.05, 0.05)
  box(TOOL_CHEST.right + 0.01, TOOL_CHEST.deep, TOOL_CHEST.d + 0.1, TOOL_CHEST.w + 0.04, 0.05)
  // The lift's posts, to the edge of their base plates; its lowered arms can be stepped over.
  for (const k of [-1, 1]) box(WORKBAY.lift[0] + k * 1.75, WORKBAY.lift[1], 0.7, 0.7, 0.05)
  line(-(HW - 1.3), 7.8, -(HW - 0.5), 8.5, 0.45)
  for (const [right, deep] of TYRE_STACKS) at(right, deep, 0.5)
  for (const [right, deep] of DRUMS) at(right, deep, 0.45)
  for (const [right, deep] of CRATES) at(right, deep, 0.7)
  return out
}
