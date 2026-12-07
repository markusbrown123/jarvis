import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ground } from './coastland'
import { GARDEN } from './garden'
import { ESTATE, HOUSE, inGarageFootprint } from './layout'
import { motion } from './shared'
import { SKY } from './sky'
import { PERGOLA, PLANTERS, POST_H, POSTS } from './terraceplan'

/**
 * The terrace's Christmas lights: classic string lights with bulbs alternating
 * red, green, red, green along every strand, each with its own matching glow. Draped under the
 * roof's lip with short drops, wound along the handrail, swagged from the
 * string-light posts and up to the roof over the pool, hung as a canopy over
 * the bar's pergola, and spiralled round the garden's trees and the planters.
 *
 * Every bulb is one tiny emissive bead plus one soft glow, so the whole lot is
 * a wire, an instanced mesh and a points draw (three calls), and none is a real
 * light. Each glow twinkles on its own slow phase, gently, and all of it
 * follows the night (dim and pale by day).
 */

const dusk = () => Math.min(1, Math.max(0, (SKY.uExposure.value - 1.4) / 6))

const RED = new THREE.Color(1.0, 0.2, 0.13)
const GREEN = new THREE.Color(0.26, 1.0, 0.42)
/** What a glow adds on top of the sky, per kind of bulb (HDR, additive). */
const GLOW = [new THREE.Color(1.0, 0.16, 0.08).multiplyScalar(0.8), new THREE.Color(0.2, 1.0, 0.32).multiplyScalar(0.7)]
const BEAD = [RED, GREEN]

type Bulb = { x: number; y: number; z: number; kind: 0 | 1 }

/** The roof's outline over the terrace at a house angle (lair.py roof_edge). */
const roofEdge = (a: number) => {
  const w = Math.max(0, Math.sin(a)) ** 1.3
  return HOUSE.roofBack + HOUSE.roofReach * w + HOUSE.roofSwoop * Math.sin(2 * a + 0.6) * w
}

