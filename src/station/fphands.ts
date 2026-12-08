import * as THREE from 'three'

/**
 * First-person hands: a hand and a sleeved forearm, drawn over the view with what they hold (balcony.tsx
 * parents one to each held item). One smooth skinned surface, not a stack of shapes: a palm, four fingers of
 * three bones and a thumb of two (three with its metacarpal) are laid out as a smooth distance field (tapered
 * finger bones, knuckle heads, the thumb's pad and the heel of the hand, the wrist), meshed once into a single
 * skin (about 0.1 s, the first time walk mode mounts the hands; both hands share it) and bound to the same bones, so a pose is still a handful of angles. The skin's shader gives the nails,
 * the joint creases, a soft red light through the skin at the shadow's edge and a warm light from a nearby
 * ember. Built for the right hand with the thumb on +x and the fingers along +y, the palm facing +z; the left
 * is the same, mirrored. The forearm runs back along -y into a cloth sleeve.
 *
 * The hands are drawn after a depth clear, so their own fingers sort against each other but never against
 * the room, and what they hold sorts against them in the same pass.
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
/** A closed fist round something slim (the lighter), the thumb up on its wheel. */
export const FIST: Pose = { curl: [0.9, 0.95, 1.0, 1.05], thumb: 0.15, spread: 0.02 }
/** Hanging loose. */
export const RELAX: Pose = { curl: [0.3, 0.36, 0.44, 0.52], thumb: 0.15, spread: 0.08 }

const FINGERS = [
  { x: 0.0305, len: [0.04, 0.025, 0.02], r: 0.0085, base: 0.088 },
  { x: 0.0105, len: [0.044, 0.028, 0.021], r: 0.0088, base: 0.092 },
  { x: -0.0105, len: [0.04, 0.026, 0.02], r: 0.0084, base: 0.089 },
  { x: -0.0305, len: [0.032, 0.02, 0.018], r: 0.0076, base: 0.083 },
] as const
/** How far each joint bends at full curl (radians): the knuckle, the middle joint, the tip. */
const BEND = [1.35, 1.7, 1.15] as const
/** The thumb's bones: from its root at the heel of the hand, the lengths of the metacarpal, the first and the tip bone. */
const THUMB = { at: [0.04, 0.02, 0.006] as const, len: [0.032, 0.028, 0.026] as const, r: [0.0122, 0.0106, 0.0096, 0.0086] as const }
/** The fingers are fanned apart this much (radians, neighbour to neighbour) in the pose the skin is built in, so it has clear gaps between them; a pose turns them back together. */
const FAN = 0.1

export type Hand = {
  group: THREE.Group
  pose: (p: Pose) => void
  /** A small warm light on the skin (an ember, a flame): its position in view space and its colour times strength; null for none. */
  glow: (at: THREE.Vector3 | null, color?: THREE.Color) => void
  dispose: () => void
}

// ------------------------------------------------------------------ the skeleton

/** Bone indices: 0 the hand itself (palm, wrist, forearm), 1 + 3i + j the fingers, 13..15 the thumb. */
const B_THUMB = 13
const PARENT = [-1, 0, 1, 2, 0, 4, 5, 0, 7, 8, 0, 10, 11, 0, 13, 14]
const CHILDREN = PARENT.map((_, i) => PARENT.flatMap((p, j) => (p === i ? [j] : [])))

type Rig = { root: THREE.Bone; bones: THREE.Bone[]; fingers: THREE.Bone[][]; thumb: THREE.Bone[] }
function buildRig(): Rig {
  const root = new THREE.Bone()
  const bones = [root]
  const fingers = FINGERS.map((f) => {
    const joints: THREE.Bone[] = []
    let parent: THREE.Object3D = root
    f.len.forEach((_, j) => {
      const b = new THREE.Bone()
      b.position.set(j === 0 ? f.x : 0, j === 0 ? f.base : f.len[j - 1], 0)
      parent.add(b)
      parent = b
      joints.push(b)
      bones.push(b)
    })
    return joints
  })
  const thumb: THREE.Bone[] = []
  let parent: THREE.Object3D = root
  THUMB.len.forEach((_, j) => {
    const b = new THREE.Bone()
    if (j === 0) b.position.set(...THUMB.at)
    else b.position.y = THUMB.len[j - 1]
    parent.add(b)
    parent = b
    thumb.push(b)
    bones.push(b)
  })
  return { root, bones, fingers, thumb }
}

