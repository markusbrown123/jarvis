import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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
    // Extruded outlines come unindexed; everything merged into one mesh must match the primitives, which are indexed.
    if (!g.index) g = mergeVertices(g)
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

  // ---- the Tumbler's turntable: the fixed parts. A steel rim round the turning deck (garagecars.tsx Turntable),
  // a shade above it with a rounded lip, and an LED ring set in the floor outside it.
  {
    const rim = new THREE.LatheGeometry(
      [[3.51, 0], [3.51, 0.05], [3.54, 0.062], [3.6, 0.062], [3.64, 0.045], [3.66, 0]].map(([r, y]) => new THREE.Vector2(r, y)),
      96,
    )
    h.geo('steel', rim, HERO[0], 0, HERO[1])
    // A plain steel groove round the deck, not a light: the car is the first thing you see.
    h.ring('steel', HERO[0], 0.004, HERO[1], 3.7, 3.74, false, 96)
  }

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
      // Tall cold-white bars down both front edges and up the back wall either side of the suit: a lit pod.
      h.box('cool', c + k * 1.14, 1.98, m + 0.5, 0.035, 3.2, 0.03)
      h.box('cool', c + k * 0.78, 2.0, d + 0.075, 0.05, 3.1, 0.03)
    }
    // Dark horizontal slats across the back wall between the bars, and a steel dais with a lit ring under the suit.
    for (let k = 0; k < 9; k++) h.box('carbon', c, 0.62 + k * 0.33, d + 0.07, 1.46, 0.035, 0.025)
    h.ring('steel', c, 0.352, m, 0, 0.44, false, 48)
    h.ring('cool', c, 0.354, m, 0.36, 0.385, false, 64)
    h.box('glass', c, 1.98, d + 1.12, 2.3, 3.25, 0.02)
  }
  const wall = -HW

  // ---- the tool wall: pegboard in an amber frame over the mechanic's bench (toolWall below)
  toolWall(h, wall)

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
  // The pegboard over it: screwdrivers in a rack and pliers on pegs, every one seated on its hook against the board.
  const board: Board = { wall: 'far', face: back - 0.03 }
  screwdriverRack(h, board, r + 0.55, 1.42, 7)
  for (let i = 0; i < 3; i++) pliers(h, board, r + 1.2 + i * 0.16, 1.78, i)
  // On the worktop (the vise is on the mechanic's bench under the tool wall): a socket tray, a torque wrench, a mug, and a parts organiser against the pegboard.
  const wt = 0.925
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

// ---------------------------------------------------------------- the mechanic's tools

/**
 * A wall to hang tools on: `u` runs along it, `n` out of it into the room. `side` is the work bay's side
 * wall (the tool wall, right = -HW + face); `far` is the far wall as the storage wall is built (mirrored onto
 * the near wall by Hall.flip). Tools are made in a frame with x along the wall, y up and z out of it.
 */
type Board = { wall: 'side' | 'far'; face: number }
function onBoard(h: Hall, b: Board, kind: Kind, g: THREE.BufferGeometry, u: number, y: number, n = 0) {
  if (b.wall === 'side') {
    g.rotateY(-Math.PI / 2)
    h.geo(kind, g, b.face + n, y, u)
  } else {
    g.rotateY(Math.PI)
    h.geo(kind, g, u, y, b.face - n)
  }
}
const boardBox = (h: Hall, b: Board, kind: Kind, u: number, y: number, n: number, sx: number, sy: number, sz: number) => onBoard(h, b, kind, new THREE.BoxGeometry(sx, sy, sz), u, y, n)
/** A peg out of the board, its tip `len` out. */
const peg = (h: Hall, b: Board, u: number, y: number, len = 0.05) => onBoard(h, b, 'steel', new THREE.CylinderGeometry(0.0035, 0.0035, len, 8).rotateX(Math.PI / 2), u, y, len / 2)

// ---- flat tool outlines, in metres: x along the board, y up (a tool's own frame, its peg at the origin)
type S = THREE.Shape
const V = (x: number, y: number) => new THREE.Vector2(x, y)
const poly = (pts: [number, number][]): S => new THREE.Shape(pts.map(([x, y]) => V(x, y)))
const rectS = (x: number, y: number, w: number, hh: number) => poly([[x - w / 2, y - hh / 2], [x + w / 2, y - hh / 2], [x + w / 2, y + hh / 2], [x - w / 2, y + hh / 2]])
/** A disc, with a round hole through it if `hole` > 0. */
function discS(x: number, y: number, r: number, hole = 0): S {
  const s = new THREE.Shape().absarc(x, y, r, 0, Math.PI * 2, false)
  if (hole > 0) s.holes.push(new THREE.Path().absarc(x, y, hole, 0, Math.PI * 2, true))
  return s
}
/** A band of a ring from angle a0 round to a1 (counter-clockwise): an open spanner jaw, a C. */
function bandS(x: number, y: number, r0: number, r1: number, a0: number, a1: number): S {
  const s = new THREE.Shape()
  s.absarc(x, y, r1, a0, a1, false)
  s.absarc(x, y, r0, a1, a0, true)
  s.closePath()
  return s
}
/** A strip from (x0, y0) to (x1, y1), `w0` wide at its start and `w1` at its end. */
function stripS(x0: number, y0: number, w0: number, x1: number, y1: number, w1: number): S {
  const l = Math.hypot(x1 - x0, y1 - y0)
  const nx = -(y1 - y0) / l
  const ny = (x1 - x0) / l
  return poly([[x0 + (nx * w0) / 2, y0 + (ny * w0) / 2], [x1 + (nx * w1) / 2, y1 + (ny * w1) / 2], [x1 - (nx * w1) / 2, y1 - (ny * w1) / 2], [x0 - (nx * w0) / 2, y0 - (ny * w0) / 2]])
}
/** A rectangle with rounded corners. */
function roundS(x: number, y: number, w: number, hh: number, r: number): S {
  const s = new THREE.Shape()
  const [x0, x1, y0, y1] = [x - w / 2, x + w / 2, y - hh / 2, y + hh / 2]
  s.moveTo(x0 + r, y0)
  s.lineTo(x1 - r, y0)
  s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x1, y1 - r)
  s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false)
  s.lineTo(x0 + r, y1)
  s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x0, y0 + r)
  s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false)
  return s
}
/** Outlines made solid, `t` thick, centred on z = 0. */
const slab = (s: S | S[], t: number) => new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -t / 2)
/** A tool's painted outline on the board behind it, as on a shadow board: a light margin round each tool, so it reads from across the bay. */
const outline = (h: Hall, b: Board, shapes: S[], u: number, y: number) => onBoard(h, b, 'concrete', slab(shapes, 0.002), u, y, 0.002)
/** The margin of a painted outline round its tool. */
const M = 0.011

