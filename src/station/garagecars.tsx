import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BUILT_IN, COLLECTION, GLOW, isGlb, noSun, type CarEntry, type Finish } from './garage'
import type { Glows, Zone } from './garagemats'
import { GARAGE, hallToWorld } from './layout'
import { VAULT } from './portaldoor'
import { useStation } from './stationStore'

/**
 * What stands in the garage: placeholder cars (smooth lofted bodies, glass,
 * wheels, lights: a coupe, a supercar, an SUV, a saloon, a GT, a hypercar, a
 * pickup, two motorbikes), the armour suits in their
 * cases, and the swap for a real model: a car whose `model` in cars.json is a
 * .glb is that file instead (and falls back to the coupe if it won't load).
 * Cars face +z (towards the roll-up door) at rotation 0.
 */

type Curve = [number, number][]
/** A smooth value along 0..1 through a few key points (a cubic Hermite spline: no lumps between keys). */
function at(k: Curve, u: number) {
  const n = k.length
  if (u <= k[0][0]) return k[0][1]
  if (u >= k[n - 1][0]) return k[n - 1][1]
  let i = 1
  while (u > k[i][0]) i++
  const [u0, y0] = k[i - 1]
  const [u1, y1] = k[i]
  const a = k[Math.max(0, i - 2)]
  const b = k[Math.min(n - 1, i + 1)]
  const d = u1 - u0
  const m0 = ((y1 - a[1]) / (u1 - a[0] || 1)) * d
  const m1 = ((b[1] - y0) / (b[0] - u0 || 1)) * d
  const t = (u - u0) / d
  const t2 = t * t
  const t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1
}

type Spec = {
  length: number
  /** Body: top and underside heights and half width along the car (0 tail, 1 nose). */
  top: Curve
  bottom: Curve
  half: Curve
  /** The glass canopy: where it runs, how high the roof is along it, and how much narrower than the body. */
  glass: { from: number; to: number; roof: Curve; narrow: number }
  wheel: { r: number; width: number; rearWidth: number; front: number; rear: number }
  /** How square the body's cross-section is below and above the shoulder (2 = an ellipse, higher = a box). */
  box: { lower: number; upper: number }
  wing: boolean
  /** Panel lines: the doors' front and rear edge, the hood's and the boot's, along 0..1. */
  panels: { door: [number, number]; hood: number; boot: number }
}

type Bike = 'supermoto' | 'naked'
const isBike = (k: string): k is Bike => k === 'supermoto' || k === 'naked'

const SPECS: Record<Exclude<(typeof BUILT_IN)[number], 'tumbler' | Bike>, Spec> = {
  sedan: {
    length: 4.98,
    top: [[0, 0.62], [0.04, 0.8], [0.12, 0.94], [0.3, 0.98], [0.45, 1.0], [0.7, 1.04], [0.9, 1.06], [0.97, 1.0], [1, 0.88]],
    bottom: [[0, 0.36], [0.04, 0.22], [0.1, 0.16], [0.9, 0.16], [0.97, 0.2], [1, 0.3]],
    half: [[0, 0.74], [0.08, 0.9], [0.22, 0.96], [0.5, 0.97], [0.8, 0.96], [0.94, 0.9], [1, 0.76]],
    glass: { from: 0.24, to: 0.76, roof: [[0.24, 1.0], [0.32, 1.3], [0.44, 1.44], [0.58, 1.45], [0.68, 1.38], [0.76, 1.05]], narrow: 0.84 },
    wheel: { r: 0.355, width: 0.3, rearWidth: 0.34, front: 1.5, rear: -1.48 },
    box: { lower: 5, upper: 3.8 },
    wing: false,
    panels: { door: [0.36, 0.72], hood: 0.8, boot: 0.2 },
  },
  gt: {
    length: 4.66,
    top: [[0, 0.64], [0.05, 0.82], [0.14, 0.95], [0.3, 0.97], [0.5, 0.97], [0.62, 0.96], [0.8, 0.88], [0.94, 0.74], [1, 0.6]],
    bottom: [[0, 0.32], [0.05, 0.2], [0.12, 0.15], [0.88, 0.15], [0.97, 0.12], [1, 0.14]],
    half: [[0, 0.76], [0.08, 0.92], [0.22, 0.99], [0.5, 0.98], [0.78, 0.96], [0.94, 0.84], [1, 0.62]],
    glass: { from: 0.22, to: 0.6, roof: [[0.22, 0.98], [0.3, 1.14], [0.4, 1.26], [0.5, 1.27], [0.6, 1.0]], narrow: 0.76 },
    wheel: { r: 0.36, width: 0.3, rearWidth: 0.37, front: 1.36, rear: -1.36 },
    box: { lower: 5.5, upper: 3.5 },
    wing: false,
    panels: { door: [0.3, 0.54], hood: 0.64, boot: 0.14 },
  },
  hyper: {
    length: 4.78,
    top: [[0, 0.58], [0.06, 0.78], [0.16, 0.92], [0.3, 0.98], [0.42, 0.96], [0.58, 0.88], [0.78, 0.78], [0.92, 0.62], [1, 0.48]],
    bottom: [[0, 0.28], [0.05, 0.18], [0.12, 0.13], [0.88, 0.13], [0.97, 0.1], [1, 0.12]],
    half: [[0, 0.8], [0.08, 0.96], [0.25, 1.02], [0.5, 1.03], [0.8, 0.99], [0.94, 0.86], [1, 0.64]],
    glass: { from: 0.3, to: 0.62, roof: [[0.3, 0.96], [0.38, 1.06], [0.46, 1.12], [0.54, 1.09], [0.62, 0.9]], narrow: 0.72 },
    wheel: { r: 0.355, width: 0.31, rearWidth: 0.4, front: 1.38, rear: -1.34 },
    box: { lower: 6, upper: 3.3 },
    wing: true,
    panels: { door: [0.34, 0.56], hood: 0.7, boot: 0.22 },
  },
  pickup: {
    length: 5.92,
    top: [[0, 1.28], [0.04, 1.34], [0.38, 1.36], [0.46, 1.42], [0.66, 1.46], [0.8, 1.5], [0.93, 1.46], [0.98, 1.3], [1, 1.15]],
    bottom: [[0, 0.52], [0.04, 0.42], [0.1, 0.37], [0.9, 0.37], [0.97, 0.42], [1, 0.52]],
    half: [[0, 1.0], [0.1, 1.07], [0.5, 1.09], [0.9, 1.08], [0.98, 0.98], [1, 0.9]],
    glass: { from: 0.4, to: 0.72, roof: [[0.4, 1.4], [0.45, 1.8], [0.52, 2.0], [0.62, 2.0], [0.7, 1.8], [0.72, 1.5]], narrow: 0.88 },
    wheel: { r: 0.44, width: 0.34, rearWidth: 0.34, front: 1.8, rear: -1.78 },
    box: { lower: 6, upper: 5 },
    wing: false,
    panels: { door: [0.42, 0.7], hood: 0.78, boot: 0.05 },
  },
  supercar: {
    length: 4.55,
    top: [[0, 0.6], [0.06, 0.8], [0.14, 0.93], [0.26, 0.98], [0.4, 0.98], [0.55, 0.9], [0.72, 0.78], [0.88, 0.62], [0.97, 0.46], [1, 0.38]],
    bottom: [[0, 0.3], [0.05, 0.2], [0.12, 0.15], [0.88, 0.15], [0.97, 0.12], [1, 0.14]],
    half: [[0, 0.74], [0.1, 0.92], [0.24, 1.0], [0.5, 0.97], [0.78, 0.92], [0.94, 0.82], [1, 0.62]],
    glass: { from: 0.3, to: 0.64, roof: [[0.3, 0.98], [0.38, 1.08], [0.47, 1.14], [0.56, 1.09], [0.64, 0.92]], narrow: 0.7 },
    wheel: { r: 0.35, width: 0.27, rearWidth: 0.33, front: 1.36, rear: -1.3 },
    box: { lower: 5.5, upper: 3.5 },
    wing: true,
    panels: { door: [0.4, 0.62], hood: 0.74, boot: 0.2 },
  },
  coupe: {
    length: 4.7,
    top: [[0, 0.78], [0.06, 0.92], [0.14, 0.99], [0.28, 1.01], [0.5, 1.0], [0.66, 0.97], [0.82, 0.88], [0.94, 0.72], [1, 0.58]],
    bottom: [[0, 0.4], [0.05, 0.27], [0.1, 0.2], [0.9, 0.2], [0.97, 0.18], [1, 0.22]],
    half: [[0, 0.76], [0.1, 0.9], [0.3, 0.93], [0.7, 0.93], [0.92, 0.87], [1, 0.68]],
    glass: { from: 0.2, to: 0.64, roof: [[0.2, 1.01], [0.3, 1.26], [0.44, 1.38], [0.56, 1.33], [0.64, 1.0]], narrow: 0.82 },
    wheel: { r: 0.34, width: 0.25, rearWidth: 0.28, front: 1.4, rear: -1.35 },
    box: { lower: 5, upper: 3.3 },
    wing: false,
    panels: { door: [0.34, 0.6], hood: 0.76, boot: 0.14 },
  },
  suv: {
    length: 4.9,
    top: [[0, 1.2], [0.06, 1.3], [0.2, 1.37], [0.5, 1.38], [0.7, 1.3], [0.88, 1.12], [0.97, 0.98], [1, 0.9]],
    bottom: [[0, 0.5], [0.05, 0.36], [0.12, 0.3], [0.9, 0.3], [1, 0.36]],
    half: [[0, 0.86], [0.1, 0.96], [0.5, 1.0], [0.9, 0.96], [1, 0.82]],
    glass: { from: 0.1, to: 0.74, roof: [[0.1, 1.34], [0.2, 1.7], [0.5, 1.84], [0.66, 1.78], [0.74, 1.3]], narrow: 0.9 },
    wheel: { r: 0.4, width: 0.3, rearWidth: 0.3, front: 1.5, rear: -1.45 },
    box: { lower: 6, upper: 4.2 },
    wing: false,
    panels: { door: [0.3, 0.7], hood: 0.82, boot: 0.1 },
  },
}

/** A car's side silhouette for the wall's blueprints: the body's top and underside, the glass roof, and the wheels, in metres along the car (tail to nose) and up. */
export function sideProfile(kind: string) {
  const spec = SPECS[kind as keyof typeof SPECS]
  if (!spec) return null
  const n = 60
  const along = (u: number) => (u - 0.5) * spec.length
  const top = Array.from({ length: n + 1 }, (_, i) => [along(i / n), at(spec.top, i / n)] as [number, number])
  const bottom = Array.from({ length: n + 1 }, (_, i) => [along(i / n), at(spec.bottom, i / n)] as [number, number])
  const g = spec.glass
  const roof = Array.from({ length: n + 1 }, (_, i) => g.from + ((g.to - g.from) * i) / n).map((u) => [along(u), at(g.roof, u)] as [number, number])
  return { length: spec.length, top, bottom, roof, wheels: [spec.wheel.front, spec.wheel.rear].map((z) => ({ z, r: spec.wheel.r })) }
}

type Detail = 0 | 1 | 2
const STATIONS = [36, 60, 84] as const
const RINGS = [20, 30, 42] as const
const SEG = [14, 22, 32] as const

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

type Wheel = { z: number; r: number }

/**
 * A smooth hull by lofting a cross-section along the car: square below the
 * shoulder, rounder above. Wheel arches are scooped out of it, and its vertex
 * colours carry baked darkening (under the car, inside the arches).
 */
