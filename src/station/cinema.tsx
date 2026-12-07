import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useHub } from '../hub/client'
import { keepInRoom } from './keepinroom'
import { CHAIR } from './layout'
import { SKY, SKY_STATE } from './sky'
import { IDLE_POSE } from './idlecine'
import { useStation } from './stationStore'

/**
 * The idle cinematic's camera (idlecine.ts starts it): composed shots of the room, the coast and the house from the terrace,
 * each a slow dolly, orbit or push-in with a little handheld sway, a new one every 8 to 12 seconds with the picture dipping to
 * black between them. It owns the camera from the moment the station goes cinematic until it has eased back to where it was
 * (the view and the OrbitControls' target are put back as they were). It only moves the camera: nothing here touches the voice,
 * the chat or which tab is open. Clean view never uses it.
 */

const BASE_FOV = 38
/** Into the first shot from wherever the camera was, and back out to it. */
const ENTER_MS = 2600
const BACK_MS = 1300
/** The dip between shots: the picture fades out this long before the cut, and back in after it (the CSS transitions match). */
const DIP_MS = 600

type V3 = [number, number, number]
type Shot = {
  secs: number
  fov: number
  /** Out of the room: it flies past the glass and the walls, so the room's limits are off. */
  outside?: boolean
  at: (t: number, pos: THREE.Vector3, look: THREE.Vector3) => void
}

const mix = (a: V3, b: V3, t: number, out: THREE.Vector3) => out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const shotSecs = () => 8 + Math.random() * 4

/** Over the chair's shoulder, past the desk to the water. */
const overShoulder = (): Shot => ({
  secs: shotSecs(),
  fov: 34,
  at: (t, pos, look) => {
    mix([-1.2, 2.05, 3.8], [-0.5, 1.95, 2.6], t, pos)
    mix([0.7, 1.45, -12], [0.2, 1.6, -12], t, look)
  },
})

/** A slow push-in, swinging round the seat until the view is straight out to sea. */
const orbitSeat = (): Shot => ({
  secs: shotSecs(),
  fov: 32,
  at: (t, pos, look) => {
    const a = 0.95 - 0.85 * t
    const r = 4.3 - 1.0 * t
    pos.set(Math.sin(a) * r, 1.75 + 0.35 * t, -0.2 + Math.cos(a) * r)
    mix([0, 1.3, -0.2], [0, 1.65, -9], t * t, look)
  },
})

/** The whole room and the coast's skyline, from a back corner. */
const wideRoom = (): Shot => ({
  secs: shotSecs(),
  fov: 46,
  at: (t, pos, look) => {
    mix([9, 3.1, 9.5], [7.4, 3.3, 8.8], t, pos)
    mix([-3, 1.7, -10], [-5, 2.0, -10], t, look)
  },
})

/** The same room from the other back corner, drifting the other way. */
const wideRoomWest = (): Shot => ({
  secs: shotSecs(),
  fov: 44,
  at: (t, pos, look) => {
    mix([-7.6, 3.2, 8.8], [-9, 3.0, 9.4], t, pos)
    mix([5, 1.8, -10], [3, 1.9, -10], t, look)
  },
})

/** From the chair's height in towards the desk, the reactor and the monitors. */
const pushToDesk = (): Shot => ({
  secs: shotSecs(),
  fov: 36,
  at: (t, pos, look) => {
    mix([0, 2.6, CHAIR[2] + 4.6], [0, 1.9, CHAIR[2] + 2.2], t, pos)
    mix([0, 1.2, -2.2], [0, 1.25, -2.2], t, look)
  },
})

const MOON = new THREE.Vector3()
/** Low over the floor looking out across the water, at the moon if it is up in front of the glass. */
const lowMoon = (): Shot => {
  const m = MOON.copy(SKY.uMoon.value)
  const up = SKY_STATE.moonAlt > 4 && SKY_STATE.moonAlt < 38 && m.z < -0.25
  const aim: V3 = up ? [m.x * 150, m.y * 150, m.z * 150] : [-30, 9, -150]
  return {
    secs: shotSecs(),
    fov: 30,
    at: (t, pos, look) => {
      mix([-3.5, 0.88, -8.2], [0.8, 0.95, -8.6], t, pos)
      look.set(pos.x + aim[0], pos.y + aim[1], pos.z + aim[2])
    },
  }
}

/** A slow pan along the glass. */
const windowPan = (): Shot => ({
  secs: shotSecs(),
  fov: 36,
  at: (t, pos, look) => {
    mix([0.4, 1.75, -4.0], [0.4, 1.75, -4.8], t, pos)
    const a = ((140 - 85 * t) * Math.PI) / 180
    look.set(Math.cos(a) * 15, 2.3, -Math.sin(a) * 15)
  },
})

/** Out on the terrace, a dolly along the deck looking back at the lit glass. */
const terraceGlass = (): Shot => ({
  secs: shotSecs(),
  fov: 42,
  outside: true,
  at: (t, pos, look) => {
    mix([-9, 2.0, -20.6], [-2.5, 2.1, -21.2], t, pos)
    mix([-1, 2.4, -9], [2, 2.4, -9], t, look)
  },
})