/** A combination spanner `len` long hanging by its ring end on a peg at (u, y): a ring, a tapered shaft and an open jaw angled 15°. */
function wrench(h: Hall, b: Board, u: number, y: number, len: number) {
  const R = len * 0.085
  const hole = len * 0.05
  const cy = -hole + 0.004
  const jy = cy + R - len + R
  const shaft = (g: number) => stripS(0, cy - R * 0.6, len * 0.075 + 2 * g, 0, jy + R * 0.6, len * 0.06 + 2 * g)
  peg(h, b, u, y)
  onBoard(h, b, 'steel', slab([discS(0, cy, R, hole), shaft(0), bandS(0, jy, len * 0.045, R, -Math.PI / 2 + 0.26 + 0.75, -Math.PI / 2 + 0.26 - 0.75 + Math.PI * 2)], 0.008), u, y, 0.014)
  outline(h, b, [discS(0, cy, R + M), shaft(M), discS(0, jy, R + M)], u, y)
}

/** An adjustable spanner hanging by the hole in its handle: the handle, the head with its jaws open to one side, the knurled worm. */
function adjustable(h: Hall, b: Board, u: number, y: number, len: number) {
  const hole = len * 0.03
  const hy = -hole + 0.004
  const head = -len + len * 0.13
  const body = (g: number) => [discS(0, hy, len * 0.055 + g, g ? 0 : hole), stripS(0, hy, len * 0.1 + 2 * g, 0, head + len * 0.08, len * 0.13 + 2 * g)]
  peg(h, b, u, y)
  onBoard(h, b, 'steel', slab([...body(0), bandS(0, head, len * 0.05, len * 0.13, 0.62, Math.PI * 2 - 0.62)], 0.012), u, y, 0.016)
  onBoard(h, b, 'dark', new THREE.CylinderGeometry(len * 0.03, len * 0.03, len * 0.07, 12), u + len * 0.02, y + head + len * 0.03, 0.016)
  outline(h, b, [...body(M), discS(0, head, len * 0.13 + M)], u, y)
}

/** A rail of sockets sorted by size, smallest at the left: a red rail on two brackets, each socket on its clip, open end out. */
function socketRail(h: Hall, b: Board, u0: number, y: number, count: number, r0: number, r1: number) {
  const pitch = 0.012
  const radii = Array.from({ length: count }, (_, i) => r0 + ((r1 - r0) * i) / (count - 1))
  const len = radii.reduce((a, r) => a + 2 * r + pitch, pitch)
  outline(h, b, [roundS(len / 2, 0, len + 2 * M, 2 * r1 + 0.03 + 2 * M, 0.012)], u0, y)
  boardBox(h, b, 'paintRed', u0 + len / 2, y, 0.012, len, 0.026, 0.024)
  for (const k of [0.04, len - 0.04]) boardBox(h, b, 'dark', u0 + k, y, 0.006, 0.02, 0.04, 0.012)
  let u = u0 + pitch
  for (const r of radii) {
    u += r
    const l = 0.026 + r * 1.1
    onBoard(h, b, 'dark', new THREE.BoxGeometry(0.012, 0.012, 0.012), u, y, 0.03)
    onBoard(h, b, 'steel', new THREE.CylinderGeometry(r, r, l, 18, 1, true).rotateX(Math.PI / 2), u, y, 0.036 + l / 2)
    onBoard(h, b, 'dark', new THREE.CircleGeometry(r * 0.72, 6), u, y, 0.036 + l - 0.002)
    onBoard(h, b, 'steel', new THREE.RingGeometry(r * 0.72, r, 18), u, y, 0.036 + l)
    u += r + pitch
  }
}

/** A rack of screwdrivers, handles up, shafts through a slotted bar. */
function screwdriverRack(h: Hall, b: Board, u0: number, y: number, count: number) {
  const pitch = 0.055
  const w = count * pitch + 0.04
  outline(h, b, [roundS(((count - 1) * pitch) / 2, -0.03, w + 2 * M, 0.34, 0.015)], u0, y)
  boardBox(h, b, 'dark', u0 + ((count - 1) * pitch) / 2, y, 0.035, w, 0.02, 0.07)
  for (let i = 0; i < count; i++) {
    const u = u0 + i * pitch
    const shaft = 0.09 + (i % 3) * 0.04
    onBoard(h, b, 'steel', new THREE.CylinderGeometry(0.003, 0.003, shaft, 8), u, y - shaft / 2 + 0.01, 0.04)
    onBoard(h, b, i % 2 ? 'paintYellow' : 'paintRed', new THREE.CylinderGeometry(0.013, 0.015, 0.1, 12), u, y + 0.06, 0.04)
    onBoard(h, b, 'dark', new THREE.CylinderGeometry(0.009, 0.013, 0.025, 12), u, y + 0.122, 0.04)
  }
}

