import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BENCH, GALLERY_BENCHES, INDOOR_PLANTS, LOUNGE, PARASOLS } from './terraceplan'

/**
 * The house's furniture beyond the art (terraceplan.ts says where): gallery benches facing the two art walls,
 * tall plants in dark pots either side of the glass, and on the terrace an outdoor lounge on a rug and two
 * furled parasols behind the loungers. Each kind is merged into a mesh per material, built in its own frame
 * (+z outward from the house's centre) and placed by its plan point.
 */

type Placed = { x: number; z: number; yaw: number }
const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const ONE = new THREE.Vector3(1, 1, 1)
const V = new THREE.Vector3()
/** A geometry moved into a piece's local spot, then into the world by the piece's placing. */
function put(g: THREE.BufferGeometry, p: Placed, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
  g.applyMatrix4(M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), ONE))
  g.applyMatrix4(M.compose(V.set(p.x, 0, p.z), Q.setFromEuler(E.set(0, p.yaw, 0)), ONE))
  return g
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const cyl = (rt: number, rb: number, h: number, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg)

type Mats = 'walnut' | 'leather' | 'brass' | 'pot' | 'leaf' | 'stem' | 'frame' | 'cushion' | 'rug' | 'stone' | 'canvas'

function build() {
  const parts: Record<Mats, THREE.BufferGeometry[]> = { walnut: [], leather: [], brass: [], pot: [], leaf: [], stem: [], frame: [], cushion: [], rug: [], stone: [], canvas: [] }

  // Gallery benches: a walnut box seat with a leather pad on two brass sled legs.
  for (const b of GALLERY_BENCHES) {
    const { len, depth } = BENCH
    parts.walnut.push(put(box(len, 0.1, depth), b, 0, 0.38, 0))
    parts.leather.push(put(box(len - 0.04, 0.07, depth - 0.04), b, 0, 0.465, 0))
    for (const s of [-1, 1]) {
      parts.brass.push(put(box(0.03, 0.33, depth - 0.06), b, s * (len / 2 - 0.16), 0.165, 0))
      parts.brass.push(put(box(0.05, 0.015, depth), b, s * (len / 2 - 0.16), 0.008, 0))
    }
  }

  // Tall plants: a dark ceramic pot, a bare stem, broad leaves in tiers up to about 2 m.
  INDOOR_PLANTS.forEach((p, pi) => {
    parts.pot.push(put(cyl(0.3, 0.24, 0.55, 24), p, 0, 0.275, 0))
    parts.stone.push(put(cyl(0.28, 0.28, 0.02, 24), p, 0, 0.54, 0))
    parts.stem.push(put(cyl(0.025, 0.035, 1.3, 8), p, 0, 1.2, 0))
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39 + pi
      const t = i / 25
      const y = 1.0 + t * 1.05
      const reach = 0.18 + 0.3 * Math.sin(Math.PI * (0.2 + 0.7 * t))
      const leaf = new THREE.SphereGeometry(0.16, 8, 6).scale(1, 0.18, 0.62)
      parts.leaf.push(put(leaf, p, Math.cos(a) * reach, y, Math.sin(a) * reach, -a, 0, -0.5 + 0.3 * Math.sin(i)))
    }
  })

  // The outdoor lounge, on a rug: a low three-seat sofa backed towards the house, a lounge chair either side
  // turned in towards a low stone table; dark aluminium frames, pale cushions.
  {
    const p = LOUNGE
    parts.rug.push(put(box(3.4, 0.012, 2.6), p, 0, 0.006, 0))
    // Sofa (local: its front faces +z).
    const sofa = (x: number, z: number, ry: number, seats: number) => {
      const w = 0.78 * seats + 0.2
      parts.frame.push(put(box(w, 0.2, 0.86), p, x, 0.16, z, ry))
      parts.frame.push(put(box(w, 0.5, 0.12).translate(0, 0, -0.37), p, x, 0.45, z, ry))
      for (const s of [-1, 1]) parts.frame.push(put(box(0.1, 0.42, 0.86).translate(s * (w / 2 - 0.05), 0, 0), p, x, 0.41, z, ry))
      for (let i = 0; i < seats; i++) {
        const cx = (i - (seats - 1) / 2) * 0.78
        parts.cushion.push(put(box(0.76, 0.14, 0.7).translate(cx, 0, 0.04), p, x, 0.33, z, ry))
        parts.cushion.push(put(box(0.74, 0.42, 0.14).translate(cx, 0, -0.26).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.12)), p, x, 0.58, z, ry))
      }
    }
    sofa(0, -0.85, 0, 3)
    sofa(-1.2, 0.15, Math.PI / 2 - 0.2, 1)
    sofa(1.2, 0.15, -Math.PI / 2 + 0.2, 1)
    parts.stone.push(put(box(1.0, 0.3, 0.6), p, 0, 0.15, 0.05))
    parts.walnut.push(put(box(0.36, 0.03, 0.22), p, 0.15, 0.315, 0.05))
  }

  // Furled parasols: a weighted square base, a pole, the canopy wrapped tight, a finial.
  for (const q of PARASOLS) {
    parts.stone.push(put(box(0.5, 0.08, 0.5), q, 0, 0.04, 0))
    parts.frame.push(put(cyl(0.022, 0.022, 2.5, 10), q, 0, 1.33, 0))
    parts.canvas.push(put(cyl(0.035, 0.13, 1.35, 12), q, 0, 1.95, 0))
    parts.canvas.push(put(cyl(0.12, 0.05, 0.12, 12), q, 0, 1.22, 0))
    parts.frame.push(put(new THREE.SphereGeometry(0.035, 10, 8), q, 0, 2.63, 0))
  }

  return Object.fromEntries(Object.entries(parts).map(([k, list]) => [k, list.length ? mergeGeometries(list, false) : null])) as Record<Mats, THREE.BufferGeometry | null>
}

export function HouseDress() {
  const geo = useMemo(build, [])
  const mats = useMemo<Record<Mats, THREE.Material>>(
    () => ({
      walnut: new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.5, metalness: 0.02 }),
      leather: new THREE.MeshStandardMaterial({ color: '#211c19', roughness: 0.55, metalness: 0 }),
      brass: new THREE.MeshStandardMaterial({ color: '#b8924c', roughness: 0.3, metalness: 0.9 }),
      pot: new THREE.MeshStandardMaterial({ color: '#1c1d21', roughness: 0.35, metalness: 0.1 }),
      leaf: new THREE.MeshStandardMaterial({ color: '#2f5a37', roughness: 0.75, flatShading: true, side: THREE.DoubleSide }),
      stem: new THREE.MeshStandardMaterial({ color: '#4a3a2a', roughness: 0.9 }),
      frame: new THREE.MeshStandardMaterial({ color: '#2a2c31', roughness: 0.45, metalness: 0.6 }),
      cushion: new THREE.MeshStandardMaterial({ color: '#cfc6b3', roughness: 0.95 }),
      rug: new THREE.MeshStandardMaterial({ color: '#5a5448', roughness: 1 }),
      stone: new THREE.MeshStandardMaterial({ color: '#2b2c30', roughness: 0.55, metalness: 0.35 }),
      canvas: new THREE.MeshStandardMaterial({ color: '#d9d2c2', roughness: 0.9 }),
    }),
    [],
  )
  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g?.dispose())
      Object.values(mats).forEach((m) => m.dispose())
    },
    [geo, mats],
  )
  return (
    <>
      {(Object.keys(geo) as Mats[]).map((k) => geo[k] && <mesh key={k} geometry={geo[k]!} material={mats[k]} castShadow receiveShadow />)}
    </>
  )
}
