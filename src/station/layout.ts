import * as THREE from 'three'
import type { LinkModel } from './model'
import { COUCH, PLINTHS, standAt } from './artplan'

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
export function seatCamera(aspect: number): { pos: [number, number, number]; target: [number, number, number] } {
  const k = Math.max(1, 1.6 / aspect)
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
  pool: { r0: 17.8, r1: 21.2, a0: Math.PI / 2 - (40 * Math.PI) / 180, a1: Math.PI / 2 + (40 * Math.PI) / 180, depth: 1.3 },
  sea: -28,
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
  const a = (146 * Math.PI) / 180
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
export const SCULPTURES = [245.4, 294.4].map((deg) => {
  const a = (deg * Math.PI) / 180
  return { deg, x: +(SCULPTURE_R * Math.cos(a)).toFixed(3), z: +(-SCULPTURE_R * Math.sin(a)).toFixed(3) }
})

/** A floor point's angle, the house's way (see HOUSE). */
export const houseAngle = (x: number, z: number) => Math.atan2(-z, x)

/**
 * What a person walking the station can't walk through, as circles on the
 * floor (x, z, radius): the console, each pad and the build bay. The house's walls, glass,
 * pool and rail bound the rest (walkable).
 */
export const OBSTACLES: [number, number, number][] = [
  [0, 0, CONSOLE_R],
  // The bronze pillars where the glass meets the wall (lair.py: centred 0.25 out, over a metre deep).
  [HOUSE.r + 0.25, 0, 0.85],
  [-(HOUSE.r + 0.25), 0, 0.85],
  // The pavilions beside the house reach the terrace: the north one's glass wall, and the south
  // one's lower terrace with its glass railing (ESTATE.wings, glass_r and roof_r less its rail).
  [ESTATE.wings[0][0], ESTATE.wings[0][1], 9.1],
  [ESTATE.wings[1][0], ESTATE.wings[1][1], 11.0],
  ...ZONES.map((z): [number, number, number] => [z.pos[0], z.pos[2], 1.35]),
  ...PROJECT_PADS.map((p): [number, number, number] => [p.pos[0], p.pos[2], PROJECT_PAD + 0.05]),
  [FOUNDRY[0], FOUNDRY[2], FOUNDRY_R],
  [DUME[0], DUME[2], 0.42],
  [TABLE.x, TABLE.z, TABLE.r],
  [BONG.x, BONG.z, BONG.r],
  ...SCULPTURES.map((p): [number, number, number] => [p.x, p.z, 0.5]),
  // The gallery's gorilla couch and the two Bearbrick plinths beside it (decor.tsx).
  ...[COUCH].map((c): [number, number, number] => { const p = standAt(c); return [p.x, p.z, 1.05] }),
  ...PLINTHS.map((c): [number, number, number] => { const p = standAt(c); return [p.x, p.z, 0.32] }),
  // The six drone docks in the floor behind the build bay (drones.tsx DOCK_R, DOCK_DEG).
  ...[-27, -16, -5, 5, 16, 27].map((d): [number, number, number] => [7.25 * Math.sin((d * Math.PI) / 180), -7.25 * Math.cos((d * Math.PI) / 180), 0.45]),
]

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
export const SOLIDS: [number, number, number][] = []

/** Can someone stand here in the garage, or in the portal that leads to it? */
function garageWalkable(x: number, z: number, body: number) {
  const g = GARAGE
  const inHall = Math.abs(x) < g.half - body && z > g.z0 + body && z < g.z0 + g.depth - body
  // The portal runs from just inside the house's back wall to the hall's near face.
  const inPortal = Math.abs(x) < g.portal.half - body && z > HOUSE.r - 0.5 && z <= g.z0 + body
  return inHall || inPortal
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
  const d = HOUSE.deck
  const onDeck = a > d.a0 + body / r && a < d.a1 - body / r && r < HOUSE.rail - body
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
