import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { ARCADE } from './garage'
import { arcadeSession, arcadeStep, bindArcadeScreen, useArcade } from './garagearcade'
import { GARAGE, hallToWorld } from './layout'

/** The cabinet's screen: 320 x 240, so 4:3 in its 0.56 m wide bezel. */
const SCREEN_W = 0.56
const SCREEN_H = (SCREEN_W * 240) / 320
/** Where the screen's face is, in the world (the cabinet stands against the work bay's near wall, facing the hall). */
const [SX, SZ] = hallToWorld(ARCADE.right, ARCADE.deep + 0.44)
export const ARCADE_SCREEN = { x: SX, y: 1.56, z: SZ }

/**
 * The arcade's screen in the scene, bound to the one game session (garagearcade.ts). Idle it is a still
 * picture: the canvas is drawn once and again only after a key, and nothing runs per frame. While you play at
 * it, a frame callback advances the game; it is mounted only then, and skips while the tab is hidden, the
 * screen is out of view or you are outside the garage.
 */
export function ArcadeScreen() {
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(arcadeSession().canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.generateMipmaps = false
    t.minFilter = THREE.LinearFilter
    t.magFilter = THREE.LinearFilter
    return t
  }, [])
  useEffect(() => {
    const unbind = bindArcadeScreen(tex)
    return () => {
      unbind()
      tex.dispose()
    }
  }, [tex])
  const marquee = useMemo(marqueeTexture, [])
  useEffect(() => () => marquee.dispose(), [marquee])
  const playing = useArcade((s) => s.active && s.phase === 'play')
  const screen = useRef<THREE.Mesh>(null)
  return (
    <>
      <mesh ref={screen} position={[SX, ARCADE_SCREEN.y, SZ]}>
        <planeGeometry args={[SCREEN_W, SCREEN_H]} />
        <meshBasicMaterial map={tex} toneMapped={false} color={new THREE.Color(1.3, 1.3, 1.3)} />
      </mesh>
      <mesh position={[SX, 2.02, SZ - 0.04 + 0.021]}>
        <planeGeometry args={[0.68, 0.14]} />
        <meshBasicMaterial map={marquee} toneMapped={false} color={new THREE.Color(1.4, 1.4, 1.4)} />
      </mesh>
      {playing && <ArcadeLoop screen={screen} />}
    </>
  )
}

/** The marquee over the screen: the cabinet's name in lit letters, drawn once. */
function marqueeTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 104
  const g = c.getContext('2d')!
  const bg = g.createLinearGradient(0, 0, 0, c.height)
  bg.addColorStop(0, '#2a0838')
  bg.addColorStop(1, '#120320')
  g.fillStyle = bg
  g.fillRect(0, 0, c.width, c.height)
  g.font = 'bold 58px monospace'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.shadowColor = '#ff4fd8'
  g.shadowBlur = 18
  g.fillStyle = '#ffd6f6'
  g.fillText('GARAGE ARCADE', c.width / 2, c.height / 2 + 2)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const box = new THREE.Box3()
const frustum = new THREE.Frustum()
const m = new THREE.Matrix4()

function ArcadeLoop({ screen }: { screen: React.RefObject<THREE.Mesh | null> }) {
  const camera = useThree((s) => s.camera)
  useFrame((_, dt) => {
    if (document.hidden || !screen.current) return
    const p = camera.position
    // The garage is asleep with you out of it: the game waits.
    if (!(p.z > GARAGE.z0 - 1 && Math.abs(p.x) < GARAGE.half)) return
    m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(m)
    if (!frustum.intersectsBox(box.setFromObject(screen.current))) return
    arcadeStep(dt)
  })
  return null
}