function applyPose(rig: Rig, p: Pose, fan = 0) {
  rig.fingers.forEach((joints, i) => {
    const c = p.curl[i]
    // Fan: the index leans out towards the thumb, the little finger the other way.
    joints[0].rotation.z = (1.5 - i) * -(0.07 * p.spread * 4 + fan)
    joints.forEach((j, k) => (j.rotation.x = c * BEND[k]))
  })
  // The thumb swings across the palm as it folds.
  const [t0, t1, t2] = rig.thumb
  t0.rotation.set(0.2 + p.thumb * 0.55, p.thumb * 0.3, -0.95 + p.thumb * 0.5)
  t1.rotation.set(0.25 + p.thumb * 0.9, 0, -0.05)
  t2.rotation.set(0.2 + p.thumb * 0.7, 0, 0)
}

// ------------------------------------------------------------------ the distance field

/**
 * A shape in the field, in its bone's frame: a tapered capsule up the bone's y (`cone`), an ellipsoid
 * (`ell`, optionally turned about z) or the palm's rounded slab (`palm`). `flat` squashes it front to back.
 */
type Prim =
  | { kind: 'cone'; bone: number; part: number; len: number; r0: number; r1: number; flat: number; y0?: number }
  | { kind: 'ell'; bone: number; part: number; c: [number, number, number]; r: [number, number, number]; turn?: number }
  | { kind: 'palm'; bone: number; part: number }

/** Parts: 0 the palm (and the thumb's heel), 1..4 the fingers, 5 the thumb, 6 the wrist. Fingers never blend into each other, only into the palm. */
function prims(): Prim[] {
  const out: Prim[] = []
  out.push({ kind: 'palm', bone: 0, part: 0 })
  // The heel of the thumb and of the little finger, and the pad under the knuckles.
  out.push({ kind: 'ell', bone: 0, part: 0, c: [0.022, 0.031, 0.008], r: [0.017, 0.027, 0.0125], turn: -0.5 })
  out.push({ kind: 'ell', bone: 0, part: 0, c: [-0.025, 0.036, 0.006], r: [0.012, 0.03, 0.0098] })
  out.push({ kind: 'ell', bone: 0, part: 0, c: [0, 0.081, 0.0055], r: [0.036, 0.0095, 0.0085] })
  // Knuckle heads on the back of the hand: they stay with the palm when the fingers curl.
  FINGERS.forEach((f) => out.push({ kind: 'ell', bone: 0, part: 0, c: [f.x, f.base - 0.004, -0.0055], r: [f.r * 0.95, f.r * 0.95, f.r * 0.85] }))
  // The wrist, a little flattened, and the bump of the ulna on the little finger's side.
  out.push({ kind: 'cone', bone: 0, part: 6, len: 0.11, r0: 0.029, r1: 0.025, flat: 0.74, y0: -0.095 })
  out.push({ kind: 'ell', bone: 0, part: 6, c: [-0.024, -0.006, -0.006], r: [0.006, 0.008, 0.006] })
  FINGERS.forEach((f, i) => {
    f.len.forEach((len, j) => {
      const bone = 1 + 3 * i + j
      const r0 = f.r * (1 - j * 0.11)
      const r1 = f.r * (1 - (j + 1) * 0.11) * (j === 2 ? 0.92 : 1)
      out.push({ kind: 'cone', bone, part: 1 + i, len: j === 2 ? len - r1 * 0.4 : len, r0, r1, flat: 0.88 })
      // The middle knuckle's ridge on the back, and the fleshy pads on the palm side.
      if (j > 0) out.push({ kind: 'ell', bone, part: 1 + i, c: [0, 0.001, -r0 * 0.18], r: [r0 * 0.98, r0 * 0.9, r0 * 0.9] })
      out.push({ kind: 'ell', bone, part: 1 + i, c: [0, len * 0.52, r0 * 0.24], r: [r0 * 0.86, len * 0.42, r0 * 0.7] })
    })
  })
  THUMB.len.forEach((len, j) => {
    const bone = B_THUMB + j
    out.push({ kind: 'cone', bone, part: j === 0 ? 0 : 5, len: j === 2 ? len - 0.003 : len, r0: THUMB.r[j], r1: THUMB.r[j + 1], flat: j === 0 ? 1 : 0.86 })
    if (j > 0) out.push({ kind: 'ell', bone, part: 5, c: [0, len * 0.5, THUMB.r[j] * 0.28], r: [THUMB.r[j] * 0.9, len * 0.45, THUMB.r[j] * 0.72] })
  })
  return out
}

