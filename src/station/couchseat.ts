import { COUCH, standAt } from './artplan'

/**
 * Sitting in the gorilla couch on foot (walk.tsx): walk up to it, face it and press E (or click). The view
 * eases down into the seat facing out into the room, at a seated eye height, and looks around within a
 * comfortable range; what is in hand keeps working, and a move key (or E with the right hand free) stands
 * you up where you were. The couch's walk collision (layout.ts OBSTACLE_RUNS) is unchanged: you stand at it,
 * only the view sits.
 */

/** Seated eye height (m). */
export const SEAT_EYE = 1.15
/** From the couch's centre to the seat, towards the room (m). */
const SEAT_FWD = 0.28
/** Within this distance of the couch's centre (m), facing it, E sits. Its collision keeps you 1.15 m out. */
export const SIT_REACH = 2.1
/** Seconds the move into the seat (and back up) takes. */
export const SIT_SECONDS = 1.2
/** Seated, the view turns at most this far either side of straight out (rad), and looks this far down and up. */
export const SEAT_TURN = 1.25
export const SEAT_PITCH: [number, number] = [-0.75, 0.55]

/** Where the seated eye is (x, z), and the yaw that looks straight out into the room from it. */
export function couchSeat() {
  const p = standAt(COUCH)
  const d = Math.hypot(p.x, p.z)
  const ux = -p.x / d
  const uz = -p.z / d
  return { x: p.x + ux * SEAT_FWD, z: p.z + uz * SEAT_FWD, yaw: Math.atan2(-ux, -uz), cx: p.x, cz: p.z }
}

/** Standing at (x, z) looking along (fx, fz): near enough the couch, and facing it, to sit. */
export function canSit(x: number, z: number, fx: number, fz: number) {
  const s = couchSeat()
  const dx = s.cx - x
  const dz = s.cz - z
  const d = Math.hypot(dx, dz)
  return d < SIT_REACH && d > 1e-3 && (dx * fx + dz * fz) / d > 0.6
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** A seated look, kept within the comfortable range round straight out (`yaw0`). */
export function seatLook(yaw0: number, yaw: number, pitch: number) {
  const off = Math.max(-SEAT_TURN, Math.min(SEAT_TURN, wrap(yaw - yaw0)))
  return { yaw: yaw0 + off, pitch: Math.max(SEAT_PITCH[0], Math.min(SEAT_PITCH[1], pitch)) }
}

/** The sit move's ease, 0 standing to 1 seated: slow out, slow in. */
export const sitEase = (k: number) => {
  const t = Math.max(0, Math.min(1, k))
  return t * t * t * (t * (6 * t - 15) + 10)
}
