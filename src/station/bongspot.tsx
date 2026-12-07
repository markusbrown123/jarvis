import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BONG } from './layout'
import { HAND, unequip } from './balconystate'
import { useStation } from './stationStore'

/**
 * The beaker bong's own place in the house: on a stone side table just inside
 * the glass, right of the sliding door (layout.ts BONG). It is not on the
 * item wheel. Walk up, face it and press E (or click): it is taken up and a
 * hit is drawn with the hand's own bong, lighter, bubbles and smoke
 * (balcony.tsx HandProps). Walk away and it goes back on the table.
 */

/** Within this distance (m), facing it, E takes a hit (walk.tsx). */
export const BONG_REACH = 1.7
/** Further than this, with the hand idle, the bong is put back. */
const PUT_BACK = 2.6

/** The beaker's profile, base to mouth (radius, height in m): a wide flat-bottomed cone, a long neck, a flared lip. */
const PROFILE: [number, number][] = [
  [0.0, 0.0],
  [0.082, 0.0],
  [0.088, 0.006],
  [0.084, 0.03],
  [0.06, 0.1],
  [0.034, 0.15],
  [0.027, 0.175],
  [0.026, 0.4],
  [0.03, 0.43],
  [0.036, 0.448],
  [0.038, 0.452],
]

function buildBong() {
  const disposables: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x)
  const group = new THREE.Group()

  const glass = keep(
    new THREE.MeshPhysicalMaterial({ color: '#e4f1f4', transparent: true, opacity: 0.22, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }),
  )
  const accent = keep(new THREE.MeshPhysicalMaterial({ color: '#1f5fd1', roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.85 }))
  const label = keep(new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.5 }))
  const water = keep(new THREE.MeshStandardMaterial({ color: '#7fb6c6', transparent: true, opacity: 0.4, roughness: 0.05, depthWrite: false }))

  const pts = PROFILE.map(([r, y]) => new THREE.Vector2(r, y))
  const body = new THREE.Mesh(keep(new THREE.LatheGeometry(pts, 40)), glass)
  body.renderOrder = 2
  group.add(body)

  // Water in the beaker, just over the downstem's end.
  const waterTop = 0.075
  const wr = 0.084 - ((0.084 - 0.06) * (waterTop - 0.03)) / 0.07
  const w = new THREE.Mesh(keep(new THREE.CylinderGeometry(wr - 0.004, 0.08, waterTop - 0.004, 36).translate(0, (waterTop - 0.004) / 2 + 0.004, 0)), water)
  w.renderOrder = 1
  group.add(w)

  // The blue label rings on the neck and the blue lip: what makes it read as a branded piece, not a vase.
  const ring = (y: number, h: number, r: number, m: THREE.Material) => {
    const g = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r, h, 36, 1, true)), m)
    g.position.y = y
    group.add(g)
  }
  ring(0.285, 0.05, 0.0272, accent)
  ring(0.285, 0.012, 0.0276, label)
  ring(0.449, 0.006, 0.0385, accent)
  ring(0.19, 0.004, 0.0272, accent)

  // Downstem through the beaker's shoulder, angled in, and the bowl on top of it.
  const stem = new THREE.Group()
  stem.position.set(0.05, 0.125, 0)
  stem.rotation.z = 0.78
  const tube = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 14, 1, true).translate(0, -0.035, 0)), glass)
  tube.renderOrder = 2
  stem.add(tube)
  const joint = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.012, 0.011, 0.024, 16)), accent)
  joint.position.y = 0.035
  stem.add(joint)
  const bowl = new THREE.Mesh(keep(new THREE.LatheGeometry([new THREE.Vector2(0.006, 0), new THREE.Vector2(0.016, 0.01), new THREE.Vector2(0.019, 0.022), new THREE.Vector2(0.018, 0.026)], 20)), glass)
  bowl.position.y = 0.045
  bowl.renderOrder = 2
  stem.add(bowl)
  const herb = new THREE.Mesh(keep(new THREE.SphereGeometry(0.014, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ color: '#4c5a2c', roughness: 0.95 })))
  herb.position.y = 0.058
  herb.scale.y = 0.45
  stem.add(herb)
  group.add(stem)

  // Ice pinches: three small nubs inside the neck.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    const nub = new THREE.Mesh(keep(new THREE.SphereGeometry(0.006, 8, 6)), glass)
    nub.position.set(Math.cos(a) * 0.022, 0.24, Math.sin(a) * 0.022)
    group.add(nub)
  }

  return { group, dispose: () => disposables.forEach((d) => d.dispose()) }
}

function buildTable() {
  const disposables: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x)
  const group = new THREE.Group()
  const stone = keep(new THREE.MeshPhysicalMaterial({ color: '#1b1c1f', roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15 }))
  const bronze = keep(new THREE.MeshStandardMaterial({ color: '#5a4630', metalness: 0.9, roughness: 0.35 }))
  const H = 0.56
  const top = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.34, 0.33, 0.035, 48).translate(0, H - 0.0175, 0)), stone)
  const stemM = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.07, H - 0.035, 20).translate(0, (H - 0.035) / 2, 0)), bronze)
  const foot = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.22, 0.24, 0.025, 40).translate(0, 0.0125, 0)), stone)
  for (const m of [top, stemM, foot]) {
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
  }

  // A lighter beside it: a matte black body, a steel hood.
  const lighter = new THREE.Group()
  const lb = new THREE.Mesh(keep(new THREE.BoxGeometry(0.024, 0.07, 0.012).translate(0, 0.035, 0)), keep(new THREE.MeshStandardMaterial({ color: '#111216', roughness: 0.45 })))
  const lh = new THREE.Mesh(keep(new THREE.BoxGeometry(0.022, 0.012, 0.011).translate(0, 0.076, 0)), keep(new THREE.MeshStandardMaterial({ color: '#b9bcc2', metalness: 1, roughness: 0.25 })))
  lighter.add(lb, lh)
  lighter.position.set(0.17, H, 0.06)
  lighter.rotation.set(Math.PI / 2, 0, 0.6)
  lighter.position.y = H + 0.006
  group.add(lighter)

  return { group, lighter, height: H, dispose: () => disposables.forEach((d) => d.dispose()) }
}

export function BongSpot() {
  const rig = useMemo(() => {
    const table = buildTable()
    const bong = buildBong()
    bong.group.position.set(-0.04, table.height, -0.02)
    bong.group.rotation.y = 2.2
    const root = new THREE.Group()
    root.position.set(BONG.x, 0, BONG.z)
    root.add(table.group, bong.group)
    return { root, bong: bong.group, lighter: table.lighter, dispose: () => (table.dispose(), bong.dispose()) }
  }, [])
  useEffect(() => rig.dispose, [rig])

  useFrame(({ camera }) => {
    const walking = useStation.getState().mode === 'walk'
    if (HAND.equipped === 'bong') {
      const far = Math.hypot(camera.position.x - BONG.x, camera.position.z - BONG.z) > PUT_BACK
      if (!walking || (far && HAND.act === 'none')) unequip()
    }
    const held = walking && HAND.equipped === 'bong'
    rig.bong.visible = !held
    rig.lighter.visible = !held
  })

  return <primitive object={rig.root} />
}
