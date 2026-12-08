import * as THREE from 'three'
import type { LinkModel } from './model'
import { COUCH, DUCK, PLINTHS, standAt } from './artplan'

/**
 * Where everything in the station lives. Positions are fixed so the room is
 * learnable: the same system is always in the same place.
 *
 * The floor is a hex island round the reactor. Six zone pads sit on a ring,
 * one per system, the three with tall structures (Roblox, Automaton, Finance)
 * at the back and right, the low ones (Jobs, Needs Markus, Jarvis Core) at
 * the front and left so nothing tall stands between the camera and the core.
 * The two front pads sit a little apart, leaving the front for the desk.
 */

export type ZoneId = 'roblox' | 'automaton' | 'finance' | 'jobs' | 'needs' | 'core'

export type Zone = {
  id: ZoneId
  label: string
  /** What the zone is for, in the words a label can afford. */
  role: string
  /** Degrees clockwise from straight back (−z). */
  angle: number
  color: string
  pos: [number, number, number]
}

/** Distance from the reactor to each pad's centre. */
export const RING = 4.9
/** Pad size (hexagon circumradius). */
export const PAD = 1.42
/** The reactor platform's outer radius. */
export const BASE = 2.05

const at = (deg: number): [number, number, number] => {
  const a = (deg * Math.PI) / 180
  return [+(RING * Math.sin(a)).toFixed(3), 0, +(-RING * Math.cos(a)).toFixed(3)]
}

export const ZONES: Zone[] = [
  { id: 'roblox', label: 'Roblox', role: 'games & studio', angle: 330, color: '#4f8bff', pos: at(330) },
  { id: 'automaton', label: 'Automaton', role: 'sites, clients & leads', angle: 30, color: '#22d3ee', pos: at(30) },
  { id: 'finance', label: 'Finance', role: 'trading research', angle: 90, color: '#34d399', pos: at(90) },
  { id: 'jobs', label: 'Jobs', role: 'running, queued & done', angle: 140, color: '#818cf8', pos: at(140) },
  { id: 'needs', label: 'Needs Markus', role: 'your actions', angle: 220, color: '#f5a524', pos: at(220) },
  { id: 'core', label: 'Jarvis Core', role: 'AI, voice & health', angle: 270, color: '#c084fc', pos: at(270) },
]

export const ZONE: Record<ZoneId, Zone> = Object.fromEntries(ZONES.map((z) => [z.id, z])) as Record<ZoneId, Zone>

/**
 * The projects JARVIS builds himself (bridge/hub/autopilot.mjs): an outer
 * ring of three pads on the floor behind the stage, along the glass, mirrored
 * about the room's axis like the six on the stage — one straight out behind
 * the desk, one either side. What stands on each grows a level for every
 * milestone done (projectpads.tsx). The drones' way out and the intro's
 * flight in pass over the middle one.
 */
export type ProjectPadId = 'realestate' | 'youtube' | 'influencer'
export type ProjectPad = { id: ProjectPadId; label: string; role: string; color: string; pos: [number, number, number] }
export const PROJECT_RING = 10.5
export const PROJECT_PAD = 1.15
const wing = (deg: number): [number, number, number] => {
  const a = (deg * Math.PI) / 180
  return [+(PROJECT_RING * Math.sin(a)).toFixed(3), 0, +(-PROJECT_RING * Math.cos(a)).toFixed(3)]
}
export const PROJECT_PADS: ProjectPad[] = [
  { id: 'realestate', label: 'Real estate', role: 'AI video walkthroughs', color: '#a3e635', pos: wing(-36) },
  { id: 'youtube', label: 'YouTube', role: 'faceless channel', color: '#fb7185', pos: wing(0) },
  { id: 'influencer', label: 'Influencer', role: 'AI character, labelled', color: '#e879f9', pos: wing(36) },
]

export const STATUS = {
  ok: '#4ade80',
  warn: '#f5a524',
  error: '#ef4444',
  off: '#5b5874',
  live: '#a78bfa',
}

/** Which zone a job or item belongs to, from its project. */
export function zoneOfProject(project: string | undefined): ZoneId {
  if (project === 'roblox' || project === 'automaton' || project === 'finance') return project
  return 'core'
}

/**
 * The console at the centre: a raised platform with the command desk and
 * chair (console.tsx, modelled in tools/blender/console.py). The chair
 * faces the back of the room; in Talk mode the camera sits behind it.
 */
