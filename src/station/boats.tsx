import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useHub } from '../hub/client'
import { HOUSE } from './layout'
import { SKY } from './sky'
import { coastMaterial } from './coastland'
import { seaRough, swellAt, TRAIL, TRAIL_AGES, WAKES } from './wakes'

/**
 * Life on the water below the house: a motor yacht and two sailboats
 * cruising, a speedboat, two jet skis weaving about closer in, and a
 * container ship crossing far out on the horizon. Each runs its own long
 * loop, so they're never in the same place twice in a few minutes.
 *
 * Their wakes are drawn by the sea itself (outside.tsx reads WAKES): a
 * churned white trail and the V of the bow waves spreading behind each,
 * longer and wider the faster it goes. After dark they show navigation
 * lights — red to port, green to starboard, white on the mast — and the
 * yacht's cabins glow; the sea carries those lights' reflections too.
 * Every hull rides the sea's swell (wakes.ts): it heaves, pitches and rolls
 * with the waves under it, the small boats most.
 *
 * After dark the traffic thins a little: the jet skis are put away, so about
 * 70% of the day's boats are out, each a moving dot of light.
 */

type Kind = 'yacht' | 'sail' | 'speed' | 'jetski' | 'ship'
type Route = { kind: Kind; cx: number; cz: number; rx: number; rz: number; speed: number; phase: number; weave?: number; color?: string; dayOnly?: boolean }

// Most of the traffic is well offshore, past the bay's mouth (coastland.ts
// BAY), where it reads small against the far headland; only the jet skis and
// one speedboat come in close. Every route stays clear of the shore.
const ROUTES: Route[] = [
  { kind: 'yacht', cx: -60, cz: -1240, rx: 560, rz: 160, speed: 6, phase: 0.6 },
  { kind: 'sail', cx: 300, cz: -1020, rx: 300, rz: 110, speed: 3.2, phase: 2.2 },
  { kind: 'sail', cx: -380, cz: -1480, rx: 340, rz: 140, speed: 3.8, phase: 4.1 },
  { kind: 'speed', cx: 40, cz: -560, rx: 300, rz: 110, speed: 13, phase: 1.3, color: '#1d3b6e' },
  { kind: 'jetski', cx: -50, cz: -175, rx: 140, rz: 55, speed: 13, phase: 0.2, weave: 12, color: '#f2c230', dayOnly: true },
  { kind: 'jetski', cx: 95, cz: -240, rx: 115, rz: 70, speed: 15.5, phase: 3.0, weave: 9, color: '#2e7fd8', dayOnly: true },
  { kind: 'ship', cx: 0, cz: -2020, rx: 1500, rz: 40, speed: 7, phase: 2.5 },
]

const DIMS: Record<Kind, { L: number; B: number; f: number }> = {
  yacht: { L: 26, B: 6.2, f: 2.1 },
  sail: { L: 12, B: 3.6, f: 1.1 },
  speed: { L: 9, B: 2.8, f: 1.0 },
  jetski: { L: 3.2, B: 1.2, f: 0.55 },
  ship: { L: 180, B: 28, f: 13 },
}

/** A hull seen from above, square at the stern and pointed at the bow (bow is +X). */
function hull(L: number, B: number, f: number) {
  const s = new THREE.Shape()
  const h = B / 2
  s.moveTo(-L / 2, -h * 0.9)
  s.lineTo(L * 0.12, -h)
  s.quadraticCurveTo(L * 0.42, -h * 0.85, L / 2, 0)
  s.quadraticCurveTo(L * 0.42, h * 0.85, L * 0.12, h)
  s.lineTo(-L / 2, h * 0.9)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: f, bevelEnabled: true, bevelThickness: f * 0.15, bevelSize: B * 0.05, bevelSegments: 2, curveSegments: 10 })
  g.rotateX(-Math.PI / 2)
  g.translate(0, -f * 0.35, 0)
  return g
}

function boxAt(w: number, h: number, d: number, x: number, y: number, z = 0) {
  return new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)
}

function sail(points: [number, number, number][]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3))
  g.computeVertexNormals()
  return g
}

type Part = { geo: THREE.BufferGeometry; mat: THREE.Material }
type Light = { at: [number, number, number]; color: string }

