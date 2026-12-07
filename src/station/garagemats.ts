import { useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { BENCH, darkEnd, noSun, STRIP_Y, STRIPS, stripWorld, type GarageQuality } from './garage'
import { GARAGE } from './layout'

/**
 * The garage's materials: the four PBR texture sets (tools/textures/garage.py),
 * the light probes that light each zone, and the polished floor whose shader
 * traces the reflection of the ceiling strips.
 */

const SETS = ['concrete', 'steel', 'carbon', 'rubber'] as const
const KINDS = ['albedo', 'orm', 'normal'] as const
export type SetName = (typeof SETS)[number]
export type TexSet = { albedo: THREE.Texture; orm: THREE.Texture; normal: THREE.Texture }

/** Every set at this size, repeating, anisotropic and in the right colour space. */
export function useGarageTextures(size: GarageQuality['tex']) {
  const urls = SETS.flatMap((n) => KINDS.map((k) => `/station/garage_${n}_${k}_${size}.jpg`))
  const loaded = useLoader(THREE.TextureLoader, urls)
  return useMemo(() => {
    const out = {} as Record<SetName, TexSet>
    SETS.forEach((n, i) => {
      const [albedo, orm, normal] = loaded.slice(i * 3, i * 3 + 3)
      for (const t of [albedo, orm, normal]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = 8
        t.needsUpdate = true
      }
      albedo.colorSpace = THREE.SRGBColorSpace
      out[n] = { albedo, orm, normal }
    })
    return out
  }, [loaded])
}

// ---------------------------------------------------------------- light probes

export type ZoneName = 'bay' | 'wall' | 'bench'
/** How much of each light a zone's probe sees. */
const WEIGHTS: Record<ZoneName, { cool: number; amber: number; cyan: number; at: [number, number, number] }> = {
  bay: { cool: 1, amber: 0.35, cyan: 0.5, at: [0, 1.5, 13] },
  wall: { cool: 0.5, amber: 2.4, cyan: 0.2, at: [6.5, 1.7, 13] },
  bench: { cool: 0.5, amber: 0.2, cyan: 2.6, at: [-7, 1.6, 19] },
}

export const LIGHT = {
  cool: new THREE.Color(0.55, 0.8, 1.0),
  amber: new THREE.Color(1.0, 0.56, 0.16),
  cyan: new THREE.Color(0.1, 0.85, 1.0),
  /** The LED outline round each car's slot. */
  blue: new THREE.Color(0.16, 0.4, 1.0),
}

/**
 * The hall as a stand-in room (a box with its strips and coloured lights, in
 * world directions: x = −right, z = deep), rendered once into image-based
 * light per zone. Nothing here is drawn on screen.
 */
export function makeProbes(gl: THREE.WebGLRenderer, size: number) {
  const pmrem = new THREE.PMREMGenerator(gl)
  const targets: THREE.WebGLRenderTarget[] = []
  const probes = {} as Record<ZoneName, THREE.Texture>
  const H = GARAGE.height
  const L = GARAGE.depth
  const W = GARAGE.half * 2
  for (const zone of Object.keys(WEIGHTS) as ZoneName[]) {
    const w = WEIGHTS[zone]
    const s = new THREE.Scene()
    const glow = (c: THREE.Color, k: number) => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k), side: THREE.DoubleSide })
    const room = new THREE.Mesh(new THREE.BoxGeometry(W, H, L), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.06, 0.068, 0.085), side: THREE.BackSide }))
    room.position.set(0, H / 2, L / 2)
    s.add(room)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.012, 0.013, 0.016) }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0.02, L / 2)
    s.add(floor)
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(g, m)
      o.position.set(x, y, z)
      s.add(o)
    }
    for (const st of STRIPS) {
      const c = st.tone === 'cyan' ? LIGHT.cyan : LIGHT.cool
      const k = (st.tone === 'cyan' ? w.cyan : w.cool) * 8 * st.k
      put(new THREE.BoxGeometry(st.wid, 0.06, st.len), glow(c, k), -st.right, STRIP_Y, st.deep)
    }
    // Amber coves along the display wall (the left wall, x = +11) and either side of the portal.
    put(new THREE.BoxGeometry(0.1, 0.12, L - 2), glow(LIGHT.amber, w.amber * 3), W / 2 - 0.1, 0.35, L / 2)
    put(new THREE.BoxGeometry(0.1, 0.12, L - 2), glow(LIGHT.amber, w.amber * 3), W / 2 - 0.1, 3.9, L / 2)
    put(new THREE.BoxGeometry(W - 2, 0.12, 0.1), glow(LIGHT.amber, w.amber * 1.5), 0, 0.35, 0.2)
    // The hologram's glow over the bench.
    put(new THREE.SphereGeometry(0.9, 12, 8), glow(LIGHT.cyan, w.cyan * 6), -BENCH.island[0], 1.5, BENCH.island[1])
    const rt = pmrem.fromScene(s, 0.04, 0.1, 100, { size, position: new THREE.Vector3(...w.at) })
    targets.push(rt)
    probes[zone] = rt.texture
    s.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose()
        ;(o.material as THREE.Material).dispose()
      }
    })
  }
  pmrem.dispose()
  return {
    probes,
    dispose: () => targets.forEach((t) => t.dispose()),
  }
}

