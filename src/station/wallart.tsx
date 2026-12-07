import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { Graphics } from '../hub/client'
import { Blob } from './floor'
import { HOUSE, SCULPTURES } from './layout'
import { paintToyFace, PIECES as DRAWN, type FrameName, type Piece } from './artwork'
import { REPLACED } from './artplan'
import { useStation } from './stationStore'
import { LAMP } from '../lib/roomlight'
import { Decor } from './decor'

/**
 * Art on the back wall: eight framed pieces hung between the wall's uplights, and two companion
 * sculptures on plinths either side of the garage portal. The pictures are drawn in artwork.ts;
 * here each gets a mat and a frame, a picture light on an arm over it, and the soft pool of
 * light that arm would throw. They hang flat on the curved wall with their backs sunk a little
 * into it, so no corner floats off it and nothing coplanar fights. Hidden in Command, where the
 * wall they hang on is cut away.
 */

const R = HOUSE.r
/** The drawn pieces still hung: the ones Markus's own (art.tsx) have not taken the place of. */
// Only Markus's own pictures hang in the house (art.tsx, artplan.ts). The drawn pieces are no longer hung:
// their wall stays blank, its own finish running on. They stay in artwork.ts for the sculptures' faces.
const SHOW_DRAWN = false
const PIECES = SHOW_DRAWN ? DRAWN.filter((p) => !REPLACED.includes(p.id)) : []
const PPM: Record<Graphics, number> = { low: 300, high: 460, ultra: 640 }

type Style = { bar: string; liner: string; mat: string; matW: number; barW: number; metal: number; rough: number }
const STYLES: Record<FrameName, Style> = {
  white: { bar: '#ecebe6', liner: '#c9c5ba', mat: '#f6f4ee', matW: 0.07, barW: 0.04, metal: 0, rough: 0.45 },
  black: { bar: '#0c0c0e', liner: '#b8924c', mat: '#141416', matW: 0.05, barW: 0.045, metal: 0.25, rough: 0.35 },
  walnut: { bar: '#3b2616', liner: '#8c6b3a', mat: '#ece6d6', matW: 0.06, barW: 0.05, metal: 0, rough: 0.5 },
  brass: { bar: '#a8864a', liner: '#d8bd7a', mat: '#1a1a1c', matW: 0.05, barW: 0.045, metal: 0.85, rough: 0.32 },
}

/** How far a flat frame this wide stands off the curved wall at its middle, once its ends touch it. */
const sag = (width: number) => R - Math.sqrt(R * R - (width / 2) * (width / 2))