function useMats() {
  return useMemo(
    () => ({
      // Hazed with distance exactly like the far rocks (coastland.ts coastMaterial), and a little muted.
      white: coastMaterial(new THREE.MeshStandardMaterial({ color: '#d9dcdf', roughness: 0.38, metalness: 0.05 })),
      glass: coastMaterial(new THREE.MeshStandardMaterial({ color: '#0b1118', roughness: 0.08, metalness: 0.6, emissive: new THREE.Color('#ffb466'), emissiveIntensity: 0 })),
      dark: coastMaterial(new THREE.MeshStandardMaterial({ color: '#15181d', roughness: 0.6 })),
      teak: coastMaterial(new THREE.MeshStandardMaterial({ color: '#7a5f44', roughness: 0.7 })),
      sailcloth: coastMaterial(new THREE.MeshStandardMaterial({ color: '#e4e2da', roughness: 0.8, side: THREE.DoubleSide })),
      mast: coastMaterial(new THREE.MeshStandardMaterial({ color: '#b9bec6', roughness: 0.35, metalness: 0.7 })),
      rust: coastMaterial(new THREE.MeshStandardMaterial({ color: '#43221c', roughness: 0.75 })),
      boxes: ['#843129', '#25496b', '#335e3e', '#9c7a35', '#585c62'].map((c) => coastMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }))),
    }),
    [],
  )
}

function build(r: Route, m: ReturnType<typeof useMats>): { parts: Part[]; lights: Light[] } {
  const { L, B, f } = DIMS[r.kind]
  const tint = r.color ? coastMaterial(new THREE.MeshStandardMaterial({ color: r.color, roughness: 0.35 })) : m.white
  switch (r.kind) {
    case 'yacht':
      return {
        parts: [
          { geo: hull(L, B, f), mat: m.white },
          { geo: boxAt(L * 0.5, 1.5, B * 0.78, -1.5, f * 0.65), mat: m.white },
          { geo: boxAt(L * 0.5 + 0.1, 0.7, B * 0.78 + 0.1, -1.5, f * 0.65 + 0.45), mat: m.glass },
          { geo: boxAt(L * 0.3, 1.2, B * 0.6, -3, f * 0.65 + 1.5), mat: m.white },
          { geo: boxAt(L * 0.3 + 0.1, 0.55, B * 0.6 + 0.1, -3, f * 0.65 + 1.85), mat: m.glass },
          { geo: boxAt(1.2, 1.6, B * 0.5, -6.5, f * 0.65 + 2.7), mat: m.dark },
          { geo: boxAt(L * 0.25, 0.2, B * 0.8, -L * 0.36, f * 0.62), mat: m.teak },
        ],
        lights: [
          { at: [L * 0.32, f * 0.7, -B * 0.45], color: '#ff3b30' },
          { at: [L * 0.32, f * 0.7, B * 0.45], color: '#2bd96b' },
          { at: [-6.5, f * 0.65 + 4.5, 0], color: '#ffffff' },
        ],
      }
    case 'sail': {
      const top = 15
      return {
        parts: [
          { geo: hull(L, B, f), mat: m.white },
          { geo: boxAt(L * 0.35, 0.7, B * 0.6, -0.5, f * 0.6), mat: m.white },
          { geo: new THREE.CylinderGeometry(0.08, 0.1, top, 6).translate(0.8, top / 2 + f * 0.6, 0), mat: m.mast },
          { geo: sail([[0.75, f + 1.4, 0], [0.75, top, 0], [-4.6, f + 1.4, 0]]), mat: m.sailcloth },
          { geo: sail([[0.9, top - 1, 0], [L * 0.47, f + 0.8, 0], [0.9, f + 1.2, 0]]), mat: m.sailcloth },
        ],
        lights: [
          { at: [L * 0.4, f, -B * 0.4], color: '#ff3b30' },
          { at: [L * 0.4, f, B * 0.4], color: '#2bd96b' },
          { at: [0.8, top + f * 0.6, 0], color: '#ffffff' },
        ],
      }
    }
    case 'speed':
      return {
        parts: [
          { geo: hull(L, B, f), mat: tint },
          { geo: boxAt(1.4, 0.9, B * 0.6, -0.5, f * 0.6), mat: m.white },
          { geo: boxAt(0.15, 0.55, B * 0.62, 0.3, f * 0.6 + 0.9), mat: m.glass },
          { geo: boxAt(2.2, 0.5, B * 0.75, -L * 0.33, f * 0.6), mat: m.white },
        ],
        lights: [
          { at: [L * 0.38, f * 0.8, -B * 0.4], color: '#ff3b30' },
          { at: [L * 0.38, f * 0.8, B * 0.4], color: '#2bd96b' },
          { at: [-L * 0.45, f + 1.2, 0], color: '#ffffff' },
        ],
      }
    case 'jetski':
      return {
        parts: [
          { geo: hull(L, B, f), mat: tint },
          { geo: boxAt(1.1, 0.3, 0.5, -0.4, f * 0.6), mat: m.dark },
          { geo: new THREE.CapsuleGeometry(0.22, 0.6, 3, 8).translate(-0.5, f * 0.6 + 0.75, 0), mat: m.dark },
        ],
        lights: [{ at: [0.6, f + 0.6, 0], color: '#ffffff' }],
      }
    case 'ship': {
      const parts: Part[] = [
        { geo: hull(L, B, f), mat: m.rust },
        { geo: boxAt(14, 16, B * 0.9, -L * 0.42, f * 0.65), mat: m.white },
      ]
      for (let i = 0; i < 9; i++) {
        const h = 5 + ((i * 7) % 4) * 2.6
        parts.push({ geo: boxAt(14, h, B * 0.85, -L * 0.28 + i * 15, f * 0.65), mat: m.boxes[i % m.boxes.length] })
      }
      return {
        parts,
        lights: [
          { at: [-L * 0.42, f + 18, 0], color: '#ffffff' },
          { at: [L * 0.45, f + 6, 0], color: '#ffffff' },
          { at: [-L * 0.42, f + 10, -B * 0.5], color: '#ff3b30' },
        ],
      }
    }
  }
}

