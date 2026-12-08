import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Kind } from './garagehall'

/**
 * The gun wall's replicas, modelled from side profiles: each piece is an extruded outline (stock, receiver,
 * grip, a curved magazine) or a turned part (barrel, scope, muzzle), so the silhouette reads as the real thing
 * from across the hall and the parts read up close. Built in a local frame: x along the bore (muzzle at +x),
 * y up (the bore at y 0), z through the gun, centred; the side with the bolt and ports is +z.
 * Polymer furniture is `plastic`, receivers and fittings `dark`, barrels and small steel `steel`.
 */
export type Part = [Kind, THREE.BufferGeometry]
export type GunKind = 'carbine' | 'precision' | 'shotgun'

/** Nominal lengths, butt to muzzle (metres). */
export const GUN_LENGTH: Record<GunKind, number> = { carbine: 0.86, precision: 1.15, shotgun: 0.98 }

/** An outline (x, y pairs) pushed out `t` thick, centred on z; indexed, so it merges with the boxes. */
function slab(pts: [number, number][], t: number) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 6 })
  g.translate(0, 0, -t / 2)
  g.deleteAttribute('uv')
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
  return mergeVertices(g)
}
const box = (sx: number, sy: number, sz: number, x: number, y: number, z = 0) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z)
/** A turned part along x, from x0 to x1. */
const tube = (r: number, x0: number, x1: number, y: number, z = 0, segs = 12, r1 = r) => new THREE.CylinderGeometry(r1, r, x1 - x0, segs, 1).rotateZ(-Math.PI / 2).translate((x0 + x1) / 2, y, z)
/** A turned part standing along y. */
const post = (r: number, h: number, x: number, y: number, z = 0, segs = 10) => new THREE.CylinderGeometry(r, r, h, segs, 1).translate(x, y, z)
/** A turned part across the gun (along z). */
const knob = (r: number, len: number, x: number, y: number, z: number, segs = 10) => new THREE.CylinderGeometry(r, r, len, segs, 1).rotateX(Math.PI / 2).translate(x, y, z)

/** A picatinny rail from x0 to x1 with its top at y: a base and a tooth every 2 cm. */
function rail(out: Part[], x0: number, x1: number, y: number, w = 0.022) {
  out.push(['dark', box(x1 - x0, 0.008, w, (x0 + x1) / 2, y - 0.008)])
  for (let x = x0 + 0.008; x < x1 - 0.004; x += 0.02) out.push(['dark', box(0.011, 0.006, w + 0.004, x, y - 0.001)])
}

/** Slots in a handguard's sides (M-LOK style), both sides. */
function slots(out: Part[], x0: number, x1: number, y: number, half: number, n: number) {
  const step = (x1 - x0) / n
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) out.push(['carbon', box(step * 0.6, 0.012, 0.003, x0 + step * (i + 0.5), y, s * half)])
}

/** A trigger guard and trigger under the receiver, ahead of the grip. */
function trigger(out: Part[], x: number, y: number) {
  out.push(['dark', box(0.07, 0.005, 0.016, x, y - 0.04)])
  out.push(['dark', box(0.005, 0.04, 0.016, x + 0.035, y - 0.02)])
  out.push(['steel', box(0.006, 0.022, 0.006, x - 0.008, y - 0.016)])
}

/** A short sight tube (red dot) or a long riflescope, on rings over the rail. */
function optic(out: Part[], x0: number, x1: number, y: number, r: number, bell: number) {
  out.push(['dark', tube(r, x0 + 0.03, x1 - 0.04, y)])
  out.push(['dark', tube(r, x1 - 0.04, x1, y, 0, 16, bell)])
  out.push(['dark', tube(bell * 0.9, x0, x0 + 0.03, y, 0, 16, r)])
  out.push(['glass', tube(bell * 0.85, x1, x1 + 0.002, y, 0, 16)])
  const mid = (x0 + x1) / 2
  out.push(['dark', post(r * 0.8, r * 1.2, mid, y + r + r * 0.5)])
  out.push(['dark', knob(r * 0.8, r * 1.2, mid, y, r + r * 0.5)])
  for (const k of [-0.28, 0.28]) out.push(['dark', box(0.018, y - 0.004, 0.026, mid + k * (x1 - x0), (y - 0.004) / 2 + 0.001)])
}