/** Pliers hanging jaws up from a peg through the pivot: the jaws (long and thin for the needle-nose), the handles spreading down in coloured grips. */
function pliers(h: Hall, b: Board, u: number, y: number, kind: number) {
  const jaw = kind === 1 ? 0.085 : 0.05
  const jaws = (g: number) => stripS(0, -0.004, 0.03 + 2 * g, 0, jaw, (kind === 1 ? 0.006 : 0.02) + 2 * g)
  const arm = (k: number, g: number, from: number, w: number) => stripS(k * 0.006, from, w + 2 * g, k * 0.034, -0.2, w * 0.9 + 2 * g)
  peg(h, b, u, y)
  onBoard(h, b, 'steel', slab([jaws(0), discS(0, 0, 0.014), arm(-1, 0, -0.01, 0.014), arm(1, 0, -0.01, 0.014)], 0.01), u, y, 0.014)
  for (const k of [-1, 1]) onBoard(h, b, kind === 2 ? 'paintYellow' : 'paintRed', slab(arm(k, 0, -0.075, 0.022), 0.016), u, y, 0.014)
  outline(h, b, [jaws(M), discS(0, 0, 0.014 + M), arm(-1, M, -0.01, 0.022), arm(1, M, -0.01, 0.022)], u, y)
}

/** A claw hammer hung head up across two pegs: the head with its curved claw, the shaft, a rubber grip. */
function hammer(h: Hall, b: Board, u: number, y: number, len: number) {
  const head = (g: number) => [roundS(0.012, 0.022, 0.12 + 2 * g, 0.036 + 2 * g, 0.006), stripS(-0.045, 0.03, 0.03 + 2 * g, -0.1, 0.0, 0.012 + 2 * g)]
  const shaft = (g: number) => stripS(0, 0.006, 0.026 + 2 * g, 0, -len, 0.032 + 2 * g)
  for (const k of [-1, 1]) peg(h, b, u + k * 0.032, y)
  onBoard(h, b, 'steel', slab(head(0), 0.028), u, y, 0.03)
  onBoard(h, b, 'steel', new THREE.CylinderGeometry(0.019, 0.019, 0.028, 14).rotateZ(Math.PI / 2), u + 0.076, y + 0.022, 0.03)
  onBoard(h, b, 'dark', slab(stripS(0, 0.006, 0.024, 0, -len * 0.5, 0.026), 0.02), u, y, 0.03)
  onBoard(h, b, 'rubber', slab(stripS(0, -len * 0.5, 0.03, 0, -len, 0.034), 0.026), u, y, 0.03)
  outline(h, b, [...head(M), shaft(M), rectS(0.08, 0.022, 0.03 + 2 * M, 0.04 + 2 * M)], u, y)
}

/** A long bar (torque wrench, breaker bar, pry bar) lying across two hooks: grip, shaft, a ratchet head. */
function longBar(h: Hall, b: Board, u: number, y: number, len: number, grip: Kind) {
  outline(h, b, [stripS(-len * 0.5, 0, 0.028 + 2 * M, len * 0.44, 0, 0.018 + 2 * M), discS(len * 0.47, 0, 0.022 + M)], u, y)
  for (const k of [-1, 1]) {
    peg(h, b, u + k * len * 0.32, y - 0.016, 0.06)
    onBoard(h, b, 'steel', new THREE.BoxGeometry(0.006, 0.02, 0.006), u + k * len * 0.32, y - 0.008, 0.058)
  }
  onBoard(h, b, 'steel', new THREE.CylinderGeometry(0.009, 0.009, len * 0.72, 12).rotateZ(Math.PI / 2), u + len * 0.08, y, 0.045)
  onBoard(h, b, grip, new THREE.CylinderGeometry(0.014, 0.014, len * 0.26, 12).rotateZ(Math.PI / 2), u - len * 0.37, y, 0.045)
  onBoard(h, b, 'steel', new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16).rotateX(Math.PI / 2), u + len * 0.47, y, 0.045)
}

/** A hacksaw hung by its frame on two pegs: the steel bow, the blade under it, the rubber pistol grip at the back. */
function hacksaw(h: Hall, b: Board, u: number, y: number) {
  const L = 0.5
  const frame = (g: number) => [rectS(0, 0.012, L + 2 * g, 0.018 + 2 * g), rectS(L / 2 - 0.01, -0.045, 0.02 + 2 * g, 0.13 + 2 * g), rectS(-L / 2 + 0.01, -0.045, 0.02 + 2 * g, 0.13 + 2 * g)]
  const grip = (g: number) => poly([[-L / 2 - 0.0 + g, -0.03 + g], [-L / 2 - 0.035 - g, -0.035 + g], [-L / 2 - 0.075 - g, -0.15 - g], [-L / 2 - 0.02 + g, -0.15 - g], [-L / 2 + 0.01 + g, -0.1]])
  for (const k of [-1, 1]) peg(h, b, u + k * 0.15, y)
  onBoard(h, b, 'steel', slab(frame(0), 0.012), u, y, 0.016)
  onBoard(h, b, 'steel', slab(rectS(0, -0.095, L - 0.02, 0.013), 0.002), u, y, 0.016)
  onBoard(h, b, 'rubber', slab(grip(0), 0.026), u, y, 0.016)
  outline(h, b, [...frame(M), rectS(0, -0.095, L, 0.013 + 2 * M), grip(M)], u, y)
}

