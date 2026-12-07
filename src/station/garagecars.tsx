import { Component, Suspense, useMemo, type ReactNode } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BUILT_IN, isGlb, noSun, type CarEntry } from './garage'
import type { Glows, Zone } from './garagemats'
import { hallToWorld } from './layout'

/**
 * What stands in the garage: placeholder cars (smooth lofted bodies, glass,
 * wheels, lights: a coupe, a supercar, an SUV), the armour suits in their
 * cases, and the swap for a real model: a car whose `model` in cars.json is a
 * .glb is that file instead (and falls back to the coupe if it won't load).
 * Cars face +z (towards the roll-up door) at rotation 0.
 */

type Curve = [number, number][]
/** A smooth value along 0..1 from a few key points. */
function at(k: Curve, u: number) {
  if (u <= k[0][0]) return k[0][1]
  for (let i = 1; i < k.length; i++) {
    if (u <= k[i][0]) {
      const t = (u - k[i - 1][0]) / (k[i][0] - k[i - 1][0])
      const e = t * t * (3 - 2 * t)
      return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * e
    }
  }
  return k[k.length - 1][1]
}

type Spec = {
  length: number
  /** Body: top and underside heights and half width along the car (0 tail, 1 nose). */
  top: Curve
  bottom: Curve
  half: Curve
  /** The glass canopy: where it runs, how high the roof is along it, and how much narrower than the body. */
  glass: { from: number; to: number; roof: Curve; narrow: number }
  wheel: { r: number; width: number; front: number; rear: number }
  wing: boolean
}

const SPECS: Record<(typeof BUILT_IN)[number], Spec> = {
  supercar: {
    length: 4.6,
    top: [[0, 0.74], [0.08, 0.86], [0.25, 0.98], [0.45, 1.0], [0.62, 0.93], [0.82, 0.74], [0.95, 0.52], [1, 0.42]],
    bottom: [[0, 0.38], [0.05, 0.2], [0.12, 0.16], [0.9, 0.16], [0.97, 0.2], [1, 0.26]],
    half: [[0, 0.72], [0.08, 0.9], [0.25, 1.0], [0.5, 1.0], [0.8, 0.95], [0.95, 0.8], [1, 0.55]],
    glass: { from: 0.3, to: 0.66, roof: [[0.3, 1.0], [0.38, 1.1], [0.48, 1.17], [0.57, 1.14], [0.66, 0.95]], narrow: 0.74 },
    wheel: { r: 0.35, width: 0.3, front: 1.4, rear: -1.3 },
    wing: true,
  },
  coupe: {
    length: 4.6,
    top: [[0, 0.82], [0.08, 0.95], [0.25, 1.02], [0.5, 1.04], [0.68, 1.0], [0.85, 0.88], [0.96, 0.7], [1, 0.58]],
    bottom: [[0, 0.42], [0.05, 0.28], [0.1, 0.22], [0.92, 0.22], [0.98, 0.26], [1, 0.3]],
    half: [[0, 0.76], [0.1, 0.9], [0.3, 0.93], [0.7, 0.93], [0.92, 0.86], [1, 0.66]],
    glass: { from: 0.2, to: 0.66, roof: [[0.2, 1.02], [0.3, 1.3], [0.45, 1.44], [0.58, 1.38], [0.66, 1.0]], narrow: 0.82 },
    wheel: { r: 0.34, width: 0.26, front: 1.4, rear: -1.35 },
    wing: true,
  },
  suv: {
    length: 4.9,
    top: [[0, 1.2], [0.06, 1.3], [0.2, 1.38], [0.5, 1.4], [0.7, 1.28], [0.9, 1.08], [1, 0.9]],
    bottom: [[0, 0.5], [0.05, 0.36], [0.12, 0.3], [0.9, 0.3], [1, 0.36]],
    half: [[0, 0.86], [0.1, 0.98], [0.5, 1.0], [0.9, 0.96], [1, 0.8]],
    glass: { from: 0.12, to: 0.74, roof: [[0.12, 1.36], [0.2, 1.72], [0.5, 1.84], [0.66, 1.78], [0.74, 1.3]], narrow: 0.88 },
    wheel: { r: 0.4, width: 0.3, front: 1.5, rear: -1.45 },
    wing: false,
  },
}

