import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { EASELS, RUG, standAt, type Standing } from './artplan'
import { useStation } from './stationStore'
import { LAMP } from '../lib/roomlight'

/**
 * Markus's floor-standing pieces (artplan.ts EASELS, RUG), from his own images in
 * public/station/art at their own proportions: the two money canvases on dark timber easels either
 * side of the garage portal, and the KEEP OFF rug on the gallery floor. Like the wall pictures
 * (art.tsx) they carry their own emissive map, scaled by the room's light, since the room has no
 * real lights. Hidden in Command, as the rest of the house's art.
 */

const facing = (x: number, z: number) => Math.atan2(-x, -z)
/** How far back the easel leans, and the ledge the canvas stands on. */
const LEAN = 0.17
const LEDGE = 0.92

type Mats = { wood: THREE.Material; frame: THREE.Material; edge: THREE.Material }

function useMats(): Mats {
  const m = useMemo<Mats>(
    () => ({
      wood: new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.62, metalness: 0.02 }),
      frame: new THREE.MeshStandardMaterial({ color: '#0d0d0f', roughness: 0.4, metalness: 0.35 }),
      edge: new THREE.MeshStandardMaterial({ color: '#0f3313', roughness: 1 }),
    }),
    [],
  )
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m])
  return m
}

function useGlow(k: number) {
  const ref = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(() => {
    if (ref.current) ref.current.emissiveIntensity = k * LAMP.ceiling
  })
  return ref
}

function Easel({ piece, tex, mats }: { piece: Standing; tex: THREE.Texture; mats: Mats }) {
  const img = tex.image as { width: number; height: number }
  const w = piece.w
  const h = (w * img.height) / img.width
  const p = standAt(piece)
  const face = useGlow(0.62)
  // The easel is cut to its canvas: the mast stops just over the top edge.
  const LEG = LEDGE + h + 0.02
  const spread = 0.34
  // Front legs splay out from the head; the back leg props it.
  const legTilt = Math.atan2(spread, LEG)
  return (
    <group position={[p.x, 0, p.z]} rotation-y={facing(p.x, p.z)}>
      <group rotation-x={-LEAN}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * spread * 0.5, LEG / 2, 0]} rotation-z={s * legTilt} material={mats.wood}>
            <boxGeometry args={[0.04, LEG + 0.04, 0.03]} />
          </mesh>
        ))}
        {/* Mast up the middle, head block, ledge with its lip. */}
        <mesh position={[0, (LEG + 0.14) / 2, -0.025]} material={mats.wood}>
          <boxGeometry args={[0.045, LEG + 0.14, 0.028]} />
        </mesh>
        <mesh position={[0, LEDGE - 0.02, 0.04]} material={mats.wood}>
          <boxGeometry args={[Math.max(0.8, w * 0.6), 0.03, 0.09]} />
        </mesh>
        <mesh position={[0, LEDGE + 0.005, 0.08]} material={mats.wood}>
          <boxGeometry args={[Math.max(0.8, w * 0.6), 0.03, 0.012]} />
        </mesh>
        <mesh position={[0, LEDGE + h + 0.08, 0.0]} material={mats.wood}>
          <boxGeometry args={[0.12, 0.05, 0.07]} />
        </mesh>
        {/* The canvas, in a thin black float frame. */}
        <group position={[0, LEDGE + h / 2 + 0.02, 0.035]}>
          <mesh material={mats.frame}>
            <boxGeometry args={[w + 0.05, h + 0.05, 0.035]} />
          </mesh>
          <mesh position={[0, 0, 0.0185]}>
            <planeGeometry args={[w, h]} />
            <meshStandardMaterial ref={face} map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.62} roughness={0.55} metalness={0} envMapIntensity={0.25} />
          </mesh>
        </group>
      </group>
      {/* Back leg. */}
      <mesh position={[0, LEG * 0.46, -0.42]} rotation-x={0.28} material={mats.wood}>
        <boxGeometry args={[0.035, LEG * 0.95, 0.03]} />
      </mesh>
    </group>
  )
}

function Rug({ tex, mats }: { tex: THREE.Texture; mats: Mats }) {
  const img = tex.image as { width: number; height: number }
  const w = RUG.w
  const d = (w * img.height) / img.width
  const p = standAt(RUG)
  const face = useGlow(0.32)
  return (
    <group position={[p.x, 0, p.z]} rotation-y={facing(p.x, p.z)}>
      <mesh position={[0, 0.007, 0]} material={mats.edge}>
        <boxGeometry args={[w, 0.014, d]} />
      </mesh>
      <mesh position={[0, 0.0145, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial ref={face} map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.32} roughness={0.95} metalness={0} envMapIntensity={0.15} polygonOffset polygonOffsetFactor={-1} />
      </mesh>
    </group>
  )
}

const FILES = [...EASELS.map((e) => e.file), RUG.file]

function Pieces() {
  const gl = useThree((s) => s.gl)
  const inside = useStation((s) => s.mode !== 'command')
  const loaded = useLoader(THREE.TextureLoader, FILES.map((f) => `/station/art/${f}`))
  useMemo(() => {
    for (const t of loaded) {
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
    }
  }, [loaded, gl])
  const mats = useMats()
  return (
    <group visible={inside}>
      {EASELS.map((e, i) => (
        <Easel key={e.id} piece={e} tex={loaded[i]} mats={mats} />
      ))}
      <Rug tex={loaded[EASELS.length]} mats={mats} />
    </group>
  )
}

export function Decor() {
  return (
    <Suspense fallback={null}>
      <Pieces />
    </Suspense>
  )
}