function paint(piece: Piece, graphics: Graphics) {
  const k = PPM[graphics]
  const c = document.createElement('canvas')
  c.width = Math.round(piece.w * k)
  c.height = Math.round(piece.h * k)
  const g = c.getContext('2d')!
  piece.draw(g, c.width, c.height)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// The pool of light a picture light throws on its picture: bright under the lamp, gone by the bottom.
function spillTexture() {
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 128)
  grad.addColorStop(0, 'rgba(255,214,160,1)')
  grad.addColorStop(0.35, 'rgba(255,214,160,0.35)')
  grad.addColorStop(1, 'rgba(255,214,160,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 4, 128)
  return new THREE.CanvasTexture(c)
}

function Framed({ piece, tex, spill, lamp, frame }: { piece: Piece; tex: THREE.Texture; spill: THREE.Texture; lamp: THREE.Material; frame: ReturnType<typeof useFrameMaterials> }) {
  const st = STYLES[piece.frame]
  const m = frame[piece.frame]
  const face = useRef<THREE.MeshStandardMaterial>(null)
  // The picture's own glow is a fill light: it goes down with the room's.
  useFrame(() => {
    if (face.current) face.current.emissiveIntensity = 0.75 * LAMP.ceiling
  })
  const { w, h } = piece
  const iw = w + 2 * st.matW
  const ih = h + 2 * st.matW
  const ow = iw + 2 * st.barW
  const oh = ih + 2 * st.barW
  const a = (piece.deg * Math.PI) / 180
  const x = R * Math.cos(a)
  const z = -R * Math.sin(a)
  const lampLen = Math.min(ow * 0.7, 1.1)
  // The wall curves in towards the room: set the frame out until its ends meet it, and let its bars reach back to the wall in the middle.
  const s = sag(ow)
  const depth = s + 0.06
  const zc = (0.04 - s - 0.02) / 2
  const arm = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, oh / 2 + 0.2, 0.02), new THREE.Vector3(0, oh / 2 + 0.25, 0.14), new THREE.Vector3(0, oh / 2 + 0.19, 0.27)]), 14, 0.01, 8), [oh])
  useEffect(() => () => arm.dispose(), [arm])
  const lw = 0.012
  return (
    <group position={[x - (x / R) * s, piece.y, z - (z / R) * s]} rotation-y={Math.atan2(-x, -z)}>
      <mesh position={[0, oh / 2 - st.barW / 2, zc]} material={m.bar}>
        <boxGeometry args={[ow, st.barW, depth]} />
      </mesh>
      <mesh position={[0, -oh / 2 + st.barW / 2, zc]} material={m.bar}>
        <boxGeometry args={[ow, st.barW, depth]} />
      </mesh>
      <mesh position={[-ow / 2 + st.barW / 2, 0, zc]} material={m.bar}>
        <boxGeometry args={[st.barW, oh - 2 * st.barW, depth]} />
      </mesh>
      <mesh position={[ow / 2 - st.barW / 2, 0, zc]} material={m.bar}>
        <boxGeometry args={[st.barW, oh - 2 * st.barW, depth]} />
      </mesh>
      <mesh position={[0, ih / 2 - lw / 2, 0]} material={m.liner}>
        <boxGeometry args={[iw, lw, 0.04]} />
      </mesh>
      <mesh position={[0, -ih / 2 + lw / 2, 0]} material={m.liner}>
        <boxGeometry args={[iw, lw, 0.04]} />
      </mesh>
      <mesh position={[-iw / 2 + lw / 2, 0, 0]} material={m.liner}>
        <boxGeometry args={[lw, ih - 2 * lw, 0.04]} />
      </mesh>
      <mesh position={[iw / 2 - lw / 2, 0, 0]} material={m.liner}>
        <boxGeometry args={[lw, ih - 2 * lw, 0.04]} />
      </mesh>
      <mesh position={[0, 0, (0.004 - s - 0.01) / 2]} material={m.bar}>
        <boxGeometry args={[iw - 0.004, ih - 0.004, s + 0.014]} />
      </mesh>
      <mesh position={[0, 0, 0.008]} material={m.mat}>
        <planeGeometry args={[iw - 2 * lw, ih - 2 * lw]} />
      </mesh>
      <mesh position={[0, 0, 0.0115]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial ref={face} map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.75} roughness={0.6} metalness={0} envMapIntensity={0.25} />
      </mesh>
      <mesh position={[0, h * 0.1, 0.0135]} renderOrder={2}>
        <planeGeometry args={[w, h * 0.8]} />
        <meshBasicMaterial map={spill} transparent opacity={0.08} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, oh / 2 + 0.2, (0.025 - s - 0.015) / 2]} material={m.fitting}>
        <boxGeometry args={[0.06, 0.1, s + 0.04]} />
      </mesh>
      <mesh geometry={arm} material={m.fitting} />
      <mesh position={[0, oh / 2 + 0.17, 0.29]} rotation-z={Math.PI / 2} material={m.fitting}>
        <capsuleGeometry args={[0.026, lampLen, 6, 14]} />
      </mesh>
      <mesh position={[0, oh / 2 + 0.145, 0.3]} material={lamp}>
        <boxGeometry args={[lampLen * 0.94, 0.006, 0.028]} />
      </mesh>
    </group>
  )
}

function useFrameMaterials() {
  const mats = useMemo(() => {
    const out = {} as Record<FrameName, { bar: THREE.Material; liner: THREE.Material; mat: THREE.Material; fitting: THREE.Material }>
    const fitting = new THREE.MeshStandardMaterial({ color: '#1a1a1d', metalness: 0.85, roughness: 0.3 })
    for (const [name, s] of Object.entries(STYLES) as [FrameName, Style][])
      out[name] = {
        bar: new THREE.MeshStandardMaterial({ color: s.bar, metalness: s.metal, roughness: s.rough, envMapIntensity: 0.6 }),
        liner: new THREE.MeshStandardMaterial({ color: s.liner, metalness: 0.7, roughness: 0.35 }),
        mat: new THREE.MeshStandardMaterial({ color: s.mat, roughness: 0.92, emissive: s.mat, emissiveIntensity: 0.1 }),
        fitting,
      }
    return out
  }, [])
  useEffect(
    () => () => {
      for (const m of Object.values(mats)) for (const k of ['bar', 'liner', 'mat'] as const) m[k].dispose()
    },
    [mats],
  )
  return mats
}

// ---------------------------------------------------------------- the companions

type V3 = [number, number, number]

function Limb({ from, to, r, material }: { from: V3; to: V3; r: number; material: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const d = b.clone().sub(a)
    const len = d.length()
    return { pos: a.clone().add(b).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), len }
  }, [from, to])
  return (
    <mesh position={pos} quaternion={quat} material={material}>
      <capsuleGeometry args={[r, Math.max(0.001, len - 2 * r), 8, 18]} />
    </mesh>
  )
}