/** A C-clamp hung by its top arm on a peg: the red C frame, the screw through its lower arm with a swivel pad and a T-bar. */
function cClamp(h: Hall, b: Board, u: number, y: number, s: number) {
  const t = 0.022 + s * 0.06
  const frame = (g: number) => [rectS(-s * 0.32, 0.013 - s / 2, t + 2 * g, s + 2 * g), rectS(-s * 0.1, 0.013, s * 0.44 + 2 * g, t + 2 * g), rectS(-s * 0.1, 0.013 - s, s * 0.44 + 2 * g, t * 1.2 + 2 * g)]
  peg(h, b, u, y - 0.012)
  onBoard(h, b, 'paintRed', slab(frame(0), 0.02), u, y, 0.02)
  onBoard(h, b, 'steel', new THREE.CylinderGeometry(0.006, 0.006, s * 0.95, 10), u + s * 0.06, y + 0.013 - s * 0.62, 0.02)
  onBoard(h, b, 'steel', new THREE.CylinderGeometry(0.014, 0.014, 0.008, 12), u + s * 0.06, y + 0.013 - s * 0.16, 0.02)
  onBoard(h, b, 'steel', new THREE.CylinderGeometry(0.004, 0.004, 0.09, 8).rotateZ(Math.PI / 2), u + s * 0.06, y + 0.013 - s * 1.08, 0.02)
  outline(h, b, [...frame(M), rectS(s * 0.06, 0.013 - s * 0.62, 0.012 + 2 * M, s * 0.95), rectS(s * 0.06, 0.013 - s * 1.08, 0.09 + 2 * M, 0.008 + 2 * M)], u, y)
}

/** A file hung handle up in a clip: the yellow handle, the tapering steel blade. */
function file(h: Hall, b: Board, u: number, y: number, len: number) {
  boardBox(h, b, 'dark', u, y + 0.01, 0.012, 0.04, 0.012, 0.024)
  onBoard(h, b, 'paintYellow', slab(roundS(0, -0.05, 0.03, 0.11, 0.01), 0.026), u, y, 0.024)
  onBoard(h, b, 'steel', slab(stripS(0, -0.105, 0.022, 0, -0.105 - len, 0.007), 0.006), u, y, 0.024)
  outline(h, b, [roundS(0, -0.05, 0.03 + 2 * M, 0.11 + 2 * M, 0.012), stripS(0, -0.105, 0.022 + 2 * M, 0, -0.105 - len - M, 0.007 + 2 * M)], u, y)
}

/** A tape measure on a peg by its belt clip, and a utility knife beside it. */
function tapeAndKnife(h: Hall, b: Board, u: number, y: number) {
  peg(h, b, u, y)
  onBoard(h, b, 'paintYellow', slab(roundS(0, -0.045, 0.08, 0.078, 0.02), 0.04), u, y, 0.03)
  onBoard(h, b, 'dark', slab(discS(0, -0.045, 0.022), 0.004), u, y, 0.051)
  onBoard(h, b, 'steel', slab(rectS(0.032, -0.083, 0.02, 0.008), 0.03), u, y, 0.03)
  const knife = (g: number) => poly([[0.13 - g, -0.012 - g], [0.27 + g, -0.012 - g], [0.285 + g, 0.004], [0.27 + g, 0.016 + g], [0.13 - g, 0.016 + g]])
  peg(h, b, u + 0.2, y - 0.035)
  onBoard(h, b, 'paintYellow', slab(knife(0), 0.018), u, y - 0.03, 0.016)
  onBoard(h, b, 'steel', slab(poly([[0.285, 0.004], [0.31, -0.004], [0.285, -0.008]]), 0.002), u, y - 0.03, 0.016)
  outline(h, b, [roundS(0, -0.045, 0.08 + 2 * M, 0.078 + 2 * M, 0.024)], u, y)
  outline(h, b, [knife(M)], u, y - 0.03)
}

/** A grease gun across two pegs: the red barrel, its dark head, the pump lever and a rubber hose curling down. */
function greaseGun(h: Hall, b: Board, u: number, y: number) {
  for (const k of [-1, 1]) peg(h, b, u + k * 0.1, y - 0.037)
  onBoard(h, b, 'paintRed', new THREE.CylinderGeometry(0.034, 0.034, 0.3, 18).rotateZ(Math.PI / 2), u, y, 0.04)
  onBoard(h, b, 'dark', new THREE.CylinderGeometry(0.036, 0.036, 0.012, 18).rotateZ(Math.PI / 2), u - 0.156, y, 0.04)
  onBoard(h, b, 'dark', slab(roundS(0.18, 0.005, 0.06, 0.07, 0.012), 0.05), u, y, 0.04)
  onBoard(h, b, 'steel', slab(stripS(0.2, 0.04, 0.014, 0.06, 0.09, 0.012), 0.012), u, y, 0.04)
  onBoard(h, b, 'rubber', new THREE.TorusGeometry(0.07, 0.008, 8, 20, Math.PI * 1.1).rotateZ(-Math.PI * 0.55), u + 0.27, y - 0.06, 0.03)
  outline(h, b, [rectS(0, 0, 0.312 + 2 * M, 0.068 + 2 * M), roundS(0.18, 0.005, 0.06 + 2 * M, 0.07 + 2 * M, 0.02), stripS(0.2, 0.04, 0.014 + 2 * M, 0.06, 0.09, 0.012 + 2 * M), bandS(0.27, -0.06, 0.062 - M, 0.078 + M, -Math.PI * 0.55 - Math.PI * 0.55 * 0 , Math.PI * 0.55)], u, y)
}

/** An extension-cord reel on a peg through its hub. */
function reel(h: Hall, b: Board, u: number, y: number) {
  peg(h, b, u, y, 0.09)
  onBoard(h, b, 'paintYellow', new THREE.TorusGeometry(0.1, 0.036, 12, 32), u, y, 0.05)
  onBoard(h, b, 'dark', new THREE.CylinderGeometry(0.075, 0.075, 0.06, 24).rotateX(Math.PI / 2), u, y, 0.05)
  for (const k of [-1, 1]) onBoard(h, b, 'dark', new THREE.CylinderGeometry(0.14, 0.14, 0.008, 32).rotateX(Math.PI / 2), u, y, 0.05 + k * 0.04)
  outline(h, b, [discS(0, 0, 0.14 + M)], u, y)
}

