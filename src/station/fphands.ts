import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/**
 * First-person hands: a jointed hand and a sleeved forearm, drawn over the view with what they hold
 * (balcony.tsx parents one to each held item). Procedural, like the rest of the station's props: a palm,
 * four fingers of three bones and a thumb of two, each a capsule on a joint, so a pose is a handful of
 * angles. Built for the right hand with the thumb on +x and the fingers along +y, the palm facing +z;
 * the left is the same, mirrored. The forearm runs back along -y.
 *
 * The hands are drawn after a depth clear, so their own fingers sort against each other but never
 * against the room, and what they hold draws over them (those materials draw without depth).
 */

export type Pose = {
  /** Index, middle, ring, little finger: 0 straight, 1 fully curled into the palm. */
  curl: [number, number, number, number]
  /** The thumb folded across (0 out to the side, 1 across the palm). */
  thumb: number
  /** How far the fingers fan apart (0 together). */
  spread: number
}

/** Round a glass or a bong's neck: fingers wrapping, thumb up the side. */
export const GRIP: Pose = { curl: [0.62, 0.68, 0.74, 0.8], thumb: 0.25, spread: 0.1 }
/** A cigarette or a cart between the first two fingers and the thumb, the rest loosely curled. */
export const PINCH: Pose = { curl: [0.5, 0.52, 0.86, 0.92], thumb: 0.62, spread: 0.02 }
/** Round a rocks glass's lower half: fingers wrapped under it, the thumb folded across the side, below the rim. */
export const GLASS: Pose = { curl: [0.58, 0.62, 0.68, 0.74], thumb: 0.62, spread: 0.05 }
/** A cigar between the first two fingers, spread wider than for a cigarette for its thickness. */
export const CIGAR: Pose = { curl: [0.46, 0.5, 0.84, 0.9], thumb: 0.58, spread: 0.14 }
/** Hanging loose. */
/** A closed fist round something slim (the lighter), the thumb up on its wheel. */
export const FIST: Pose = { curl: [0.9, 0.95, 1.0, 1.05], thumb: 0.15, spread: 0.02 }
export const RELAX: Pose = { curl: [0.3, 0.36, 0.44, 0.52], thumb: 0.15, spread: 0.08 }

const FINGERS = [
  { x: 0.0305, len: [0.04, 0.025, 0.02], r: 0.0085, base: 0.088 },
  { x: 0.0105, len: [0.044, 0.028, 0.021], r: 0.0088, base: 0.092 },
  { x: -0.0105, len: [0.04, 0.026, 0.02], r: 0.0084, base: 0.089 },
  { x: -0.0305, len: [0.032, 0.02, 0.018], r: 0.0076, base: 0.083 },
] as const
/** How far each joint bends at full curl (radians): the knuckle, the middle joint, the tip. */
const BEND = [1.35, 1.7, 1.15] as const

export type Hand = {
  group: THREE.Group
  pose: (p: Pose) => void
  dispose: () => void
}

// Skin: a soft sheen at grazing angles (the light through skin's top layer) and a touch of red in it, so it reads as skin and not painted wood.
const skin = () =>
  new THREE.MeshPhysicalMaterial({ color: '#b98466', roughness: 0.52, metalness: 0, sheen: 0.6, sheenRoughness: 0.45, sheenColor: new THREE.Color('#e0907a'), clearcoat: 0.08, clearcoatRoughness: 0.6 })

