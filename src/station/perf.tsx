import { useEffect, useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { adapt } from './renderbudget'

/** Frames slower than this on average (under about 45 fps) count as slow. */
const SLOW = 0.022
/** Frames faster than this on average (over about 52 fps) count as fine. */
const FINE = 0.019
const WINDOW = 2
const MAX_LEVEL = 2

if (import.meta.env.DEV) (window as unknown as { __adapt: object }).__adapt = adapt

/**
 * A simple adaptive quality step. While the room draws at the display's own rate it times its frames in
 * two-second windows: three slow windows in a row step the level up (1: no depth of field, the sun's
 * shadow redrawn a quarter as often, the floor mirrors at half rate even while the camera moves, no blur
 * behind the glass panels; 2 holds
 * that, and 2 also holds the resolution at 1x), half a minute of fine ones steps it back down. It gives up
 * stepping back down after it has bounced twice.
 */
/** From level 1 the glass panels stop blurring the live scene (liquidglass.css, html.gfx-shed). */
function shed(level: number, onLevel: (level: number) => void) {
  document.documentElement.classList.toggle('gfx-shed', level >= 1)
  onLevel(level)
}

export function AdaptiveQuality({ active, onLevel }: { active: boolean; onLevel: (level: number) => void }) {
  const w = useRef({ sum: 0, n: 0, t: 0 })
  const s = useRef({ bad: 0, good: 0, settle: 8, bounced: 0, down: -1e9 })
  useEffect(() => {
    w.current = { sum: 0, n: 0, t: 0 }
  }, [active])
  useEffect(
    () => () => {
      adapt.level = 0
      document.documentElement.classList.remove('gfx-shed')
    },
    [],
  )
  useFrame((state, dt) => {
    if (!active || document.hidden) return
    const a = w.current
    a.sum += Math.min(dt, 0.25)
    a.n++
    a.t += Math.min(dt, 0.25)
    if (a.t < WINDOW) return
    const avg = a.sum / a.n
    w.current = { sum: 0, n: 0, t: 0 }
    const m = s.current
    if (m.settle > 0) {
      m.settle--
      return
    }
    if (avg > SLOW) {
      m.bad++
      m.good = 0
    } else if (avg < FINE) {
      m.good++
      m.bad = 0
    } else m.bad = m.good = 0
    if (m.bad >= 3 && adapt.level < MAX_LEVEL) {
      if (state.clock.elapsedTime - m.down < 90) m.bounced++
      adapt.level++
      m.bad = 0
      m.settle = 2
      shed(adapt.level, onLevel)
    } else if (m.good >= 15 && adapt.level > 0 && m.bounced < 2) {
      adapt.level--
      m.good = 0
      m.settle = 2
      m.down = state.clock.elapsedTime
      shed(adapt.level, onLevel)
    }
  })
  return null
}

/**
 * The sun's shadow map is redrawn every other frame (every fourth when the room is shedding cost) instead
 * of every frame, and not at all while the key light is out (a moonless night): its casters never need
 * more than that, and each redraw is a second pass over every shadow-casting mesh.
 */
export function ShadowThrottle() {
  const scene = useThree((s) => s.scene)
  const light = useRef<THREE.DirectionalLight | null>(null)
  const n = useRef(0)
  const wasLit = useRef(true)
  useFrame(() => {
    n.current++
    if (!light.current) {
      if (n.current > 600 || n.current % 10) return
      scene.traverse((o) => {
        if ((o as THREE.DirectionalLight).isDirectionalLight && o.castShadow) light.current = o as THREE.DirectionalLight
      })
      if (!light.current) return
    }
    const l = light.current
    l.shadow.autoUpdate = false
    const lit = l.intensity > 0.003
    // The first frames draw it every time: the room's first-frame setup relies on it.
    if (n.current < 150 || (lit && n.current % (adapt.level >= 1 ? 4 : 2) === 0) || (wasLit.current && !lit)) l.shadow.needsUpdate = true
    wasLit.current = lit
  })
  return null
}

/**
 * The floor and the stage are mirrors, and each one draws the whole room again every frame. While the
 * camera stands still only the room's own slow movement changes in them, so they are drawn on alternate
 * frames (one on the even, one on the odd, so the cost is level); a moving camera gets every frame, unless
 * the room is shedding cost.
 */
/**
 * Small, busy props (the drones and Dum-E, the project pads, the build bay, the hologram, the links) that the
 * floor mirrors leave out. Their reflections in the honed stone are faint and blurred to nothing, but each of
 * their hundreds of parts cost a draw in both mirrors every frame: about half of everything the mirrors drew.
 */
const NO_MIRROR = new Set<THREE.Object3D>()
export function NoMirror({ children }: { children: ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useEffect(() => {
    const o = g.current
    if (!o) return
    NO_MIRROR.add(o)
    return () => void NO_MIRROR.delete(o)
  }, [])
  return <group ref={g}>{children}</group>
}
const drawn = (o: THREE.Object3D) => (o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite

export function ReflectionThrottle() {
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const sun = useRef<THREE.DirectionalLight | null>(null)
  const frame = useRef(0)
  const calls = useRef(0)
  const moving = useRef(true)
  const last = useRef(new Float64Array(16))
  useFrame((state) => {
    frame.current++
    calls.current = 0
    const e = state.camera.matrixWorld.elements
    moving.current = e.some((v, i) => v !== last.current[i])
    last.current.set(e)
  }, -1000)
  useEffect(() => {
    const render = gl.render
    gl.render = function (this: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera) {
      const target = this.getRenderTarget()
      // The mirrors are the only thing that draws the room into a flat target with a depth texture from a camera that is not the view.
      if (target?.depthTexture && !(target as { isWebGLCubeRenderTarget?: boolean }).isWebGLCubeRenderTarget && scene === get().scene && camera !== get().camera) {
        const mine = calls.current++
        if ((adapt.level >= 1 || !moving.current) && (frame.current + mine) % 2) return
        // Without the busy props (their meshes only: their lights stay, so the mirror lights the room alike).
        const hid: THREE.Object3D[] = []
        for (const root of NO_MIRROR)
          root.traverseVisible((o) => {
            if (drawn(o)) {
              o.visible = false
              hid.push(o)
            }
          })
        // And the sun's shadow is left for the main view to redraw (a mirror drawn first would otherwise redraw
        // it without them, and the props would lose their shadows on that frame).
        if (!sun.current) get().scene.traverse((o) => void (!sun.current && (o as THREE.DirectionalLight).isDirectionalLight && o.castShadow && (sun.current = o as THREE.DirectionalLight)))
        const shadow = sun.current?.shadow
        const was = shadow && { needs: shadow.needsUpdate, auto: shadow.autoUpdate }
        if (shadow) {
          shadow.needsUpdate = false
          shadow.autoUpdate = false
        }
        render.call(this, scene, camera)
        for (const o of hid) o.visible = true
        if (shadow && was) {
          shadow.needsUpdate = was.needs
          shadow.autoUpdate = was.auto
        }
        return
      }
      render.call(this, scene, camera)
    }
    return () => {
      gl.render = render
    }
  }, [gl, get])
  return null
}