function loft(spec: Spec, o: { from: number; to: number; top: (u: number) => number; bottom: (u: number) => number; half: (u: number) => number; detail: Detail; lower: number; upper: number; arches?: Wheel[]; ao?: boolean }) {
  const S = STATIONS[o.detail]
  const R = RINGS[o.detail]
  const W = R + 1
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= S; i++) {
    const u = o.from + ((o.to - o.from) * i) / S
    const z = (u - 0.5) * spec.length
    const y0 = o.bottom(u)
    const y1 = Math.max(o.top(u), y0 + 0.001)
    const hw = o.half(u)
    const mid = (y0 + y1) / 2
    const hh = (y1 - y0) / 2
    for (let j = 0; j <= R; j++) {
      const a = -Math.PI / 2 + (Math.PI * 2 * j) / R
      const c = Math.cos(a)
      const s = Math.sin(a)
      const n = s < 0 ? o.lower : o.upper
      let x = hw * Math.sign(c) * Math.abs(c) ** (2 / n)
      const y = mid + hh * Math.sign(s) * Math.abs(s) ** (2 / n)
      let shade = 1
      if (o.ao) {
        shade = 0.3 + 0.7 * smooth(0.1, 0.5, y)
        for (const w of o.arches ?? []) {
          const d = Math.hypot(z - w.z, y - w.r) / (w.r * 1.26)
          x *= 1 - 0.46 * smooth(1.0, 0.6, d)
          shade *= 1 - 0.93 * smooth(1.04, 0.72, d)
        }
      }
      pos.push(x, y, z)
      uv.push(u, j / R)
      col.push(shade, shade, shade)
    }
  }
  for (let i = 0; i < S; i++)
    for (let j = 0; j < R; j++) {
      const a = i * W + j
      const b = i * W + j + 1
      const c = (i + 1) * W + j
      const d = (i + 1) * W + j + 1
      idx.push(a, b, c, b, d, c)
    }
  // Close both ends with a fan to the middle of the last ring.
  for (const [ring, flip] of [[0, true], [S, false]] as const) {
    let cx = 0
    let cy = 0
    let cz = 0
    for (let j = 0; j < R; j++) {
      cx += pos[(ring * W + j) * 3]
      cy += pos[(ring * W + j) * 3 + 1]
      cz += pos[(ring * W + j) * 3 + 2]
    }
    const centre = pos.length / 3
    pos.push(cx / R, cy / R, cz / R)
    uv.push(0.995, 0.995)
    col.push(0.3, 0.3, 0.3)
    for (let j = 0; j < R; j++) {
      const a = ring * W + j
      const b = ring * W + j + 1
      idx.push(...(flip ? [b, a, centre] : [a, b, centre]))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const merged = (list: THREE.BufferGeometry[]) => mergeGeometries(list, false)
const placed = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))
  return g
}
/** Give a plain primitive what the hull has (a colour per vertex, and a UV in the panel map's blank corner) so they merge into one mesh. */
const asPaint = (g: THREE.BufferGeometry) => {
  const n = g.attributes.position.count
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(1), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(n * 2).fill(0.995), 2))
  return g
}

type CarParts = Record<'paint' | 'glass' | 'tyre' | 'rim' | 'carbon' | 'white' | 'red' | 'plastic' | 'chrome' | 'brake' | 'caliper' | 'amber', THREE.BufferGeometry | null>
const cache = new Map<string, CarParts>()
const panelMaps = new Map<string, THREE.CanvasTexture>()

/** The body's panel lines, drawn once per car shape: door outlines, hood and boot shut lines, a fuel flap, door handles. */
function panelMap(kind: keyof typeof SPECS) {
  const hit = panelMaps.get(kind)
  if (hit) return hit
  const spec = SPECS[kind]
  const W = 2048
  const H = 1024
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, W, H)
  g.strokeStyle = 'rgba(0,0,0,0.78)'
  g.lineCap = 'round'
  const X = (u: number) => u * W
  const Y = (v: number) => (1 - v) * H
  const line = (u0: number, v0: number, u1: number, v1: number, w: number) => {
    g.lineWidth = w
    g.beginPath()
    g.moveTo(X(u0), Y(v0))
    g.lineTo(X(u1), Y(v1))
    g.stroke()
  }
  const [d0, d1] = spec.panels.door
  for (const side of [0, 0.5]) {
    const lo = side + 0.07
    const hi = side + 0.4
    line(d0, lo, d0, hi, 5)
    line(d1, lo, d1, hi, 5)
    line(d0, hi, d1, hi, 4)
    line(d0, lo, d1, lo, 4)
    line(d0 + 0.015, side + 0.3, d0 + 0.04, side + 0.3, 7)
    line(spec.panels.boot - 0.05, side + 0.33, spec.panels.boot - 0.02, side + 0.33, 9)
  }
  line(spec.panels.hood, 0.38, spec.panels.hood, 0.62, 5)
  line(spec.panels.boot, 0.38, spec.panels.boot, 0.62, 5)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  panelMaps.set(kind, t)
  return t
}

/** A wheel: a rounded tyre, a spoked rim on a barrel, and (on the outside) a brake disc and caliper behind the spokes. */
function wheel(parts: Record<'tyre' | 'rim' | 'brake' | 'caliper' | 'chrome', THREE.BufferGeometry[]>, side: number, x: number, y: number, z: number, r: number, w: number, detail: Detail) {
  const seg = SEG[detail]
  const ri = r * 0.64
  const prof = [
    [ri, -w / 2], [r * 0.93, -w / 2], [r * 0.985, -w * 0.4], [r, -w * 0.18], [r, w * 0.18], [r * 0.985, w * 0.4], [r * 0.93, w / 2], [ri, w / 2],
  ].map(([a, b]) => new THREE.Vector2(a, b))
  const tyre = new THREE.LatheGeometry(prof, seg * 2).rotateZ(Math.PI / 2)
  parts.tyre.push(placed(tyre, x, y, z))
  const barrel = new THREE.CylinderGeometry(ri, ri, w * 0.92, seg, 1, true).rotateZ(Math.PI / 2)
  parts.rim.push(placed(barrel, x, y, z))
  const face = x + side * (w / 2 - 0.035)
  const hub = new THREE.CylinderGeometry(ri * 0.2, ri * 0.2, 0.05, seg).rotateZ(Math.PI / 2)
  parts.chrome.push(placed(hub, face + side * 0.012, y, z))
  parts.rim.push(placed(new THREE.CylinderGeometry(ri * 0.96, ri * 0.96, 0.012, seg).rotateZ(Math.PI / 2), face - side * 0.04, y, z))
  // Five twin spokes (a single blade each on Low), reaching from the hub to the lip, and five lug nuts round the hub.
  const spokes = 5
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2
    const [r0, r1] = [ri * 0.2, ri * 0.97]
    const mid = (r0 + r1) / 2
    for (const d of detail === 0 ? [0] : [-0.1, 0.1]) {
      const sp = new THREE.BoxGeometry(0.028, r1 - r0, detail === 0 ? 0.07 : 0.034)
      parts.rim.push(placed(sp, face, y + Math.cos(a + d) * mid, z + Math.sin(a + d) * mid, a + d, 0, 0))
    }
    if (detail > 0) {
      const lug = new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6).rotateZ(Math.PI / 2)
      parts.chrome.push(placed(lug, face + side * 0.02, y + Math.cos(a + 0.31) * ri * 0.3, z + Math.sin(a + 0.31) * ri * 0.3))
    }
  }
  parts.rim.push(placed(new THREE.TorusGeometry(ri * 0.985, 0.017, 6, seg * 2).rotateY(Math.PI / 2), face + side * 0.012, y, z))
  if (detail > 0) {
    parts.brake.push(placed(new THREE.CylinderGeometry(ri * 0.82, ri * 0.82, 0.022, seg).rotateZ(Math.PI / 2), x - side * 0.005, y, z))
    parts.caliper.push(placed(new THREE.BoxGeometry(0.07, ri * 0.38, ri * 0.55), x + side * 0.0, y + ri * 0.45, z + ri * 0.1))
  }
}

/** A lofted road car. */
function buildRoadCar(kind: keyof typeof SPECS, detail: Detail): CarParts {
  const spec = SPECS[kind]
  const top = (u: number) => at(spec.top, u)
  const half = (u: number) => at(spec.half, u)
  const zOf = (u: number) => (u - 0.5) * spec.length
  const uOf = (z: number) => z / spec.length + 0.5
  const w = spec.wheel
  const arches: Wheel[] = [
    { z: w.front, r: w.r },
    { z: w.rear, r: w.r },
  ]
  const hull = loft(spec, { from: 0, to: 1, top, bottom: (u) => at(spec.bottom, u), half, detail, lower: spec.box.lower, upper: spec.box.upper, arches, ao: true })
  const gl = spec.glass
  const gHalf = (u: number) => half(u) * gl.narrow
  const glass = loft(spec, { from: gl.from, to: gl.to, top: (u) => at(gl.roof, u), bottom: (u) => top(u) - 0.03, half: gHalf, detail, lower: 2.6, upper: 3 })
  const roof = loft(spec, { from: gl.from + 0.07, to: gl.to - 0.07, top: (u) => at(gl.roof, u) + 0.012, bottom: (u) => at(gl.roof, u) - 0.12, half: (u) => gHalf(u) * 0.86, detail, lower: 2.6, upper: 3 })
  const paint: THREE.BufferGeometry[] = [hull, asPaint(roof)]

  const T = { tyre: [] as THREE.BufferGeometry[], rim: [] as THREE.BufferGeometry[], brake: [] as THREE.BufferGeometry[], caliper: [] as THREE.BufferGeometry[], chrome: [] as THREE.BufferGeometry[] }
  for (const [z, ww] of [[w.front, w.width], [w.rear, w.rearWidth]] as const)
    for (const s of [-1, 1]) wheel(T, s, s * (half(uOf(z)) * 0.88 - 0.03), w.r, z, w.r, ww, detail)

  const carbon: THREE.BufferGeometry[] = [
    placed(new THREE.BoxGeometry(half(0.97) * 1.5, 0.035, 0.34), 0, 0.1, zOf(1) - 0.06),
    placed(new THREE.BoxGeometry(half(0.03) * 1.3, 0.07, 0.3), 0, at(spec.bottom, 0) - 0.03, zOf(0) + 0.06),
  ]
  for (const s of [-1, 1]) carbon.push(placed(new THREE.BoxGeometry(0.06, 0.1, (spec.panels.door[1] - spec.panels.door[0] + 0.3) * spec.length), s * (half(0.5) * 0.93), at(spec.bottom, 0.5) + 0.07, 0))
  if (spec.wing) {
    const y = top(0.07) + 0.2
    carbon.push(placed(new THREE.BoxGeometry(half(0.1) * 1.9, 0.035, 0.36), 0, y, zOf(0.03)))
    for (const s of [-1, 1]) {
      carbon.push(placed(new THREE.BoxGeometry(0.03, 0.2, 0.4), s * half(0.1) * 0.95, y - 0.02, zOf(0.03)))
      carbon.push(placed(new THREE.BoxGeometry(0.035, 0.26, 0.1), s * half(0.1) * 0.42, y - 0.13, zOf(0.05), 0.25))
    }
  } else if (kind === 'coupe') carbon.push(placed(new THREE.BoxGeometry(half(0.04) * 1.5, 0.03, 0.2), 0, top(0.05) + 0.01, zOf(0.03), -0.12))

  // Lamps: LED slits at the nose, a red light bar across the tail; grille and intakes in black.
  const white: THREE.BufferGeometry[] = []
  const plastic: THREE.BufferGeometry[] = []
  const red: THREE.BufferGeometry[] = []
  const chrome: THREE.BufferGeometry[] = [...T.chrome]
  for (const s of [-1, 1]) {
    const un = 0.945
    white.push(placed(new THREE.BoxGeometry(0.4, 0.028, 0.05), s * half(un) * 0.6, top(un) - 0.07, zOf(un) + 0.02, 0, s * 0.3, s * 0.05))
    plastic.push(placed(new THREE.BoxGeometry(0.46, 0.09, 0.05), s * half(0.985) * 0.55, top(0.985) - 0.2, zOf(0.985) + 0.03))
    chrome.push(placed(new THREE.CylinderGeometry(0.045, 0.04, 0.12, 14).rotateX(Math.PI / 2), s * 0.28, at(spec.bottom, 0) + 0.1, zOf(0) - 0.03))
    // mirrors
    plastic.push(placed(new THREE.BoxGeometry(0.05, 0.05, 0.08), s * (gHalf(gl.from + 0.04) + 0.15), at(gl.roof, gl.from + 0.04) - 0.28, zOf(gl.from + 0.05)))
  }
  plastic.push(placed(new THREE.BoxGeometry(half(0.985) * 1.0, 0.1, 0.05), 0, top(0.985) - 0.21, zOf(0.992)))
  red.push(placed(new THREE.BoxGeometry(half(0.02) * 1.5, 0.035, 0.05), 0, top(0.02) - 0.12, zOf(0.0) - 0.01))
  plastic.push(placed(new THREE.BoxGeometry(half(0.02) * 1.3, 0.12, 0.05), 0, at(spec.bottom, 0.02) + 0.14, zOf(0.0) - 0.015))

  const m = (list: THREE.BufferGeometry[]) => (list.length ? merged(list) : null)
  return {
    paint: merged(paint),
    glass,
    tyre: m(T.tyre),
    rim: m(T.rim),
    carbon: m(carbon),
    white: m(white),
    red: m(red),
    plastic: m(plastic),
    chrome: m(chrome),
    brake: m(T.brake),
    caliper: m(T.caliper),
    amber: null,
  }
}

/** The Batmobile-style armoured car: a low wedge of black plates, big rear tyres, a turbine at the tail. */
/**
 * The hero car: an original armoured night-patrol machine (not any film's car). A low faceted hull in
 * layered matte plates, a narrow canopy with slit windows, open front wheels on exposed wishbones and
 * coil-overs, huge treaded rear tyres under angular armour fenders, slit lamps and a recessed jet nozzle.
 * About 4.9 m long and 2.9 m across the rear tyres; faces +z.
 */
