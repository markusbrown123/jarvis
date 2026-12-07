import * as THREE from 'three'
import { HOUSE } from './layout'

/**
 * Inside the house (Talk and Cinematic) the camera stays in the room: never
 * up through the ceiling, out through the wall or the glass, or down into
 * the floor. Past any of them it's drawn in along its line to what it looks
 * at — the way zooming in would — until it's clear. The wall's margin leaves the framed
 * pictures and the plinths in front of it (wallart.tsx) out of reach; the ceiling's, the
 * downlights and the light cove along it.
 */
const ROOM_R = HOUSE.r - 1.6
const ROOM_TOP = HOUSE.ceiling - 0.7
const ROOM_FLOOR = 0.9
const fromTarget = new THREE.Vector3()
export function keepInRoom(pos: THREE.Vector3, target: THREE.Vector3) {
  const d = fromTarget.copy(pos).sub(target)
  let t = 1
  if (pos.y > ROOM_TOP && d.y > 0) t = Math.min(t, (ROOM_TOP - target.y) / d.y)
  if (pos.y < ROOM_FLOOR && d.y < 0) t = Math.min(t, (ROOM_FLOOR - target.y) / d.y)
  const a = d.x * d.x + d.z * d.z
  if (pos.x * pos.x + pos.z * pos.z > ROOM_R * ROOM_R && a > 1e-6) {
    // Where the line from the target meets the wall's circle.
    const b = 2 * (target.x * d.x + target.z * d.z)
    const c = target.x * target.x + target.z * target.z - ROOM_R * ROOM_R
    t = Math.min(t, (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a))
  }
  if (t < 1) pos.copy(target).addScaledVector(d, Math.max(0, t))
  return pos
}
