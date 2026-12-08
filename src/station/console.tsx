import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { useKeptTextures } from './keptload'
import * as THREE from 'three'
import type { Graphics } from '../hub/client'
import { COL, motion, reactorState, typing } from './shared'
import { useStation } from './stationStore'
import { BASE, CONSOLE_R, DECK_TOP, DESK_MOCK } from './layout'
import { Blob } from './floor'
import { beatPulse } from './beatdrive'
import { DeskScreens } from './monitors'
import { DeskMock } from './deskmock'
import { cycleSeconds, getDeskRgb } from '../lib/deskrgb'
import { LAMP } from '../lib/roomlight'

/**
 * The centre console: a raised round platform with a wide C-shaped command
 * desk, a command chair and four holo monitors — where Markus sits to talk
 * to JARVIS, like Tony's workshop desk.
 *
 * The platform, desk and chair are modelled in Blender and their surfaces
 * baked there with Cycles (tools/blender/console.py): colour, ray-traced
 * ambient occlusion, roughness, metalness and normal relief, at 4096 px on
 * Ultra, 2048 on High and 1024 on Low. What changes with JARVIS is live:
 *
 * - every light strip (platform ring, back step, desk edges, shelf, chair
 *   back) is his colour — standby blue, listening orange, thinking violet,
 *   speaking cyan — and brightens with his voice
 * - the two holo pads on the desk turn amber while anything waits on Markus
 * - a red segment lights on the platform ring on an error
 * - a ring of light leaves the platform when a job completes
 * - the holo keyboard lights while Markus types to him
 * - the four monitors show what's being worked on (monitors.tsx)
 */

const MODEL = '/station/console.glb'
/** The desk light's own level; the beat only adds to it. */
const DESK_BASE = 16
const BEAT_TINT = new THREE.Color('#ffffff')
const KEYS_DEFAULT = new THREE.Color('#7cc8ff')
const BAKED = ['desk', 'dais', 'chair'] as const

/** One baked texture set — colour, ORM, normal — at the quality's size. */
function useBaked(graphics: Graphics) {
  const urls = BAKED.flatMap((n) => ['albedo', 'orm', 'normal'].map((k) => `/station/${n}_${k}_${graphics}.jpg`))
  // The set at this level; on a change of level the one on screen stays until the new one is in (keptload.tsx).
  const { tex, warm } = useKeptTextures(urls)
  const baked = useMemo(() => {
    const out = {} as Record<(typeof BAKED)[number], THREE.MeshStandardMaterial>
    BAKED.forEach((n, i) => {
      const [map, orm, normal] = tex.slice(i * 3, i * 3 + 3)
      for (const t of [map, orm, normal]) {
        // glTF's UVs run top-down.
        t.flipY = false
        t.anisotropy = 8
        t.needsUpdate = true
      }
      map.colorSpace = THREE.SRGBColorSpace
      out[n] = new THREE.MeshStandardMaterial({
        map,
        aoMap: orm,
        aoMapIntensity: 1,
        roughnessMap: orm,
        metalnessMap: orm,
        roughness: 1,
        metalness: 1,
        normalMap: normal,
        envMapIntensity: 1.15,
      })
    })
    return out
  }, [tex])
  return { baked, warm }
}

function keyboardTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 160
  const g = c.getContext('2d')!
  g.strokeStyle = '#ffffff'
  g.lineWidth = 2
  g.globalAlpha = 0.9
  g.strokeRect(4, 4, 504, 152)
  g.globalAlpha = 0.55
  const rows = [12, 12, 11, 10]
  rows.forEach((n, r) => {
    const w = 480 / 12.5
    const x0 = 16 + (12 - n) * (w / 2)
    for (let i = 0; i < n; i++) g.strokeRect(x0 + i * w, 14 + r * 30, w - 6, 24)
  })
  g.strokeRect(16 + 2.5 * 38.4, 14 + 4 * 30, 7 * 38.4 - 6, 20)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Desk A by default (deskmock.tsx); the old console with `?desk=classic`, the lounge mock-up with `?desk=b` (dev). */
export function Console({ graphics }: { graphics: Graphics }) {
  return DESK_MOCK ? <DeskMock graphics={graphics} /> : <ConsoleModel graphics={graphics} />
}

