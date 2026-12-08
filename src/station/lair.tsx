import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { useKeptTextures } from './keptload'
import * as THREE from 'three'
import { TOUCH, type Graphics } from '../hub/client'
import { SlidingDoor } from './balcony'
import { reactorState } from './shared'
import { useStation } from './stationStore'
import { GARAGE, HOUSE, inGarageFootprint, LAIR_V3, STAIR } from './layout'
import { Reflector } from './reflector'
import { VAULT, VAULT_Z } from './portaldoor'
import { ROOM, roomify, SKY_BASE } from './houselight'
import { LAMP, naturalGain } from '../lib/roomlight'

// The terrace's downlights, softer on its pale stone than indoors.
const TERRACE_WARM = { value: new THREE.Color() }
const ROOM_TINT = new THREE.Color()
const LED_WARM = new THREE.Color('#ffc890')
import { OUTDOOR } from './environment'
import { glowDot, landMaterial } from './coastland'
import { sector, splitByPlace } from './split'
import { SKY, SKY_COMMON } from './sky'
import { cutPortal } from './garage'
import { darkCoffer } from './starlight'

/**
 * The house: a round glass pavilion on a sea cliff. Polished travertine
 * floors round a black marble stage, board-formed concrete behind, a white
 * ceiling with a glowing coffer over the console, and the front half all
 * glass in slim black frames, its middle panel slid open onto a terrace with
 * an infinity pool, a glass balustrade and the roof cantilevered out over it.
 *
 * Modelled and lit in Blender (tools/blender/lair.py). Each stone, concrete
 * and plaster surface comes with a detail map (veins, pores, cracks, board
 * marks, crevices darkened) and a lightmap whose channels hold the house's
 * warm lights, JARVIS's light and the sky's light apart (houselight.ts), so
 * they're coloured live: the sky's by the real time of day, JARVIS's with
 * his state. The sun or moon shines in through the glass on top of that,
 * striped by the frames. Floor and stage add live mirror reflections on High
 * and Ultra; the pool's water and the glass are live shaders.
 *
 * In Command mode the roof and the nearest wall are cut away so the
 * overview can look in from above.
 */

// The v3 terrace (the default; layout.ts LAIR_V3, `?lair=v2` for the previous house) reads its own bake from /station/v3; `&clean=0` shows its ceiling and walls as baked, before tools/house_light.py.
const DIR = LAIR_V3 ? '/station/v3' : '/station'
const MODEL = LAIR_V3 ? `${DIR}/lair-v3-preview.glb` : '/station/lair.glb'
// Matches LM_SCALE in lair.py; π because three divides baked light by π.
const LIGHT_SCALE = 6 * Math.PI
const BAKED = ['floor', 'stage', 'deck', 'pool', 'wall_left', 'wall_front', 'wall_right', 'roof', 'pillars'] as const
// (The ground and the cliffs are shaded like the rest of the coast, coast.tsx;
// the garden is planted with game foliage, estate.tsx.)
const NORMALS = ['floor', 'stage', 'deck', 'wall_left', 'wall_front', 'wall_right'] as const
type Name = (typeof BAKED)[number] | 'steps' | 'furniture'
const BAKED_ALL: readonly Name[] = LAIR_V3 ? [...BAKED, 'steps', 'furniture'] : BAKED
const CLEANED = new Set<string>(LAIR_V3 && new URLSearchParams(location.search).get('clean') === '0' ? [] : ['roof', 'wall_left', 'wall_front', 'wall_right'])

