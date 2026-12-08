import { Suspense, useEffect, useMemo, useState } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { RoundedBox, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { useStore } from '../store'
import { useHub } from '../hub/client'
import { ago } from '../hub/format'
import { reactorState, useCanvasTex } from './shared'
import { useStation } from './stationStore'
import { Blob } from './floor'
import type { Graphics } from '../hub/client'
import { DECK_TOP, DESK_A_ARC, DESK_A_HOLO, DESK_A_LOUNGE, DESK_MOCK, DESK_MOCK_PLAN } from './layout'
import { AMBER, DeskScreens, DIM, SCREEN_RAISE, fileUrl, fit, H, INK, message, MUTED, screen, STEEL, W, wrap, type Draw } from './monitors'

/**
 * Two mock-ups of a bigger, cleaner desk, for Markus to choose between (dev
 * only: `?desk=a`, `?desk=b`; without it the console stays as it is).
 *
 * A: the wraparound. The console's spot, a wide C of a desk round a better
 *    chair on a low travertine dais, and seven screens in two tiers: the four
 *    work monitors low (Projects, Needs you, Work, Business), and over them
 *    the conversation in the middle with renders and cameras either side.
 *    A gap is left at the centre for JARVIS's hologram.
 * B: the lounge. The desk moves to the front of the stage: a low lounge chair,
 *    a long low travertine table, and a curved media wall facing them with the
 *    same seven screens, the old console taken away.
 *
 * Built from simple shapes, not baked: a picture to choose from, not the
 * finished model. The screens are live and read the hub like the console's;
 * a screen with no source says what's missing.
 */

// ---------------------------------------------------------------- materials

/** Travertine: warm cream with fine horizontal veins and pores, the same every time. */
function travertineTex() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#cbbda5'
  g.fillRect(0, 0, 512, 512)
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 90; i++) {
    const y = rnd() * 512
    g.strokeStyle = `rgba(${rnd() < 0.5 ? '150,128,100' : '230,220,200'}, ${0.08 + rnd() * 0.18})`
    g.lineWidth = 0.6 + rnd() * 2.4
    g.beginPath()
    g.moveTo(0, y)
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 2 + (rnd() - 0.5) * 3)
    g.stroke()
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(120, 100, 76, ${0.15 + rnd() * 0.25})`
    g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 3, 1)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(2, 2)
  return t
}

function useMats() {
  return useMemo(() => {
    const trav = travertineTex()
    return {
      stone: new THREE.MeshStandardMaterial({ map: trav, roughness: 0.62, metalness: 0 }),
      metal: new THREE.MeshStandardMaterial({ color: '#1d1a17', roughness: 0.42, metalness: 0.85 }),
      bronze: new THREE.MeshStandardMaterial({ color: '#4a3a2a', roughness: 0.38, metalness: 0.9 }),
      walnut: new THREE.MeshStandardMaterial({ color: '#2f2219', roughness: 0.55, metalness: 0 }),
      leather: new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.58, metalness: 0 }),
      cognac: new THREE.MeshStandardMaterial({ color: '#5e3f2a', roughness: 0.5, metalness: 0 }),
      fluted: new THREE.MeshStandardMaterial({ color: '#191613', roughness: 0.7, metalness: 0.25 }),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc98a').multiplyScalar(1.6), toneMapped: false }),
      backing: new THREE.MeshStandardMaterial({ color: '#0b0b0b', metalness: 0.1, roughness: 0.8 }),
    }
  }, [])
}
type Mats = ReturnType<typeof useMats>

// ---------------------------------------------------------------- shapes

const rad = THREE.MathUtils.degToRad

/**
 * A slab shaped as part of a ring round the origin, between radii r0 and r1 and
 * angles a0..a1 (degrees clockwise from straight ahead, −z), `h` thick, its
 * underside at y 0.
 */
function arcSlab(r0: number, r1: number, a0: number, a1: number, h: number) {
  const s = new THREE.Shape()
  const th = (a: number) => Math.PI / 2 - rad(a)
  s.moveTo(r1 * Math.cos(th(a0)), r1 * Math.sin(th(a0)))
  s.absarc(0, 0, r1, th(a0), th(a1), true)
  s.lineTo(r0 * Math.cos(th(a1)), r0 * Math.sin(th(a1)))
  s.absarc(0, 0, r0, th(a1), th(a0), false)
  const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 64 })
  geo.rotateX(-Math.PI / 2)
  return geo
}

/** A point `r` out at angle `a` (degrees clockwise from −z) from `c`. */
const polar = (c: [number, number], r: number, a: number): [number, number] => [c[0] + r * Math.sin(rad(a)), c[1] - r * Math.cos(rad(a))]

/** A screen's place: `r` out at `a` from the seat, centre at `y`, facing the seat's eye. */
function mountAt(name: string, seat: [number, number], r: number, a: number, y: number, eye: number) {
  const o = new THREE.Object3D()
  o.name = name
  const [x, z] = polar(seat, r, a)
  o.position.set(x, y, z)
  // Turned to the seat, and tipped only part of the way down to the eye, so a high screen doesn't read as a wedge.
  o.lookAt(seat[0], y - (y - eye) * 0.35, seat[1])
  return o
}

// ---------------------------------------------------------------- the chairs

/** A low lounge chair on a dark metal sled, cognac leather, a reclined back; faces −z. */
function LoungeChair({ m, at }: { m: Mats; at: [number, number, number] }) {
  return (
    <group position={at}>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={m.metal} position={[s * 0.43, 0.02, 0]}>
            <boxGeometry args={[0.03, 0.03, 0.86]} />
          </mesh>
          <mesh material={m.metal} position={[s * 0.43, 0.17, -0.38]}>
            <boxGeometry args={[0.03, 0.3, 0.03]} />
          </mesh>
          <mesh material={m.metal} position={[s * 0.43, 0.17, 0.38]}>
            <boxGeometry args={[0.03, 0.3, 0.03]} />
          </mesh>
          {/* arms: leather over the sled */}
          <mesh material={m.cognac} position={[s * 0.43, 0.5, 0.05]} castShadow>
            <boxGeometry args={[0.12, 0.08, 0.72]} />
          </mesh>
        </group>
      ))}
      <mesh material={m.walnut} position={[0, 0.3, 0.02]}>
        <boxGeometry args={[0.86, 0.05, 0.84]} />
      </mesh>
      <mesh material={m.cognac} position={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.74, 0.16, 0.8]} />
      </mesh>
      <group position={[0, 0.42, 0.38]} rotation-x={-0.3}>
        <mesh material={m.walnut} position={[0, 0.36, 0.04]}>
          <boxGeometry args={[0.8, 0.74, 0.04]} />
        </mesh>
        <mesh material={m.cognac} position={[0, 0.38, -0.03]} castShadow>
          <boxGeometry args={[0.72, 0.7, 0.12]} />
        </mesh>
        <mesh material={m.cognac} position={[0, 0.8, -0.04]}>
          <boxGeometry args={[0.6, 0.16, 0.1]} />
        </mesh>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------- the extra screens


/** A flat screen on its own: the canvas, a thin dark casing, and a post to the floor when it stands. */
function Panel({ mount, width, draw, sig, post, m }: { mount: THREE.Object3D; width: number; draw: Draw; sig: string; post?: number; m: Mats }) {
  const tex = useCanvasTex(W, H, draw, [sig])
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), [tex])
  const h = (width * H) / W
  return (
    <group position={mount.position} quaternion={mount.quaternion}>
      <mesh material={mat} renderOrder={3}>
        <planeGeometry args={[width, h]} />
      </mesh>
      <mesh material={m.backing} position-z={-0.017}>
        <boxGeometry args={[width + 0.012, h + 0.012, 0.018]} />
      </mesh>
      {post !== undefined && (
        <mesh material={m.metal} position={[0, -(post / 2), -0.05]}>
          <boxGeometry args={[0.05, post, 0.03]} />
        </mesh>
      )}
    </group>
  )
}

const PHASE_WORD: Record<string, string> = { offline: 'OFFLINE', boot: 'STARTING', dormant: 'STANDING BY', standby: 'STANDING BY', waking: 'LISTENING', listening: 'LISTENING', thinking: 'THINKING', tooling: 'WORKING', speaking: 'SPEAKING' }

/**
 * His voice as a waveform: the reactor's level, sampled while he listens or
 * speaks (a faint flat line otherwise), mirrored about the centre line.
 */
function useVoiceTrace(on: boolean) {
  const [trace, setTrace] = useState<number[]>(() => Array(72).fill(0))
  useEffect(() => {
    if (!on) return void setTrace(Array(72).fill(0))
    const t = setInterval(() => setTrace((p) => [...p.slice(1), reactorState().level]), 90)
    return () => clearInterval(t)
  }, [on])
  return trace
}

function drawWave(g: CanvasRenderingContext2D, trace: number[], y: number, color: string) {
  const n = trace.length
  const x0 = 120
  const w = W - 240
  const step = w / n
  g.fillStyle = color
  trace.forEach((v, i) => {
    // Taper towards the ends so it reads as a voice line, not a bar chart.
    const env = Math.sin((Math.PI * (i + 0.5)) / n)
    const h = Math.max(2, Math.min(1, v * 1.6) * 90 * env)
    g.globalAlpha = 0.35 + 0.65 * env
    g.fillRect(x0 + i * step, y - h, Math.max(2, step * 0.45), h * 2)
  })
  g.globalAlpha = 1
}

/** The conversation: what JARVIS is doing now, his voice, and the last few turns. */
function ConversationScreen({ mount, width, post, m }: { mount: THREE.Object3D; width: number; post?: number; m: Mats }) {
  const phase = useStore((s) => s.phase)
  const turns = useStore((s) => s.turns)
  const live = phase === 'listening' || phase === 'waking' || phase === 'speaking'
  const trace = useVoiceTrace(live)
  const last = turns.slice(-3)
  const color = reactorState().color.getStyle()
  const sig = JSON.stringify([phase, color, last.map((t) => [t.id, t.text.length]), live ? trace : 0])
  const draw = screen('JARVIS', STEEL, (g) => {
    g.textAlign = 'right'
    g.font = '600 40px "Barlow Condensed", sans-serif'
    g.fillStyle = color
    g.fillText(PHASE_WORD[phase] ?? String(phase).toUpperCase(), W - 70, 80)
    g.beginPath()
    g.arc(W - 48, 66, 9, 0, Math.PI * 2)
    g.fill()
    g.textAlign = 'left'
    drawWave(g, trace, H - 120, color)
    if (!last.length) return message(g, 'No conversation yet', ['Talk or type from the chair; the last few turns show here.'], 220)
    let y = 165
    for (const t of last) {
      if (y > H - 230) break
      g.fillStyle = t.role === 'user' ? AMBER : STEEL
      g.font = '600 28px "Barlow Condensed", sans-serif'
      g.fillText(t.role === 'user' ? 'YOU' : 'JARVIS', 40, y)
      g.fillStyle = INK
      g.font = '500 34px "Barlow", sans-serif'
      const lines = wrap(g, t.text, W - 220, 2)
      lines.forEach((l, i) => g.fillText(l, 180, y + i * 42))
      y += lines.length * 42 + 22
    }
  })
  return <Panel mount={mount} width={width} draw={draw} sig={sig} post={post} m={m} />
}

/** Images, the first of each list that loads. */
function useImages(urls: string[]) {
  const key = urls.join('\n')
  const [got, setGot] = useState<{ key: string; imgs: (HTMLImageElement | null)[] }>({ key: '', imgs: [] })
  useEffect(() => {
    let dead = false
    const list = key ? key.split('\n') : []
    void Promise.all(
      list.map(
        (u) =>
          new Promise<HTMLImageElement | null>((res) => {
            const img = new Image()
            img.crossOrigin = 'anonymous'
            img.onload = () => res(img)
            img.onerror = () => res(null)
            img.src = u
          }),
      ),
    ).then((imgs) => !dead && setGot({ key, imgs }))
    return () => {
      dead = true
    }
  }, [key])
  return got.key === key ? got.imgs : []
}

/** The latest pictures JARVIS has captured: site previews, renders, walkthrough frames (hub previews with a file). */
function RendersScreen({ mount, width, post, m }: { mount: THREE.Object3D; width: number; post?: number; m: Mats }) {
  const previews = useHub((s) => s.state?.previews)
  const link = useHub((s) => s.link)
  const list = useMemo(
    () =>
      Object.values(previews ?? {})
        .filter((p) => p.file && fileUrl(p.file))
        .sort((a, b) => (b.capturedAt ?? 0) - (a.capturedAt ?? 0))
        .slice(0, 4),
    [previews],
  )
  const imgs = useImages(list.map((p) => fileUrl(p.file!)))
  const shown = list.map((p, i) => ({ p, img: imgs[i] ?? null }))
  const sig = JSON.stringify([link, !!previews, shown.map((x) => [x.p.id, !!x.img])])
  const draw = screen('Renders · previews', AMBER, (g) => {
    if (!previews) return message(g, link === 'down' ? 'Not connected' : 'Connecting…', ['Pictures come from the bridge once it answers.'])
    if (!shown.length) return message(g, 'Nothing captured yet', ['Site screenshots, renders and walkthrough', 'frames JARVIS saves show here.'])
    const cw = (W - 100) / 2
    const ch = (H - 160 - 20) / 2
    shown.forEach(({ p, img }, i) => {
      const x = 40 + (i % 2) * (cw + 20)
      const y = 130 + Math.floor(i / 2) * (ch + 20)
      g.fillStyle = '#0c0b0a'
      g.fillRect(x, y, cw, ch)
      if (img) {
        const s = Math.max(cw / img.width, ch / img.height)
        g.save()
        g.beginPath()
        g.rect(x, y, cw, ch)
        g.clip()
        g.drawImage(img, x + (cw - img.width * s) / 2, y + (ch - img.height * s) / 2, img.width * s, img.height * s)
        g.restore()
      } else {
        g.fillStyle = DIM
        g.font = '500 26px "Barlow", sans-serif'
        g.fillText('picture not readable', x + 20, y + ch / 2)
      }
      g.fillStyle = 'rgba(12, 11, 10, 0.82)'
      g.fillRect(x, y + ch - 40, cw, 40)
      g.fillStyle = INK
      g.font = '500 24px "Barlow", sans-serif'
      g.fillText(fit(g, `${p.title}${p.capturedAt ? ` · ${ago(p.capturedAt)}` : ''}`, cw - 20), x + 10, y + ch - 12)
    })
  })
  return <Panel mount={mount} width={width} draw={draw} sig={sig} post={post} m={m} />
}

/** The sea and house cameras: none is connected, so it says what would fill it. */
function CamerasScreen({ mount, width, post, m }: { mount: THREE.Object3D; width: number; post?: number; m: Mats }) {
  const draw = screen('Cameras', MUTED, (g) => message(g, 'No camera connected', ['A sea or house camera needs a stream (RTSP or HLS)', 'the bridge can read; none is set up yet.', 'Nothing here is simulated.']))
  return <Panel mount={mount} width={width} draw={draw} sig="cams" post={post} m={m} />
}

// ---------------------------------------------------------------- sitting down

function useSit() {
  return useMemo(() => {
    const away = () => {
      const md = useStation.getState().mode
      return md === 'command' || md === 'cinematic'
    }
    const onScreen = (e: ThreeEvent<PointerEvent | MouseEvent>) => e.intersections.some((h) => h.object.userData.screen !== undefined)
    return {
      onClick: (e: ThreeEvent<MouseEvent>) => {
        if (!away() || onScreen(e)) return
        e.stopPropagation()
        const st = useStation.getState()
        st.select(null, false)
        st.setMode('talk')
        useStation.setState({ deskHover: false })
        document.body.style.cursor = ''
      },
      onPointerOver: (e: ThreeEvent<PointerEvent>) => {
        if (!away() || onScreen(e)) return
        e.stopPropagation()
        useStation.setState({ deskHover: true })
        document.body.style.cursor = 'pointer'
      },
      onPointerOut: () => {
        if (!useStation.getState().deskHover) return
        useStation.setState({ deskHover: false })
        document.body.style.cursor = ''
      },
    }
  }, [])
}

// ---------------------------------------------------------------- A: the wraparound

/** Walnut: deep brown with long flowing grain and darker streaks, laid along the desk. */
function walnutTex() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const g = c.getContext('2d')!
  const base = g.createLinearGradient(0, 0, 0, 256)
  base.addColorStop(0, '#9c6c42')
  base.addColorStop(0.5, '#a8774b')
  base.addColorStop(1, '#94653d')
  g.fillStyle = base
  g.fillRect(0, 0, 1024, 256)
  let seed = 23
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 240; i++) {
    const y0 = rnd() * 256
    const amp = 2 + rnd() * 9
    const f = 0.004 + rnd() * 0.01
    const ph = rnd() * 6
    g.strokeStyle = rnd() < 0.6 ? `rgba(70, 38, 16, ${0.06 + rnd() * 0.14})` : `rgba(214, 166, 112, ${0.06 + rnd() * 0.12})`
    g.lineWidth = 0.5 + rnd() * 2.2
    g.beginPath()
    for (let x = 0; x <= 1024; x += 8) {
      const y = y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph * 2) * amp * 0.3
      if (x) g.lineTo(x, y)
      else g.moveTo(x, y)
    }
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(0.4, 0.8)
  t.anisotropy = 8
  return t
}

/** A soft warm halo on the floor round a circle of radius `r` (the dais's uplight), drawn once. */
function haloTex(inner: number, outer: number) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(256, 256, (inner / outer) * 256, 256, 256, 256)
  grad.addColorStop(0, 'rgba(255, 196, 130, 0.85)')
  grad.addColorStop(0.25, 'rgba(255, 180, 110, 0.35)')
  grad.addColorStop(1, 'rgba(255, 170, 100, 0)')
  g.fillStyle = grad
  g.beginPath()
  g.arc(256, 256, 256, 0, Math.PI * 2)
  g.arc(256, 256, (inner / outer) * 256, 0, Math.PI * 2, true)
  g.fill()
  return new THREE.CanvasTexture(c)
}

function useMatsA() {
  return useMemo(() => {
    const wood = walnutTex()
    return {
      walnut: new THREE.MeshPhysicalMaterial({ map: wood, color: '#ffffff', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, metalness: 0, envMapIntensity: 0.55 }),
      walnutSide: new THREE.MeshPhysicalMaterial({ color: '#4a3022', roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.4 }),
      // Brushed brass, with a faint warmth of its own so the strip reads along the whole curve even where no light falls on it.
      brass: new THREE.MeshPhysicalMaterial({ color: '#d6aa68', metalness: 1, roughness: 0.24, clearcoat: 0.3, emissive: '#8a5e2c', emissiveIntensity: 0.6 }),
      chrome: new THREE.MeshPhysicalMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.14 }),
      leather: new THREE.MeshPhysicalMaterial({ color: '#33200f', envMapIntensity: 0.6, roughness: 0.46, sheen: 0.3, sheenRoughness: 0.6, sheenColor: new THREE.Color('#5a3a28'), clearcoat: 0.15, clearcoatRoughness: 0.5 }),
      seam: new THREE.MeshStandardMaterial({ color: '#24150d', roughness: 0.7 }),
      warm: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc58a').multiplyScalar(1.4), toneMapped: false }),
      halo: new THREE.MeshBasicMaterial({ map: haloTex(4.5, 5.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      stand: new THREE.MeshStandardMaterial({ color: '#0d0d0d', metalness: 0.15, roughness: 0.85 }),
    }
  }, [])
}
type MatsA = ReturnType<typeof useMatsA>

/** A rounded, beveled arc slab (arcSlab with a softer edge). */
function softArc(r0: number, r1: number, a0: number, a1: number, h: number, bevel: number) {
  const s = new THREE.Shape()
  const th = (a: number) => Math.PI / 2 - rad(a)
  s.moveTo(r1 * Math.cos(th(a0)), r1 * Math.sin(th(a0)))
  s.absarc(0, 0, r1, th(a0), th(a1), true)
  s.lineTo(r0 * Math.cos(th(a1)), r0 * Math.sin(th(a1)))
  s.absarc(0, 0, r0, th(a1), th(a0), false)
  const geo = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 96 })
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, bevel, 0)
  return geo
}

/**
 * A tall-back executive chair in dark cognac leather, seen mostly from behind:
 * a five-star chrome base on casters, a padded seat, a tall back of stitched
 * horizontal channels with a headrest roll, padded arms on chrome supports.
 */
function ExecChair({ m, at }: { m: MatsA; at: [number, number, number] }) {
  return (
    <group position={at}>
      {[0, 72, 144, 216, 288].map((d) => (
        <group key={d} rotation-y={rad(d + 36)}>
          <mesh material={m.chrome} position={[0, 0.075, 0.17]} rotation-x={Math.PI / 2 - 0.12} castShadow>
            <capsuleGeometry args={[0.018, 0.3, 4, 12]} />
          </mesh>
          <mesh material={m.seam} position={[0, 0.03, 0.33]}>
            <sphereGeometry args={[0.03, 14, 10]} />
          </mesh>
        </group>
      ))}
      <mesh material={m.chrome} position-y={0.11}>
        <cylinderGeometry args={[0.05, 0.06, 0.05, 24]} />
      </mesh>
      <mesh material={m.chrome} position-y={0.29}>
        <cylinderGeometry args={[0.026, 0.03, 0.34, 20]} />
      </mesh>
      <RoundedBox args={[0.32, 0.03, 0.3]} radius={0.012} position={[0, 0.465, 0]} material={m.stand} />
      {/* seat */}
      <RoundedBox args={[0.6, 0.12, 0.56]} radius={0.055} smoothness={6} position={[0, 0.53, -0.02]} material={m.leather} castShadow />
      {/* back: a shell and its stitched channels, reclined a little */}
      <group position={[0, 0.58, 0.25]} rotation-x={-0.12}>
        <RoundedBox args={[0.54, 0.5, 0.1]} radius={0.05} smoothness={6} position={[0, 0.27, 0.035]} material={m.leather} castShadow />
        <RoundedBox args={[0.58, 0.5, 0.1]} radius={0.06} smoothness={6} position={[0, 0.66, 0.035]} material={m.leather} castShadow />
        {[0.16, 0.34, 0.52, 0.7].map((y) => (
          <RoundedBox key={y} args={[0.48, 0.16, 0.06]} radius={0.028} smoothness={4} position={[0, y, -0.02]} material={m.leather} />
        ))}
        {/* the seam lines across the back, as seen from behind */}
        {[0.25, 0.43, 0.61].map((y) => (
          <mesh key={y} material={m.seam} position={[0, y, 0.081]}>
            <boxGeometry args={[0.5, 0.004, 0.002]} />
          </mesh>
        ))}
        <RoundedBox args={[0.5, 0.17, 0.13]} radius={0.065} smoothness={6} position={[0, 0.96, 0.03]} material={m.leather} castShadow />
      </group>
      {/* arms */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={m.chrome} position={[s * 0.36, 0.63, 0.04]}>
            <cylinderGeometry args={[0.014, 0.014, 0.2, 12]} />
          </mesh>
          <mesh material={m.chrome} position={[s * 0.33, 0.55, 0.04]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.012, 0.012, 0.07, 12]} />
          </mesh>
          <RoundedBox args={[0.085, 0.055, 0.34]} radius={0.025} smoothness={5} position={[s * 0.36, 0.75, -0.02]} material={m.leather} castShadow />
        </group>
      ))}
    </group>
  )
}

const DESK_TOP_Y = 0.74
const DAIS_H = 0.08

/**
 * Desk A's chair as a real model: a Higgsfield product shot from the approved concept
 * (renders/desk/desk-a-concept-1.png) made 3D with Hunyuan3D v3, polished in Blender, smoothed,
 * JPEG textures (renders/hf_models/desk_a_chair, public/station/hf). It is 1.4 m tall, as tall
 * against the screens as the concept's high back; its footprint keeps the scan's width.
 * (The scanned desk, public/station/hf/desk_a.glb, could not take the concept's arc; the drawn one does.)
 */
const CHAIR_GLB = '/station/hf/desk_a_chair.glb'
const CHAIR_H = 1.4
/** The drawn chair (Low, and while the scan loads) is 1.63 m to its headrest: brought down to the scan's height, so it hides no more of the monitors. */
const LOW_CHAIR_K = CHAIR_H / 1.63
const CHAIR_W = 1.25

/**
 * A scan's texture split by what each pixel is: the scans come back with one colour map, metal baked
 * in as pale grey or cream. `pick` sees each pixel's colour (0-255) and returns its new colour and
 * whether it is metal; the result is a colour map and a metal-roughness map (G roughness, B metal).
 */
function splitTex(src: THREE.Texture, pick: (r: number, g: number, b: number) => [number, number, number, boolean], rough: [number, number]) {
  const img = src.image as CanvasImageSource & { width: number; height: number }
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  const px = g.getImageData(0, 0, c.width, c.height)
  const mr = g.createImageData(c.width, c.height)
  const d = px.data
  for (let i = 0; i < d.length; i += 4) {
    const [r, gg, b, metal] = pick(d[i], d[i + 1], d[i + 2])
    d[i] = r
    d[i + 1] = gg
    d[i + 2] = b
    mr.data[i + 1] = metal ? rough[1] : rough[0]
    mr.data[i + 2] = metal ? 255 : 0
    mr.data[i + 3] = 255
  }
  g.putImageData(px, 0, 0)
  const color = new THREE.CanvasTexture(c)
  color.colorSpace = THREE.SRGBColorSpace
  const c2 = document.createElement('canvas')
  c2.width = c.width
  c2.height = c.height
  c2.getContext('2d')!.putImageData(mr, 0, 0)
  const metal = new THREE.CanvasTexture(c2)
  for (const t of [color, metal]) {
    t.flipY = src.flipY
    t.wrapS = src.wrapS
    t.wrapT = src.wrapT
    t.anisotropy = 8
  }
  return { color, metal }
}

/** Saturation and value of a pixel (0-255 in, 0-1 out). */
const sv = (r: number, g: number, b: number) => {
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  return [mx ? (mx - mn) / mx : 0, mx / 255]
}

/** The chair: grey and white pixels are its chrome, near-black its casters, the rest leather, studio orange taken to caramel tan. */
const chairPick = (r: number, g: number, b: number): [number, number, number, boolean] => {
  const [s, v] = sv(r, g, b)
  if (s < 0.22 && v > 0.35) return [215, 218, 222, true]
  if (v < 0.2) return [r, g, b, false]
  const l = 0.3 * r + 0.59 * g + 0.11 * b
  return [Math.min(255, l * 1.3), Math.min(255, l * 0.95), l * 0.62, false]
}

/** A scan's materials, made physical: its texture split into colour and metal, a clearcoat for the walnut's sheen or a soft leather sheen. */
function useScan(url: string, pick: typeof chairPick, rough: [number, number], finish: (m: THREE.MeshPhysicalMaterial) => void) {
  const { scene } = useGLTF(url, false)
  const { model, mats } = useMemo(() => {
    const model = scene.clone(true)
    const mats: THREE.Material[] = []
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const from = mesh.material as THREE.MeshStandardMaterial
      const split = from.map ? splitTex(from.map, pick, rough) : null
      const mat = new THREE.MeshPhysicalMaterial({ map: split?.color ?? null, metalnessMap: split?.metal ?? null, roughnessMap: split?.metal ?? null, normalMap: from.normalMap, metalness: 1, roughness: 1 })
      finish(mat)
      mesh.material = mat
      mesh.castShadow = true
      mesh.receiveShadow = true
      mats.push(mat)
    })
    return { model, mats }
  }, [scene, pick, rough, finish])
  useEffect(
    () => () =>
      mats.forEach((x) => {
        const m = x as THREE.MeshPhysicalMaterial
        m.map?.dispose()
        m.metalnessMap?.dispose()
        m.dispose()
      }),
    [mats],
  )
  return model
}

const CHAIR_ROUGH: [number, number] = [135, 35]
const chairFinish = (m: THREE.MeshPhysicalMaterial) => {
  // Leather sheen (the colour is set in chairPick).
  m.sheen = 0.35
  m.sheenRoughness = 0.6
  m.sheenColor.set('#6a4430')
  m.clearcoat = 0.15
  m.clearcoatRoughness = 0.5
  m.envMapIntensity = 0.7
}

/**
 * The scan's texture has pale padding round each leather island, and down the back's edges it
 * bleeds in as torn-looking white seams (taken for chrome). The back (the rear of the chair, from
 * the seat up) is all leather, so there each pale or dark texel takes the leather's average colour.
 */
const BACK_ABOVE = 0.38
const BACK_DEPTH = 0.32
function leatherOnly(src: THREE.Texture) {
  const img = src.image as HTMLCanvasElement
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  const px = g.getImageData(0, 0, c.width, c.height)
  const d = px.data
  let floor = 0.12
  const leather = (i: number) => {
    const [s, v] = sv(d[i], d[i + 1], d[i + 2])
    return s > 0.3 && v > floor
  }
  // The average leather brightness first; texels much darker than it are seam shadow, not leather.
  let vs = 0
  let vn = 0
  for (let i = 0; i < d.length; i += 4)
    if (leather(i)) {
      vs += sv(d[i], d[i + 1], d[i + 2])[1]
      vn++
    }
  if (vn) floor = (vs / vn) * 0.6
  let r = 0
  let gg = 0
  let b = 0
  let n = 0
  for (let i = 0; i < d.length; i += 4)
    if (leather(i)) {
      r += d[i]
      gg += d[i + 1]
      b += d[i + 2]
      n++
    }
  if (n) [r, gg, b] = [r / n, gg / n, b / n]
  for (let i = 0; i < d.length; i += 4)
    if (!leather(i)) {
      d[i] = r
      d[i + 1] = gg
      d[i + 2] = b
    }
  g.putImageData(px, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.flipY = src.flipY
  t.wrapS = src.wrapS
  t.wrapT = src.wrapT
  t.anisotropy = 8
  return t
}

function ScanChair({ at }: { at: [number, number, number] }) {
  const model = useScan(CHAIR_GLB, chairPick, CHAIR_ROUGH, chairFinish)
  // The back's triangles drawn with a leather-only material (a second geometry group).
  const leather = useMemo(() => {
    let mat: THREE.MeshPhysicalMaterial | null = null
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      const geo = mesh.geometry as THREE.BufferGeometry | undefined
      const from = mesh.material as THREE.MeshPhysicalMaterial
      if (!mesh.isMesh || !geo?.index || !from.map || Array.isArray(mesh.material)) return
      mat = from.clone()
      mat.map = leatherOnly(from.map)
      mat.metalnessMap = null
      mat.roughnessMap = null
      mat.metalness = 0
      mat.roughness = CHAIR_ROUGH[0] / 255
      geo.computeBoundingBox()
      const box = geo.boundingBox!
      const cut = box.min.y + BACK_ABOVE * (box.max.y - box.min.y)
      // The scan faces +z: its back is the rear (−z) part.
      const rear = box.min.z + BACK_DEPTH * (box.max.z - box.min.z)
      const pos = geo.attributes.position
      const idx = geo.index.array
      const low: number[] = []
      const high: number[] = []
      for (let t = 0; t < idx.length; t += 3) {
        const y = (pos.getY(idx[t]) + pos.getY(idx[t + 1]) + pos.getY(idx[t + 2])) / 3
        const z = (pos.getZ(idx[t]) + pos.getZ(idx[t + 1]) + pos.getZ(idx[t + 2])) / 3
        ;(y > cut && z < rear ? high : low).push(idx[t], idx[t + 1], idx[t + 2])
      }
      const g2 = geo.clone()
      g2.setIndex([...low, ...high])
      g2.clearGroups()
      g2.addGroup(0, low.length, 0)
      g2.addGroup(low.length, high.length, 1)
      mesh.geometry = g2
      mesh.material = [from, mat]
    })
    return mat as THREE.MeshPhysicalMaterial | null
  }, [model])
  useEffect(() => () => (leather?.map?.dispose(), leather?.dispose()), [leather])
  const fitted = useMemo(() => {
    const box = new THREE.Box3().setFromObject(model)
    // As wide and deep as the scan at 1.25 m, its back drawn up to 1.4 m.
    const k = CHAIR_W / (box.max.y - box.min.y)
    const ky = CHAIR_H / (box.max.y - box.min.y)
    const g = new THREE.Group()
    g.add(model)
    model.scale.set(k, ky, k)
    model.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * ky, -((box.min.z + box.max.z) / 2) * k)
    // The scan faces +z; the chair faces the screens (−z).
    g.rotation.y = Math.PI
    return g
  }, [model])
  return <primitive object={fitted} position={at} />
}
const STEP_R = DESK_A_LOUNGE.step

/**
 * A lounge corner on the stage beside the desk (layout.ts DESK_A_LOUNGE): a low
 * round travertine plinth, a low walnut table and two cognac lounge chairs
 * turned to it and half to the desk.
 */
function Lounge({ m, a }: { m: Mats; a: MatsA }) {
  const { table, chairs } = DESK_A_LOUNGE
  const plinth = useMemo(() => softArc(0.001, 1.75, -180, 180, DAIS_H / 2, 0.012), [])
  return (
    <group>
      <mesh geometry={plinth} material={m.stone} position={[table[0], 0, table[1]]} receiveShadow />
      <group position={[table[0], DAIS_H / 2, table[1]]}>
        <mesh material={a.walnut} position-y={0.36} castShadow receiveShadow>
          <cylinderGeometry args={[0.45, 0.45, 0.05, 48]} />
        </mesh>
        <mesh material={a.brass} position-y={0.335}>
          <torusGeometry args={[0.45, 0.006, 8, 64]} />
        </mesh>
        <mesh material={a.stand} position-y={0.17}>
          <cylinderGeometry args={[0.12, 0.2, 0.34, 32]} />
        </mesh>
      </group>
      {chairs.map(([x, z], i) => (
        <group key={i} position={[x, DAIS_H / 2, z]} rotation-y={Math.atan2(x - table[0], z - table[1])}>
          <LoungeChair m={m} at={[0, 0, 0]} />
        </group>
      ))}
      <Blob radius={1.6} position={[table[0], DAIS_H / 2 + 0.002, table[1]]} opacity={0.4} />
    </group>
  )
}

function DeskA({ graphics }: { graphics: Graphics }) {
  const m = useMats()
  const a = useMatsA()
  const sit = useSit()
  const plan = DESK_MOCK_PLAN.a
  const seat = plan.seat
  const eye = 1.22
  // The desk, drawn to the concept (layout.ts DESK_A_ARC): a thin glossy walnut top with a brass band round its
  // edges (outside the top's 1.2 cm bevel), a walnut body set back under it, warm light along its foot.
  const { rIn: RI, rOut: RO, span: SP } = DESK_A_ARC
  const top = useMemo(() => softArc(RI, RO, -SP, SP, 0.024, 0.008), [RI, RO, SP])
  const body = useMemo(() => softArc(RI + 0.12, RO - 0.12, -SP + 3, SP - 3, DESK_TOP_Y - 0.04, 0.012), [RI, RO, SP])
  const brassIn = useMemo(() => softArc(RI - 0.034, RI - 0.008, -SP, SP, 0.036, 0.004), [RI, SP])
  const brassOut = useMemo(() => softArc(RO + 0.008, RO + 0.034, -SP, SP, 0.036, 0.004), [RO, SP])
  const glowIn = useMemo(() => arcSlab(RI + 0.07, RI + 0.12, -SP + 3, SP - 3, 0.006), [RI, SP])
  // The warm line under the desk's front edge: a strip along the top of the body's inner face.
  const glowLip = useMemo(() => arcSlab(RI + 0.112, RI + 0.122, -SP + 3, SP - 3, 0.03), [RI, SP])
  const glowOut = useMemo(() => arcSlab(RO - 0.12, RO - 0.1, -SP + 3, SP - 3, 0.006), [RO, SP])
  const dais = useMemo(() => softArc(0.001, plan.r, -180, 180, DAIS_H, 0.02), [plan.r])
  const trim = useMemo(() => softArc(plan.r - 0.012, plan.r + 0.004, -180, 180, DAIS_H - 0.01, 0.003), [plan.r])
  // A low travertine step ring round the dais, and warm light along the foot of each.
  const step = useMemo(() => softArc(plan.r - 0.05, STEP_R, -180, 180, DAIS_H / 2, 0.012), [plan.r])
  const daisGlow = useMemo(() => softArc(plan.r + 0.004, plan.r + 0.03, -180, 180, 0.012, 0.002), [plan.r])
  const stepGlow = useMemo(() => softArc(STEP_R, STEP_R + 0.026, -180, 180, 0.01, 0.002), [])
  // Only the four work screens, as gaming monitors standing on the desk: a black bezel, a housing
  // behind, a neck down to a foot on the walnut; a gap in the middle for the orb.
  const MON_W = 0.75
  const MON_R = 1.4
  const monH = (MON_W * H) / W
  const deskTop = DAIS_H + DESK_TOP_Y
  // The picture's centre: its foot on the desk, 12 cm of neck showing under it (DeskScreens lifts it by SCREEN_RAISE).
  const MON_Y = deskTop + 0.12 + monH / 2 - SCREEN_RAISE
  const mounts = useMemo(() => [60, 26, -26, -60].map((ang, i) => mountAt(`mon_${i}`, seat, MON_R, ang, MON_Y, eye)), [seat, MON_Y])
  // The concept's floor: the travertine warmer and polished, so the room's light pools in it.
  const floor = useMemo(() => {
    const f = m.stone.clone()
    f.color.set('#fbe7cc')
    f.roughness = 0.18
    return f
  }, [m.stone])
  useEffect(() => () => floor.dispose(), [floor])
  return (
    <group position-y={DECK_TOP}>
      {/* the dais: travertine, a fine brass trim, warm light spilling out round its foot */}
      <mesh geometry={dais} material={floor} receiveShadow />
      <mesh geometry={trim} material={a.brass} />
      <mesh geometry={step} material={floor} receiveShadow />
      <mesh geometry={daisGlow} material={a.warm} position-y={DAIS_H / 2} />
      <mesh geometry={stepGlow} material={a.warm} />
      <mesh material={a.halo} rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={1}>
        <planeGeometry args={[11.2, 11.2]} />
      </mesh>
      <Lounge m={m} a={a} />
      <Blob radius={2.2} position={[seat[0], DAIS_H - 0.011, seat[1] - 0.6]} opacity={0.25} />
      <Blob radius={0.55} position={[seat[0], DAIS_H - 0.01, seat[1] + 0.18]} opacity={0.4} />
      <group position={[seat[0], DAIS_H, seat[1]]}>
        {/* the desk itself */}
        <group position-z={DESK_A_ARC.dz}>
          <mesh geometry={body} material={a.walnutSide} castShadow receiveShadow />
          <mesh geometry={top} material={a.walnut} position-y={DESK_TOP_Y - 0.024} castShadow receiveShadow />
          <mesh geometry={brassIn} material={a.brass} position-y={DESK_TOP_Y - 0.03} />
          <mesh geometry={brassOut} material={a.brass} position-y={DESK_TOP_Y - 0.03} />
          <mesh geometry={glowIn} material={a.warm} position-y={0.002} />
          <mesh geometry={glowLip} material={a.warm} position-y={DESK_TOP_Y - 0.085} />
          <mesh geometry={glowOut} material={a.warm} position-y={0.002} />
        </group>
        {/* on the desk, as in the concept: only the orb's plinth, walnut with a brass ring, the hologram over it (DESK_A_HOLO) */}
        <group position={[0, DESK_TOP_Y, DESK_A_HOLO.z - seat[1]]}>
          <mesh material={a.walnutSide} position-y={(DESK_A_HOLO.base - DECK_TOP - DAIS_H - DESK_TOP_Y) / 2} castShadow>
            <cylinderGeometry args={[0.15, 0.17, DESK_A_HOLO.base - DECK_TOP - DAIS_H - DESK_TOP_Y, 48]} />
          </mesh>
          <mesh material={a.brass} position-y={DESK_A_HOLO.base - DECK_TOP - DAIS_H - DESK_TOP_Y - 0.004} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.15, 0.005, 8, 64]} />
          </mesh>
        </group>
      </group>
      {graphics === 'low' ? (
        <group position={[seat[0], DAIS_H, seat[1] + 0.12]} scale-y={LOW_CHAIR_K}><ExecChair m={a} at={[0, 0, 0]} /></group>
      ) : (
        <Suspense fallback={<group position={[seat[0], DAIS_H, seat[1] + 0.12]} scale-y={LOW_CHAIR_K}><ExecChair m={a} at={[0, 0, 0]} /></group>}>
          <ScanChair at={[seat[0], DAIS_H, seat[1] + 0.12]} />
        </Suspense>
      )}
      {/* warm light over the desk, as in the concept's golden hour, whatever the time outside */}
      <pointLight position={[seat[0], 3.0, seat[1] - 0.8]} color="#ffb874" intensity={40} distance={8} decay={2} />
      <pointLight position={[seat[0] - 2.0, 2.6, seat[1] - 0.2]} color="#ffb070" intensity={22} distance={6} decay={2} />
      <pointLight position={[seat[0] + 2.0, 2.6, seat[1] - 0.2]} color="#ffb070" intensity={22} distance={6} decay={2} />
      <spotLight position={[seat[0], 3.6, seat[1] + 1.6]} target-position={[seat[0], 0.8, seat[1] - 1.2]} angle={0.8} penumbra={0.8} color="#ffbe82" intensity={60} distance={10} decay={2} />
      {/* low sunset light from the glass, onto the desk's front and the monitors */}
      <spotLight position={[seat[0], 1.6, seat[1] - 6]} target-position={[seat[0], 0.9, seat[1] - 0.6]} angle={0.6} penumbra={1} color="#ff9a52" intensity={70} distance={12} decay={2} />
      <DeskScreens mounts={mounts} width={MON_W} bezel={0.028} />
      {mounts.map((mt) => {
        const cy = mt.position.y + SCREEN_RAISE
        const neck = cy - deskTop
        return (
          <group key={mt.name} position={[mt.position.x, cy, mt.position.z]} quaternion={mt.quaternion}>
            {/* the housing behind the panel, a little smaller than it, rounded */}
            <RoundedBox args={[MON_W - 0.05, monH - 0.06, 0.05]} radius={0.018} smoothness={3} position-z={-0.05} material={a.stand} castShadow />
            {/* the neck, from the housing's back down to the foot */}
            <RoundedBox args={[0.06, neck, 0.026]} radius={0.008} smoothness={2} position={[0, -neck / 2, -0.09]} material={a.stand} castShadow />
            <RoundedBox args={[0.32, 0.012, 0.2]} radius={0.005} smoothness={2} position={[0, -neck + 0.006, -0.07]} material={a.stand} castShadow receiveShadow />
          </group>
        )
      })}
      <mesh name="desk_hit" position={[seat[0], 0.7, seat[1]]} {...sit}>
        <cylinderGeometry args={[2.2, 2.2, 1.4, 24]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------- B: the lounge

function DeskB() {
  const m = useMats()
  const sit = useSit()
  const plan = DESK_MOCK_PLAN.b
  const seat = plan.seat
  const eye = 1.0
  const R = 3.1
  const wall = useMemo(() => arcSlab(R + 0.12, R + 0.2, -52, 52, 2.75), [])
  const cove = useMemo(() => arcSlab(R + 0.02, R + 0.12, -50, 50, 0.02), [])
  const plinth = useMemo(() => arcSlab(R - 0.05, R + 0.12, -50, 50, 0.32), [])
  // Flat screens stand a little off the curved wall so their corners clear it.
  const mounts = useMemo(() => [40, 13, -13, -40].map((a, i) => mountAt(`mon_${i}`, seat, R - 0.06, a, 1.06, eye)), [seat])
  const upper = useMemo(() => ({ main: mountAt('main', seat, R - 0.2, 0, 2.05, eye), renders: mountAt('renders', seat, R - 0.12, -31, 2.0, eye), cams: mountAt('cams', seat, R - 0.12, 31, 2.0, eye) }), [seat])
  return (
    <group position-y={DECK_TOP}>
      {/* the media wall: dark fluted panel, a travertine plinth along its foot, warm light washing down from the top */}
      <group position={[seat[0], 0, seat[1]]}>
        <mesh geometry={wall} material={m.fluted} castShadow receiveShadow />
        <mesh geometry={plinth} material={m.stone} receiveShadow />
        <mesh geometry={cove} material={m.glow} position-y={2.72} />
      </group>
      <pointLight position={[seat[0], 2.6, seat[1] - 2.2]} color="#ffd2a0" intensity={8} distance={6} decay={2} />
      {/* the long low table: a travertine slab on two dark sled legs */}
      <group position={[seat[0], 0, seat[1] - 0.95]}>
        <mesh material={m.stone} position-y={0.52} castShadow receiveShadow>
          <boxGeometry args={[2.6, 0.06, 0.62]} />
        </mesh>
        {[-1.1, 1.1].map((x) => (
          <group key={x} position-x={x}>
            <mesh material={m.metal} position-y={0.25}>
              <boxGeometry args={[0.03, 0.5, 0.5]} />
            </mesh>
          </group>
        ))}
      </group>
      <LoungeChair m={m} at={[seat[0], 0, seat[1] + 0.1]} />
      <DeskScreens mounts={mounts} />
      <ConversationScreen mount={upper.main} width={1.9} m={m} />
      <RendersScreen mount={upper.renders} width={1.3} m={m} />
      <CamerasScreen mount={upper.cams} width={1.3} m={m} />
      <mesh name="desk_hit" position={[seat[0], 0.7, seat[1] - 0.5]} {...sit}>
        <cylinderGeometry args={[1.5, 1.5, 1.4, 24]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  )
}

/** The mock-up asked for in the address bar, in the console's place. */
export function DeskMock({ graphics }: { graphics: Graphics }) {
  return DESK_MOCK === 'b' ? <DeskB /> : <DeskA graphics={graphics} />
}
