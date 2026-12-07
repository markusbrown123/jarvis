import { HOUSE } from './layout'

/**
 * The sliding glass door's rule. On foot it opens when you are near it and
 * looking at it, from either side, and stays open a moment after you look
 * away; it never shuts on you in the doorway. Every other view has it open.
 */

/** Looking at it, in the sense that matters: within about 70 degrees of straight at it. */
const FACING = 0.34
const NEAR = 4.6
/** Inside this, you are in the doorway or at the sill: it is always open. */
const SILL = 1.9
/** Seconds it stays open after you stop looking at it. */
const GRACE = 1.4

const state = { hold: 0 }

export const doorReset = () => {
  state.hold = 0
}

/**
 * Where the door wants to be (1 open, 0 shut). `fx`, `fz` is the way you face (flat); leave them out for
 * "near" alone. `dt` ticks the grace period down (0 to ask without advancing it).
 */
export function doorTarget(walking: boolean, x: number, z: number, fx = Number.NaN, fz = Number.NaN, dt = 0) {
  if (!walking) {
    state.hold = 0
    return 1
  }
  const dx = -x
  const dz = -HOUSE.r - z
  const d = Math.hypot(dx, dz)
  if (d < SILL) return 1
  const looks = Number.isNaN(fx) || (dx * fx + dz * fz) / (d * Math.hypot(fx, fz) || 1) > FACING
  if (d < NEAR && looks) {
    state.hold = GRACE
    return 1
  }
  state.hold = Math.max(0, state.hold - dt)
  return state.hold > 0 && d < NEAR + 1.5 ? 1 : 0
}
