import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useHub } from '../hub/client'
import { actSeconds, doorTarget, HAND, handReset, handStep, SIP_COST, SIP_S } from './balconystate'
import { glowDot } from './coastland'
import { HOUSE, SLIDER, TABLE } from './layout'
import { SKY } from './sky'
import { useStation } from './stationStore'

/**
 * The terrace's furniture and the house's glass door. The middle glass bay
 * is a real sliding door on a curved track: it parks inside the bay beside
 * it while you are at the desk or flying, and when you walk it shuts, then
 * slides open as you come near and shuts behind you (layout.ts SLIDER; you
 * can only walk through once it is open). Out on the terrace a bar table
 * holds a decanter, a tumbler of whiskey with ice, an ashtray and a pack:
 * E pours and sips, Q takes a cigarette and draws on it (balconystate.ts).
 */

const STEP = Math.PI / HOUSE.bays
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// ---------------------------------------------------------------- the sliding door

const PANE_Y0 = 0.06
const PANE_H = HOUSE.ceiling - 0.14 - PANE_Y0

export function SlidingDoor({ glass }: { glass: THREE.Material }) {
  const group = useRef<THREE.Group>(null)
  const t = useRef(1)
  const rig = useMemo(() => {
    const r = HOUSE.r - 0.1
    const a0 = HOUSE.door * STEP + 0.004
    const len = STEP - 0.008
    const curved = (h: number, y: number) => new THREE.CylinderGeometry(r, r, h, 20, 1, true, a0 + Math.PI / 2, len).translate(0, y, 0)
    const stile = (a: number) => {
      const g = new THREE.BoxGeometry(0.06, PANE_H, 0.05)
      g.rotateY(a - Math.PI / 2)
      return g.translate(r * Math.cos(a), PANE_Y0 + PANE_H / 2, -r * Math.sin(a))
    }
    const frame = new THREE.MeshStandardMaterial({ color: '#0a0a0c', metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide })
    return {
      pane: curved(PANE_H, PANE_Y0 + PANE_H / 2),
      rails: [curved(0.1, PANE_Y0 + 0.05), curved(0.1, PANE_Y0 + PANE_H - 0.05)],
      stiles: [stile(a0), stile(a0 + len)],
      frame,
    }
  }, [])
  useEffect(
    () => () => {
      rig.pane.dispose()
      rig.rails.forEach((g) => g.dispose())
      rig.stiles.forEach((g) => g.dispose())
      rig.frame.dispose()
    },
    [rig],
  )

  useFrame(({ camera }, dt) => {
    const want = doorTarget(useStation.getState().mode === 'walk', camera.position.x, camera.position.z)
    const d = Math.min(dt, 0.05)
    t.current = useHub.getState().prefs.reducedMotion ? want : t.current + clamp(want - t.current, -d * 0.55, d * 0.55)
    SLIDER.open = t.current * t.current * (3 - 2 * t.current)
    if (group.current) group.current.rotation.y = SLIDER.open * STEP
  })

  return (
    <group ref={group} rotation-y={STEP}>
      <mesh geometry={rig.pane} material={glass} renderOrder={6} />
      {rig.rails.map((g, i) => (
        <mesh key={i} geometry={g} material={rig.frame} />
      ))}
      {rig.stiles.map((g, i) => (
        <mesh key={i} geometry={g} material={rig.frame} />
      ))}
    </group>
  )
}

// ---------------------------------------------------------------- the tumbler

type Tumbler = { group: THREE.Group; update: (level: number, shake: number, time: number) => void; dispose: () => void }

