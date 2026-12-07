import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { glowDot } from './coastland'
import { LIGHT } from './garagemats'
import { HOUSE, SHELF, wadeDepth } from './layout'
import { poolSoundStep, poolSoundStop, poolSplash } from './poolsound'
import { SKY } from './sky'
import { useStation } from './stationStore'
import { FIRE_BOWLS, LOUNGERS, PLANTERS, POOL_LAMPS, POST_H, POSTS, SIDE_TABLES, STOOLS } from './terraceplan'

/**
 * The terrace's furniture and lights, and the pool's: loungers on dark
 * platforms edged in blue LED like the garage's parking slots, towels, side
 * tables with a candle, stools at the bar, string lights on posts round the
 * rail, the pool's lamps and rim, and, on foot, rings spreading from your legs
 * in the shallows (poolsound.ts is the water you hear). Nothing here is a real
 * light: the scene's shaders would pay for each one, so every light is an
 * emissive part with a glow drawn round it, and all of them follow the night.
 */

const POOL = HOUSE.pool
const dusk = () => Math.min(1, Math.max(0, (SKY.uExposure.value - 1.4) / 6))

const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))
const box = (w: number, h: number, d: number, m: THREE.Matrix4) => new THREE.BoxGeometry(w, h, d).applyMatrix4(m)
const cyl = (rt: number, rb: number, h: number, m: THREE.Matrix4, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg).applyMatrix4(m)
const merge = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return g
}
const place = (g: THREE.BufferGeometry, x: number, z: number, yaw: number) => g.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z))

/** One lounger in its own space: +z is the foot end, the origin on the floor under its middle. */
function loungerParts() {
  const frame = [
    ...[-1, 1].flatMap((sx) => [box(0.035, 0.05, 1.9, at(sx * 0.33, 0.24, 0.02)), ...[-0.85, 0.85].map((z) => cyl(0.02, 0.02, 0.22, at(sx * 0.33, 0.11, z)))]),
    box(0.7, 0.03, 0.05, at(0, 0.24, -0.93)),
    box(0.7, 0.03, 0.05, at(0, 0.24, 0.93)),
    // The back's prop.
    box(0.04, 0.4, 0.04, at(-0.3, 0.42, -0.35, 0.6)),
    box(0.04, 0.4, 0.04, at(0.3, 0.42, -0.35, 0.6)),
  ]
  const seat = 0.33
  const cushion = [
    box(0.68, 0.09, 0.75, at(0, seat + 0.294, -0.433, 0.9)),
    box(0.68, 0.09, 0.65, at(0, seat, 0.125)),
    box(0.68, 0.08, 0.55, at(0, seat - 0.02, 0.72, -0.12)),
  ]
  const platform = box(1.25, 0.03, 2.6, at(0, 0.015, 0))
  const outline = [
    box(1.25, 0.012, 0.03, at(0, 0.034, -1.285)),
    box(1.25, 0.012, 0.03, at(0, 0.034, 1.285)),
    box(0.03, 0.012, 2.6, at(-0.61, 0.034, 0)),
    box(0.03, 0.012, 2.6, at(0.61, 0.034, 0)),
  ]
  return { frame, cushion, platform, outline }
}

const TOWELS = [
  { base: '#1c2c52', stripe: '#e8e6df', z: 0.3 },
  { base: '#e6e2d8', stripe: '#1d6f7a', z: 0.34 },
  { base: '#b5573a', stripe: '#efe6d6', z: 0.3 },
]

