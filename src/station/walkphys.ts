import { OBSTACLES, SOLIDS, walkable } from './layout'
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

/** Can a body stand here? */
export function canStand(x: number, z: number) {
  if (!walkable(x, z, BODY)) return false
  for (const solids of SOLID_LISTS)
    for (const [ox, oz, r] of solids) {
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