const PART_K = [0.008, 0.003, 0.003, 0.003, 0.003, 0.004, 0.006]
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** Distance to one shape from a point already in its bone's frame. */
function primDist(pr: Prim, x: number, y: number, z: number): number {
  if (pr.kind === 'palm') {
    // A rounded slab, narrower towards the wrist, the back gently domed across.
    const cy = 0.049
    const t = Math.min(1, Math.max(0, (y - 0.012) / 0.075))
    const bx = 0.0305 + 0.0075 * t
    const zz = z - 0.0042 * (x / 0.038) * (x / 0.038)
    const rr = 0.0085
    const qx = Math.abs(x) - (bx - rr)
    const qy = Math.abs(y - cy) - (0.038 - rr)
    const qz = Math.abs(zz) - (0.0112 - rr)
    const ox = Math.max(qx, 0)
    const oy = Math.max(qy, 0)
    const oz = Math.max(qz, 0)
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - rr
  }
  if (pr.kind === 'ell') {
    let px = x - pr.c[0]
    let py = y - pr.c[1]
    const pz = z - pr.c[2]
    if (pr.turn) {
      const c = Math.cos(pr.turn)
      const s = Math.sin(pr.turn)
      const nx = c * px + s * py
      py = -s * px + c * py
      px = nx
    }
    const ax = px / pr.r[0]
    const ay = py / pr.r[1]
    const az = pz / pr.r[2]
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az)
    const bx = px / (pr.r[0] * pr.r[0])
    const by = py / (pr.r[1] * pr.r[1])
    const bz = pz / (pr.r[2] * pr.r[2])
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz)
    return k1 < 1e-9 ? -Math.min(pr.r[0], pr.r[1], pr.r[2]) : (k0 * (k0 - 1)) / k1
  }
  // A round cone (iq) from (0, y0) to (0, y0 + len), radii r0 to r1, in the bone's frame with z squashed.
  const zz = z / pr.flat
  const py = y - (pr.y0 ?? 0)
  const l = pr.len
  const rr = pr.r0 - pr.r1
  const l2 = l * l
  const a2 = l2 - rr * rr
  const il2 = 1 / l2
  const yy = py * l
  const zl = yy - l2
  const x2 = (x * x + zz * zz) * l2 * l2
  const y2 = yy * yy * l2
  const z2 = zl * zl * l2
  const k = Math.sign(rr) * rr * rr * x2
  if (Math.sign(zl) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - pr.r1
  if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - pr.r0
  return (Math.sqrt((x2 * a2) * il2) + yy * rr) * il2 - pr.r0
}

type Field = {
  ps: Prim[]
  /** Each shape's bone's inverse bind matrix (elements), to take a point into its frame. */
  inv: Float64Array[]
  /** Into the bone's frame and the distance. */
  one: (i: number, x: number, y: number, z: number) => number
  /** The whole field at a point, over the given shapes only. */
  at: (x: number, y: number, z: number, only?: number[]) => number
}

function field(ps: Prim[], boneInv: THREE.Matrix4[]): Field {
  const inv = ps.map((p) => Float64Array.from(boneInv[p.bone].elements))
  const one = (i: number, x: number, y: number, z: number) => {
    const e = inv[i]
    return primDist(ps[i], e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14])
  }
  const all = ps.map((_, i) => i)
  const part = new Float64Array(7)
  const at = (x: number, y: number, z: number, only: number[] = all) => {
    part.fill(1)
    for (const i of only) {
      const d = one(i, x, y, z)
      const q = ps[i].part
      part[q] = part[q] >= 1 ? d : smin(part[q], d, PART_K[q])
    }
    // The palm takes the wrist and the thumb softly; each finger blends into that, never into its neighbour.
    let body = smin(part[0], part[6], 0.012)
    body = smin(body, part[5], 0.006)
    let d = body
    for (let f = 1; f <= 4; f++) if (part[f] < 1) d = Math.min(d, smin(body, part[f], 0.0055))
    return d
  }
  return { ps, inv, one, at }
}

// ------------------------------------------------------------------ the skin's mesh

export type SkinData = {
  position: Float32Array
  normal: Float32Array
  color: Float32Array
  cavity: Float32Array
  skinIndex: Uint16Array
  skinWeight: Float32Array
  index: Uint32Array
  /** Inverse bind matrices of the five tip bones and the nine bending joints, for the shader's nails and creases. */
  tipInv: THREE.Matrix4[]
  jointInv: THREE.Matrix4[]
}

let cached: SkinData | null = null
/** The skin, baked once: normally handed over by fpbake.ts (baked off the main thread), else here on first use. */
const skinData = () => (cached ??= bakeSkin())
export function setSkinData(d: SkinData) {
  cached ??= d
}
export const skinReady = () => cached !== null

/**
 * Meshes the field (surface nets on a 2 mm grid, each vertex then pulled onto the surface) and skins it to the
 * bones. Pure and slow (a tenth of a second and more): fpbake.worker.ts runs it off the main thread.
 */
