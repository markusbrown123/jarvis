import { useEffect, useMemo, useState } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'
import { useHub } from '../hub/client'
import { ago } from '../hub/format'
import { reactorState, useCanvasTex } from './shared'
import { useStation } from './stationStore'
import { DECK_TOP, DESK_MOCK, DESK_MOCK_PLAN } from './layout'
import { AMBER, DeskScreens, DIM, fileUrl, fit, H, INK, message, MUTED, screen, STEEL, W, wrap, type Draw } from './monitors'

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
      backing: new THREE.MeshStandardMaterial({ color: '#16130f', metalness: 0.75, roughness: 0.5 }),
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

/** A clean task chair: slim shell back with headrest, thin arms, five-star base; faces −z. */
function TaskChair({ m, at }: { m: Mats; at: [number, number, number] }) {
  return (
    <group position={at}>
      {/* five-star base, column */}
      {[0, 72, 144, 216, 288].map((d) => (
        <group key={d} rotation-y={rad(d)}>
          <mesh material={m.metal} position={[0, 0.07, 0.17]} castShadow>
            <boxGeometry args={[0.045, 0.035, 0.34]} />
          </mesh>
          <mesh material={m.metal} position={[0, 0.03, 0.33]}>
            <sphereGeometry args={[0.03, 12, 8]} />
          </mesh>
        </group>
      ))}
      <mesh material={m.metal} position-y={0.27}>
        <cylinderGeometry args={[0.03, 0.035, 0.38, 16]} />
      </mesh>
      {/* seat */}
      <mesh material={m.leather} position={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[0.54, 0.09, 0.52]} />
      </mesh>
      {/* back, a little reclined, and headrest */}
      <group position={[0, 0.54, 0.25]} rotation-x={-0.16}>
        <mesh material={m.metal} position={[0, 0.36, 0.02]}>
          <boxGeometry args={[0.5, 0.66, 0.03]} />
        </mesh>
        <mesh material={m.leather} position={[0, 0.36, -0.01]} castShadow>
          <boxGeometry args={[0.46, 0.62, 0.05]} />
        </mesh>
        <mesh material={m.leather} position={[0, 0.8, 0]}>
          <boxGeometry args={[0.3, 0.13, 0.06]} />
        </mesh>
      </group>
      {/* arms */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={m.metal} position={[s * 0.29, 0.6, 0.06]}>
            <boxGeometry args={[0.025, 0.2, 0.025]} />
          </mesh>
          <mesh material={m.leather} position={[s * 0.29, 0.71, 0.02]}>
            <boxGeometry args={[0.06, 0.03, 0.28]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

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
        <boxGeometry args={[width + 0.03, h + 0.03, 0.022]} />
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

/** The conversation: what JARVIS is doing now and the last few turns. */
function ConversationScreen({ mount, width, post, m }: { mount: THREE.Object3D; width: number; post?: number; m: Mats }) {
  const phase = useStore((s) => s.phase)
  const turns = useStore((s) => s.turns)
  const last = turns.slice(-4)
  const color = reactorState().color.getStyle()
  const sig = JSON.stringify([phase, color, last.map((t) => [t.id, t.text.length])])
  const draw = screen('JARVIS', STEEL, (g) => {
    g.textAlign = 'right'
    g.font = '600 40px "Barlow Condensed", sans-serif'
    g.fillStyle = color
    g.fillText(PHASE_WORD[phase] ?? String(phase).toUpperCase(), W - 40, 80)
    g.textAlign = 'left'
    if (!last.length) return message(g, 'No conversation yet', ['Talk or type from the chair; the last few turns show here.'])
    let y = 160
    for (const t of last) {
      if (y > H - 40) break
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

function DeskA() {
  const m = useMats()
  const sit = useSit()
  const plan = DESK_MOCK_PLAN.a
  const seat = plan.seat
  const eye = 1.25
  const top = useMemo(() => arcSlab(1.02, 1.78, -112, 112, 0.05), [])
  const apron = useMemo(() => arcSlab(1.62, 1.66, -104, 104, 0.6), [])
  const strip = useMemo(() => arcSlab(1.74, 1.77, -110, 110, 0.012), [])
  const dais = useMemo(() => arcSlab(0.001, plan.r, -180, 180, 0.08), [plan.r])
  const edge = useMemo(() => arcSlab(plan.r - 0.03, plan.r + 0.01, -180, 180, 0.085), [plan.r])
  // The four work monitors low, a gap at the middle for the hologram; the conversation, renders and cameras over them.
  const angles = [52, 22, -22, -52]
  const mounts = useMemo(() => angles.map((a, i) => mountAt(`mon_${i}`, seat, 2.25, a, 1.2, eye)), [seat])
  const upper = useMemo(() => ({ main: mountAt('main', seat, 2.55, 0, 2.28, eye), renders: mountAt('renders', seat, 2.45, -37, 2.18, eye), cams: mountAt('cams', seat, 2.45, 37, 2.18, eye) }), [seat])
  return (
    <group position-y={DECK_TOP}>
      <mesh geometry={dais} material={m.stone} receiveShadow />
      <mesh geometry={edge} material={m.bronze} />
      <group position={[seat[0], 0.08, seat[1]]}>
        <mesh geometry={top} material={m.walnut} position-y={0.68} castShadow receiveShadow />
        <mesh geometry={apron} material={m.metal} position-y={0.08} />
        <mesh geometry={strip} material={m.glow} position-y={0.665} />
        {/* the cable spine: one dark channel from the desk to the floor at the back of the apron */}
        <mesh material={m.metal} position={[0, 0.34, -1.68]}>
          <boxGeometry args={[0.12, 0.6, 0.05]} />
        </mesh>
      </group>
      <TaskChair m={m} at={[seat[0], 0.08, seat[1] + 0.15]} />
      <pointLight position={[seat[0], 2.9, seat[1] - 1]} color="#ffd2a0" intensity={9} distance={6} decay={2} />
      <DeskScreens mounts={mounts} />
      {angles.map((a) => {
        const [x, z] = polar(seat, 2.3, a)
        return (
          <mesh key={a} material={m.metal} position={[x, 0.51, z]}>
            <boxGeometry args={[0.05, 0.86, 0.05]} />
          </mesh>
        )
      })}
      <ConversationScreen mount={upper.main} width={1.9} post={2.28 - 0.08} m={m} />
      <RendersScreen mount={upper.renders} width={1.25} post={2.18 - 0.08} m={m} />
      <CamerasScreen mount={upper.cams} width={1.25} post={2.18 - 0.08} m={m} />
      <mesh name="desk_hit" position={[seat[0], 0.7, seat[1]]} {...sit}>
        <cylinderGeometry args={[plan.r - 0.2, plan.r - 0.2, 1.4, 24]} />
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
export function DeskMock() {
  return DESK_MOCK === 'b' ? <DeskB /> : <DeskA />
}