export const CHAIR: [number, number, number] = [0, 0.38, -0.2]
/** The platform's reach, back step included. */
export const CONSOLE_R = 2.45

/**
 * Which desk stands at the console's spot (deskmock.tsx). A, the wide walnut
 * wraparound desk on a travertine dais, is the default. `?desk=classic` brings
 * back the old four-screen console for comparison; `?desk=b` (dev only) is the
 * lounge mock-up: a lounge chair, a long low table and a curved media wall at
 * the front of the stage. Each says where you sit, how far it reaches and where
 * the seated camera goes.
 */
export const DESK_MOCK: 'a' | 'b' | null = (() => {
  const d = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('desk')
  if (d === 'classic') return null
  if (d === 'b' && import.meta.env?.DEV) return 'b'
  return 'a'
})()
export const DESK_MOCK_PLAN = {
  a: { seat: [0, -0.2] as [number, number], r: 3.3 },
  b: { seat: [0, 5.6] as [number, number], r: 0 },
}
/** Desk A's surroundings: a low travertine step ring round the dais out to `step` from the seat, and a lounge corner (a low table, two chairs) on the stage to its right and behind. */
/**
 * Desk A's drawn desk, shaped to its concept (renders/desk/desk-a-concept-1.png) from the seat camera:
 * an arc centred `dz` behind the seat, `rIn`..`rOut` from that centre, ending `span`° either side.
 */
export const DESK_A_ARC = { dz: 0.4, rIn: 1.1, rOut: 1.95, span: 85 }

/** Desk A: the hologram on a low plinth in the gap between the middle monitors, below their tops so it covers neither (world y of the projector face and the orb centre, z, size). */
export const DESK_A_HOLO = { base: 1.1, y: 1.36, z: -1.5, r: 0.13 }

export const DESK_A_LOUNGE = (() => {
  const [sx, sz] = DESK_MOCK_PLAN.a.seat
  const at = (r: number, deg: number): [number, number] => [sx + r * Math.sin((deg * Math.PI) / 180), sz - r * Math.cos((deg * Math.PI) / 180)]
  const table = at(5.2, 125)
  const [vx, vz] = [-Math.cos((35 * Math.PI) / 180), Math.sin((35 * Math.PI) / 180)]
  return { step: 4.3, table, chairs: [[table[0] + vx, table[1] + vz], [table[0] - vx, table[1] - vz]] as [number, number][] }
})()
/** What the desk takes up on foot: A's desk and screen stands, the classic console, or B's chair, table and media wall (an arc of circles). */
export const DESK_SOLIDS: [number, number, number][] =
  DESK_MOCK === 'a'
    ? [
        // A: the desk's arc (its open back left free to walk in to the chair; the monitors stand on it), and the lounge corner.
        ...Array.from({ length: 13 }, (_, i): [number, number, number] => {
          const d = ((-DESK_A_ARC.span + (i * 2 * DESK_A_ARC.span) / 12) * Math.PI) / 180
          const r = (DESK_A_ARC.rIn + DESK_A_ARC.rOut) / 2
          return [DESK_MOCK_PLAN.a.seat[0] + r * Math.sin(d), DESK_MOCK_PLAN.a.seat[1] + DESK_A_ARC.dz - r * Math.cos(d), (DESK_A_ARC.rOut - DESK_A_ARC.rIn) / 2]
        }),
        [DESK_A_LOUNGE.table[0], DESK_A_LOUNGE.table[1], 0.5],
        ...DESK_A_LOUNGE.chairs.map(([x, z]): [number, number, number] => [x, z, 0.5]),
      ]
    : DESK_MOCK === 'b'
      ? [
          [0, DESK_MOCK_PLAN.b.seat[1] - 0.5, 1.45],
          ...[-48, -32, -16, 0, 16, 32, 48].map((d): [number, number, number] => [3.25 * Math.sin((d * Math.PI) / 180), DESK_MOCK_PLAN.b.seat[1] - 3.25 * Math.cos((d * Math.PI) / 180), 0.45]),
        ]
      : [[0, 0, CONSOLE_R]]