/** A shelf on two brackets with a row of open-fronted parts bins (each with a label), or spray cans, or battery packs. */
function binShelf(h: Hall, b: Board, u0: number, u1: number, y: number) {
  const len = u1 - u0
  boardBox(h, b, 'steel', (u0 + u1) / 2, y, 0.1, len, 0.014, 0.2)
  boardBox(h, b, 'steel', (u0 + u1) / 2, y + 0.03, 0.2, len, 0.06, 0.008)
  for (const k of [0.08, len - 0.08]) boardBox(h, b, 'dark', u0 + k, y - 0.06, 0.06, 0.012, 0.12, 0.12)
  return y + 0.007
}
function bins(h: Hall, b: Board, u0: number, top: number, count: number) {
  for (let i = 0; i < count; i++) {
    const u = u0 + 0.08 + i * 0.15
    const kind: Kind = i % 3 === 2 ? 'paintYellow' : 'paintRed'
    boardBox(h, b, kind, u, top + 0.05, 0.085, 0.13, 0.1, 0.15)
    // The open front: a lower lip, and the dark inside showing over it.
    boardBox(h, b, 'dark', u, top + 0.085, 0.158, 0.11, 0.03, 0.004)
    boardBox(h, b, 'concrete', u, top + 0.04, 0.162, 0.07, 0.022, 0.003)
  }
}
function cans(h: Hall, b: Board, u0: number, top: number, count: number) {
  for (let i = 0; i < count; i++) {
    const u = u0 + i * 0.075
    onBoard(h, b, i % 2 ? 'steel' : 'paintRed', new THREE.CylinderGeometry(0.03, 0.03, 0.17, 16), u, top + 0.085, 0.1)
    onBoard(h, b, 'dark', new THREE.CylinderGeometry(0.022, 0.026, 0.04, 14), u, top + 0.19, 0.1)
  }
}
function batteries(h: Hall, b: Board, u0: number, top: number, count: number) {
  for (let i = 0; i < count; i++) {
    const u = u0 + i * 0.16
    boardBox(h, b, 'dark', u, top + 0.03, 0.1, 0.13, 0.06, 0.14)
    boardBox(h, b, 'paintYellow', u, top + 0.07, 0.1, 0.09, 0.03, 0.1)
    boardBox(h, b, 'cool', u + 0.05, top + 0.035, 0.171, 0.012, 0.006, 0.002)
  }
}

/**
 * The tool wall and the mechanic's bench under it, on the work bay's side wall: a full pegboard under a light
 * canopy. Every tool hangs over its painted outline (a shadow board), so each one reads from across the bay:
 * across the top, a combination-spanner set (8 to 19 mm, longest at the left), two hammers, four pliers, three
 * adjustable spanners, a hacksaw, the torque wrench and breaker bar; then two socket rails, the screwdrivers,
 * four C-clamps, files, a tape and a knife, a grease gun and a cord reel; along the bottom, a shelf of parts bins
 * and spray cans and a shelf of battery packs on charge. Below, a bench at standing height (0.95 m) with a drawer
 * cabinet at one end and a rolling tool chest under the other, a bench vise clamped at its front edge and a
 * cordless driver in its charger; its top is clear between them to work on.
 */