export function bakeSkin(): SkinData {
  const rig = buildRig()
  applyPose(rig, { curl: [0, 0, 0, 0], thumb: 0, spread: 0 }, FAN)
  rig.root.updateMatrixWorld(true)
  const boneInv = rig.bones.map((b) => b.matrixWorld.clone().invert())
  const ps = prims()
  const F = field(ps, boneInv)

  // Bounds of every shape (a generous box round each bone's segment).
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  ps.forEach((p) => {
    const m = rig.bones[p.bone].matrixWorld
    const pts: [number, number, number][] =
      p.kind === 'cone'
        ? [[0, p.y0 ?? 0, 0], [0, (p.y0 ?? 0) + p.len, 0]]
        : p.kind === 'ell'
          ? [p.c]
          : [[0, 0.01, 0], [0, 0.088, 0]]
    const pad = p.kind === 'cone' ? Math.max(p.r0, p.r1) : p.kind === 'ell' ? Math.max(...p.r) : 0.04
    pts.forEach((q) => {
      v.set(...q).applyMatrix4(m)
      box.expandByPoint(v.clone().addScalar(pad + 0.004))
      box.expandByPoint(v.clone().addScalar(-pad - 0.004))
    })
  })
  const H = 0.002
  const nx = Math.ceil((box.max.x - box.min.x) / H) + 1
  const ny = Math.ceil((box.max.y - box.min.y) / H) + 1
  const nz = Math.ceil((box.max.z - box.min.z) / H) + 1
  const ox = box.min.x
  const oy = box.min.y
  const oz = box.min.z
  // Blocks of the grid, each with the shapes near enough to matter, so a sample only looks at a few.
  const BS = 6
  const bx = Math.ceil(nx / BS)
  const by = Math.ceil(ny / BS)
  const bz = Math.ceil(nz / BS)
  const near: number[][] = []
  const blockR = (BS * H * Math.sqrt(3)) / 2 + 0.016
  for (let k = 0; k < bz; k++)
    for (let j = 0; j < by; j++)
      for (let i = 0; i < bx; i++) {
        const cx = ox + (i + 0.5) * BS * H
        const cy = oy + (j + 0.5) * BS * H
        const cz = oz + (k + 0.5) * BS * H
        const list: number[] = []
        ps.forEach((_, n) => {
          if (F.one(n, cx, cy, cz) < blockR) list.push(n)
        })
        near.push(list)
      }
  const blockOf = (i: number, j: number, k: number) => near[Math.floor(i / BS) + bx * (Math.floor(j / BS) + by * Math.floor(k / BS))]
  const sdf = new Float32Array(nx * ny * nz)
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  // A block wholly inside or outside (its centre further from the surface than its corners) takes the centre's
  // value: only the samples near the surface need to be exact.
  const whole = (BS * H * Math.sqrt(3)) / 2 + 0.005
  const exactB = new Uint8Array(bx * by * bz)
  for (let K = 0; K < bz; K++)
    for (let J = 0; J < by; J++)
      for (let I = 0; I < bx; I++) {
        const list = near[I + bx * (J + by * K)]
        const d0 = list.length ? F.at(ox + (I + 0.5) * BS * H, oy + (J + 0.5) * BS * H, oz + (K + 0.5) * BS * H, list) : 1
        const exact = Math.abs(d0) < whole
        exactB[I + bx * (J + by * K)] = exact ? 1 : 0
        for (let k = K * BS; k < Math.min(nz, K * BS + BS); k++)
          for (let j = J * BS; j < Math.min(ny, J * BS + BS); j++)
            for (let i = I * BS; i < Math.min(nx, I * BS + BS); i++)
              sdf[id(i, j, k)] = exact ? F.at(ox + i * H, oy + j * H, oz + k * H, list) : d0
      }

  // Surface nets: a vertex in every cell the surface passes through, at the mean of its edge crossings.
  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1)
  // Only the blocks the surface can pass through (a block that took its centre's value is 5 mm or more clear of it).
  const nearSurface = (i0: number, i1: number, j0: number, j1: number, k0: number, k1: number, f: (i: number, j: number, k: number) => void) => {
    for (let K = 0; K < bz; K++)
      for (let J = 0; J < by; J++)
        for (let I = 0; I < bx; I++) {
          if (!exactB[I + bx * (J + by * K)]) continue
          for (let k = Math.max(k0, K * BS); k < Math.min(k1, K * BS + BS); k++)
            for (let j = Math.max(j0, J * BS); j < Math.min(j1, J * BS + BS); j++)
              for (let i = Math.max(i0, I * BS); i < Math.min(i1, I * BS + BS); i++) f(i, j, k)
        }
  }
  const cid = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k)
  const pos: number[] = []
  const owner: number[][] = []
  const EDGES = [
    [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
  ]
  const corner = new Float32Array(8)
  nearSurface(0, nx - 1, 0, ny - 1, 0, nz - 1, (i, j, k) => {
        let mask = 0
        for (let c = 0; c < 8; c++) {
          const d = sdf[id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]
          corner[c] = d
          if (d < 0) mask |= 1 << c
        }
        if (mask === 0 || mask === 255) return
        let sx = 0
        let sy = 0
        let sz = 0
        let n = 0
        for (const [a, b] of EDGES) {
          const da = corner[a]
          const db = corner[b]
          if (da < 0 === db < 0) continue
          const t = da / (da - db)
          sx += (a & 1) + t * ((b & 1) - (a & 1))
          sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1))
          sz += ((a >> 2) & 1) + t * (((b >> 2) & 1) - ((a >> 2) & 1))
          n++
        }
        cellVert[cid(i, j, k)] = pos.length / 3
        pos.push(ox + (i + sx / n) * H, oy + (j + sy / n) * H, oz + (k + sz / n) * H)
        owner.push(blockOf(i, j, k))
      })
  // Quads across every grid edge the surface crosses, wound to face out.
  const index: number[] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) index.push(a, c, b, a, d, c)
    else index.push(a, b, c, a, c, d)
  }
  nearSurface(0, nx - 1, 1, ny - 1, 1, nz - 1, (i, j, k) => {
    const inside = sdf[id(i, j, k)] < 0
    if (inside === sdf[id(i + 1, j, k)] < 0) return
    quad(cellVert[cid(i, j - 1, k - 1)], cellVert[cid(i, j, k - 1)], cellVert[cid(i, j, k)], cellVert[cid(i, j - 1, k)], !inside)
  })
  nearSurface(1, nx - 1, 0, ny - 1, 1, nz - 1, (i, j, k) => {
    const inside = sdf[id(i, j, k)] < 0
    if (inside === sdf[id(i, j + 1, k)] < 0) return
    quad(cellVert[cid(i - 1, j, k - 1)], cellVert[cid(i - 1, j, k)], cellVert[cid(i, j, k)], cellVert[cid(i, j, k - 1)], !inside)
  })
  nearSurface(1, nx - 1, 1, ny - 1, 0, nz - 1, (i, j, k) => {
    const inside = sdf[id(i, j, k)] < 0
    if (inside === sdf[id(i, j, k + 1)] < 0) return
    quad(cellVert[cid(i - 1, j - 1, k)], cellVert[cid(i, j - 1, k)], cellVert[cid(i, j, k)], cellVert[cid(i - 1, j, k)], !inside)
  })

  // Pull each vertex onto the surface and take its normal from the field's gradient: smooth everywhere.
  const count = pos.length / 3
  const position = new Float32Array(pos)
  const normal = new Float32Array(count * 3)
  const e = 0.0004
  // The gradient from four samples on a tetrahedron's corners.
  const grad = (x: number, y: number, z: number, list: number[], out: number[]) => {
    const a = F.at(x + e, y - e, z - e, list)
    const b = F.at(x - e, y - e, z + e, list)
    const c = F.at(x - e, y + e, z - e, list)
    const d = F.at(x + e, y + e, z + e, list)
    out[0] = a - b - c + d
    out[1] = -a - b + c + d
    out[2] = -a + b - c + d
    const l = Math.hypot(out[0], out[1], out[2]) || 1
    out[0] /= l
    out[1] /= l
    out[2] /= l
  }
  const g = [0, 0, 0]
  for (let n = 0; n < count; n++) {
    let x = position[n * 3]
    let y = position[n * 3 + 1]
    let z = position[n * 3 + 2]
    const list = owner[n]
    const d = F.at(x, y, z, list)
    grad(x, y, z, list, g)
    x -= d * g[0]
    y -= d * g[1]
    z -= d * g[2]
    grad(x, y, z, list, g)
    position.set([x, y, z], n * 3)
    normal.set(g, n * 3)
  }

  // Skin weights: the nearest bone, shared smoothly with its parent and children across each joint.
  const skinIndex = new Uint16Array(count * 4)
  const skinWeight = new Float32Array(count * 4)
  const color = new Float32Array(count * 3)
  const cavity = new Float32Array(count)
  const bd = new Float64Array(PARENT.length)
  const base = new THREE.Color('#b47d61')
  const palmC = new THREE.Color('#c99682')
  const knuckC = new THREE.Color('#a8664f')
  const tipC = new THREE.Color('#c27f6c')
  const c = new THREE.Color()
  for (let n = 0; n < count; n++) {
    const x = position[n * 3]
    const y = position[n * 3 + 1]
    const z = position[n * 3 + 2]
    bd.fill(Infinity)
    for (const i of owner[n]) {
      const d = F.one(i, x, y, z)
      if (d < bd[ps[i].bone]) bd[ps[i].bone] = d
    }
    let best = 0
    for (let b = 1; b < bd.length; b++) if (bd[b] < bd[best]) best = b
    const cand = [best, ...(PARENT[best] >= 0 ? [PARENT[best]] : []), ...CHILDREN[best]]
    const sig = best === 0 || PARENT[best] === 0 ? 0.0036 : 0.0026
    const w = cand.map((b) => ({ b, w: Math.exp(-(bd[b] - bd[best]) / sig) })).sort((a, b) => b.w - a.w).slice(0, 4)
    const sum = w.reduce((s, q) => s + q.w, 0)
    w.forEach((q, k) => {
      skinIndex[n * 4 + k] = q.b
      skinWeight[n * 4 + k] = q.w / sum
    })
    // Creases and the gaps between fingers: how much of the field closes in just off the surface.
    const nxv = normal[n * 3]
    const nyv = normal[n * 3 + 1]
    const nzv = normal[n * 3 + 2]
    let occ = 0
    for (const s of [0.0025, 0.006, 0.011]) occ += Math.max(0, s - F.at(x + nxv * s, y + nyv * s, z + nzv * s, owner[n])) / s
    cavity[n] = 1 - Math.min(1, occ / 1.6)
    // Tone: a paler, pinker palm, redder knuckles and finger ends, the back of the hand the base.
    c.copy(base)
    const palmSide = Math.max(0, nzv) * THREE.MathUtils.smoothstep(y, -0.035, 0.02)
    c.lerp(palmC, palmSide * 0.75)
    const bi = skinIndex[n * 4]
    const tip = bi >= 1 && bi <= 12 && (bi - 1) % 3 === 2 ? 1 : bi === 15 ? 1 : 0
    c.lerp(tipC, tip * 0.45)
    const knuckle = bd[0] < 0.003 && nzv < -0.3 && y > 0.07 ? 1 : 0
    c.lerp(knuckC, knuckle * 0.35)
    color.set([c.r, c.g, c.b], n * 3)
  }
  const tipBones = [3, 6, 9, 12, 15]
  const jointBones = [2, 3, 5, 6, 8, 9, 11, 12, 15]
  return {
    position,
    normal,
    color,
    cavity,
    skinIndex,
    skinWeight,
    index: new Uint32Array(index),
    tipInv: tipBones.map((b) => boneInv[b]),
    jointInv: jointBones.map((b) => boneInv[b]),
  }
}

