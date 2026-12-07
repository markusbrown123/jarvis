import { DUME, FOUNDRY, OBSTACLES, PROJECT_PADS, SOLIDS, ZONES, walkable } from './layout'
import { TERRACE_SOLIDS } from './terraceplan'

/**
 * Walk mode's collision, kept apart from the camera so it can be tested on its
 * own: where a body of BODY metres may stand, and how a step is carried out
 * along whatever stops it. Everything that blocks you is either a circle (the
 * console, pads, furniture, posts, cars) or the house's own outline
 * (layout.ts walkable: the glass, the walls, the pool's edge, the railing).
 */

export const BODY = 0.3
/** No single move is longer than this, so nothing thin can be stepped through. */
const MAX_STEP = 0.1

const SOLID_LISTS = [OBSTACLES, SOLIDS, TERRACE_SOLIDS]

/**
 * Clean view hides the work floor (StationScene): the zones' clusters, the
 * project pads, the build bay, Dum-E and the drone docks. While it is on, what
 * you can't see doesn't stop you either. walk.tsx keeps `on` in step.
 */
export const CLEAN_WALK = { on: false }
const key = (x: number, z: number) => `${x.toFixed(2)},${z.toFixed(2)}`
const WORK_FLOOR = new Set([
  ...ZONES.map((z) => key(z.pos[0], z.pos[2])),
  ...PROJECT_PADS.map((p) => key(p.pos[0], p.pos[2])),
  key(FOUNDRY[0], FOUNDRY[2]),
  key(DUME[0], DUME[2]),
  // The drone docks (layout.ts OBSTACLES, drones.tsx DOCK_R, DOCK_DEG).
  ...[-27, -16, -5, 5, 16, 27].map((d) => key(7.25 * Math.sin((d * Math.PI) / 180), -7.25 * Math.cos((d * Math.PI) / 180))),
])
const hiddenWhenClean = OBSTACLES.map((o) => WORK_FLOOR.has(key(o[0], o[1])))

/** Can a body stand here? */
export function canStand(x: number, z: number) {
  if (!walkable(x, z, BODY)) return false
  for (const solids of SOLID_LISTS)
    for (let i = 0; i < solids.length; i++) {
      if (CLEAN_WALK.on && solids === OBSTACLES && hiddenWhenClean[i]) continue
      const [ox, oz, r] = solids[i]
      const m = r + BODY - 1e-3
      if ((x - ox) * (x - ox) + (z - oz) * (z - oz) < m * m) return false
    }
  return true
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