function buildTumbler(detail: Detail): CarParts {
  const seg = SEG[detail]
  const curve = [6, 10, 16][detail]
  /** The turntable's deck (Turntable below) is DECK.h thick: the whole car is raised onto it, tyres on the deck. */
  const TT = DECK.h
  const tyre: THREE.BufferGeometry[] = []
  const chrome: THREE.BufferGeometry[] = []
  const rim: THREE.BufferGeometry[] = []
  const brake: THREE.BufferGeometry[] = []
  const caliper: THREE.BufferGeometry[] = []
  const paint: THREE.BufferGeometry[] = []
  const carbon: THREE.BufferGeometry[] = []
  const white: THREE.BufferGeometry[] = []
  const red: THREE.BufferGeometry[] = []
  const plastic: THREE.BufferGeometry[] = []
  const glass: THREE.BufferGeometry[] = []
  // Wheels: centres, radii, half-track and tyre widths. Everything else is laid out round these.
  const FZ = 1.62, FR = 0.35, FX = 0.86, FW = 0.3
  const RZ = -1.5, RR = 0.375, RX = 0.88, RW = 0.36
  const box = (list: THREE.BufferGeometry[], sx: number, sy: number, sz: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => list.push(placed(new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx, ry, rz))
  /** A side profile (a Shape in z, y) extruded across the car, `width` wide at `x`, its edges rounded by `bevel`. */
  const side = (list: THREE.BufferGeometry[], sh: THREE.Shape, width: number, x: number, bevel: number) => {
    const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: detail ? 3 : 1, curveSegments: curve })
    g.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2)
    list.push(placed(g, x, 0, 0))
  }
  const shape = (pts: [number, number][]) => new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)))

  // ---- the centre body, between the wheels: a long tapered nose, the cowl, a cockpit tub sunk under the canopy,
  // the rear deck and a cut-off tail.
  const centre = new THREE.Shape()
  centre.moveTo(2.3, 0.16)
  centre.lineTo(2.52, 0.27)
  centre.quadraticCurveTo(2.2, 0.44, 1.55, 0.62)
  centre.quadraticCurveTo(1.2, 0.72, 0.95, 0.74)
  centre.lineTo(0.9, 0.6)
  centre.lineTo(-0.95, 0.6)
  centre.lineTo(-1.0, 0.82)
  centre.quadraticCurveTo(-1.7, 0.88, -2.3, 0.78)
  centre.lineTo(-2.5, 0.62)
  centre.lineTo(-2.5, 0.32)
  centre.lineTo(-2.3, 0.18)
  centre.lineTo(-1.6, 0.14)
  centre.lineTo(1.8, 0.14)
  centre.closePath()
  side(paint, centre, 1.38, 0, 0.04)
  // ---- the side pods: fenders hugging each wheel (the arches cut close round the tyre), the haunch over the rear
  // wheel higher than the front fender, the sill between them.
  const pod = new THREE.Shape()
  const arch = (cy: number, r: number, floor: number) => {
    const dz = Math.sqrt(r * r - (cy - floor) ** 2)
    const a = Math.atan2(floor - cy, dz)
    return { dz, a }
  }
  const fa = arch(FR, FR + 0.045, 0.16)
  const ra = arch(RR, RR + 0.045, 0.16)
  pod.moveTo(2.36, 0.2)
  pod.lineTo(FZ + fa.dz, 0.16)
  pod.absarc(FZ, FR, FR + 0.045, fa.a, Math.PI - fa.a, false)
  pod.lineTo(RZ + ra.dz, 0.16)
  pod.absarc(RZ, RR, RR + 0.045, ra.a, Math.PI - ra.a, false)
  pod.lineTo(-2.38, 0.24)
  pod.lineTo(-2.45, 0.5)
  pod.quadraticCurveTo(-2.2, 0.8, -1.6, 0.86)
  pod.quadraticCurveTo(-1.0, 0.86, -0.6, 0.76)
  pod.quadraticCurveTo(0.4, 0.68, 1.1, 0.7)
  pod.quadraticCurveTo(1.6, 0.75, 1.95, 0.66)
  pod.quadraticCurveTo(2.3, 0.52, 2.36, 0.2)
  for (const s of [-1, 1]) side(paint, pod, 0.36, s * 0.86, 0.05)
  // ---- the canopy: low, enclosed, set back; tinted glass over a dark tub with two seats and a dash, a roof spine.
  side(glass, shape([[0.98, 0.72], [0.35, 1.04], [-0.35, 1.1], [-0.92, 0.98], [-1.02, 0.8], [0.9, 0.72]]), 1.02, 0, 0.05)
  side(paint, shape([[0.3, 1.06], [-0.35, 1.13], [-0.85, 1.02], [-0.8, 0.99], [-0.35, 1.095], [0.3, 1.035]]), 0.3, 0, 0.015)
  for (const s of [-1, 1]) {
    box(plastic, 0.42, 0.06, 0.5, s * 0.25, 0.64, -0.3)
    box(plastic, 0.42, 0.42, 0.08, s * 0.25, 0.84, -0.58, -0.25)
  }
  box(carbon, 1.1, 0.12, 0.25, 0, 0.7, 0.62, 0.4)
  // ---- the deep side intake behind each door: a dark mouth with blades over and under it, carbon in its floor.
  for (const s of [-1, 1]) {
    box(plastic, 0.03, 0.26, 0.85, s * 1.045, 0.48, -0.55)
    box(paint, 0.1, 0.03, 0.95, s * 1.06, 0.62, -0.52, 0, 0, s * 0.35)
    box(paint, 0.08, 0.03, 0.8, s * 1.05, 0.34, -0.58, 0, 0, -s * 0.25)
    for (let k = 0; k < 4; k++) box(carbon, 0.06, 0.2, 0.012, s * 1.05, 0.48, -0.25 - k * 0.2, 0, s * 0.5)
    // Carbon sill and a blade along it.
    box(carbon, 0.06, 0.06, 2.0, s * 1.0, 0.18, 0.05)
  }
  // ---- the rear fins: two tall thin blades swept back from the haunches.
  for (const s of [-1, 1]) side(paint, shape([[-0.95, 0.84], [-1.95, 1.4], [-2.28, 1.42], [-2.2, 1.3], [-1.85, 0.84]]), 0.035, s * 0.66, 0.008)
  // ---- the nose: a carbon splitter, slit lamps, the tail lamps and a carbon diffuser with its fins.
  box(carbon, 1.7, 0.025, 0.4, 0, 0.17, 2.32)
  for (const s of [-1, 1]) {
    box(white, 0.34, 0.018, 0.04, s * 0.48, 0.4, 2.36, -0.35, s * 0.25)
    box(red, 0.5, 0.02, 0.03, s * 0.55, 0.62, -2.47)
  }
  box(carbon, 1.4, 0.05, 0.4, 0, 0.2, -2.3, 0.25)
  for (let k = -2; k <= 2; k++) box(carbon, 0.015, 0.14, 0.38, k * 0.26, 0.24, -2.3, 0.25)

  // The body narrows into the nose and the tail (seen from above); the wheels keep their track.
  const taper = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i)
      const f = z > 1.3 ? 1 - 0.38 * Math.min(1, (z - 1.3) / 1.2) ** 1.6 : z < -1.9 ? 1 - 0.12 * Math.min(1, (-1.9 - z) / 0.6) : 1
      p.setX(i, p.getX(i) * f)
    }
    return g
  }

  // ---- wheels: rubber tyres with rounded shoulders, deep-set five-spoke faces, a hub, a brake disc behind.
  const wheelAt = (x: number, z: number, r: number, w: number, side: number) => {
    const prof = [[r * 0.72, -w / 2], [r * 0.9, -w / 2], [r * 0.98, -w * 0.42], [r, -w * 0.28], [r, w * 0.28], [r * 0.98, w * 0.42], [r * 0.9, w / 2], [r * 0.72, w / 2]].map(([a, b]) => new THREE.Vector2(a, b))
    tyre.push(placed(new THREE.LatheGeometry(prof, seg * 2).rotateZ(Math.PI / 2), x, r, z))
    const face = x + side * (w / 2 - 0.07)
    plastic.push(placed(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.02, seg * 2).rotateZ(Math.PI / 2), face - side * 0.02, r, z))
    carbon.push(placed(new THREE.CylinderGeometry(r * 0.72, r * 0.72, w - 0.1, seg * 2, 1, true).rotateZ(Math.PI / 2), x, r, z))
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      rim.push(placed(new THREE.BoxGeometry(0.03, r * 0.6, 0.07), face, r + Math.cos(a) * r * 0.33, z + Math.sin(a) * r * 0.33, a, 0, 0))
    }
    rim.push(placed(new THREE.CylinderGeometry(r * 0.16, r * 0.18, 0.06, 16).rotateZ(Math.PI / 2), face, r, z))
    if (detail > 0) {
      brake.push(placed(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.025, seg).rotateZ(Math.PI / 2), face - side * 0.05, r, z))
      caliper.push(placed(new THREE.BoxGeometry(0.05, 0.14, 0.1), face - side * 0.07, r + r * 0.45, z - r * 0.15))
    }
  }
  for (const s of [-1, 1]) {
    wheelAt(s * FX, FZ, FR, FW, s)
    wheelAt(s * RX, RZ, RR, RW, s)
  }

  const body = new Set([paint, glass, carbon, plastic, white, red])
  const m = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null
    let g = merged(list.map((x) => asPaintAttrs(x.index ? x.toNonIndexed() : x)))
    if (body.has(list)) g = taper(g)
    // Smooth across shallow folds (the fenders' curves) but keep the creases: a long reflection runs unbroken over
    // a fender and breaks at the edges.
    if (list === paint || list === glass) g = toCreasedNormals(g, Math.PI / 6)
    return g.translate(0, TT, 0)
  }
  return {
    paint: m(paint),
    glass: m(glass),
    tyre: m(tyre),
    rim: m(rim),
    carbon: m(carbon),
    white: m(white),
    red: m(red),
    plastic: m(plastic),
    chrome: m(chrome),
    brake: m(brake),
    caliper: m(caliper),
    amber: null,
  }
}
/** Make every piece carry the same attributes (position, normal, uv) so they merge. */
function asPaintAttrs(g: THREE.BufferGeometry) {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 2).fill(0), 2))
  return g
}

type P3 = [number, number, number]
/** A round rod between two points. */
function rod(list: THREE.BufferGeometry[], a: P3, b: P3, r: number, seg = 8) {
  const A = new THREE.Vector3(...a)
  const B = new THREE.Vector3(...b)
  const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())
  list.push(g.applyMatrix4(new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1))))
}
/** A stretched ball: tanks, seats, tail sections. `sx, sy, sz` are half-sizes. */
const blob = (list: THREE.BufferGeometry[], seg: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, rx = 0) =>
  list.push(placed(new THREE.SphereGeometry(1, seg, Math.max(6, seg >> 1)).scale(sx, sy, sz), x, y, z, rx))
const slab = (list: THREE.BufferGeometry[], sx: number, sy: number, sz: number, x: number, y: number, z: number, rx = 0) => list.push(placed(new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx))

type BikeBits = Record<'tyre' | 'rim' | 'brake' | 'caliper' | 'chrome', THREE.BufferGeometry[]>
/** A motorbike wheel: round-shouldered tyre, a rim, spokes (laced, or cast) on both faces, discs and calipers. */
function bikeWheel(T: BikeBits, z: number, r: number, w: number, laced: boolean, discs: number, detail: Detail) {
  const seg = SEG[detail]
  const ri = r * 0.69
  const prof = [[ri, -w / 2], [r * 0.88, -w * 0.5], [r * 0.96, -w * 0.42], [r, -w * 0.2], [r, w * 0.2], [r * 0.96, w * 0.42], [r * 0.88, w * 0.5], [ri, w / 2]].map(([a, b]) => new THREE.Vector2(a, b))
  T.tyre.push(placed(new THREE.LatheGeometry(prof, seg * 2).rotateZ(Math.PI / 2), 0, r, z))
  T.rim.push(placed(new THREE.CylinderGeometry(ri, ri, w * 0.78, seg * 2, 1, true).rotateZ(Math.PI / 2), 0, r, z))
  T.rim.push(placed(new THREE.CylinderGeometry(ri * 0.16, ri * 0.16, w * 0.9, seg).rotateZ(Math.PI / 2), 0, r, z))
  for (const s of [-1, 1]) {
    if (laced) {
      const n = detail === 0 ? 10 : 18
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2
        const b = a + (k % 2 ? 0.18 : -0.18)
        rod(T.rim, [s * w * 0.4, r + Math.cos(a) * ri, z + Math.sin(a) * ri], [s * w * 0.12, r + Math.cos(b) * ri * 0.17, z + Math.sin(b) * ri * 0.17], 0.0035, 4)
      }
    } else {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2
        const len = ri * 0.9
        T.rim.push(placed(new THREE.BoxGeometry(0.012, len, 0.05), s * w * 0.28, r + Math.cos(a) * len * 0.5, z + Math.sin(a) * len * 0.5, a, 0, 0))
      }
    }
  }
  const dr = ri * 1.18
  for (let d = 0; d < discs; d++) {
    const s = discs === 1 ? 1 : d ? 1 : -1
    T.brake.push(placed(new THREE.CylinderGeometry(dr, dr, 0.006, seg * 2).rotateZ(Math.PI / 2), s * (w * 0.5 - 0.005), r, z))
    T.caliper.push(placed(new THREE.BoxGeometry(0.03, 0.06, 0.09), s * (w * 0.5 - 0.005), r + dr * 0.95, z + 0.02))
  }
}

