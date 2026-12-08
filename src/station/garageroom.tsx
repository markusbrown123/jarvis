import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Sparkles } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Graphics } from '../hub/client'
import { OUTDOOR } from './environment'
import { ARCADE, BEAMS, CAR_SPOTS, CASES, CEIL, darkEnd, DOOR, DOOR_TRY, GARAGE_OPEN, footprint, GQ, HERO, LIGHTS, LUMINOUS, noSun, SCONCE_Y, SCONCES, STORAGE, STRIPS, stripWorld, SWITCHES, TOOLS, useGarageData, type CarEntry } from './garage'
import { Car, SceneWarm, Suit } from './garagecars'
import { Blueprints, Lifts, Neon } from './garagedress'
import { buildHall, floorGeometry, GUN_LABELS, hallSolids, type HallPart } from './garagehall'
import { GarageSigns } from './garagesigns'
import { applyLevels, LIGHT, LV, makeFloor, makeGlows, makeProbes, makeZone, useGarageTextures, type Glows, type Zone, type ZoneName } from './garagemats'
import { enableReflect, makePlanar } from './garagereflect'
import { GRADE } from './cinegrade'
import { GARAGE, hallToWorld, SOLIDS, type Solid } from './layout'
import { motion } from './shared'
import { SKY_STATE } from './sky'
import { useStation } from './stationStore'
import { ArcadeScreen } from './arcadecabinet'
import { PortalDoor, VAULT } from './portaldoor'

/**
 * The garage behind the house, Batcave and Tony Stark's workshop in one, for
 * motivation (docs/GARAGE.md). A hall behind the house's back wall with a
 * long vehicle bay on polished dark concrete, a lit display wall of tools and
 * suit cases, a holographic workbench round an arc reactor, steel trusses and
 * strip lights under a high roof, haze, and a big roll-up door. What stands
 * in it comes from public/garage/cars.json.
 *
 * It is lit without a single real light: light probes per zone, emissive
 * strips, a floor that mirrors the strips analytically, light-pool decals.
 * From the desk it is behind the camera and not drawn; Focus hides it.
 */

// ---------------------------------------------------------------- small canvases

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** A soft round fall-off: light pools and contact shadows. */
const falloff = () =>
  canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(0.45, 'rgba(255,255,255,0.45)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 128, 128)
  })

/** The switches' levels (0..1) reach every light through this: each piece registers what to do when they change. */
const LEVELS = new Set<(main: number, led: number) => void>()
function useLevels(cb: (main: number, led: number) => void) {
  const ref = useRef(cb)
  ref.current = cb
  useEffect(() => {
    const f = (m: number, l: number) => ref.current(m, l)
    LEVELS.add(f)
    f(LV.main.value, LV.led.value)
    return () => void LEVELS.delete(f)
  }, [])
}

/** A schematic for the bench's screens and the hologram's blueprint: grids, rings, traces, labels. */
function schematic(seed: number, w = 512, h = 288) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = '#021219'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(70,220,255,0.18)'
    g.lineWidth = 1
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.stroke()
    }
    for (let x = 0; x < w; x += 24) line(x, 0, x, h)
    for (let y = 0; y < h; y += 24) line(0, y, w, y)
    g.strokeStyle = 'rgba(90,235,255,0.9)'
    g.lineWidth = 2
    const cx = w * (0.3 + 0.1 * (seed % 3))
    for (const r of [26, 48, 72, 100]) {
      g.beginPath()
      g.arc(cx, h / 2, r, 0.3 * seed, 0.3 * seed + 4.6)
      g.stroke()
    }
    g.beginPath()
    for (let x = w * 0.55; x < w - 16; x += 4) g.lineTo(x, h * 0.35 + Math.sin(x * 0.05 + seed) * 22 + Math.sin(x * 0.17 * seed) * 6)
    g.stroke()
    g.fillStyle = 'rgba(90,235,255,0.85)'
    for (let i = 0; i < 9; i++) g.fillRect(w * 0.55 + i * 24, h - 60 - ((i * 37 * seed) % 40), 14, 40 + ((i * 37 * seed) % 40))
    g.font = '600 15px "IBM Plex Mono", monospace'
    g.fillText(`ARC-0${seed}  ·  OUTPUT ${(2.4 + seed * 0.35).toFixed(2)} GJ`, 18, 28)
    g.fillText('STABILITY 99.' + (60 + seed * 7), w * 0.55, h - 14)
  })
}

/** The gun wall's labels: a small dark plate under each gun with its name in pale type and an amber rule, one texture per name. */
function GunLabels({ parts }: { parts: HallPart[] }) {
  const tex = useMemo(() => {
    void parts
    const by = new Map<string, THREE.Texture>()
    for (const l of GUN_LABELS)
      if (!by.has(l.text))
        by.set(
          l.text,
          canvasTexture(512, 72, (g) => {
            g.fillStyle = '#0d0f13'
            g.fillRect(0, 0, 512, 72)
            g.fillStyle = '#c99a3b'
            g.fillRect(0, 66, 512, 6)
            g.fillStyle = '#d9dde4'
            g.font = '600 30px "IBM Plex Mono", monospace'
            g.textAlign = 'center'
            g.textBaseline = 'middle'
            g.fillText(l.text, 256, 34)
          }),
        )
    return by
  }, [parts])
  useEffect(() => () => tex.forEach((t) => t.dispose()), [tex])
  return (
    <>
      {GUN_LABELS.map((l, i) => (
        <mesh key={i} position={[l.x, l.y, l.z]}>
          <planeGeometry args={[0.24, 0.034]} />
          <meshBasicMaterial map={tex.get(l.text)} color={new THREE.Color(0.55, 0.55, 0.55)} />
        </mesh>
      ))}
    </>
  )
}

/**
 * The gun wall's own light (the wall and counter are built in garagehall.ts on the near wall, mirrored):
 * the guns are black polymer, so under the ceiling alone they read as silhouettes. Three warm-neutral
 * spots half a metre out from the strip at the slatwall's head graze down along it and over the guns'
 * faces, so receivers, scopes and stocks catch their shape and edges (no separate fill: any light out in
 * front of the brushed slatwall shows in it as a glare); and two soft lamps under the counter's glass top,
 * pointing down so it lights the pistols on the felt and not the wall above. Follows the main lights.
 */
