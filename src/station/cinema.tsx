import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useHub } from '../hub/client'
import { CINE } from './cinegrade'
import { keepInRoom } from './keepinroom'
import { seatCamera } from './layout'
import { SKY, SKY_STATE } from './sky'
import { cleanDrives, useStation } from './stationStore'

/**
 * Clean view's camera: a few composed shots cut between like a game trailer, each a slow dolly,
 * drift or pan with a little handheld sway and a gentle parallax from the mouse. It owns the
 * camera only while it is sat at the desk (cleanDrives); on foot or in a screen it lets go the
 * moment the mode changes, and after walking the camera settles back at the chair and the shots
 * resume once things have been quiet for RESUME_MS. It only moves the camera: nothing here
 * touches the voice, the chat or which tab is open.
 */

const BASE_FOV = 38
/** After a walk: the camera comes back to the chair, and the shots start again this long after. */
const RESUME_MS = 8000
/** After switching Clean view on, or coming out of a screen. */
const ENTER_MS = 1400

type V3 = [number, number, number]
type Shot = {
  secs: number
  fov: number
  focus: number
  range: number
  at: (t: number, pos: THREE.Vector3, look: THREE.Vector3) => void
}

const mix = (a: V3, b: V3, t: number, out: THREE.Vector3) => out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)

/** Over the chair's shoulder, past the desk to the water. */
const overShoulder = (): Shot => ({
  secs: 14,
  fov: 34,
  focus: 14,
  range: 22,
  at: (t, pos, look) => {
    mix([-1.2, 2.05, 3.8], [-0.5, 1.95, 2.6], t, pos)
    mix([0.7, 1.45, -12], [0.2, 1.6, -12], t, look)
  },
})

/** A slow push-in, swinging round the seat until the view is straight out to sea. */
const orbitSeat = (): Shot => ({
  secs: 16,
  fov: 32,
  focus: 5,
  range: 9,
  at: (t, pos, look) => {
    const a = 0.95 - 0.85 * t
    const r = 4.3 - 1.0 * t
    pos.set(Math.sin(a) * r, 1.75 + 0.35 * t, -0.2 + Math.cos(a) * r)
    mix([0, 1.3, -0.2], [0, 1.65, -9], t * t, look)
  },
})

/** The whole room and the coast's skyline, from a back corner. */
const wideRoom = (): Shot => ({
  secs: 14,
  fov: 46,
  focus: 30,
  range: 80,
  at: (t, pos, look) => {
    mix([9, 3.1, 9.5], [7.4, 3.3, 8.8], t, pos)
    mix([-3, 1.7, -10], [-5, 2.0, -10], t, look)
  },
})

const MOON = new THREE.Vector3()
/** Low over the floor looking out across the water, at the moon if it is up in front of the glass. */
const lowMoon = (): Shot => {
  const m = MOON.copy(SKY.uMoon.value)
  const up = SKY_STATE.moonAlt > 4 && SKY_STATE.moonAlt < 38 && m.z < -0.25
  const aim: V3 = up ? [m.x * 150, m.y * 150, m.z * 150] : [-30, 9, -150]
  return {
    secs: 15,
    fov: 30,
    focus: 120,
    range: 200,
    at: (t, pos, look) => {
      mix([-3.5, 0.88, -8.2], [0.8, 0.95, -8.6], t, pos)
      look.set(pos.x + aim[0], pos.y + aim[1], pos.z + aim[2])
    },
  }
}

/** A slow pan along the glass. */
const windowPan = (): Shot => ({
  secs: 18,
  fov: 36,
  focus: 18,
  range: 40,
  at: (t, pos, look) => {
    mix([0.4, 1.75, -4.0], [0.4, 1.75, -4.8], t, pos)
    const a = ((140 - 85 * t) * Math.PI) / 180
    look.set(Math.cos(a) * 15, 2.3, -Math.sin(a) * 15)
  },
})

const SHOTS = [overShoulder, orbitSeat, wideRoom, lowMoon, windowPan]

export function CleanCamera() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const k = useMemo(
    () => ({
      was: false,
      mode: '' as string,
      resumeAt: 0,
      idx: -1,
      shot: null as Shot | null,
      shotAt: 0,
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      cur: new THREE.Vector3(),
      goalPos: new THREE.Vector3(),
      goalLook: new THREE.Vector3(),
      par: new THREE.Vector2(),
    }),
    [],
  )
  useFrame((state, dt) => {
    const st = useStation.getState()
    const now = performance.now()
    // Coming back from a walk takes longer to start again than switching the view on.
    if (st.mode !== k.mode) {
      if (k.mode === 'walk') k.resumeAt = now + RESUME_MS
      k.mode = st.mode
    }
    if (!cleanDrives(st)) {
      if (k.was) {
        k.was = false
        k.shot = null
        camera.fov = BASE_FOV
        camera.updateProjectionMatrix()
      }
      return
    }
    if (!k.was) {
      k.was = true
      k.resumeAt = Math.max(k.resumeAt, now + ENTER_MS)
      camera.getWorldDirection(k.cur)
      k.look.copy(camera.position).addScaledVector(k.cur, 8)
    }
    const reduced = useHub.getState().prefs.reducedMotion
    if (reduced || now < k.resumeAt) {
      // Back at the chair, looking out over the desk, until the shots begin.
      const seat = seatCamera(size.width / Math.max(1, size.height))
      const f = reduced ? 1 : 1 - Math.exp(-dt * 2.6)
      camera.position.lerp(k.goalPos.set(...seat.pos), f)
      k.look.lerp(k.goalLook.set(...seat.target), f)
      camera.lookAt(k.look)
      if (camera.fov !== BASE_FOV) {
        camera.fov = BASE_FOV
        camera.updateProjectionMatrix()
      }
      return
    }
    if (!k.shot || now - k.shotAt > k.shot.secs * 1000) {
      k.idx = (k.idx + 1) % SHOTS.length
      k.shot = SHOTS[k.idx]()
      k.shotAt = now
      camera.fov = k.shot.fov
      camera.updateProjectionMatrix()
      CINE.focus = k.shot.focus
      CINE.range = k.shot.range
    }
    const t = Math.min(1, (now - k.shotAt) / (k.shot.secs * 1000))
    k.shot.at(t, k.pos, k.look)
    keepInRoom(k.pos, k.look)
    camera.position.copy(k.pos)
    camera.lookAt(k.look)
    // A touch of handheld, and the mouse parallaxes the room a few centimetres.
    const s = state.clock.elapsedTime
    k.par.x += (state.pointer.x - k.par.x) * Math.min(1, dt * 1.5)
    k.par.y += (state.pointer.y - k.par.y) * Math.min(1, dt * 1.5)
    camera.translateX(Math.sin(s * 0.37) * 0.03 + k.par.x * 0.22)
    camera.translateY(Math.sin(s * 0.29 + 1) * 0.02 + k.par.y * 0.12)
    camera.rotateZ(Math.sin(s * 0.21) * 0.004)
  })
  return null
}