/** A rocks glass with whiskey and two ice cubes. `hand` draws it over everything, like a game's held item. */
function buildTumbler(hand: boolean): Tumbler {
  const flags = hand ? { depthTest: false, depthWrite: false } : {}
  const shell = new THREE.MeshPhysicalMaterial({ color: '#e3eef2', transparent: true, opacity: 0.24, roughness: 0.03, metalness: 0, envMapIntensity: 1.8, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, ...flags })
  const whiskey = new THREE.MeshStandardMaterial({ color: '#c8741a', emissive: '#6a2c00', emissiveIntensity: 0.55, roughness: 0.15, transparent: true, opacity: 0.88, ...flags })
  const ice = new THREE.MeshPhysicalMaterial({ color: '#f1f8ff', transparent: true, opacity: 0.55, roughness: 0.08, clearcoat: 1, envMapIntensity: 1.6, ...flags })
  const geos = [
    new THREE.CylinderGeometry(0.04, 0.034, 0.09, 28, 1, true).translate(0, 0.057, 0),
    new THREE.CylinderGeometry(0.034, 0.034, 0.014, 28).translate(0, 0.016, 0),
    new THREE.CylinderGeometry(0.0365, 0.0335, 0.062, 28).translate(0, 0.031, 0),
    new THREE.BoxGeometry(0.026, 0.026, 0.026),
  ]
  const group = new THREE.Group()
  const liquid = new THREE.Mesh(geos[2], whiskey)
  liquid.position.y = 0.018
  const cubes = [new THREE.Mesh(geos[3], ice), new THREE.Mesh(geos[3], ice)]
  cubes[0].rotation.set(0.5, 0.4, 0.2)
  cubes[1].rotation.set(0.2, 1.0, 0.6)
  const wall = new THREE.Mesh(geos[0], shell)
  const base = new THREE.Mesh(geos[1], shell)
  liquid.renderOrder = hand ? 1000 : 0
  cubes.forEach((c) => (c.renderOrder = hand ? 1001 : 0))
  wall.renderOrder = base.renderOrder = hand ? 1002 : 0
  group.add(liquid, ...cubes, base, wall)
  return {
    group,
    update(level, shake, time) {
      liquid.scale.y = Math.max(0.001, level)
      liquid.visible = level > 0.02
      const top = 0.018 + 0.062 * level
      cubes.forEach((c, i) => {
        c.visible = level > 0.12
        c.position.set((i ? 0.011 : -0.012) + Math.sin(time * 38 + i * 2) * shake, top - 0.014 + Math.sin(time * 1.3 + i) * 0.0012 + Math.abs(Math.sin(time * 31 + i)) * shake * 0.8, (i ? -0.008 : 0.006) + Math.cos(time * 33 + i) * shake)
      })
    },
    dispose() {
      geos.forEach((g) => g.dispose())
      shell.dispose()
      whiskey.dispose()
      ice.dispose()
    },
  }
}

// ---------------------------------------------------------------- the bar table

