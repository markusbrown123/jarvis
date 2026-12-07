import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { REAL_ART, type FrameStyle, type Piece } from './artplan'
import { GARAGE, HOUSE } from './layout'
import { useStation } from './stationStore'
import { LAMP } from '../lib/roomlight'

/**
 * Markus's own pictures (public/station/art), hung as gallery pieces: each at its image's exact
 * aspect, in its own frame (FRAMES: thin black by default, float, baroque, gold, walnut) with a
 * picture light on an arm over it and the soft pool that light throws on the wall. Most hang on
 * the house's back wall, salon-style on its west and east stretches; one hangs on the garage's far
 * wall, right of the roll-up door, above bare concrete. Two have depth: the lips piece's roll of
 * notes stands out of the canvas, and the ski impasto's face is a relief. Sources are at most 1223 px, loaded as they are. No real
 * lights, like the rest of the room: the pictures are lifted by their own emissive map.
 */

const R = HOUSE.r
const BAR = 0.028
const FRONT = 0.034
const PICTURE = 0.014

/**
 * Each frame style as rings of bars from the picture outwards: `b` the bar's width, `f` how far its face stands out
 * from the wall, `m` its material. `gap` is a dark reveal between picture and frame (a float frame), `lift` how far
 * the canvas stands forward of the backing, `skulls` the small silver skulls at a baroque frame's corners.
 */
type Ring = { b: number; f: number; m: 'bar' | 'gloss' | 'gold' | 'goldDark' | 'walnut' }
type Frame = { rings: Ring[]; gap?: number; lift?: number; skulls?: boolean }
const FRAMES: Record<FrameStyle, Frame> = {
  'thin-black': { rings: [{ b: BAR, f: FRONT, m: 'bar' }] },
  'float-black': { rings: [{ b: 0.032, f: 0.075, m: 'bar' }], gap: 0.035, lift: 0.03 },
  'baroque-black': {
    rings: [
      { b: 0.022, f: 0.05, m: 'gloss' },
      { b: 0.03, f: 0.085, m: 'gloss' },
      { b: 0.035, f: 0.07, m: 'gloss' },
      { b: 0.028, f: 0.095, m: 'gloss' },
      { b: 0.02, f: 0.06, m: 'gloss' },
    ],
    skulls: true,
  },
  'thin-gold': { rings: [{ b: 0.024, f: 0.032, m: 'gold' }] },
  'ornate-gold': {
    rings: [
      { b: 0.014, f: 0.045, m: 'goldDark' },
      { b: 0.03, f: 0.075, m: 'gold' },
      { b: 0.018, f: 0.06, m: 'goldDark' },
      { b: 0.034, f: 0.085, m: 'gold' },
      { b: 0.014, f: 0.05, m: 'goldDark' },
    ],
  },
  'walnut-gold': {
    rings: [
      { b: 0.012, f: 0.03, m: 'gold' },
      { b: 0.06, f: 0.055, m: 'walnut' },
    ],
  },
}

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

type Shared = { bar: THREE.Material; gloss: THREE.Material; gold: THREE.Material; goldDark: THREE.Material; walnut: THREE.Material; silver: THREE.Material; fitting: THREE.Material; lamp: THREE.Material; pool: THREE.Material; spill: THREE.Material; poolTex: THREE.Texture }