export function seatCamera(aspect: number): { pos: [number, number, number]; target: [number, number, number]; fov?: number } {
  const k = Math.max(1, 1.6 / aspect)
  // Desks A and B: far enough back that every screen, both tiers, is in view from the seat.
  // Desk A: just behind the chair, over its back to the four monitors on the desk, a slightly wider lens.
  if (DESK_MOCK === 'a') return { pos: [0, 2.2, -0.2 + 2.25 * k], target: [0, 0.98, -1.75], fov: 42 }
  if (DESK_MOCK === 'b') return { pos: [0, 2.05, DESK_MOCK_PLAN.b.seat[1] + 3.5 * k], target: [0, 1.5, DESK_MOCK_PLAN.b.seat[1] - 3.1] }
  // Over the chair's shoulder, like the workshop shots: the chair, the desk
  // and its monitors across the lower half, the room beyond — close enough
  // that the monitors read.
  return { pos: [0, 2.3 + 0.35 * k, CHAIR[2] + 3.7 * k], target: [0, 1.1, -2.2] }
}

/** Camera presets: where the camera sits and what it looks at. */
export type View = 'overview' | ZoneId | ProjectPadId
export function cameraFor(view: View, aspect: number): { pos: [number, number, number]; target: [number, number, number] } {
  // Narrow windows pull back so the island still fits between the panels.
  const k = Math.max(1, 1.6 / aspect)
  // Far enough back, and looking far enough in, that the project pads behind the stage are in it too.
  if (view === 'overview') return { pos: [0, 14.5 * k, 19.5 * k], target: [0, 0.2, -0.6] }
  const pad = PROJECT_PADS.find((p) => p.id === view)
  if (pad) {
    // From the stage, swung a little to the side so the build bay's crane
    // isn't in the way, looking out at it with the sea behind.
    const [x, , z] = pad.pos
    const a = Math.atan2(-x, -z) + (x > 0.5 ? 0.42 : -0.42)
    const back = 6.4 * k
    return { pos: [x + Math.sin(a) * back, 4 + k, z + Math.cos(a) * back], target: [x, 1.1, z] }
  }
  const z = ZONE[view as ZoneId]
  const a = (z.angle * Math.PI) / 180
  // From the front, swung out towards the zone's own side, so every zone —
  // back ones too — is seen from the room with the reactor beside it.
  const dx = 0.6 * Math.sin(a)
  const dz = 1 - 0.6 * Math.cos(a)
  const n = Math.hypot(dx, dz)
  const D = 8.5 * k
  const flat = D * Math.cos(0.62)
  return {
    pos: [z.pos[0] + (dx / n) * flat, 0.8 + D * Math.sin(0.62), z.pos[2] + (dz / n) * flat],
    target: [z.pos[0], 0.8, z.pos[2]],
  }
}

/** The pathways run from just off the console's platform to just short of each pad. */
export const PATH_FROM = BASE + 0.12
export const PATH_TO = RING - PAD * 0.866 - 0.06
/** The stage's top surface. */
export const DECK_TOP = 0.16

/** The build bay's holo-table (foundry.tsx): straight back from the console, between the back pads. */
export const FOUNDRY: [number, number, number] = [0, DECK_TOP, -5.6]
export const FOUNDRY_R = 1.1
/** Dum-E (robot.tsx): beside the build bay, towards the Automaton pad, clear of the pads and the docks. */
export const DUME: [number, number, number] = [1.55, DECK_TOP, -5.75]

/** Where a zone's pathway starts and ends on the stage. */
export function along(zone: ZoneId, f: number, out: THREE.Vector3, y = DECK_TOP + 0.08) {
  const [x, , z] = ZONE[zone].pos
  const len = Math.hypot(x, z)
  const r = PATH_FROM + (PATH_TO - PATH_FROM) * f
  return out.set((x / len) * r, y, (z / len) * r)
}

/** Where a link's label goes: mid-pathway, or the top of its arc. */
export function linkAnchor(l: LinkModel): [number, number, number] {
  if (l.from === 'reactor') {
    const v = along(l.to, 0.5, new THREE.Vector3(), DECK_TOP + 0.3)
    return [v.x, v.y, v.z]
  }
  const a = new THREE.Vector3(...ZONE[l.from].pos)
  const b = new THREE.Vector3(...ZONE[l.to].pos)
  const peak = 1.0 + a.distanceTo(b) * 0.32
  const m = a.add(b).multiplyScalar(0.5)
  return [m.x, peak + 0.15, m.z]
}

/**
 * The house (tools/blender/lair.py builds it; these mirror its sizes). In
 * scene terms, angles are measured as in Blender — from +X towards −Z —
 * so the glass, which faces −Z, runs from 0 to π.
 */