/** `side` mirrors the hand; `sleeve` is the colour of the cuff. */
export function buildHand(side: 'right' | 'left', sleeve = '#1c212b'): Hand {
  const skinMat = skin()
  const cloth = new THREE.MeshStandardMaterial({ color: sleeve, roughness: 0.92, metalness: 0 })
  const nail = new THREE.MeshStandardMaterial({ color: '#d9b09a', roughness: 0.3, metalness: 0 })
  const geos: THREE.BufferGeometry[] = []
  const keep = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g)
    return g
  }
  const group = new THREE.Group()
  group.scale.x = side === 'left' ? -1 : 1
  const mark = (o: THREE.Object3D) => {
    o.traverse((c) => {
      const m = c as THREE.Mesh
      if (m.isMesh) {
        m.renderOrder = 1000
        ;(m.material as THREE.Material).transparent = true
      }
      c.frustumCulled = false
    })
  }

  // Palm: a rounded slab as wide as the knuckle row, a little narrower at the wrist, with the thumb's
  // muscle swelling out at its base and a soft knuckle ridge on the back.
  const palmGeo = keep(new RoundedBoxGeometry(0.078, 0.084, 0.03, 4, 0.013))
  {
    const pos = palmGeo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      // Narrower towards the wrist (bottom), and the back gently domed.
      const t = THREE.MathUtils.clamp((0.042 - y) / 0.084, 0, 1)
      pos.setX(i, pos.getX(i) * (1 - 0.16 * t))
      if (pos.getZ(i) < 0) pos.setZ(i, pos.getZ(i) * (1 + 0.25 * (1 - Math.abs(pos.getX(i)) / 0.039)))
    }
    palmGeo.computeVertexNormals()
  }
  const palm = new THREE.Mesh(palmGeo, skinMat)
  palm.position.set(0, 0.048, 0)
  const heel = new THREE.Mesh(keep(new THREE.SphereGeometry(0.026, 16, 12)), skinMat)
  heel.scale.set(0.85, 1.25, 0.75)
  heel.position.set(0.026, 0.03, 0.007)
  const knuckles = FINGERS.map((f) => {
    const k = new THREE.Mesh(keep(new THREE.SphereGeometry(f.r * 1.12, 12, 10)), skinMat)
    k.position.set(f.x, f.base - 0.004, -0.004)
    k.scale.set(1, 0.9, 0.95)
    return k
  })
  group.add(...knuckles)
  // Wrist and forearm, back along -y, ending in a cuff; the sleeve covers most of it.
  const wrist = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.03, 0.033, 0.09, 16)), skinMat)
  wrist.position.set(0, -0.034, 0)
  wrist.scale.z = 0.8
  const cuff = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.039, 0.06, 1.6, 18, 1, true)), cloth)
  cuff.material.side = THREE.DoubleSide
  cuff.position.set(0, -0.87, 0)
  cuff.scale.z = 0.86
  const hem = new THREE.Mesh(keep(new THREE.TorusGeometry(0.039, 0.0075, 8, 20)), cloth)
  hem.rotation.x = Math.PI / 2
  hem.position.set(0, -0.07, 0)
  hem.scale.set(1, 1, 1)
  group.add(palm, heel, wrist, cuff, hem)

  const fingers: THREE.Group[][] = []
  FINGERS.forEach((f) => {
    const joints: THREE.Group[] = []
    let parent: THREE.Object3D = group
    f.len.forEach((len, j) => {
      const joint = new THREE.Group()
      joint.position.set(j === 0 ? f.x : 0, j === 0 ? f.base : f.len[j - 1], 0)
      // Each bone runs a little into the next so the joints bend without a gap or a crease line;
      // thinner towards the tip, and a touch flatter front to back like a real finger.
      const r = f.r * (1 - j * 0.12)
      const bone = new THREE.Mesh(keep(new THREE.CapsuleGeometry(r, len + r * 0.15, 6, 14)), skinMat)
      bone.position.y = len / 2
      bone.scale.z = 0.9
      joint.add(bone)
      if (j === 2) {
        const n = new THREE.Mesh(keep(new THREE.BoxGeometry(r * 1.5, len * 0.5, r * 0.5)), nail)
        n.position.set(0, len * 0.62, -r * 0.92)
        joint.add(n)
      }
      parent.add(joint)
      parent = joint
      joints.push(joint)
    })
    fingers.push(joints)
  })

  // Thumb: from the side of the palm, two bones, turned to meet the fingers.
  const thumbBase = new THREE.Group()
  thumbBase.position.set(0.04, 0.02, 0.006)
  const meta = new THREE.Mesh(keep(new THREE.CapsuleGeometry(0.0105, 0.02, 4, 10)), skinMat)
  meta.position.y = 0.016
  thumbBase.add(meta)
  const t1 = new THREE.Group()
  t1.position.y = 0.032
  const b1 = new THREE.Mesh(keep(new THREE.CapsuleGeometry(0.0098, 0.02, 4, 10)), skinMat)
  b1.position.y = 0.014
  t1.add(b1)
  const t2 = new THREE.Group()
  t2.position.y = 0.028
  const b2 = new THREE.Mesh(keep(new THREE.CapsuleGeometry(0.0088, 0.02, 4, 10)), skinMat)
  b2.position.y = 0.014
  const tn = new THREE.Mesh(keep(new THREE.BoxGeometry(0.014, 0.012, 0.005)), nail)
  tn.position.set(0, 0.02, -0.0075)
  t2.add(b2, tn)
  t1.add(t2)
  thumbBase.add(t1)
  group.add(thumbBase)

  mark(group)
  // Clears the depth buffer just before the hand is drawn, so the room never cuts into it. In the transparent pass (the hand and what it holds are transparent-flagged too), after every transparent surface of the room, which would otherwise paint over the held item once the depth is gone.
  const clear = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.001, 0.001)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, transparent: true }))
  clear.renderOrder = 999
  clear.frustumCulled = false
  clear.onBeforeRender = (r) => r.clearDepth()
  group.add(clear)

  return {
    group,
    pose(p) {
      fingers.forEach((joints, i) => {
        const c = p.curl[i]
        // Fan: the index leans out towards the thumb, the little finger the other way.
        joints[0].rotation.z = (1.5 - i) * -0.07 * p.spread * 4
        joints.forEach((j, k) => (j.rotation.x = c * BEND[k]))
      })
      // The thumb swings across the palm as it folds.
      thumbBase.rotation.set(0.2 + p.thumb * 0.55, p.thumb * 0.3, -0.95 + p.thumb * 0.5)
      t1.rotation.set(0.25 + p.thumb * 0.9, 0, -0.05)
      t2.rotation.set(0.2 + p.thumb * 0.7, 0, 0)
    },
    dispose() {
      geos.forEach((g) => g.dispose())
      ;[skinMat, cloth, nail, clear.material as THREE.Material].forEach((m) => m.dispose())
    },
  }
}
