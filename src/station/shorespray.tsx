import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useHub } from '../hub/client'
import { BREAK, breakOffset, breakStrength, SEA_Y, shorePoints, sprayPuff } from './shorebreak'
import { SKY } from './sky'

/**
 * Spray thrown up the rock face where a wave hits (shorebreak.ts says when and
 * how hard, on the same beat as the white water the sea's shader draws).
 * A brief burst of soft white puffs that climbs the face, hangs, and falls
 * back; coloured like the sea's foam by the same sky, and hazed with distance
 * like the rocks behind it.
 */

const POOL = 480

const vert = /* glsl */ `
attribute float aAlpha;
attribute float aSize;
uniform float uScale;
varying float vA;
varying float vDist;
varying vec3 vDir;
void main() {
  vA = aAlpha;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vDir = w.xyz - cameraPosition;
  vDist = length(vDir);
  vec4 mv = viewMatrix * w;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(0.5, -mv.z);
}`

const frag = /* glsl */ `
#define PI 3.141592653589793
uniform sampler2D uLut;
uniform sampler2D uPuff;
uniform vec3 uSun;
uniform vec3 uSunColor;
uniform vec3 uMoonColor;
uniform float uFog;
varying float vA;
varying float vDist;
varying vec3 vDir;
vec3 skyLut(vec3 d) {
  vec2 uv = vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, sqrt(clamp(d.y, 0.0, 1.0)));
  return texture2D(uLut, uv).rgb;
}
void main() {
  float a = texture2D(uPuff, gl_PointCoord).a * vA;
  if (a < 0.01) discard;
  // The sea's own foam colour (outside.tsx foamCol), then into the haze like the rocks (coastHaze).
  vec3 col = skyLut(vec3(0.0, 1.0, 0.0)) * 1.6 + uSunColor * 0.35 * max(uSun.y, 0.0) + uMoonColor * 0.05;
  vec3 d = vDir / vDist;
  vec3 haze = skyLut(normalize(vec3(d.x, 0.03, d.z)));
  float k = (1.0 - exp(-vDist / mix(1300.0, 300.0, uFog))) * mix(0.85, 1.0, uFog);
  // Far off a burst is a few pixels that would only blink: it fades out by 250 m (the sea's soft white carries it there).
  float far = 1.0 - smoothstep(120.0, 250.0, vDist);
  gl_FragColor = vec4(mix(col, haze, k), a * (1.0 - 0.5 * k) * far);
}`

export function ShoreSpray() {
  const size = useThree((s) => s.size)
  const rig = useMemo(() => {
    const spots = shorePoints(260).map((p) => ({ ...p, off: breakOffset(p.x, p.z), set: Number.NaN }))
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(POOL * 3).fill(-1e4), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(POOL), 1).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(POOL), 1).setUsage(THREE.DynamicDrawUsage))
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: { uScale: { value: 500 }, uPuff: { value: sprayPuff() }, uLut: SKY.uLut, uSun: SKY.uSun, uSunColor: SKY.uSunColor, uMoonColor: SKY.uMoonColor, uFog: SKY.uFog },
      transparent: true,
      depthWrite: false,
    })
    const points = new THREE.Points(geo, mat)
    points.frustumCulled = false
    const p = {
      vel: new Float32Array(POOL * 3),
      age: new Float32Array(POOL).fill(9),
      life: new Float32Array(POOL).fill(1),
      s0: new Float32Array(POOL),
      s1: new Float32Array(POOL),
      a0: new Float32Array(POOL),
      next: 0,
    }
    return { spots, geo, mat, points, p }
  }, [])
  useEffect(() => () => (rig.geo.dispose(), rig.mat.dispose()), [rig])

  useFrame((st, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const still = useHub.getState().prefs.reducedMotion
    const cam = st.camera as THREE.PerspectiveCamera
    rig.mat.uniforms.uScale.value = size.height / (2 * Math.tan(((cam.fov ?? 50) * Math.PI) / 360))
    const { p, geo } = rig
    const pos = geo.attributes.position as THREE.BufferAttribute
    const alpha = geo.attributes.aAlpha as THREE.BufferAttribute
    const sz = geo.attributes.aSize as THREE.BufferAttribute
    if (!still) {
      const t = SKY.uTime.value
      for (const s of rig.spots) {
        const n = Math.floor(t / BREAK.period + s.off)
        if (n === s.set) continue
        const first = Number.isNaN(s.set)
        s.set = n
        if (first) continue
        const S = breakStrength(n, s.x, s.z)
        if (S < 0.45) continue
        const count = Math.round(8 + 16 * ((S - 0.45) / 0.55))
        for (let k = 0; k < count; k++) {
          const i = p.next
          p.next = (p.next + 1) % POOL
          const along = (Math.random() - 0.5) * 7
          pos.setXYZ(i, s.x + s.along[0] * along + s.out[0] * 0.6, SEA_Y + 0.2 + Math.random() * 0.6, s.z + s.along[1] * along + s.out[1] * 0.6)
          const up = (2.0 + 5.0 * S) * (0.4 + 0.6 * Math.random())
          const outv = 0.4 + Math.random() * 1.2
          const side = (Math.random() - 0.5) * 1.6
          p.vel[i * 3] = s.out[0] * outv + s.along[0] * side
          p.vel[i * 3 + 1] = up
          p.vel[i * 3 + 2] = s.out[1] * outv + s.along[1] * side
          p.age[i] = -Math.random() * 0.25
          p.life[i] = 1.1 + Math.random() * 0.8
          p.s0[i] = 0.3 + Math.random() * 0.4
          p.s1[i] = (0.9 + Math.random() * 1.3) * (0.6 + 0.6 * S)
          p.a0[i] = 0.22 + 0.25 * S
        }
      }
    }
    for (let i = 0; i < POOL; i++) {
      if (p.age[i] >= p.life[i]) {
        alpha.setX(i, 0)
        continue
      }
      p.age[i] += dt
      if (p.age[i] < 0) {
        alpha.setX(i, 0)
        continue
      }
      const u = p.age[i] / p.life[i]
      // Up the face, slowed by the air, then back down.
      p.vel[i * 3] *= Math.exp(-1.5 * dt)
      p.vel[i * 3 + 2] *= Math.exp(-1.5 * dt)
      p.vel[i * 3 + 1] = p.vel[i * 3 + 1] * Math.exp(-0.8 * dt) - 7.5 * dt
      let y = pos.getY(i) + p.vel[i * 3 + 1] * dt
      if (y < SEA_Y) y = SEA_Y
      pos.setXYZ(i, pos.getX(i) + p.vel[i * 3] * dt, y, pos.getZ(i) + p.vel[i * 3 + 2] * dt)
      alpha.setX(i, p.a0[i] * Math.min(1, u * 3) * Math.pow(1 - u, 1.4))
      sz.setX(i, p.s0[i] + (p.s1[i] - p.s0[i]) * Math.sqrt(u))
    }
    pos.needsUpdate = true
    alpha.needsUpdate = true
    sz.needsUpdate = true
  })
  return <primitive object={rig.points} />
}