type Detail = 0 | 1 | 2
const STATIONS = [24, 36, 52] as const
const RINGS = [20, 28, 36] as const

/** A smooth hull by lofting a rounded cross-section along the car. */
function loft(spec: Spec, o: { from: number; to: number; top: (u: number) => number; bottom: (u: number) => number; half: (u: number) => number; detail: Detail; blunt: number }) {
  const S = STATIONS[o.detail]
  const R = RINGS[o.detail]
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= S; i++) {
    const u = o.from + ((o.to - o.from) * i) / S
    const z = (u - 0.5) * spec.length
    const y0 = o.bottom(u)
    const y1 = Math.max(o.top(u), y0 + 0.001)
    const hw = o.half(u)
    const mid = (y0 + y1) / 2
    const hh = (y1 - y0) / 2
    for (let j = 0; j < R; j++) {
      const a = (Math.PI * 2 * j) / R
      const c = Math.cos(a)
      const s = Math.sin(a)
      pos.push(hw * Math.sign(c) * Math.abs(c) ** (2 / o.blunt), mid + hh * Math.sign(s) * Math.abs(s) ** (2 / o.blunt), z)
    }
  }
  for (let i = 0; i < S; i++)
    for (let j = 0; j < R; j++) {
      const a = i * R + j
      const b = i * R + ((j + 1) % R)
      const c = (i + 1) * R + j
      const d = (i + 1) * R + ((j + 1) % R)
      idx.push(a, b, c, b, d, c)
    }
  // Close both ends with a fan to the middle of the last ring.
  for (const [ring, flip] of [[0, true], [S, false]] as const) {
    let cx = 0
    let cy = 0
    let cz = 0
    for (let j = 0; j < R; j++) {
      cx += pos[(ring * R + j) * 3]
      cy += pos[(ring * R + j) * 3 + 1]
      cz += pos[(ring * R + j) * 3 + 2]
    }
    const centre = pos.length / 3
    pos.push(cx / R, cy / R, cz / R)
    for (let j = 0; j < R; j++) {
      const a = ring * R + j
      const b = ring * R + ((j + 1) % R)
      idx.push(...(flip ? [b, a, centre] : [a, b, centre]))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const merged = (list: THREE.BufferGeometry[]) => mergeGeometries(list, false)
const placed = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))
  return g
}

type CarParts = { paint: THREE.BufferGeometry; glass: THREE.BufferGeometry; tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry; carbon: THREE.BufferGeometry; white: THREE.BufferGeometry; red: THREE.BufferGeometry }
const cache = new Map<string, CarParts>()