let sharedGeo: THREE.BufferGeometry | null = null
function skinGeometry(): THREE.BufferGeometry {
  if (sharedGeo) return sharedGeo
  const d = skinData()
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3))
  g.setAttribute('color', new THREE.BufferAttribute(d.color, 3))
  g.setAttribute('aCav', new THREE.BufferAttribute(d.cavity, 1))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(d.skinIndex, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(d.skinWeight, 4))
  g.setIndex(new THREE.BufferAttribute(d.index, 1))
  sharedGeo = g
  return g
}

// ------------------------------------------------------------------ the sleeve

let sleeveGeo: THREE.BufferGeometry | null = null
/** Where the cuff opens, a little above the wrist's knob. */
const CUFF = -0.03
/** A loose cloth sleeve back along -y from just above the wrist: bunched in rings near the cuff, long soft folds further up, a turned hem. */
function sleeveGeometry(): THREE.BufferGeometry {
  if (sleeveGeo) return sleeveGeo
  const SEG = 44
  const rows: number[] = []
  for (let y = CUFF; y > -0.3; y -= 0.0035) rows.push(y)
  for (let y = -0.3; y > -1.6; y -= 0.04) rows.push(y)
  rows.push(-1.6)
  const pos: number[] = []
  const col: number[] = []
  // The hem: the cloth turns in at the open end, so the cuff has a thickness.
  const lip = [
    { y: CUFF - 0.007, r: -0.0042 },
    { y: CUFF - 0.002, r: -0.0026 },
  ]
  const ringAt = (y: number, dr: number, fold: boolean) => {
    const t = Math.min(1, (CUFF - y) / 0.5)
    const r0 = 0.0345 + 0.027 * Math.sqrt(t) + 0.008 * Math.max(0, (-y - 0.5) / 1.1)
    for (let s = 0; s <= SEG; s++) {
      const a = (s / SEG) * Math.PI * 2
      let d = 0
      if (fold) {
        // Long folds up the arm, and rings of bunched cloth above the cuff that fade out by the elbow.
        d += 0.0016 * Math.sin(3 * a + 7 * y) + 0.0011 * Math.sin(5 * a - 13 * y + 1.3) + 0.0007 * Math.sin(9 * a + 31 * y)
        const bunch = Math.exp(-Math.pow((y - CUFF + 0.085) / 0.08, 2))
        d += bunch * 0.0026 * Math.sin(y * 105 + 0.9 * Math.sin(2 * a + 0.5) + 0.6 * Math.sin(3 * a))
        // The hem's welt, just above the opening.
        d += 0.0014 * Math.exp(-Math.pow((y - CUFF + 0.013) / 0.004, 2))
      }
      const r = r0 + d + dr
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r * (0.8 + 0.06 * t))
      // Darker down in the folds and in the cuff's shadow.
      const shade = Math.min(1, Math.max(0.55, 1 + d * 90 - (dr < 0 ? 0.25 : 0)))
      col.push(shade, shade, shade)
    }
  }
  lip.forEach((l) => ringAt(l.y, l.r, false))
  rows.forEach((y) => ringAt(y, 0, true))
  const rowsN = lip.length + rows.length
  const index: number[] = []
  for (let r = 0; r < rowsN - 1; r++)
    for (let s = 0; s < SEG; s++) {
      const a = r * (SEG + 1) + s
      const b = a + SEG + 1
      index.push(a, a + 1, b, a + 1, b + 1, b)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  sleeveGeo = g
  return g
}

