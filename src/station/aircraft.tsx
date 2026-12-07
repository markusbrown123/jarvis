import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useHub } from '../hub/client'
import { glowDot } from './coastland'
import { HOUSE } from './layout'
import { SKY } from './sky'
import { useStation } from './stationStore'

/**
 * Far out over the sea after dark: now and then an airliner crossing the
 * sky, one coming down toward a landing, or a helicopter working along the
 * coast. Each is only its lights — a faint steady glow, a red beacon and a
 * white strobe blinking — a thousand metres and more off, slow, behind the
 * hills (the land hides them where it rises). One new flight about every
 * minute, never more than two in the sky, and none while Focus has the room
 * hidden. Two points each, in a single draw.
 */

type Kind = 'jet' | 'land' | 'heli'
type Flight = { kind: Kind; t0: number; dur: number; a0: number; dir: number; R: number; w: number; alt0: number; alt1: number; strobe: number; phase: number }

const SLOTS = 2
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function launch(T: number, kind: Kind, progress = 0): Flight {
  const heli = kind === 'heli'
  const R = heli ? rand(900, 1200) : rand(1300, 1700)
  const speed = heli ? rand(20, 28) : rand(48, 62)
  const sweep = heli ? 2.0 : 2.4
  const dur = (sweep * R) / speed
  const dir = Math.random() < 0.5 ? -1 : 1
  const alt0 = heli ? rand(90, 170) : kind === 'land' ? rand(300, 420) : rand(230, 380)
  const alt1 = heli ? alt0 + rand(-30, 30) : kind === 'land' ? rand(70, 110) : alt0 + rand(-25, 25)
  return { kind, t0: T - progress * dur, dur, a0: (-dir * sweep) / 2, dir, R, w: (dir * sweep) / dur, alt0, alt1, strobe: heli ? 1.5 : rand(0.75, 0.95), phase: Math.random() }
}

export function Aircraft() {
  const points = useRef<THREE.Points>(null)
  const state = useRef<{ flights: (Flight | null)[]; next: number }>({ flights: Array(SLOTS).fill(null), next: -1 })
  const rig = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SLOTS * 2 * 3), 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(SLOTS * 2 * 3), 3))
    const m = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, map: glowDot(), toneMapped: false, transparent: true, depthWrite: false, opacity: 0 })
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
      // The first one is already part-way across when the lights come on.
      st.flights[0] = launch(T, 'jet', 0.25)
      st.next = T + rand(35, 55)
    } else if (T >= st.next) {
      const slot = st.flights.indexOf(null)
      if (slot >= 0) {
        const r = Math.random()
        st.flights[slot] = launch(T, r < 0.4 ? 'jet' : r < 0.75 ? 'land' : 'heli')
        st.next = T + rand(50, 75)
      } else st.next = T + 10
    }
    const p = rig.g.attributes.position as THREE.BufferAttribute
    const c = rig.g.attributes.color as THREE.BufferAttribute
    st.flights.forEach((f, i) => {
      let red = 0
      let white = 0
      if (f) {
        const u = (T - f.t0) / f.dur
        const a = f.a0 + f.w * (T - f.t0)
        const y = HOUSE.sea + f.alt0 + (f.alt1 - f.alt0) * u
        p.setXYZ(i * 2, f.R * Math.sin(a), y, -f.R * Math.cos(a))
        p.setXYZ(i * 2 + 1, f.R * Math.sin(a), y, -f.R * Math.cos(a))
        // In and out of sight gently; a landing sinks out of view toward its end.
        const env = smooth(0, 0.08, u) * (1 - smooth(f.kind === 'land' ? 0.8 : 0.92, 1, u))
        // Steady glow always; the red beacon pulses, the white strobe flashes twice.
        const b = (T * f.strobe + f.phase) % 1
        const beacon = smooth(0, 0.08, b) * (1 - smooth(0.12, 0.3, b))
        const s = (T * 0.7 + f.phase * 3) % 1
        const flash = Math.max(s < 0.05 ? 1 : 0, s > 0.17 && s < 0.22 ? 1 : 0)
        red = env * (0.2 + 0.8 * beacon)
        white = env * (0.1 + 0.9 * flash)
      }
      c.setXYZ(i * 2, red, red * 0.08, red * 0.05)
      c.setXYZ(i * 2 + 1, white * 0.9, white * 0.95, white)
    })
    p.needsUpdate = true
    c.needsUpdate = true
  })

  return <points ref={points} geometry={rig.g} material={rig.m} visible={false} frustumCulled={false} />
}