// ---------------------------------------------------------------- materials

type PbrOptions = { color?: THREE.ColorRepresentation; roughness?: number; metalness?: number; normal?: number; env?: number; envMap: THREE.Texture }

function pbr(t: TexSet, o: PbrOptions) {
  return noSun(
    new THREE.MeshStandardMaterial({
      color: o.color ?? '#ffffff',
      map: t.albedo,
      aoMap: t.orm,
      roughnessMap: t.orm,
      metalnessMap: t.orm,
      normalMap: t.normal,
      normalScale: new THREE.Vector2(o.normal ?? 1, o.normal ?? 1),
      roughness: o.roughness ?? 1,
      metalness: o.metalness ?? 1,
      envMap: o.envMap,
      envMapIntensity: o.env ?? 1,
    }),
  )
}

/** Clear-coated: carbon fibre and car paint. */
function coated(t: TexSet | null, o: PbrOptions & { clearcoat?: number }) {
  const m = new THREE.MeshPhysicalMaterial({
    color: o.color ?? '#ffffff',
    roughness: o.roughness ?? 0.3,
    metalness: o.metalness ?? 0,
    clearcoat: o.clearcoat ?? 1,
    clearcoatRoughness: 0.06,
    envMap: o.envMap,
    envMapIntensity: o.env ?? 1,
  })
  if (t) {
    m.map = t.albedo
    m.aoMap = t.orm
    m.roughnessMap = t.orm
    m.metalnessMap = t.orm
    m.normalMap = t.normal
    m.normalScale.set(o.normal ?? 1, o.normal ?? 1)
    m.roughness = 1 * (o.roughness ?? 1)
  }
  return noSun(m)
}

/** The surfaces of one zone, lit by that zone's probe. */
export function makeZone(t: Record<SetName, TexSet>, envMap: THREE.Texture) {
  const paintCache = new Map<string, THREE.MeshPhysicalMaterial>()
  return {
    concrete: pbr(t.concrete, { color: new THREE.Color(3.4, 3.4, 3.6), roughness: 1, metalness: 0, normal: 0.6, env: 2.0, envMap }),
    wall: darkEnd(pbr(t.concrete, { color: new THREE.Color(0.95, 0.97, 1.05), roughness: 1, metalness: 0, normal: 0.35, env: 1.1, envMap })),
    steel: pbr(t.steel, { color: '#c9ced6', roughness: 0.9, metalness: 1, normal: 0.5, env: 1.4, envMap }),
    dark: pbr(t.steel, { color: '#4a4e57', roughness: 1.0, metalness: 1, normal: 0.5, env: 1.4, envMap }),
    carbon: coated(t.carbon, { color: '#ffffff', roughness: 1, normal: 0.8, env: 1.5, envMap }),
    rubber: pbr(t.rubber, { color: new THREE.Color(1.6, 1.6, 1.7), roughness: 1, metalness: 0, normal: 1.0, env: 0.9, envMap }),
    glass: noSun(
      new THREE.MeshPhysicalMaterial({ color: '#8fb4d6', transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0, envMap, envMapIntensity: 2.6, depthWrite: false, side: THREE.DoubleSide }),
    ),
    rim: noSun(new THREE.MeshStandardMaterial({ color: '#b8bec9', roughness: 0.22, metalness: 1, envMap, envMapIntensity: 1.6 })),
    tyre: pbr(t.rubber, { color: new THREE.Color(1.2, 1.2, 1.25), roughness: 1, metalness: 0, normal: 0.5, env: 0.6, envMap }),
    carGlass: noSun(new THREE.MeshPhysicalMaterial({ color: '#06080c', roughness: 0.05, metalness: 0.9, clearcoat: 1, envMap, envMapIntensity: 2.2 })),
    paint: (colour: string) => {
      let m = paintCache.get(colour)
      if (!m) {
        m = coated(null, { color: colour, roughness: 0.32, metalness: 0.55, env: 1.5, envMap })
        paintCache.set(colour, m)
      }
      return m
    },
    dispose: () => paintCache.forEach((m) => m.dispose()),
  }
}
export type Zone = ReturnType<typeof makeZone>

