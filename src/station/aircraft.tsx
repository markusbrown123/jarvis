import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useHub } from '../hub/client'
import { glowDot } from './coastland'
import { HOUSE } from './layout'
import { SKY } from './sky'
import { useStation } from './stationStore'

/**
 * Far out over the sea after dark: aircraft, each drawn as its real set of
 * lights and nothing else, so they read as what they are across the bay.
 *
 *  - a jumbo (a 747: 64 m across, four engines' worth of airliner) high up, slow, crossing
 *  - a jumbo coming down to land, its two white landing lights burning
 *  - a small twin cargo plane low and fast over the water, 15 m across, dim lights, one strobe
 *  - now and then a helicopter working the coast
 *
 * Every one carries a red light on the left wingtip, a green one on the right
 * wingtip and a white one at the tail, all steady; white strobes that flash
 * twice at the wingtips and a red beacon that pulses on the body. The lights
 * are placed from the plane's real size and heading, so a jumbo's red and green
 * are far apart and a small plane's are close together. Added light, never a
 * dark dot against the dusk. One new flight about every forty seconds, never
 * more than three in the sky, none while Focus has the room hidden or in
 * reduced motion.
 */

type Kind = 'jet' | 'land' | 'cargo' | 'heli'
type Flight = { kind: Kind; t0: number; dur: number; a0: number; dir: number; R: number; w: number; alt0: number; alt1: number; strobe: number; phase: number }
type Lamp = 'red' | 'green' | 'tail' | 'strobe' | 'beacon' | 'land'
/** One light: metres right of, ahead of and above the aircraft's middle. */
type Fit = [Lamp, number, number, number]

const JUMBO: Fit[] = [
  ['red', -32, -14, 2],
  ['green', 32, -14, 2],
  ['tail', 0, -34, 12],
  ['strobe', -33, -15, 2],
  ['strobe', 33, -15, 2],
  ['beacon', 0, 2, 7],
  ['land', -9, 6, -1],
  ['land', 9, 6, -1],
]
const CARGO: Fit[] = [
  ['red', -7.5, -0.5, 0.6],
  ['green', 7.5, -0.5, 0.6],
  ['tail', 0, -5.5, 1.5],
  ['strobe', 0, -6, 2.6],
]
const HELI: Fit[] = [
  ['red', -1.2, 0, 0],
  ['green', 1.2, 0, 0],
  ['strobe', 0, -4, 1.5],
  ['beacon', 0, 0, 1.4],
]
const FITS: Record<Kind, Fit[]> = { jet: JUMBO, land: JUMBO, cargo: CARGO, heli: HELI }

const SLOTS = 3
const PER = 8
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function launch(T: number, kind: Kind, progress = 0): Flight {
  const heli = kind === 'heli'
  const cargo = kind === 'cargo'
  const R = heli ? rand(900, 1200) : cargo ? rand(520, 760) : rand(1300, 1700)
  const speed = heli ? rand(20, 28) : cargo ? rand(62, 78) : rand(48, 62)
  const sweep = heli ? 2.0 : 2.4
  const dur = (sweep * R) / speed
  const dir = Math.random() < 0.5 ? -1 : 1
  const alt0 = heli ? rand(90, 170) : cargo ? rand(55, 95) : kind === 'land' ? rand(300, 420) : rand(230, 380)
  const alt1 = heli ? alt0 + rand(-30, 30) : cargo ? alt0 + rand(-12, 12) : kind === 'land' ? rand(70, 110) : alt0 + rand(-25, 25)
  return { kind, t0: T - progress * dur, dur, a0: (-dir * sweep) / 2, dir, R, w: (dir * sweep) / dur, alt0, alt1, strobe: heli ? 0.9 : rand(0.8, 1.0), phase: Math.random() }
}