function carbine(out: Part[]) {
  // Collapsible stock on its buffer tube, with a rubber pad.
  out.push(['dark', tube(0.016, -0.3, -0.13, -0.004)])
  out.push(['plastic', slab([[-0.43, 0.024], [-0.31, 0.024], [-0.28, 0.002], [-0.28, -0.02], [-0.34, -0.034], [-0.43, -0.082]], 0.04)])
  out.push(['rubber', box(0.012, 0.11, 0.041, -0.436, -0.029)])
  // Lower receiver with its magazine well, a curved magazine, the pistol grip and trigger.
  out.push(['dark', slab([[-0.14, 0.0], [0.07, 0.0], [0.07, -0.03], [0.045, -0.035], [0.045, -0.07], [-0.005, -0.07], [-0.02, -0.04], [-0.12, -0.04], [-0.14, -0.028]], 0.032)])
  const mag = new THREE.Shape()
  mag.moveTo(0.0, -0.068)
  mag.lineTo(0.042, -0.068)
  mag.quadraticCurveTo(0.05, -0.15, 0.08, -0.22)
  mag.lineTo(0.042, -0.228)
  mag.quadraticCurveTo(0.012, -0.15, 0.0, -0.068)
  out.push(['plastic', shaped(mag, 0.026)])
  out.push(['plastic', slab([[-0.075, -0.035], [-0.045, -0.035], [-0.07, -0.15], [-0.108, -0.148], [-0.098, -0.11]], 0.03)])
  trigger(out, -0.01, -0.035)
  // Upper receiver: ejection port and forward assist on the right, charging handle at the back, a full-length top rail.
  out.push(['dark', box(0.21, 0.042, 0.032, -0.035, 0.021)])
  out.push(['steel', box(0.055, 0.016, 0.002, 0.0, 0.022, 0.017)])
  out.push(['dark', knob(0.008, 0.02, 0.045, 0.03, 0.022)])
  out.push(['dark', box(0.03, 0.01, 0.042, -0.15, 0.04)])
  rail(out, -0.14, 0.3, 0.056)
  // Free-float handguard with slots; the barrel, gas block, front sight and a muzzle brake.
  out.push(['dark', box(0.23, 0.048, 0.042, 0.185, 0.016)])
  slots(out, 0.09, 0.29, 0.012, 0.0215, 4)
  out.push(['steel', tube(0.009, 0.3, 0.4, 0.008)])
  out.push(['dark', box(0.02, 0.024, 0.02, 0.32, 0.02)])
  out.push(['dark', slab([[0.29, 0.05], [0.3, 0.05], [0.305, 0.095], [0.297, 0.095]], 0.008)])
  out.push(['dark', tube(0.014, 0.4, 0.45, 0.008, 0, 10)])
  for (const k of [0.41, 0.425, 0.44]) out.push(['carbon', box(0.006, 0.02, 0.003, k, 0.008, 0.0145)])
  // A red dot on its riser.
  optic(out, -0.1, -0.02, 0.09, 0.019, 0.024)
}

function precision(out: Part[]) {
  // Chassis stock: adjustable cheek riser, a vertical grip, a hook under the butt; rubber pad.
  out.push(['plastic', slab([[-0.58, 0.05], [-0.38, 0.05], [-0.36, 0.025], [-0.3, 0.012], [-0.21, -0.01], [-0.18, -0.135], [-0.23, -0.14], [-0.26, -0.045], [-0.36, -0.055], [-0.39, -0.09], [-0.45, -0.09], [-0.47, -0.06], [-0.58, -0.085]], 0.05)])
  out.push(['dark', box(0.13, 0.012, 0.05, -0.46, 0.058)])
  out.push(['rubber', box(0.014, 0.145, 0.05, -0.587, -0.018)])
  // Round receiver with its bolt (the handle sweeps out to the right), a detachable box magazine, trigger.
  out.push(['dark', tube(0.023, -0.21, 0.07, 0.012, 0, 16)])
  out.push(['steel', knob(0.006, 0.05, -0.14, 0.008, 0.045)])
  out.push(['steel', new THREE.SphereGeometry(0.012, 10, 8).translate(-0.14, 0.004, 0.072)])
  out.push(['dark', box(0.075, 0.085, 0.036, -0.06, -0.055)])
  out.push(['dark', box(0.26, 0.02, 0.05, -0.08, -0.018)])
  trigger(out, -0.135, -0.02)
  // The fore-end, with slots and a folded bipod under it; the heavy barrel and a brake.
  out.push(['dark', box(0.28, 0.05, 0.056, 0.2, -0.005)])
  slots(out, 0.08, 0.32, -0.005, 0.0285, 5)
  for (const s of [-1, 1]) out.push(['steel', tube(0.005, 0.15, 0.33, -0.042, s * 0.014)])
  out.push(['dark', box(0.04, 0.02, 0.05, 0.33, -0.04)])
  out.push(['steel', tube(0.013, 0.34, 0.53, 0.012, 0, 12, 0.011)])
  out.push(['dark', box(0.06, 0.034, 0.034, 0.56, 0.012)])
  for (const k of [0.545, 0.56, 0.575]) for (const s of [-1, 1]) out.push(['carbon', box(0.007, 0.022, 0.003, k, 0.012, s * 0.0175)])
  // A long scope: big objective, elevation turret on top, windage on the right, on two rings.
  rail(out, -0.2, 0.06, 0.04, 0.02)
  optic(out, -0.27, 0.17, 0.085, 0.017, 0.029)
}