/** A motorbike: a 450 supermoto, or a naked road bike. Faces +z like the cars, 2.1 m long. */
function buildBike(kind: Bike, detail: Detail): CarParts {
  const seg = SEG[detail]
  const moto = kind === 'supermoto'
  const r = moto ? 0.315 : 0.325
  const wb = moto ? 1.5 : 1.45
  const zf = wb / 2
  const zr = -wb / 2
  const T: BikeBits = { tyre: [], rim: [], brake: [], caliper: [], chrome: [] }
  bikeWheel(T, zf, r, moto ? 0.11 : 0.12, moto, moto ? 1 : 2, detail)
  bikeWheel(T, zr, r, moto ? 0.15 : 0.19, moto, 1, detail)
  const paint: THREE.BufferGeometry[] = []
  const plastic: THREE.BufferGeometry[] = []
  const carbon: THREE.BufferGeometry[] = []
  const chrome: THREE.BufferGeometry[] = []
  const alu: THREE.BufferGeometry[] = [...T.brake]
  const white: THREE.BufferGeometry[] = []
  const red: THREE.BufferGeometry[] = []
  const glass: THREE.BufferGeometry[] = []
  const amber: THREE.BufferGeometry[] = []
  const hx = moto ? 1.0 : 0.96
  for (const s of [-1, 1]) {
    // forks: upside-down stanchions, a lower leg, and the axle; the swingarm.
    rod(chrome, [s * 0.098, hx + 0.04, zf - 0.34], [s * 0.088, r + 0.2, zf - 0.04], 0.0215)
    rod(alu, [s * 0.088, r + 0.22, zf - 0.04], [s * 0.082, r, zf], 0.029)
    rod(alu, [s * (moto ? 0.075 : 0.08), moto ? 0.5 : 0.47, zr + 0.42], [s * 0.11, r, zr], 0.024)
    // frame spars from the headstock back to the swingarm pivot.
    rod(alu, [s * 0.045, hx - 0.02, zf - 0.32], [s * (moto ? 0.07 : 0.09), moto ? 0.58 : 0.55, zr + 0.43], moto ? 0.016 : 0.028)
    rod(alu, [s * (moto ? 0.07 : 0.09), moto ? 0.6 : 0.56, zr + 0.43], [s * 0.07, moto ? 0.9 : 0.86, zr + 0.15], moto ? 0.014 : 0.022)
    rod(chrome, [s * 0.14, hx + 0.03, zf - 0.37], [s * 0.4, hx + (moto ? 0.12 : 0.06), zf - 0.42], 0.011)
    rod(plastic, [s * 0.34, hx + (moto ? 0.12 : 0.06), zf - 0.42], [s * 0.46, hx + (moto ? 0.12 : 0.06), zf - 0.42], 0.018)
    slab(plastic, 0.05, 0.03, 0.12, s * 0.2, 0.3, zr + 0.8)
  }
  slab(plastic, 0.27, 0.035, 0.08, 0, hx + 0.02, zf - 0.33)
  // engine and cases, radiator.
  if (moto) {
    slab(plastic, 0.24, 0.32, 0.34, 0, 0.5, 0.06)
    rod(alu, [0, 0.62, 0.08], [0, 0.82, 0.2], 0.075)
    slab(carbon, 0.3, 0.2, 0.2, 0, 0.42, -0.04)
  } else {
    slab(plastic, 0.3, 0.34, 0.5, 0, 0.46, 0.02)
    for (const s of [-1, 1]) slab(carbon, 0.04, 0.22, 0.3, s * 0.17, 0.44, 0)
    slab(plastic, 0.24, 0.3, 0.07, 0, 0.58, zf - 0.38)
  }
  // tank, seat, tail, front bodywork.
  if (moto) {
    blob(paint, seg, 0.17, 0.14, 0.3, 0, 0.97, 0.06)
    blob(paint, seg, 0.1, 0.075, 0.34, 0, 0.98, -0.5, -0.05)
    for (const s of [-1, 1]) blob(paint, seg, 0.05, 0.15, 0.26, s * 0.13, 0.93, 0.26)
    blob(plastic, seg, 0.11, 0.035, 0.42, 0, 0.99, -0.3)
    slab(paint, 0.2, 0.22, 0.03, 0, 0.98, zf - 0.17)
    slab(white, 0.1, 0.035, 0.012, 0, 1.0, zf - 0.15)
    slab(plastic, 0.2, 0.05, 0.11, 0, 0.74, zf - 0.28)
  } else {
    blob(paint, seg, 0.155, 0.12, 0.31, 0, 0.9, 0.12)
    blob(paint, seg, 0.14, 0.09, 0.2, 0, 0.86, -0.12)
    blob(plastic, seg, 0.135, 0.045, 0.32, 0, 0.83, -0.34)
    blob(paint, seg, 0.115, 0.085, 0.3, 0, 0.87, -0.64, -0.14)
    blob(paint, seg, 0.17, 0.11, 0.1, 0, 1.0, zf - 0.19)
    for (const s of [-1, 1]) {
      slab(white, 0.1, 0.034, 0.014, s * 0.065, 0.985, zf - 0.075)
      slab(plastic, 0.03, 0.14, 0.3, s * 0.13, 0.56, 0.02)
    }
    blob(glass, seg, 0.13, 0.1, 0.012, 0, 1.12, zf - 0.27, -0.55)
  }
  slab(red, moto ? 0.1 : 0.13, 0.03, 0.025, 0, moto ? 1.0 : 0.88, zr - (moto ? 0.1 : 0.0) - 0.34)
  slab(amber, 0.03, 0.03, 0.03, 0.12, moto ? 0.99 : 0.86, zr - 0.3)
  // exhaust.
  if (moto) {
    rod(chrome, [0.09, 0.4, 0.22], [0.13, 0.7, -0.05], 0.027)
    rod(chrome, [0.13, 0.7, -0.05], [0.15, 0.86, -0.5], 0.03)
    chrome.push(placed(new THREE.CylinderGeometry(0.048, 0.044, 0.36, seg).rotateX(Math.PI / 2), 0.16, 0.87, -0.55))
  } else {
    rod(chrome, [0.07, 0.28, 0.12], [0.14, 0.4, -0.3], 0.026)
    chrome.push(placed(new THREE.CylinderGeometry(0.055, 0.05, 0.46, seg).rotateX(Math.PI / 2), 0.15, 0.4, -0.52))
  }
  // rear shock, and the mudguards.
  rod(moto ? T.caliper : alu, [0, moto ? 0.86 : 0.78, zr + 0.5], [0, 0.44, zr + 0.28], 0.03)
  const fender = (z: number, R: number, w: number, a0: number, a1: number) => paint.push(placed(new THREE.CylinderGeometry(R, R, w, seg * 2, 1, true, a0, a1).rotateZ(Math.PI / 2), 0, r, z))
  if (moto) {
    fender(zf, r + 0.1, 0.13, Math.PI * 0.62, Math.PI * 0.72)
    fender(zr, r + 0.07, 0.17, Math.PI * 1.2, Math.PI * 0.45)
  } else {
    fender(zf, r + 0.05, 0.14, Math.PI * 0.72, Math.PI * 0.5)
    fender(zr, r + 0.05, 0.22, Math.PI * 1.25, Math.PI * 0.4)
  }
  const m = (list: THREE.BufferGeometry[]) => (list.length ? merged(list.map((g) => asPaintAttrs(g.index ? g.toNonIndexed() : g))) : null)
  return { paint: m(paint), glass: m(glass), tyre: m(T.tyre), rim: m(T.rim), carbon: m(carbon), white: m(white), red: m(red), plastic: m(plastic), chrome: m(chrome), brake: m(alu), caliper: m(T.caliper), amber: m(amber) }
}

function buildCar(kind: (typeof BUILT_IN)[number], detail: Detail): CarParts {
  const key = `${kind}${detail}`
  const hit = cache.get(key)
  if (hit) return hit
  const parts = kind === 'tumbler' ? buildTumbler(detail) : isBike(kind) ? buildBike(kind, detail) : buildRoadCar(kind, detail)
  cache.set(key, parts)
  return parts
}

/** One of the built-in cars, painted. */
function PlaceholderCar({ kind, colour, finish, rim, zone, glows, detail }: { kind: (typeof BUILT_IN)[number]; colour: string; finish: Finish; rim: string; zone: Zone; glows: Glows; detail: Detail }) {
  const parts = useMemo(() => buildCar(kind, detail), [kind, detail])
  const paint = kind === 'tumbler' ? zone.armour : zone.paint(colour, isBike(kind) ? null : panelMap(kind), finish)
  const list: [keyof CarParts, THREE.Material][] = [
    ['paint', paint],
    ['glass', kind === 'tumbler' ? zone.canopyGlass : zone.carGlass],
    ['tyre', zone.tyre],
    // (The turntable car's wheel faces are dark gunmetal, sunk in the tyre, not bright spokes.)
    ['rim', kind === 'tumbler' ? zone.rimOf('#2a2e34') : rim ? zone.rimOf(rim) : zone.rim],
    ['carbon', zone.carbon],
    ['white', glows.white],
    ['red', glows.red],
    ['plastic', zone.plastic],
    ['chrome', zone.chrome],
    ['brake', zone.brake],
    ['caliper', zone.paintRed],
    ['amber', glows.amber],
  ]
  return (
    <group>
      {list.map(([k, mat]) => {
        const g = parts[k]
        return g ? <mesh key={k} geometry={g} material={mat} /> : null
      })}
    </group>
  )
}

