import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { blobTexture } from './floor'
import { CASES } from './garage'
import { DECK_TOP, GARAGE, hallToWorld, TABLE } from './layout'
import { LOUNGERS, PLANTERS, SIDE_TABLES, STOOLS } from './terraceplan'

/**
 * Soft contact shadows where furniture meets the floor: under the command
 * chair, the terrace's loungers, tables, stools and planters, the bar
 * table, and the armour cases along the garage wall. At night the only
 * shadow-casting light (the sun or the moon) is out and the room's own
 * light is baked, so without these everything live stands on the floor
 * without touching it. One instanced draw for all of them; the console,
 * the zone pads, the sculptures and the cars have their own (floor.tsx
 * Blob, garageroom.tsx).
 */
type Shade = { x: number; y: number; z: number; w: number; d: number; yaw?: number; k: number }

const SHADES: Shade[] = [
  // The chair, on the console's dais (console.glb: centred a little behind the desk's middle).
  { x: 0, y: DECK_TOP + 0.22, z: -0.12, w: 1.0, d: 1.05, k: 0.8 },
  ...LOUNGERS.map((l): Shade => ({ x: l.x, y: 0, z: l.z, w: 1.0, d: 2.3, yaw: l.yaw, k: 0.6 })),
  ...SIDE_TABLES.map((t): Shade => ({ x: t.x, y: 0, z: t.z, w: 0.8, d: 0.8, k: 0.6 })),
  ...STOOLS.map((s): Shade => ({ x: s.x, y: 0, z: s.z, w: 0.6, d: 0.6, k: 0.6 })),
  ...PLANTERS.map((p): Shade => ({ x: p.x, y: 0, z: p.z, w: 1.3, d: 1.3, k: 0.65 })),
  { x: TABLE.x, y: 0, z: TABLE.z, w: TABLE.r * 2.6, d: TABLE.r * 2.6, k: 0.6 },
  ...CASES.map((deep): Shade => {
    // Out past the vitrine's base (about 2.3 m wide, a metre out from the wall), so it shows round its foot.
    const [x, z] = hallToWorld(-GARAGE.half + 0.95, deep)
    return { x, y: 0, z, w: 2.6, d: 3.1, k: 0.75 }
  }),
]

export function ContactShadows() {
  const { mesh, dispose } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const mat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    // The texture is black with its fall-off in alpha: each instance's colour (red) sets how dark it gets.
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#ifdef USE_COLOR\n  diffuseColor.a *= vColor.r;\n#endif')
    }
    const m = new THREE.InstancedMesh(geo, mat, SHADES.length)
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const c = new THREE.Color()
    SHADES.forEach((s, i) => {
      m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y + 0.012, s.z), q.setFromAxisAngle(up, s.yaw ?? 0), new THREE.Vector3(s.w, 1, s.d)))
      m.setColorAt(i, c.setScalar(s.k))
    })
    m.frustumCulled = false
    m.renderOrder = 1
    return { mesh: m, dispose: () => (geo.dispose(), mat.dispose()) }
  }, [])
  useEffect(() => dispose, [dispose])
  return <primitive object={mesh} />
}
