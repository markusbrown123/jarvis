import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HOUSE } from './layout'
import { useStation } from './stationStore'
import { LAMP } from '../lib/roomlight'

/**
 * A starlight headliner in the coffer over the console, the way Rolls-Royce
 * stitches fibre-optic stars into a car's roof lining: about nine hundred
 * points of light, most faint, a few bright, gathered in loose drifts, each
 * twinkling gently on its own slow beat, and now and then a shooting star
 * crossing the recess. It follows the room's Ceiling light (lib/roomlight.ts):
 * the slider dims it and the switch puts it out. One draw, sized in pixels
 * with a floor of about one and a half, so the stars don't sparkle on and off
 * as you turn.
 */

// The coffer's ceiling (lair.py: COFFER_R 4.2, its cap's underside 1.2 m above the ceiling).
const CAP_Y = HOUSE.ceiling + 1.2 - 0.006
const REACH = 3.95
const STARS = 900
const METEORS = 3
const TRAIL = 40

function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const vert = /* glsl */ `
attribute vec4 aStar;   // size, brightness, phase, twinkle depth
attribute vec2 aMeteor; // which meteor (−1 for a star), place along its trail 0..1
uniform float uTime;
uniform float uPx;
uniform float uDpr;
uniform float uLevel;
varying float vBright;
varying vec3 vTint;
float h(float n) { return fract(sin(n * 91.7) * 43758.5453); }
void main() {
  vec3 p = position;
  float bright = aStar.y;
  vTint = mix(vec3(1.0, 0.93, 0.82), vec3(0.82, 0.88, 1.0), fract(aStar.z * 7.3));
  if (aMeteor.x >= 0.0) {
    // A shooting star: one run of 1.4 s every 26 to 46 s, each on its own chord across the recess.
    float period = 26.0 + 20.0 * h(aMeteor.x + 1.0);
    float cycle = floor((uTime + period * h(aMeteor.x + 7.0)) / period);
    float t = (mod(uTime + period * h(aMeteor.x + 7.0), period)) / 1.4;
    float seed = aMeteor.x * 17.0 + cycle;
    float a0 = h(seed) * 6.2832;
    float a1 = a0 + 2.0 + h(seed + 3.0) * 1.6;
    vec2 from = vec2(cos(a0), sin(a0)) * ${REACH.toFixed(2)} * 0.85;
    vec2 to = vec2(cos(a1), sin(a1)) * ${REACH.toFixed(2)} * 0.85;
    float head = t;
    float s = head - aMeteor.y * 0.12;
    p.xz = mix(from, to, clamp(s, 0.0, 1.0));
    float on = step(0.0, s) * step(s, 1.0) * step(t, 1.15);
    bright = on * (1.0 - aMeteor.y) * 3.0 * sin(clamp(s, 0.0, 1.0) * 3.1416);
    vTint = vec3(0.95, 0.97, 1.0);
  } else {
    // Each star breathes on its own slow beat; a few twinkle deeper.
    float tw = 0.5 + 0.5 * sin(uTime * (0.6 + 1.7 * fract(aStar.z * 3.1)) + aStar.z * 6.2832);
    bright *= 1.0 - aStar.w * tw;
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float size = aStar.x * uPx / max(-mv.z, 0.5);
  // Never under about one and a half pixels: smaller, a star would flicker as it crosses pixels; it dims instead.
  float floorPx = 1.6 * uDpr;
  vBright = bright * uLevel * min(1.0, (size * size) / (floorPx * floorPx));
  gl_PointSize = max(size, floorPx);
  gl_Position = projectionMatrix * mv;
}`

const frag = /* glsl */ `
varying float vBright;
varying vec3 vTint;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, d);
  a *= a;
  if (vBright * a < 0.002) discard;
  gl_FragColor = vec4(vTint * vBright * a, 1.0);
}`