function toolWall(h: Hall, wall: number) {
  const tw = TOOLS.width
  const d0 = TOOLS.deep - tw / 2
  // A dark board, so the steel tools and their light outlines stand out against it.
  h.box('dark', wall + 0.03, 1.95, TOOLS.deep, 0.05, 1.7, tw)
  for (const y of [1.08, 2.82]) h.box('amber', wall + 0.07, y, TOOLS.deep, 0.03, 0.04, tw + 0.1)
  for (const k of [-1, 1]) h.box('amber', wall + 0.07, 1.95, TOOLS.deep + k * (tw / 2 + 0.03), 0.03, 1.78, 0.04)
  // The light canopy over it: a dark hood with a work-light strip along its front edge (its wash: garageroom.tsx BenchWash).
  h.box('dark', wall + 0.2, 2.95, TOOLS.deep, 0.36, 0.07, tw + 0.24)
  h.box('cool', wall + 0.33, 2.913, TOOLS.deep, 0.05, 0.006, tw)
  const b: Board = { wall: 'side', face: wall + 0.055 }
  // The top row.
  for (let i = 0; i < 12; i++) wrench(h, b, d0 + 0.25 + i * 0.086, 2.66, 0.34 - i * 0.0135)
  hammer(h, b, d0 + 1.38, 2.62, 0.32)
  hammer(h, b, d0 + 1.6, 2.62, 0.28)
  for (let i = 0; i < 4; i++) pliers(h, b, d0 + 1.84 + i * 0.125, 2.58, i % 3)
  for (let i = 0; i < 3; i++) adjustable(h, b, d0 + 2.42 + i * 0.14, 2.7, 0.32 - i * 0.05)
  hacksaw(h, b, d0 + 3.2, 2.66)
  longBar(h, b, d0 + 3.98, 2.68, 0.58, 'dark')
  longBar(h, b, d0 + 3.98, 2.5, 0.5, 'rubber')
  // The middle row.
  socketRail(h, b, d0 + 0.22, 2.12, 11, 0.0125, 0.021)
  socketRail(h, b, d0 + 0.22, 1.95, 12, 0.008, 0.013)
  screwdriverRack(h, b, d0 + 1.1, 2.04, 8)
  for (const [i, s] of [0.2, 0.17, 0.14, 0.12].entries()) cClamp(h, b, d0 + 1.82 + i * 0.2, 2.24, s)
  for (let i = 0; i < 4; i++) file(h, b, d0 + 2.66 + i * 0.075, 2.26, 0.24 - i * 0.03)
  tapeAndKnife(h, b, d0 + 3.04, 2.24)
  greaseGun(h, b, d0 + 3.62, 2.2)
  reel(h, b, d0 + 4.16, 2.1)
  longBar(h, b, d0 + 3.75, 1.78, 0.62, 'paintRed')
  longBar(h, b, d0 + 3.75, 1.64, 0.5, 'paintYellow')
  // Along the bottom: parts bins and spray cans on one shelf, battery packs charging on another.
  const top = binShelf(h, b, d0 + 0.12, d0 + 2.95, 1.24)
  bins(h, b, d0 + 0.12, top, 13)
  cans(h, b, d0 + 2.2, top, 9)
  const top2 = binShelf(h, b, d0 + 3.1, d0 + 4.28, 1.24)
  batteries(h, b, d0 + 3.25, top2, 7)

  // The bench: a 0.95 m top over a drawer cabinet (towards the entrance) and an open bay with the rolling chest.
  const front = wall + 0.78
  const top3 = 0.95
  const bench0 = TOOLS.deep - 1.1
  const bench1 = TOOLS.deep + 1.1
  h.box('carbon', wall + 0.4, top3 - 0.025, TOOLS.deep, 0.78, 0.05, 2.25)
  h.box('steel', front + 0.006, top3 - 0.025, TOOLS.deep, 0.012, 0.05, 2.25)
  const cab1 = bench0 + 1.05
  h.box('dark', wall + 0.39, (top3 - 0.05) / 2, (bench0 + cab1) / 2, 0.74, top3 - 0.05, cab1 - bench0)
  for (let i = 0; i < 5; i++) {
    const hgt = 0.16
    const y = 0.07 + i * (hgt + 0.01) + hgt / 2
    h.box('steel', front - 0.01, y, (bench0 + cab1) / 2, 0.012, hgt, cab1 - bench0 - 0.06)
    h.box('dark', front + 0.004, y + hgt * 0.25, (bench0 + cab1) / 2, 0.016, 0.016, 0.4)
  }
  // The open bay's legs, and the rolling chest parked under the top with its drawers to the room.
  for (const d of [cab1 + 0.02, bench1 - 0.03]) h.box('steel', front - 0.04, (top3 - 0.05) / 2, d, 0.05, top3 - 0.05, 0.05)
  {
    const cw = bench1 - cab1 - 0.17
    const cd = (cab1 + bench1) / 2
    const cr = wall + 0.36
    const ch = 0.72
    const y0 = 0.1
    h.box('paintRed', cr, y0 + ch / 2, cd, 0.56, ch, cw)
    h.box('carbon', cr, y0 + ch + 0.008, cd, 0.57, 0.016, cw + 0.01)
    for (let i = 0; i < 5; i++) {
      const hgt = i < 3 ? 0.1 : 0.17
      const y = y0 + 0.03 + (i < 3 ? i * 0.11 : 0.33 + (i - 3) * 0.18) + hgt / 2
      h.box('dark', cr + 0.281, y - hgt / 2 - 0.004, cd, 0.004, 0.006, cw - 0.03)
      h.box('steel', cr + 0.29, y + hgt * 0.2, cd, 0.014, 0.014, cw * 0.62)
    }
    for (const k of [-1, 1]) for (const s of [-1, 1]) {
      h.box('dark', cr + s * 0.22, 0.085, cd + k * (cw / 2 - 0.06), 0.05, 0.02, 0.05)
      h.cyl('rubber', cr + s * 0.22, 0.04, cd + k * (cw / 2 - 0.06), 0.04, 0.03, 'z', 14)
    }
    h.cyl('steel', cr + 0.31, y0 + ch - 0.06, cd, 0.01, cw - 0.12, 'z', 8)
  }
  benchVise(h, front, top3, bench0 + 0.3)
  cordlessDriver(h, wall + 0.2, top3, bench1 - 0.42)
}

/** A profile in the plane across the bench (x out into the room from `front`, y up from the top), made `w` thick along the bench. */
const across = (pts: [number, number][], w: number) => slab(poly(pts.map(([x, y]) => [-x, y])), w)

/**
 * A bench vise clamped at the bench's front edge (`front`, the top at `top`, along the edge at `deep`), cast in
 * red: its swivel base, the body rising to the anvil and the fixed jaw at the edge, the moving jaw out over the
 * floor on its slide, serrated steel jaw plates with clearance between them, the screw and its T-bar handle.
 */
