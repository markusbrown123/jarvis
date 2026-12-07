import { Suspense, useEffect, useMemo } from 'react'
import { useLoader, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { REAL_ART, type Piece } from './artplan'
import { GARAGE, HOUSE } from './layout'
import { useStation } from './stationStore'

/**
 * Markus's own pictures (public/station/art), hung as gallery pieces: each at its image's exact
 * aspect, in a thin dark frame with a picture light on an arm over it and the soft pool that
 * light throws on the wall. Four hang on the house's back wall, in the slots of the drawn
 * pieces they replace (artwork.ts, which wallart.tsx skips via REPLACED, so no two share a
 * wall), centred between the wall's uplights; one hangs on the garage's far wall, right of the
 * roll-up door, above bare concrete. Sources are at most 1223 px, loaded as they are. No real
 * lights, like the rest of the room: the pictures are lifted by their own emissive map.
 */

const R = HOUSE.r
const BAR = 0.028
const FRONT = 0.034
const PICTURE = 0.014

/** How far a flat frame this wide stands off the curved wall at its middle, once its ends touch it. */
const sag = (width: number) => R - Math.sqrt(R * R - (width / 2) * (width / 2))

/** Warm light from the lamp: bright at the top, gone by the bottom and the sides. */
function poolTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  g.save()
  g.translate(128, 0)
  g.scale(1, 1.6)
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 128)
  grad.addColorStop(0, 'rgba(255,214,160,1)')
  grad.addColorStop(0.4, 'rgba(255,204,140,0.4)')
  grad.addColorStop(1, 'rgba(255,200,130,0)')
  g.fillStyle = grad
  g.fillRect(-128, 0, 256, 160)
  g.restore()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

type Shared = { bar: THREE.Material; fitting: THREE.Material; lamp: THREE.Material; pool: THREE.Material; spill: THREE.Material; poolTex: THREE.Texture }