function useShared(): Shared {
  const s = useMemo<Shared>(() => {
    const poolTex = poolTexture()
    return {
      bar: new THREE.MeshStandardMaterial({ color: '#0d0d0f', metalness: 0.35, roughness: 0.38, envMapIntensity: 0.6 }),
      gloss: new THREE.MeshStandardMaterial({ color: '#08080a', metalness: 0.5, roughness: 0.16, envMapIntensity: 1.1 }),
      gold: new THREE.MeshStandardMaterial({ color: '#c9a04c', metalness: 1, roughness: 0.28, envMapIntensity: 1.2, emissive: '#3a2a0e' }),
      goldDark: new THREE.MeshStandardMaterial({ color: '#8a6a2c', metalness: 1, roughness: 0.4, envMapIntensity: 1, emissive: '#22180a' }),
      walnut: new THREE.MeshStandardMaterial({ color: '#2e1d12', metalness: 0.05, roughness: 0.45 }),
      silver: new THREE.MeshStandardMaterial({ color: '#d4d4d8', metalness: 1, roughness: 0.22, envMapIntensity: 1.4, emissive: '#2a2a2e' }),
      fitting: new THREE.MeshStandardMaterial({ color: '#1a1a1d', metalness: 0.85, roughness: 0.3 }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd49a').multiplyScalar(1.5), toneMapped: false }),
      pool: new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      spill: new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      poolTex,
    }
  }, [])
  useEffect(
    () => () => {
      for (const m of [s.bar, s.gloss, s.gold, s.goldDark, s.walnut, s.silver, s.fitting, s.lamp, s.pool, s.spill]) m.dispose()
      s.poolTex.dispose()
    },
    [s],
  )
  return s
}

function Gallery({ piece, tex, shared }: { piece: Piece; tex: THREE.Texture; shared: Shared }) {
  const img = tex.image as { width: number; height: number }
  const face = useRef<THREE.MeshStandardMaterial>(null)
  // The picture's own glow is a fill light: it goes down with the room's.
  useFrame(() => {
    // A relief glows less, so its own spot can shade the ridges of the paint.
    if (face.current) face.current.emissiveIntensity = (piece.relief ? 0.42 : 0.7) * LAMP.ceiling
  })
  const w = piece.w
  const h = (piece.w * img.height) / img.width
  const frame = FRAMES[piece.frame ?? 'thin-black']
  const gap = frame.gap ?? 0
  const lift = frame.lift ?? 0
  const rim = gap + frame.rings.reduce((t, r) => t + r.b, 0)
  const ow = w + 2 * rim
  const oh = h + 2 * rim
  const house = piece.at.wall === 'house'
  const s = house ? sag(ow) : 0
  // The picture's face: on the backing, or forward of it on its own canvas block (a float frame).
  const pz = PICTURE + (lift ? lift + 0.001 : 0)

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

  // Each ring's four bars, from the picture (and its reveal) outwards; top and bottom run the ring's full width.
  const bars: [number, number, number, number, Ring][] = []
  let iw = w + 2 * gap
  let ih = h + 2 * gap
  for (const r of frame.rings) {
    const W = iw + 2 * r.b
    const H = ih + 2 * r.b
    bars.push([0, H / 2 - r.b / 2, W, r.b, r], [0, -H / 2 + r.b / 2, W, r.b, r], [-W / 2 + r.b / 2, 0, r.b, ih, r], [W / 2 - r.b / 2, 0, r.b, ih, r])
    iw = W
    ih = H
  }
  const top = Math.max(...frame.rings.map((r) => r.f))
  return (
    <>
      {house && <mesh geometry={wallPool} material={shared.pool} position={[0, piece.y + gy, 0]} renderOrder={1} />}
      <group position={place.pos} rotation-y={place.yaw}>
        {!house && <mesh geometry={wallPool} material={shared.spill} position={[0, gy, 0.004]} renderOrder={1} />}
        {bars.map(([x, y, bw, bh, r], i) => (
          <mesh key={i} position={[x, y, (r.f - s - 0.02) / 2]} material={shared[r.m]}>
            <boxGeometry args={[bw, bh, s + r.f + 0.02]} />
          </mesh>
        ))}
        <mesh position={[0, 0, (PICTURE - s - 0.008) / 2]} material={shared.bar}>
          <boxGeometry args={[w + 2 * gap, h + 2 * gap, s + PICTURE]} />
        </mesh>
        {lift > 0 && (
          <mesh position={[0, 0, PICTURE + lift / 2]} material={shared.bar}>
            <boxGeometry args={[w, h, lift]} />
          </mesh>
        )}
        <mesh position={[0, 0, pz]}>
          {piece.relief ? <Relief file={piece.relief.file} w={w} h={h} /> : <planeGeometry args={[w, h]} />}
          <meshStandardMaterial ref={face} map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.7} roughness={0.6} metalness={0} envMapIntensity={0.25} />
        </mesh>
        {piece.relief && <ReliefMap file={piece.relief.file} depth={piece.relief.depth} face={face} />}
        {piece.roll && <Roll roll={piece.roll} w={w} h={h} z={pz} />}
        {frame.skulls &&
          [-1, 1].flatMap((sx) => [-1, 1].map((sy) => <Skull key={`${sx}${sy}`} at={[sx * (ow / 2 - 0.05), sy * (oh / 2 - 0.05), top + 0.012]} mat={shared.silver} />))}
        <mesh position={[0, h * 0.1, pz + (piece.relief?.depth ?? 0) + 0.003]} renderOrder={2}>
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

/** A finely divided plane for a relief picture; ReliefMap pushes it out. */
function Relief({ w, h }: { file: string; w: number; h: number }) {
  return <planeGeometry args={[w, h, 160, Math.round((160 * h) / w)]} />
}

/** Sets a relief picture's height image on its face's material: bright paint stands out, by up to `depth` metres. */
function ReliefMap({ file, depth, face }: { file: string; depth: number; face: React.RefObject<THREE.MeshStandardMaterial | null> }) {
  const map = useLoader(THREE.TextureLoader, `/station/art/${file}`)
  useEffect(() => {
    const m = face.current
    if (!m) return
    m.displacementMap = map
    m.displacementScale = depth
    // Displacement moves the surface but not its shading; the same height image as a bump map shades every ridge.
    m.bumpMap = map
    m.bumpScale = 4
    m.needsUpdate = true
  }, [map, depth, face])
  return null
}

/** The end of a roll of notes: tight rings of paper, darker at the core. */
function rollEndTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#cfc4a0'
  g.fillRect(0, 0, 256, 256)
  for (let r = 126; r > 10; r -= 3.2) {
    g.strokeStyle = r % 2 < 1 ? '#9d936f' : '#e2d8b6'
    g.lineWidth = 1.4
    g.beginPath()
    g.arc(128, 128, r, 0, Math.PI * 2)
    g.stroke()
  }
  g.fillStyle = '#2a2417'
  g.beginPath()
  g.arc(128, 128, 12, 0, Math.PI * 2)
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** The rolled $100s standing out of the lips piece: its printed front from the picture, plain paper behind, the rolled end showing. */
function Roll({ roll, w, h, z }: { roll: NonNullable<Piece['roll']>; w: number; h: number; z: number }) {
  const band = useLoader(THREE.TextureLoader, `/station/art/${roll.band}`)
  const r = roll.r * h
  const len = (roll.x1 - roll.x0) * w
  const cx = (roll.x0 + roll.x1) / 2 * w - w / 2
  const cy = h / 2 - roll.y * h
  const { mats, end } = useMemo(() => {
    band.colorSpace = THREE.SRGBColorSpace
    const end = rollEndTexture()
    const glow = (map: THREE.Texture | null, color = '#ffffff') =>
      new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: map ? '#ffffff' : color, color, roughness: 0.8, metalness: 0, envMapIntensity: 0.08 })
    return { mats: [glow(band), glow(null, '#cbbf98'), glow(end)], end }
  }, [band])
  useEffect(() => () => {
    mats.forEach((m) => m.dispose())
    end.dispose()
  }, [mats, end])
  useFrame(() => {
    mats[0].emissiveIntensity = 0.42 * LAMP.ceiling
    mats[1].emissiveIntensity = 0.2 * LAMP.ceiling
    mats[2].emissiveIntensity = 0.36 * LAMP.ceiling
  })
  // Lying along x: the cylinder's top end points right. Its front half (from the top round to the bottom) carries the print.
  return (
    <group position={[cx, cy, z + r * 0.55]} rotation-z={-Math.PI / 2}>
      <mesh material={mats[0]}>
        <cylinderGeometry args={[r, r, len, 48, 1, true, -Math.PI / 2, Math.PI]} />
      </mesh>
      <mesh material={mats[1]}>
        <cylinderGeometry args={[r, r, len, 48, 1, true, Math.PI / 2, Math.PI]} />
      </mesh>
      {[1, -1].map((k) => (
        <mesh key={k} position-y={(k * len) / 2} rotation-x={-k * Math.PI / 2} material={mats[2]}>
          <circleGeometry args={[r, 48]} />
        </mesh>
      ))}
    </group>
  )
}

/** A small silver skull for a baroque frame's corner, facing out. */
function Skull({ at, mat }: { at: [number, number, number]; mat: THREE.Material }) {
  return (
    <group position={at}>
      <mesh material={mat} scale={[0.9, 1, 0.85]}>
        <sphereGeometry args={[0.04, 20, 14]} />
      </mesh>
      <mesh material={mat} position={[0, -0.036, 0.012]}>
        <boxGeometry args={[0.042, 0.026, 0.036]} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.015, -0.002, 0.03]}>
          <sphereGeometry args={[0.011, 10, 8]} />
          <meshBasicMaterial color="#050505" />
        </mesh>
      ))}
    </group>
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