function GunWallLight() {
  const spots = useRef<(THREE.SpotLight | null)[]>([])
  const lamps = useRef<(THREE.SpotLight | null)[]>([])
  const { wash, felt } = useMemo(() => {
    // The gun wall is 3.2 m wide, after the 0.9 m cabinet at the storage run's start (garagehall.ts storageWall).
    const centre = STORAGE.r0 + 0.9 + 1.6
    const [cx] = hallToWorld(centre, 0)
    const wall = GARAGE.z0
    const wash = [-1.05, 0, 1.05].map((k) => {
      const [x] = hallToWorld(centre + k, 0)
      const target = new THREE.Object3D()
      target.position.set(x, 1.25, wall)
      return { pos: [x, STORAGE.top + 0.1, wall + 0.55] as [number, number, number], target }
    })
    const felt = [-0.8, 0.8].map((k) => {
      const t = new THREE.Object3D()
      t.position.set(cx + k, 0.6, wall + STORAGE.depth / 2)
      return t
    })
    return { wash, felt }
  }, [])
  useLevels((m) => {
    for (const s of spots.current) if (s) s.intensity = 4.5 * m
    for (const l of lamps.current) if (l) l.intensity = 0.9 * m
  })
  return (
    <>
      {wash.map((w, i) => (
        <group key={i}>
          <primitive object={w.target} />
          <spotLight ref={(l) => void (spots.current[i] = l)} position={w.pos} target={w.target} angle={0.75} penumbra={1} distance={3} decay={2} color="#ffe8d0" />
        </group>
      ))}
      {felt.map((t, i) => (
        <group key={i}>
          <primitive object={t} />
          <spotLight ref={(l) => void (lamps.current[i] = l)} position={[t.position.x, 0.92, t.position.z]} target={t} angle={1.3} penumbra={1} distance={1.6} decay={2} color="#fff2e2" />
        </group>
      ))}
    </>
  )
}

// ---------------------------------------------------------------- light shafts