function useShared(): Shared {
  const s = useMemo<Shared>(() => {
    const poolTex = poolTexture()
    return {
      bar: new THREE.MeshStandardMaterial({ color: '#0d0d0f', metalness: 0.35, roughness: 0.38, envMapIntensity: 0.6 }),
      fitting: new THREE.MeshStandardMaterial({ color: '#1a1a1d', metalness: 0.85, roughness: 0.3 }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd49a').multiplyScalar(1.5), toneMapped: false }),
      pool: new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      spill: new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      poolTex,
    }
  }, [])
  useEffect(
    () => () => {
      for (const m of [s.bar, s.fitting, s.lamp, s.pool, s.spill]) m.dispose()
      s.poolTex.dispose()
    },
    [s],
  )
  return s
}

function Gallery({ piece, tex, shared }: { piece: Piece; tex: THREE.Texture; shared: Shared }) {
  const img = tex.image as { width: number; height: number }
  const w = piece.w
  const h = (piece.w * img.height) / img.width
  const ow = w + 2 * BAR
  const oh = h + 2 * BAR
  const house = piece.at.wall === 'house'
  const s = house ? sag(ow) : 0
  const depth = s + FRONT + 0.02
  const zc = (FRONT - s - 0.02) / 2

  const place = useMemo(() => {
    if (piece.at.wall === 'house') {
      const a = (piece.at.deg * Math.PI) / 180
      const x = R * Math.cos(a)
      const z = -R * Math.sin(a)
      return { pos: [x - (x / R) * s, piece.y, z - (z / R) * s] as [number, number, number], yaw: Math.atan2(-x, -z), a }
    }
    return { pos: [-piece.at.right, piece.y, GARAGE.z0 + GARAGE.depth] as [number, number, number], yaw: Math.PI, a: 0 }
  }, [piece, s])

  const arm = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, oh / 2 + 0.2, 0.02), new THREE.Vector3(0, oh / 2 + 0.25, 0.14), new THREE.Vector3(0, oh / 2 + 0.19, 0.27)]), 14, 0.01, 8), [oh])
  useEffect(() => () => arm.dispose(), [arm])
  const lampLen = Math.min(ow * 0.6, 0.9)

  // The lamp's pool on the wall: a wide patch from just under the lamp down the picture, a little past it each side.
  const gw = ow * 1.6
  const gh = oh * 1.5
  const gy = oh / 2 + 0.15 - gh / 2
  const wallPool = useMemo(() => {
    if (!house) return new THREE.PlaneGeometry(gw, gh)
    const span = gw / (R - 0.012)
    return new THREE.CylinderGeometry(R - 0.012, R - 0.012, gh, 28, 1, true, place.a + Math.PI / 2 - span / 2, span)
  }, [house, gw, gh, place.a])
  useEffect(() => () => wallPool.dispose(), [wallPool])

  const bars: [number, number, number, number][] = [
    [0, oh / 2 - BAR / 2, ow, BAR],
    [0, -oh / 2 + BAR / 2, ow, BAR],
    [-ow / 2 + BAR / 2, 0, BAR, oh - 2 * BAR],
    [ow / 2 - BAR / 2, 0, BAR, oh - 2 * BAR],
  ]
  return (
    <>
      {house && <mesh geometry={wallPool} material={shared.pool} position={[0, piece.y + gy, 0]} renderOrder={1} />}
      <group position={place.pos} rotation-y={place.yaw}>
        {!house && <mesh geometry={wallPool} material={shared.spill} position={[0, gy, 0.004]} renderOrder={1} />}
        {bars.map(([x, y, bw, bh], i) => (
          <mesh key={i} position={[x, y, zc]} material={shared.bar}>
            <boxGeometry args={[bw, bh, depth]} />
          </mesh>
        ))}
        <mesh position={[0, 0, (PICTURE - s - 0.008) / 2]} material={shared.bar}>
          <boxGeometry args={[w, h, s + PICTURE]} />
        </mesh>
        <mesh position={[0, 0, PICTURE]}>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.7} roughness={0.6} metalness={0} envMapIntensity={0.25} />
        </mesh>
        <mesh position={[0, h * 0.1, PICTURE + 0.003]} renderOrder={2}>
          <planeGeometry args={[w, h * 0.8]} />
          <primitive object={shared.spill} attach="material" />
        </mesh>
        <mesh position={[0, oh / 2 + 0.2, (0.025 - s - 0.015) / 2]} material={shared.fitting}>
          <boxGeometry args={[0.06, 0.1, s + 0.04]} />
        </mesh>
        <mesh geometry={arm} material={shared.fitting} />
        <mesh position={[0, oh / 2 + 0.17, 0.29]} rotation-z={Math.PI / 2} material={shared.fitting}>
          <capsuleGeometry args={[0.026, lampLen, 6, 14]} />
        </mesh>
        <mesh position={[0, oh / 2 + 0.145, 0.3]} material={shared.lamp}>
          <boxGeometry args={[lampLen * 0.94, 0.006, 0.028]} />
        </mesh>
      </group>
    </>
  )
}

function Pieces() {
  const gl = useThree((s) => s.gl)
  const inside = useStation((s) => s.mode !== 'command')
  const focus = useStation((s) => s.focus)
  const loaded = useLoader(THREE.TextureLoader, REAL_ART.map((p) => `/station/art/${p.file}`))
  useMemo(() => {
    for (const t of loaded) {
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
    }
  }, [loaded, gl])
  const shared = useShared()
  return (
    <>
      <group visible={inside}>
        {REAL_ART.map((p, i) => (p.at.wall === 'house' ? <Gallery key={p.id} piece={p} tex={loaded[i]} shared={shared} /> : null))}
      </group>
      <group visible={inside && !focus}>
        {REAL_ART.map((p, i) => (p.at.wall === 'garage' ? <Gallery key={p.id} piece={p} tex={loaded[i]} shared={shared} /> : null))}
      </group>
    </>
  )
}

export function RealArt() {
  return (
    <Suspense fallback={null}>
      <Pieces />
    </Suspense>
  )
}