// ------------------------------------------------------------------ the materials

const NOISE = /* glsl */ `
  float fpHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float fpNoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(fpHash(i), fpHash(i + vec3(1,0,0)), f.x), mix(fpHash(i + vec3(0,1,0)), fpHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(fpHash(i + vec3(0,0,1)), fpHash(i + vec3(1,0,1)), f.x), mix(fpHash(i + vec3(0,1,1)), fpHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
`

/**
 * Skin: a standard surface with the light wrapping a little past the shadow's edge in red (the light through
 * skin), pores and blotches in its roughness and tone, darker creases, the nails, and a warm glow from an ember.
 */
function skinMaterial(d: SkinData) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.56, metalness: 0 })
  const uniforms = {
    uTipInv: { value: d.tipInv },
    uJointInv: { value: d.jointInv },
    uTipDim: {
      value: [...FINGERS.map((f) => new THREE.Vector2(f.len[2], f.r * 0.78)), new THREE.Vector2(THUMB.len[2], THUMB.r[3])],
    },
    uGlowPos: { value: new THREE.Vector3() },
    uGlowCol: { value: new THREE.Color(0, 0, 0) },
  }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCav;\nvarying vec3 vBind;\nvarying float vCav;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;\nvCav = aCav;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment)
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uTipInv[5]; uniform mat4 uJointInv[9]; uniform vec2 uTipDim[5];
        uniform vec3 uGlowPos; uniform vec3 uGlowCol;
        varying vec3 vBind; varying float vCav;
        float fpNail; float fpCrease;
        ${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float blot = fpNoise(vBind * 160.0);
        float pore = fpNoise(vBind * 1300.0);
        diffuseColor.rgb *= 0.95 + 0.09 * blot;
        // Creases: the folds at the finger joints on the palm side, fine wrinkles over the middle knuckles.
        fpCrease = 0.0;
        for (int i = 0; i < 9; i++) {
          vec3 q = (uJointInv[i] * vec4(vBind, 1.0)).xyz;
          float line = exp(-(q.y * q.y) / 8.1e-7) * smoothstep(-0.002, 0.004, q.z);
          float wr = exp(-(q.y * q.y) / 1.225e-5) * smoothstep(0.0, -0.005, q.z) * (0.5 + 0.5 * sin(q.y * 2600.0 + q.x * 500.0));
          fpCrease = max(fpCrease, line * 0.7 + wr * (i % 2 == 0 ? 0.35 : 0.12));
        }
        float cav = clamp(vCav, 0.0, 1.0);
        diffuseColor.rgb *= mix(vec3(0.6, 0.47, 0.44), vec3(1.0), cav);
        diffuseColor.rgb *= 1.0 - 0.22 * fpCrease;
        // Nails: on the back of each tip bone, a plate with a paler free edge, a soft cuticle round it.
        fpNail = 0.0;
        for (int i = 0; i < 5; i++) {
          vec3 q = (uTipInv[i] * vec4(vBind, 1.0)).xyz;
          float L = uTipDim[i].x; float r = uTipDim[i].y;
          float side = 1.0 - smoothstep(0.5 * r, 0.64 * r, abs(q.x));
          float back = smoothstep(-0.3 * r, -0.62 * r, q.z);
          float along = smoothstep(L * 0.36, L * 0.44, q.y);
          float nl = side * back * along;
          if (nl > 0.001) {
            float edge = smoothstep(L * 0.9, L * 1.02, q.y);
            vec3 plate = mix(diffuseColor.rgb * vec3(1.12, 0.98, 0.98), vec3(0.88, 0.8, 0.72), edge * 0.7);
            plate *= 0.92 + 0.08 * sin(q.x * 2400.0);
            float rim = nl * (1.0 - nl) * 4.0;
            diffuseColor.rgb = mix(diffuseColor.rgb, plate, nl * 0.8) * (1.0 - 0.2 * rim);
            fpNail = max(fpNail, nl);
          }
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + 0.16 * (pore - 0.5) + 0.06 * (blot - 0.5) + 0.12 * fpCrease - 0.34 * fpNail, 0.18, 1.0);`,
      )
      .replace(
        'vec3 irradiance = dotNL * directLight.color;',
        `vec3 irradiance = dotNL * directLight.color;
        float wrapNL = saturate((dot(geometryNormal, directLight.direction) + 0.5) / 1.5);
        reflectedLight.directDiffuse += vec3(0.62, 0.24, 0.14) * max(wrapNL - dotNL, 0.0) * directLight.color * BRDF_Lambert(material.diffuseContribution);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 toG = uGlowPos + vViewPosition;
        float dG = length(toG);
        float lamG = clamp(dot(normal, toG / max(dG, 1e-4)) * 0.6 + 0.4, 0.0, 1.0);
        outgoingLight += diffuseColor.rgb * uGlowCol * lamG / (1.0 + dG * dG * 2200.0);
        #include <opaque_fragment>`,
      )
  }
  m.customProgramCacheKey = () => 'fphand-skin-1'
  return { m, uniforms }
}