function ConsoleModel({ graphics }: { graphics: Graphics }) {
  const { scene } = useGLTF(MODEL, false)
  const { baked, warm: nextBaked } = useBaked(graphics)
  const strip = useMemo(() => new THREE.MeshBasicMaterial({ color: '#7c8bff', toneMapped: false }), [])
  const ring = useMemo(() => new THREE.MeshBasicMaterial({ color: '#7c8bff', toneMapped: false }), [])
  const pads = useMemo(() => new THREE.MeshBasicMaterial({ color: '#7c8bff', toneMapped: false }), [])
  // Smoked glass: dark, glossy, faintly lit from inside — not a mirror.
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#04070d', roughness: 0.38, metalness: 0.2, envMapIntensity: 0.12, emissive: '#7c8bff', emissiveIntensity: 0.05 }), [])
  const errMat = useMemo(() => new THREE.MeshBasicMaterial({ color: COL.red, toneMapped: false, transparent: true, opacity: 0, depthWrite: false }), [])
  const waveMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#b9f5d0', toneMapped: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), [])
  const keys = useMemo(() => new THREE.MeshBasicMaterial({ map: keyboardTexture(), color: '#7cc8ff', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), [])
  const light = useRef<THREE.PointLight>(null)
  const wave = useRef<THREE.Mesh>(null)
  const col = useMemo(() => new THREE.Color('#7c8bff'), [])
  // The desk's own colour: JARVIS's, unless Markus has set the desk's RGB.
  const deskCol = useMemo(() => new THREE.Color('#7c8bff'), [])
  const rgbTarget = useMemo(() => new THREE.Color(), [])
  const s = useRef({ level: 0, t: 0, typed: 0, hot: 0, hue: 0, rgb: 0 })
  const away = () => {
    const m = useStation.getState().mode
    return m === 'command' || m === 'cinematic'
  }
  // A monitor under the pointer has it: the desk lets it through.
  const onScreen = (e: ThreeEvent<PointerEvent | MouseEvent>) => e.intersections.some((h) => h.object.userData.screen !== undefined)
  const sit = (e: ThreeEvent<MouseEvent>) => {
    if (!away() || onScreen(e)) return
    e.stopPropagation()
    const st = useStation.getState()
    st.select(null, false)
    st.setMode('talk')
    useStation.setState({ deskHover: false })
    document.body.style.cursor = ''
  }
  const over = (e: ThreeEvent<PointerEvent>) => {
    if (!away() || onScreen(e)) return
    e.stopPropagation()
    useStation.setState({ deskHover: true })
    document.body.style.cursor = 'pointer'
  }
  const out = () => {
    if (!useStation.getState().deskHover) return
    useStation.setState({ deskHover: false })
    document.body.style.cursor = ''
  }

  // Dress the model: baked surfaces, live light, glass.
  useLayoutEffect(() => {
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      // Blender's duplicate suffix (".001") arrives as "001" once the loader drops the dot.
      const name = m.name.replace(/\.?\d{3}$/, '')
      if (name in baked) {
        m.material = baked[name as keyof typeof baked]
        m.castShadow = true
        m.receiveShadow = true
      } else if (name === 'glass') m.material = glass
      else if (name.startsWith('emit_pad')) m.material = pads
      else if (name === 'emit_dais' || name === 'emit_step') m.material = ring
      else if (name.startsWith('emit_')) m.material = strip
    })
  }, [scene, baked, glass, strip, ring, pads])

  const mounts = useMemo(() => [0, 1, 2, 3].map((i) => scene.getObjectByName(`mon_${i}`)), [scene])
  // The keyboard sits on the desk straight ahead of the chair.
  const kbd = useMemo(() => new THREE.Vector3(0, 0.989, -1.16), [])

  useFrame((_, dt) => {
    const st = reactorState()
    const k = Math.min(1, dt * 3)
    const v = s.current
    col.lerp(st.color, k)
    v.level += (st.level - v.level) * Math.min(1, dt * 12)
    v.t += dt * motion()
    const lift = v.level * 1.6
    // Pointed at from across the room: the desk's light comes up to say "here".
    v.hot += ((useStation.getState().deskHover ? 1 : 0) - v.hot) * Math.min(1, dt * 8)
    // With music on, the desk's light lines and the light over it pulse on the beat, with a gentle tint towards white.
    const beat = beatPulse()
    // Markus's desk RGB takes over the desk's strips, keys and light; the platform ring stays JARVIS's.
    const rgb = getDeskRgb()
    v.rgb += ((rgb.on ? 1 : 0) - v.rgb) * k
    if (rgb.on) {
      if (rgb.mode === 'cycle') {
        v.hue = (v.hue + (dt * motion()) / cycleSeconds(rgb.speed)) % 1
        rgbTarget.setHSL(v.hue, 1, 0.5)
      } else rgbTarget.set(rgb.color)
    }
    deskCol.copy(col)
    if (v.rgb > 0.001) deskCol.lerp(rgbTarget, v.rgb)
    // Markus's room light scales the desk's own level; his desk RGB is a light of its own at its own level, ignores that dimmer, and is the only thing the beat drives.
    const rgbGain = LAMP.rgbDesk * v.rgb
    const deskGain = LAMP.desk * (1 - v.rgb) + rgbGain
    strip.color.copy(deskCol).multiplyScalar((1.5 + lift + v.hot * 1.2) * deskGain + beat * 4 * rgbGain)
    ring.color.copy(col).multiplyScalar((1.9 + lift + v.hot * 1.6) * LAMP.rgbDesk + beat * 6 * rgbGain)
    glass.emissive.copy(deskCol)
    glass.emissiveIntensity = (0.04 + v.level * 0.1) * deskGain
    if (light.current) {
      light.current.color.copy(deskCol).lerp(BEAT_TINT, beat * 0.25 * rgbGain)
      light.current.intensity = (DESK_BASE + v.level * 18 + (st.busy ? 4 : 0)) * deskGain + beat * 30 * rgbGain
    }
    // Needs input: the desk's two holo pads go amber and pulse.
    const model = useStation.getState().model
    const waiting = (model?.items.length ?? 0) > 0 || (model?.jobs.waiting.length ?? 0) > 0
    pads.color.copy(waiting ? COL.amber : deskCol).multiplyScalar(waiting ? 1.6 + Math.sin(v.t * 2.4) * 0.6 : 1.4 * LAMP.rgbDesk)
    // Error: a red segment on the platform ring — local, not the whole room.
    errMat.opacity += ((st.error || model?.zones.core.state === 'error' ? 0.95 : 0) - errMat.opacity) * k
    // Completed: a ring of light leaves the platform.
    const ev = useStation.getState().events
    const last = ev.findLast((e) => e.kind === 'complete')
    const age = last ? (performance.now() - last.at) / 1000 : 99
    if (wave.current) {
      wave.current.visible = age < 1.6
      wave.current.scale.setScalar(1 + age * 1.6)
      waveMat.opacity = Math.max(0, 1 - age / 1.6) * 0.9
    }
    // Typing lights the keys; they fade back over a second.
    v.typed += ((performance.now() - typing.at < 900 ? 1 : 0) - v.typed) * Math.min(1, dt * 6)
    keys.color.copy(KEYS_DEFAULT).lerp(rgbTarget, v.rgb)
    keys.opacity = (0.2 + v.typed * 0.7 + v.rgb * 0.12) * LAMP.rgbDesk
  })

  return (
    <group position-y={DECK_TOP}>
      {nextBaked}
      <Blob radius={2.9} position={[0, 0, 0]} opacity={0.8} />
      <primitive object={scene} />
      {/* JARVIS's own light over the desk. */}
      <pointLight ref={light} position={[0, 2.3, -0.5]} distance={7} decay={2} intensity={DESK_BASE} />
      <mesh rotation-x={Math.PI / 2} position-y={0.125} material={errMat}>
        <torusGeometry args={[BASE - 0.12, 0.02, 6, 48, Math.PI / 3]} />
      </mesh>
      <mesh ref={wave} rotation-x={-Math.PI / 2} position-y={0.24} material={waveMat} visible={false}>
        <ringGeometry args={[BASE - 0.05, BASE, 128]} />
      </mesh>
      <mesh position={kbd} rotation-x={-Math.PI / 2} material={keys}>
        <planeGeometry args={[0.5, 0.16]} />
      </mesh>
      {/* The desk is a place to go: from Command or Cinematic, click it to
          sit down (walking, look at it: walk.tsx). A plain cylinder catches
          the pointer, which is cheaper than testing every face of the model
          on each move; from the chair (inside it) its faces point away, so
          it never gets in the way. */}
      <mesh name="desk_hit" position-y={0.7} onClick={sit} onPointerOver={over} onPointerOut={out}>
        <cylinderGeometry args={[CONSOLE_R - 0.25, CONSOLE_R - 0.25, 1.4, 24]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      {/* The monitors stay up in every view, Clean view and music sync included. */}
      <DeskScreens mounts={mounts} />
    </group>
  )
}