function buildCar(kind: (typeof BUILT_IN)[number], detail: Detail): CarParts {
  const key = `${kind}${detail}`
  const hit = cache.get(key)
  if (hit) return hit
  const spec = SPECS[kind]
  const top = (u: number) => at(spec.top, u)
  const half = (u: number) => at(spec.half, u)
  const paint = loft(spec, { from: 0, to: 1, top, bottom: (u) => at(spec.bottom, u), half, detail, blunt: 2.7 })
  const gl = spec.glass
  const glass = loft(spec, { from: gl.from, to: gl.to, top: (u) => at(gl.roof, u), bottom: (u) => top(u) - 0.03, half: (u) => half(u) * gl.narrow, detail, blunt: 2.2 })

  const zOf = (u: number) => (u - 0.5) * spec.length
  const uOf = (z: number) => z / spec.length + 0.5
  const tyre: THREE.BufferGeometry[] = []
  const rim: THREE.BufferGeometry[] = []
  const w = spec.wheel
  const seg = [14, 20, 28][detail]
  for (const z of [w.front, w.rear])
    for (const s of [-1, 1]) {
      const x = s * (half(uOf(z)) * 0.97 - 0.02)
      tyre.push(placed(new THREE.CylinderGeometry(w.r, w.r, w.width, seg), x, w.r, z, 0, 0, Math.PI / 2))
      rim.push(placed(new THREE.CylinderGeometry(w.r * 0.66, w.r * 0.66, w.width + 0.02, seg), x, w.r, z, 0, 0, Math.PI / 2))
      if (detail > 0)
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2
          rim.push(placed(new THREE.BoxGeometry(0.03, w.r * 0.62, 0.06), x + s * (w.width / 2 + 0.012), w.r + Math.cos(a) * w.r * 0.32, z + Math.sin(a) * w.r * 0.32, a, 0, 0))
        }
    }

  const carbon: THREE.BufferGeometry[] = [
    placed(new THREE.BoxGeometry(half(0.97) * 1.7, 0.04, 0.4), 0, 0.15, zOf(1) + 0.1),
    placed(new THREE.BoxGeometry(half(0.03) * 1.6, 0.06, 0.35), 0, 0.2, zOf(0) - 0.05),
  ]
  if (spec.wing) {
    const y = top(0.05) + 0.16
    carbon.push(placed(new THREE.BoxGeometry(half(0.1) * 1.7, 0.04, 0.34), 0, y, zOf(0.04)))
    for (const s of [-1, 1]) carbon.push(placed(new THREE.BoxGeometry(0.04, 0.2, 0.34), s * half(0.1) * 0.5, y - 0.1, zOf(0.04)))
  }
  const white = [-1, 1].map((s) => placed(new THREE.BoxGeometry(0.42, 0.07, 0.12), s * half(0.95) * 0.58, top(0.95) - 0.1, zOf(0.985) - 0.1))
  const red = [placed(new THREE.BoxGeometry(half(0.03) * 1.5, 0.06, 0.06), 0, top(0.03) - 0.06, zOf(0.0) + 0.03)]

  const parts = { paint, glass, tyre: merged(tyre), rim: merged(rim), carbon: merged(carbon), white: merged(white), red: merged(red) }
  cache.set(key, parts)
  return parts
}

/** One of the built-in placeholder cars, painted. */
function PlaceholderCar({ kind, colour, zone, glows, detail }: { kind: (typeof BUILT_IN)[number]; colour: string; zone: Zone; glows: Glows; detail: Detail }) {
  const parts = useMemo(() => buildCar(kind, detail), [kind, detail])
  return (
    <group>
      <mesh geometry={parts.paint} material={zone.paint(colour)} />
      <mesh geometry={parts.glass} material={zone.carGlass} />
      <mesh geometry={parts.tyre} material={zone.tyre} />
      <mesh geometry={parts.rim} material={zone.rim} />
      <mesh geometry={parts.carbon} material={zone.carbon} />
      <mesh geometry={parts.white} material={glows.white} />
      <mesh geometry={parts.red} material={glows.red} />
    </group>
  )
}

/** A model from a file (glTF faces +z, like the placeholders), standing on the floor and lit by the hall's probe. */
function GlbCar({ url, probe }: { url: string; probe: THREE.Texture }) {
  const { scene } = useGLTF(url)
  const model = useMemo(() => {
    const c = scene.clone(true)
    c.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const lit = (m: THREE.Material) => {
        if (!(m instanceof THREE.MeshStandardMaterial)) return m
        const n = noSun(m.clone())
        n.envMap = probe
        n.envMapIntensity = 1.4
        return n
      }
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(lit) : lit(mesh.material)
    })
    const box = new THREE.Box3().setFromObject(c)
    c.position.y -= box.min.y
    return c
  }, [scene, probe])
  return <primitive object={model} />
}

/** If a model won't load (a typo in the path, a file not copied over) the garage still draws, with the coupe. */
class FileGuard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function Car({ entry, zone, glows, probe, detail }: { entry: CarEntry; zone: Zone; glows: Glows; probe: THREE.Texture; detail: Detail }) {
  const [x, z] = hallToWorld(entry.pos[0], entry.pos[1])
  const placeholder = <PlaceholderCar kind={isGlb(entry.model) ? 'coupe' : (entry.model as (typeof BUILT_IN)[number])} colour={entry.colour} zone={zone} glows={glows} detail={detail} />
  return (
    <group position={[x, entry.lift, z]} rotation-y={(-entry.rotation * Math.PI) / 180} scale={isGlb(entry.model) ? entry.scale : 1}>
      {isGlb(entry.model) ? (
        <FileGuard fallback={placeholder}>
          <Suspense fallback={placeholder}>
            <GlbCar url={entry.model} probe={probe} />
          </Suspense>
        </FileGuard>
      ) : (
        placeholder
      )}
    </group>
  )
}