type Toy = { skin: string; glove: string; ink: string }
const ARMS_DOWN = { l: [[-0.16, 0.74, 0], [-0.31, 0.48, 0.03]], r: [[0.16, 0.74, 0], [0.31, 0.48, 0.03]] } as const
const ARM_UP = { l: ARMS_DOWN.l, r: [[0.16, 0.74, 0], [0.33, 0.98, 0.04]] } as const
const LEG_L: [V3, V3] = [[-0.09, 0.42, 0], [-0.1, 0.1, 0.01]]
const LEG_R: [V3, V3] = [[0.09, 0.42, 0], [0.1, 0.1, 0.01]]

function Companion({ toy, wave }: { toy: Toy; wave: boolean }) {
  const skin = useMemo(() => new THREE.MeshPhysicalMaterial({ color: toy.skin, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.35, envMapIntensity: 0.9 }), [toy.skin])
  const glove = useMemo(() => new THREE.MeshPhysicalMaterial({ color: toy.glove, roughness: 0.45, clearcoat: 0.4, envMapIntensity: 0.9 }), [toy.glove])
  const face = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 512
    paintToyFace(c.getContext('2d')!, 1024, 512, toy.skin, toy.ink)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.35, envMapIntensity: 0.9 })
  }, [toy.skin, toy.ink])
  useEffect(
    () => () => {
      skin.dispose()
      glove.dispose()
      face.map?.dispose()
      face.dispose()
    },
    [skin, glove, face],
  )
  const arms = wave ? ARM_UP : ARMS_DOWN
  return (
    <group>
      {[LEG_L, LEG_R].map(([a, b], i) => (
        <Limb key={i} from={a} to={b} r={0.07} material={skin} />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.115, 0.055, 0.07]} scale={[1.05, 0.56, 1.6]} material={glove}>
          <sphereGeometry args={[0.09, 28, 18]} />
        </mesh>
      ))}
      <mesh position={[0, 0.58, 0]} scale={[1.12, 1.28, 0.92]} material={skin}>
        <sphereGeometry args={[0.2, 40, 28]} />
      </mesh>
      <Limb from={[...arms.l[0]] as V3} to={[...arms.l[1]] as V3} r={0.05} material={skin} />
      <Limb from={[...arms.r[0]] as V3} to={[...arms.r[1]] as V3} r={0.05} material={skin} />
      {[arms.l[1], arms.r[1]].map((p, i) => (
        <mesh key={i} position={[p[0], p[1] - 0.02, p[2]]} material={glove}>
          <sphereGeometry args={[0.072, 24, 18]} />
        </mesh>
      ))}
      <mesh position={[0, 0.98, 0]} scale={[1, 0.94, 0.96]} material={face}>
        <sphereGeometry args={[0.235, 48, 32]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.165, 1.16, 0]} rotation-z={-s * 0.55} scale={1.35}>
          <mesh rotation-z={Math.PI / 2} material={skin}>
            <capsuleGeometry args={[0.028, 0.1, 6, 12]} />
          </mesh>
          {[-1, 1].map((k) =>
            [-1, 1].map((j) => (
              <mesh key={`${k}${j}`} position={[k * 0.065, j * 0.034, 0]} material={skin}>
                <sphereGeometry args={[0.04, 18, 14]} />
              </mesh>
            )),
          )}
        </group>
      ))}
    </group>
  )
}

const TOYS: { toy: Toy; wave: boolean }[] = [
  { toy: { skin: '#e9e4d6', glove: '#f6f3ec', ink: '#0d0d10' }, wave: false },
  { toy: { skin: '#9fcbea', glove: '#f6f3ec', ink: '#0d0d10' }, wave: true },
]

/** Each sculpture's own light, from above and in front. It stays in the scene (dark) in Command so the room's light count never changes and nothing recompiles. */
function SculptureLight({ on }: { on: boolean }) {
  const target = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(0, 1.1, 0)
    return o
  }, [])
  const light = useRef<THREE.SpotLight>(null)
  useFrame(() => {
    if (light.current) light.current.intensity = on ? 26 * LAMP.ceiling : 0
  })
  return (
    <>
      <primitive object={target} />
      <spotLight ref={light} position={[0.1, 3.8, 1.8]} target={target} angle={0.4} penumbra={0.9} intensity={on ? 26 : 0} distance={7} decay={2} color="#ffe3c4" />
    </>
  )
}

/**
 * The bronze Batman statue left of the portal: Markus's photo of the public statue, made 3D
 * (public/station/hf/batman.glb, Hunyuan3D), 2.3 m tall with its own round base, on a dark stone drum.
 */
