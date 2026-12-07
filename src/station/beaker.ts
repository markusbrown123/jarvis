import * as THREE from 'three'

/**
 * The Illadelph-style beaker (the reference sheet's s-l1200): a flat-bottomed cone with a white web
 * perc disc on its floor, a straight neck with a blue label band, a frosted white lip, and a blue
 * downstem and bowl angled in through the shoulder. One model for both places it appears: standing on
 * its side table (bongspot.tsx, `hand` false) and held to the lips (balcony.tsx HandProps, `hand` true).
 * Real size: 0.452 m tall, origin at the centre of its base.
 *
 * The glass is drawn in layers so the water and bubbles always sit inside it: the far wall, then the
 * water, the bubbles and the downstem, then the near wall. The bubbles only exist in the water: they
 * rise from the downstem's slits to the surface and are kept inside the cone at every height.
 */

export const BEAKER_H = 0.452
/** Cone and neck profile, base to lip: [radius, height] in metres. */
const PROFILE: [number, number][] = [
  [0, 0],
  [0.08, 0],
  [0.086, 0.004],
  [0.085, 0.012],
  [0.032, 0.168],
  [0.027, 0.19],
  [0.026, 0.4],
  [0.029, 0.43],
  [0.036, 0.448],
  [0.037, BEAKER_H],
]
/** Inside radius of the glass at height y (the cone and the neck). */
export function innerRadius(y: number) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r1, y1] = PROFILE[i]
    const [r0, y0] = PROFILE[i - 1]
    if (y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0) - 0.004
  }
  return PROFILE[PROFILE.length - 1][0] - 0.004
}

const WATER_TOP = 0.072
/** Where the downstem goes in through the shoulder, where it ends under the water, and the bowl on top. */
const JOINT = new THREE.Vector3(innerRadius(0.112) + 0.004, 0.112, 0)
const STEM_END = new THREE.Vector3(0.012, 0.03, 0)
const BOWL = JOINT.clone().add(new THREE.Vector3(0.46, 0.89, 0).normalize().multiplyScalar(0.05))
const N_BUBBLES = 16

export type Beaker = {
  group: THREE.Group
  /** The bowl's mouth in the beaker's frame, where the lighter's flame goes. */
  bowl: THREE.Vector3
  /** `pull` 0..1 through a draw (0 or 1: still); `time` in seconds. */
  update: (pull: number, time: number) => void
  dispose: () => void
}

function tube(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seg = 14) {
  const d = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1, true).translate(0, d.length() / 2, 0)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  return g.translate(a.x, a.y, a.z)
}

