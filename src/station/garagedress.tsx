import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { footprint, LIGHTS, type CarEntry } from './garage'
import { VAULT } from './portaldoor'
import { sideProfile } from './garagecars'
import type { Zone } from './garagemats'
import { GARAGE, hallToWorld } from './layout'

/**
 * The hall's dressing that depends on what stands in it or is only light:
 * the two-post lifts under the cars that cars.json raises (`lift`), the neon
 * signs, and the lit blueprints of three of the cars on the far wall, drawn
 * from the same side profiles the cars are lofted from. Each is a handful of
 * meshes and none is a real light.
 */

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

/** A square bar from one point to another. */
function bar(a: THREE.Vector3, b: THREE.Vector3, thick: number, deep = thick) {
  const len = a.distanceTo(b)
  const m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0))
  m.setPosition(a.clone().add(b).multiplyScalar(0.5))
  return new THREE.BoxGeometry(thick, deep, len).applyMatrix4(m)
}

// ---------------------------------------------------------------- lifts

/** A two-post lift under each raised vehicle: a post either side of it, a carriage and two swing arms on each, rubber pads under the sills. */
export function Lifts({ cars, zone }: { cars: CarEntry[]; zone: Zone }) {
  const geos = useMemo(() => {
    const steel: THREE.BufferGeometry[] = []
    const yellow: THREE.BufferGeometry[] = []
    const rubber: THREE.BufferGeometry[] = []
    for (const c of cars) {
      if (c.lift < 0.2 || c.model === 'supermoto' || c.model === 'naked') continue
      const [w] = footprint(c)
      const [x, z] = hallToWorld(c.pos[0], c.pos[1])
      const to = new THREE.Matrix4().makeRotationY((-c.rotation * Math.PI) / 180).setPosition(x, 0, z)
      const put = (list: THREE.BufferGeometry[], g: THREE.BufferGeometry) => list.push(g.applyMatrix4(to))
      const px = w / 2 + 0.5
      for (const s of [-1, 1]) {
        put(steel, new THREE.BoxGeometry(0.24, 3.3, 0.3).translate(s * px, 1.65, 0.1))
        put(steel, new THREE.BoxGeometry(0.7, 0.04, 0.62).translate(s * px, 0.02, 0.1))
        put(yellow, new THREE.BoxGeometry(0.25, 0.2, 0.31).translate(s * px, 0.55, 0.1))
        put(yellow, new THREE.BoxGeometry(0.25, 0.2, 0.31).translate(s * px, 0.9, 0.1))
        put(steel, new THREE.BoxGeometry(0.34, 0.42, 0.42).translate(s * (px - 0.04), c.lift + 0.2, 0.1))
        for (const pz of [-1.15, 1.15]) {
          const pad = new THREE.Vector3(s * (w / 2 - 0.5), c.lift + 0.17, pz)
          put(steel, bar(new THREE.Vector3(s * (px - 0.04), c.lift + 0.17, 0.1), pad, 0.1, 0.07))
          put(rubber, new THREE.CylinderGeometry(0.075, 0.075, 0.06, 14).translate(pad.x, pad.y + 0.06, pad.z))
        }
      }
    }
    const m = (list: THREE.BufferGeometry[]) => (list.length ? mergeGeometries(list, false) : null)
    return { steel: m(steel), yellow: m(yellow), rubber: m(rubber) }
  }, [cars])
  useEffect(() => () => Object.values(geos).forEach((g) => g?.dispose()), [geos])
  return (
    <group>
      {geos.steel && <mesh geometry={geos.steel} material={zone.dark} />}
      {geos.yellow && <mesh geometry={geos.yellow} material={zone.paintYellow} />}
      {geos.rubber && <mesh geometry={geos.rubber} material={zone.rubber} />}
    </group>
  )
}

// ---------------------------------------------------------------- neon

type NeonSign = { text: string; colour: string; wall: 'far' | 'left'; at: number; y: number; w: number; size: number }
const SIGNS: NeonSign[] = [
  { text: 'THE COLLECTION', colour: '#8f98a6', wall: 'far', at: 8.2, y: 5.9, w: 5.2, size: 150 },
  { text: 'WORKSHOP', colour: '#a8865a', wall: 'left', at: 4.6, y: 4.6, w: 3.4, size: 150 },
]

