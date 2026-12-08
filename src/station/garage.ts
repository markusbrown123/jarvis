import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { TOUCH, type Graphics } from '../hub/client'
import { GARAGE, hallToWorld } from './layout'

/**
 * The garage's data and the few things the rest of the station needs to know
 * about it (docs/GARAGE.md): what stands where (public/garage/cars.json),
 * its light strips, its quality levels, and how it opens onto the house.
 */

// ---------------------------------------------------------------- cars.json

export type Finish = 'gloss' | 'satin' | 'matte'
/** `finish` is the paint (gloss with clear coat, satin, or matte), `rim` the wheels' colour ('' is bright silver). */
/** `file`: a .glb drawn in place of a built-in `model` once it loads (the built-in stays its stand-in, footprint and kind). */
export type CarEntry = { model: string; file: string; stand: string; colour: string; pos: [number, number]; rotation: number; label: string; scale: number; lift: number; finish: Finish; rim: string }
export type CaseEntry = { colour: string; label: string }
export type GarageData = { motto: string; cars: CarEntry[]; cases: CaseEntry[] }

export const NO_GARAGE_DATA: GarageData = { motto: '', cars: [], cases: [] }

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const str = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v.trim() : d)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const objects = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object') : [])

/** A model is one of the built-in placeholders, or a .glb served from this site. */
export const BUILT_IN = ['coupe', 'supercar', 'suv', 'tumbler', 'sedan', 'gt', 'hyper', 'pickup', 'supermoto', 'naked'] as const
/** Floor footprint of each built-in, [across, along] in metres: its LED outline, shadow and what stops you walking through it. */
export const FOOTPRINT: Record<string, [number, number]> = {
  coupe: [2.3, 5.0],
  supercar: [2.5, 5.2],
  suv: [2.5, 5.4],
  tumbler: [3.45, 5.7],
  sedan: [2.4, 5.5],
  gt: [2.4, 5.2],
  hyper: [2.5, 5.3],
  pickup: [2.8, 6.4],
  supermoto: [1.1, 2.5],
  naked: [1.1, 2.5],
  '/garage/hf/m5cs.glb': [2.4, 5.2],
  '/garage/hf/cc850.glb': [2.3, 4.7],
  '/garage/hf/ferrari812.glb': [2.3, 4.8],
  '/garage/hf/porsche911.glb': [2.2, 4.7],
  '/garage/hf/rangerover.glb': [2.4, 5.1],
  '/garage/hf/hennessey_trx.glb': [2.9, 6.0],
}
export const footprint = (c: Pick<CarEntry, 'model' | 'scale'>): [number, number] => {
  const f = FOOTPRINT[c.model] ?? [2.5, 5.4]
  return [f[0] * c.scale, f[1] * c.scale]
}
const FINISHES: readonly string[] = ['gloss', 'satin', 'matte']
export const isGlb = (model: string) => model.startsWith('/') && !model.startsWith('//') && model.toLowerCase().endsWith('.glb')

/** The file, read defensively: whatever is wrong with an entry, the garage still draws. */
export function parseGarage(raw: unknown): GarageData {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const cars = objects(o.cars).map((c): CarEntry => {
    const p = Array.isArray(c.pos) ? c.pos : []
    const model = str(c.model, 'coupe')
    return {
      model: isGlb(model) || (BUILT_IN as readonly string[]).includes(model) ? model : 'coupe',
      file: typeof c.file === 'string' && isGlb(c.file.trim()) ? c.file.trim() : '',
      // A scan's built-in look-alike (suv, pickup...): drawn until its first file is in, or if none loads.
      stand: typeof c.stand === 'string' && (BUILT_IN as readonly string[]).includes(c.stand) ? c.stand : '',
      colour: str(c.colour ?? c.color, '#1a1c22'),
      pos: [clamp(num(p[0], 0), -GARAGE.half + 1.4, GARAGE.half - 1.4), clamp(num(p[1], 6), 1.6, GARAGE.depth - 1.6)],
      rotation: num(c.rotation, 0),
      label: str(c.label, 'Car'),
      scale: clamp(num(c.scale, 1), 0.1, 10),
      lift: clamp(num(c.lift, 0), -2, 2),
      finish: (FINISHES.includes(c.finish as string) ? c.finish : 'gloss') as Finish,
      rim: typeof c.rim === 'string' && /^#[0-9a-f]{6}$/i.test(c.rim.trim()) ? c.rim.trim() : '',
    }
  })
  const cases = objects(o.cases).map((c): CaseEntry => ({ colour: str(c.colour ?? c.color, ''), label: str(c.label, 'Suit') }))
  return { motto: str(o.motto, ''), cars: cars.slice(0, 24), cases: cases.slice(-CASES.length) }
}