function useMaps(graphics: Graphics) {
  const urls = [
    // The ceiling's and the walls' light is lossless and cleaned (tools/house_light.py): JPEG's blocks, at the lightmaps' gain, smudged round every downlight and mottled the coffer and the cove's band.
    ...BAKED_ALL.flatMap((n) => [`${DIR}/${n}_detail_${graphics}.jpg`, `${DIR}/${n}_light_${graphics}.${CLEANED.has(n) ? 'png' : 'jpg'}`]),
    ...NORMALS.map((n) => `${DIR}/${n}_normal_${graphics}.jpg`),
  ]
  // The set at this level; on a change of level the one on screen stays until the new one is in (keptload.tsx).
  const { tex, warm } = useKeptTextures(urls)
  const maps = useMemo(() => {
    const out = {} as Record<Name, { detail: THREE.Texture; light?: THREE.Texture; normal?: THREE.Texture }>
    let i = 0
    for (const n of BAKED_ALL) out[n] = { detail: tex[i++], light: tex[i++] }
    for (const n of NORMALS) out[n].normal = tex[i++]
    for (const t of tex) {
      t.flipY = false // glTF's UVs run top-down
      t.anisotropy = 8
      t.needsUpdate = true
    }
    for (const n of BAKED_ALL) {
      out[n].detail.colorSpace = THREE.SRGBColorSpace
      if (out[n].light) out[n].light.colorSpace = THREE.SRGBColorSpace
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tex])
  return { maps, warm }
}

const eye = new THREE.Vector3()
/**
 * Can the stone floor be seen at all? Not from inside the garage with the vault shut (its walls hide the
 * house, though the floor is still in the view's frustum), so its mirrored pass is skipped there (reflector.tsx).
 */
function floorSeen(camera: THREE.Camera) {
  eye.setFromMatrixPosition(camera.matrixWorld)
  return !(VAULT.open === 0 && eye.z > VAULT_Z && eye.y < GARAGE.height && inGarageFootprint(eye.x, eye.z))
}

/** A node's own placement, for drawing its geometry with our materials. */
const at = (o: THREE.Object3D) => ({ position: o.position, quaternion: o.quaternion, scale: o.scale })

/**
 * A floor for the mirror: drei's reflector takes the mesh's own +Z as the
 * mirror's normal and its origin as a point on it, so the slab is laid in
 * that frame — its top surface through the origin, facing +Z — and the mesh
 * turned back to lie flat at the top surface's height.
 */
function mirrorFloor(node: THREE.Mesh) {
  const g = node.geometry.clone()
  node.updateMatrixWorld()
  g.applyMatrix4(node.matrixWorld)
  g.computeBoundingBox()
  const top = g.boundingBox!.max.y
  g.translate(0, -top, 0)
  g.rotateX(Math.PI / 2)
  return { geometry: g, top }
}

/**
 * The cliff's rock folds over itself in places (lair.py's noise is sharper
 * than its mesh), which shows as thin dark shards. A few rounds of
 * smoothing that doesn't shrink (Taubin's) take the folds out and keep the
 * shape; the lip, where the ground meets it, stays put.
 */
function unfold(src: THREE.BufferGeometry) {
  const g = src.clone()
  const p = g.attributes.position as THREE.BufferAttribute
  // One point per position, so the seams in its UVs smooth as one surface.
  const ids = new Map<string, number>()
  const id = new Int32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`
    if (!ids.has(k)) ids.set(k, ids.size)
    id[i] = ids.get(k)!
  }
  const n = ids.size
  const pos = new Float32Array(n * 3)
  for (let i = 0; i < p.count; i++) pos.set([p.getX(i), p.getY(i), p.getZ(i)], id[i] * 3)
  const near = Array.from({ length: n }, () => new Set<number>())
  const tri = g.index!.array
  for (let t = 0; t < tri.length; t += 3)
    for (let a = 0; a < 3; a++)
      for (let b = 0; b < 3; b++) if (a !== b) near[id[tri[t + a]]].add(id[tri[t + b]])
  const lists = near.map((s) => [...s])
  const lipY = Math.max(...pos.filter((_, i) => i % 3 === 1)) - 0.4
  for (let it = 0; it < 8; it++) {
    const f = it % 2 ? -0.53 : 0.5
    const next = pos.slice()
    for (let v = 0; v < n; v++) {
      if (pos[v * 3 + 1] > lipY) continue
      const l = lists[v]
      for (let c = 0; c < 3; c++) {
        let sum = 0
        for (const u of l) sum += pos[u * 3 + c]
        next[v * 3 + c] += f * (sum / l.length - pos[v * 3 + c])
      }
    }
    pos.set(next)
  }
  for (let i = 0; i < p.count; i++) p.setXYZ(i, pos[id[i] * 3], pos[id[i] * 3 + 1], pos[id[i] * 3 + 2])
  // Normals shared across the seams too.
  const acc = new Float32Array(n * 3)
  const va = new THREE.Vector3()
  const vb = new THREE.Vector3()
  const vc = new THREE.Vector3()
  for (let t = 0; t < tri.length; t += 3) {
    va.fromBufferAttribute(p, tri[t])
    vb.fromBufferAttribute(p, tri[t + 1])
    vc.fromBufferAttribute(p, tri[t + 2])
    vc.sub(vb)
    vb.sub(va)
    vb.cross(vc)
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) acc[id[tri[t + k]] * 3 + c] += vb.getComponent(c)
  }
  const nrm = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    va.fromArray(acc, id[i] * 3).normalize()
    nrm.setXYZ(i, va.x, va.y, va.z)
  }
  return g
}

/** The light strips, split into the ones up in the ceiling and the rest. */
function splitByHeight(g: THREE.BufferGeometry, y: number) {
  const src = g.index ? g.toNonIndexed() : g
  const p = src.attributes.position
  const hi: number[] = []
  const lo: number[] = []
  for (let i = 0; i < p.count; i += 3) {
    const tri = [0, 1, 2].flatMap((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)])
    ;(Math.max(tri[1], tri[4], tri[7]) > y ? hi : lo).push(...tri)
  }
  const make = (a: number[]) => {
    const out = new THREE.BufferGeometry()
    out.setAttribute('position', new THREE.Float32BufferAttribute(a, 3))
    return out
  }
  return { high: make(hi), low: make(lo) }
}

const surfaceVert = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`

// Glass as glass: almost clear head-on, mirror-like at grazing angles;
// from inside it gives back the room (strongest at night), from outside
// the sky. Output premultiplied, so what's behind shows through.
const glassFrag = /* glsl */ `
${SKY_COMMON}
uniform vec3 uInterior;
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormal);
  if (dot(N, V) < 0.0) N = -N;
  float F = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  vec3 refl;
  if (length(cameraPosition.xz) < length(vWorld.xz) - 0.05) {
    refl = uInterior * (0.55 + 0.45 * smoothstep(-0.3, 0.5, R.y));
  } else {
    vec4 cl = clouds(R, 3);
    refl = mix(skyLut(R), cl.rgb, cl.a);
  }
  float smudge = vnoise(vWorld.xy * 3.0 + vWorld.z * 2.0) * vnoise(vWorld.zy * 7.0);
  // Rain on the glass: fine beads, and bigger drops running down it.
  float drops = 0.0;
  if (uRain > 0.02) {
    float u = atan(-vWorld.z, vWorld.x) * 15.0;
    vec2 g = vec2(u, vWorld.y) * vec2(9.0, 6.0);
    vec2 id = floor(g);
    vec2 f = fract(g);
    float h = hash12(id);
    if (h < uRain * 0.8) {
      float slide = fract(uTime * (0.05 + 0.2 * hash12(id + 5.0)) + h * 7.0);
      vec2 c = vec2(0.3 + 0.4 * hash12(id + 1.3), 1.0 - slide);
      float r = 0.1 + 0.08 * hash12(id + 9.1);
      float drop = smoothstep(r, r * 0.55, length((f - c) * vec2(1.0, 1.5)));
      float trail = smoothstep(0.04, 0.0, abs(f.x - c.x)) * step(c.y, f.y) * (1.0 - f.y) * 0.45;
      drops = max(drop, trail);
    }
    vec2 g2 = vec2(u, vWorld.y) * 30.0;
    vec2 id2 = floor(g2);
    vec2 o2 = vec2(hash12(id2), hash12(id2 + 2.0)) - 0.5;
    drops = max(drops, step(hash12(id2 + 17.0), uRain * 0.18) * smoothstep(0.16, 0.06, length(fract(g2) - 0.5 - o2 * 0.4)) * 0.45);
  }
  vec3 dropLight = skyLut(vec3(0.0, 1.0, 0.0)) * 1.2 + uInterior * 0.6;
  float a = clamp(F + 0.025 + smudge * 0.02 + drops * 0.22, 0.0, 1.0);
  gl_FragColor = vec4(refl * F + uInterior * smudge * 0.01 + dropLight * drops * 0.35, a);
}`

// The pool: rippling, reflecting the sky, aqua tiles seen through it with
// caustics dancing on them, and lit from below after dark.
const waterFrag = /* glsl */ `
${SKY_COMMON}
uniform vec3 uGlow;
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec2 p = vWorld.xz;
  float t = uTime;
  vec2 s = vec2(0.0);
  s += vec2(cos(p.x * 1.7 + t * 1.1), sin(p.y * 1.9 - t * 0.9)) * 0.02;
  s += vec2(sin(dot(p, vec2(2.3, 3.1)) + t * 1.7), cos(dot(p, vec2(-3.7, 2.2)) - t * 1.3)) * 0.012;
  s += (vec2(vnoise(p * 4.0 + t * 0.5), vnoise(p * 4.0 - t * 0.4)) - 0.5) * 0.03;
  s += (vec2(vnoise(p * 9.0 + t * 1.4), vnoise(p * 9.0 - t * 1.2 + 3.0)) - 0.5) * 0.02;
  // Raindrops landing: rings spreading on the surface.
  if (uRain > 0.02) {
    for (int k = 0; k < 2; k++) {
      vec2 g = p * (2.5 + float(k) * 1.7) + float(k) * 13.1;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5 - (vec2(hash12(id + 3.1), hash12(id + 7.7)) - 0.5) * 0.5;
      float h = hash12(id);
      float tt = fract(t * (0.7 + 0.5 * h) + h);
      float d = length(f);
      float ring = sin((d - tt * 0.45) * 55.0) * exp(-d * 6.0) * (1.0 - tt) * step(h, uRain);
      s += f / max(d, 1e-3) * ring * 0.09;
    }
  }
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
  float F = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  vec4 cl = clouds(R, 3);
  vec3 refl = mix(skyLut(R), cl.rgb, cl.a);
  float c1 = vnoise(p * 2.2 + vec2(t * 0.35, t * 0.2) + s * 20.0);
  float c2 = vnoise(p * 3.1 - vec2(t * 0.25, -t * 0.3) - s * 18.0);
  float caustic = pow(1.0 - abs(c1 - c2), 6.0);
  vec3 skyUp = skyLut(vec3(0.0, 1.0, 0.0));
  vec3 below = vec3(0.05, 0.36, 0.4) * (skyUp * 0.9 + uSunColor * 0.25 * max(uSun.y, 0.0) * (1.0 - 0.7 * cloudShadow(vWorld))) * (0.75 + 0.8 * caustic * (1.0 - 0.6 * uCloud));
  below += uGlow * (0.7 + 0.5 * caustic);
  vec3 c = mix(below, refl, F);
  c += uSunColor * pow(max(dot(R, uSun), 0.0), 900.0) * 30.0;
  gl_FragColor = vec4(c, 1.0);
}`

/**
 * lair.py lays two thin black trims across the ceiling, well in from the
 * glass; from the floor they read as cracks in it: the frames are drawn
 * without them. And the mullions at either end of the glass stand straight
 * where the pillars lean back towards the top, so the upper half of each
 * stood out from its pillar's face (its shadow baked on it): they're bent
 * to follow the face instead, a dark strip down the pillar from floor to
 * ceiling over their own shadow.
 */
// The pillar's face (lair.py: centred R + 0.25 out, 0.55 deep, its top leaning 0.45 back).
const pillarFace = (y: number) => HOUSE.r - 0.3 + (0.45 * y) / (HOUSE.ceiling + 0.3)
const MULLION_OUT = HOUSE.r + 0.07

function cleanFrames(node: THREE.Mesh) {
  const g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry
  node.updateMatrix()
  const back = node.matrix.clone().invert()
  const p = g.attributes.position
  const v = new THREE.Vector3()
  const c = new THREE.Vector3()
  const keep: number[] = []
  const bend = new Set<number>()
  for (let t = 0; t < p.count; t += 3) {
    c.set(0, 0, 0)
    for (let k = 0; k < 3; k++) c.addScaledVector(v.fromBufferAttribute(p, t + k).applyMatrix4(node.matrix), 1 / 3)
    const r = Math.hypot(c.x, c.z)
    if (c.y > HOUSE.ceiling - 0.05 && r < HOUSE.r - 1) continue
    if (Math.abs(c.z) < 0.15 && Math.abs(c.x) > HOUSE.r - 0.5 && c.y > 0.06 && c.y < HOUSE.ceiling - 0.08) bend.add(keep.length)
    keep.push(t)
  }
  const out = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(g.attributes)) {
    const arr = new Float32Array(keep.length * 3 * a.itemSize)
    keep.forEach((t, i) => {
      for (let k = 0; k < 3 * a.itemSize; k++) arr[i * 3 * a.itemSize + k] = a.array[t * a.itemSize + k]
    })
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized))
  }
  const pos = out.attributes.position
  for (const i of bend)
    for (let k = i * 3; k < i * 3 + 3; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(node.matrix)
      // Out along the glass's end line (+x at one end, −x at the other), in to the face.
      const side = Math.sign(v.x)
      v.x = side * (side * v.x - MULLION_OUT + pillarFace(v.y) - 0.005)
      v.applyMatrix4(back)
      pos.setXYZ(k, v.x, v.y, v.z)
    }
  return out
}