/** A bright pin of a core in a wide, soft halo: a small bulb seen through a little haze. */
function bulbGlow() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.07, 'rgba(255,255,255,0.85)')
  r.addColorStop(0.2, 'rgba(255,255,255,0.28)')
  r.addColorStop(0.45, 'rgba(255,255,255,0.07)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function seeded(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

function build() {
  const rnd = seeded(2024)
  const bulbs: Bulb[] = []
  const wire: number[] = []
  const phase: number[] = []
  const speed: number[] = []
  // Red, green, red, green along each strand; `strand()` starts the next one on red.
  let n = 0
  const strand = () => {
    n = 0
  }
  const kind = (): 0 | 1 => (n++ % 2 ? 1 : 0)
  const bulb = (x: number, y: number, z: number, k = kind()) => {
    bulbs.push({ x, y, z, kind: k })
    phase.push(rnd() * 6.283)
    speed.push(0.5 + rnd() * 1.1)
  }
  const seg = (a: THREE.Vector3, b: THREE.Vector3) => wire.push(a.x, a.y, a.z, b.x, b.y, b.z)
  const A = new THREE.Vector3()
  const B = new THREE.Vector3()

  /** A wire hung between two points with its sag, a bulb every `pitch` metres along it. */
  const swag = (from: THREE.Vector3, to: THREE.Vector3, sag: number, pitch: number, ends = false) => {
    strand()
    const len = from.distanceTo(to)
    const steps = Math.max(3, Math.round(len / pitch))
    let prev = from.clone()
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const p = from.clone().lerp(to, t)
      p.y -= sag * 4 * t * (1 - t)
      seg(prev, p)
      if (i < steps || ends) bulb(p.x, p.y - 0.012, p.z)
      prev = p
    }
  }

  // ---- the roofline: swags under the lip, a few short drops at every joint.
  const H = HOUSE.ceiling
  const a0 = (11 * Math.PI) / 180
  const a1 = Math.PI - a0
  const joints = 40
  const lip = (a: number) => {
    const r = roofEdge(a) - 0.1
    return new THREE.Vector3(r * Math.cos(a), H - 0.07, -r * Math.sin(a))
  }
  for (let i = 0; i < joints; i++) {
    const p = lip(a0 + ((a1 - a0) * i) / joints)
    const q = lip(a0 + ((a1 - a0) * (i + 1)) / joints)
    swag(p, q, 0.3, 0.27)
    strand()
    const drop = i % 2 ? 0.5 : 0.3
    for (let k = 1; k * 0.15 <= drop + 0.01; k++) bulb(p.x, p.y - k * 0.15, p.z)
    seg(p, A.set(p.x, p.y - drop, p.z))
  }

  // ---- the handrail: a fine strand wound along the top of the balustrade, dipping between its posts.
  {
    const r = HOUSE.rail - 0.02
    const d = HOUSE.deck
    const posts = Math.round(((d.a1 - d.a0) * HOUSE.rail) / 2.6)
    for (let i = 0; i < posts; i++) {
      const u = d.a0 + ((d.a1 - d.a0) * i) / posts
      const v = d.a0 + ((d.a1 - d.a0) * (i + 1)) / posts
      // v3 preview: no handrail across the opening to the stair landing, so no strand there either
      if (HOUSE.gap && v > HOUSE.gap.a0 && u < HOUSE.gap.a1) continue
      A.set(r * Math.cos(u), 1.115, -r * Math.sin(u))
      B.set(r * Math.cos(v), 1.115, -r * Math.sin(v))
      swag(A.clone(), B.clone(), 0.045, 0.19)
    }
  }

  // ---- the string-light posts: a swag from post to post, and a longer one up to the roof over the pool from every other.
  for (let i = 0; i + 1 < POSTS.length; i++) {
    A.set(POSTS[i].x, POST_H, POSTS[i].z)
    B.set(POSTS[i + 1].x, POST_H, POSTS[i + 1].z)
    swag(A.clone(), B.clone(), 0.1 + 0.07 * A.distanceTo(B), 0.34)
  }
  POSTS.forEach((p, i) => {
    if (i % 2) return
    const a = (p.deg * Math.PI) / 180
    const r = roofEdge(a) - 0.1
    A.set(p.x, POST_H, p.z)
    B.set(r * Math.cos(a), H - 0.07, -r * Math.sin(a))
    swag(A.clone(), B.clone(), 0.28, 0.3)
  })

  // ---- the pergola's canopy: strands across it, hung just under the rafters.
  {
    const { lo, hi } = PERGOLA
    for (const f of [0.15, 0.38, 0.62, 0.85]) {
      A.set(lo.inner.x + (lo.outer.x - lo.inner.x) * f, POST_H - 0.04, lo.inner.z + (lo.outer.z - lo.inner.z) * f)
      B.set(hi.inner.x + (hi.outer.x - hi.inner.x) * f, POST_H - 0.04, hi.inner.z + (hi.outer.z - hi.inner.z) * f)
      swag(A.clone(), B.clone(), 0.2, 0.2, true)
    }
    // And a drop from each outer corner, so the posts don't end bare.
    for (const q of [lo, hi])
      for (const side of [q.inner, q.outer]) {
        strand()
        for (let k = 0; k < 6; k++) bulb(side.x, POST_H - 0.12 - k * 0.14, side.z)
      }
  }

  // ---- the garden's trees (the ones estate.tsx plants: none under a pavilion or in the garage): a spiral up and round each crown, and the trunk wound close.
  const free = (x: number, z: number) => !inGarageFootprint(x, z, 1) && !ESTATE.wings.some(([wx, wz, wr]) => Math.hypot(x - wx, z - wz) < wr + 1) && Math.hypot(x - 1, z - 17) > 3.5
  for (const [x, z, top] of GARDEN.trees) {
    if (!free(x, z)) continue
    const s = top / 6.5
    const ground0 = Math.max(ground(x, z).h, -0.2)
    const turns = 6
    strand()
    const steps = turns * 26
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const r = 2.3 * s * Math.sin(Math.PI * (0.1 + 0.85 * t) ** 0.9) + 0.05
      const ang = t * turns * 6.283 + x
      bulb(x + r * Math.cos(ang), ground0 + s * (2.3 + 3.7 * t), z + r * Math.sin(ang))
    }
    strand()
    for (let i = 0; i < 18; i++) {
      const ang = i * 1.9
      bulb(x + 0.22 * s * Math.cos(ang), ground0 + 0.2 + i * ((2.2 * s) / 18), z + 0.22 * s * Math.sin(ang))
    }
  }

  // ---- the planters' little trees, wound round.
  for (const q of PLANTERS) {
    strand()
    for (let i = 0; i < 28; i++) {
      const t = i / 27
      const ang = t * 3 * 6.283
      const r = 0.38 * Math.sin(Math.PI * (0.15 + 0.7 * t))
      bulb(q.x + r * Math.cos(ang), 0.7 + t * 0.75, q.z + r * Math.sin(ang))
    }
  }

  return { bulbs, wire, phase, speed }
}