function shotgun(out: Part[]) {
  // Fixed stock and grip in one, a receiver with a shell carrier on the side, barrel over a magazine tube, a ribbed pump.
  out.push(['plastic', slab([[-0.5, 0.025], [-0.22, 0.012], [-0.16, 0.0], [-0.13, -0.035], [-0.16, -0.06], [-0.2, -0.12], [-0.24, -0.12], [-0.23, -0.07], [-0.5, -0.11]], 0.045)])
  out.push(['rubber', box(0.016, 0.135, 0.046, -0.507, -0.043)])
  out.push(['dark', box(0.2, 0.06, 0.036, -0.04, 0.0)])
  out.push(['steel', box(0.07, 0.022, 0.002, -0.03, 0.01, 0.019)])
  trigger(out, -0.1, -0.03)
  for (let i = 0; i < 4; i++) out.push(['paintRed', knob(0.0105, 0.008, -0.085 + i * 0.024, -0.008, -0.022)])
  out.push(['dark', box(0.1, 0.034, 0.003, -0.05, -0.008, -0.019)])
  out.push(['steel', tube(0.012, 0.06, 0.48, 0.012)])
  out.push(['dark', tube(0.011, 0.06, 0.4, -0.016)])
  out.push(['plastic', box(0.17, 0.034, 0.04, 0.2, -0.016)])
  for (let i = 0; i < 6; i++) out.push(['plastic', box(0.008, 0.038, 0.044, 0.13 + i * 0.028, -0.016)])
  out.push(['dark', box(0.018, 0.04, 0.014, 0.4, -0.002)])
  out.push(['steel', new THREE.SphereGeometry(0.004, 8, 6).translate(0.47, 0.027, 0)])
  rail(out, -0.12, 0.05, 0.04, 0.02)
}

/** Any outline shape pushed out `t` thick (curves allowed), centred on z. */
function shaped(s: THREE.Shape, t: number) {
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 8 })
  g.translate(0, 0, -t / 2)
  g.deleteAttribute('uv')
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
  return mergeVertices(g)
}

/** A long gun of `kind`, scaled to `len` overall, in the local frame. */
export function longGun(kind: GunKind, len = GUN_LENGTH[kind]): Part[] {
  const out: Part[] = []
  if (kind === 'carbine') carbine(out)
  else if (kind === 'precision') precision(out)
  else shotgun(out)
  const k = len / GUN_LENGTH[kind]
  for (const [, g] of out) g.scale(k, k, 1)
  return out
}

/** A pistol, muzzle at +x, slide on top, 0.19 m long. */
export function pistol(): Part[] {
  const out: Part[] = []
  out.push(['dark', box(0.19, 0.032, 0.026, 0.0, 0.0)])
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) out.push(['carbon', box(0.004, 0.024, 0.002, -0.085 + i * 0.008, 0.0, s * 0.0135)])
  out.push(['steel', box(0.04, 0.012, 0.002, 0.01, 0.006, 0.0135)])
  out.push(['steel', tube(0.006, 0.095, 0.1, 0.002)])
  out.push(['dark', box(0.008, 0.008, 0.008, 0.088, 0.019)])
  out.push(['dark', box(0.01, 0.008, 0.02, -0.088, 0.019)])
  out.push(['plastic', box(0.17, 0.02, 0.024, 0.005, -0.025)])
  out.push(['plastic', slab([[-0.095, -0.03], [-0.045, -0.03], [-0.065, -0.13], [-0.11, -0.125]], 0.028)])
  out.push(['plastic', box(0.006, 0.012, 0.03, -0.087, -0.128)])
  out.push(['plastic', box(0.055, 0.005, 0.016, 0.0, -0.058)])
  out.push(['plastic', box(0.005, 0.03, 0.016, 0.026, -0.043)])
  out.push(['steel', box(0.006, 0.018, 0.006, -0.008, -0.044)])
  return out
}

/** A slatwall hook: a plate in the groove and an arm out from the wall with an upturned tip (local frame: wall at z 0, out to +z). */
export function hook(): Part[] {
  return [
    ['steel', box(0.03, 0.05, 0.008, 0, 0, 0.004)],
    ['steel', knob(0.005, 0.1, 0, -0.012, 0.05)],
    ['steel', post(0.005, 0.03, 0, 0.002, 0.098)],
  ]
}

/** Every part moved by a matrix. */
export function placed(parts: Part[], m: THREE.Matrix4): Part[] {
  for (const [, g] of parts) g.applyMatrix4(m)
  return parts
}
