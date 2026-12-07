import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BONG } from './layout'
import { HAND, unequip } from './balconystate'
import { useStation } from './stationStore'
import { buildBeaker } from './beaker'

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
    const bong = buildBeaker(false)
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