function at(r: Route, t: number): [number, number] {
  const circ = 2 * Math.PI * Math.sqrt((r.rx * r.rx + r.rz * r.rz) / 2)
  const th = r.phase + (t * r.speed * 2 * Math.PI) / circ
  // Weaving jet skis swing across their own line.
  const w = r.weave ? r.weave * Math.sin(t * 0.55 + r.phase * 3) : 0
  const vx = -r.rx * Math.sin(th)
  const vz = r.rz * Math.cos(th)
  const n = Math.hypot(vx, vz) || 1
  return [r.cx + r.rx * Math.cos(th) - (vz / n) * w, r.cz + r.rz * Math.sin(th) + (vx / n) * w]
}

function where(r: Route, t: number, out: { x: number; z: number; heading: number }) {
  const [x, z] = at(r, t)
  const [x2, z2] = at(r, t + 0.25)
  out.x = x
  out.z = z
  out.heading = Math.atan2(z2 - z, x2 - x)
  return out
}

export function Boats() {
  const m = useMats()
  const boats = useMemo(() => ROUTES.map((r) => ({ r, ...build(r, m) })), [m])
  const groups = useRef<(THREE.Group | null)[]>([])
  const lightGeo = useMemo(() => {
    const n = boats.reduce((a, b) => a + b.lights.length, 0)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(boats.flatMap((b) => b.lights.flatMap((l) => new THREE.Color(l.color).multiplyScalar(1.1).toArray())), 3))
    return g
  }, [boats])
  const lightMat = useMemo(() => new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, opacity: 0 }), [])
  const tmp = useMemo(() => ({ p: { x: 0, z: 0, heading: 0 }, v: new THREE.Vector3(), q: [0, 0] as [number, number] }), [])

  useFrame((st) => {
    const still = useHub.getState().prefs.reducedMotion
    const t = still ? 0 : st.clock.elapsedTime
    // Lights on from dusk: the sky's exposure climbs as the sun goes down.
    const dusk = Math.min(1, Math.max(0, (SKY.uExposure.value - 1.6) / 5))
    m.glass.emissiveIntensity = dusk * 1.6
    lightMat.opacity = dusk
    const pos = lightGeo.attributes.position as THREE.BufferAttribute
    const rough = seaRough(SKY.uWind.value.length(), SKY.uRain.value)
    let li = 0
    boats.forEach((b, i) => {
      const g = groups.current[i]
      const p = where(b.r, t, tmp.p)
      const D = DIMS[b.r.kind]
      const away = !!b.r.dayOnly && dusk > 0.6
      if (g) {
        g.visible = !away
        // Ride the swell: height under the hull, and its slope fore and aft and side to side.
        const fx = Math.cos(p.heading)
        const fz = Math.sin(p.heading)
        const big = b.r.kind === 'ship' ? 0.3 : b.r.kind === 'yacht' ? 0.6 : 1
        const draft = D.f * 0.35
        const h = (u: number, v: number) => swellAt(p.x + fx * u - fz * v, p.z + fz * u + fx * v, t, rough)
        const heave = Math.max(-draft * 0.6, Math.min(draft * 0.45, h(0, 0) * 0.3 * big))
        const pitch = Math.atan2(h(D.L / 2, 0) - h(-D.L / 2, 0), D.L) * (1.4 + big)
        const roll = Math.atan2(h(0, -D.B / 2) - h(0, D.B / 2), D.B) * (1.4 + big)
        const chop = b.r.kind === 'ship' ? 0.3 : 1
        g.position.set(p.x, HOUSE.sea + heave + Math.sin(t * 1.3 + i) * 0.09 * chop, p.z)
        g.rotation.set(
          roll + Math.sin(t * 0.8 + i * 2) * 0.035 * chop + (b.r.kind === 'sail' ? 0.14 : 0),
          -p.heading,
          pitch + Math.sin(t * 0.95 + i) * 0.025 * chop + (b.r.kind === 'jetski' || b.r.kind === 'speed' ? 0.05 : 0),
          'YXZ',
        )
        g.updateMatrixWorld()
        for (const l of b.lights) {
          tmp.v.set(...l.at).applyMatrix4(g.matrixWorld)
          pos.setXYZ(li, tmp.v.x, away ? -1e5 : tmp.v.y, tmp.v.z)
          if (li < 16) {
            WAKES.uBoatLights.value[li].set(tmp.v.x, tmp.v.y, tmp.v.z, away ? 0 : 1)
            WAKES.uBoatLightCol.value[li].set(l.color).multiplyScalar(dusk * 1.5)
          }
          li++
        }
      }
      WAKES.uBoats.value[i].set(p.x, p.z, p.heading, still ? 0 : b.r.speed)
      WAKES.uBoatDim.value[i].set(D.L, D.B, b.r.kind === 'jetski' ? 1 : 0, away ? 0 : 1)
      // The wake: where this hull actually was over the last seconds (its route is a function of time),
      // so the water it churned stays put in the world and a turn leaves the old curve behind.
      let behind = 0
      let px = p.x
      let pz = p.z
      let cx = 0
      let cz = 0
      for (let j = 0; j < TRAIL; j++) {
        const [x, z] = j === 0 ? [p.x, p.z] : at(b.r, t - TRAIL_AGES[j])
        behind += Math.hypot(x - px, z - pz)
        px = x
        pz = z
        cx += x / TRAIL
        cz += z / TRAIL
        WAKES.uTrail.value[i * TRAIL + j].set(x, z, behind, TRAIL_AGES[j])
      }
      let rad = 0
      for (let j = 0; j < TRAIL; j++) {
        const v = WAKES.uTrail.value[i * TRAIL + j]
        rad = Math.max(rad, Math.hypot(v.x - cx, v.y - cz) + v.z * 0.354)
      }
      WAKES.uTrailBox.value[i].set(cx, cz, rad + D.B * 2 + 6, still || away ? 0 : 1)
    })
    pos.needsUpdate = true
  })

  return (
    <group>
      {boats.map((b, i) => (
        <group key={i} ref={(g) => void (groups.current[i] = g)}>
          {b.parts.map((p, k) => (
            <mesh key={k} geometry={p.geo} material={p.mat} />
          ))}
        </group>
      ))}
      <points geometry={lightGeo} material={lightMat} frustumCulled={false} />
    </group>
  )
}