/**
 * The single-level v3 terrace, the default house (Markus approved its walk at f4a9c20): lair.tsx loads
 * /station/v3/lair-v3-preview.glb (tools/blender/lair.py --v3), and the pool, the opening in the rail at the
 * stair landing, the stair down the cliff and the dock below (stairs.json, beside the model) move what you
 * walk on to match. `?lair=v2` brings back the previous house and terrace (public/station/lair.glb, kept as
 * the fallback). Outside a browser there is no `location` and it stays the previous house: the node tests
 * (terrace.test.mjs and others) are written for that one.
 */
export const LAIR_V3 = typeof location !== 'undefined' && new URLSearchParams(location.search).get('lair') !== 'v2'

export const HOUSE = {
  /** Glass and back wall. */
  r: 15,
  /** How thick the back wall is, out from r. */
  wall: 0.4,
  ceiling: 4.6,
  /** The glass in 13 bays; the middle one stands open onto the terrace. */
  bays: 13,
  door: 6,
  /** The roof: 16.2 m out at the back, reaching 3.9 m further over the terrace. */
  roofBack: 16.2,
  roofReach: 3.9,
  roofSwoop: 0.7,
  deck: { r: 24, a0: (-8 * Math.PI) / 180, a1: Math.PI + (8 * Math.PI) / 180 },
  rail: 23.7,
  pool: LAIR_V3
    ? { r0: 19.6, r1: 23.2, a0: (100 * Math.PI) / 180, a1: (152 * Math.PI) / 180, depth: 1.3 }
    : { r0: 17.8, r1: 21.2, a0: Math.PI / 2 - (40 * Math.PI) / 180, a1: Math.PI / 2 + (40 * Math.PI) / 180, depth: 1.3 },
  /** v3 only: the rail stands open here, where the deck steps out to the stair landing (lair.py GAP_A0..1, LANDING_R). */
  gap: LAIR_V3 ? { a0: (48 * Math.PI) / 180, a1: (60 * Math.PI) / 180, r: 24.6 } : null,
  sea: -28,
}

/** v3 only: the stair's centre line from the landing's edge down to the dock ([x, y, z] in the scene), and the dock with its bench (lair.tsx loads stairs.json into it). */
export type StairData = { width: number; flare?: number; lanterns?: [number, number, number][]; line: [number, number, number][]; dock: { corners: [number, number, number][]; y: number }; bench: { corners: [number, number, number][] }; bollard: [number, number, number] }
export const STAIR: { data: StairData | null } = { data: null }

/** Nearest point of the stair's centre line to a floor point: its distance and the height of the step there. */
function stairNearest(x: number, z: number) {
  const L = STAIR.data?.line
  if (!L) return null
  let best = Infinity
  let y = 0
  for (let i = 1; i < L.length; i++) {
    const [ax, ay, az] = L[i - 1]
    const [bx, by, bz] = L[i]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t)
    if (d < best) {
      best = d
      y = ay + (by - ay) * t
    }
  }
  return { d: best, y }
}

/** Is a floor point inside a convex outline ([x, y, z] corners in order), `inset` metres in from its edges? */
function inQuad(c: [number, number, number][], x: number, z: number, inset: number) {
  let sign = 0
  for (let i = 0; i < c.length; i++) {
    const [ax, , az] = c[i]
    const [bx, , bz] = c[(i + 1) % c.length]
    const len = Math.hypot(bx - ax, bz - az) || 1
    const cross = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / len
    if (!sign) sign = Math.sign(cross) || 1
    if (cross * sign < inset) return false
  }
  return true
}