/** Keeps a material's roughness (after its map) at least `min`, so a baked mirror finish can't hide the colour. */
function floorRoughness(m: THREE.Material, min: number) {
  const before = m.onBeforeCompile
  m.onBeforeCompile = (shader, r) => {
    before.call(m, shader, r)
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n\troughnessFactor = max(roughnessFactor, ${min.toFixed(3)});`)
  }
  m.customProgramCacheKey = () => `rough-floor-${min}`
}

/** A model from a file (glTF faces +z, like the placeholders), standing on the floor and lit by the hall's probe. Matte cars keep their baked finish; the glossy ones get a clear coat. Its reflections follow the main lights like the placeholders'. */
/**
 * A soft, neutral key light over each car, from its bay's ceiling panel, aimed at the car and a little
 * towards the aisle. Without it the cars are lit by the hall's probe alone, which shows the ceiling's glare in
 * their paint and little else, so from the aisle they read as dark shapes; with it the paint's colour, the body
 * lines, the wheels and the glass read from 10 to 15 m. It is worked out in the car's own shader rather than
 * as a scene light: six spot lights would add to every lit surface in the station (they doubled the frame's
 * GPU time), this costs the car's own pixels only. Same maths as a SpotLight (angle 0.55, penumbra 0.9,
 * decay 2), its candela following the main lights.
 */
const KEY = { cd: 500, colour: new THREE.Color('#f3f1ec'), up: 6.0, aisle: 0.7, aimY: 0.45, angle: 0.55, penumbra: 0.9 }
const KEY_AT = new THREE.Vector3()
type KeyU = { uKeyPos: { value: THREE.Vector3 }; uKeyDir: { value: THREE.Vector3 }; uKeyColour: { value: THREE.Color } }
function carKey(m: THREE.MeshStandardMaterial, u: KeyU) {
  const before = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  const cone = Math.cos(KEY.angle).toFixed(5)
  const pen = Math.cos(KEY.angle * (1 - KEY.penumbra)).toFixed(5)
  m.onBeforeCompile = (sh, r) => {
    before(sh, r)
    Object.assign(sh.uniforms, u)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\nuniform vec3 uKeyPos;\nuniform vec3 uKeyDir;\nuniform vec3 uKeyColour;')
      .replace(
        '#include <lights_fragment_begin>',
        `#include <lights_fragment_begin>
{
  vec3 kv = (viewMatrix * vec4(uKeyPos, 1.0)).xyz - geometryPosition;
  float kd = length(kv);
  IncidentLight kl;
  kl.direction = kv / kd;
  float kc = dot(normalize(mat3(viewMatrix) * uKeyDir), -kl.direction);
  kl.color = uKeyColour * getSpotAttenuation(${cone}, ${pen}, kc) * getDistanceAttenuation(kd, 12.0, 2.0);
  kl.visible = true;
  RE_Direct(kl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}`,
      )
  }
  m.customProgramCacheKey = () => key() + '|carkey'
}

/** The light copies (hf/low) skip the clear coat and the sharpest texture filtering: the paint's mirror is the dearest part of a car to draw. */
const isLite = (url: string) => url.includes('/garage/hf/low/')
/**
 * Compile an object's shaders the way the frame will draw them. The scene is drawn into the post-processing
 * chain's offscreen buffer, and three picks a different shader variant for that (no tone mapping, linear
 * output) than for the canvas, so compiling against the canvas only defers the real compile to first sight.
 * Binding any offscreen target while compiling picks the same variant.
 */
const COMPILE_TARGET = new THREE.WebGLRenderTarget(1, 1)
export function compileLikeFrame(gl: THREE.WebGLRenderer, obj: THREE.Object3D, camera: THREE.Camera, world: THREE.Scene) {
  const prev = gl.getRenderTarget()
  gl.setRenderTarget(COMPILE_TARGET)
  const done = gl.compileAsync(obj, camera, world)
  gl.setRenderTarget(prev)
  return done
}
function GlbCar({ url, probe, finish, onReady }: { url: string; probe: THREE.Texture; finish: Finish; onReady?: () => void }) {
  const { scene } = useGLTF(url, false)
  const ready = useRef(onReady)
  ready.current = onReady
  const { model, mats, keyU } = useMemo(() => {
    const c = scene.clone(true)
    c.userData.carFile = url
    const mats: { m: THREE.MeshStandardMaterial; base: number }[] = []
    const lite = isLite(url)
    const gloss = finish === 'gloss' && !lite
    const keyU: KeyU = { uKeyPos: { value: new THREE.Vector3() }, uKeyDir: { value: new THREE.Vector3(0, -1, 0) }, uKeyColour: { value: new THREE.Color() } }
    const lit = (m: THREE.Material) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m
      let n: THREE.MeshStandardMaterial = m.clone()
      // The scans' files double the specular (KHR_materials_specular 2.0) and bake the paint nearly
      // mirror-smooth, so the hall's reflection drowns its colour (the blue TRX read as chrome). Normal
      // specular, a floor under the base coat's roughness, and the mirror left to a clear coat, like real paint.
      if (n instanceof THREE.MeshPhysicalMaterial) {
        n.specularColor.setRGB(1, 1, 1)
        n.specularIntensity = 1
      }
      if (gloss) {
        const p = new THREE.MeshPhysicalMaterial()
        p.copy(n as THREE.MeshPhysicalMaterial)
        p.clearcoat = 0.85
        p.clearcoatRoughness = 0.05
        n = p
      }
      floorRoughness(n, gloss ? 0.18 : 0.45)
      noSun(n)
      carKey(n, keyU)
      n.envMap = probe
      if (!gloss) n.color.multiplyScalar(0.6)
      // Paint is a dielectric under its lacquer: half the scans' baked metalness, so the colour lights up instead of the hall's mirror image.
      n.metalness *= 0.5
      n.envMapIntensity = gloss ? 1.15 : 0.9
      for (const t of [n.map, n.normalMap, n.roughnessMap, n.metalnessMap]) if (t) t.anisotropy = lite ? 2 : 8
      mats.push({ m: n, base: n.envMapIntensity })
      return n
    }
    c.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(lit) : lit(mesh.material)
    })
    const box = new THREE.Box3().setFromObject(c)
    c.position.y -= box.min.y
    return { model: c, mats, keyU }
  }, [scene, probe, finish, url])
  useFrame(() => {
    if (VAULT.asleep) return
    const k = (0.2 + 0.8 * GLOW.main) * GLOW.gain
    for (const { m, base } of mats) m.envMapIntensity = base * k
    // The key hangs over the car, wherever its bay puts it, aimed a little towards the aisle (x = 0).
    const o = model.getWorldPosition(KEY_AT)
    keyU.uKeyPos.value.set(o.x, KEY.up, o.z)
    keyU.uKeyDir.value.set(-Math.sign(o.x) * KEY.aisle, KEY.aimY - KEY.up, 0).normalize()
    keyU.uKeyColour.value.copy(KEY.colour).multiplyScalar(KEY.cd * GLOW.main)
  })
  // Ready it for the GPU before it is ever in view: upload its maps one per idle moment, then compile its
  // shaders in the background, so walking into the garage costs no upload or compile.
  const { gl, camera, scene: world } = useThree()
  useEffect(() => {
    let live = true
    const maps = [...new Set(mats.flatMap(({ m }) => [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap, m.aoMap]))].filter((t): t is THREE.Texture => !!t)
    const step = () => {
      if (!live) return
      const t = maps.shift()
      if (t) {
        gl.initTexture(t)
        idle(step)
        return
      }
      compileLikeFrame(gl, model, camera, world)
        .catch(() => {})
        .finally(() => {
          if (!live) return
          // Only the files the queue asked for count (the one kept on screen meanwhile is not news).
          if (COLLECTION.want.has(url)) COLLECTION.have.add(url)
          ready.current?.()
          if (COLLECTION.have.size >= COLLECTION.want.size && COLLECTION.times.done === undefined) COLLECTION.times.done = performance.now()
        })
    }
    idle(step)
    return () => void (live = false)
  }, [gl, camera, world, model, mats, url])
  return <primitive object={model} />
}

/** If a model won't load (a typo in the path, a file not copied over) the garage still draws, with the coupe. */
class FileGuard extends Component<{ fallback: ReactNode; children: ReactNode; onFail?: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFail?.()
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** Run `f` when the browser has a free moment (or within half a second). */
const idle = (f: () => void) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
  if (w.requestIdleCallback) w.requestIdleCallback(f, { timeout: 500 })
  else setTimeout(f, 16)
}

/**
 * The scans are the heaviest thing in the station (24 MB of files, three 2048 px maps each on the GPU), so they
 * don't hold up the house: they start loading in the background once the house is up (its opening flight has
 * begun) and the browser has a free moment, or at once if you head for the garage first. Two load at a time.
 * Every car's light copy (hf/low, 7.4 MB for all eight) comes before any detailed file, nearest the portal
 * first; the detailed ones nearest the camera first (in view counts double). Low stops at the light copies,
 * High goes on to hf/high, Ultra to the full scans (tools/car_lods.mjs makes both copies).
 */
const FLIGHT = 2
const reg = new Map<string, { x: number; z: number }>()
const granted = new Set<string>()
const sched = { started: false, idleAsked: false, stamp: -1 }
const nearGarage = (p: THREE.Vector3) => p.z > GARAGE.z0 - 8 && Math.abs(p.x) < GARAGE.half + 10 && p.y < 10
const ahead = new THREE.Vector3()
function schedule(camera: THREE.Camera, now: number) {
  if (sched.stamp === now) return
  sched.stamp = now
  if (!sched.started) {
    if (nearGarage(camera.position)) sched.started = true
    else if (useStation.getState().intro !== 'loading' && !sched.idleAsked) {
      sched.idleAsked = true
      idle(() => void (sched.started = true))
    }
    if (!sched.started) return
  }
  if (COLLECTION.times.start === undefined) {
    COLLECTION.times.start = performance.now()
    for (const u of reg.keys()) COLLECTION.want.add(u)
  }
  let busy = [...granted].filter((u) => !COLLECTION.have.has(u)).length
  if (busy >= FLIGHT || granted.size >= reg.size) return
  camera.getWorldDirection(ahead)
  const cx = camera.position.x
  const cz = camera.position.z
  const order = [...reg].filter(([u]) => !granted.has(u)).map(([u, p]) => {
    // The light copies load from the opening flight on, while the camera is still far off: nearest the
    // portal first, the bays you see as you step in. The detailed files follow the camera.
    if (isLite(u)) return { u, score: Math.hypot(p.x, p.z - GARAGE.z0) }
    const d = Math.hypot(p.x - cx, p.z - cz) || 1
    const facing = ((p.x - cx) * ahead.x + (p.z - cz) * ahead.z) / d
    return { u, score: facing > 0.5 ? d / 2 : d }
  })
  // Every car's light copy before any car's detailed one, so the whole collection is in view early.
  order.sort((a, b) => Number(!isLite(a.u)) - Number(!isLite(b.u)) || a.score - b.score)
  for (const { u } of order) {
    if (busy >= FLIGHT) break
    granted.add(u)
    busy++
  }
}
/** Whether this file may load yet (see above). */
function useGranted(url: string, x: number, z: number) {
  const [, recheck] = useState(0)
  const go = !!url && granted.has(url)
  const drawn = useRef(go)
  drawn.current = go
  useEffect(() => {
    if (!url) return
    reg.set(url, { x, z })
    if (sched.started) COLLECTION.want.add(url)
    // When the file changes (light copy done, or graphics stepped) the old one stops counting: it neither
    // holds a loading slot nor keeps the portal's counter waiting.
    return () => {
      reg.delete(url)
      granted.delete(url)
      COLLECTION.want.delete(url)
      COLLECTION.have.delete(url)
    }
  }, [url, x, z])
  useFrame(({ camera, clock }) => {
    if (!url || drawn.current) return
    // Another car's turn at the queue may have granted this one: render then too.
    if (!granted.has(url)) schedule(camera, clock.elapsedTime)
    if (granted.has(url)) recheck((n) => n + 1)
  })
  return go
}

/**
 * The last file each car drew in full, by its full scan's path. A graphics change rebuilds the whole canvas
 * (StationScene's key): the car's new self starts from this, drawn at once from the loader's cache, instead of
 * from the built-in shape.
 */
const LAST = new Map<string, string>()

/**
 * One car of the collection, the same real car on every setting. Its light copy (hf/low: 40% of High's
 * triangles, 512 px maps, no underside) is the first thing its bay shows; then, on High or Ultra, that
 * setting's own file streams in behind it. Whatever is on screen stays there until the next file is ready, so
 * a slow or failed upgrade, or the graphics stepping down, never empties a bay. The built-in shape shows only
 * if the light copy fails to load.
 */
/**
 * Compile every material in the scene before it is first seen, the way the frame draws it and off the frame
 * (three's parallel compile): the house's things seen through the portal included, which otherwise compile on
 * first sight in a half-second stall; and upload their textures ahead too, a couple a frame. Checked once a
 * second; it runs again only when the scene gains meshes (a model streamed in) or its count of lit lights
 * changes (which changes every lit shader).
 */
export function SceneWarm() {
  const sig = useRef('')
  const next = useRef(0)
  /** Textures in the scene not yet on the GPU: two are uploaded a frame, so none arrives in one lump on first sight. */
  const uploads = useRef<THREE.Texture[]>([])
  useFrame((st) => {
    for (let i = 0; i < 2 && uploads.current.length; i++) {
      const tex = uploads.current.pop()!
      if (!(st.gl.properties.get(tex) as { __webglTexture?: unknown }).__webglTexture) st.gl.initTexture(tex)
    }
    const t = st.clock.elapsedTime
    if (t < next.current) return
    next.current = t + 1
    let meshes = 0
    let lights = 0
    st.scene.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
      else if ((o as THREE.Light).isLight) lights++
    })
    const s = `${meshes}:${lights}`
    if (s === sig.current) return
    sig.current = s
    // compile, not compileAsync: the async one polls each material's program, and a tier switch disposes materials
    // mid-poll (TypeError: reading 'isReady'). The driver links in parallel either way.
    const prev = st.gl.getRenderTarget()
    st.gl.setRenderTarget(COMPILE_TARGET)
    st.gl.compile(st.scene, st.camera, st.scene)
    st.gl.setRenderTarget(prev)
    const seen = new Set<THREE.Texture>()
    st.scene.traverseVisible((o) => {
      const m = (o as THREE.Mesh).material
      if (!m) return
      for (const mat of Array.isArray(m) ? m : [m])
        for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture && !(v as THREE.CubeTexture).isCubeTexture && !(v as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture) seen.add(v as THREE.Texture)
    })
    uploads.current = [...seen].filter((tex) => !(st.gl.properties.get(tex) as { __webglTexture?: unknown }).__webglTexture)
  })
  return null
}

/** The Tumbler's turntable deck, inside the fixed steel rim (garagehall.ts): 7 m across, 4 cm thick. */
export const DECK = { r: 3.5, h: 0.04, lap: 90 }

/**
 * The Tumbler's turntable: a carbon deck inside its fixed rim, with steel spokes and an LED ring on it so the turn
 * is seen, turning a lap every 90 s with the car parented to it. It stops while the garage sleeps behind the
 * vault door. The car's collider is the circle it sweeps (garageroom.tsx).
 */
function Turntable({ zone, glows, yaw, children }: { zone: Zone; glows: Glows; yaw: number; children: ReactNode }) {
  const spin = useRef<THREE.Group>(null)
  const geo = useMemo(() => {
    const deck = new THREE.CylinderGeometry(DECK.r, DECK.r, DECK.h, 96, 1).translate(0, DECK.h / 2, 0)
    const spokes: THREE.BufferGeometry[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      spokes.push(new THREE.BoxGeometry(0.035, 0.004, DECK.r - 0.45).translate(0, DECK.h + 0.002, (DECK.r + 0.45) / 2 - 0.1).rotateY(a))
    }
    spokes.push(new THREE.CylinderGeometry(0.42, 0.42, 0.006, 48).translate(0, DECK.h + 0.003, 0))
    spokes.push(new THREE.RingGeometry(DECK.r - 0.12, DECK.r - 0.04, 96).rotateX(-Math.PI / 2).translate(0, DECK.h + 0.002, 0))
    // A thin line of light in the deck, kept narrow so it does not outshine the car.
    const ring = new THREE.RingGeometry(DECK.r - 0.335, DECK.r - 0.32, 96).rotateX(-Math.PI / 2).translate(0, DECK.h + 0.003, 0)
    // One short marker on the ring, so even a glance shows the deck moving.
    const mark = new THREE.BoxGeometry(0.06, 0.004, 0.3).translate(0, DECK.h + 0.004, DECK.r - 0.2)
    // A soft shadow the car's own length and width under it, turning with it: the car sits on the deck, not over it.
    const shade = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(1.75, 1, 3.1).translate(0, DECK.h + 0.005, -0.1)
    return { deck, steel: mergeGeometries(spokes.map((g) => (g.index ? g.toNonIndexed() : g)), false), ring, mark, shade }
  }, [])
  const shadeMat = useMemo(() => {
    const tex = new THREE.CanvasTexture(
      (() => {
        const c = document.createElement('canvas')
        c.width = c.height = 128
        const g = c.getContext('2d')!
        const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
        r.addColorStop(0, 'rgba(255,255,255,0.85)')
        r.addColorStop(0.6, 'rgba(255,255,255,0.55)')
        r.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = r
        g.fillRect(0, 0, 128, 128)
        return c
      })(),
    )
    // The gradient is in the canvas's alpha, so it is the colour map (black times white, its alpha kept), not an alphaMap (green channel).
    return new THREE.MeshBasicMaterial({ color: '#000000', map: tex, transparent: true, depthWrite: false })
  }, [])
  useEffect(() => () => {
    Object.values(geo).forEach((g) => g.dispose())
    shadeMat.map?.dispose()
    shadeMat.dispose()
  }, [geo, shadeMat])
  useFrame((_, dt) => {
    if (VAULT.asleep || !spin.current) return
    spin.current.rotation.y += (Math.min(dt, 0.1) * 2 * Math.PI) / DECK.lap
  })
  return (
    <group ref={spin} name="turntable">
      <mesh geometry={geo.deck} material={zone.carbon} receiveShadow />
      <mesh geometry={geo.steel} material={zone.steel} />
      <mesh geometry={geo.ring} material={glows.purple} />
      <mesh geometry={geo.mark} material={glows.blue} />
      <mesh geometry={geo.shade} material={shadeMat} rotation-y={yaw} renderOrder={1} />
      {children}
    </group>
  )
}

export function Car({ entry, zone, glows, probe, detail }: { entry: CarEntry; zone: Zone; glows: Glows; probe: THREE.Texture; detail: Detail }) {
  const [x, z] = hallToWorld(entry.pos[0], entry.pos[1])
  const placeholder = <PlaceholderCar kind={(entry.stand || (isGlb(entry.model) ? 'coupe' : entry.model)) as (typeof BUILT_IN)[number]} colour={entry.colour} finish={entry.finish} rim={entry.rim} zone={zone} glows={glows} detail={detail} />
  const full = entry.file || (isGlb(entry.model) ? entry.model : '')
  const light = full.replace('/garage/hf/', '/garage/hf/low/')
  const mine = !full ? '' : detail === 0 ? light : detail === 1 ? full.replace('/garage/hf/', '/garage/hf/high/') : full
  // The last file drawn in full, and the files that failed to load.
  const [shown, setShownState] = useState(() => LAST.get(full) ?? '')
  const setShown = (u: string) => {
    LAST.set(full, u)
    setShownState(u)
  }
  const [failed, setFailed] = useState<string[]>([])
  const target = !full ? '' : !shown && !failed.includes(light) ? light : failed.includes(mine) ? '' : mine
  const go = useGranted(target, x, z)
  // Its own light copy is the first thing a bay shows; the built-in shape only if that file fails (or a car has no file).
  const onScreen = shown ? <GlbCar url={shown} probe={probe} finish={entry.finish} /> : !full || failed.includes(light) ? placeholder : null
  const yaw = (-entry.rotation * Math.PI) / 180
  const body = (
    <group rotation-y={yaw} scale={full ? entry.scale : 1}>
      {target && go ? (
        <FileGuard key={target} fallback={onScreen} onFail={() => setFailed((f) => [...f, target])}>
          <Suspense fallback={onScreen}>
            <GlbCar url={target} probe={probe} finish={entry.finish} onReady={() => setShown(target)} />
          </Suspense>
        </FileGuard>
      ) : (
        onScreen
      )}
    </group>
  )
  return (
    <group position={[x, entry.lift, z]}>
      {entry.model === 'tumbler' ? (
        <Turntable zone={zone} glows={glows} yaw={yaw}>
          {body}
        </Turntable>
      ) : (
        body
      )}
    </group>
  )
}

/** A cross-section of a lofted shell: at height y, half-widths rx (across) and rz (front to back), centre pushed dz forward. */
type Sec = [y: number, rx: number, rz: number, dz?: number]
const withUv = (g: THREE.BufferGeometry) => {
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
  return g
}
/**
 * Lofted shells for the suits, `seg` steps round. `loft` runs a smooth shell through elliptical sections up local y.
 * `a0..a1` is the arc it covers, measured from the front (+z) towards +x: the full turn is a closed limb or torso, a
 * part of it is an armour plate that stands over the dark layer beneath, so its edges read as seams. Closed shells
 * get flat caps. The shell's uv runs round it (u) and along it (v), 0 to 1 each, so a plate texture's edges land on
 * the plate's edges.
 */
function lofts(seg: number) {
  const loft = (secs: Sec[], a0 = -Math.PI, a1 = Math.PI, grow = 0) => {
    const full = a1 - a0 > Math.PI * 2 - 1e-4
    /** Limbs are lofted downwards from their root: their faces wind the other way to stay facing out. */
    const down = secs[secs.length - 1][0] < secs[0][0]
    const cols = seg + 1
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    secs.forEach(([y, rx, rz, dz = 0], j) => {
      for (let i = 0; i < cols; i++) {
        const a = a0 + ((a1 - a0) * i) / seg
        pos.push(Math.sin(a) * (rx + grow), y, Math.cos(a) * (rz + grow) + dz)
        uv.push(i / seg, j / (secs.length - 1))
      }
    })
    for (let j = 0; j < secs.length - 1; j++)
      for (let i = 0; i < seg; i++) {
        const a = j * cols + i
        const b = a + 1
        const c = a + cols
        const d = c + 1
        if (down) idx.push(a, c, b, b, c, d)
        else idx.push(a, b, c, b, d, c)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    if (full) {
      // The closing seam has two copies of each vertex (u 1 and u 0): give both the same, averaged, normal.
      const n = g.attributes.normal
      for (let j = 0; j < secs.length; j++) {
        const f = j * cols
        const l = f + seg
        const v = new THREE.Vector3(n.getX(f) + n.getX(l), n.getY(f) + n.getY(l), n.getZ(f) + n.getZ(l)).normalize()
        n.setXYZ(f, v.x, v.y, v.z)
        n.setXYZ(l, v.x, v.y, v.z)
      }
    }
    const out = g.toNonIndexed()
    if (!full) return out
    // Caps, with their own flat normals.
    const cap = (j: number, up: boolean) => {
      const [y, , , dz = 0] = secs[j]
      const p: number[] = []
      for (let i = 0; i < seg; i++) {
        const A = (j * cols + i) * 3
        const B = A + 3
        // The centre first, then the two perimeter vertices in winding order (offset 0 is a real vertex too).
        p.push(0, y, dz)
        for (const t of up ? [A, B] : [B, A]) p.push(pos[t], pos[t + 1], pos[t + 2])
      }
      const c = new THREE.BufferGeometry()
      c.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      c.computeVertexNormals()
      return withUv(c)
    }
    return merged([out, cap(0, down), cap(secs.length - 1, !down)])
  }
  /** Stand a shell lofted up local y (0 at its root, sections in metres along it) on the segment from A to B. */
  const along = (g: THREE.BufferGeometry, A: P3, B: P3) => {
    const a = new THREE.Vector3(...A)
    const dir = new THREE.Vector3(...B).sub(a).normalize()
    return g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir), new THREE.Vector3(1, 1, 1)))
  }
  const len = (A: P3, B: P3) => Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2])
  /** Sections for a limb hanging down from its root: t from 0 (root) to 1 (end), measured downwards. */
  const limb = (L: number, rows: [t: number, rx: number, rz: number, dz?: number][]): Sec[] => rows.map(([t, rx, rz, dz]) => [-t * L, rx, rz, dz])
  return { loft, along, len, limb, withUv }
}

// ---------------------------------------------------------------- the suits

type SuitParts = { body: THREE.BufferGeometry; accent: THREE.BufferGeometry; under: THREE.BufferGeometry; glow: THREE.BufferGeometry }
const suits = new Map<Detail, SuitParts>()

/**
 * A standing armour suit at human scale (1.88 m to the top of the helmet), facing +z, in a relaxed
 * stance with the arms a hand's width off the body: smooth lofted shells, broad at the chest and narrow at the
 * waist. Red plates (`body`) over a dark under-layer that shows in the joints and seams (`under`), gold
 * (faceplate, thigh plates, knees, cuffs, collar, belt), and small
 * eye slits, palm lights and a recessed chest light (`glow`) that are accents, not the first thing seen.
 * The boots stand on y 0.
 */
function buildSuit(detail: Detail): SuitParts {
  const hit = suits.get(detail)
  if (hit) return hit
  const seg = [14, 20, 28][detail]
  const body: THREE.BufferGeometry[] = []
  const accent: THREE.BufferGeometry[] = []
  const under: THREE.BufferGeometry[] = []
  const glow: THREE.BufferGeometry[] = []
  const { loft, along, len, limb, withUv } = lofts(seg)
  const ball = (list: THREE.BufferGeometry[], r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => list.push(placed(new THREE.SphereGeometry(r, seg, seg >> 1).scale(sx, sy, sz), x, y, z))
  const box = (list: THREE.BufferGeometry[], sx: number, sy: number, sz: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => list.push(placed(new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx, ry, rz))
  const ring = (list: THREE.BufferGeometry[], r: number, t: number, x: number, y: number, z: number) => list.push(placed(new THREE.TorusGeometry(r, t, 8, seg), x, y, z))

  // ---- the helmet: an egg-shaped shell, wider at the cheeks, a gold faceplate lying proud of its front from chin
  // to brow, a dark jaw line, eyes as two narrow angled slits, round ear plates.
  const head: Sec[] = [[1.6, 0.05, 0.058, 0.01], [1.625, 0.078, 0.088, 0.012], [1.655, 0.094, 0.106, 0.012], [1.7, 0.102, 0.116, 0.008], [1.75, 0.103, 0.116, 0.002], [1.8, 0.095, 0.106, -0.006], [1.84, 0.075, 0.085, -0.012], [1.868, 0.042, 0.05, -0.016], [1.878, 0.008, 0.01, -0.017]]
  body.push(loft(head))
  accent.push(loft([[1.618, 0.06, 0.074, 0.016], [1.645, 0.082, 0.098, 0.016], [1.69, 0.094, 0.112, 0.012], [1.74, 0.096, 0.114, 0.006], [1.785, 0.088, 0.104, 0]], -1.05, 1.05, 0.006))
  box(under, 0.11, 0.005, 0.012, 0, 1.668, 0.118)
  for (const s of [-1, 1]) {
    glow.push(placed(new THREE.BoxGeometry(0.044, 0.008, 0.01), s * 0.034, 1.744, 0.118, 0, s * 0.35, -s * 0.13))
    body.push(placed(new THREE.CylinderGeometry(0.034, 0.038, 0.02, seg).rotateZ(Math.PI / 2), s * 0.102, 1.71, -0.008))
  }
  under.push(loft([[1.5, 0.056, 0.056], [1.62, 0.05, 0.054, 0.005]]))
  // Panel seams: a dark line round the helmet behind the faceplate, and one down the middle of the chest plate.
  under.push(loft([[1.795, 0.096, 0.107, -0.005], [1.801, 0.095, 0.106, -0.005]], Math.PI - 2.0, Math.PI + 2.0, 0.0025))
  box(under, 0.006, 0.07, 0.03, 0, 1.47, 0.118)

  // ---- the torso: a dark core, tapering hard from a broad chest to a narrow waist, under a red chest plate, a back
  // plate, three abdomen bands with the core showing between them, a gold collar and belt, the chest light in a
  // gold bezel.
  under.push(loft([[0.86, 0.118, 0.088], [0.97, 0.13, 0.094], [1.06, 0.11, 0.084, 0.004], [1.16, 0.13, 0.09, 0.008], [1.26, 0.168, 0.104, 0.012], [1.36, 0.19, 0.112, 0.012], [1.44, 0.19, 0.106, 0.006], [1.5, 0.165, 0.09], [1.545, 0.09, 0.062]]))
  body.push(loft([[1.225, 0.15, 0.1, 0.012], [1.28, 0.176, 0.108, 0.014], [1.36, 0.196, 0.115, 0.013], [1.44, 0.196, 0.108, 0.006], [1.5, 0.17, 0.092], [1.535, 0.12, 0.072]], -1.5, 1.5, 0.012))
  body.push(loft([[1.2, 0.14, 0.094], [1.3, 0.18, 0.104], [1.4, 0.192, 0.106], [1.5, 0.165, 0.09], [1.535, 0.12, 0.072]], Math.PI - 1.45, Math.PI + 1.45, 0.01))
  for (const [y0, y1, w] of [[1.155, 1.205, 0.13], [1.095, 1.143, 0.118], [1.035, 1.083, 0.114]] as const) body.push(loft([[y0, w, 0.088, 0.006], [y1, w + 0.006, 0.09, 0.008]], -1.3, 1.3, 0.012))
  accent.push(loft([[1.505, 0.12, 0.08], [1.54, 0.094, 0.066]], -Math.PI, Math.PI, 0.012))
  ring(accent, 0.05, 0.012, 0, 1.37, 0.135)
  glow.push(placed(new THREE.CylinderGeometry(0.04, 0.04, 0.008, seg).rotateX(Math.PI / 2), 0, 1.37, 0.142))
  accent.push(loft([[0.93, 0.132, 0.094], [0.985, 0.13, 0.093]], -Math.PI, Math.PI, 0.01))
  body.push(loft([[0.83, 0.05, 0.07, 0.01], [0.88, 0.1, 0.085, 0.006], [0.925, 0.12, 0.09, 0.004]], -1.1, 1.1, 0.008))

  for (const s of [-1, 1]) {
    // ---- the arm: a rounded red shoulder cap over a dark ball joint, the upper arm, a dark elbow, a red forearm
    // with a gold cuff at the wrist, a hand with its fingers together and a palm light on the inside.
    ball(under, 0.07, s * 0.245, 1.445, 0)
    body.push(placed(new THREE.SphereGeometry(0.1, seg, seg >> 1, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 0.8, 1.05), s * 0.255, 1.455, 0, 0, 0, -s * 0.38))
    const sh: P3 = [s * 0.265, 1.42, 0]
    const el: P3 = [s * 0.3, 1.155, -0.012]
    const wr: P3 = [s * 0.318, 0.9, 0.03]
    body.push(along(loft(limb(len(sh, el), [[0, 0.06, 0.062], [0.25, 0.064, 0.068, 0.004], [0.6, 0.058, 0.06], [0.95, 0.048, 0.05]])), sh, el))
    ball(under, 0.048, ...el)
    under.push(along(loft(limb(len(sh, el), [[0.5, 0.0605, 0.0625], [0.515, 0.0603, 0.0623]]), -Math.PI, Math.PI, 0.002), sh, el))
    body.push(along(loft(limb(len(el, wr), [[0.04, 0.05, 0.052], [0.3, 0.056, 0.058, 0.004], [0.7, 0.047, 0.05], [0.86, 0.042, 0.045]])), el, wr))
    accent.push(along(loft(limb(len(el, wr), [[0.72, 0.046, 0.049], [0.99, 0.043, 0.046]]), -Math.PI, Math.PI, 0.007), el, wr))
    const pa: P3 = [s * 0.322, 0.885, 0.033]
    const fi: P3 = [s * 0.326, 0.79, 0.045]
    body.push(along(loft(limb(len(pa, fi), [[0, 0.026, 0.044], [0.45, 0.028, 0.05], [0.8, 0.024, 0.042], [1, 0.016, 0.03]])), pa, fi))
    box(under, 0.012, 0.075, 0.075, s * 0.322, 0.84, 0.04)
    body.push(placed(new THREE.CapsuleGeometry(0.013, 0.04, 4, 8), s * 0.312, 0.85, 0.085, 0.4, 0, -s * 0.1))
    ball(glow, 0.012, s * 0.298, 0.85, 0.045)
    // ---- the leg: a dark hip joint, a long thigh with a gold plate down its front, a gold knee cap over a dark
    // joint, a shin with the calf swelling behind it, and a boot.
    ball(under, 0.082, s * 0.098, 0.9, 0)
    const hp: P3 = [s * 0.1, 0.94, 0.0]
    const kn: P3 = [s * 0.112, 0.52, 0.012]
    const an: P3 = [s * 0.12, 0.13, -0.008]
    body.push(along(loft(limb(len(hp, kn), [[0, 0.088, 0.09], [0.15, 0.094, 0.096, 0.004], [0.5, 0.084, 0.086, 0.006], [0.85, 0.066, 0.068, 0.004], [1, 0.058, 0.06]])), hp, kn))
    accent.push(along(loft(limb(len(hp, kn), [[0.22, 0.09, 0.094, 0.005], [0.5, 0.084, 0.086, 0.006], [0.78, 0.07, 0.072, 0.005]]), -0.85, 0.85, 0.008), hp, kn))
    ball(under, 0.056, ...kn)
    under.push(along(loft(limb(len(hp, kn), [[0.86, 0.065, 0.067, 0.004], [0.875, 0.064, 0.066, 0.004]]), -Math.PI, Math.PI, 0.002), hp, kn))
    under.push(along(loft(limb(len(kn, an), [[0.6, 0.054, 0.058, -0.004], [0.612, 0.053, 0.057, -0.004]]), -Math.PI, Math.PI, 0.002), kn, an))
    accent.push(placed(new THREE.SphereGeometry(0.052, seg, seg >> 1, -1.1, 2.2, 0.35, 2.2).scale(1, 1.15, 0.9), kn[0], kn[1] + 0.005, kn[2] + 0.022))
    body.push(along(loft(limb(len(kn, an), [[0.04, 0.058, 0.062], [0.25, 0.064, 0.07, -0.006], [0.55, 0.056, 0.06, -0.004], [0.85, 0.044, 0.048], [1, 0.042, 0.045]])), kn, an))
    body.push(along(loft(limb(len(kn, an), [[0.12, 0.06, 0.064], [0.5, 0.058, 0.06, -0.002], [0.9, 0.046, 0.05]]), -0.7, 0.7, 0.01), kn, an))
    // The boot: a rounded shell from the heel to a blunt toe, a dark sole under it, a gold band round the ankle.
    const boot = loft([[-0.1, 0.03, 0.04], [-0.07, 0.05, 0.058], [-0.02, 0.058, 0.062], [0.05, 0.056, 0.058], [0.12, 0.05, 0.05], [0.17, 0.03, 0.028]])
    boot.scale(1, 1, 0.9).rotateX(Math.PI / 2)
    body.push(placed(boot, s * 0.122, 0.055, 0.03))
    body.push(loft([[0.04, 0.05, 0.058, -0.01], [0.14, 0.046, 0.05, -0.008]]).translate(s * 0.122, 0, 0))
    accent.push(loft([[0.11, 0.047, 0.052, -0.008], [0.135, 0.046, 0.05, -0.008]], -Math.PI, Math.PI, 0.008).translate(s * 0.122, 0, 0))
    box(under, 0.1, 0.014, 0.29, s * 0.122, 0.007, 0.03)
  }
  // Everything merges unindexed.
  const flat = (list: THREE.BufferGeometry[]) => merged(list.map((g) => withUv(g.index ? g.toNonIndexed() : g)))
  const parts = { body: flat(body), accent: flat(accent), under: flat(under), glow: flat(glow) }
  suits.set(detail, parts)
  return parts
}
/**
 * A heavy prototype armour in brushed steel (1.92 m to the top of the helmet), facing +z, standing on y 0. Our own
 * design: a bucket helmet with a narrow eye slit and a separate jaw plate, a chest built up in two overlapping plates
 * round a recessed reactor in a steel rim, stacked shoulder plates, open joints at the elbows and knees with a piston
 * across each, broad gauntlets and shins, and wide, heavy boots. `steel` takes the plate texture (seams, rivets and
 * wear drawn at every plate's edges), `dark` is the recessed joints and the under-layer, `glow` the reactor.
 */
type SteelParts = { steel: THREE.BufferGeometry; dark: THREE.BufferGeometry; glow: THREE.BufferGeometry }
const steelSuits = new Map<Detail, SteelParts>()
function buildSteelSuit(detail: Detail): SteelParts {
  const hit = steelSuits.get(detail)
  if (hit) return hit
  const seg = [16, 24, 32][detail]
  const { loft, along, len, limb: thin } = lofts(seg)
  /** Every limb section `k` times thicker: the suit is heavy armour over a body, not a body in armour. */
  const limb = (l: number, prof: Parameters<typeof thin>[1], k = 1) => thin(l, prof.map(([t, a, b, o]) => [t, a * k, b * k, o]) as typeof prof)
  const steel: THREE.BufferGeometry[] = []
  const dark: THREE.BufferGeometry[] = []
  const glow: THREE.BufferGeometry[] = []
  const box = (list: THREE.BufferGeometry[], sx: number, sy: number, sz: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => list.push(placed(new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx, ry, rz))
  const ball = (list: THREE.BufferGeometry[], r: number, x: number, y: number, z: number) => list.push(placed(new THREE.SphereGeometry(r, seg, seg >> 1), x, y, z))
  /** A piston across an open joint: a dark cylinder and a thinner steel rod sliding out of it. */
  const piston = (A: P3, B: P3) => {
    const m: P3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2]
    dark.push(along(new THREE.CylinderGeometry(0.014, 0.014, len(A, m), 8).translate(0, -len(A, m) / 2, 0), A, m))
    steel.push(along(new THREE.CylinderGeometry(0.008, 0.008, len(m, B) + 0.02, 8).translate(0, -(len(m, B) + 0.02) / 2 + 0.02, 0), m, B))
  }

  // ---- the helmet: a bucket with flat cheeks, the upper face plate proud of it, a dark gap, then the jaw plate; a
  // narrow dark eye slit across the face plate and a ridge down its middle.
  steel.push(loft([[1.6, 0.07, 0.075, 0.01], [1.63, 0.1, 0.11, 0.012], [1.68, 0.112, 0.122, 0.01], [1.75, 0.116, 0.124, 0.006], [1.82, 0.112, 0.118, 0], [1.87, 0.094, 0.102, -0.006], [1.9, 0.058, 0.066, -0.01], [1.914, 0.01, 0.012, -0.012]]))
  steel.push(loft([[1.705, 0.113, 0.123, 0.009], [1.75, 0.116, 0.124, 0.006], [1.8, 0.114, 0.121, 0.003], [1.84, 0.106, 0.112, -0.002]], -1.05, 1.05, 0.007))
  dark.push(loft([[1.682, 0.112, 0.122, 0.01], [1.708, 0.113, 0.123, 0.009]], -1.3, 1.3, 0.006))
  steel.push(loft([[1.598, 0.074, 0.08, 0.014], [1.63, 0.104, 0.114, 0.014], [1.684, 0.114, 0.124, 0.011]], -1.3, 1.3, 0.017))
  box(dark, 0.13, 0.011, 0.03, 0, 1.768, 0.128)
  box(steel, 0.012, 0.07, 0.02, 0, 1.81, 0.126, -0.2)
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) box(dark, 0.004, 0.022, 0.02, s * (0.03 + k * 0.016), 1.645, 0.124)
  dark.push(loft([[1.5, 0.062, 0.062], [1.62, 0.058, 0.06, 0.006]]))

  // ---- the torso: a dark barrel under a lower chest plate and an upper one overlapping it, the reactor sunk into
  // both in a thick steel rim, four abdomen bands, a back plate, lat plates, a dark belt with a steel buckle, tassets.
  dark.push(loft([[0.9, 0.15, 0.11], [1.0, 0.152, 0.11], [1.08, 0.142, 0.106, 0.004], [1.18, 0.172, 0.116, 0.008], [1.3, 0.215, 0.13, 0.012], [1.42, 0.232, 0.136, 0.01], [1.5, 0.222, 0.126, 0.004], [1.56, 0.17, 0.1], [1.6, 0.09, 0.07]]))
  steel.push(loft([[1.22, 0.18, 0.118, 0.01], [1.3, 0.215, 0.13, 0.012], [1.4, 0.23, 0.135, 0.01]], -1.45, 1.45, 0.016))
  steel.push(loft([[1.38, 0.23, 0.135, 0.011], [1.46, 0.23, 0.133, 0.008], [1.52, 0.218, 0.124, 0.004], [1.585, 0.15, 0.092]], -1.6, 1.6, 0.026))
  dark.push(placed(new THREE.CylinderGeometry(0.068, 0.06, 0.04, seg).rotateX(Math.PI / 2), 0, 1.355, 0.158))
  steel.push(placed(new THREE.TorusGeometry(0.07, 0.019, 10, seg), 0, 1.355, 0.17))
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    box(steel, 0.012, 0.012, 0.012, Math.cos(a) * 0.07, 1.355 + Math.sin(a) * 0.07, 0.19)
  }
  glow.push(placed(new THREE.CylinderGeometry(0.046, 0.046, 0.006, seg).rotateX(Math.PI / 2), 0, 1.355, 0.181))
  for (let k = 0; k < 4; k++) {
    const y0 = 1.02 + k * 0.05
    steel.push(loft([[y0, 0.15 + k * 0.006, 0.108, 0.006], [y0 + 0.04, 0.154 + k * 0.006, 0.11, 0.007]], -1.5, 1.5, 0.014))
  }
  steel.push(loft([[1.06, 0.15, 0.106], [1.25, 0.2, 0.126], [1.45, 0.225, 0.13], [1.56, 0.172, 0.1]], Math.PI - 1.4, Math.PI + 1.4, 0.016))
  for (const s of [-1, 1]) steel.push(loft([[1.1, 0.16, 0.11, 0.004], [1.32, 0.21, 0.128, 0.008]], s * Math.PI / 2 - 0.45, s * Math.PI / 2 + 0.45, 0.012))
  dark.push(loft([[0.93, 0.158, 0.114], [0.995, 0.156, 0.113]], -Math.PI, Math.PI, 0.008))
  box(steel, 0.1, 0.055, 0.03, 0, 0.962, 0.125)
  dark.push(loft([[0.8, 0.12, 0.09], [0.93, 0.15, 0.108]]))
  steel.push(loft([[0.8, 0.06, 0.08, 0.012], [0.86, 0.1, 0.095, 0.01], [0.93, 0.128, 0.104, 0.008]], -1.0, 1.0, 0.012))
  for (const s of [-1, 1]) steel.push(loft([[0.82, 0.15, 0.1], [0.94, 0.17, 0.115]], s * Math.PI / 2 - 0.55, s * Math.PI / 2 + 0.55, 0.014))

  for (const s of [-1, 1]) {
    // ---- the arm: three overlapping shoulder plates, the upper arm, an open elbow with a piston behind it, a broad
    // gauntlet with a plate on its back, a dark glove with a steel back-of-hand plate.
    ball(dark, 0.08, s * 0.29, 1.46, 0)
    for (const [k, r] of [[0, 0.14], [1, 0.128], [2, 0.116]] as const)
      steel.push(placed(new THREE.SphereGeometry(r, seg, seg >> 1, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1, 0.72, 1.08), s * (0.3 + k * 0.022), 1.49 - k * 0.05, 0, 0, 0, -s * (0.42 + k * 0.17)))
    const sh: P3 = [s * 0.325, 1.44, 0]
    const el: P3 = [s * 0.375, 1.14, -0.012]
    const fa: P3 = [s * 0.385, 1.095, 0.0]
    const wr: P3 = [s * 0.405, 0.86, 0.034]
    steel.push(along(loft(limb(len(sh, el), [[0, 0.074, 0.076], [0.3, 0.078, 0.08, 0.004], [0.7, 0.07, 0.072], [0.86, 0.064, 0.066]], 1.2)), sh, el))
    ball(dark, 0.062, ...el)
    piston([s * 0.38, 1.22, -0.085], [s * 0.395, 1.04, -0.075])
    steel.push(along(loft(limb(len(fa, wr), [[0, 0.07, 0.072], [0.25, 0.082, 0.084, 0.004], [0.75, 0.076, 0.078], [1, 0.068, 0.07]], 1.32)), fa, wr))
    steel.push(along(loft(limb(len(fa, wr), [[0.1, 0.08, 0.082, 0.004], [0.85, 0.077, 0.079]], 1.32), s > 0 ? 0.3 : -2.0, s > 0 ? 2.0 : -0.3, 0.012), fa, wr))
    const pa: P3 = [s * 0.41, 0.845, 0.036]
    const fi: P3 = [s * 0.414, 0.74, 0.05]
    dark.push(along(loft(limb(len(pa, fi), [[0, 0.034, 0.05], [0.4, 0.036, 0.056], [0.8, 0.03, 0.048], [1, 0.02, 0.034]], 1.15)), pa, fi))
    steel.push(along(loft(limb(len(pa, fi), [[0.05, 0.036, 0.052], [0.55, 0.037, 0.056]], 1.15), s > 0 ? 0.6 : -2.55, s > 0 ? 2.55 : -0.6, 0.006), pa, fi))
    // ---- the leg: a dark hip, a thick thigh with a plate down its front, an open knee (a steel cap over a dark joint,
    // a piston behind), a broad shin with its own front plate, an ankle cuff, and a wide boot on a thick sole.
    ball(dark, 0.1, s * 0.12, 0.9, 0)
    const hp: P3 = [s * 0.13, 0.94, 0]
    const kn: P3 = [s * 0.14, 0.53, 0.012]
    const sk: P3 = [s * 0.141, 0.49, 0.012]
    const an: P3 = [s * 0.145, 0.17, -0.01]
    steel.push(along(loft(limb(len(hp, kn), [[0, 0.1, 0.102], [0.15, 0.106, 0.108, 0.004], [0.5, 0.098, 0.1, 0.006], [0.88, 0.08, 0.082, 0.004]], 1.18)), hp, kn))
    steel.push(along(loft(limb(len(hp, kn), [[0.18, 0.104, 0.107, 0.005], [0.5, 0.098, 0.1, 0.006], [0.82, 0.084, 0.086, 0.005]], 1.18), -0.9, 0.9, 0.014), hp, kn))
    ball(dark, 0.078, ...kn)
    steel.push(placed(new THREE.SphereGeometry(0.074, seg, seg >> 1, -1.15, 2.3, 0.3, 2.3).scale(1, 1.2, 0.95), kn[0], kn[1] - 0.01, kn[2] + 0.04))
    piston([s * 0.14, 0.62, -0.1], [s * 0.142, 0.42, -0.095])
    steel.push(along(loft(limb(len(sk, an), [[0, 0.086, 0.09], [0.25, 0.094, 0.1, -0.006], [0.6, 0.086, 0.09, -0.004], [1, 0.072, 0.076]], 1.2)), sk, an))
    steel.push(along(loft(limb(len(sk, an), [[0.06, 0.09, 0.094], [0.5, 0.09, 0.094, -0.003], [0.92, 0.076, 0.08]], 1.2), -0.75, 0.75, 0.014), sk, an))
    steel.push(loft([[0.12, 0.094, 0.098, -0.01], [0.2, 0.094, 0.1, -0.01]], -Math.PI, Math.PI, 0.008).translate(s * 0.145, 0, 0))
    const boot = loft([[-0.14, 0.056, 0.056], [-0.11, 0.096, 0.08], [0, 0.106, 0.09], [0.1, 0.104, 0.086], [0.19, 0.086, 0.066], [0.25, 0.046, 0.034]])
    boot.rotateX(Math.PI / 2)
    steel.push(placed(boot, s * 0.146, 0.11, 0.03))
    box(dark, 0.2, 0.03, 0.39, s * 0.146, 0.015, 0.05)
    box(steel, 0.14, 0.025, 0.13, s * 0.146, 0.175, 0.12, 0.5)
  }
  const flat = (list: THREE.BufferGeometry[]) => merged(list.map((g) => withUv(g.index ? g.toNonIndexed() : g)))
  const parts = { steel: flat(steel), dark: flat(dark), glow: flat(glow) }
  steelSuits.set(detail, parts)
  return parts
}

/**
 * The steel plates' texture, 512 px square, laid on each plate's own 0–1 uv: brushed grain along the plate, a dark
 * seam at every edge with a row of rivets inside it, grime settled in the seams and a little bright wear on the edges.
 */
let plateTex: THREE.CanvasTexture | null = null
function steelPlateTexture() {
  if (plateTex) return plateTex
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  g.fillStyle = '#9a9fa6'
  g.fillRect(0, 0, 512, 512)
  // Brushed grain: long faint strokes along the plate (v), lighter and darker.
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * 512
    g.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.03 + rnd() * 0.05})` : `rgba(0,0,0,${0.03 + rnd() * 0.06})`
    g.fillRect(x, rnd() * 512, 1, 60 + rnd() * 300)
  }
  // Grime: soft dark falling into the plate's edges.
  for (const [x0, y0, x1, y1] of [[0, 0, 0, 40], [0, 512, 0, 472], [0, 0, 26, 0], [512, 0, 486, 0]]) {
    const gr = g.createLinearGradient(x0, y0, x1, y1)
    gr.addColorStop(0, 'rgba(20,18,16,0.55)')
    gr.addColorStop(1, 'rgba(20,18,16,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 512, 512)
  }
  // Seams at the edges.
  g.fillStyle = '#1c1d20'
  g.fillRect(0, 0, 512, 5)
  g.fillRect(0, 507, 512, 5)
  g.fillRect(0, 0, 3, 512)
  g.fillRect(509, 0, 3, 512)
  // Rivets: a row just inside the top and bottom seams.
  for (const y of [18, 494])
    for (let x = 16; x < 512; x += 42) {
      g.fillStyle = 'rgba(0,0,0,0.6)'
      g.beginPath()
      g.arc(x + 1, y + 1, 5, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#c3c7cc'
      g.beginPath()
      g.arc(x, y, 4.5, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = 'rgba(255,255,255,0.5)'
      g.beginPath()
      g.arc(x - 1.5, y - 1.5, 1.6, 0, Math.PI * 2)
      g.fill()
    }
  // Wear: a few small bright scuffs along the edges where plates rub.
  for (let i = 0; i < 70; i++) {
    const edge = rnd() < 0.5
    g.fillStyle = `rgba(225,228,232,${0.12 + rnd() * 0.18})`
    g.fillRect(rnd() * 512, edge ? 6 + rnd() * 18 : 488 - rnd() * 18, 4 + rnd() * 14, 1 + rnd() * 2)
  }
  plateTex = new THREE.CanvasTexture(c)
  plateTex.colorSpace = THREE.SRGBColorSpace
  plateTex.anisotropy = 4
  return plateTex
}

const suitUnder = new THREE.MeshStandardMaterial({ color: '#16171b', roughness: 0.5, metalness: 0.75 })
/** The eyes, the chest light and the palms: a cold white-blue, kept low so the face and plates read first. */
const suitGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.84, 1).multiplyScalar(1.15), toneMapped: false })
/** The case's suit: the steel prototype armour when the case says 'steel', otherwise the red-and-gold suit in that colour. */
export function Suit({ colour, zone, accent, detail }: { colour: string; zone: Zone; glows?: Glows; accent: THREE.Material; detail: Detail }) {
  void accent
  if (colour === 'steel') return <SteelSuit zone={zone} detail={detail} />
  return <RedSuit colour={colour} zone={zone} detail={detail} />
}
function SteelSuit({ zone, detail }: { zone: Zone; detail: Detail }) {
  const parts = useMemo(() => buildSteelSuit(detail), [detail])
  return (
    <group>
      <mesh geometry={parts.steel} material={zone.suitSteel(steelPlateTexture())} />
      <mesh geometry={parts.dark} material={zone.suitJoint} />
      <mesh geometry={parts.glow} material={suitGlow} />
    </group>
  )
}
function RedSuit({ colour, zone, detail }: { colour: string; zone: Zone; detail: Detail }) {
  const parts = useMemo(() => buildSuit(detail), [detail])
  // Its own finishes, from the zone (which dims them with the lights, keeps the sun off them and disposes them):
  // a red metal under a hard clear coat, and a warm gold, also coated.
  const mats = { red: zone.suitPaint(colour), gold: zone.suitGold }
  return (
    <group>
      <mesh geometry={parts.body} material={mats.red} />
      <mesh geometry={parts.accent} material={mats.gold} />
      <mesh geometry={parts.under} material={suitUnder} />
      <mesh geometry={parts.glow} material={suitGlow} />
    </group>
  )
}