export function BarTable() {
  const rig = useMemo(() => {
    const tumbler = buildTumbler(false)
    const steel = new THREE.MeshStandardMaterial({ color: '#16181c', metalness: 0.85, roughness: 0.32 })
    const glassM = new THREE.MeshPhysicalMaterial({ color: '#dfe8ec', transparent: true, opacity: 0.3, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.8, depthWrite: false })
    const amber = new THREE.MeshStandardMaterial({ color: '#b9661a', emissive: '#5a2400', emissiveIntensity: 0.5, roughness: 0.2 })
    const paper = new THREE.MeshStandardMaterial({ color: '#e8e4dc', roughness: 0.7 })
    const body = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.05, 0), new THREE.Vector2(0.062, 0.03), new THREE.Vector2(0.06, 0.1), new THREE.Vector2(0.03, 0.15), new THREE.Vector2(0.016, 0.19), new THREE.Vector2(0.02, 0.215), new THREE.Vector2(0.001, 0.215)]
    const fill = [new THREE.Vector2(0.001, 0.004), new THREE.Vector2(0.046, 0.004), new THREE.Vector2(0.057, 0.03), new THREE.Vector2(0.055, 0.075), new THREE.Vector2(0.001, 0.075)]
    const geos = {
      top: new THREE.CylinderGeometry(0.42, 0.42, 0.03, 40),
      stem: new THREE.CylinderGeometry(0.028, 0.028, 0.72, 16),
      foot: new THREE.CylinderGeometry(0.24, 0.26, 0.03, 32),
      decanter: new THREE.LatheGeometry(body, 28),
      fill: new THREE.LatheGeometry(fill, 28),
      tray: new THREE.CylinderGeometry(0.07, 0.06, 0.02, 24),
      pack: new THREE.BoxGeometry(0.058, 0.014, 0.092),
    }
    return { tumbler, steel, glassM, amber, paper, geos }
  }, [])
  const stand = useRef<THREE.Group>(null)
  useEffect(
    () => () => {
      rig.tumbler.dispose()
      Object.values(rig.geos).forEach((g) => g.dispose())
      ;[rig.steel, rig.glassM, rig.amber, rig.paper].forEach((m) => m.dispose())
    },
    [rig],
  )
  useFrame(({ clock }) => {
    // The glass leaves the table in your hand and comes back when you put it down.
    if (stand.current) stand.current.visible = !HAND.glass
    rig.tumbler.update(HAND.level, 0, clock.elapsedTime)
  })
  return (
    <group position={[TABLE.x, 0, TABLE.z]}>
      <mesh geometry={rig.geos.foot} material={rig.steel} position-y={0.015} castShadow />
      <mesh geometry={rig.geos.stem} material={rig.steel} position-y={0.39} castShadow />
      <mesh geometry={rig.geos.top} material={rig.steel} position-y={0.735} castShadow receiveShadow />
      <group position={[-0.12, 0.75, -0.08]}>
        <mesh geometry={rig.geos.decanter} material={rig.glassM} renderOrder={2} />
        <mesh geometry={rig.geos.fill} material={rig.amber} />
      </group>
      <group ref={stand} position={[0.14, 0.75, 0.1]}>
        <primitive object={rig.tumbler.group} />
      </group>
      <mesh geometry={rig.geos.tray} material={rig.glassM} position={[0.2, 0.76, -0.16]} renderOrder={2} />
      <mesh geometry={rig.geos.pack} material={rig.paper} position={[-0.2, 0.757, 0.18]} rotation-y={0.5} />
    </group>
  )
}

// ---------------------------------------------------------------- in hand

type Cig = { group: THREE.Group; tilt: THREE.Group; update: (len: number, glow: number) => void; tip: THREE.Object3D; dispose: () => void }

function buildCigarette(): Cig {
  const flags = { depthTest: false, depthWrite: false }
  const paper = new THREE.MeshStandardMaterial({ color: '#f1ede4', roughness: 0.7, ...flags })
  const filter = new THREE.MeshStandardMaterial({ color: '#c58b4a', roughness: 0.8, ...flags })
  const ash = new THREE.MeshStandardMaterial({ color: '#6c6c70', roughness: 1, ...flags })
  const ember = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a1c').multiplyScalar(2.2), toneMapped: false, ...flags })
  const glow = new THREE.SpriteMaterial({ map: glowDot(), color: '#ff7a30', blending: THREE.AdditiveBlending, toneMapped: false, transparent: true, ...flags })
  const geos = [new THREE.CylinderGeometry(0.0042, 0.0042, 1, 10).translate(0, 0.5, 0), new THREE.CylinderGeometry(0.0044, 0.0044, 0.028, 10).translate(0, -0.014, 0), new THREE.CylinderGeometry(0.0043, 0.0043, 0.005, 10)]
  const group = new THREE.Group()
  const tilt = new THREE.Group()
  const tube = new THREE.Mesh(geos[0], paper)
  const tail = new THREE.Mesh(geos[1], filter)
  const cherry = new THREE.Mesh(geos[2], ember)
  const cinder = new THREE.Mesh(geos[2], ash)
  const sprite = new THREE.Sprite(glow)
  ;[tube, tail, cherry, cinder, sprite].forEach((o) => (o.renderOrder = 1003))
  tilt.add(tube, tail, cinder, cherry, sprite)
  group.add(tilt)
  return {
    group,
    tilt,
    tip: cherry,
    update(len, g) {
      const l = 0.012 + 0.052 * len
      tube.scale.y = l
      cinder.position.y = l + 0.0025
      cherry.position.y = l + 0.0075
      sprite.position.y = l + 0.008
      ember.color.set('#ff5a1c').multiplyScalar(1 + g * 1.6)
      sprite.scale.setScalar(0.014 + 0.03 * g)
      glow.opacity = clamp(0.35 + g * 0.65, 0, 1)
    },
    dispose() {
      geos.forEach((g) => g.dispose())
      ;[paper, filter, ash, ember, glow].forEach((m) => m.dispose())
    },
  }
}