function Furniture() {
  const rig = useMemo(() => {
    const p = loungerParts()
    const each = (g: THREE.BufferGeometry[]) => merge(LOUNGERS.flatMap((l) => g.map((x) => place(x, l.x, l.z, l.yaw))))
    // Round side tables and the bar's stools.
    const tables = merge(
      SIDE_TABLES.flatMap((t) => [cyl(0.28, 0.28, 0.025, at(t.x, 0.43, t.z), 28), cyl(0.02, 0.02, 0.42, at(t.x, 0.21, t.z), 10), cyl(0.17, 0.17, 0.02, at(t.x, 0.01, t.z), 22)]),
    )
    const stools = merge(STOOLS.flatMap((s) => [cyl(0.2, 0.2, 0.05, at(s.x, 0.66, s.z), 24), cyl(0.025, 0.025, 0.64, at(s.x, 0.32, s.z), 10), cyl(0.18, 0.18, 0.02, at(s.x, 0.01, s.z), 22)]))
    // A folded stack of towels on the left side table, a glass and a candle on each.
    const [a, b] = SIDE_TABLES
    const stack = merge([0, 1, 2].map((i) => box(0.2, 0.035, 0.28, at(b.x - 0.05, 0.4425 + 0.02 + i * 0.037, b.z + 0.02, 0, 0.2 + i * 0.05))))
    const glass = merge([cyl(0.032, 0.026, 0.1, at(a.x + 0.1, 0.495, a.z + 0.06), 18)])
    const candle = merge([...SIDE_TABLES.map((t, i) => cyl(0.025, 0.025, 0.06, at(t.x + (i ? 0.12 : -0.1), 0.468, t.z - 0.08), 12))])
    const mats = {
      steel: new THREE.MeshStandardMaterial({ color: '#15171b', metalness: 0.7, roughness: 0.4 }),
      cushion: new THREE.MeshStandardMaterial({ color: '#c9bfa9', roughness: 0.92 }),
      platform: new THREE.MeshStandardMaterial({ color: '#202228', roughness: 0.7, metalness: 0.3 }),
      outline: new THREE.MeshBasicMaterial({ color: LIGHT.blue.clone(), toneMapped: false }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#dfe8ec', transparent: true, opacity: 0.3, roughness: 0.04, clearcoat: 1, depthWrite: false }),
      candle: new THREE.MeshStandardMaterial({ color: '#e9e0cf', roughness: 0.6, emissive: '#ffb25a', emissiveIntensity: 0.15 }),
      stack: new THREE.MeshStandardMaterial({ color: '#e6e2d8', roughness: 1 }),
    }
    // Three towels, one colour each, so each is its own small mesh.
    const towels = LOUNGERS.map((l, i) => {
      const t = TOWELS[i % TOWELS.length]
      const baseG = place(box(0.58, 0.016, 0.6, at(0, 0.4, t.z, -0.06)), l.x, l.z, l.yaw)
      const stripeG = merge([box(0.585, 0.018, 0.07, at(0, 0.4, t.z - 0.12, -0.06)), box(0.585, 0.018, 0.07, at(0, 0.4, t.z + 0.12, -0.06))].map((x) => place(x, l.x, l.z, l.yaw)))
      return {
        baseG,
        stripeG,
        baseM: new THREE.MeshStandardMaterial({ color: t.base, roughness: 1 }),
        stripeM: new THREE.MeshStandardMaterial({ color: t.stripe, roughness: 1 }),
      }
    })
    const geos = { frame: each(p.frame), cushion: each(p.cushion), platform: each([p.platform]), outline: each(p.outline), tables, stools, stack, glass, candle }
    return { geos, mats, towels }
  }, [])
  useEffect(
    () => () => {
      Object.values(rig.geos).forEach((g) => g.dispose())
      Object.values(rig.mats).forEach((m) => m.dispose())
      rig.towels.forEach((t) => {
        t.baseG.dispose()
        t.stripeG.dispose()
        t.baseM.dispose()
        t.stripeM.dispose()
      })
    },
    [rig],
  )
  useFrame(() => {
    // The LED outlines are dim by day, bright at night.
    rig.mats.outline.color.copy(LIGHT.blue).multiplyScalar(0.25 + 1.9 * dusk())
    rig.mats.candle.emissiveIntensity = 0.2 + 1.6 * dusk()
  })
  const { geos, mats } = rig
  return (
    <group>
      <mesh geometry={geos.platform} material={mats.platform} receiveShadow />
      <mesh geometry={geos.outline} material={mats.outline} />
      <mesh geometry={geos.frame} material={mats.steel} castShadow />
      <mesh geometry={geos.cushion} material={mats.cushion} castShadow receiveShadow />
      {rig.towels.map((t, i) => (
        <group key={i}>
          <mesh geometry={t.baseG} material={t.baseM} />
          <mesh geometry={t.stripeG} material={t.stripeM} />
        </group>
      ))}
      <mesh geometry={geos.tables} material={mats.steel} castShadow />
      <mesh geometry={geos.stools} material={mats.steel} castShadow />
      <mesh geometry={geos.stack} material={mats.stack} />
      <mesh geometry={geos.glass} material={mats.glass} renderOrder={2} />
      <mesh geometry={geos.candle} material={mats.candle} />
    </group>
  )
}

// ---------------------------------------------------------------- fire bowls and planters

function Hearths() {
  const flames = useRef<THREE.Group>(null)
  const rig = useMemo(() => {
    const bowl = merge(FIRE_BOWLS.flatMap((f) => [cyl(0.4, 0.3, 0.26, at(f.x, 0.5, f.z), 28), cyl(0.12, 0.16, 0.38, at(f.x, 0.19, f.z), 14), cyl(0.28, 0.3, 0.04, at(f.x, 0.01, f.z), 22)]))
    const coals = merge(FIRE_BOWLS.map((f) => cyl(0.33, 0.33, 0.02, at(f.x, 0.6, f.z), 24)))
    const flame = new THREE.ConeGeometry(0.11, 0.42, 7).translate(0, 0.21, 0)
    const pots = merge(PLANTERS.flatMap((q) => [cyl(0.44, 0.34, 0.6, at(q.x, 0.3, q.z), 22), cyl(0.46, 0.46, 0.04, at(q.x, 0.62, q.z), 22)]))
    const leaves: THREE.BufferGeometry[] = []
    PLANTERS.forEach((q, qi) =>
      [0, 1, 2, 3, 4, 5, 6].forEach((i) => {
        const a = i * 2.4 + qi
        const k = i === 0 ? 0 : 0.2
        const g = new THREE.IcosahedronGeometry(0.2 + 0.08 * ((i * 5 + qi) % 3), 1)
        g.scale(1, 1.35, 1)
        leaves.push(g.applyMatrix4(at(q.x + Math.cos(a) * k, 0.88 + 0.12 * (i % 3) + (i === 0 ? 0.15 : 0), q.z + Math.sin(a) * k, 0, a, 0)))
      }),
    )
    const foliage = merge(leaves)
    const glowGeo = new THREE.BufferGeometry().setFromPoints(FIRE_BOWLS.map((f) => new THREE.Vector3(f.x, 0.85, f.z)))
    const mats = {
      stone: new THREE.MeshStandardMaterial({ color: '#2b2c30', roughness: 0.55, metalness: 0.35 }),
      coal: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a1c').multiplyScalar(1.5), toneMapped: false }),
      flame: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9a3a').multiplyScalar(1.7), toneMapped: false, transparent: true, opacity: 0.85, depthWrite: false }),
      pot: new THREE.MeshStandardMaterial({ color: '#d7d3c8', roughness: 0.8 }),
      leaf: new THREE.MeshStandardMaterial({ color: '#2f5a37', roughness: 0.85, flatShading: true }),
      glow: new THREE.PointsMaterial({ map: glowDot(), size: 2.1, sizeAttenuation: true, color: '#ff8a3c', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.4 }),
    }
    return { bowl, coals, flame, pots, foliage, glowGeo, mats }
  }, [])
  useEffect(
    () => () => {
      rig.bowl.dispose()
      rig.coals.dispose()
      rig.flame.dispose()
      rig.pots.dispose()
      rig.foliage.dispose()
      rig.glowGeo.dispose()
      Object.values(rig.mats).forEach((m) => m.dispose())
    },
    [rig],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const d = dusk()
    rig.mats.glow.opacity = 0.14 + 0.5 * d + 0.04 * Math.sin(t * 7.1)
    flames.current?.children.forEach((c, i) => {
      const f = 0.85 + 0.2 * Math.sin(t * 9 + i * 2.1) + 0.1 * Math.sin(t * 17 + i)
      c.scale.set(1 - (f - 0.85) * 0.5, f, 1 - (f - 0.85) * 0.5)
      c.rotation.y = t * 1.5 + i
    })
  })
  return (
    <group>
      <mesh geometry={rig.bowl} material={rig.mats.stone} castShadow receiveShadow />
      <mesh geometry={rig.coals} material={rig.mats.coal} />
      <group ref={flames}>
        {FIRE_BOWLS.flatMap((f, i) =>
          [0, 1, 2].map((j) => <mesh key={`${i}${j}`} geometry={rig.flame} material={rig.mats.flame} position={[f.x + (j - 1) * 0.1, 0.6, f.z + (j === 1 ? 0.07 : -0.05)]} scale={0.8 + 0.15 * j} />),
        )}
      </group>
      <points geometry={rig.glowGeo} material={rig.mats.glow} frustumCulled={false} renderOrder={4} />
      <mesh geometry={rig.pots} material={rig.mats.pot} castShadow receiveShadow />
      <mesh geometry={rig.foliage} material={rig.mats.leaf} castShadow />
    </group>
  )
}

