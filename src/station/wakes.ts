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
  /**
   * Each boat's wake as the path it has already travelled, in world space: TRAIL points from the hull
   * back, each x, z, metres behind the hull along the path, seconds since the hull was there. Once shed,
   * a stretch of wake stays where it was laid and only fades; a turn leaves the old curve behind it.
   */
  uTrail: { value: Array.from({ length: MAX_BOATS * 12 }, () => new THREE.Vector4()) },
  /** Per boat: centre x, z and radius of a circle round the whole wake (to skip pixels far from it), 1 if drawn. */
  uTrailBox: { value: Array.from({ length: MAX_BOATS }, () => new THREE.Vector4()) },
}
/** Points per wake, and how long ago each was laid (s): close together at the stern where it changes fastest. */
export const TRAIL = 12
export const TRAIL_AGES = [0, 0.4, 0.9, 1.5, 2.3, 3.3, 4.6, 6.2, 8.2, 10.8, 14, 18]

/**
 * The sea's waves, as outside.tsx's shader draws them and boats.tsx rides
 * them. One fixed table in world space with its own clock: the swell rolls in
 * towards the shore, the wind chop runs over it
 * from a spread of directions. Wavelengths are deliberately not a neat series
 * and directions not evenly turned, so no two waves keep step and the sea
 * never sets into evenly spaced bands. Nothing here knows about a boat: a
 * hull rides the sea, the sea never follows a hull.
 *
 * Each wave: [travel direction x, z (unit), wave number k (rad/m), amplitude (relative), phase].
 */
type Wave = [number, number, number, number, number]
const MEAN = Math.atan2(0.96, 0.28)
const wave = (turn: number, k: number, a: number, ph: number): Wave => [Math.cos(MEAN + turn), Math.sin(MEAN + turn), k, a, ph]
export const WAVES: Wave[] = [
  // The swell (boats ride these): 300 m down to 110 m.
  wave(0, 0.021, 1, 0),
  wave(0.24, 0.0287, 0.66, 2.1),
  wave(-0.33, 0.0402, 0.44, 4.4),
  wave(0.45, 0.0553, 0.3, 1.3),
  // The wind's chop over it (only drawn, and faded out with distance).
  wave(0.62, 0.093, 0.2, 5.6),
  wave(-0.71, 0.137, 0.15, 0.7),
  wave(0.18, 0.198, 0.11, 3.2),
  wave(-0.35, 0.29, 0.08, 1.9),
  wave(0.9, 0.41, 0.06, 4.8),
  wave(-1.1, 0.6, 0.045, 2.6),
  wave(0.4, 0.86, 0.033, 0.4),
]
export const SWELL = {
  /** How many of WAVES are the swell, and how much taller they are drawn than the chop. */
  count: 4,
  gain: 1.4,
}

/** How rough the sea is: wind and rain whip it up (the shader's own sum). */
export function seaRough(windSpeed: number, rain: number) {
  return Math.min(1.6, Math.max(0.7, 0.75 + windSpeed * 0.05 + rain * 0.25))
}

/** The swell's height at a point of the sea, in metres: the same sum as the shader's. */
export function swellAt(x: number, z: number, t: number, rough: number) {
  let h = 0
  for (let i = 0; i < SWELL.count; i++) {
    const [dx, dz, k, a, ph] = WAVES[i]
    const sn = Math.sin((dx * x + dz * z) * k - t * Math.sqrt(9.8 * k) + ph)
    h += a * 1.5 * rough * SWELL.gain * (sn + 0.3 * sn * sn)
  }
  return h
}

/** The same table as GLSL constants. */
export const WAVES_GLSL = `const int WAVE_N = ${WAVES.length};
const vec4 WAVE[${WAVES.length}] = vec4[${WAVES.length}](${WAVES.map((w) => `vec4(${w.slice(0, 4).map((v) => v.toFixed(5)).join(', ')})`).join(', ')});
const float WAVE_PH[${WAVES.length}] = float[${WAVES.length}](${WAVES.map((w) => w[4].toFixed(3)).join(', ')});
`