export function Starlight() {
  const inside = useStation((s) => s.mode !== 'command')
  const dpr = useThree((s) => s.viewport.dpr)
  const { geometry, material } = useMemo(() => {
    const r = rand(1906)
    const n = STARS + METEORS * TRAIL
    const pos = new Float32Array(n * 3)
    const star = new Float32Array(n * 4)
    const met = new Float32Array(n * 2)
    // Loose drifts: a third of the stars gather round a few centres, the rest scatter evenly.
    const drifts = Array.from({ length: 6 }, () => {
      const a = r() * Math.PI * 2
      const d = Math.sqrt(r()) * REACH * 0.75
      return [Math.cos(a) * d, Math.sin(a) * d, 0.5 + r() * 0.7]
    })
    for (let i = 0; i < STARS; i++) {
      let x = 0
      let z = 0
      do {
        if (i % 3 === 0) {
          const c = drifts[i % drifts.length]
          const a = r() * Math.PI * 2
          const d = Math.sqrt(-2 * Math.log(1 - r() * 0.999)) * c[2] * 0.6
          x = c[0] + Math.cos(a) * d
          z = c[1] + Math.sin(a) * d
        } else {
          const a = r() * Math.PI * 2
          const d = Math.sqrt(r()) * REACH
          x = Math.cos(a) * d
          z = Math.sin(a) * d
        }
      } while (Math.hypot(x, z) > REACH)
      pos.set([x, CAP_Y, z], i * 3)
      // Most faint, a few bright: brightness falls off like magnitudes.
      const m = Math.pow(r(), 3.2)
      const deep = r() < 0.12 ? 0.55 : 0.18
      star.set([0.011 + 0.022 * m, 0.5 + 3.2 * m, r(), deep], i * 4)
      met.set([-1, 0], i * 2)
    }
    for (let k = 0; k < METEORS; k++)
      for (let j = 0; j < TRAIL; j++) {
        const i = STARS + k * TRAIL + j
        pos.set([0, CAP_Y, 0], i * 3)
        star.set([0.04 * (1 - (0.7 * j) / TRAIL), 1, 0, 0], i * 4)
        met.set([k, j / TRAIL], i * 2)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aStar', new THREE.BufferAttribute(star, 4))
    g.setAttribute('aMeteor', new THREE.BufferAttribute(met, 2))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, CAP_Y, 0), REACH + 0.5)
    const m = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uDpr: { value: 1 }, uLevel: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    return { geometry: g, material: m }
  }, [])
  const height = useThree((s) => s.size.height)
  useFrame((st) => {
    material.uniforms.uTime.value = st.clock.elapsedTime
    // Pixels per metre at 1 m: the view's height over its field of view.
    const fov = ((st.camera as THREE.PerspectiveCamera).fov ?? 50) * (Math.PI / 180)
    material.uniforms.uPx.value = (height * dpr) / (2 * Math.tan(fov / 2))
    material.uniforms.uDpr.value = dpr
    material.uniforms.uLevel.value = LAMP.ceiling * LAMP.master
  })
  return inside ? <points geometry={geometry} material={material} renderOrder={2} /> : null
}

/**
 * The headliner wants a dark field: the desk's light (console.tsx, a point
 * light 3.3 m under the coffer) washed it a flat blue. On the roof's material
 * only, live lights' direct light fades out up the coffer to a tenth at its
 * ceiling; the baked light (the cove's spill round the rim) is untouched.
 * Applied before roomify(), so it is part of the program's cache key.
 */
export function darkCoffer<M extends THREE.Material>(m: M): M {
  const lo = (HOUSE.ceiling + 0.3).toFixed(2)
  const hi = (HOUSE.ceiling + 1.0).toFixed(2)
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCofferY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vCofferY = (modelMatrix * vec4(transformed, 1.0)).y;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCofferY;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n  reflectedLight.directDiffuse *= mix(1.0, 0.1, smoothstep(${lo}, ${hi}, vCofferY));\n  reflectedLight.directSpecular *= mix(1.0, 0.1, smoothstep(${lo}, ${hi}, vCofferY));`)
  }
  return m
}