/**
 * v3 only: the stair's two lanterns and the dock's bollard. Their light on the treads and the dock is
 * in the bake (lair.py, warm channel); here each gets a tight glow at its frosted glass (no wider than the
 * lamp head and a little) and a short-range live light, so a warm pool shows round it at dusk.
 */
function StairLanterns({ at }: { at: [number, number, number][] }) {
  const halo = useMemo(
    () => new THREE.SpriteMaterial({ map: glowDot(), color: '#ffc58a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    [],
  )
  const lights = useRef<(THREE.PointLight | null)[]>([])
  useEffect(() => () => halo.dispose(), [halo])
  useFrame(() => {
    const dusk = Math.min(1, Math.max(0, (SKY.uExposure.value - 1.4) / 6))
    halo.opacity = 0.25 + 0.45 * dusk
    // The dock's bollard (the last) is the one light down there: stronger and wider, so its pool reads on the stone and the bench at dusk.
    lights.current.forEach((l, i) => {
      if (l) l.intensity = (i === at.length - 1 ? 1.6 : 0.6) * (0.6 + 3.4 * dusk)
    })
  })
  return (
    <group>
      {at.map((p, i) => (
        <group key={i}>
          <sprite material={halo} position={p} scale={i === at.length - 1 ? 0.34 : 0.26} renderOrder={3} />
          <pointLight ref={(l) => (lights.current[i] = l)} position={[p[0], p[1] - 0.05, p[2]]} color="#ffad5e" distance={i === at.length - 1 ? 7.5 : 3.2} decay={2} />
        </group>
      ))}
    </group>
  )
}

export function Lair({ graphics, reflector }: { graphics: Graphics; reflector: number }) {
  const { nodes } = useGLTF(MODEL, false) as unknown as { nodes: Record<string, THREE.Mesh> }
  // v3: what you walk on down the cliff (layout.ts walkable, stairDrop) comes from the bake itself.
  const [lanterns, setLanterns] = useState<[number, number, number][]>([])
  useEffect(() => {
    if (!LAIR_V3) return
    fetch(`${DIR}/stairs.json`)
      .then((r) => r.json())
      .then((d) => {
        STAIR.data = d
        setLanterns(d.lanterns ?? [])
      })
      .catch(() => {})
  }, [])
  // Walking up to a wall shows Low's own maps soft and their seams wide; on
  // a computer the next size up costs little. Phones keep Low's.
  const { maps, warm: nextMaps } = useMaps(graphics === 'low' && !TOUCH ? 'high' : graphics)
  const mode = useStation((s) => s.mode)
  const inside = mode !== 'command'
  const mats = useMemo(() => {
    const baked = (n: Name, o: THREE.MeshStandardMaterialParameters, own = {}) =>
      roomify(new THREE.MeshStandardMaterial({ map: maps[n].detail, lightMap: maps[n].light, lightMapIntensity: LIGHT_SCALE, normalMap: maps[n].normal ?? null, ...o }), own)
    const outdoor = (m: THREE.MeshStandardMaterial) => (OUTDOOR.add(m), m)
    return {
      deck: outdoor(baked('deck', { roughness: 0.45, normalScale: new THREE.Vector2(0.6, 0.6) }, { roomWarm: TERRACE_WARM })),
      pool: outdoor(baked('pool', { roughness: 0.25 }, { roomWarm: TERRACE_WARM })),
      wall_left: baked('wall_left', { roughness: 0.86, envMapIntensity: 0.25 }),
      // The back wall: the garage's portal is cut through it (garage.ts).
      wall_front: cutPortal(baked('wall_front', { roughness: 0.86, envMapIntensity: 0.25 })),
      wall_right: baked('wall_right', { roughness: 0.86, envMapIntensity: 0.25 }),
      // Dark up in the coffer for the starlight headliner (starlight.tsx).
      roof: roomify(darkCoffer(new THREE.MeshStandardMaterial({ map: maps.roof.detail, lightMap: maps.roof.light, lightMapIntensity: LIGHT_SCALE, roughness: 0.9, envMapIntensity: 0.2 }))),
      pillars: baked('pillars', { roughness: 0.32, metalness: 0.7, envMapIntensity: 1.2 }),
      // v3 only: the stone stair down the cliff and the dock.
      steps: LAIR_V3 ? outdoor(baked('steps', { roughness: 0.5 }, { roomWarm: TERRACE_WARM })) : null,
      // v3 only: the dock bench (teak on steel), the bollard and the lanterns' metal.
      furniture: LAIR_V3 ? outdoor(baked('furniture', { roughness: 0.42, metalness: 0.25 }, { roomWarm: TERRACE_WARM })) : null,
      terrain: landMaterial(),
      // lair.glb's cliff faces point into the island: drawn both sides, so
      // the rock the house stands on shows from the sea.
      cliff: Object.assign(landMaterial(), { side: THREE.DoubleSide }),
      frames: new THREE.MeshStandardMaterial({ color: '#0a0a0c', metalness: 0.85, roughness: 0.3 }),
      rail: outdoor(new THREE.MeshStandardMaterial({ color: '#c4c8cf', metalness: 1, roughness: 0.18 })),
      led: new THREE.MeshBasicMaterial({ color: LED_WARM.clone().multiplyScalar(2.4), toneMapped: false }),
      halo: new THREE.MeshBasicMaterial({ color: '#7c8bff', toneMapped: false }),
      edge: new THREE.MeshBasicMaterial({ color: '#7c8bff', toneMapped: false }),
      glass: new THREE.ShaderMaterial({
        vertexShader: surfaceVert,
        fragmentShader: glassFrag,
        uniforms: { ...SKY, uInterior: { value: new THREE.Color() } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
      water: new THREE.ShaderMaterial({ vertexShader: surfaceVert, fragmentShader: waterFrag, uniforms: { ...SKY, uGlow: { value: new THREE.Color() } } }),
    }
  }, [maps])
  const led = useMemo(() => (nodes.led_warm ? splitByHeight(nodes.led_warm.geometry, 2.5) : null), [nodes])
  const frames = useMemo(() => (nodes.frames ? cleanFrames(nodes.frames) : null), [nodes])
  const floors = useMemo(() => (['floor', 'stage'] as const).filter((n) => nodes[n]).map((n) => ({ n, ...mirrorFloor(nodes[n]) })), [nodes])
  // The cliff all round the island, in slices: only those in view are drawn.
  const cliff = useMemo(() => (nodes.cliff ? splitByPlace(unfold(nodes.cliff.geometry), sector(8)) : null), [nodes])
  const pool = HOUSE.pool

  useFrame(() => {
    const st = reactorState()
    TERRACE_WARM.value.copy(ROOM.roomWarm.value).multiplyScalar(0.15)
    // Markus's room light: the house's warm lights and the warm LEDs, scaled and tinted; JARVIS's and the sky's stay as they are.
    ROOM.roomLamp.value.setRGB(LAMP.ceiling * LAMP.r, LAMP.ceiling * LAMP.g, LAMP.ceiling * LAMP.b)
    // The sky's light through the glass is natural light: Daylight and the blinds scale it, and at night the master level gates it.
    ROOM.roomSky.value.copy(SKY_BASE).multiplyScalar(naturalGain(SKY.uNight.value))
    mats.led.color.copy(LED_WARM).multiplyScalar(2.4 * LAMP.ceiling).multiply(ROOM_TINT.setRGB(LAMP.r, LAMP.g, LAMP.b))
    // JARVIS's own light: the coffer's halo, the line round the stage, and
    // the light they throw on the room (the lightmaps' green).
    ROOM.roomJarvis.value.copy(st.color).multiplyScalar((0.55 + st.level * 0.9) * LAMP.master)
    mats.halo.color.copy(st.color).multiplyScalar(1.6 + st.level * 1.4)
    mats.edge.color.copy(st.color).multiplyScalar(1.1 + st.level)
    const dusk = Math.min(1, Math.max(0, (SKY.uExposure.value - 1.4) / 6))
    // The room in the glass stays faint, so the coast and the horizon read through it, day and night.
    mats.glass.uniforms.uInterior.value.copy(ROOM.roomWarm.value).multiplyScalar((0.02 + 0.05 * dusk) * LAMP.ceiling)
    mats.water.uniforms.uGlow.value.setRGB(0.05, 0.42, 0.5).multiplyScalar(0.06 + 0.5 * dusk)
    // After rain the terrace goes dark and glossy, puddled.
    const wet = SKY.uWet.value
    mats.deck.roughness = 0.45 - 0.33 * wet
    mats.deck.color.setScalar(1 - 0.3 * wet)
  })

  const stone = (n: 'floor' | 'stage') => {
    const m = maps[n]
    const common = { map: m.detail, lightMap: m.light, lightMapIntensity: LIGHT_SCALE, normalMap: m.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: n === 'stage' ? 0.26 : 0.32, metalness: 0.0, envMapIntensity: 0.45 }
    return reflector ? (
      <Reflector
        ref={(mat) => void (mat && roomify(mat))}
        active={floorSeen}
        {...common}
        resolution={reflector}
        // Honed stone, not a mirror: a soft, faint reflection, so what stands on it sits on it.
        blur={reflector >= 1024 ? [400, 200] : [300, 140]}
        mixBlur={1}
        mixStrength={n === 'stage' ? 0.8 : 0.55}
        mixContrast={1}
        mirror={0.3}
        depthScale={0.6}
        minDepthThreshold={0.4}
        maxDepthThreshold={1.3}
      />
    ) : (
      <meshStandardMaterial ref={(mat) => void (mat && roomify(mat))} {...common} />
    )
  }

  const show = (n: string) => inside || (n !== 'roof' && n !== 'wall_front')
  return (
    <group>
      {nextMaps}
      {floors.map(({ n, geometry, top }) => (
        <mesh key={`${n}-${reflector}`} geometry={geometry} position-y={top} rotation-x={-Math.PI / 2} receiveShadow>
          {stone(n)}
        </mesh>
      ))}
      {(['deck', 'pool', 'wall_left', 'wall_front', 'wall_right', 'roof', 'pillars', 'terrain', 'frames', 'rail'] as const).map((n) =>
        nodes[n] && show(n) ? <mesh key={n} geometry={n === 'frames' && frames ? frames : nodes[n].geometry} {...at(nodes[n])} material={mats[n]} receiveShadow={n === 'deck' || n === 'pool'} /> : null,
      )}
      {nodes.steps && mats.steps && show('deck') && <mesh geometry={nodes.steps.geometry} {...at(nodes.steps)} material={mats.steps} receiveShadow />}
      {nodes.furniture && mats.furniture && show('deck') && <mesh geometry={nodes.furniture.geometry} {...at(nodes.furniture)} material={mats.furniture} />}
      {lanterns.length > 0 && show('deck') && <StairLanterns at={lanterns} />}
      {cliff && nodes.cliff && show('cliff') && cliff.map((g, i) => <mesh key={`cliff${i}`} geometry={g} {...at(nodes.cliff)} material={mats.cliff} />)}
      {nodes.glass && <mesh geometry={nodes.glass.geometry} {...at(nodes.glass)} material={mats.glass} renderOrder={5} />}
      <SlidingDoor glass={mats.glass} />
      {led && nodes.led_warm && <mesh geometry={led.low} {...at(nodes.led_warm)} material={mats.led} />}
      {led && nodes.led_warm && inside && <mesh geometry={led.high} {...at(nodes.led_warm)} material={mats.led} />}
      {nodes.emit_stage && <mesh geometry={nodes.emit_stage.geometry} {...at(nodes.emit_stage)} material={mats.edge} />}
      {inside && nodes.emit_halo && <mesh geometry={nodes.emit_halo.geometry} {...at(nodes.emit_halo)} material={mats.halo} />}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.06} material={mats.water}>
        <ringGeometry args={[pool.r0, pool.r1, 64, 1, pool.a0, pool.a1 - pool.a0]} />
      </mesh>
    </group>
  )
}
