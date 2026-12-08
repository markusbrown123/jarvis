import { useMemo } from 'react'
import * as THREE from 'three'
import { ARCADE, CEIL, darkEnd, noSun, STRIP_Y, STRIPS, stripWorld, type GarageQuality } from './garage'
import type { Planar } from './garagereflect'
import { useKeptTextures } from './keptload'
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

/**
 * Every set at this size, repeating, anisotropic and in the right colour space. The set at this level; on a change of level the one on screen stays until the new one is in (keptload.tsx).
 * Render `warm` in the garage's tree.
 */
export function useGarageTextures(size: GarageQuality['tex']) {
  const urls = SETS.flatMap((n) => KINDS.map((k) => `/station/garage_${n}_${k}_${size}.jpg`))
  const { tex: loaded, warm } = useKeptTextures(urls)
  const sets = useMemo(() => {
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
  return { sets, warm }
}

// ---------------------------------------------------------------- light probes

export type ZoneName = 'bay' | 'wall' | 'bench'
/** How much of each light a zone's probe sees. */
const WEIGHTS: Record<ZoneName, { cool: number; amber: number; cyan: number; at: [number, number, number] }> = {
  bay: { cool: 1, amber: 0.35, cyan: 0.5, at: [0, 1.5, 13] },
  wall: { cool: 0.5, amber: 2.4, cyan: 0.2, at: [-6.2, 1.7, 2.2] },
  bench: { cool: 0.5, amber: 0.2, cyan: 2.6, at: [11.6, 1.6, 4.6] },
}

// A dark, cold workshop, not a neon club: steel-white work light, a little warm practical amber, and the
// accent colours pulled right down to slate and steel (garage.ts LIGHTS still switches them).
export const LIGHT = {
  cool: new THREE.Color(0.66, 0.72, 0.82),
  amber: new THREE.Color(1.0, 0.6, 0.26),
  cyan: new THREE.Color(0.32, 0.5, 0.62),
  /** The LED outline round each car's slot. */
  blue: new THREE.Color(0.16, 0.4, 1.0),
  /** The purple LED coves. */
  purple: new THREE.Color(0.2, 0.22, 0.32),
  /** The thin, dim lines round the car bays. */
  steel: new THREE.Color(0.55, 0.62, 0.74),
}

/** How far on the main lights and the LEDs are (0..1, eased by garageroom.tsx), shared with the shaders. */
export const LV = { main: { value: 1 }, led: { value: 1 } }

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
    // Blue LED lines along the floor edges and purple coves up by the ceiling, so the paint and the glass pick them up.
    for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) put(new THREE.BoxGeometry(0.1, 0.1, L - 2), glow(LIGHT.blue, 3), x, 0.2, L / 2)
    put(new THREE.BoxGeometry(0.1, 0.12, L - 2), glow(LIGHT.purple, 3.2), -W / 2 + 0.1, 5.3, L / 2)
    put(new THREE.BoxGeometry(W - 2, 0.12, 0.1), glow(LIGHT.purple, 3.2), 0, 5.6, L - 0.2)
    // The arcade screen's glow in the work bay.
    put(new THREE.SphereGeometry(0.5, 12, 8), glow(LIGHT.cyan, w.cyan * 3), -ARCADE.right, 1.5, ARCADE.deep + 0.6)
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
function coated(t: TexSet | null, o: PbrOptions & { clearcoat?: number; map?: THREE.Texture; vertexColors?: boolean }) {
  const m = new THREE.MeshPhysicalMaterial({
    color: o.color ?? '#ffffff',
    roughness: o.roughness ?? 0.3,
    metalness: o.metalness ?? 0,
    clearcoat: o.clearcoat ?? 1,
    clearcoatRoughness: 0.035,
    envMap: o.envMap,
    envMapIntensity: o.env ?? 1,
    map: o.map ?? null,
    vertexColors: o.vertexColors ?? false,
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

/**
 * The walls take the light that falls on them: a spill down from the ceiling
 * panels, a blue and purple wash up from the LEDs along the floor and under
 * the ceiling, dark panel reveals and a kick plate, so they are never flat.
 */
function wallLight<M extends THREE.Material>(m: M): M {
  const before = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (sh, r) => {
    before(sh, r)
    sh.uniforms.uMain = LV.main
    sh.uniforms.uLed = LV.led
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWallW;\nvarying vec3 vWallN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWallW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWallN = normalize(mat3(modelMatrix) * normal);')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWallW;\nvarying vec3 vWallN;\nuniform float uMain;\nuniform float uLed;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  float a = abs(vWallN.x) > 0.5 ? vWallW.z : vWallW.x;
  float y = vWallW.y;
  vec2 cell = vec2(floor(a / 1.5), floor(y / 1.3));
  float tone = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  float dv = abs(fract(a / 1.5 - 0.5) - 0.5) * 1.5;
  float dh = min(abs(y - 1.3), min(abs(y - 3.9), abs(y - 5.2)));
  float line = max(1.0 - smoothstep(0.004, 0.014, dv), 1.0 - smoothstep(0.004, 0.012, dh));
  float kick = 1.0 - 0.45 * (1.0 - smoothstep(0.1, 0.3, y));
  diffuseColor.rgb *= (0.8 + 0.34 * tone) * (1.0 - 0.8 * line) * kick;
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float y = vWallW.y;
  vec3 spill = vec3(0.50, 0.68, 1.0) * uMain * 0.55 * exp(-(${CEIL.toFixed(2)} - y) * 0.62);
  vec3 floorLed = vec3(0.16, 0.4, 1.0) * uLed * 0.55 * exp(-y * 2.6);
  vec3 coveLed = vec3(0.52, 0.16, 1.0) * uLed * 0.7 * exp(-abs(y - 5.3) * 1.5);
  totalEmissiveRadiance += diffuseColor.rgb * (spill + floorLed + coveLed);
}`,
      )
  }
  m.customProgramCacheKey = () => key() + '|wall-light'
  return m
}

/** The surfaces of one zone, lit by that zone's probe. */
export function makeZone(t: Record<SetName, TexSet>, envMap: THREE.Texture) {
  const paintCache = new Map<string, THREE.MeshPhysicalMaterial>()
  const rimCache = new Map<string, THREE.MeshStandardMaterial>()
  // Every material's env strength follows the main lights: the probe was baked lit.
  const tracked: { m: THREE.MeshStandardMaterial; base: number }[] = []
  let main = 1
  const track = <M extends THREE.MeshStandardMaterial>(m: M) => {
    tracked.push({ m, base: m.envMapIntensity })
    m.envMapIntensity *= 0.2 + 0.8 * main
    return m
  }
  const std = (o: ConstructorParameters<typeof THREE.MeshStandardMaterial>[0]) => track(noSun(new THREE.MeshStandardMaterial({ envMap, ...o })))
  const phys = (o: ConstructorParameters<typeof THREE.MeshPhysicalMaterial>[0]) => track(noSun(new THREE.MeshPhysicalMaterial({ envMap, ...o })))
  return {
    concrete: track(pbr(t.concrete, { color: new THREE.Color(3.4, 3.4, 3.6), roughness: 1, metalness: 0, normal: 0.6, env: 2.0, envMap })),
    wall: track(wallLight(darkEnd(pbr(t.concrete, { color: new THREE.Color(1.05, 1.08, 1.2), roughness: 1, metalness: 0, normal: 0.35, env: 1.1, envMap })))),
    steel: track(pbr(t.steel, { color: '#c9ced6', roughness: 0.9, metalness: 1, normal: 0.5, env: 1.4, envMap })),
    dark: track(pbr(t.steel, { color: '#4a4e57', roughness: 1.0, metalness: 1, normal: 0.5, env: 1.4, envMap })),
    carbon: track(coated(t.carbon, { color: '#ffffff', roughness: 1, normal: 0.8, env: 1.5, envMap })),
    rubber: track(pbr(t.rubber, { color: new THREE.Color(1.6, 1.6, 1.7), roughness: 1, metalness: 0, normal: 1.0, env: 0.9, envMap })),
    // Clear display glass: a faint tint and a modest reflection, so what is behind it reads first.
    glass: phys({ color: '#c8dcec', transparent: true, opacity: 0.1, roughness: 0.03, metalness: 0, envMapIntensity: 1.1, depthWrite: false, side: THREE.DoubleSide }),
    rim: std({ color: '#c4cad4', roughness: 0.16, metalness: 1, envMapIntensity: 1.9 }),
    tyre: track(pbr(t.rubber, { color: new THREE.Color(1.2, 1.2, 1.25), roughness: 1, metalness: 0, normal: 0.5, env: 0.6, envMap })),
    carGlass: phys({ color: '#05070b', roughness: 0.03, metalness: 0.95, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.6 }),
    brake: std({ color: '#7d828c', roughness: 0.4, metalness: 1, envMapIntensity: 1.2 }),
    chrome: std({ color: '#e8ecf2', roughness: 0.06, metalness: 1, envMapIntensity: 2.2 }),
    /** The turntable car's body: satin graphite under a thin soft coat, so a long overhead reflection runs over its curves. */
    armour: phys({ color: '#2e3238', roughness: 0.4, metalness: 0.6, clearcoat: 0.45, clearcoatRoughness: 0.22, envMapIntensity: 1.8 }),
    /** The turntable car's canopy: dark tinted glass you can see the cockpit through. */
    canopyGlass: phys({ color: '#0d1117', transparent: true, opacity: 0.62, roughness: 0.03, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2, depthWrite: false }),
    /** The armour suit's gold trim: warm gold metal under a light clear coat. */
    suitGold: phys({ color: '#dcaa48', metalness: 1, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 1.8 }),
    /** The steel prototype suit: brushed steel plates (their seams, rivets and wear in `map`), and its dark joints. */
    suitSteel: (map: THREE.Texture) => {
      const k = `steel|${map.uuid}`
      let m = paintCache.get(k)
      if (!m) {
        m = phys({ color: '#d4d8de', map, roughness: 0.42, metalness: 0.92, clearcoat: 0, envMapIntensity: 1.6 })
        paintCache.set(k, m)
      }
      return m
    },
    suitJoint: phys({ color: '#1b1d21', roughness: 0.55, metalness: 0.8, envMapIntensity: 1.1 }),
    /** The armour suit's plates: a red (or any) metal under a hard clear coat. */
    suitPaint: (colour: string) => {
      const k = `suit|${colour}`
      let m = paintCache.get(k)
      if (!m) {
        m = phys({ color: colour, metalness: 0.55, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5 })
        paintCache.set(k, m)
      }
      return m
    },
    /** Painted steel for the props along the walls. */
    paintRed: phys({ color: '#9c1f1b', roughness: 0.45, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 1.2 }),
    paintYellow: phys({ color: '#c99a14', roughness: 0.5, metalness: 0.15, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 1.1 }),
    plastic: std({ color: '#15171b', roughness: 0.55, metalness: 0, envMapIntensity: 0.9 }),
    /** Car paint: clear-coated, with the body's panel lines as the map and ambient occlusion in its vertex colours. */
    paint: (colour: string, map: THREE.Texture | null = null, finish: 'gloss' | 'satin' | 'matte' = 'gloss') => {
      const k = `${colour}|${map?.uuid ?? ''}|${finish}`
      let m = paintCache.get(k)
      if (!m) {
        const base = { color: colour, envMap, map: map ?? undefined, vertexColors: map !== null }
        // Gloss: deep clear coat. Satin: a thin soft coat. Matte: a flat wrap, no coat, the light only dulls across it.
        m = track(
          finish === 'matte'
            ? coated(null, { ...base, roughness: 0.66, metalness: 0.18, clearcoat: 0, env: 0.95 })
            : finish === 'satin'
              ? coated(null, { ...base, roughness: 0.42, metalness: 0.45, clearcoat: 0.4, env: 1.4 })
              : coated(null, { ...base, roughness: 0.15, metalness: 0.58, env: 2.5 }),
        )
        paintCache.set(k, m)
      }
      return m
    },
    /** Wheels in a colour (black rims, bronze, orange). */
    rimOf: (colour: string) => {
      const k = `rim|${colour}`
      let m = rimCache.get(k)
      if (!m) {
        m = std({ color: colour, roughness: 0.32, metalness: 0.9, envMapIntensity: 1.5 })
        rimCache.set(k, m)
      }
      return m
    },
    setMain: (v: number) => {
      main = v
      for (const { m, base } of tracked) m.envMapIntensity = base * (0.2 + 0.8 * v)
    },
    dispose: () => {
      paintCache.forEach((m) => m.dispose())
      tracked.forEach(({ m }) => m.dispose())
    },
  }
}
export type Zone = ReturnType<typeof makeZone>

/** Things that glow by themselves: HDR, past the bloom threshold, never tone-mapped away. */
export const GLOW_BASE = {
  // The ceiling's panels: bright, but not so far past white that every car's roof and the floor mirror them as a glare.
  cool: LIGHT.cool.clone().multiplyScalar(1.9),
  amber: LIGHT.amber.clone().multiplyScalar(1.8),
  cyan: LIGHT.cyan.clone().multiplyScalar(1.6),
  blue: LIGHT.steel.clone().multiplyScalar(1.2),
  purple: LIGHT.purple.clone().multiplyScalar(1.2),
  white: new THREE.Color(1, 0.95, 0.88).multiplyScalar(3),
}
/** Which glow answers to which switch; the others (the hologram, the car lamps' red) stay on. */
export const GLOW_GROUP = { cool: 'main', white: 'main', amber: 'led', cyan: 'led', blue: 'led', purple: 'led' } as const

export function makeGlows() {
  const glow = (c: THREE.Color) => new THREE.MeshBasicMaterial({ color: c.clone(), toneMapped: false })
  return {
    cool: glow(GLOW_BASE.cool),
    amber: glow(GLOW_BASE.amber),
    cyan: glow(GLOW_BASE.cyan),
    blue: glow(GLOW_BASE.blue),
    purple: glow(GLOW_BASE.purple),
    /** The hologram and arc reactor: a device, not a light, so no switch turns it off. */
    holo: glow(GLOW_BASE.cyan),
    void: new THREE.MeshBasicMaterial({ color: '#010102' }),
    red: glow(new THREE.Color(1, 0.015, 0.02).multiplyScalar(2.2)),
    white: glow(GLOW_BASE.white),
    sky: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.03, 0.06, 0.14), toneMapped: false }),
  }
}
export type Glows = ReturnType<typeof makeGlows>

/** Ease the switches' levels and apply them to the glow materials; a little stays lit so a dark switch-off still reads as a room. */
export function applyLevels(glows: Glows, main: number, led: number) {
  for (const k of Object.keys(GLOW_GROUP) as (keyof typeof GLOW_GROUP)[]) {
    const v = GLOW_GROUP[k] === 'main' ? main : led
    glows[k].color.copy(GLOW_BASE[k]).multiplyScalar(0.015 + 0.985 * v)
  }
}

// ---------------------------------------------------------------- the polished floor

const STRIP_N = STRIPS.length
const STRIP_RECT = STRIPS.map((s) => {
  const [x, z] = stripWorld(s)
  return new THREE.Vector4(x, z, s.wid / 2, s.len / 2)
})
const STRIP_COLOUR = STRIPS.map((s) => (s.tone === 'cyan' ? LIGHT.cyan : LIGHT.cool).clone().multiplyScalar(2.6 * Math.min(1, s.k * 3)))

const PLANAR_FRAG = /* glsl */ `
  vec3 V = normalize(vFloorW - cameraPosition);
  // The pores in the normal map only wobble the mirror; the slab itself is flat.
  vec3 Nw = normalize(mix(vec3(0.0, 1.0, 0.0), inverseTransformDirection(normal, viewMatrix), 0.3));
  vec4 rp = uReflMat * vec4(vFloorW, 1.0);
  vec2 ruv = rp.xy / rp.w + Nw.xz * 0.035;
  float ndv = clamp(dot(-V, Nw), 0.0, 1.0);
  // Sealed concrete, not glass: a faint sheen looking down at it, a little more only at a grazing angle.
  float f = 0.03 + 0.42 * pow(1.0 - ndv, 4.0);
  float rough = clamp(roughnessFactor, 0.0, 1.0);
  float lod = rough * 6.5 + (1.0 - ndv) * 0.4;
  float rr = 0.0015 + rough * 0.02;
  vec3 col = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float an = float(i) * 1.5708 + 0.785;
    col += textureLod(uReflTex, ruv + vec2(cos(an), sin(an)) * rr, lod).rgb;
  }
  col *= 0.25;
  float edge = smoothstep(0.0, 0.12, ruv.x) * smoothstep(1.0, 0.88, ruv.x) * smoothstep(0.0, 0.12, ruv.y) * smoothstep(1.0, 0.85, ruv.y);
  totalEmissiveRadiance += col * f * edge * uReflect * 0.65;
`

const STRIP_FRAG = /* glsl */ `
  vec3 V = normalize(vFloorW - cameraPosition);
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
    totalEmissiveRadiance += acc * f * uReflect * 2.6 * uMain;
  }
`

/**
 * Polished dark tiles that mirror the hall. With `planar` (High and Ultra)
 * the reflection is the real thing: the garage drawn from under the floor
 * (garagereflect.ts), blurred by the floor's roughness. Without it (Low) the
 * shader traces the ceiling's light panels analytically. The cars and the
 * rest reflect through the probe.
 */
export function makeFloor(t: TexSet, envMap: THREE.Texture, reflect: number, planar: Planar | null) {
  const m = darkEnd(pbr(t, { color: new THREE.Color(0.34, 0.35, 0.4), roughness: 0.45, metalness: 0, normal: 0.25, env: 1.1, envMap }))
  const before = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (sh, r) => {
    before(sh, r)
    sh.uniforms.uStripRect = { value: STRIP_RECT }
    sh.uniforms.uStripColour = { value: STRIP_COLOUR }
    sh.uniforms.uStripY = { value: STRIP_Y }
    sh.uniforms.uReflect = { value: reflect }
    sh.uniforms.uMain = LV.main
    if (planar) {
      sh.uniforms.uReflTex = { value: planar.target.texture }
      sh.uniforms.uReflMat = { value: planar.matrix }
    }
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
uniform float uReflect;
uniform float uMain;
${planar ? 'uniform sampler2D uReflTex;\nuniform mat4 uReflMat;' : ''}`,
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
${planar ? PLANAR_FRAG : STRIP_FRAG}
}`,
      )
  }
  m.customProgramCacheKey = () => key() + (planar ? '|garage-floor-planar' : '|garage-floor')
  return m
}