/** v3 only: can someone stand here on the stair or the dock (the bench is in the way)? */
function onStairOrDock(x: number, z: number, body: number) {
  const s = STAIR.data
  if (!s) return false
  const n = stairNearest(x, z)
  if (n && n.d < s.width / 2 - body) return true
  // The bridge from the landing to the top step widens towards the landing (lair.py BRIDGE_FLARE).
  if (s.flare) {
    const [ax, , az] = s.line[0]
    const [bx, , bz] = s.line[1]
    const dx = bx - ax
    const dz = bz - az
    const len = Math.hypot(dx, dz) || 1
    const t = ((x - ax) * dx + (z - az) * dz) / (len * len)
    const side = Math.abs((x - ax) * dz - (z - az) * dx) / len
    if (t >= 0 && t <= 1 && side < s.width / 2 - body + s.flare * (1 - t)) return true
  }
  // The stair lands square on the dock's back edge (lair.py), its walkway running on past the edge onto the
  // dock, so the two meet as a plain T. (Before, the last steps ran alongside the dock and a wider strip here
  // joined them; beside a square landing that strip stood you outside the stair's glass and left a pocket on the
  // dock's edge to catch on.) Stepping off, you stay a body's width clear of where each rail ends: a quarter
  // circle from the walkway's edge round to the dock's edge margin, so there's no inside corner to catch on.
  if (n) {
    const c = s.dock.corners
    const [fx, , fz] = s.line[s.line.length - 1]
    const ux = c[1][0] - c[0][0]
    const uz = c[1][2] - c[0][2]
    const ul = Math.hypot(ux, uz) || 1
    const u = ((x - fx) * ux + (z - fz) * uz) / ul // out from the dock's back edge (the foot is on it)
    const inside = s.width / 2 - Math.abs((x - fx) * uz - (z - fz) * ux) / ul // in from the rails' line, sideways
    if (u >= 0 && u <= body && inside >= 0 && Math.hypot(inside, u) >= body) return true
  }
  return inQuad(s.dock.corners, x, z, body) && !inQuad(s.bench.corners, x, z, -body) && Math.hypot(x - s.bollard[0], z - s.bollard[2]) > 0.12 + body
}

/** v3 only: how far below the deck the floor is at a point on the stair or the dock (0 elsewhere). */
export function stairDrop(x: number, z: number) {
  const s = STAIR.data
  if (!s) return 0
  const n = stairNearest(x, z)
  if (n && n.d < s.width / 2 + 0.2) return -n.y
  if (inQuad(s.dock.corners, x, z, -0.2)) return -s.dock.y
  return 0
}

/**
 * The pool's shallow end: a walk-in shelf along the house side, as wide as the pool less a margin
 * at each end, `depth` metres into it, sloping to `max` metres under the deck over its first
 * `ramp` metres. Everywhere else the pool's edge is a wall (walkable).
 */
export const SHELF = { depth: 1.9, side: 0.8, max: 0.45, ramp: 1.1 }

/** How far under the deck your feet are at a floor point: 0 on the deck, down to SHELF.max wading in. */
export function wadeDepth(x: number, z: number) {
  const p = HOUSE.pool
  const r = Math.hypot(x, z)
  const a = houseAngle(x, z)
  if (r < p.r0 || r > p.r1 || a < p.a0 || a > p.a1) return 0
  const t = Math.min(1, (r - p.r0) / SHELF.ramp)
  return SHELF.max * t * t * (3 - 2 * t)
}

/** The middle glass bay is a sliding door on a track (balcony.tsx drives it): 0 shut, 1 fully open. It can only be walked through once open. */
export const SLIDER = { open: 1 }

/** How much of the outdoors reaches the listener, 0..1 (balcony.tsx sets it every frame): the ambient bed, the rain and the pool's water scale by it. */
export const EARS = { air: 0 }

/** Out on the terrace and beyond it 1; indoors or in the garage a faint trace, a little more with the glass door open. */
export function airAt(x: number, y: number, z: number) {
  const r = Math.hypot(x, z)
  let out = Math.min(1, Math.max(0, (r - (HOUSE.r - 0.3)) / 3))
  out = out * out * (3 - 2 * out)
  if (inGarageFootprint(x, z) && y < HOUSE.ceiling) out = 0
  else if (y > HOUSE.ceiling + 0.5) out = 1
  return out + (1 - out) * (0.02 + 0.1 * SLIDER.open)
}

/** The terrace's bar table, at the balustrade's far side of the pool (balcony.tsx stands the whiskey and cigarettes on it). */
export const TABLE = (() => {
  // v3: past the pool's west end, which now reaches the rail where the table stood
  const a = ((LAIR_V3 ? 157.8 : 146) * Math.PI) / 180
  const r = 22.3
  return { x: r * Math.cos(a), z: -r * Math.sin(a), r: 0.45 }
})()

/** The bong's side table, just inside the glass to the right of the sliding door (bongspot.tsx): walk up to it and press E. */
export const BONG = (() => {
  const a = (65 * Math.PI) / 180
  const r = 13.6
  return { x: +(r * Math.cos(a)).toFixed(3), z: +(-r * Math.sin(a)).toFixed(3), r: 0.36 }
})()