/** Things that glow by themselves: HDR, past the bloom threshold, never tone-mapped away. */
export function makeGlows() {
  const glow = (c: THREE.Color, k: number) => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k), toneMapped: false })
  return {
    cool: glow(LIGHT.cool, 3.4),
    amber: glow(LIGHT.amber, 2.4),
    cyan: glow(LIGHT.cyan, 3.6),
    blue: glow(LIGHT.blue, 4.2),
    void: new THREE.MeshBasicMaterial({ color: '#010102' }),
    red: glow(new THREE.Color(1, 0.08, 0.06), 3),
    white: glow(new THREE.Color(1, 0.95, 0.88), 3),
    sky: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.03, 0.06, 0.14), toneMapped: false }),
  }
}
export type Glows = ReturnType<typeof makeGlows>

// ---------------------------------------------------------------- the polished floor

const STRIP_N = STRIPS.length
const STRIP_RECT = STRIPS.map((s) => {
  const [x, z] = stripWorld(s)
  return new THREE.Vector4(x, z, s.wid / 2, s.len / 2)
})
const STRIP_COLOUR = STRIPS.map((s) => (s.tone === 'cyan' ? LIGHT.cyan : LIGHT.cool).clone().multiplyScalar(3.4 * Math.min(1, s.k * 3)))

/**
 * Polished concrete that mirrors the ceiling's strips: its shader follows
 * the view's reflection up to the strips' plane and adds what it meets, blurred
 * by the floor's own roughness, so the sheen stretches the way it does on a
 * real sealed floor. (The cars and the rest reflect through the probe.)
 */
export function makeFloor(t: TexSet, envMap: THREE.Texture, reflect: number) {
  const m = darkEnd(pbr(t, { color: new THREE.Color(0.5, 0.52, 0.58), roughness: 0.34, metalness: 0, normal: 0.25, env: 1.4, envMap }))
  const before = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (sh, r) => {
    before(sh, r)
    sh.uniforms.uStripRect = { value: STRIP_RECT }
    sh.uniforms.uStripColour = { value: STRIP_COLOUR }
    sh.uniforms.uStripY = { value: STRIP_Y }
    sh.uniforms.uReflect = { value: reflect }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFloorW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFloorW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vFloorW;
uniform vec4 uStripRect[${STRIP_N}];
uniform vec3 uStripColour[${STRIP_N}];
uniform float uStripY;
uniform float uReflect;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  // Big dark tiles with fine joints, each a little different, like the polished floor in the car gallery.
  vec2 tile = vFloorW.xz / 1.2;
  vec2 dj = abs(fract(tile - 0.5) - 0.5) * 1.2;
  float joint = 1.0 - smoothstep(0.003, 0.011, min(dj.x, dj.y));
  float tone = fract(sin(dot(floor(tile), vec2(12.9898, 78.233))) * 43758.5453);
  diffuseColor.rgb *= (0.78 + 0.44 * tone) * mix(1.0, 0.2, joint);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 V = normalize(vFloorW - cameraPosition);
  // The pores in the normal map only wobble the sheen; the slab itself is flat.
  vec3 Nw = normalize(mix(vec3(0.0, 1.0, 0.0), inverseTransformDirection(normal, viewMatrix), 0.3));
  vec3 Rr = reflect(V, Nw);
  if (Rr.y > 0.02) {
    float t = (uStripY - vFloorW.y) / Rr.y;
    vec2 hit = vFloorW.xz + Rr.xz * t;
    float b = 0.02 + t * roughnessFactor * 0.2;
    float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(-V, Nw), 0.0, 1.0), 5.0);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < ${STRIP_N}; i++) {
      vec4 c = uStripRect[i];
      vec2 u = hit - c.xy;
      float ax = clamp((min(u.x + b, c.z) - max(u.x - b, -c.z)) / (2.0 * b), 0.0, 1.0);
      float az = clamp((min(u.y + b, c.w) - max(u.y - b, -c.w)) / (2.0 * b), 0.0, 1.0);
      acc += uStripColour[i] * (ax * az);
    }
    totalEmissiveRadiance += acc * f * uReflect * 2.6;
  }
}`,
      )
  }
  m.customProgramCacheKey = () => key() + '|garage-floor'
  return m
}