function sleeveMaterial(sleeve: string) {
  const m = new THREE.MeshPhysicalMaterial({
    color: sleeve,
    roughness: 0.93,
    metalness: 0,
    sheen: 0.55,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(sleeve).lerp(new THREE.Color('#9aa3b5'), 0.35),
    vertexColors: true,
    side: THREE.DoubleSide,
  })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCloth;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // A fine weave and a little unevenness in the dye; dark inside the sleeve.
        float weave = 0.5 + 0.5 * sin(vCloth.y * 4200.0) * sin(atan(vCloth.x, vCloth.z) * 260.0);
        diffuseColor.rgb *= (0.93 + 0.07 * weave) * (0.94 + 0.1 * fpNoise(vCloth * 60.0));
        if (!gl_FrontFacing) diffuseColor.rgb *= 0.28;`,
      )
  }
  m.customProgramCacheKey = () => 'fphand-sleeve-1'
  return m
}

// ------------------------------------------------------------------ the hand

/** `side` mirrors the hand; `sleeve` is the colour of the cuff. */
export function buildHand(side: 'right' | 'left', sleeve = '#1c212b'): Hand {
  const data = skinData()
  const group = new THREE.Group()
  const rig = buildRig()
  group.add(rig.root)
  // Bind in the pose the skin was built in, then take up the rest pose.
  applyPose(rig, { curl: [0, 0, 0, 0], thumb: 0, spread: 0 }, FAN)
  group.updateMatrixWorld(true)
  const { m: skinMat, uniforms } = skinMaterial(data)
  const skin = new THREE.SkinnedMesh(skinGeometry(), skinMat)
  group.add(skin)
  skin.bind(new THREE.Skeleton(rig.bones))
  const cloth = sleeveMaterial(sleeve)
  const sleeveMesh = new THREE.Mesh(sleeveGeometry(), cloth)
  group.add(sleeveMesh)
  group.scale.x = side === 'left' ? -1 : 1
  applyPose(rig, RELAX)

  group.traverse((c) => {
    const mesh = c as THREE.Mesh
    if (mesh.isMesh) {
      mesh.renderOrder = 1000
      ;(mesh.material as THREE.Material).transparent = true
    }
    c.frustumCulled = false
  })
  // Clears the depth buffer just before the hand is drawn, so the room never cuts into it. In the transparent pass (the hand and what it holds are transparent-flagged too), after every transparent surface of the room, which would otherwise paint over the held item once the depth is gone.
  const clearGeo = new THREE.PlaneGeometry(0.001, 0.001)
  const clearMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, transparent: true })
  const clear = new THREE.Mesh(clearGeo, clearMat)
  clear.renderOrder = 999
  clear.frustumCulled = false
  clear.onBeforeRender = (r) => r.clearDepth()
  group.add(clear)

  return {
    group,
    pose: (p) => applyPose(rig, p),
    glow(at, color) {
      if (!at || !color) {
        uniforms.uGlowCol.value.setRGB(0, 0, 0)
        return
      }
      uniforms.uGlowPos.value.copy(at)
      uniforms.uGlowCol.value.copy(color)
    },
    dispose() {
      // The skin's and the sleeve's geometry are shared by both hands and kept for the next time (three uploads them again).
      skinGeometry().dispose()
      sleeveGeometry().dispose()
      clearGeo.dispose()
      ;[skinMat, cloth, clearMat].forEach((m) => m.dispose())
      skin.skeleton.dispose()
    },
  }
}