/**
 * The rest of the estate round the house (tools/blender/estate.py builds
 * it; these mirror its plan): the disc-roofed wings as circles on the
 * ground (x, z, roof radius), the helipad, the drive's turning circle, and
 * the lawn — an ellipse the ground is levelled to.
 */
export const ESTATE = {
  wings: [
    [24.5, 8.5, 12.5],
    [-27, 2, 11.2],
    [3, 29, 14.2],
  ] as [number, number, number][],
  helipad: { x: 54, z: 58, r: 9.5, top: -0.25 + 2.4 },
  /** The ramp from the helipad comes down here; the drive leaves from it. */
  turn: { x: 8.5, z: 66, r: 8 },
  lawn: { x: 24, z: 46, rx: 60, rz: 48, y: -0.25 },
}

/**
 * The two companion sculptures on plinths against the back wall (wallart.tsx), at house angles
 * either side of the garage portal, 14.1 m out so the camera's limit (keepinroom.ts) stays clear.
 */
export const SCULPTURE_R = 14.1
export const SCULPTURES = [
  // Right of the portal as you come from the gallery: the bronze Batman statue (Markus's photo made 3D) on a wide drum,
  // its cape and base reaching 0.8 m out.
  { deg: 245.4, r: 0.9, label: 'Batman  ·  bronze' },
  // Left of it: the KAWS Companion on its round plinth, set well out from the portal's frame (it was at 294.4, close
  // enough to crowd the doorway in the approach view). Its plinth, light, label and walk circle all follow `deg`.
  { deg: 297.5, r: 0.44, label: 'KAWS  ·  Companion' },
].map(({ deg, r, label }) => {
  const a = (deg * Math.PI) / 180
  return { deg, r, label, x: +(SCULPTURE_R * Math.cos(a)).toFixed(3), z: +(-SCULPTURE_R * Math.sin(a)).toFixed(3) }
})

/** A floor point's angle, the house's way (see HOUSE). */
export const houseAngle = (x: number, z: number) => Math.atan2(-z, x)

/**
 * Something that stops you on foot (walkphys.ts): a circle [x, z, r], a capsule [x0, z0, x1, z1, r], or a
 * rounded box [x, z, ux, uz, halfLength, halfWidth, r] (centre, unit direction of its length, the half sizes of
 * its core, and the rounding added all round), for things with square corners like a car.
 */
export type Solid = [number, number, number] | [number, number, number, number, number] | [number, number, number, number, number, number, number]

/**
 * What a person walking the station can't walk through, as circles on the
 * floor (x, z, radius): the console, the build bay, Dum-E and the furniture, each at its own
 * footprint. Things that are only light or lie flat in the floor (the zones' holograms, the
 * project pads, the drone docks, the rug) don't stop you. The house's walls, glass, pool and
 * rail bound the rest (walkable).
 */
export const OBSTACLES: [number, number, number][] = [
  ...DESK_SOLIDS,
  // The bronze pillars where the glass meets the wall (lair.py: centred 0.25 out, over a metre deep).
  [HOUSE.r + 0.25, 0, 0.85],
  [-(HOUSE.r + 0.25), 0, 0.85],
  // The pavilions beside the house reach the terrace: the north one's glass wall, and the south
  // one's lower terrace with its glass railing (ESTATE.wings, glass_r and roof_r less its rail).
  [ESTATE.wings[0][0], ESTATE.wings[0][1], 9.1],
  [ESTATE.wings[1][0], ESTATE.wings[1][1], 11.0],
  [FOUNDRY[0], FOUNDRY[2], FOUNDRY_R],
  [DUME[0], DUME[2], 0.42],
  [TABLE.x, TABLE.z, TABLE.r],
  [BONG.x, BONG.z, BONG.r],
  // The companion sculptures' plinths (wallart.tsx, 0.42 m round).
  ...SCULPTURES.map((p): [number, number, number] => [p.x, p.z, p.r]),
  // The chrome duck's plinth on the east stretch of the back wall (decor.tsx, 0.86 by 0.7 m).
  ...[DUCK].map((c): [number, number, number] => { const p = standAt(c); return [p.x, p.z, 0.47] }),
]

/**
 * The gallery's seating as capsules (decor.tsx): the gorilla couch (2.1 m wide, 1.7 m deep at life size)
 * across its width, and the two Bearbrick plinths beside it as one run from plinth to plinth, since the
 * gaps between them and the couch are too narrow to walk through and would only catch you.
 */