export function Aircraft() {
  const points = useRef<THREE.Points>(null)
  const state = useRef<{ flights: (Flight | null)[]; next: number }>({ flights: Array(SLOTS).fill(null), next: -1 })
  const rig = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SLOTS * PER * 3).fill(-1e5), 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(SLOTS * PER * 3), 3))
    // Additive: a light only ever adds to the sky, an unlit point is nothing at all.
    const m = new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, map: glowDot(), toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })
    return { g, m }
  }, [])

  useFrame(({ clock }) => {
    const pts = points.current
    if (!pts) return
    // The lights come on as it gets dark, as the coast's do.
    const dusk = Math.min(1, Math.max(0, (SKY.uExposure.value - 1.5) / 4))
    const still = useHub.getState().prefs.reducedMotion
    pts.visible = dusk > 0 && !still && !useStation.getState().focus
    if (!pts.visible) return
    rig.m.opacity = dusk
    const T = clock.elapsedTime
    const st = state.current
    st.flights.forEach((f, i) => {
      if (f && T > f.t0 + f.dur) st.flights[i] = null
    })
    if (st.next < 0) {
      // A jumbo is already part-way across when the lights come on, and the little cargo plane follows soon.
      st.flights[0] = launch(T, 'jet', 0.25)
      st.next = T + rand(12, 20)
      st.flights[1] = launch(T, 'cargo', 0.1)
    } else if (T >= st.next) {
      const slot = st.flights.indexOf(null)
      if (slot >= 0) {
        const r = Math.random()
        st.flights[slot] = launch(T, r < 0.3 ? 'jet' : r < 0.55 ? 'land' : r < 0.85 ? 'cargo' : 'heli')
        st.next = T + rand(30, 50)
      } else st.next = T + 10
    }
    const p = rig.g.attributes.position as THREE.BufferAttribute
    const c = rig.g.attributes.color as THREE.BufferAttribute
    st.flights.forEach((f, i) => {
      for (let k = 0; k < PER; k++) {
        const n = i * PER + k
        const fit = f ? FITS[f.kind][k] : undefined
        if (!f || !fit) {
          p.setXYZ(n, 0, -1e5, 0)
          c.setXYZ(n, 0, 0, 0)
          continue
        }
        const u = (T - f.t0) / f.dur
        const a = f.a0 + f.w * (T - f.t0)
        const y = HOUSE.sea + f.alt0 + (f.alt1 - f.alt0) * u
        // Along its heading (the tangent of its arc) and to its right.
        const s = Math.sign(f.w)
        const fx = s * Math.cos(a)
        const fz = s * Math.sin(a)
        const [lamp, r, ahead, up] = fit
        p.setXYZ(n, f.R * Math.sin(a) + -fz * r + fx * ahead, y + up, -f.R * Math.cos(a) + fx * r + fz * ahead)
        // In and out of sight gently; a landing sinks out of view toward its end.
        const env = smooth(0, 0.08, u) * (1 - smooth(f.kind === 'land' ? 0.8 : 0.92, 1, u))
        const dim = f.kind === 'cargo' ? 0.7 : 1
        // The strobes flash twice in a quick pair; the beacon pulses once a beat.
        const sp = (T * f.strobe + f.phase) % 1
        const flash = Math.max(sp < 0.06 ? 1 : 0, sp > 0.2 && sp < 0.26 ? 1 : 0)
        const bp = (T * 0.85 + f.phase * 2) % 1
        const beacon = smooth(0, 0.1, bp) * (1 - smooth(0.14, 0.34, bp))
        let rr = 0
        let gg = 0
        let bb = 0
        if (lamp === 'red') [rr, gg, bb] = [0.95, 0.05, 0.04]
        else if (lamp === 'green') [rr, gg, bb] = [0.05, 0.85, 0.3]
        else if (lamp === 'tail') [rr, gg, bb] = [0.75, 0.78, 0.85]
        else if (lamp === 'strobe') [rr, gg, bb] = [1.1 * flash, 1.1 * flash, 1.15 * flash]
        else if (lamp === 'beacon') [rr, gg, bb] = [1.0 * beacon, 0.06 * beacon, 0.04 * beacon]
        else if (lamp === 'land') [rr, gg, bb] = f.kind === 'land' ? [1.15, 1.1, 0.95] : [0, 0, 0]
        c.setXYZ(n, rr * env * dim, gg * env * dim, bb * env * dim)
      }
    })
    p.needsUpdate = true
    c.needsUpdate = true
  })

  return <points ref={points} geometry={rig.g} material={rig.m} visible={false} frustumCulled={false} />
}
