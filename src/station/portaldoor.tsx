import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { GARAGE, HOUSE, PORTAL_GATE } from './layout'

/**
 * The vault door in the garage portal: two flush graphite panels that slide sideways into the walls, a narrow
 * brushed-metal seam where they meet, in a recessed graphite frame set inside the portal's steel lining.
 *
 * It opens as you come up to it from either side, stays open while you stand in the threshold, and closes once
 * you have walked on; E at the door (either side) opens or closes it by hand. The motion eases in and comes to
 * a soft stop, and a change of mind part way reverses it from where it is, without a jump.
 *
 * Closing it saves work: while it is shut and the camera is inside the house, the garage sleeps (`VAULT.asleep`):
 * its meshes are left out of the main view, the reflections and the shadow passes, and its per-frame work stops
 * (garageroom.tsx). Its lights stay in the scene so no material has to recompile when it wakes. It wakes the
 * moment the door is asked to open, before the panels move, so the first gap already shows the hall.
 */

/** The panels' plane: in the middle of the hall's near wall. */
export const VAULT_Z = GARAGE.z0 - GARAGE.wall / 2
/** The portal's clear opening, inside its steel lining (garagehall.ts): half-width and height. */
const CLEAR = { half: GARAGE.portal.half - 0.15, h: GARAGE.portal.h - 0.15 }
/** Each panel reaches a little into the frame either side; it travels its own width plus that into the wall. */
const PANEL = { w: CLEAR.half + 0.08, h: CLEAR.h + 0.05, t: 0.1 }
const TRAVEL = GARAGE.portal.half
/** How deep the reveal runs from the frame back into the house (past the house's back wall, r 15). */
const REVEAL = VAULT_Z - GARAGE.wall / 2 - (HOUSE.r - 0.55)

/**
 * The door's state, read by the walk (collision, the E control) and the garage (sleep).
 * `open` is 0 shut .. 1 fully open; `hold` is the hand control's wish, cleared once you walk away. `pinned` is
 * for the frame-time checks only: it holds the door shut (0) or open (1) wherever the camera is.
 */
export const VAULT = { open: 0, target: 0, speed: 0, hold: null as null | 'open' | 'shut', asleep: false, pinned: null as null | 0 | 1 }

/** Where you can pass: the panels' inner edges are this far either side of the centre line. */
export const vaultGap = () => TRAVEL * VAULT.open

/** Is a body of this radius at (x, z) blocked by the panels? (Only near their plane, inside the portal.) */
export function vaultBlocks(x: number, z: number, body: number) {
  if (Math.abs(z - VAULT_Z) > PANEL.t / 2 + body) return false
  return Math.abs(x) > vaultGap() - body
}

PORTAL_GATE.blocks = vaultBlocks

/** The hand control: open it, or shut it (it still won't shut on someone standing in the threshold). */
export function toggleVault() {
  VAULT.hold = VAULT.target > 0.5 ? 'shut' : 'open'
}

/** Coming up to the door from either side: it opens. */
const nearDoor = (x: number, z: number) => Math.abs(x) < GARAGE.portal.half + 2.5 && Math.abs(z - VAULT_Z) < 4.5
/** Standing in the doorway itself: it is held open. */
const inThreshold = (x: number, z: number) => Math.abs(x) < GARAGE.portal.half + 0.3 && Math.abs(z - VAULT_Z) < 0.9
/** Far enough away that a hand choice no longer applies. */
const awayFromDoor = (x: number, z: number) => Math.abs(z - VAULT_Z) > 7 || Math.abs(x) > GARAGE.portal.half + 6

/** Motion, in fractions of the travel: top speed, how fast it gathers speed, and how gently it stops. */
const MOTION = { vmax: 0.42, accel: 0.5, brake: 0.42 }