export const OBSTACLE_RUNS: Solid[] = (() => {
  const c = standAt(COUCH)
  const len = Math.hypot(c.x, c.z)
  // Across the couch: square to the line from the room's centre.
  const ax = -c.z / len
  const az = c.x / len
  const [a, b] = PLINTHS.map(standAt)
  return [
    [c.x - ax * 0.2, c.z - az * 0.2, c.x + ax * 0.2, c.z + az * 0.2, 0.85],
    [a.x, a.z, b.x, b.z, 0.3],
  ]
})()

/**
 * The garage behind the house (garage.tsx, docs/GARAGE.md): a square hall
 * 32 m by 32 m against the back wall, on the house's floor level, entered
 * through a portal cut in it (the single-level plan, docs/renders/single-level).
 * The data file places things as [right, deep]: metres to the right of the
 * centre line as you face into the hall, and metres in from its near wall.
 */
export const GARAGE = { half: 16, z0: 15.9, depth: 32, height: 8, wall: 0.5, portal: { half: 3.6, h: 4.1 } }
/** Hall-local [right, deep] → world [x, z]. */
export const hallToWorld = (right: number, deep: number): [number, number] => [-right, GARAGE.z0 + deep]
/** Solid things in the garage (cars, cases, the bench), as circles like OBSTACLES; filled by garage.tsx. */
export const SOLIDS: Solid[] = []

/** The vault door's panels in the portal (portaldoor.tsx fills this in; it can't be imported here without a cycle). */
export const PORTAL_GATE = { blocks: (_x: number, _z: number, _body: number) => false }

/** Can someone stand here in the garage, or in the portal that leads to it? */
function garageWalkable(x: number, z: number, body: number) {
  const g = GARAGE
  const inHall = Math.abs(x) < g.half - body && z > g.z0 + body && z < g.z0 + g.depth - body
  // The portal runs from just inside the house's back wall to the hall's near face.
  const inPortal = Math.abs(x) < g.portal.half - body && z > HOUSE.r - 0.5 && z <= g.z0 + body
  return (inHall || inPortal) && !PORTAL_GATE.blocks(x, z, body)
}

/** Is a floor point on the garage's ground (its walls included), `pad` metres out? The estate keeps clear of it. */
export const inGarageFootprint = (x: number, z: number, pad = 0) =>
  Math.abs(x) < GARAGE.half + GARAGE.wall + pad && z > HOUSE.r - 0.6 - pad && z < GARAGE.z0 + GARAGE.depth + GARAGE.wall + pad

/** Can someone stand here? Inside, out through the open bay, and on the terrace. */
export function walkable(x: number, z: number, body = 0.3) {
  if (garageWalkable(x, z, body)) return true
  const r = Math.hypot(x, z)
  const a = houseAngle(x, z)
  const R = HOUSE.r
  if (r < R - body) return true
  const step = Math.PI / HOUSE.bays
  const inDoor = a > HOUSE.door * step + body / R && a < (HOUSE.door + 1) * step - body / R
  if (r <= R + body) return inDoor && SLIDER.open > 0.97
  // Past the glass's ends the wall carries on, and the deck runs round behind it.
  if (a < 0 && r < R + HOUSE.wall + body + 0.05) return false
  if (onStairOrDock(x, z, body)) return true
  const d = HOUSE.deck
  const g = HOUSE.gap
  const edge = g && a > g.a0 + body / r && a < g.a1 - body / r ? g.r : HOUSE.rail
  const onDeck = a > d.a0 + body / r && a < d.a1 - body / r && r < edge - body
  if (!onDeck) return false
  const p = HOUSE.pool
  const inPool = a > p.a0 - (0.12 + body) / r && a < p.a1 + (0.12 + body) / r && r > p.r0 - 0.12 - body && r < p.r1 + 0.12 + body
  if (!inPool) return true
  // The shelf is the one way in; the rest of the pool's edge stops you.
  return r < p.r0 + SHELF.depth && a > p.a0 + SHELF.side / r && a < p.a1 - SHELF.side / r
}

/** The raised stone stage in the middle of the house. */
export const STAGE_R = 8.1

/** Is a floor point up on the stage? */
export function onIsland(x: number, z: number) {
  return Math.hypot(x, z) < STAGE_R
}
