import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { COUCH, DUCK, PLINTHS, RUG, standAt } from './artplan'
import { useStation } from './stationStore'
import { LAMP } from '../lib/roomlight'

/**
 * The gallery's floor pieces (artplan.ts RUG, COUCH, PLINTHS), facing the art wall: the gorilla couch
 * (Markus's model, life size, about 1.85 m tall) backed to the art wall facing the console, the
 * KEEP OFF rug from Markus's image in front of it, and Bearbricks on two walnut plinths either
 * side, a large and a small on each, wearing Markus's own pictures. Like the wall pictures (art.tsx)
 * the images carry their own emissive map, scaled by the room's light. Hidden in Command.
 */

/** Rotation that turns a group's +z towards the room's centre: the couch and the figures face into the room. */
const facing = (x: number, z: number) => Math.atan2(-x, -z)

/** The Bearbricks' skins (Markus's images), two per plinth, and their heights in metres: large, small. */
const SKINS = ['money-pop.jpg', 'art1.jpg', 'ghost.jpg', 'kaws-comfort.jpg']
const BRICK_H = [0.72, 0.3]

type Mats = { edge: THREE.Material; walnut: THREE.Material; brass: THREE.Material }

function useMats(): Mats {
  const m = useMemo<Mats>(
    () => ({
      edge: new THREE.MeshStandardMaterial({ color: '#0f3313', roughness: 1 }),
      walnut: new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.5, metalness: 0.02 }),
      brass: new THREE.MeshStandardMaterial({ color: '#b8924c', roughness: 0.3, metalness: 0.9 }),
    }),
    [],
  )
  useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m])
  return m
}

function Glow({ tex, k, roughness = 0.5, offset = false }: { tex: THREE.Texture; k: number; roughness?: number; offset?: boolean }) {
  const ref = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(() => {
    if (ref.current) ref.current.emissiveIntensity = k * LAMP.ceiling
  })
  return <meshStandardMaterial ref={ref} map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={k} roughness={roughness} metalness={0} envMapIntensity={0.2} polygonOffset={offset} polygonOffsetFactor={offset ? -1 : 0} />
}

function Rug({ tex, mats }: { tex: THREE.Texture; mats: Mats }) {
  const img = tex.image as { width: number; height: number }
  const w = RUG.w
  const d = (w * img.height) / img.width
  const p = standAt(RUG)
  return (
    <group position={[p.x, 0, p.z]} rotation-y={facing(p.x, p.z)}>
      <mesh position={[0, 0.007, 0]} material={mats.edge}>
        <boxGeometry args={[w, 0.014, d]} />
      </mesh>
      <mesh position={[0, 0.0145, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <Glow tex={tex} k={0.32} roughness={0.95} offset />
      </mesh>
    </group>
  )
}

/** The gorilla couch: Markus's model (public/station/hf/gorilla.glb, 1.1 m tall as made), set at life size, facing into the room. */
const GORILLA = '/station/hf/gorilla.glb'
const GORILLA_H = 1.85

function GorillaCouch() {
  const p = standAt(COUCH)
  const { scene } = useGLTF(GORILLA, false)
  const { model, mats } = useMemo(() => {
    const m = scene.clone(true)
    const box = new THREE.Box3().setFromObject(m)
    const k = GORILLA_H / (box.max.y - box.min.y)
    m.scale.setScalar(k)
    m.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k)
    // The room has no real lights (the pictures light themselves): its own fur texture lifts it a little,
    // with the room's light, so it reads as fur and not a black shape at night.
    const mats: THREE.MeshStandardMaterial[] = []
    m.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone()
      mat.emissiveMap = mat.map
      mat.emissive.set('#ffffff')
      mat.envMapIntensity = 1.2
      mesh.material = mat
      mats.push(mat)
    })
    return { model: m, mats }
  }, [scene])
  useEffect(() => () => mats.forEach((x) => x.dispose()), [mats])
  useFrame(() => {
    for (const x of mats) x.emissiveIntensity = 0.55 * LAMP.ceiling
  })
  return (
    <group position={[p.x, 0, p.z]} rotation-y={facing(p.x, p.z)}>
      <primitive object={model} />
    </group>
  )
}

/** A Bearbrick `h` metres tall, feet at the origin, in one of Markus's pictures. */
function Bearbrick({ h, tex, x }: { h: number; tex: THREE.Texture; x: number }) {
  const paint = <Glow tex={tex} k={0.45} roughness={0.35} />
  return (
    <group position={[x, 0, 0]} scale={h}>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.1, 0.15, 0]}>
          <boxGeometry args={[0.17, 0.3, 0.2]} />
          {paint}
        </mesh>
      ))}
      <mesh position={[0, 0.34, 0]}>
        <boxGeometry args={[0.4, 0.1, 0.22]} />
        {paint}
      </mesh>
      <mesh position={[0, 0.51, 0]}>
        <boxGeometry args={[0.36, 0.26, 0.21]} />
        {paint}
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.245, 0.5, 0]} rotation-z={k * 0.08}>
          <boxGeometry args={[0.11, 0.27, 0.13]} />
          {paint}
        </mesh>
      ))}
      <mesh position={[0, 0.79, 0]} scale={[0.27, 0.2, 0.23]}>
        <sphereGeometry args={[1, 28, 18]} />
        {paint}
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.17, 0.97, 0]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.075, 0.075, 0.06, 20]} />
          {paint}
        </mesh>
      ))}
    </group>
  )
}