// ---------------------------------------------------------------- the suits

type SuitParts = { body: THREE.BufferGeometry; accent: THREE.BufferGeometry; glow: THREE.BufferGeometry }
const suits = new Map<Detail, SuitParts>()

/** A standing armour suit, 1.85 m tall, facing +z: helmet, plates, gauntlets, an arc reactor in the chest. */
function buildSuit(detail: Detail): SuitParts {
  const hit = suits.get(detail)
  if (hit) return hit
  const seg = [8, 14, 20][detail]
  const body: THREE.BufferGeometry[] = []
  const accent: THREE.BufferGeometry[] = []
  const glow: THREE.BufferGeometry[] = []
  const box = (list: THREE.BufferGeometry[], sx: number, sy: number, sz: number, x: number, y: number, z: number) => list.push(placed(new THREE.BoxGeometry(sx, sy, sz), x, y, z))
  const ball = (list: THREE.BufferGeometry[], r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => list.push(placed(new THREE.SphereGeometry(r, seg, seg).scale(sx, sy, sz), x, y, z))
  const tube = (list: THREE.BufferGeometry[], r0: number, r1: number, h: number, x: number, y: number, z: number) => list.push(placed(new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z))

  ball(body, 0.13, 0, 1.68, 0, 1, 1.2, 1.05)
  box(accent, 0.19, 0.2, 0.05, 0, 1.66, 0.1)
  box(glow, 0.07, 0.016, 0.01, -0.045, 1.685, 0.127)
  box(glow, 0.07, 0.016, 0.01, 0.045, 1.685, 0.127)
  tube(accent, 0.06, 0.07, 0.1, 0, 1.52, 0)
  box(body, 0.5, 0.42, 0.26, 0, 1.28, 0)
  box(body, 0.34, 0.2, 0.2, 0, 1.0, 0)
  box(accent, 0.4, 0.17, 0.24, 0, 0.83, 0)
  glow.push(placed(new THREE.TorusGeometry(0.07, 0.012, 8, seg * 2), 0, 1.32, 0.135))
  glow.push(placed(new THREE.CircleGeometry(0.055, seg * 2), 0, 1.32, 0.134))
  for (const s of [-1, 1]) {
    ball(body, 0.115, s * 0.34, 1.42, 0)
    tube(body, 0.06, 0.05, 0.3, s * 0.43, 1.22, 0)
    tube(body, 0.05, 0.045, 0.3, s * 0.46, 0.93, 0.02)
    box(accent, 0.1, 0.12, 0.11, s * 0.47, 0.74, 0.03)
    ball(glow, 0.028, s * 0.47, 0.72, 0.1)
    tube(body, 0.085, 0.07, 0.36, s * 0.12, 0.56, 0)
    ball(accent, 0.07, s * 0.12, 0.38, 0.03)
    tube(body, 0.07, 0.055, 0.32, s * 0.12, 0.22, 0)
    box(accent, 0.12, 0.07, 0.26, s * 0.12, 0.04, 0.05)
  }
  const parts = { body: merged(body), accent: merged(accent), glow: merged(glow) }
  suits.set(detail, parts)
  return parts
}
export function Suit({ colour, zone, glows, accent, detail }: { colour: string; zone: Zone; glows: Glows; accent: THREE.Material; detail: Detail }) {
  const parts = useMemo(() => buildSuit(detail), [detail])
  return (
    <group>
      <mesh geometry={parts.body} material={zone.paint(colour)} />
      <mesh geometry={parts.accent} material={accent} />
      <mesh geometry={parts.glow} material={glows.cyan} />
    </group>
  )
}