function benchVise(h: Hall, front: number, top: number, deep: number) {
  const at = (kind: Kind, g: THREE.BufferGeometry, dy = 0) => h.geo(kind, g, front, top + dy, deep)
  h.cyl('dark', front - 0.1, top + 0.012, deep, 0.085, 0.024, 'y', 24)
  for (const k of [-1, 1]) h.cyl('steel', front - 0.1 + 0.06, top + 0.028, deep + k * 0.06, 0.012, 0.01, 'y', 10)
  // The fixed body: low at the back, up to the flat anvil, then the tall fixed jaw at the edge.
  at('paintRed', across([[-0.19, 0.024], [0.02, 0.024], [0.03, 0.06], [0.03, 0.2], [-0.025, 0.2], [-0.025, 0.14], [-0.14, 0.14], [-0.19, 0.095]], 0.13))
  at('dark', across([[-0.135, 0.14], [-0.03, 0.14], [-0.03, 0.15], [-0.135, 0.15]], 0.09))
  // The slide out of the body and the moving jaw on it.
  at('steel', across([[0.02, 0.07], [0.2, 0.07], [0.2, 0.105], [0.02, 0.105]], 0.07))
  at('paintRed', across([[0.09, 0.06], [0.19, 0.06], [0.19, 0.1], [0.145, 0.14], [0.145, 0.2], [0.09, 0.2]], 0.13))
  // Jaw plates, 6 cm apart, with their serrations as fine dark lines.
  for (const x of [0.033, 0.087]) {
    at('steel', across([[x - 0.003, 0.142], [x + 0.003, 0.142], [x + 0.003, 0.198], [x - 0.003, 0.198]], 0.16))
    for (let i = 0; i < 6; i++) at('dark', across([[x - 0.0035, 0.148 + i * 0.009], [x + 0.0035, 0.148 + i * 0.009], [x + 0.0035, 0.1505 + i * 0.009], [x - 0.0035, 0.1505 + i * 0.009]], 0.161))
  }
  // The screw out of the moving jaw, its collar, and the T-bar through its end with a ball on each side.
  h.cyl('steel', front + 0.24, top + 0.085, deep, 0.011, 0.1, 'x', 14)
  h.cyl('dark', front + 0.195, top + 0.085, deep, 0.022, 0.012, 'x', 16)
  h.cyl('steel', front + 0.29, top + 0.085, deep, 0.0065, 0.26, 'z', 10)
  for (const k of [-1, 1]) h.geo('steel', new THREE.SphereGeometry(0.014, 12, 8), front + 0.29, top + 0.085, deep + k * 0.13)
  // The clamp under the top's lip.
  h.box('dark', front - 0.04, top - 0.075, deep, 0.06, 0.05, 0.05)
  h.cyl('steel', front - 0.04, top - 0.06, deep, 0.008, 0.08, 'y', 8)
}

/** A profile in the plane along the bench (x along the bench towards -deep, y up), made `w` thick across it. */
const along = (pts: [number, number][], w: number) => slab(poly(pts), w).rotateY(Math.PI / 2)

/**
 * A cordless drill-driver standing in its charger on the bench: the battery on the charger, the slanted pistol
 * grip and trigger, the rounded motor body pointing along the bench, the clutch ring, the chuck and its bit;
 * a holder of bits beside it.
 */
function cordlessDriver(h: Hall, right: number, top: number, deep: number) {
  h.box('dark', right, top + 0.025, deep, 0.13, 0.05, 0.2)
  h.box('cool', right + 0.066, top + 0.03, deep + 0.06, 0.003, 0.008, 0.02)
  h.geo('dark', along([[-0.065, 0.05], [0.07, 0.05], [0.075, 0.125], [-0.06, 0.125]], 0.085), right, top, deep)
  h.geo('paintYellow', along([[-0.03, 0.125], [0.03, 0.125], [0.046, 0.24], [-0.006, 0.24]], 0.042), right, top, deep)
  h.geo('dark', along([[-0.052, 0.2], [-0.03, 0.2], [-0.026, 0.235], [-0.05, 0.235]], 0.02), right, top, deep)
  h.geo('paintYellow', along([[-0.13, 0.236], [0.03, 0.236], [0.055, 0.25], [0.065, 0.275], [0.055, 0.3], [0.03, 0.312], [-0.13, 0.312]], 0.056), right, top, deep)
  h.geo('dark', along([[-0.04, 0.29], [0.04, 0.29], [0.04, 0.318], [-0.04, 0.318]], 0.04), right, top, deep)
  // The clutch ring, chuck and bit along the motor's axis (towards +deep).
  h.cyl('dark', right, top + 0.274, deep + 0.135, 0.036, 0.012, 'z', 18)
  h.cyl('dark', right, top + 0.274, deep + 0.165, 0.022, 0.05, 'z', 16)
  h.cyl('steel', right, top + 0.274, deep + 0.205, 0.004, 0.035, 'z', 6)
  // The bit holder: a block with two rows of bits standing in it.
  const bd = deep - 0.22
  h.box('plastic', right, top + 0.02, bd, 0.07, 0.04, 0.15)
  for (let i = 0; i < 6; i++) for (const k of [-1, 1]) h.cyl('steel', right + k * 0.018, top + 0.055, bd - 0.06 + i * 0.024, 0.0035, 0.032, 'y', 6)
}

/** The floor jack's middle (right, deep), its handle raised towards the tool wall; and the axle stands, stored in pairs. */
export const JACK = { right: -(HW - 1.1), deep: 8.8 }
export const AXLE_STANDS: [number, number][] = [
  [-(HW - 0.32), 6.45],
  [-(HW - 0.32), 6.85],
  [-(HW - 0.7), 6.45],
  [-(HW - 0.7), 6.85],
]

/**
 * A trolley floor jack: two red side plates rising from the saddle end to the pump, the lifting arm between them
 * with its round saddle, the front wheels and rear casters, the pump and the long handle raised.
 */