/** High and wide over the sea, circling the house from the front. */
const houseOrbit = (): Shot => ({
  secs: shotSecs(),
  fov: 40,
  outside: true,
  at: (t, pos, look) => {
    const a = ((52 + 56 * t) * Math.PI) / 180
    pos.set(30 * Math.cos(a), 6.2 + 1.6 * t, -30 * Math.sin(a))
    look.set(0, 2.6, -2)
  },
})

const SHOTS = [overShoulder, pushToDesk, houseOrbit, orbitSeat, wideRoom, terraceGlass, lowMoon, wideRoomWest, windowPan]

export function CleanCamera() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const k = useMemo(
    () => ({
      was: false,
      idx: -1,
      shot: null as Shot | null,
      shotAt: 0,
      enterAt: 0,
      backAt: 0,
      saved: { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: BASE_FOV },
      from: { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: BASE_FOV },
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      cur: new THREE.Vector3(),
      goalQuat: new THREE.Quaternion(),
      m: new THREE.Matrix4(),
      up: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )
  useFrame((state) => {
    const st = useStation.getState()
    const now = performance.now()
    if (st.idleCine === 'off') {
      if (k.was) {
        k.was = false
        k.shot = null
        camera.fov = BASE_FOV
        camera.updateProjectionMatrix()
      }
      return
    }
    // On foot or in a screen the camera is theirs.
    if (st.mode === 'walk' || st.screen) {
      st.setIdleCine('off')
      return
    }
    const reduced = useHub.getState().prefs.reducedMotion
    if (!k.was) {
      k.was = true
      k.saved.pos.copy(camera.position)
      k.saved.quat.copy(camera.quaternion)
      k.saved.fov = camera.fov
      const controls = state.controls as unknown as { target?: THREE.Vector3 } | null
      IDLE_POSE.target = controls?.target ? controls.target.clone() : null
      k.idx = -1
      k.shot = null
      k.enterAt = now
      camera.getWorldDirection(k.cur)
      k.look.copy(camera.position).addScaledVector(k.cur, 8)
      k.from.pos.copy(camera.position)
      k.from.quat.copy(camera.quaternion)
    }

    if (st.idleCine === 'back') {
      if (!k.backAt) {
        k.backAt = now
        k.from.pos.copy(camera.position)
        k.from.quat.copy(camera.quaternion)
        k.from.fov = camera.fov
      }
      const raw = reduced ? 1 : Math.min(1, (now - k.backAt) / BACK_MS)
      const e = ease(raw)
      camera.position.lerpVectors(k.from.pos, k.saved.pos, e)
      camera.quaternion.slerpQuaternions(k.from.quat, k.saved.quat, e)
      camera.fov = k.from.fov + (k.saved.fov - k.from.fov) * e
      camera.updateProjectionMatrix()
      if (raw >= 1) {
        k.backAt = 0
        st.setIdleCine('off')
      }
      return
    }
    k.backAt = 0

    // Reduced motion: the picture goes cinematic, the camera stays put.
    if (reduced) return

    if (!k.shot) {
      k.idx = 0
      k.shot = SHOTS[0]()
      k.shotAt = now
      camera.fov = k.shot.fov
      camera.updateProjectionMatrix()
    }
    const dur = k.shot.secs * 1000
    const left = dur - (now - k.shotAt)
    if (left < DIP_MS && !st.idleDip) st.setIdleDip(true)
    if (left <= 0) {
      k.idx = (k.idx + 1) % SHOTS.length
      k.shot = SHOTS[k.idx]()
      k.shotAt = now
      camera.fov = k.shot.fov
      camera.updateProjectionMatrix()
      st.setIdleDip(false)
    }
    const t = Math.min(1, (now - k.shotAt) / (k.shot.secs * 1000))
    k.shot.at(t, k.pos, k.look)
    if (!k.shot.outside) keepInRoom(k.pos, k.look)
    // The first shot is flown into from where the camera was.
    const into = Math.min(1, (now - k.enterAt) / ENTER_MS)
    if (into < 1 && k.idx === 0) {
      const e = ease(into)
      k.m.lookAt(k.pos, k.look, k.up)
      k.goalQuat.setFromRotationMatrix(k.m)
      camera.position.lerpVectors(k.from.pos, k.pos, e)
      camera.quaternion.slerpQuaternions(k.from.quat, k.goalQuat, e)
    } else {
      camera.position.copy(k.pos)
      camera.lookAt(k.look)
    }
    // A touch of handheld.
    const s = state.clock.elapsedTime
    camera.translateX(Math.sin(s * 0.37) * 0.03)
    camera.translateY(Math.sin(s * 0.29 + 1) * 0.02)
    camera.rotateZ(Math.sin(s * 0.21) * 0.004)
  })
  return null
}