/** Advance the door by dt (also used by the checks without a renderer). */
export function stepVault(dt: number, x: number, z: number) {
  if (VAULT.hold && awayFromDoor(x, z)) VAULT.hold = null
  const want = VAULT.pinned !== null ? VAULT.pinned : inThreshold(x, z) ? 1 : VAULT.hold === 'open' ? 1 : VAULT.hold === 'shut' ? 0 : nearDoor(x, z) ? 1 : 0
  VAULT.target = want
  const d = want - VAULT.open
  // The speed it should have here: as fast as it may, but slow enough to stop softly at the end.
  const wish = Math.sign(d) * Math.min(MOTION.vmax, Math.sqrt(2 * MOTION.brake * Math.abs(d)))
  const dv = wish - VAULT.speed
  VAULT.speed += Math.sign(dv) * Math.min(Math.abs(dv), MOTION.accel * dt)
  VAULT.open += VAULT.speed * dt
  if (VAULT.open <= 0 && want === 0) VAULT.open = VAULT.speed = 0
  if (VAULT.open >= 1 && want === 1) ((VAULT.open = 1), (VAULT.speed = 0))
  VAULT.open = Math.min(1, Math.max(0, VAULT.open))
  // Asleep only shut, still, wanted shut, and seen from inside the house (its back wall hides the hall).
  VAULT.asleep = VAULT.open === 0 && want === 0 && Math.hypot(x, z) < HOUSE.r - 0.2
}

export function PortalDoor() {
  const camera = useThree((s) => s.camera)
  const left = useRef<THREE.Group>(null)
  const right = useRef<THREE.Group>(null)
  const parts = useMemo(() => {
    const graphite = new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.58, metalness: 0.55 })
    const frame = new THREE.MeshStandardMaterial({ color: '#17191d', roughness: 0.7, metalness: 0.4 })
    const brushed = new THREE.MeshStandardMaterial({ color: '#a7adb5', roughness: 0.32, metalness: 1 })
    const panel = new THREE.BoxGeometry(PANEL.w, PANEL.h, PANEL.t)
    const seam = new THREE.BoxGeometry(0.018, PANEL.h, PANEL.t + 0.006)
    // The frame: posts and a head standing just inside the lining, deeper than the panels so they run in a slot.
    const post = new THREE.BoxGeometry(0.34, CLEAR.h + 0.3, GARAGE.wall + 0.02)
    const head = new THREE.BoxGeometry(2 * CLEAR.half + 0.68, 0.3, GARAGE.wall + 0.02)
    // The reveal on the house side, from inside the house's wall to the frame: graphite returns, a soffit and a
    // dark steel floor plate. It lines the portal over the hall's own lining, and it stays drawn while the hall
    // sleeps, so the shut door sits in a whole recess rather than a hole.
    const ret = new THREE.BoxGeometry(0.5, CLEAR.h + 0.3, REVEAL)
    const soffit = new THREE.BoxGeometry(2 * CLEAR.half + 1.0, 0.32, REVEAL)
    const plate = new THREE.BoxGeometry(2 * CLEAR.half + 1.0, 0.048, REVEAL)
    const steel = new THREE.MeshStandardMaterial({ color: '#25282d', roughness: 0.5, metalness: 0.8 })
    return { graphite, frame, brushed, panel, seam, post, head, ret, soffit, plate, steel }
  }, [])
  useEffect(
    () => () => {
      for (const v of Object.values(parts)) v.dispose()
    },
    [parts],
  )
  useFrame((_, dt) => {
    stepVault(Math.min(dt, 0.1), camera.position.x, camera.position.z)
    const off = TRAVEL * VAULT.open
    if (left.current) left.current.position.x = PANEL.w / 2 + off
    if (right.current) right.current.position.x = -PANEL.w / 2 - off
  })
  const y = PANEL.h / 2
  return (
    <group position={[0, 0, VAULT_Z]}>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={parts.post} material={parts.frame} position={[s * (CLEAR.half + 0.14), (CLEAR.h + 0.3) / 2, 0]} />
      ))}
      <mesh geometry={parts.head} material={parts.frame} position={[0, CLEAR.h + 0.13, 0]} />
      <group position={[0, 0, -GARAGE.wall / 2 - REVEAL / 2]}>
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={parts.ret} material={parts.frame} position={[s * (CLEAR.half - 0.02 + 0.25), (CLEAR.h + 0.3) / 2, 0]} />
        ))}
        <mesh geometry={parts.soffit} material={parts.frame} position={[0, CLEAR.h - 0.02 + 0.16, 0]} />
        <mesh geometry={parts.plate} material={parts.steel} position={[0, 0.024, 0]} />
      </group>
      <group ref={left} position={[PANEL.w / 2, y, 0]}>
        <mesh geometry={parts.panel} material={parts.graphite} />
        <mesh geometry={parts.seam} material={parts.brushed} position={[-PANEL.w / 2 + 0.009, 0, 0]} />
      </group>
      <group ref={right} position={[-PANEL.w / 2, y, 0]}>
        <mesh geometry={parts.panel} material={parts.graphite} />
      </group>
    </group>
  )
}
