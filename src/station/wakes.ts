import * as THREE from 'three'

/** Shared by the boats (boats.tsx) and the sea's shader (outside.tsx): where each boat is, and its lights. */
export const MAX_BOATS = 8
export const WAKES = {
  /** x, z, heading, speed */
  uBoats: { value: Array.from({ length: MAX_BOATS }, () => new THREE.Vector4()) },
  /** length, beam, 1 for a jet ski, 1 if there's a boat here at all */
  uBoatDim: { value: Array.from({ length: MAX_BOATS }, () => new THREE.Vector4()) },
  uBoatLights: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
  uBoatLightCol: { value: Array.from({ length: 16 }, () => new THREE.Color()) },
}

/**
 * The sea's longest waves, as outside.tsx's shader draws them and boats.tsx
 * rides them: the same directions, speeds and phases, so a hull rises and
 * rolls with the swell under it. (The shorter chop is only in the shader.)
 */
export const SWELL = {
  /** Wave number of the longest wave (a wavelength of about 310 m). */
  k: 0.02,
  /** Each wave after it is this much shorter, and this much lower. */
  grow: 1.62,
  decay: 0.62,
  /** How many of the waves are swell, and how much taller they are drawn than the chop. */
  count: 4,
  gain: 1.7,
  /** The first wave's direction; each next one turns by (cos, sin) of this. */
  dir: [0.3304, 0.9439] as [number, number],
  turn: [0.6, 0.8] as [number, number],
}

/** How rough the sea is: wind and rain whip it up (the shader's own sum). */
export function seaRough(windSpeed: number, rain: number) {
  return Math.min(1.6, Math.max(0.7, 0.75 + windSpeed * 0.05 + rain * 0.25))
}

/** The swell's height at a point of the sea, in metres. */
export function swellAt(x: number, z: number, t: number, rough: number) {
  let k = SWELL.k
  let a = 1
  let dx = SWELL.dir[0]
  let dz = SWELL.dir[1]
  let h = 0
  for (let i = 0; i < SWELL.count; i++) {
    const sn = Math.sin((dx * x + dz * z) * k + t * Math.sqrt(9.8 * k) + i * 1.7)
    h += a * 1.5 * rough * SWELL.gain * (sn + 0.3 * sn * sn)
    k *= SWELL.grow
    a *= SWELL.decay
    const nx = dx * SWELL.turn[0] - dz * SWELL.turn[1]
    dz = dx * SWELL.turn[1] + dz * SWELL.turn[0]
    dx = nx
  }
  return h
}
