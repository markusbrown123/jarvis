import * as THREE from 'three'
import { cliffEdge, shore } from './coastland'
import { HOUSE } from './layout'

/**
 * When the waves reach the rocks. Each stretch of shore runs its own clock —
 * the sets peel along the coast rather than hitting everywhere at once — and
 * each set has its own strength there. The sea's shader (outside.tsx) draws
 * the incoming crest, the burst of white at the rock and the wash that
 * spreads and drains back from this; shorespray.tsx throws the spray up the
 * rock face on the same beat. The two read the same formulas, below in JS
 * and GLSL.
 */
export const BREAK = {
  /** Seconds between sets at any one spot. */
  period: 10.5,
  /** How fast an incoming crest runs in towards the rock (m/s). */
  speed: 3.2,
}

/** The fraction of a cycle this spot of shore runs behind (smooth along the coast, so impacts travel along it). */
export function breakOffset(x: number, z: number) {
  return 0.5 + 0.21 * Math.sin(0.023 * x + 1.3) + 0.17 * Math.sin(0.031 * z - 0.7) + 0.12 * Math.sin(0.017 * (x - z) + 2.1)
}

/** How hard set `n` hits here, 0.35..1: varies set to set and along the shore. */
export function breakStrength(n: number, x: number, z: number) {
  return 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(n * 2.39 + 0.045 * x + 0.038 * z) * Math.cos(n * 1.17 - 0.029 * x + 0.051 * z))
}

export const BREAK_GLSL = /* glsl */ `
#define BREAK_P ${BREAK.period.toFixed(2)}
#define BREAK_V ${BREAK.speed.toFixed(2)}
float breakOffset(vec2 p) {
  return 0.5 + 0.21 * sin(0.023 * p.x + 1.3) + 0.17 * sin(0.031 * p.y - 0.7) + 0.12 * sin(0.017 * (p.x - p.y) + 2.1);
}
float breakStrength(float n, vec2 p) {
  return 0.35 + 0.65 * (0.5 + 0.5 * sin(n * 2.39 + 0.045 * p.x + 0.038 * p.y) * cos(n * 1.17 - 0.029 * p.x + 0.051 * p.y));
}
`

/** The foot of the house's own cliff (outside.tsx cliffFoot): the waterline round the headland. */
export const cliffFoot = (x: number, z: number) => cliffEdge(x, z) + 5.2

/** Metres out to sea from the waterline (negative under the land), as the shader works it out. */
export function shoreDist(x: number, z: number) {
  return Math.min(Math.hypot(x, z) - cliffFoot(x, z), -shore(x, z) - 1)
}

export type ShorePoint = { x: number; z: number; out: [number, number]; along: [number, number] }

/**
 * Points along the waterline where a rock face meets the sea, a few metres
 * apart round the headland and further apart along the bay, out to `reach`
 * metres from the house (further off the spray is too small to see; the
 * shader's soft patches of white carry it).
 */
export function shorePoints(reach = 480): ShorePoint[] {
  const pts: ShorePoint[] = []
  const add = (x: number, z: number) => {
    if (Math.hypot(x, z) > reach) return
    // Only where this really is the waterline (not under the other shore's land).
    if (Math.abs(shoreDist(x, z)) > 0.75) return
    const e = 0.5
    const gx = shoreDist(x + e, z) - shoreDist(x - e, z)
    const gz = shoreDist(x, z + e) - shoreDist(x, z - e)
    const g = Math.hypot(gx, gz) || 1
    pts.push({ x, z, out: [gx / g, gz / g], along: [-gz / g, gx / g] })
  }
  // Round the house's headland, every ~5 m.
  for (let a = 0; a < Math.PI * 2; a += 0.08) {
    const cx = Math.cos(a)
    const cz = -Math.sin(a)
    const r = cliffFoot(cx * 40, cz * 40)
    add(cx * r, cz * r)
  }
  // Along the bay: walk out from the house in rings and find where the shore crosses zero.
  for (let r = 40; r <= reach; r += 14) {
    const n = Math.ceil((Math.PI * 2 * r) / 14)
    let prev = 0
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2
      const x = Math.cos(a) * r
      const z = -Math.sin(a) * r
      const d = shoreDist(x, z)
      if (i > 0 && Math.sign(d) !== Math.sign(prev)) {
        // Refine between the two samples.
        let lo = ((i - 1) / n) * Math.PI * 2
        let hi = a
        for (let k = 0; k < 12; k++) {
          const m = (lo + hi) / 2
          const dm = shoreDist(Math.cos(m) * r, -Math.sin(m) * r)
          if (Math.sign(dm) === Math.sign(prev)) lo = m
          else hi = m
        }
        add(Math.cos(lo) * r, -Math.sin(lo) * r)
      }
      prev = d
    }
  }
  return pts
}

export const SEA_Y = HOUSE.sea

/** A soft round puff for the spray. */
let puff: THREE.Texture | null = null
export function sprayPuff() {
  if (puff || typeof document === 'undefined') return puff
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  if (!g) return null
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  puff = new THREE.CanvasTexture(c)
  return puff
}