function webTexture() {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  if (!g) return null
  g.clearRect(0, 0, 256, 256)
  g.strokeStyle = 'rgba(255,255,255,0.95)'
  g.lineWidth = 3
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    g.beginPath()
    g.moveTo(128, 128)
    g.lineTo(128 + Math.cos(a) * 122, 128 + Math.sin(a) * 122)
    g.stroke()
  }
  for (const r of [30, 55, 80, 104, 122]) {
    g.beginPath()
    g.arc(128, 128, r, 0, Math.PI * 2)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function buildBeaker(hand: boolean): Beaker {
  const mats: THREE.Material[] = []
  const geos: THREE.BufferGeometry[] = []
  const M = <T extends THREE.Material>(m: T) => (mats.push(m), m)
  const G = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g)
  // Held, it is drawn after the hand's depth clear like everything in hand (transparent pass), so it sorts against the fingers but never the room.
  const base = hand ? 1003 : 1
  const glassProps = { color: '#eef6f8', roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.4, transparent: true, depthWrite: false }
  const glassBack = M(new THREE.MeshPhysicalMaterial({ ...glassProps, opacity: 0.16, side: THREE.BackSide }))
  const glassFront = M(new THREE.MeshPhysicalMaterial({ ...glassProps, opacity: 0.2, side: THREE.FrontSide }))
  const blue = M(new THREE.MeshPhysicalMaterial({ color: '#1846b8', roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.88, envMapIntensity: 1.6 }))
  const frost = M(new THREE.MeshPhysicalMaterial({ color: '#f4f6f8', roughness: 0.55, transparent: true, opacity: 0.92 }))
  const water = M(new THREE.MeshPhysicalMaterial({ color: '#a9d4dc', roughness: 0.04, transparent: true, opacity: 0.32, depthWrite: false, envMapIntensity: 1.4 }))
  const bubbleM = M(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.4, depthWrite: false, envMapIntensity: 2.6 }))
  const web = webTexture()
  const webM = M(new THREE.MeshBasicMaterial({ map: web, color: '#ffffff', transparent: true, opacity: web ? 0.9 : 0, depthWrite: false }))
  const herbM = M(new THREE.MeshStandardMaterial({ color: '#56632f', roughness: 0.95 }))

  const group = new THREE.Group()
  const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
    const mesh = new THREE.Mesh(G(g), m)
    mesh.renderOrder = base + order
    if (hand) mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  }

  const outer = new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 48)
  // The far wall first, then everything inside the glass, then the near wall.
  add(outer, glassBack, 0)
  // A second, inner skin a few millimetres in: the glass's thickness shows along every edge.
  const inner = new THREE.LatheGeometry(PROFILE.slice(1, -1).map(([r, y]) => new THREE.Vector2(Math.max(0.001, r - 0.0035), y + 0.004)), 48)
  add(inner, glassBack, 0)
  add(new THREE.CircleGeometry(0.05, 48).rotateX(-Math.PI / 2).translate(0, 0.0062, 0), webM, 1)
  const waterPts = [new THREE.Vector2(0, 0.006)]
  for (let y = 0.006; y <= WATER_TOP + 1e-6; y += 0.011) waterPts.push(new THREE.Vector2(innerRadius(y), y))
  waterPts.push(new THREE.Vector2(innerRadius(WATER_TOP), WATER_TOP), new THREE.Vector2(0, WATER_TOP))
  const waterMesh = add(new THREE.LatheGeometry(waterPts, 40), water, 2)
  const bubbleGeo = G(new THREE.SphereGeometry(1, 10, 8))
  const bubbles = Array.from({ length: N_BUBBLES }, (_, i) => {
    const m = new THREE.Mesh(bubbleGeo, bubbleM)
    m.renderOrder = base + 3
    m.userData = { phase: (i * 0.618) % 1, size: 0.0018 + ((i * 0.37) % 1) * 0.0026, a: i * 2.4 }
    m.visible = false
    if (hand) m.frustumCulled = false
    group.add(m)
    return m
  })
  // Downstem (inside), its blue joint at the shoulder, and the bowl outside.
  add(tube(JOINT, STEM_END, 0.0075, 0.0068), glassFront, 4)
  add(tube(JOINT, BOWL, 0.0105, 0.0095, 16), blue, 4)
  const bowlGeo = new THREE.LatheGeometry([new THREE.Vector2(0.007, 0), new THREE.Vector2(0.016, 0.012), new THREE.Vector2(0.02, 0.024), new THREE.Vector2(0.019, 0.028)], 24)
  bowlGeo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), BOWL.clone().sub(JOINT).normalize()))
  bowlGeo.translate(BOWL.x, BOWL.y, BOWL.z)
  add(bowlGeo, blue, 4)
  const herb = add(new THREE.SphereGeometry(0.0145, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), herbM, 4)
  herb.scale.set(1, 0.4, 1)
  herb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), BOWL.clone().sub(JOINT).normalize())
  herb.position.copy(BOWL).add(BOWL.clone().sub(JOINT).normalize().multiplyScalar(0.022))
  // The neck's blue label band, a thin pinch ring above it, and the frosted white lip.
  const band = (y: number, h: number, r: number, m: THREE.Material) => add(new THREE.CylinderGeometry(r, r, h, 40, 1, true).translate(0, y, 0), m, 5)
  band(0.3, 0.07, 0.0268, blue)
  band(0.205, 0.004, 0.0268, blue)
  add(new THREE.TorusGeometry(0.036, 0.0035, 10, 40).rotateX(Math.PI / 2).translate(0, BEAKER_H - 0.003, 0), frost, 5)
  add(outer.clone(), glassFront, 6)
  // Ice pinches in the neck.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    const nub = add(new THREE.SphereGeometry(0.0055, 8, 6), glassFront, 6)
    nub.position.set(Math.cos(a) * 0.021, 0.245, Math.sin(a) * 0.021)
  }

  const bowl = BOWL.clone().add(BOWL.clone().sub(JOINT).normalize().multiplyScalar(0.03))
  const tmp = new THREE.Vector3()
  return {
    group,
    bowl,
    update(pull, time) {
      const on = pull > 0.01 && pull < 0.99
      // The surface heaves a little while it bubbles.
      waterMesh.scale.y = on ? 1 + 0.04 * Math.sin(time * 23) : 1
      bubbles.forEach((b) => {
        b.visible = on
        if (!on) return
        const { phase, size, a } = b.userData as { phase: number; size: number; a: number }
        const u = (time * 1.9 + phase) % 1
        // From the stem's end up to just under the surface, wobbling, never through the glass.
        tmp.lerpVectors(STEM_END, new THREE.Vector3(0, WATER_TOP - 0.004, 0), u)
        const wob = 0.004 + 0.02 * u
        tmp.x += Math.cos(a + time * 7) * wob
        tmp.z += Math.sin(a + time * 6) * wob
        const lim = innerRadius(tmp.y) - size - 0.002
        const r = Math.hypot(tmp.x, tmp.z)
        if (r > lim) tmp.multiplyScalar(lim / r).setY(tmp.y / (lim / r))
        b.position.copy(tmp)
        b.scale.setScalar(size * (0.7 + 0.6 * u))
      })
    },
    dispose() {
      geos.forEach((g) => g.dispose())
      mats.forEach((m) => m.dispose())
      web?.dispose()
    },
  }
}