const POOL = 96
const smokeVert = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  uniform float uScale;
  varying float vA;
  void main() {
    vA = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(0.05, -mv.z);
  }
`
const smokeFrag = /* glsl */ `
  uniform vec3 uColor;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    gl_FragColor = vec4(uColor, smoothstep(1.0, 0.0, d) * vA);
  }
`

/** What is in your hands, drawn over the view, and the smoke it makes in the room. */
export function HandProps() {
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const rig = useRef<THREE.Group>(null)
  const parts = useMemo(() => {
    const tumbler = buildTumbler(true)
    const cig = buildCigarette()
    const hold = { glass: new THREE.Group(), cig: new THREE.Group() }
    hold.glass.add(tumbler.group)
    hold.cig.add(cig.group)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(POOL * 3).fill(1e4), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(POOL), 1).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(POOL), 1).setUsage(THREE.DynamicDrawUsage))
    const mat = new THREE.ShaderMaterial({ vertexShader: smokeVert, fragmentShader: smokeFrag, uniforms: { uScale: { value: 800 }, uColor: { value: new THREE.Color('#9aa2b0') } }, transparent: true, depthWrite: false })
    const p = { vel: new Float32Array(POOL * 3), age: new Float32Array(POOL).fill(9), life: new Float32Array(POOL).fill(1), a0: new Float32Array(POOL), s0: new Float32Array(POOL), next: 0 }
    return { tumbler, cig, hold, geo, mat, p, tmp: new THREE.Vector3(), tip: new THREE.Vector3(), dir: new THREE.Vector3() }
  }, [])
  useEffect(
    () => () => {
      handReset()
      parts.tumbler.dispose()
      parts.cig.dispose()
      parts.geo.dispose()
      parts.mat.dispose()
    },
    [parts],
  )

  useFrame(({ camera, clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const time = clock.elapsedTime
    handStep(dt, camera.position.x, camera.position.z)
    const g = rig.current
    if (!g) return
    camera.updateMatrixWorld()
    g.matrix.copy(camera.matrixWorld)
    g.matrixWorldNeedsUpdate = true

    const { tumbler: glass, cig, hold, p, tmp, tip, dir } = parts
    const sipping = HAND.act === 'sip'
    const dragging = HAND.act === 'drag'
    const sp = sipping ? HAND.t / SIP_S : 0
    const dp = dragging ? HAND.t / actSeconds('drag', HAND.smoke) : 0

    // The glass: lifted to the mouth, tipped, and the level goes down as it is drunk.
    hold.glass.visible = HAND.glass
    if (HAND.glass) {
      const lift = smooth(0, 0.26, sp) - smooth(0.68, 1, sp)
      const tip = smooth(0.2, 0.42, sp) * (1 - smooth(0.6, 0.76, sp))
      hold.glass.position.set(0.2 - 0.13 * lift, -0.25 + 0.1 * lift, -0.42 + 0.15 * lift)
      hold.glass.rotation.set(0.1 + 1.1 * tip, 0.2 * (1 - lift), -0.08 * (1 - lift))
      glass.update(HAND.level - SIP_COST * smooth(0.3, 0.62, sp), tip * 0.006, time)
    }

    // The cigarette: raised to the lips, a long pull that brightens the ember, lowered while the smoke comes out.
    hold.cig.visible = !!HAND.smoke && !HAND.released
    let glow = 0.25 + 0.08 * Math.sin(time * 3.1)
    let tipPos = null as THREE.Vector3 | null
    if (hold.cig.visible) {
      const lift = smooth(0, 0.15, dp) - smooth(0.55, 0.7, dp)
      const pull = smooth(0.17, 0.25, dp) * (1 - smooth(0.38, 0.45, dp))
      glow += pull * 0.9
      hold.cig.position.set(0.17 - 0.13 * lift, -0.22 + 0.11 * lift, -0.38 + 0.2 * lift)
      cig.group.rotation.set(0, 0.35 * (1 - lift), 0)
      cig.tilt.rotation.set(-Math.PI / 2 + 0.35 + 0.55 * lift, 0, 0.1 * (1 - lift))
      cig.update(HAND.len - 0.15 * smooth(0.2, 0.4, dp), glow)
      tipPos = cig.tip.getWorldPosition(tip)
    }

    // Smoke: a thin thread off the ember, and a slow breath out after each pull.
    const emit = (at: THREE.Vector3, vx: number, vy: number, vz: number, life: number, a0: number, s0: number) => {
      const i = p.next
      p.next = (p.next + 1) % POOL
      const pos = parts.geo.attributes.position as THREE.BufferAttribute
      pos.setXYZ(i, at.x, at.y, at.z)
      p.vel[i * 3] = vx
      p.vel[i * 3 + 1] = vy
      p.vel[i * 3 + 2] = vz
      p.age[i] = 0
      p.life[i] = life
      p.a0[i] = a0
      p.s0[i] = s0
    }
    const breathing = dragging && dp > 0.42 && dp < 0.9
    if (tipPos && Math.random() < dt * 7) emit(tipPos, 0.02 + Math.random() * 0.03, 0.1, (Math.random() - 0.5) * 0.03, 3 + Math.random() * 1.5, 0.22, 0.012)
    if (breathing) {
      const n = (1 - (dp - 0.42) / 0.48) * 55 * dt
      const k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0)
      camera.getWorldDirection(dir)
      for (let j = 0; j < k; j++) {
        tmp.set((Math.random() - 0.5) * 0.02, -0.11, -0.2).applyMatrix4(camera.matrixWorld)
        emit(tmp, dir.x * 0.35 + (Math.random() - 0.5) * 0.12, 0.07 + Math.random() * 0.05, dir.z * 0.35 + (Math.random() - 0.5) * 0.12, 3.5 + Math.random() * 2, 0.34, 0.035)
      }
    }
    const pos = parts.geo.attributes.position as THREE.BufferAttribute
    const alpha = parts.geo.attributes.aAlpha as THREE.BufferAttribute
    const sz = parts.geo.attributes.aSize as THREE.BufferAttribute
    for (let i = 0; i < POOL; i++) {
      if (p.age[i] >= p.life[i]) {
        alpha.setX(i, 0)
        continue
      }
      p.age[i] += dt
      const u = p.age[i] / p.life[i]
      const drag = Math.exp(-0.9 * dt)
      p.vel[i * 3] = p.vel[i * 3] * drag + 0.05 * dt
      p.vel[i * 3 + 1] = p.vel[i * 3 + 1] * drag + 0.03 * dt
      p.vel[i * 3 + 2] *= drag
      pos.setXYZ(i, pos.getX(i) + p.vel[i * 3] * dt, pos.getY(i) + p.vel[i * 3 + 1] * dt, pos.getZ(i) + p.vel[i * 3 + 2] * dt)
      alpha.setX(i, p.a0[i] * smooth(0, 0.08, u) * (1 - u) * (1 - u))
      sz.setX(i, p.s0[i] * (1 + 4 * u))
    }
    pos.needsUpdate = alpha.needsUpdate = sz.needsUpdate = true
    // Pale by day, dark at night.
    const night = clamp((SKY.uExposure.value - 1.5) / 4, 0, 1)
    const lum = 0.78 - 0.42 * night
    parts.mat.uniforms.uColor.value.setRGB(lum * 0.96, lum, lum * 1.08)
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 60
    parts.mat.uniforms.uScale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360))
  })

  return (
    <>
      <group ref={rig} matrixAutoUpdate={false}>
        <primitive object={parts.hold.glass} />
        <primitive object={parts.hold.cig} />
      </group>
      <points geometry={parts.geo} material={parts.mat} frustumCulled={false} renderOrder={5} />
    </>
  )
}