// ---------------------------------------------------------------- string lights

function StringLights() {
  const rig = useMemo(() => {
    const A = new THREE.Vector3()
    const B = new THREE.Vector3()
    const bulbs: THREE.Vector3[] = []
    const wire: number[] = []
    for (let i = 0; i + 1 < POSTS.length; i++) {
      A.set(POSTS[i].x, POST_H, POSTS[i].z)
      B.set(POSTS[i + 1].x, POST_H, POSTS[i + 1].z)
      const n = Math.max(4, Math.round(A.distanceTo(B) / 0.55))
      const sag = 0.1 + 0.07 * A.distanceTo(B)
      let prev = A.clone()
      for (let k = 1; k <= n; k++) {
        const t = k / n
        const p = A.clone().lerp(B, t)
        p.y -= sag * 4 * t * (1 - t)
        wire.push(prev.x, prev.y, prev.z, p.x, p.y, p.z)
        if (k < n) bulbs.push(p.clone().setY(p.y - 0.045))
        prev = p
      }
    }
    const posts = merge(POSTS.flatMap((p) => [cyl(0.022, 0.028, POST_H, at(p.x, POST_H / 2, p.z), 10), cyl(0.09, 0.1, 0.03, at(p.x, 0.015, p.z), 14), new THREE.SphereGeometry(0.04, 8, 6).translate(p.x, POST_H + 0.02, p.z)]))
    const lines = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3))
    const bulbGeo = new THREE.SphereGeometry(0.032, 8, 6)
    const glowGeo = new THREE.BufferGeometry().setFromPoints(bulbs)
    const mats = {
      post: new THREE.MeshStandardMaterial({ color: '#16181c', metalness: 0.8, roughness: 0.35 }),
      line: new THREE.LineBasicMaterial({ color: '#1a1c20' }),
      bulb: new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }),
      glow: new THREE.PointsMaterial({ map: glowDot(), size: 0.62, sizeAttenuation: true, color: '#ffb866', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 }),
    }
    const inst = new THREE.InstancedMesh(bulbGeo, mats.bulb, bulbs.length)
    const m = new THREE.Matrix4()
    bulbs.forEach((b, i) => inst.setMatrixAt(i, m.makeTranslation(b.x, b.y, b.z)))
    inst.instanceMatrix.needsUpdate = true
    return { posts, lines, bulbGeo, glowGeo, mats, inst, count: bulbs.length }
  }, [])
  useEffect(
    () => () => {
      rig.posts.dispose()
      rig.lines.dispose()
      rig.bulbGeo.dispose()
      rig.glowGeo.dispose()
      rig.inst.dispose()
      Object.values(rig.mats).forEach((m) => m.dispose())
    },
    [rig],
  )
  useFrame(({ clock }) => {
    const d = dusk()
    // Off by day (a pale bead); at night warm, with the faintest shimmer.
    rig.mats.bulb.color.set('#bdb39f').lerp(new THREE.Color('#ffd9a0').multiplyScalar(1.9), d)
    rig.mats.glow.opacity = d * (0.62 + 0.05 * Math.sin(clock.elapsedTime * 1.3))
  })
  return (
    <group>
      <mesh geometry={rig.posts} material={rig.mats.post} castShadow />
      <lineSegments geometry={rig.lines} material={rig.mats.line} />
      <primitive object={rig.inst} />
      <points geometry={rig.glowGeo} material={rig.mats.glow} frustumCulled={false} renderOrder={4} />
    </group>
  )
}