function floorJack(h: Hall, right: number, deep: number) {
  const len = 0.8
  // Side plates: low at the saddle end (-deep), rising to the pump at the back.
  for (const k of [-1, 1]) h.geo('paintRed', along([[0.4, 0.035], [0.4, 0.1], [0.1, 0.135], [-0.25, 0.2], [-0.4, 0.2], [-0.4, 0.035]], 0.016), right + k * 0.115, 0, deep)
  h.box('paintRed', right, 0.06, deep, 0.24, 0.016, len - 0.05)
  h.box('dark', right, 0.19, deep + 0.32, 0.24, 0.02, 0.16)
  // The lifting arm, from its pivot at the back up to the saddle over the front wheels.
  h.geo('paintRed', along([[-0.16, 0.12], [-0.1, 0.1], [0.34, 0.19], [0.34, 0.235], [0.3, 0.24], [-0.16, 0.16]], 0.1), right, 0, deep)
  h.cyl('steel', right, 0.245, deep - 0.34, 0.062, 0.02, 'y', 22)
  h.cyl('dark', right, 0.258, deep - 0.34, 0.056, 0.008, 'y', 22)
  for (let i = 0; i < 4; i++) h.box('steel', right, 0.263, deep - 0.34 - 0.03 + i * 0.02, 0.1, 0.003, 0.006)
  // The pump cylinder and its return spring.
  h.cyl('dark', right, 0.15, deep + 0.22, 0.04, 0.16, 'y', 16)
  h.cyl('steel', right, 0.24, deep + 0.22, 0.012, 0.04, 'y', 8)
  for (const k of [-1, 1]) {
    h.cyl('dark', right + k * 0.14, 0.055, deep - len / 2 + 0.09, 0.055, 0.035, 'x', 18)
    h.cyl('steel', right + k * 0.14, 0.055, deep - len / 2 + 0.09, 0.022, 0.04, 'x', 12)
    h.cyl('dark', right + k * 0.1, 0.035, deep + len / 2 - 0.06, 0.035, 0.03, 'x', 14)
    h.box('steel', right + k * 0.1, 0.075, deep + len / 2 - 0.06, 0.012, 0.05, 0.03)
  }
  // The handle: a socket at the back, the bar raised up towards the wall, a rubber grip at its end.
  h.box('dark', right, 0.17, deep + len / 2 + 0.02, 0.09, 0.07, 0.07)
  const bar = new THREE.CylinderGeometry(0.014, 0.014, 1.05, 10)
  bar.rotateX(-0.3)
  h.geo('steel', bar, right, 0.65, deep + len / 2 + 0.17)
  const grip = new THREE.CylinderGeometry(0.02, 0.02, 0.17, 12)
  grip.rotateX(-0.3)
  h.geo('rubber', grip, right, 1.13, deep + len / 2 + 0.32)
}

/** An axle stand: a pyramid of four splayed legs on a foot ring, a ratchet column with its pin, a saddle on top. */
function axleStand(h: Hall, right: number, deep: number) {
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const leg = new THREE.BoxGeometry(0.025, 0.34, 0.025)
    leg.rotateX(b * 0.3)
    leg.rotateZ(-a * 0.3)
    h.geo('paintRed', leg, right + a * 0.05, 0.16, deep + b * 0.05)
  }
  h.box('paintRed', right, 0.012, deep, 0.27, 0.024, 0.27)
  h.box('dark', right, 0.012, deep, 0.2, 0.026, 0.2)
  h.cyl('paintRed', right, 0.34, deep, 0.032, 0.08, 'y', 12)
  h.box('steel', right, 0.44, deep, 0.036, 0.2, 0.036)
  h.cyl('steel', right + 0.035, 0.36, deep, 0.007, 0.07, 'x', 8)
  h.box('dark', right, 0.55, deep, 0.1, 0.03, 0.05)
  for (const k of [-1, 1]) h.box('dark', right + k * 0.045, 0.575, deep, 0.012, 0.03, 0.05)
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
  // (The work bay's one hangs left of the tool wall's frame, clear of the bench.)
  for (const [r, d] of [[HW - 0.12, 11.5], [-(HW - 0.13), 2.25]] as const) {
    h.cyl('paintRed', r, 0.95, d, 0.075, 0.42, 'y', 14)
    h.cyl('steel', r, 1.2, d, 0.03, 0.08, 'y', 10)
    h.box('dark', r, 1.1, d, 0.02, 0.04, 0.1)
  }
  // The service side by the tool wall: a floor jack parked handle up, two pairs of axle stands, and a few jerrycans.
  floorJack(h, JACK.right, JACK.deep)
  for (const [r, d] of AXLE_STANDS) axleStand(h, r, d)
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
  // The screen's bezel (the screen itself, 4:3, is arcadecabinet.tsx).
  h.box('dark', ar, 1.56, ad + 0.43, 0.6, 0.46, 0.01)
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
  box(-HW + 0.47, TOOLS.deep, 0.94, 2.27, 0.05)
  box(-(HW - 0.45), 1.525, 0.68, 1.7, 0.05)
  line(STORAGE.r0 + 0.3, 0.42, STORAGE.r1 - 0.3, 0.42, 0.42)
  // The arcade cabinet from its back to the front of its control deck; you stand at the deck to play.
  box(ARCADE.right, ARCADE.deep + 0.175, 0.84, 1.15, 0.05)
  // The tyre rack and the rolling tool chest.
  box(TYRE_RACK.right, TYRE_RACK.deep, TYRE_RACK.depth, TYRE_RACK.len + 0.05, 0.05)
  box(TOOL_CHEST.right + 0.01, TOOL_CHEST.deep, TOOL_CHEST.d + 0.1, TOOL_CHEST.w + 0.04, 0.05)
  // The lift's posts, to the edge of their base plates; its lowered arms can be stepped over.
  for (const k of [-1, 1]) box(WORKBAY.lift[0] + k * 1.75, WORKBAY.lift[1], 0.7, 0.7, 0.05)
  // The floor jack (body and raised handle) and the jerrycans beside it, and the axle stands.
  box(JACK.right, JACK.deep + 0.05, 0.42, 0.95, 0.05)
  box(-(HW - 0.5), 7.88, 0.26, 0.82, 0.05)
  for (const [r, d] of AXLE_STANDS) at(r, d, 0.17)
  for (const [right, deep] of TYRE_STACKS) at(right, deep, 0.5)
  for (const [right, deep] of DRUMS) at(right, deep, 0.45)
  for (const [right, deep] of CRATES) at(right, deep, 0.7)
  return out
}
