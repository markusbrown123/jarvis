import { DUME, FOUNDRY, OBSTACLE_RUNS, OBSTACLES, SOLIDS, stairDrop, walkable, type Solid } from './layout'
import { TERRACE_SOLIDS } from './terraceplan'

/**
 * Walk mode's collision, kept apart from the camera so it can be tested on its
 * own: where a body of BODY metres may stand, and how a step is carried out
 * along whatever stops it. Everything that blocks you is either a circle
 * [x, z, r] (the console, furniture, posts), a capsule [x0, z0, x1, z1, r] for
 * long things (the couch, a run of cases), a rounded box for square-cornered things
 * (cars, bikes), or the house's own outline
 * (layout.ts walkable: the glass, the walls, the pool's edge, the railing).
 * Long things are single shapes, not rows of circles, so their sides are smooth
 * and nothing catches in the notches between circles.
 */

export const BODY = 0.3
/** No single move is longer than this, so nothing thin can be stepped through. */
const MAX_STEP = 0.1

const SOLID_LISTS: Solid[][] = [OBSTACLES, OBSTACLE_RUNS, SOLIDS, TERRACE_SOLIDS]

/**
 * Clean view hides the work floor (StationScene): the build bay and Dum-E are the solid
 * things on it that block you. While it is on, what you can't see doesn't stop you either.
 * walk.tsx keeps `on` in step.
 */
export const CLEAN_WALK = { on: false }
const key = (x: number, z: number) => `${x.toFixed(2)},${z.toFixed(2)}`
const WORK_FLOOR = new Set([key(FOUNDRY[0], FOUNDRY[2]), key(DUME[0], DUME[2])])
const hiddenWhenClean = OBSTACLES.map((o) => WORK_FLOOR.has(key(o[0], o[1])))

/** The point of a solid's core (its centre, a capsule's spine, a rounded box's core rectangle) closest to (x, z), and its radius. */
function nearest(o: Solid, x: number, z: number): [number, number, number] {
  if (o.length === 3) return o
  if (o.length === 7) {
    const [cx, cz, ux, uz, hl, hw, r] = o
    const dx = x - cx
    const dz = z - cz
    const u = Math.max(-hl, Math.min(hl, dx * ux + dz * uz))
    const v = Math.max(-hw, Math.min(hw, -dx * uz + dz * ux))
    return [cx + ux * u - uz * v, cz + uz * u + ux * v, r]
  }
  const [ax, az, bx, bz, r] = o
  const dx = bx - ax
  const dz = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return [ax + dx * t, az + dz * t, r]
}

/** The solid a body at (x, z) would be inside, if any: the way out of it (a unit vector) and how deep. */
function inside(x: number, z: number): { nx: number; nz: number; depth: number } | null {
  // v3 preview: a metre and more down the cliff stair, nothing on the deck reaches you (the north pavilion's
  // circle otherwise reached out over the stair 18 m below it). Without the preview stairDrop is always 0.
  if (stairDrop(x, z) > 1) return null
  let best: { nx: number; nz: number; depth: number } | null = null
  for (const solids of SOLID_LISTS)
    for (let i = 0; i < solids.length; i++) {
      if (CLEAN_WALK.on && solids === OBSTACLES && hiddenWhenClean[i]) continue
      const [ox, oz, r] = nearest(solids[i], x, z)
      const m = r + BODY - 1e-3
      const d = Math.hypot(x - ox, z - oz)
      if (d < m && (!best || m - d > best.depth)) best = { nx: d > 1e-9 ? (x - ox) / d : 1, nz: d > 1e-9 ? (z - oz) / d : 0, depth: m - d }
    }
  return best
}

/** Can a body stand here? */
export function canStand(x: number, z: number) {
  return walkable(x, z, BODY) && !inside(x, z)
}

/** The angles to try, in turn, when a step is blocked: the move turned away from the wall, shortened as it turns. */
const FEELERS = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4]

/**
 * Move a walker by (dx, dz), sliding along whatever is in the way. Returns the
 * new position; `p` is not changed. A walker who is somehow already inside
 * something (a door that shut, a teleport) is let move so as to get out.
 */
export function stepWalker(p: { x: number; z: number }, dx: number, dz: number) {
  let x = p.x
  let z = p.z
  const len = Math.hypot(dx, dz)
  if (len < 1e-9) return { x, z }
  const n = Math.ceil(len / MAX_STEP)
  const sx = dx / n
  const sz = dz / n
  for (let i = 0; i < n; i++) {
    const stuck = !canStand(x, z)
    if (stuck || canStand(x + sx, z + sz)) {
      x += sx
      z += sz
      continue
    }
    // Slide along what was hit: the part of the step along its surface.
    const hit = inside(x + sx, z + sz)
    if (hit) {
      const along = sx * -hit.nz + sz * hit.nx
      const tx = -hit.nz * along
      const tz = hit.nx * along
      if (Math.hypot(tx, tz) > 1e-4 && canStand(x + tx, z + tz)) {
        x += tx
        z += tz
        continue
      }
    }
    for (const a of FEELERS) {
      const c = Math.cos(a)
      const s = Math.sin(a)
      const nx = x + (sx * c - sz * s) * c
      const nz = z + (sx * s + sz * c) * c
      if (canStand(nx, nz)) {
        x = nx
        z = nz
        break
      }
    }
  }
  return { x, z }
}