/** The glow's vertex shader takes each bulb's phase and rate and brightens it by a slow twinkle. */
function twinkle(m: THREE.PointsMaterial, uniforms: { uTime: { value: number }; uAmp: { value: number } }) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime
    sh.uniforms.uAmp = uniforms.uAmp
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aTwinkle;\nuniform float uTime;\nuniform float uAmp;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n  float tw = 1.0 - uAmp * (0.5 + 0.5 * sin(uTime * aTwinkle.y + aTwinkle.x)) * (0.6 + 0.4 * sin(uTime * aTwinkle.y * 0.37 + aTwinkle.x * 2.3));\n  vColor *= tw;')
  }
  m.customProgramCacheKey = () => 'christmas-twinkle'
}

export function ChristmasLights() {
  const rig = useMemo(() => {
    const { bulbs, wire, phase, speed } = build()
    const count = bulbs.length
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const tw = new Float32Array(count * 2)
    bulbs.forEach((b, i) => {
      pos.set([b.x, b.y, b.z], i * 3)
      col.set([GLOW[b.kind].r, GLOW[b.kind].g, GLOW[b.kind].b], i * 3)
      tw.set([phase[i], speed[i]], i * 2)
    })
    const glowGeo = new THREE.BufferGeometry()
    glowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    glowGeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    glowGeo.setAttribute('aTwinkle', new THREE.BufferAttribute(tw, 2))
    const lines = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3))
    const beadGeo = new THREE.SphereGeometry(0.016, 6, 4)
    const uniforms = { uTime: { value: 0 }, uAmp: { value: 0.22 } }
    const mats = {
      wire: new THREE.LineBasicMaterial({ color: '#16221c' }),
      bead: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      glow: new THREE.PointsMaterial({ map: bulbGlow(), size: 0.2, sizeAttenuation: true, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 }),
    }
    twinkle(mats.glow, uniforms)
    const inst = new THREE.InstancedMesh(beadGeo, mats.bead, count)
    const m = new THREE.Matrix4()
    bulbs.forEach((b, i) => {
      inst.setMatrixAt(i, m.makeTranslation(b.x, b.y, b.z))
      inst.setColorAt(i, BEAD[b.kind])
    })
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    inst.frustumCulled = false
    return { glowGeo, lines, beadGeo, mats, inst, uniforms }
  }, [])
  useEffect(
    () => () => {
      rig.glowGeo.dispose()
      rig.lines.dispose()
      rig.beadGeo.dispose()
      rig.inst.dispose()
      rig.mats.glow.map?.dispose()
      Object.values(rig.mats).forEach((m) => m.dispose())
    },
    [rig],
  )
  useFrame(({ clock }) => {
    const d = dusk()
    rig.uniforms.uTime.value = clock.elapsedTime
    rig.uniforms.uAmp.value = 0.22 * motion()
    // By day a pale, unlit bead; at night the glow comes up and the beads brighten with it.
    const lift = 0.5 + 1.6 * d
    rig.mats.bead.color.setRGB(lift, lift, lift)
    rig.mats.glow.opacity = d * 0.9
  })
  return (
    <group>
      <lineSegments geometry={rig.lines} material={rig.mats.wire} frustumCulled={false} />
      <primitive object={rig.inst} />
      <points geometry={rig.glowGeo} material={rig.mats.glow} frustumCulled={false} renderOrder={4} />
    </group>
  )
}