function Plinth({ at, skins, mats }: { at: { deg: number; r: number }; skins: THREE.Texture[]; mats: Mats }) {
  const p = standAt(at)
  const top = 0.42
  return (
    <group position={[p.x, 0, p.z]} rotation-y={facing(p.x, p.z)}>
      <mesh position={[0, top / 2, 0]} material={mats.walnut}>
        <boxGeometry args={[0.6, top, 0.46]} />
      </mesh>
      <mesh position={[0, top + 0.006, 0]} material={mats.brass}>
        <boxGeometry args={[0.62, 0.012, 0.48]} />
      </mesh>
      <group position={[0, top + 0.012, 0]}>
        <Bearbrick h={BRICK_H[0]} tex={skins[0]} x={-0.08} />
        <Bearbrick h={BRICK_H[1]} tex={skins[1]} x={0.2} />
      </group>
    </group>
  )
}

/** The chrome duck (Markus's photo made 3D, public/station/hf/duck.glb, 1.2 m tall) on a larger walnut plinth: mirror chrome over its own colours, the room's reflections doing the rest. */
const DUCK_GLB = '/station/hf/duck.glb'
const DUCK_PLINTH = { w: 0.86, h: 0.72, d: 0.7 }

/** The texture with its hue taken out and its mid tones lifted, so the painted coat and bottles read as the same chrome as the face (black detail stays dark). */
function greyChrome(src: THREE.Texture): THREE.Texture | null {
  const img = src.image as CanvasImageSource & { width: number; height: number }
  if (!img?.width) return null
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const g = c.getContext('2d')
  if (!g) return null
  g.drawImage(img, 0, 0)
  const d = g.getImageData(0, 0, c.width, c.height)
  const px = d.data
  for (let i = 0; i < px.length; i += 4) {
    const lum = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255
    const v = Math.round(255 * (0.3 + 0.62 * Math.sqrt(Math.min(1, lum * 2))))
    px[i] = px[i + 1] = px[i + 2] = v
  }
  g.putImageData(d, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.flipY = src.flipY
  t.colorSpace = src.colorSpace
  t.wrapS = src.wrapS
  t.wrapT = src.wrapT
  t.anisotropy = src.anisotropy
  return t
}

function ChromeDuck({ mats }: { mats: Mats }) {
  const p = standAt(DUCK)
  const { scene } = useGLTF(DUCK_GLB, false)
  const { model, chrome, greys } = useMemo(() => {
    const m = scene.clone(true)
    const box = new THREE.Box3().setFromObject(m)
    m.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
    const chrome: THREE.MeshStandardMaterial[] = []
    const greys: THREE.Texture[] = []
    m.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone()
      mat.metalness = 1
      mat.roughness = 0.12
      mat.roughnessMap = null
      mat.metalnessMap = null
      mat.envMapIntensity = 1.6
      // The scan's texture has the photo's pink and green reflections baked into it, and on a metal the
      // base colour tints every reflection: keep only its light and dark (the bottles, the creases), so
      // the chrome mirrors the room in neutral.
      const grey = mat.map && greyChrome(mat.map)
      if (grey) {
        mat.map = grey
        greys.push(grey)
      }
      // A little of its own (grey) tone lit by the room's light, so it stays a sculpture at night.
      mat.emissiveMap = mat.map
      mat.emissive.set('#ffffff')
      mesh.material = mat
      chrome.push(mat)
    })
    return { model: m, chrome, greys }
  }, [scene])
  useEffect(() => () => (chrome.forEach((x) => x.dispose()), greys.forEach((x) => x.dispose())), [chrome, greys])
  useFrame(() => {
    for (const x of chrome) x.emissiveIntensity = 0.12 * LAMP.ceiling
  })
  const { w, h, d } = DUCK_PLINTH
  return (
    <group position={[p.x, 0, p.z]} rotation-y={facing(p.x, p.z)}>
      <mesh position={[0, h / 2, 0]} material={mats.walnut}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      <mesh position={[0, h + 0.006, 0]} material={mats.brass}>
        <boxGeometry args={[w + 0.02, 0.012, d + 0.02]} />
      </mesh>
      <group position-y={h + 0.012}>
        <primitive object={model} />
      </group>
    </group>
  )
}

const FILES = [RUG.file, ...SKINS]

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
  const skins = loaded.slice(1)
  return (
    <group visible={inside}>
      <Rug tex={loaded[0]} mats={mats} />
      <GorillaCouch />
      {PLINTHS.map((at, i) => (
        <Plinth key={i} at={at} skins={skins.slice(i * 2, i * 2 + 2)} mats={mats} />
      ))}
      <ChromeDuck mats={mats} />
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