const shaftVert = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying float vH;
void main() {
  #ifdef USE_INSTANCING
    mat4 im = instanceMatrix;
  #else
    mat4 im = mat4(1.0);
  #endif
  vec4 mv = modelViewMatrix * im * vec4(position, 1.0);
  vN = normalize(normalMatrix * mat3(im) * normal);
  vV = normalize(-mv.xyz);
  vH = uv.y;
  gl_Position = projectionMatrix * mv;
}`
const shaftFrag = /* glsl */ `
uniform vec3 uColour;
uniform float uFlip;
varying vec3 vN;
varying vec3 vV;
varying float vH;
void main() {
  float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
  float h = mix(vH, 1.0 - vH, uFlip);
  // Clamped: under MSAA the height is read just outside the triangle, below 0, and pow() of that is NaN, which
  // Bloom's blur spread over the whole frame (Ultra drew black).
  gl_FragColor = vec4(uColour * f * pow(clamp(h, 0.0, 1.0), 1.4), 1.0);
}`

/** Open cones of light: soft where they face you, gone at the edges, fading away from the fixture. */
function shaftMaterial(colour: THREE.Color, k: number, flip = 0) {
  return new THREE.ShaderMaterial({
    vertexShader: shaftVert,
    fragmentShader: shaftFrag,
    uniforms: { uColour: { value: colour.clone().multiplyScalar(k) }, uFlip: { value: flip } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
}

function Shafts({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(() => shaftMaterial(LIGHT.cool, 0.05), [])
  const geo = useMemo(() => new THREE.CylinderGeometry(0.1, 1.5, 6, 24, 1, true), [])
  useLevels((m) => mat.uniforms.uColour.value.copy(LIGHT.cool).multiplyScalar(0.05 * m))
  useEffect(() => {
    const m = ref.current
    if (!m) return
    const stride = Math.ceil(STRIPS.length / count)
    const picked = STRIPS.filter((p, i) => i % stride === 0 && p.tone === 'cool' && p.wid < 5)
    m.count = picked.length
    picked.forEach((s, i) => {
      const [x, z] = stripWorld(s)
      m.setMatrixAt(i, new THREE.Matrix4().setPosition(x, CEIL - 3, z))
    })
    m.instanceMatrix.needsUpdate = true
  }, [count])
  useEffect(() => () => (mat.dispose(), geo.dispose()), [mat, geo])
  return <instancedMesh ref={ref} args={[geo, mat, STRIPS.length]} frustumCulled={false} renderOrder={3} />
}

// ---------------------------------------------------------------- the work light over the tool wall

/**
 * The canopy's work light (garagehall.ts toolWall) as light, not a lamp: its wash down the pegboard behind the
 * tools, on the bench top and on the floor in front, additive like the floor's light pools and following the
 * main lights. No real light: one more would recompile every material and cost every pixel on Low.
 */
function BenchWash() {
  const tex = useMemo(falloff, [])
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    [tex],
  )
  const geo = useMemo(() => {
    const wall = -GARAGE.half
    const at = (g: THREE.BufferGeometry, right: number, y: number, deep: number) => {
      const [x, z] = hallToWorld(right, deep)
      return g.translate(x, y, z)
    }
    // The board faces the room (-x in the world); the bench top and the floor face up.
    const board = at(new THREE.PlaneGeometry(TOOLS.width + 0.6, 2.4).rotateY(-Math.PI / 2), wall + 0.0585, 2.3, TOOLS.deep)
    const bench = at(new THREE.PlaneGeometry(1.3, 3.0).rotateX(-Math.PI / 2), wall + 0.4, 0.952, TOOLS.deep)
    const floor = at(new THREE.PlaneGeometry(3.2, 5.4).rotateX(-Math.PI / 2), wall + 1.4, 0.021, TOOLS.deep)
    const g = mergeGeometries([board, bench, floor], false)
    ;[board, bench, floor].forEach((x) => x.dispose())
    return g
  }, [])
  useEffect(() => () => (mat.dispose(), geo.dispose(), tex.dispose()), [mat, geo, tex])
  useLevels((m) => mat.color.copy(LIGHT.cool).multiplyScalar(0.2 * (0.03 + 0.97 * m)))
  return <mesh geometry={geo} material={mat} renderOrder={2} />
}

// ---------------------------------------------------------------- decals: light pools and contact shadows

function Decals({ cars }: { cars: CarEntry[] }) {
  const tex = useMemo(falloff, [])
  const pool = useMemo(
    () => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    [tex],
  )
  const blob = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, color: '#000', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), [tex])
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), [])
  useLevels((m) => pool.color.setScalar(0.03 + 0.97 * m))
  const pools = useRef<THREE.InstancedMesh>(null)
  const blobs = useRef<THREE.InstancedMesh>(null)

  useEffect(() => {
    const m = pools.current
    if (!m) return
    const list: { x: number; z: number; sx: number; sz: number; c: THREE.Color }[] = []
    const add = (right: number, deep: number, sx: number, sz: number, c: THREE.Color, k: number) => {
      const [x, z] = hallToWorld(right, deep)
      list.push({ x, z, sx, sz, c: c.clone().multiplyScalar(k) })
    }
    for (const s of STRIPS) add(s.right, s.deep, s.wid + 3.2, s.len + 2.2, s.tone === 'cyan' ? LIGHT.cyan : LIGHT.cool, s.wid > 5 ? 0.05 : 0.09)
    for (const c of CASES) add(c.right, c.deep + 2.0, 3.6, 3.2, LIGHT.amber, 0.11)
    add(ARCADE.right, ARCADE.deep + 1.4, 2.6, 2.4, LIGHT.cyan, 0.14)
    add(HERO[0], HERO[1], 7, 7, LIGHT.cool, 0.12)
    add(0, 0.8, 8, 2.4, LIGHT.cyan, 0.12)
    m.count = list.length
    list.forEach((d, i) => {
      m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(d.x, 0.02, d.z), new THREE.Quaternion(), new THREE.Vector3(d.sx, 1, d.sz)))
      m.setColorAt(i, d.c)
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [])

  useEffect(() => {
    const m = blobs.current
    if (!m) return
    m.count = cars.length
    cars.forEach((c, i) => {
      const [x, z] = hallToWorld(c.pos[0], c.pos[1])
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (-c.rotation * Math.PI) / 180)
      m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.025, z), q, new THREE.Vector3(2.9 * c.scale, 1, 6.2 * c.scale)))
    })
    m.instanceMatrix.needsUpdate = true
  }, [cars])
  useEffect(() => () => (tex.dispose(), pool.dispose(), blob.dispose(), geo.dispose()), [tex, pool, blob, geo])

  return (
    <>
      <instancedMesh ref={pools} args={[geo, pool, 40]} frustumCulled={false} renderOrder={1} />
      <instancedMesh ref={blobs} args={[geo, blob, 24]} frustumCulled={false} renderOrder={2} />
    </>
  )
}

// ---------------------------------------------------------------- the ceiling

/**
 * A key light on the armour: from the ceiling a couple of metres out in front of its case, onto the
 * suit's chest, so it reads from the portal and down the hall. Follows the main lights. (In the case's
 * group: the suit's own frame, the case's front towards +z.)
 */
function CaseLight() {
  const light = useRef<THREE.SpotLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useLevels((m) => {
    if (light.current) light.current.intensity = 34 * m
  })
  return (
    <>
      <primitive object={target} position={[0, 1.2, 0]} />
      <spotLight ref={light} position={[0, CEIL - 0.35 - 0.35, 2.2]} target={target} angle={0.42} penumbra={0.8} distance={8} decay={2} color="#fff1df" />
    </>
  )
}

/** The black acoustic ceiling, the one big luminous section of white panels set in it, and the light that bleeds out of it. */
function Ceiling({ probe }: { probe: THREE.Texture }) {
  const parts = useMemo(() => {
    const grid = canvasTexture(256, 256, (g) => {
      g.fillStyle = '#15171b'
      g.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 2200; i++) {
        g.fillStyle = i % 3 ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.05)'
        g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5)
      }
      g.fillStyle = '#2d3037'
      for (const o of [0, 128]) {
        g.fillRect(o - 1.5, 0, 3, 256)
        g.fillRect(0, o - 1.5, 256, 3)
      }
    })
    grid.wrapS = grid.wrapT = THREE.RepeatWrapping
    grid.repeat.set((2 * GARAGE.half) / 1.2, GARAGE.depth / 1.2)
    // Four by four panels (1.2 × 0.6 m each), each lit a little differently, with a dark joint and a bright centre.
    const white = canvasTexture(1024, 512, (g) => {
      for (let ty = 0; ty < 4; ty++)
        for (let tx = 0; tx < 4; tx++) {
          const v = 0.88 + 0.12 * Math.random()
          const x = tx * 256
          const y = ty * 128
          const f = g.createRadialGradient(x + 128, y + 64, 6, x + 128, y + 64, 170)
          f.addColorStop(0, `rgb(${255 * v},${255 * v},${255 * v})`)
          f.addColorStop(1, `rgb(${205 * v},${214 * v},${232 * v})`)
          g.fillStyle = f
          g.fillRect(x, y, 256, 128)
        }
      g.fillStyle = '#6f7888'
      for (let i = 0; i < 4; i++) {
        g.fillRect(i * 256 - 2, 0, 4, 512)
        g.fillRect(0, i * 128 - 2, 1024, 4)
      }
    })
    white.wrapS = white.wrapT = THREE.RepeatWrapping
    white.repeat.set(LUMINOUS.wid / 4.8, LUMINOUS.len / 2.4)
    // The glow spilling out past the panel's edge: a soft falloff from a rectangle.
    const reach = 3.2
    const hw = LUMINOUS.wid / 2
    const hl = LUMINOUS.len / 2
    const halo = canvasTexture(256, 256, (g) => {
      const img = g.createImageData(256, 256)
      for (let y = 0; y < 256; y++)
        for (let x = 0; x < 256; x++) {
          const px = ((x + 0.5) / 256 - 0.5) * 2 * (hw + reach)
          const pz = ((y + 0.5) / 256 - 0.5) * 2 * (hl + reach)
          const d = Math.hypot(Math.max(Math.abs(px) - hw, 0), Math.max(Math.abs(pz) - hl, 0))
          const k = Math.round(255 * Math.exp(-(d * d) / 1.4))
          img.data.set([k, k, k, 255], (y * 256 + x) * 4)
        }
      g.putImageData(img, 0, 0)
    })
    halo.colorSpace = THREE.NoColorSpace
    const black = noSun(darkEnd(new THREE.MeshStandardMaterial({ map: grid, roughness: 0.95, metalness: 0, envMap: probe, envMapIntensity: 0.5 })))
    const lit = new THREE.MeshBasicMaterial({ map: white, color: new THREE.Color(1.5, 1.54, 1.68), toneMapped: false })
    const glow = new THREE.MeshBasicMaterial({ map: halo, color: new THREE.Color(0.36, 0.47, 0.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    const down = (w: number, l: number) => new THREE.PlaneGeometry(w, l).rotateX(Math.PI / 2)
    return { grid, white, halo, black, lit, glow, tiles: down(2 * GARAGE.half, GARAGE.depth), section: down(LUMINOUS.wid, LUMINOUS.len), spill: down(LUMINOUS.wid + 2 * reach, LUMINOUS.len + 2 * reach) }
  }, [probe])
  useLevels((m) => {
    parts.lit.color.setRGB(1.5 * (0.03 + 0.97 * m), 1.54 * (0.03 + 0.97 * m), 1.68 * (0.03 + 0.97 * m))
    parts.glow.color.setRGB(0.36 * m, 0.47 * m, 0.8 * m)
  })
  useEffect(() => () => (parts.grid.dispose(), parts.white.dispose(), parts.halo.dispose(), parts.black.dispose(), parts.lit.dispose(), parts.glow.dispose(), parts.tiles.dispose(), parts.section.dispose(), parts.spill.dispose()), [parts])
  const [lx, lz] = hallToWorld(LUMINOUS.right, LUMINOUS.deep)
  return (
    <>
      <mesh geometry={parts.tiles} material={parts.black} position={[0, CEIL, GARAGE.z0 + GARAGE.depth / 2]} />
      <mesh geometry={parts.section} material={parts.lit} position={[lx, CEIL - 0.012, lz]} />
      <mesh geometry={parts.spill} material={parts.glow} position={[lx, CEIL - 0.02, lz]} renderOrder={1} />
    </>
  )
}

// ---------------------------------------------------------------- haze

const hazeVert = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const hazeFrag = /* glsl */ `
uniform vec3 uCool;
uniform vec3 uPurple;
uniform vec3 uBlue;
uniform float uMain;
uniform float uLed;
varying vec3 vW;
void main() {
  float y = vW.y;
  vec3 c = uCool * uMain * 0.02 * smoothstep(0.0, ${CEIL.toFixed(1)}, y)
         + uPurple * uLed * 0.03 * exp(-abs(y - 5.3) * 0.9)
         + uBlue * uLed * 0.024 * exp(-y * 1.1);
  gl_FragColor = vec4(c, 1.0);
}`

/** A faint veil through the whole hall: pale from the ceiling's light, purple at the cove height, blue low down. Seen as the far faces of a box just inside the walls. */
function Haze() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: hazeVert,
        fragmentShader: hazeFrag,
        uniforms: { uCool: { value: LIGHT.cool }, uPurple: { value: LIGHT.purple }, uBlue: { value: LIGHT.steel }, uMain: LV.main, uLed: LV.led },
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <mesh position={[0, CEIL / 2 + 0.02, GARAGE.z0 + GARAGE.depth / 2]} material={mat} renderOrder={5} frustumCulled={false}>
      <boxGeometry args={[2 * GARAGE.half - 0.2, CEIL - 0.1, GARAGE.depth - 0.2]} />
    </mesh>
  )
}

const curtainFrag = /* glsl */ `
uniform vec3 uColour;
varying vec2 vUv;
void main() {
  float along = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
  gl_FragColor = vec4(uColour * pow(clamp(vUv.y, 0.0, 1.0), 2.4) * along, 1.0); // clamped for MSAA, as the shafts above
}`
const curtainVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

/** Sheets of light hanging from the gaps between the ceiling's dark beams: the light shafts of the Batcave's roof. */
function Curtains() {
  const mat = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: curtainVert, fragmentShader: curtainFrag, uniforms: { uColour: { value: new THREE.Color() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    [],
  )
  useLevels((m) => mat.uniforms.uColour.value.copy(LIGHT.cool).multiplyScalar(0.07 * m))
  useEffect(() => () => mat.dispose(), [mat])
  const gaps = useMemo(() => BEAMS.slice(0, -1).map((b, i) => (b + BEAMS[i + 1]) / 2).filter((g) => Math.abs(g) < LUMINOUS.wid / 2), [])
  const [, lz] = hallToWorld(0, LUMINOUS.deep)
  return (
    <>
      {gaps.map((g) => (
        <mesh key={g} position={[-g, CEIL - 2.5, lz]} rotation-y={Math.PI / 2} material={mat} renderOrder={4} frustumCulled={false}>
          <planeGeometry args={[LUMINOUS.len - 1, 5]} />
        </mesh>
      ))}
    </>
  )
}

// ---------------------------------------------------------------- the far door (locked) and the switches' labels

const SLATS = 28

/** The roll-up door at the far end. It is locked: trying it (E, walking) only shakes it, slat by slat, for a second or two. */
function LockedDoor({ zone }: { zone: Zone }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => new THREE.BoxGeometry(2 * DOOR.half - 0.1, DOOR.h / SLATS - 0.016, 0.06), [])
  const [x, z] = hallToWorld(DOOR.right, GARAGE.depth - 0.16)
  const rest = useRef(false)
  const m = useMemo(() => new THREE.Matrix4(), [])
  const e = useMemo(() => new THREE.Euler(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), [])
  const p = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => () => geo.dispose(), [geo])
  useFrame((st) => {
    const mesh = ref.current
    if (!mesh || VAULT.asleep) return
    const t = st.clock.elapsedTime - DOOR_TRY.at
    const amp = t >= 0 && t < 2.2 ? Math.exp(-t * 2.4) * 0.05 * motion() : 0
    if (amp === 0 && rest.current) return
    rest.current = amp === 0
    for (let i = 0; i < SLATS; i++) {
      const sh = amp * Math.sin(t * 64 + i * 1.9)
      p.set(x + sh, (i + 0.5) * (DOOR.h / SLATS), z + amp * 0.8 * Math.sin(t * 47 + i * 2.7))
      q.setFromEuler(e.set(0, 0, amp * 0.1 * Math.sin(t * 55 + i)))
      mesh.setMatrixAt(i, m.compose(p, q, one))
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geo, zone.steel, SLATS]} frustumCulled={false} />
}

/** "LEDS" and "MAIN" over the two wall switches. */
function SwitchLabels() {
  const tex = useMemo(
    () =>
      SWITCHES.map((sw) =>
        canvasTexture(256, 64, (g) => {
          g.font = '700 42px "Barlow Condensed", "Rajdhani", sans-serif'
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillStyle = '#dce8fa'
          g.fillText(sw.label.toUpperCase().split('').join(' '), 128, 34, 240)
        }),
      ),
    [],
  )
  useEffect(() => () => tex.forEach((t) => t.dispose()), [tex])
  return (
    <>
      {SWITCHES.map((sw, i) => {
        const [x, z] = hallToWorld(sw.right, 0.055)
        return (
          <mesh key={sw.kind} position={[x, sw.y + 0.4, z]}>
            <planeGeometry args={[0.5, 0.125]} />
            <meshBasicMaterial map={tex[i]} transparent toneMapped={false} color={new THREE.Color(0.85, 0.9, 1)} depthWrite={false} />
          </mesh>
        )
      })}
    </>
  )
}

// ---------------------------------------------------------------- blue LED parking outlines

/** One glowing blue outline on the floor under each car in cars.json, sized to the vehicle (a bike gets a small bay), like the slots in a private car gallery. */
function Slot({ list, w, l }: { list: CarEntry[]; w: number; l: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const haloRef = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo(() => {
    const t = 0.035
    const shape = new THREE.Shape()
    shape.moveTo(-w / 2, -l / 2)
    shape.lineTo(w / 2, -l / 2)
    shape.lineTo(w / 2, l / 2)
    shape.lineTo(-w / 2, l / 2)
    const hole = new THREE.Path()
    hole.moveTo(-w / 2 + t, -l / 2 + t)
    hole.lineTo(-w / 2 + t, l / 2 - t)
    hole.lineTo(w / 2 - t, l / 2 - t)
    hole.lineTo(w / 2 - t, -l / 2 + t)
    shape.holes.push(hole)
    const frame = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2)
    const pad = 0.9
    const halo = new THREE.PlaneGeometry(w + 2 * pad, l + 2 * pad).rotateX(-Math.PI / 2)
    const tex = canvasTexture(Math.round((w + 2 * pad) * 100), Math.round((l + 2 * pad) * 100), (g) => {
      g.strokeStyle = '#3d74ff'
      g.shadowColor = '#2f66ff'
      g.lineWidth = 5
      for (const blur of [34, 18]) {
        g.shadowBlur = blur
        g.strokeRect(pad * 100, pad * 100, w * 100, l * 100)
      }
    })
    const line = new THREE.MeshBasicMaterial({ color: LIGHT.steel.clone().multiplyScalar(0.5), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    const glow = new THREE.MeshBasicMaterial({ map: tex, color: LIGHT.steel.clone().multiplyScalar(0.15), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    return { frame, halo, tex, line, glow }
  }, [w, l])
  useEffect(() => () => (parts.frame.dispose(), parts.halo.dispose(), parts.tex.dispose(), parts.line.dispose(), parts.glow.dispose()), [parts])
  useLevels((_, lv) => {
    parts.line.color.copy(LIGHT.steel).multiplyScalar(0.5 * (0.01 + 0.99 * lv))
    parts.glow.color.copy(LIGHT.steel).multiplyScalar(0.15 * lv)
  })
  useEffect(() => {
    for (const m of [ref.current, haloRef.current]) {
      if (!m) continue
      m.count = list.length
      list.forEach((c, i) => {
        const [x, z] = hallToWorld(c.pos[0], c.pos[1])
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (-c.rotation * Math.PI) / 180)
        m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, m === ref.current ? 0.032 : 0.03, z), q, new THREE.Vector3(1, 1, 1)))
      })
      m.instanceMatrix.needsUpdate = true
    }
  }, [list])
  return (
    <>
      <instancedMesh ref={haloRef} args={[parts.halo, parts.glow, 24]} frustumCulled={false} renderOrder={2} />
      <instancedMesh ref={ref} args={[parts.frame, parts.line, 24]} frustumCulled={false} renderOrder={3} />
    </>
  )
}

/** The slots, one group per distinct vehicle footprint. The hero's turntable is round: no rectangle round it. */
function Slots({ cars }: { cars: CarEntry[] }) {
  const groups = useMemo(() => {
    const by = new Map<string, { w: number; l: number; list: CarEntry[] }>()
    for (const c of cars) {
      if (Math.hypot(c.pos[0] - HERO[0], c.pos[1] - HERO[1]) <= 1.2) continue
      const [fw, fl] = footprint(c)
      const w = Math.round((fw + 0.16) * 20) / 20
      const l = Math.round((fl + 0.24) * 20) / 20
      const key = `${w}x${l}`
      const g = by.get(key) ?? { w, l, list: [] }
      g.list.push(c)
      by.set(key, g)
    }
    return [...by.entries()]
  }, [cars])
  return (
    <>
      {groups.map(([key, g]) => (
        <Slot key={key} list={g.list} w={g.w} l={g.l} />
      ))}
    </>
  )
}

// ---------------------------------------------------------------- wall sconces

/** Small lights along the walls, each throwing a soft cone up and down the charcoal. */
function Sconces({ glows }: { glows: Glows }) {
  const bodies = useRef<THREE.InstancedMesh>(null)
  const slits = useRef<THREE.InstancedMesh>(null)
  const washes = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo(() => {
    const cone = canvasTexture(128, 256, (g) => {
      const img = g.createImageData(128, 256)
      for (let y = 0; y < 256; y++) {
        const t = 1 - y / 255
        const hw = 0.16 + 0.8 * Math.pow(t, 0.8)
        for (let x = 0; x < 128; x++) {
          const u = (x - 63.5) / 64 / hw
          const v = Math.pow(1 - t, 1.8) * Math.exp(-u * u * 2.4)
          const k = Math.round(255 * v)
          img.data.set([k, k, k, 255], (y * 128 + x) * 4)
        }
      }
      g.putImageData(img, 0, 0)
    })
    const wash = new THREE.MeshBasicMaterial({ map: cone, color: new THREE.Color(0.55, 0.68, 0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    const body = new THREE.MeshBasicMaterial({ color: '#07080a' })
    return { cone, wash, body, bodyGeo: new THREE.BoxGeometry(0.12, 0.4, 0.1), slitGeo: new THREE.BoxGeometry(0.09, 0.022, 0.012), washGeo: new THREE.PlaneGeometry(1.3, 2.3) }
  }, [])
  useLevels((m) => parts.wash.color.setRGB(0.55 * m, 0.68 * m, 0.9 * m))
  useEffect(() => () => (parts.cone.dispose(), parts.wash.dispose(), parts.body.dispose(), parts.bodyGeo.dispose(), parts.slitGeo.dispose(), parts.washGeo.dispose()), [parts])
  useEffect(() => {
    const [b, sl, w] = [bodies.current, slits.current, washes.current]
    if (!b || !sl || !w) return
    const up = new THREE.Vector3(0, 1, 0)
    SCONCES.forEach((c, i) => {
      const [x, z] = c.wall === 'left' ? hallToWorld(-GARAGE.half, c.at) : c.wall === 'right' ? hallToWorld(GARAGE.half, c.at) : c.wall === 'far' ? hallToWorld(c.at, GARAGE.depth) : hallToWorld(c.at, 0)
      const yaw = c.wall === 'left' ? -Math.PI / 2 : c.wall === 'right' ? Math.PI / 2 : c.wall === 'far' ? Math.PI : 0
      const q = new THREE.Quaternion().setFromAxisAngle(up, yaw)
      const n = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
      const at = (d: number, y: number) => new THREE.Vector3(x, y, z).addScaledVector(n, d)
      const one = new THREE.Vector3(1, 1, 1)
      b.setMatrixAt(i, new THREE.Matrix4().compose(at(0.05, SCONCE_Y), q, one))
      sl.setMatrixAt(i * 2, new THREE.Matrix4().compose(at(0.06, SCONCE_Y + 0.211), q, one))
      sl.setMatrixAt(i * 2 + 1, new THREE.Matrix4().compose(at(0.06, SCONCE_Y - 0.211), q, one))
      w.setMatrixAt(i * 2, new THREE.Matrix4().compose(at(0.014, SCONCE_Y + 0.22 + 1.15), q, one))
      w.setMatrixAt(i * 2 + 1, new THREE.Matrix4().compose(at(0.014, SCONCE_Y - 0.22 - 1.15), q, new THREE.Vector3(1, -1, 1)))
    })
    for (const m of [b, sl, w]) m.instanceMatrix.needsUpdate = true
  }, [])
  return (
    <>
      <instancedMesh ref={bodies} args={[parts.bodyGeo, parts.body, SCONCES.length]} frustumCulled={false} />
      <instancedMesh ref={slits} args={[parts.slitGeo, glows.cool, SCONCES.length * 2]} frustumCulled={false} />
      <instancedMesh ref={washes} args={[parts.washGeo, parts.wash, SCONCES.length * 2]} frustumCulled={false} renderOrder={1} />
    </>
  )
}

// ---------------------------------------------------------------- the workbench's hologram

// ---------------------------------------------------------------- the hall

const ZONE_KINDS = ['concrete', 'wall', 'steel', 'dark', 'carbon', 'rubber', 'tyre', 'glass', 'paintRed', 'paintYellow', 'plastic'] as const
const isZoneKind = (k: HallPart['kind']): k is (typeof ZONE_KINDS)[number] => (ZONE_KINDS as readonly string[]).includes(k)
const PART_MATERIAL = (zone: Zone, glows: Glows, kind: HallPart['kind']): THREE.Material => (isZoneKind(kind) ? zone[kind] : glows[kind])

const DEFAULT_SUITS = ['#b3202a', '#c9a227', '#1d4e89', '#3d3d46']

/**
 * Each car or bike as one rounded box over its body: its footprint (which carries the LED outline's margin)
 * less that margin, with corners rounded about as much as a car's, so its square corners stop you too.
 */
function carSolids(cars: CarEntry[]): Solid[] {
  return cars.map((c) => {
    const [x, z] = hallToWorld(c.pos[0], c.pos[1])
    const a = (-c.rotation * Math.PI) / 180
    const [across, along] = footprint(c)
    // The Tumbler turns on its turntable: its collider is the turntable's rim, the circle the car sweeps.
    if (c.model === 'tumbler') return [x, z, 3.62] as Solid
    const bike = c.model === 'supermoto' || c.model === 'naked'
    const margin = bike ? 0.15 : 0.12
    const r = bike ? 0.3 : 0.35
    return [x, z, Math.sin(a), Math.cos(a), Math.max(0, along / 2 - margin - r), Math.max(0, across / 2 - margin - r), r]
  })
}

export function Garage({ graphics }: { graphics: Graphics }) {
  const q = GQ[graphics]
  const focus = useStation((s) => s.focus)
  const gl = useThree((s) => s.gl)
  const data = useGarageData()
  const { sets: tex, warm: nextTextures } = useGarageTextures(q.tex)

  const probes = useMemo(() => makeProbes(gl, q.probe), [gl, q.probe])
  useEffect(() => () => probes.dispose(), [probes])
  const zones = useMemo(() => {
    const z = { bay: makeZone(tex, probes.probes.bay), wall: makeZone(tex, probes.probes.wall), bench: makeZone(tex, probes.probes.bench) } satisfies Record<ZoneName, Zone>
    return z
  }, [tex, probes])
  useEffect(() => () => Object.values(zones).forEach((z) => z.dispose()), [zones])
  const glows = useMemo(makeGlows, [])
  const accent = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d1a23a', metalness: 1, roughness: 0.28, envMap: probes.probes.wall, envMapIntensity: 1.6 }), [probes])

  const parts = useMemo(() => buildHall(), [])
  useEffect(() => () => parts.forEach((p) => p.geometry.dispose()), [parts])
  const floorGeo = useMemo(floorGeometry, [])
  const planar = useMemo(() => (graphics === 'low' ? null : makePlanar(graphics === 'ultra' ? 0.6 : 0.45)), [graphics])
  useEffect(() => () => planar?.dispose(), [planar])
  const floorMat = useMemo(() => makeFloor(tex.concrete, probes.probes.bay, graphics === 'low' ? 0.7 : 1, planar), [tex, probes, graphics, planar])
  const floorRef = useRef<THREE.Mesh>(null)
  const group = useRef<THREE.Group>(null)
  const camera = useThree((st) => st.camera)
  const shell = useMemo(() => {
    const roof = new THREE.MeshStandardMaterial({ color: '#1a1d23', roughness: 0.5, metalness: 0.7 })
    const wall = new THREE.MeshStandardMaterial({ color: '#2c2f35', roughness: 0.92 })
    OUTDOOR.add(roof)
    OUTDOOR.add(wall)
    return { roof, wall }
  }, [])
  useEffect(
    () => () => {
      OUTDOOR.delete(shell.roof)
      OUTDOOR.delete(shell.wall)
      shell.roof.dispose()
      shell.wall.dispose()
    },
    [shell],
  )

  // The house's back wall is open and the rear pavilion gone for as long as this is up.
  useEffect(() => {
    GARAGE_OPEN.value = focus ? 0 : 1
    return () => {
      GARAGE_OPEN.value = 0
    }
  }, [focus])

  // What can't be walked through, and what the cars are called.
  useEffect(() => {
    SOLIDS.length = 0
    SOLIDS.push(...hallSolids(), ...carSolids(data.cars))
    CAR_SPOTS.length = 0
    for (const c of data.cars) {
      const [x, z] = hallToWorld(c.pos[0], c.pos[1])
      CAR_SPOTS.push({ x, z, label: c.label })
    }
    return () => {
      SOLIDS.length = 0
      CAR_SPOTS.length = 0
    }
  }, [data])

  // Asleep behind the shut vault door (portaldoor.tsx): every mesh of the hall is left out of the main view, the
  // reflections and the shadow passes, the door and the hall's outer shell excepted. Lights stay, so nothing
  // recompiles on waking. Things that mount while it sleeps (a car arriving) are caught on the next sweep.
  // Before anything sleeps it is drawn once, culling off, behind the shut door (which hides it by depth): that
  // frame compiles its shaders and uploads its maps exactly as the frame pipeline draws them, so waking for the
  // first entry costs no compile or upload. Things that mount while it sleeps (a car arriving) get the same.
  const slept = useRef<THREE.Object3D[]>([])
  const sweepAt = useRef(-1)
  // What each mesh was last drawn with: a new material (the maps arriving rebuild them) is warmed again.
  const seen = useRef(new WeakMap<THREE.Object3D, unknown>())
  const warming = useRef<{ o: THREE.Object3D; culled: boolean }[]>([])
  // A light switching on anywhere (the cars' key light when the first car arrives) changes every lit shader:
  // everything is warmed again then.
  const lightCount = useRef(-1)
  useFrame((st) => {
    const g = group.current
    if (!g) return
    if (VAULT.asleep) {
      if (warming.current.length) {
        for (const { o, culled } of warming.current) ((o.frustumCulled = culled), (o.visible = false))
        warming.current = []
        return
      }
      if (st.clock.elapsedTime - sweepAt.current < 0.5) return
      sweepAt.current = st.clock.elapsedTime
      let lights = 0
      st.scene.traverseVisible((o) => void ((o as THREE.Light).isLight && lights++))
      if (lights !== lightCount.current) {
        lightCount.current = lights
        seen.current = new WeakMap()
        for (const o of slept.current) o.visible = true
        slept.current = []
      }
      const hide = (o: THREE.Object3D) => {
        if (o.name === 'vault' || o.name === 'shell') return
        // (A mesh that carries a light stays: hiding it would take the light with it and recompile every material.)
        const carriesLight = o.children.length > 0 && o.getObjectsByProperty('isLight', true).length > 0
        if (!carriesLight && ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite)) {
          if (!o.visible) return
          slept.current.push(o)
          if (seen.current.get(o) === (o as THREE.Mesh).material) o.visible = false
          else {
            seen.current.set(o, (o as THREE.Mesh).material)
            warming.current.push({ o, culled: o.frustumCulled })
            o.frustumCulled = false
          }
          return
        }
        for (const c of o.children) hide(c)
      }
      hide(g)
    } else if (slept.current.length) {
      for (const { o, culled } of warming.current) o.frustumCulled = culled
      warming.current = []
      for (const o of slept.current) o.visible = true
      slept.current = []
      sweepAt.current = -1
    }
  }, -1)

  // The switches ease the lights up and down; everything that glows follows.
  const lit = useRef(false)
  // A tier switch rebuilds the zones and the floor at full strength: apply the current light levels to the new ones.
  useEffect(() => {
    lit.current = false
  }, [zones, floorMat])
  useFrame((_, dt) => {
    if (VAULT.asleep) return
    const k = Math.min(1, dt * 6)
    let changed = !lit.current
    for (const key of ['main', 'led'] as const) {
      const to = LIGHTS[`${key}To`]
      if (LIGHTS[key] !== to) {
        LIGHTS[key] += (to - LIGHTS[key]) * k
        if (Math.abs(to - LIGHTS[key]) < 0.003) LIGHTS[key] = to
        changed = true
      }
    }
    if (changed) {
      lit.current = true
      LV.main.value = LIGHTS.main
      LV.led.value = LIGHTS.led
      applyLevels(glows, LIGHTS.main, LIGHTS.led)
      for (const z of Object.values(zones)) z.setMain(LIGHTS.main)
      floorMat.envMapIntensity = 1.1 * (0.2 + 0.8 * LIGHTS.main)
      LEVELS.forEach((f) => f(LIGHTS.main, LIGHTS.led))
    }
    if (planar) planar.state.dirty = true
    // The cinematic grade cools towards blue and violet while the camera is inside the hall.
    const inside = !focus && camera.position.z > GARAGE.z0 - 2 ? 1 : 0
    GRADE.garage += (inside - GRADE.garage) * Math.min(1, dt * 2)
  })
  // Things appear (cars load late), so the reflection layer is topped up every second or so, floor excepted.
  const layerAt = useRef(-1e9)
  useFrame((st) => {
    if (VAULT.asleep || !planar || st.clock.elapsedTime - layerAt.current < 1) return
    layerAt.current = st.clock.elapsedTime
    if (group.current) enableReflect(group.current, floorRef.current)
  })

  // The skylights follow the sky.
  const skyAt = useRef(-1e9)
  useFrame((st) => {
    if (VAULT.asleep || st.clock.elapsedTime - skyAt.current < 1) return
    skyAt.current = st.clock.elapsedTime
    const a = SKY_STATE.ambient
    glows.sky.color.setRGB(0.02 + a.r * 0.7, 0.04 + a.g * 0.7, 0.09 + a.b * 0.7)
  })

  const L = GARAGE.depth
  const T = GARAGE.wall
  const H = GARAGE.height
  const cx = GARAGE.z0 + L / 2
  const motto = data.motto
  const sign = useMemo(() => {
    if (!motto) return null
    const t = canvasTexture(2048, 256, (g) => {
      g.clearRect(0, 0, 2048, 256)
      g.font = '700 150px "Barlow Condensed", "Rajdhani", sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.shadowColor = 'rgba(70,220,255,0.9)'
      g.shadowBlur = 26
      g.fillStyle = '#c8f6ff'
      g.fillText(motto.toUpperCase().split('').join(' '), 1024, 132, 1980)
    })
    return t
  }, [motto])
  useEffect(() => () => sign?.dispose(), [sign])
  const screens = useMemo(() => [2, 3, 4].map((i) => schematic(i)), [])
  useEffect(() => () => screens.forEach((t) => t.dispose()), [screens])

  return (
    <group ref={group} visible={!focus}>
      {nextTextures}
      {parts.map((p) => (
        <mesh key={`${p.zone}${p.kind}`} geometry={p.geometry} material={PART_MATERIAL(zones[p.zone], glows, p.kind)} renderOrder={p.kind === 'glass' ? 4 : 0} />
      ))}
      <mesh ref={floorRef} geometry={floorGeo} material={floorMat} onBeforeRender={(r, sc, cam) => cam === camera && planar?.render(r, sc, cam)} />

      {/* Outside: the hall's dark shell, taking the real sun and moon. */}
      <mesh name="shell" position={[GARAGE.half + T + 0.02, (H + 0.3) / 2, cx]} rotation-y={Math.PI / 2} material={shell.wall}>
        <planeGeometry args={[L + 2 * T, H + 0.3]} />
      </mesh>
      <mesh name="shell" position={[-(GARAGE.half + T + 0.02), (H + 0.3) / 2, cx]} rotation-y={-Math.PI / 2} material={shell.wall}>
        <planeGeometry args={[L + 2 * T, H + 0.3]} />
      </mesh>
      <mesh name="shell" position={[0, (H + 0.3) / 2, GARAGE.z0 + L + T + 0.02]} material={shell.wall}>
        <planeGeometry args={[2 * (GARAGE.half + T), H + 0.3]} />
      </mesh>
      <mesh name="shell" position={[0, H + 0.32, cx]} rotation-x={-Math.PI / 2} material={shell.roof}>
        <planeGeometry args={[2 * (GARAGE.half + T), L + 2 * T]} />
      </mesh>

      {sign && (
        <mesh position={[-9.4, 4.95, GARAGE.z0 + L - 0.24]} rotation-y={Math.PI}>
          <planeGeometry args={[7.4, 0.925]} />
          <meshBasicMaterial map={sign} transparent toneMapped={false} color={new THREE.Color(2.2, 2.2, 2.2)} depthWrite={false} />
        </mesh>
      )}
      {screens.map((t, i) => {
        const [x, z] = hallToWorld(GARAGE.half - 0.07, 2.4 + i * 2.8)
        return (
          <mesh key={i} position={[x, 1.78, z]} rotation-y={Math.PI / 2}>
            <planeGeometry args={[2.1, 1.18]} />
            <meshBasicMaterial map={t} toneMapped={false} color={new THREE.Color(1.6, 1.6, 1.6)} />
          </mesh>
        )
      })}

      {/* The arcade's screen: Snake and Night Run, played at the cabinet (arcadecabinet.tsx). */}
      <ArcadeScreen />
      {/* The vault door in the portal: stays drawn while the hall sleeps behind it. */}
      <group name="vault">
        <PortalDoor />
      </group>
      {data.cases.map((c, i) => {
        const [x, z] = hallToWorld(CASES[i].right, CASES[i].deep + 0.55)
        return (
          <group key={i} position={[x, 0.35, z]}>
            <Suit colour={c.colour || DEFAULT_SUITS[i % DEFAULT_SUITS.length]} zone={zones.wall} glows={glows} accent={accent} detail={q.detail} />
            <CaseLight />
          </group>
        )
      })}
      {data.cars.map((c, i) => (
        <Car key={i} entry={c} zone={zones.bay} glows={glows} probe={probes.probes.bay} detail={q.detail} />
      ))}
      <Lifts cars={data.cars} zone={zones.bay} />
      <GunLabels parts={parts} />
      <GunWallLight />
      <GarageSigns />
      <Blueprints />
      <Neon />

      <Ceiling probe={probes.probes.bay} />
      <LockedDoor zone={zones.bay} />
      <SwitchLabels />
      <Curtains />
      <Haze />
      <Slots cars={data.cars} />
      <Sconces glows={glows} />
      <Decals cars={data.cars} />
      <BenchWash />
      <SceneWarm />
      {q.shafts > 0 && <Shafts count={q.shafts} />}
      {/* Keyed on the count: drei's Sparkles keeps its per-particle arrays when only the count changes. */}
      {q.dust > 0 && <Sparkles key={q.dust} count={q.dust} scale={[18, 5, 22]} position={[0, 3.2, cx]} size={1.4} speed={0.06} opacity={0.22} color="#bfe6ff" noise={1} />}
    </group>
  )
}