const BATMAN = '/station/hf/batman.glb'
const BATMAN_H = 2.3
const DRUM = { r: 0.82, h: 0.42 }

function BatmanStatue() {
  const { scene } = useGLTF(BATMAN, false)
  const { model, mats } = useMemo(() => {
    const m = scene.clone(true)
    const box = new THREE.Box3().setFromObject(m)
    const k = BATMAN_H / (box.max.y - box.min.y)
    m.scale.setScalar(k)
    m.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k)
    const mats: THREE.MeshStandardMaterial[] = []
    m.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      // Cast bronze: its own colours, more metal, a soft sheen; the room's reflections and its spot do the rest.
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone()
      mat.metalness = 0.75
      mat.roughness = 0.38
      mat.metalnessMap = null
      mat.roughnessMap = null
      mat.envMapIntensity = 1.3
      mat.emissiveMap = mat.map
      mat.emissive.set('#ffffff')
      mesh.material = mat
      mesh.castShadow = true
      mats.push(mat)
    })
    return { model: m, mats }
  }, [scene])
  useEffect(() => () => mats.forEach((x) => x.dispose()), [mats])
  useFrame(() => {
    for (const x of mats) x.emissiveIntensity = 0.12 * LAMP.ceiling
  })
  return <primitive object={model} />
}

function Sculptures({ inside }: { inside: boolean }) {
  const plinth = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e9e8e4', roughness: 0.4, metalness: 0.05, envMapIntensity: 0.6 }), [])
  const band = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b8924c', roughness: 0.3, metalness: 0.9 }), [])
  const stone = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#17181b', roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2 }), [])
  useEffect(
    () => () => {
      plinth.dispose()
      band.dispose()
      stone.dispose()
    },
    [plinth, band, stone],
  )
  return (
    <>
      {SCULPTURES.map((p) => (
        <group key={`light${p.deg}`} position={[p.x, 0, p.z]} rotation-y={Math.atan2(-p.x, -p.z)}>
          <SculptureLight on={inside} />
        </group>
      ))}
      {SCULPTURES.map((p, i) =>
        i === 0 ? (
          <group key={p.deg} position={[p.x, 0, p.z]} rotation-y={Math.atan2(-p.x, -p.z)} visible={inside}>
            <Blob radius={1.4} position={[0, 0, 0]} opacity={0.6} />
            <mesh position={[0, DRUM.h / 2, 0]} material={stone}>
              <cylinderGeometry args={[DRUM.r, DRUM.r + 0.03, DRUM.h, 64]} />
            </mesh>
            <mesh position={[0, DRUM.h + 0.006, 0]} material={band}>
              <cylinderGeometry args={[DRUM.r + 0.01, DRUM.r + 0.01, 0.012, 64]} />
            </mesh>
            <group position-y={DRUM.h + 0.012}>
              <Suspense fallback={null}>
                <BatmanStatue />
              </Suspense>
            </group>
          </group>
        ) : (
        <group key={p.deg} position={[p.x, 0, p.z]} rotation-y={Math.atan2(-p.x, -p.z)} visible={inside}>
          <Blob radius={1.0} position={[0, 0, 0]} opacity={0.6} />
          <mesh position={[0, 0.25, 0]} material={plinth}>
            <cylinderGeometry args={[0.4, 0.42, 0.5, 48]} />
          </mesh>
          <mesh position={[0, 0.505, 0]} material={[band, plinth, band]}>
            <cylinderGeometry args={[0.415, 0.415, 0.012, 48]} />
          </mesh>
          <mesh position={[0, 0.03, 0]} material={band}>
            <cylinderGeometry args={[0.425, 0.425, 0.012, 48]} />
          </mesh>
          <group position={[0, 0.505, 0]}>
            <Companion toy={TOYS[i].toy} wave={TOYS[i].wave} />
          </group>
        </group>
        ),
      )}
    </>
  )
}

export function WallArt({ graphics }: { graphics: Graphics }) {
  const inside = useStation((s) => s.mode !== 'command')
  const textures = useMemo(() => PIECES.map((p) => paint(p, graphics)), [graphics])
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures])
  const spill = useMemo(spillTexture, [])
  const lamp = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd49a').multiplyScalar(1.5), toneMapped: false }), [])
  const frame = useFrameMaterials()
  return (
    <group>
      <group visible={inside}>
        {PIECES.map((p, i) => (
          <Framed key={p.id} piece={p} tex={textures[i]} spill={spill} lamp={lamp} frame={frame} />
        ))}
      </group>
      <Sculptures inside={inside} />
      <Decor />
    </group>
  )
}