// ---------------------------------------------------------------- the pool's lights

const spillVert = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const spillFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uI;
  uniform vec4 uPool; // r0, r1, a0, a1
  uniform float uHouse;
  varying vec3 vWorld;
  void main() {
    float r = length(vWorld.xz);
    if (r < uHouse) discard;
    float a = atan(-vWorld.z, vWorld.x);
    float dr = max(max(uPool.x - r, r - uPool.y), 0.0);
    float da = max(max(uPool.z - a, a - uPool.w), 0.0) * r;
    float d = length(vec2(dr, da));
    // Nothing on the water (it has its own light) and nothing far from it.
    float inside = step(d, 0.001);
    float k = exp(-d * 1.15) * (1.0 - smoothstep(2.4, 4.2, d)) * (1.0 - inside);
    gl_FragColor = vec4(uColor * uI * k * 0.5, 1.0);
  }
`

function PoolLights() {
  const rig = useMemo(() => {
    const p = POOL
    const arc = (r0: number, r1: number) => new THREE.RingGeometry(r0, r1, 96, 1, p.a0, p.a1 - p.a0)
    const rim = merge([arc(p.r0 - 0.085, p.r0 - 0.035), arc(p.r1 + 0.035, p.r1 + 0.085)])
    const side = (a: number, o: number) => box(p.r1 - p.r0 + 0.1, 0.012, 0.05, at(((p.r0 + p.r1) / 2) * Math.cos(a + o), 0.006, -((p.r0 + p.r1) / 2) * Math.sin(a + o), 0, a + o))
    const sides = merge([side(p.a0, -0.0035), side(p.a1, 0.0035)])
    const lampGeo = new THREE.BufferGeometry().setFromPoints(POOL_LAMPS.map((l) => new THREE.Vector3(l.x, -0.045, l.z)))
    const mats = {
      rim: new THREE.MeshBasicMaterial({ color: '#19d9ff', toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      lamp: new THREE.PointsMaterial({ map: glowDot(), size: 2.6, sizeAttenuation: true, color: '#33e6ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 }),
      spill: new THREE.ShaderMaterial({
        vertexShader: spillVert,
        fragmentShader: spillFrag,
        uniforms: { uColor: { value: new THREE.Color('#1fc7e6') }, uI: { value: 0 }, uPool: { value: new THREE.Vector4(p.r0, p.r1, p.a0, p.a1) }, uHouse: { value: HOUSE.r + 0.1 } },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    }
    const plane = new THREE.PlaneGeometry(60, 26)
    return { rim, sides, lampGeo, mats, plane }
  }, [])
  useEffect(
    () => () => {
      rig.rim.dispose()
      rig.sides.dispose()
      rig.lampGeo.dispose()
      rig.plane.dispose()
      Object.values(rig.mats).forEach((m) => m.dispose())
    },
    [rig],
  )
  useFrame(({ clock }) => {
    const d = dusk()
    const lift = 0.22 + 1.7 * d
    rig.mats.rim.color.set('#19d9ff').multiplyScalar(lift)
    rig.mats.lamp.opacity = 0.1 + 0.5 * d + 0.03 * Math.sin(clock.elapsedTime * 0.9)
    rig.mats.spill.uniforms.uI.value = 0.12 + 1.2 * d
  })
  return (
    <group>
      <mesh geometry={rig.rim} material={rig.mats.rim} rotation-x={-Math.PI / 2} position-y={0.012} />
      <mesh geometry={rig.sides} material={rig.mats.rim} />
      <points geometry={rig.lampGeo} material={rig.mats.lamp} frustumCulled={false} renderOrder={3} />
      <mesh geometry={rig.plane} material={rig.mats.spill} rotation-x={-Math.PI / 2} position={[0, 0.014, -19]} renderOrder={2} frustumCulled={false} />
    </group>
  )
}

// ---------------------------------------------------------------- wading

const RINGS = 5
const tmp = new THREE.Vector2()

/** On foot in the shallows: rings spread from where you step, and the water you hear follows you. */
function Wading() {
  const group = useRef<THREE.Group>(null)
  const rig = useMemo(() => {
    const geo = new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2)
    const rings = Array.from({ length: RINGS }, () => ({
      mat: new THREE.MeshBasicMaterial({ color: '#cfeefa', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
      age: 9,
      x: 0,
      z: 0,
    }))
    return { geo, rings, next: 0, last: new THREE.Vector2(1e4, 1e4), walked: 0, wet: false }
  }, [])
  useEffect(
    () => () => {
      rig.geo.dispose()
      rig.rings.forEach((r) => r.mat.dispose())
      poolSoundStop()
    },
    [rig],
  )
  useFrame(({ camera }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const { x, z } = camera.position
    const w = wadeDepth(x, z) / SHELF.max
    poolSoundStep(x, z, w, performance.now())
    const spawn = (strength: number) => {
      const r = rig.rings[rig.next]
      rig.next = (rig.next + 1) % RINGS
      r.age = 0
      r.x = x
      r.z = z
      r.mat.userData.s = strength
    }
    const moved = rig.last.distanceTo(tmp.set(x, z))
    rig.last.set(x, z)
    if (w > 0.03) {
      if (!rig.wet) {
        rig.wet = true
        poolSplash(0.9)
        spawn(0.9)
      }
      rig.walked += moved < 1 ? moved : 0
      if (rig.walked > 0.7) {
        rig.walked = 0
        poolSplash(0.35 + 0.4 * w)
        spawn(0.5)
      }
    } else {
      rig.wet = false
      rig.walked = 0
    }
    rig.rings.forEach((r, i) => {
      r.age += dt
      const u = r.age / 2.1
      const m = group.current?.children[i] as THREE.Mesh | undefined
      if (!m) return
      m.visible = u < 1
      if (u >= 1) return
      m.position.set(r.x, -0.05, r.z)
      m.scale.setScalar(0.25 + 1.5 * (1 - (1 - u) * (1 - u)))
      r.mat.opacity = (r.mat.userData.s ?? 0.5) * 0.55 * (1 - u) * (1 - u)
    })
  })
  return (
    <group ref={group}>
      {rig.rings.map((r, i) => (
        <mesh key={i} geometry={rig.geo} material={r.mat} visible={false} renderOrder={3} />
      ))}
    </group>
  )
}

export function Terrace() {
  const walking = useStation((s) => s.mode === 'walk')
  return (
    <>
      <Furniture />
      <Hearths />
      <StringLights />
      <PoolLights />
      {walking && <Wading />}
    </>
  )
}