function neonTexture(s: NeonSign) {
  const h = 256
  const w = Math.round(s.w * 400)
  return canvasTexture(w, h, (g) => {
    g.clearRect(0, 0, w, h)
    g.font = `600 ${s.size}px "Barlow Condensed", "Rajdhani", sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const label = s.text.split('').join(' ')
    // The wide glow, a tighter one, then the tube itself: a thin bright core with a coloured edge.
    g.shadowColor = s.colour
    g.fillStyle = s.colour
    for (const blur of [46, 24, 10]) {
      g.shadowBlur = blur
      g.fillText(label, w / 2, h / 2 + 6, w - 40)
    }
    g.shadowBlur = 0
    g.strokeStyle = '#fff4f0'
    g.lineWidth = 3
    g.strokeText(label, w / 2, h / 2 + 6, w - 40)
  })
}

/** Neon signs: a wide soft glow round a white-hot tube, in one colour each. They answer to the LEDs switch. */
export function Neon() {
  const rig = useMemo(
    () =>
      SIGNS.map((s) => ({
        s,
        tex: neonTexture(s),
        mat: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }),
      })),
    [],
  )
  useEffect(() => () => rig.forEach((r) => (r.tex.dispose(), r.mat.dispose())), [rig])
  useEffect(() => {
    for (const r of rig) r.mat.map = r.tex
  }, [rig])
  useFrame(() => VAULT.asleep || rig.forEach((r) => r.mat.color.setScalar(2.1 * (0.01 + 0.99 * LIGHTS.led))))
  return (
    <>
      {rig.map(({ s, mat }) => {
        const far = s.wall === 'far'
        const [x, z] = far ? hallToWorld(s.at, GARAGE.depth - 0.12) : hallToWorld(-GARAGE.half + 0.1, s.at)
        return (
          <mesh key={s.text} position={[x, s.y, z]} rotation-y={far ? Math.PI : -Math.PI / 2} material={mat} renderOrder={5}>
            <planeGeometry args={[s.w, 0.64]} />
          </mesh>
        )
      })}
    </>
  )
}

// ---------------------------------------------------------------- blueprints

const PLATES = [
  { kind: 'hyper', name: 'CC850', note: 'SCALE 1:20' },
  { kind: 'gt', name: '812 SUPERFAST', note: 'SCALE 1:20' },
  { kind: 'coupe', name: '911 TURBO S', note: 'SCALE 1:20' },
] as const

function plate(kind: string, name: string, note: string) {
  const W = 1024
  const H = 640
  return canvasTexture(W, H, (g) => {
    g.fillStyle = '#04141d'
    g.fillRect(0, 0, W, H)
    g.strokeStyle = 'rgba(80,200,255,0.14)'
    g.lineWidth = 1
    g.beginPath()
    for (let x = 0; x <= W; x += 32) {
      g.moveTo(x, 0)
      g.lineTo(x, H)
    }
    for (let y = 0; y <= H; y += 32) {
      g.moveTo(0, y)
      g.lineTo(W, y)
    }
    g.stroke()
    g.strokeStyle = 'rgba(130,225,255,0.9)'
    g.lineWidth = 2
    g.strokeRect(14, 14, W - 28, H - 28)
    const prof = sideProfile(kind)
    if (prof) {
      const k = (W - 220) / prof.length
      const ox = W / 2
      const oy = H * 0.7
      const P = ([z, y]: [number, number]) => [ox + z * k, oy - y * k] as const
      g.strokeStyle = '#bff2ff'
      g.shadowColor = '#3fd2ff'
      g.shadowBlur = 8
      g.lineWidth = 3
      g.lineJoin = 'round'
      g.beginPath()
      prof.top.forEach((p, i) => (i ? g.lineTo(...P(p)) : g.moveTo(...P(p))))
      for (let i = prof.bottom.length - 1; i >= 0; i--) g.lineTo(...P(prof.bottom[i]))
      g.closePath()
      g.stroke()
      g.lineWidth = 2
      g.beginPath()
      prof.roof.forEach((p, i) => (i ? g.lineTo(...P(p)) : g.moveTo(...P(p))))
      g.stroke()
      for (const w of prof.wheels) {
        const [cx, cy] = P([w.z, w.r])
        for (const r of [w.r, w.r * 0.64, w.r * 0.2]) {
          g.beginPath()
          g.arc(cx, cy, r * k, 0, 6.2832)
          g.stroke()
        }
      }
      g.shadowBlur = 0
      // The ground line, a dimension line under it with its end ticks, and the construction lines up from the wheels.
      g.strokeStyle = 'rgba(130,225,255,0.55)'
      g.lineWidth = 1.5
      g.beginPath()
      g.moveTo(60, oy)
      g.lineTo(W - 60, oy)
      const [x0] = P([-prof.length / 2, 0])
      const [x1] = P([prof.length / 2, 0])
      g.moveTo(x0, oy + 46)
      g.lineTo(x1, oy + 46)
      for (const x of [x0, x1]) {
        g.moveTo(x, oy + 34)
        g.lineTo(x, oy + 58)
      }
      for (const w of prof.wheels) {
        const [cx] = P([w.z, 0])
        g.moveTo(cx, oy + 6)
        g.lineTo(cx, 70)
      }
      g.stroke()
      g.fillStyle = 'rgba(160,232,255,0.9)'
      g.font = '500 24px "IBM Plex Mono", monospace'
      g.textAlign = 'center'
      g.fillText(`${prof.length.toFixed(2)} m`, W / 2, oy + 40)
    }
    g.textAlign = 'left'
    g.fillStyle = '#e4faff'
    g.font = '700 44px "Barlow Condensed", "Rajdhani", sans-serif'
    g.fillText(name, 44, 78)
    g.fillStyle = 'rgba(160,232,255,0.8)'
    g.font = '500 22px "IBM Plex Mono", monospace'
    g.fillText(note, 44, H - 36)
  })
}

/** Three lit blueprint plates of the cars, on the far wall to the left of the door, with a cyan tube under each. */
export function Blueprints() {
  const rig = useMemo(
    () => ({
      tex: PLATES.map((p) => plate(p.kind, p.name, p.note)),
      mat: PLATES.map(() => new THREE.MeshBasicMaterial({ toneMapped: false })),
      frame: new THREE.MeshBasicMaterial({ color: '#0b0e12' }),
      tube: new THREE.MeshBasicMaterial({ toneMapped: false }),
    }),
    [],
  )
  useEffect(() => {
    rig.mat.forEach((m, i) => {
      m.map = rig.tex[i]
      m.needsUpdate = true
    })
    return () => {
      rig.tex.forEach((t) => t.dispose())
      rig.mat.forEach((m) => m.dispose())
      rig.frame.dispose()
      rig.tube.dispose()
    }
  }, [rig])
  const lastRef = useRef({ m: -1, l: -1 })
  useFrame(() => {
    if (VAULT.asleep || (lastRef.current.m === LIGHTS.main && lastRef.current.l === LIGHTS.led)) return
    lastRef.current = { m: LIGHTS.main, l: LIGHTS.led }
    const k = 1.35 * (0.05 + 0.95 * LIGHTS.main)
    rig.mat.forEach((m) => m.color.setScalar(k))
    rig.tube.color.set('#3fd2ff').multiplyScalar(3 * (0.01 + 0.99 * LIGHTS.led))
  })
  const w = 2.0
  const h = (w * 640) / 1024
  return (
    <>
      {PLATES.map((p, i) => {
        const [x, z] = hallToWorld(-9.4 - i * 2.2, GARAGE.depth - 0.1)
        return (
          <group key={p.kind} position={[x, 3.32, z]} rotation-y={Math.PI}>
            <mesh position-z={0.02} material={rig.frame}>
              <boxGeometry args={[w + 0.12, h + 0.12, 0.05]} />
            </mesh>
            <mesh position-z={0.05} material={rig.mat[i]}>
              <planeGeometry args={[w, h]} />
            </mesh>
            <mesh position={[0, -(h / 2 + 0.14), 0.03]} material={rig.tube}>
              <boxGeometry args={[w * 0.9, 0.025, 0.025]} />
            </mesh>
          </group>
        )
      })}
    </>
  )
}