/** Read once when the garage mounts; reload the page after editing the file. */
export function useGarageData() {
  const [data, setData] = useState(NO_GARAGE_DATA)
  useEffect(() => {
    let live = true
    fetch('/garage/cars.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => live && setData(parseGarage(j)))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  return data
}

// ---------------------------------------------------------------- the hall's fixed plan

/** The dropped ceiling: black acoustic tiles, with the light panels and the luminous section set in it. */
export const CEIL = 6.4
export const STRIP_Y = CEIL - 0.03
/** A ceiling light panel (metres: `wid` across the hall, `len` along it); `k` scales how hard it lights the probes and the floor. */
export type Strip = { right: number; deep: number; len: number; wid: number; k: number; tone: 'cool' | 'cyan' }
/**
 * The hall follows the single-level plan (docs/renders/single-level, plan.py): `right` is minus the
 * plan's x, `deep` is the plan's y less 18. From the portal: the Tumbler's recess and the armour niche
 * on the right, the walking path down the right of the drive aisle, the work bay (empty lift, tool
 * wall, storage and gun wall, arcade) on the left, then three bays a side and the apron at the door.
 */
/** The one big luminous section over the drive aisle, with dark beams running across the hall. */
export const LUMINOUS = { right: -2.3, deep: 14, wid: 3, len: 22 }
export const BEAMS = [-13.5, -10.5, -7.5, -4.5, -1.5, 1.5, 4.5, 7.5, 10.5, 13.5]
/** The bays: three a side, 4.5 m wide and 7 m deep, each car facing the aisle (`right` is each bay's middle). */
export const BAYS = { west: 8.3, east: -10, deep: [15.25, 19.75, 24.25], wid: 4.5, len: 7 }
export const STRIPS: Strip[] = [
  { ...LUMINOUS, k: 0.14, tone: 'cool' },
  // A bright panel over every bay, one over the Tumbler, one over the work bay, and a pair over the entry.
  ...[BAYS.west, BAYS.east].flatMap((right) => BAYS.deep.map((deep): Strip => ({ right, deep, len: 2.4, wid: 0.9, k: 0.7, tone: 'cool' }))),
  { right: 11.5, deep: 5, len: 2.4, wid: 0.9, k: 0.8, tone: 'cool' },
  { right: -11.5, deep: 4.6, len: 2.4, wid: 0.9, k: 0.7, tone: 'cool' },
  ...[-3, 3].map((right): Strip => ({ right, deep: 1.8, len: 2.4, wid: 0.9, k: 1, tone: 'cool' })),
]

/** Wall sconces: which wall (by the side it is on: left/right as you face in, far or near), and how far along it. */
export type Sconce = { wall: 'left' | 'right' | 'far' | 'near'; at: number }
export const SCONCE_Y = 2.1
export const SCONCES: Sconce[] = [
  ...[16, 20.5, 25].map((at): Sconce => ({ wall: 'left', at })),
  ...[15, 19.5, 24].map((at): Sconce => ({ wall: 'right', at })),
  ...[6, 12].map((at): Sconce => ({ wall: 'far', at })),
  ...[-6.6, 4.3].map((at): Sconce => ({ wall: 'near', at })),
]

/** The equipment corner: stacks of tyres (right, deep, how many), and crates and drums. */
// The loose tyres, drums and crates are gone: the storage wall (STORAGE) stands there now, its floor kept clear.
export const TYRE_STACKS: [number, number, number][] = []
export const DRUMS: [number, number][] = []
export const CRATES: [number, number, number][] = []
/** The storage and gun wall along the work bay's near wall (right r0..r1, 0.6 m deep off the wall, under 2.4 m). */
export const STORAGE = { r0: -15.4, r1: -9.4, depth: 0.6, top: 2.4 }
/** The arcade machine against the same wall, just past the gun wall, with room to stand and play in front. */
export const ARCADE = { right: -8.55, deep: 0.42 }

/** The far end fades to black from here (metres in) over this far: past the bays, towards the door. */
export const FAR_DARK = { from: 27.5, span: 5, floor: 0.25 }

/** The armour: one full-height glass case in its own niche against the near wall, right of the portal, its front to the hall. */
export const CASES = [{ right: 6.2, deep: 0 }]
/** The tool wall on the work bay's side wall. */
export const TOOLS = { deep: 4.8, width: 4.4 }
/** The work bay's bounds (right, deep), its empty two-post lift's middle, and the kerb that keeps the lift apart. */
export const WORKBAY = { right0: -16, right1: -7, deep0: 0, deep1: 9.2, lift: [-11.6, 5.6] as [number, number], kerb: 2.6 }
export const HERO: [number, number] = [11.5, 5]
/** The roll-up door in the far wall, on the drive aisle's line (its middle is `right`). */
export const DOOR = { half: 5, h: 5.6, right: -2.5 }

/** The two wall switches by the entrance (hall-local right, height): LEDs (blue, purple, amber, cyan accents) and the main lights (ceiling, sconces, haze). */
export const SWITCHES = [
  { kind: 'led', label: 'LEDs', right: -4.55, y: 1.35 },
  { kind: 'main', label: 'main lights', right: -5.35, y: 1.35 },
] as const
export type SwitchKind = (typeof SWITCHES)[number]['kind']

/** What is on: `led` and `main` ease towards `ledTo` and `mainTo` (garageroom.tsx), the switches set the targets. */
export const LIGHTS = { main: 1, led: 1, mainTo: 1, ledTo: 1 }
/** What the garage shows: the switches' levels times Markus's room light (the general lights' master level; the garage LEDs' own level). Filled by garageroom.tsx. */
export const GLOW = { main: 1, led: 1, gain: 1 }
export function toggleLights(kind: SwitchKind) {
  if (kind === 'main') LIGHTS.mainTo = LIGHTS.mainTo > 0.5 ? 0 : 1
  else LIGHTS.ledTo = LIGHTS.ledTo > 0.5 ? 0 : 1
}

/** The far door is locked: trying it only shakes it. `at` is the clock time (seconds) of the last try. */
export const DOOR_TRY = { at: -1e9 }

/**
 * The car files to load (each car's current one, on every graphics setting) and those ready so far (loaded, uploaded and compiled), by file:
 * walk.tsx says so at the portal until they are all in. `times` (performance.now) is when loading started and
 * when the last was ready. Filled by garagecars.tsx.
 */
export const COLLECTION = { want: new Set<string>(), have: new Set<string>(), times: {} as { start?: number; done?: number } }

/** Where the cars are, in the world, and what they are called: for looking at one walking. Filled by garage.tsx. */
export const CAR_SPOTS: { x: number; z: number; label: string }[] = []

export const stripWorld = (s: Strip): [number, number] => hallToWorld(s.right, s.deep)

// ---------------------------------------------------------------- quality

export type GarageQuality = { tex: 'low' | 'high' | 'ultra'; probe: number; shafts: number; dust: number; detail: 0 | 1 | 2; holo: 0 | 1 | 2 }
/** The levels the station's Low / High / Ultra choose (a computer's Low takes High's maps, as the house's does). */
export const GQ: Record<Graphics, GarageQuality> = {
  low: { tex: TOUCH ? 'low' : 'high', probe: 64, shafts: 0, dust: 0, detail: 0, holo: 0 },
  high: { tex: 'high', probe: 128, shafts: 4, dust: 60, detail: 1, holo: 1 },
  ultra: { tex: 'ultra', probe: 256, shafts: 8, dust: 140, detail: 2, holo: 2 },
}

// ---------------------------------------------------------------- opening onto the house

/** 1 while the garage is up: the house's back wall is open and the rear pavilion is gone. */
export const GARAGE_OPEN = { value: 0 }

/**
 * Cut the portal through the house's back wall (the concrete there is baked
 * into lair.glb, so it is cut where it is drawn). Wraps whatever the material
 * already does to its shader.
 */
export function cutPortal<M extends THREE.Material>(m: M): M {
  const before = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (sh, r) => {
    before(sh, r)
    sh.uniforms.uGarage = GARAGE_OPEN
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPortalW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPortalW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPortalW;\nuniform float uGarage;')
      .replace('void main() {', `void main() {\n  if (uGarage > 0.5 && abs(vPortalW.x) < ${GARAGE.portal.half.toFixed(2)} && vPortalW.y < ${GARAGE.portal.h.toFixed(2)}) discard;`)
  }
  m.customProgramCacheKey = () => key() + '|portal'
  m.needsUpdate = true
  return m
}

/** Where the estate's rear pavilion, its link to the house and anything else on the hall's ground is not drawn (estate.tsx). */
export const GARAGE_GROUND_GLSL = (p: string) => `uGarage > 0.5 && ${p}.y < 11.5 && (
  distance(${p}.xz, vec2(3.0, 29.0)) < 14.6 || distance(${p}.xz, vec2(5.0, 31.5)) < 13.0 ||
  (abs(${p}.x) < ${(GARAGE.half + GARAGE.wall + 0.1).toFixed(2)} && ${p}.z > 14.4 && ${p}.z < ${(GARAGE.z0 + GARAGE.depth + GARAGE.wall + 0.1).toFixed(2)}))`

/** Shades a surface to near-black towards the hall's far end (FAR_DARK). Wraps whatever the material already does to its shader. */
export function darkEnd<M extends THREE.Material>(m: M): M {
  const before = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  const z0 = GARAGE.z0 + FAR_DARK.from
  m.onBeforeCompile = (sh, r) => {
    before(sh, r)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFarW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFarW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFarW;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n  gl_FragColor.rgb *= mix(1.0, ${FAR_DARK.floor.toFixed(3)}, smoothstep(${z0.toFixed(2)}, ${(z0 + FAR_DARK.span).toFixed(2)}, vFarW.z));`)
  }
  m.customProgramCacheKey = () => key() + '|dark-end'
  return m
}

/**
 * The hall is lit by its own light, never by the sun or moon: the house's
 * patch of three.js's lighting (houselight.ts) is told every point is in the
 * dark as far as the sun goes.
 */
export function noSun<M extends THREE.Material>(m: M): M {
  const before = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (sh, r) => {
    before(sh, r)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n#define houseLight(p, L) 0.0')
  }
  m.customProgramCacheKey = () => key() + '|nosun'
  return m
}
