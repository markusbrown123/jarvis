import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BRIDGE_HTTP_URL } from '../config'
import { ago } from '../hub/format'
import { useHub, type View as Page } from '../hub/client'
import { useStreams, useStreamsLive } from '../hub/streams'
import type { HubState, Item, Job, TermLine } from '../hub/types'
import { useCanvasTex } from './shared'
import { DESK_MOCK, PROJECT_PADS, ZONE, ZONES, zoneOfProject } from './layout'
import { buildMission, type TileView } from './mission'
import { SCREENS, useStation, type ScreenSlot, type Sel } from './stationStore'

/**
 * The desk's four monitors are the day's workspace, read from the chair. Left
 * to right: Projects (each focus stream, its brief's milestones ticked and the
 * next one), Needs you (inquiries, booked calls, proposals to send, questions
 * from jobs, failures), Work (what is running, and what finished in the last
 * day to review) and Business (inquiries, calls, proposals, client sites,
 * leads, payments, spend, paper trading). Click a line to open the thing
 * itself (its detail, its preview, its page); click elsewhere for the page.
 * A job clicked on Work fills that screen (stage, progress, last output, the
 * latest frame) until clicked again. Everything is read from the hub, the
 * same state as job_list and hub_overview: a source that isn't connected
 * says so and what it needs, and a figure that isn't known isn't drawn.
 */

// Drawn at 1024 across for crisp type; a little wider than the mounts were
// made for (as wide as the arc allows without the outer pair touching) and
// raised to match, so it reads from the chair.
export const W = 1024
export const H = 640
const SCREEN_W = 1.08
/** How far a desk screen's picture sits above its mount's position. */
export const SCREEN_RAISE = 0.08
const RAISE = SCREEN_RAISE

export type Draw = (g: CanvasRenderingContext2D) => void

// The same materials as the rest of the work: dark concrete and brushed dark
// metal, warm light, colour kept for what needs it.
export const INK = '#efe8dc'
export const MUTED = '#9a9081'
export const DIM = '#5e574d'
const RULE = '#2e2a25'
export const AMBER = '#d9a25b'
const RED = '#d0705c'
const GREEN = '#8fb996'
export const STEEL = '#a9bccb'
const STONE = '#cbb99d'
const SAGE = '#a9c29a'

/** Brushed metal: faint horizontal grain, the same every time it's drawn. */
/** Desk A's screens follow its concept: a lighter header, fewer rows with more air (renders/desk/desk-a-concept-1.png). */
const CALM = DESK_MOCK === 'a'

function brushed(g: CanvasRenderingContext2D) {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let y = 0; y < H; y += 2) {
    g.fillStyle = `rgba(255, 244, 228, ${0.008 + rnd() * 0.018})`
    g.fillRect(0, y, W, 1)
  }
}

/**
 * Frame, header and the right colours; the body is the monitor's own. Solid:
 * even a little see-through let the room behind show among the words.
 */
export function screen(title: string, accent: string, body: Draw, size = 52): Draw {
  return (g) => {
    const bg = g.createLinearGradient(0, 0, 0, H)
    // Desk A: smoked glass, a cool grey sheen from the top.
    bg.addColorStop(0, CALM ? '#22252a' : '#1b1916')
    bg.addColorStop(1, CALM ? '#0e1013' : '#0f0e0c')
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    brushed(g)
    g.strokeStyle = CALM ? '#3b4048' : '#3a342c'
    g.lineWidth = 4
    g.strokeRect(2, 2, W - 4, H - 4)
    g.fillStyle = INK
    g.font = CALM ? `600 ${Math.round(size * 0.72)}px "Barlow", sans-serif` : `600 ${size}px "Barlow Condensed", sans-serif`
    g.textBaseline = 'alphabetic'
    g.fillText(title.toUpperCase().split('').join(String.fromCharCode(CALM ? 8201 : 8202)), 40, CALM ? 74 : 80)
    g.fillStyle = RULE
    g.fillRect(40, 100, W - 80, 2)
    g.fillStyle = accent
    g.fillRect(40, 99, 96, 4)
    body(g)
  }
}

const DOT: Record<string, string> = { ok: GREEN, live: STEEL, warn: AMBER, error: RED, bad: RED, off: DIM }

/** Text cut to a width, with an ellipsis if it had to be. */
export function fit(g: CanvasRenderingContext2D, text: string, width: number) {
  if (g.measureText(text).width <= width) return text
  let v = text
  while (v.length > 3 && g.measureText(`${v}…`).width > width) v = v.slice(0, -1)
  return `${v.trimEnd()}…`
}

/** Words broken into at most `max` lines of `width`; the last is cut with an ellipsis if there's more. */
export function wrap(g: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ')
  const lines: string[] = []
  let cur = ''
  for (let i = 0; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i]
    if (g.measureText(next).width <= width || !cur) cur = next
    else {
      lines.push(cur)
      cur = words[i]
    }
    if (lines.length === max) {
      cur = words.slice(i).join(' ')
      break
    }
  }
  if (cur && lines.length < max) lines.push(cur)
  else if (cur) lines[max - 1] = `${lines[max - 1]} ${cur}`
  return lines.map((l, i) => (i === max - 1 || g.measureText(l).width > width ? fit(g, l, width) : l)).slice(0, max)
}

/** One status row: dot, label, value — each clipped to its column. */
function row(g: CanvasRenderingContext2D, y: number, state: string, label: string, value: string) {
  g.fillStyle = DOT[state] ?? DOT.off
  g.beginPath()
  g.arc(52, y - 12, 10, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#d8cfc1'
  g.font = '600 36px "Barlow Condensed", sans-serif'
  const x = 286
  g.fillText(fit(g, label, x - 96), 80, y)
  g.fillStyle = state === 'off' ? MUTED : INK
  g.font = '500 36px "Barlow", sans-serif'
  g.fillText(fit(g, value, W - x - 40), x, y)
}

// ---------------------------------------------------------------- the monitor itself

/**
 * A screen hung on one of the console's mounts (mon_N in the model), facing
 * the chair. Each is a screen you can go into (SCREENS in the store): point
 * at it and its frame lights. A click on one of its lines opens that line's
 * thing (HITS, from what was drawn); anywhere else the camera flies in
 * (camera.tsx) and the page comes up. A screen holding a job: a click lets it
 * go back to its list, a double-click opens the job's detail. Walking, E
 * takes you in.
 * When what it shows changes it flickers and a scan line wipes down it.
 */
function Monitor({ mount, tex, slotKey, accent, pinned, width: SCREEN_W, bezel }: { mount: THREE.Object3D; tex: THREE.Texture; slotKey: string; accent: string; pinned: boolean; width: number; bezel: number }) {
  // Writes depth so depth of field knows the screen is here, not the room behind it.
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }), [tex])
  // The classic console's brushed casing; a slim bezel (desk A) is matte black.
  const casing = useMemo(() => (bezel < 0.03 ? new THREE.MeshStandardMaterial({ color: '#0b0b0b', metalness: 0.1, roughness: 0.8 }) : new THREE.MeshStandardMaterial({ color: '#16130f', metalness: 0.75, roughness: 0.5 })), [bezel])
  const frame = useMemo(() => new THREE.MeshBasicMaterial({ color: '#e8c48a', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), [])
  const sweep = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), [])
  const bar = useRef<THREE.Mesh>(null)
  const flash = useRef({ key: slotKey, t: 1 })
  const index = Number(mount.name.match(/\d+/)?.[0] ?? -1)
  const hot = useStation((s) => s.screenHover === index)
  const usable = () => {
    const st = useStation.getState()
    return st.intro === 'done' && !st.screen && st.mode !== 'walk'
  }
  const sh = (SCREEN_W * H) / W
  useFrame((_, dt) => {
    const f = flash.current
    if (f.key !== slotKey) {
      f.key = slotKey
      f.t = useHub.getState().prefs.reducedMotion ? 1 : 0
    }
    f.t = Math.min(1, f.t + dt / 0.7)
    // A short power flicker, and a bright line wiping down the new picture.
    const e = f.t * f.t * (3 - 2 * f.t)
    mat.color.setScalar(f.t < 1 ? 0.2 + 0.8 * e + Math.sin(f.t * 40) * 0.08 * (1 - f.t) : 1)
    sweep.color.set(accent)
    sweep.opacity = f.t < 1 ? 0.85 * (1 - f.t) : 0
    if (bar.current) {
      bar.current.visible = f.t < 1
      bar.current.position.y = (0.5 - e) * sh
    }
    frame.opacity += ((hot ? 0.22 : pinned ? 0.1 : 0) - frame.opacity) * Math.min(1, dt * 10)
  })
  return (
    <group position={[mount.position.x, mount.position.y + RAISE, mount.position.z]} quaternion={mount.quaternion}>
      <mesh
        name={`screen_${index}`}
        userData={{ screen: index }}
        material={mat}
        renderOrder={3}
        onClick={(e) => {
          if (!usable()) return
          e.stopPropagation()
          const st = useStation.getState()
          const job = st.screenSlots[index]?.job
          if (!job) {
            const y = e.uv ? (1 - e.uv.y) * H : -1
            const hit = HITS[index]?.find((h) => y >= h.y0 && y < h.y1)
            return hit ? runAct(index, hit.act) : st.enterScreen(index)
          }
          // The second click of a double-click opens the detail and leaves the pin as the first made it.
          if (e.nativeEvent.detail >= 2) {
            if (!st.pins[index]) st.togglePin(index)
            document.body.style.cursor = ''
            st.select({ kind: 'job', id: job.id, zone: job.zone })
          } else st.togglePin(index)
        }}
        onPointerOver={(e) => {
          if (!usable()) return
          e.stopPropagation()
          useStation.setState({ screenHover: index, deskHover: false })
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          if (useStation.getState().screenHover !== index) return
          useStation.setState({ screenHover: null })
          document.body.style.cursor = ''
        }}
      >
        <planeGeometry args={[SCREEN_W, sh]} />
      </mesh>
      <mesh ref={bar} position-z={0.004} material={sweep} renderOrder={4} visible={false}>
        <planeGeometry args={[SCREEN_W, 0.05]} />
      </mesh>
      <mesh position-z={-0.004} material={frame} renderOrder={2}>
        <planeGeometry args={[SCREEN_W + 0.05, sh + 0.05]} />
      </mesh>
      {/* Seen from behind (Cinematic drifts round the desk), a screen is its casing and not the page read backwards. */}
      <mesh position-z={-0.017} material={casing}>
        <boxGeometry args={[SCREEN_W + bezel, sh + bezel, 0.022]} />
      </mesh>
    </group>
  )
}
// ---------------------------------------------------------------- what goes on which screen

const DAY = 24 * 3600000
const ACTIVE = new Set<Job['state']>(['running', 'retrying', 'cancel_requested'])
const OPEN = new Set<Item['state']>(['open', 'in_progress'])

const projectLabel = (project: string) => PROJECT_PADS.find((p) => p.id === project)?.label ?? ZONES.find((z) => z.id === project)?.label ?? (project ? project[0].toUpperCase() + project.slice(1) : 'Jarvis')
const projectColor = (project: string) => PROJECT_PADS.find((p) => p.id === project)?.color ?? ZONE[zoneOfProject(project)].color
const jobZone = (j: Job) => (j.source === 'roblox' ? 'roblox' : zoneOfProject(j.project))

/**
 * Each monitor has one job, left to right as you sit: the projects and their
 * milestones, what needs you, the work going on and to review, and the
 * business. Work alone can hold a job instead: click a job there and its full
 * screen is pinned; click again to go back to the list.
 */
const ROLE: Record<number, Role> = { 3: 'projects', 2: 'attention', 1: 'work', 0: 'business' }
const WORK_MON = 1
type Role = 'projects' | 'attention' | 'work' | 'business'

function describeSlot(mon: number, s: HubState | null, pin: string | null): ScreenSlot {
  const j = pin ? s?.jobs[pin] : undefined
  if (j) {
    const title = j.title.length > 64 ? `${j.title.slice(0, 63)}…` : j.title
    return { key: `job:${j.id}`, name: projectLabel(j.project), page: 'jobs', what: title, hint: 'click goes back to the list · double-click opens its detail', job: { id: j.id, zone: jobZone(j) } }
  }
  const c = SCREENS[mon]
  return { key: ROLE[mon], name: c.name, page: c.page, what: c.what, hint: 'click a line to open it · elsewhere opens the page', job: null }
}

/** The clock for things that count: re-renders its user every `ms`. */
function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

/** Keeps the four screens' slots up to date: their fixed roles, and the job pinned on Work. */
function ScreenDriver() {
  const hub = useHub((s) => s.state)
  const pins = useStation((s) => s.pins)
  useEffect(() => {
    const st = useStation.getState()
    // Only Work holds a pin, and a pin on a job that's gone lets go.
    const held = pins.map((p, i) => (p && i === WORK_MON && (!hub || hub.jobs[p]) ? p : null))
    if (held.some((p, i) => p !== pins[i])) return void useStation.setState({ pins: held })
    const slots = [0, 1, 2, 3].map((i) => describeSlot(i, hub, held[i]))
    if (JSON.stringify(slots) !== JSON.stringify(st.screenSlots)) st.setScreenSlots(slots)
  }, [hub, pins])
  return null
}

/** A band of a screen you can click, in canvas pixels from the top, and what it opens. */
type Act = { kind: 'sel'; sel: Sel } | { kind: 'page'; page: Page } | { kind: 'url'; url: string } | { kind: 'pin'; id: string }
type Hit = { y0: number; y1: number; act: Act }
/** Each monitor's clickable bands, as last drawn (by mount). */
const HITS: Hit[][] = [[], [], [], []]

const itemSel = (i: Item): Act => ({ kind: 'sel', sel: { kind: 'item', id: i.id, zone: zoneOfProject(i.project) } })
const jobSel = (j: Job): Act => ({ kind: 'sel', sel: { kind: 'job', id: j.id, zone: jobZone(j) } })

function runAct(mon: number, a: Act) {
  const st = useStation.getState()
  document.body.style.cursor = ''
  if (a.kind === 'sel') st.select(a.sel)
  else if (a.kind === 'page') st.enterScreen(mon, a.page)
  else if (a.kind === 'url') window.open(a.url, '_blank', 'noopener')
  else if (a.kind === 'pin') {
    if (!st.pins[mon]) st.togglePin(mon, a.id)
  }
}

// ---------------------------------------------------------------- what a job screen reads

const mine = (l: { src: string }, j: Job) => l.src.startsWith('job:') && j.title.endsWith(l.src.slice(4))
const clean = (t: string) => t.replace(/\s+/g, ' ').trim()
const dur = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`
}

type Line = { text: string; tone: 'text' | 'tool' | 'error' }
type Batch = { n: string; rows: { name: string; note: string }[]; open: number }

/** The call batch the lead engine has open: its businesses, from the Needs items it opens. */
function openBatch(s: HubState | null): Batch | null {
  const rows = Object.values(s?.items ?? {})
    .filter((i) => i.id.startsWith('leads:call:') && (i.state === 'open' || i.state === 'in_progress'))
    .map((i) => i.title.match(/^Call (.+?) \((.+?)\): batch (\d+)/))
    .filter((m): m is RegExpMatchArray => m !== null)
  return rows.length ? { n: rows[0][3], rows: rows.map((m) => ({ name: m[1], note: m[2] })), open: rows.length } : null
}

const IMG = /[\w~@%+./-]+\.(?:png|jpe?g|webp)\b/gi
export const fileUrl = (p: string) => `${BRIDGE_HTTP_URL}/file?path=${encodeURIComponent(p)}`
function resolvePath(p: string, cwd: string | undefined) {
  let q = p
  if (q.startsWith('~/')) {
    const home = cwd?.match(/^\/(?:Users|home)\/[^/]+/)?.[0]
    if (!home) return null
    q = home + q.slice(1)
  } else if (!q.startsWith('/')) {
    if (!cwd) return null
    q = `${cwd}/${q}`
  }
  const out: string[] = []
  for (const seg of q.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') out.pop()
    else out.push(seg)
  }
  return `/${out.join('/')}`
}

type Kind = 'walkthrough' | 'site' | 'leads' | null
const kindOf = (j: Job): Kind =>
  j.project === 'realestate' || /walkthrough|real estate/i.test(j.title)
    ? 'walkthrough'
    : /\blead|call batch|call sheet|shortlist/i.test(j.title)
      ? 'leads'
      : /tower|explorer|website|client site|sitegen|preview site|screenshot/i.test(j.title) || j.cwd?.includes('/bases/sites')
        ? 'site'
        : null

/** Pictures this job has made or mentioned, newest first; the first one that loads is shown. */
function pictures(j: Job, lines: { text: string }[], s: HubState | null, kind: Kind): { urls: string[]; label: string } {
  const text = [...lines.map((l) => l.text).reverse(), j.output ?? '', j.nextStep ?? '']
  const seen = new Set<string>()
  const urls: string[] = []
  for (const t of text) {
    for (const m of [...t.matchAll(IMG)].reverse()) {
      const p = resolvePath(m[0], j.cwd)
      if (p && !seen.has(p)) {
        seen.add(p)
        urls.push(fileUrl(p))
      }
    }
  }
  const mentioned = urls.length
  if (kind === 'walkthrough') {
    // The listing's own thumbnail: where its Needs item says the cuts are.
    const walk = Object.values(s?.items ?? {})
      .filter((i) => i.id.startsWith('realestate:walkthrough:'))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((i) => i.instructions?.match(/It's in (\S+?)\/walkthrough\b/)?.[1])
      .filter((p): p is string => Boolean(p))
    for (const dir of walk) urls.push(fileUrl(`${dir}/walkthrough/thumbnail.jpg`))
    return { urls: urls.slice(0, 5), label: mentioned ? 'Latest frame' : 'Walkthrough thumbnail' }
  }
  const shots = Object.values(s?.previews ?? {})
    .filter((p) => p.project === 'automaton' && p.file)
    .sort((a, b) => (b.capturedAt ?? 0) - (a.capturedAt ?? 0))
  for (const p of shots) urls.push(fileUrl(p.file!))
  return { urls: urls.slice(0, 5), label: mentioned ? 'Latest screenshot' : 'Latest preview' }
}

/** The picture at the first of these that loads (or none). */
function useImage(urls: string[]) {
  const key = urls.join('\n')
  const [got, setGot] = useState<{ key: string; img: HTMLImageElement | null }>({ key: '', img: null })
  useEffect(() => {
    let dead = false
    const list = key ? key.split('\n') : []
    const next = (i: number) => {
      if (dead) return
      if (i >= list.length) return setGot({ key, img: null })
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => !dead && setGot({ key, img })
      img.onerror = () => next(i + 1)
      img.src = list[i]
    }
    next(0)
    return () => {
      dead = true
    }
  }, [key])
  return key ? got.img : null
}

type JobView = {
  sig: string
  accent: string
  project: string
  title: string
  chip: string
  chipColor: string
  pinned: boolean
  stage: string
  stageTone: string
  progress: { done: number; total: number } | null
  hunt: number | null
  time: string
  kind: Kind
  mediaLabel: string
  plan: string[]
  lines: Line[]
  batch: Batch | null
}

function jobView(j: Job, ctx: Ctx): { v: JobView; urls: string[] } {
  const { now, term, state } = ctx
  const active = ACTIVE.has(j.state)
  const kind = kindOf(j)
  const mineLines = term.filter((l) => mine(l, j) && l.text.trim())
  let lines: Line[] = mineLines.slice(-4).map((l) => ({ text: clean(l.text), tone: l.kind === 'error' ? 'error' : l.kind === 'tool' ? 'tool' : 'text' }))
  if (!lines.length && j.output) lines = j.output.split('\n').map(clean).filter((t) => t && !t.startsWith('LESSON:')).slice(-3).map((text) => ({ text, tone: 'text' }))
  if (!lines.length && j.blocker) lines = [{ text: j.blocker, tone: 'error' }]
  const started = j.createdAt ?? j.updatedAt
  const failed = j.state === 'failed'
  const done = j.state === 'completed'
  const accent = failed ? RED : done ? GREEN : j.state === 'needs_markus' || j.stale ? AMBER : projectColor(j.project)
  const chip = failed ? 'FAILED' : done ? 'DONE' : j.state === 'needs_markus' ? 'NEEDS YOU' : j.stale ? 'NO HEARTBEAT' : j.state === 'queued' ? 'QUEUED' : j.state === 'retrying' ? 'RETRYING' : j.state === 'cancel_requested' ? 'STOPPING' : active ? 'RUNNING' : j.state.replace('_', ' ').toUpperCase()
  const progress = j.total && j.total > 0 ? { done: Math.max(0, Math.min(j.done ?? 0, j.total)), total: j.total } : null
  const time = active ? `ELAPSED ${dur(now - started)}` : failed || done ? `TOOK ${dur(j.updatedAt - started)} · ${ago(j.updatedAt, now)}` : `${j.state === 'queued' ? 'QUEUED' : 'UPDATED'} ${ago(j.state === 'queued' ? started : j.updatedAt, now)}`
  const pics = kind === 'walkthrough' || kind === 'site' ? pictures(j, mineLines, state, kind) : null
  const plan =
    kind === 'walkthrough'
      ? [...mineLines.filter((l) => l.kind !== 'tool' && /transition/i.test(l.text)).map((l) => clean(l.text)), ...(j.nextStep && /transition/i.test(j.nextStep) ? [clean(j.nextStep)] : [])].slice(-2)
      : []
  const v: JobView = {
    sig: '',
    accent,
    project: projectLabel(j.project),
    title: j.taskId ? `${j.taskId} ${j.title}` : j.title,
    chip,
    chipColor: accent,
    pinned: ctx.pinned,
    stage: failed ? (j.stage ?? 'failed') : j.blocker ?? j.stage ?? '',
    stageTone: failed ? 'error' : done ? 'ok' : j.state === 'needs_markus' || j.stale ? 'warn' : active ? 'live' : 'off',
    progress,
    hunt: active && !progress ? Math.floor(now / 1000) % 12 : null,
    time,
    kind,
    mediaLabel: pics?.label ?? '',
    plan,
    lines: plan.length ? lines.filter((l) => !plan.includes(l.text)) : lines,
    batch: kind === 'leads' || /lead|call/i.test(j.title) ? openBatch(state) : null,
  }
  return { v, urls: pics?.urls ?? [] }
}

type Ctx = { now: number; term: TermLine[]; state: HubState | null; pinned: boolean }

function drawBatch(g: CanvasRenderingContext2D, b: Batch, y: number) {
  g.fillStyle = MUTED
  g.font = '600 28px "Barlow Condensed", sans-serif'
  g.fillText(`CALL BATCH ${b.n} · ${b.open} OPEN`, 40, y)
  b.rows.slice(0, 3).forEach((r, i) => {
    g.fillStyle = AMBER
    g.beginPath()
    g.arc(52, y + 34 + i * 40 - 10, 8, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = INK
    g.font = '500 32px "Barlow", sans-serif'
    g.fillText(fit(g, r.name, 400), 76, y + 34 + i * 40)
    g.fillStyle = MUTED
    g.font = '400 26px "IBM Plex Mono", monospace'
    g.fillText(fit(g, r.note, W - 40 - 500), 500, y + 34 + i * 40)
  })
  if (b.rows.length > 3) {
    g.fillStyle = MUTED
    g.font = '400 24px "IBM Plex Mono", monospace'
    g.fillText(`+${b.rows.length - 3} more`, 76, y + 34 + 3 * 40)
  }
}

function drawLines(g: CanvasRenderingContext2D, label: string, lines: Line[], y: number, max: number) {
  g.fillStyle = MUTED
  g.font = '600 28px "Barlow Condensed", sans-serif'
  g.fillText(label, 40, y)
  g.font = '500 28px "IBM Plex Mono", monospace'
  const shown = lines.slice(-max)
  if (!shown.length) {
    g.fillStyle = DIM
    g.fillText('nothing reported yet', 40, y + 38)
  }
  shown.forEach((l, i) => {
    g.fillStyle = l.tone === 'error' ? '#f08a8a' : l.tone === 'tool' ? MUTED : '#e2d9cb'
    g.fillText(fit(g, `${l.tone === 'tool' ? '› ' : ''}${l.text}`, W - 80), 40, y + 38 + i * 36)
  })
}

function drawJob(v: JobView, img: HTMLImageElement | null): Draw {
  return screen(v.project, v.accent, (g) => {
    // State, and whether it's pinned, at the top right.
    g.textAlign = 'right'
    g.font = '600 40px "Barlow Condensed", sans-serif'
    g.fillStyle = v.chipColor
    g.fillText(v.chip, W - 40, 80)
    if (v.pinned) {
      const x = W - 40 - g.measureText(v.chip).width - 34
      g.fillStyle = STONE
      g.fillText('PINNED', x, 80)
      const dx = x - g.measureText('PINNED').width - 16
      g.beginPath()
      g.moveTo(dx, 52)
      g.lineTo(dx + 9, 62)
      g.lineTo(dx, 72)
      g.lineTo(dx - 9, 62)
      g.fill()
    }
    g.textAlign = 'left'

    const media = v.kind === 'walkthrough' || v.kind === 'site'
    const colW = media ? 540 : W - 80
    g.fillStyle = INK
    g.font = '500 40px "Barlow", sans-serif'
    const title = wrap(g, v.title, colW, 2)
    title.forEach((t, i) => g.fillText(t, 40, 158 + i * 46))
    let y = 158 + (title.length - 1) * 46 + 46
    // Stage.
    g.fillStyle = DOT[v.stageTone] ?? DOT.off
    g.beginPath()
    g.arc(52, y - 10, 9, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = v.stageTone === 'error' ? '#f08a8a' : '#d8cfc1'
    g.font = '500 28px "IBM Plex Mono", monospace'
    g.fillText(fit(g, v.stage || '—', colW - 40), 76, y)
    // Progress: as reported, or a hunting bar when the job gives no count.
    y += 30
    g.fillStyle = '#2a2622'
    g.fillRect(40, y, colW, 16)
    if (v.progress) {
      g.fillStyle = v.accent
      g.fillRect(40, y, (colW * v.progress.done) / v.progress.total, 16)
    } else if (v.hunt !== null) {
      g.fillStyle = v.accent
      g.globalAlpha = 0.85
      g.fillRect(40 + ((colW - 110) * Math.abs(v.hunt - 6)) / 6, y, 110, 16)
      g.globalAlpha = 1
    }
    y += 52
    g.fillStyle = '#d8cfc1'
    g.font = '600 34px "Barlow Condensed", sans-serif'
    g.fillText(v.time, 40, y)
    g.fillStyle = MUTED
    g.font = '500 26px "IBM Plex Mono", monospace'
    g.textAlign = 'right'
    g.fillText(v.progress ? `${v.progress.done}/${v.progress.total} steps` : v.hunt !== null ? 'no step count' : '', 40 + colW, y)
    g.textAlign = 'left'

    if (media) {
      const x = 616
      const w = W - 40 - x
      g.fillStyle = '#0c0b0a'
      g.fillRect(x, 124, w, 232)
      if (img) {
        const s = Math.max(w / img.width, 232 / img.height)
        g.save()
        g.beginPath()
        g.rect(x, 124, w, 232)
        g.clip()
        g.drawImage(img, x + (w - img.width * s) / 2, 124 + (232 - img.height * s) / 2, img.width * s, img.height * s)
        g.restore()
      } else {
        g.fillStyle = DIM
        g.font = '500 28px "IBM Plex Mono", monospace'
        g.textAlign = 'center'
        g.fillText(v.kind === 'walkthrough' ? 'no frame yet' : 'no screenshot yet', x + w / 2, 246)
        g.textAlign = 'left'
      }
      g.strokeStyle = v.accent
      g.globalAlpha = 0.6
      g.lineWidth = 2
      g.strokeRect(x, 124, w, 232)
      g.globalAlpha = 1
      g.fillStyle = 'rgba(12, 11, 10, 0.8)'
      g.fillRect(x, 330, w, 26)
      g.fillStyle = '#d8cfc1'
      g.font = '600 22px "Barlow Condensed", sans-serif'
      g.fillText(v.mediaLabel.toUpperCase(), x + 10, 349)
    }

    // The lower half: the transition plan, the call batch, and the last output.
    if (v.kind === 'walkthrough') {
      drawLines(g, 'TRANSITION PLAN', v.plan.map((text) => ({ text, tone: 'text' })), 408, 2)
      drawLines(g, 'LAST OUTPUT', v.lines, 516, 2)
    } else if (v.batch) {
      drawBatch(g, v.batch, 408)
      if (v.lines.length) {
        g.font = '500 26px "IBM Plex Mono", monospace'
        g.fillStyle = v.lines.at(-1)!.tone === 'error' ? '#f08a8a' : MUTED
        g.fillText(fit(g, v.lines.at(-1)!.text, W - 80), 40, 612)
      }
    } else drawLines(g, 'LAST OUTPUT', v.lines, 416, 4)
  }, 46)
}

// ---------------------------------------------------------------- the four role screens

type View = { sig: string; accent: string; draw: Draw; hits: Hit[] }

/** A line on a list screen: a small coloured tag, the words, and a note at the right. */
function listRow(g: CanvasRenderingContext2D, y: number, tag: string, tagColor: string, text: string, note: string) {
  g.font = '600 30px "Barlow Condensed", sans-serif'
  g.fillStyle = tagColor
  g.fillText(fit(g, tag, 176), 40, y)
  g.font = '500 30px "IBM Plex Mono", monospace'
  g.textAlign = 'right'
  g.fillStyle = MUTED
  const nw = note ? g.measureText(note).width + 24 : 0
  if (note) g.fillText(note, W - 40, y)
  g.textAlign = 'left'
  g.fillStyle = INK
  g.font = '500 40px "Barlow", sans-serif'
  g.fillText(fit(g, text, W - 40 - 226 - nw - 12), 226, y)
}

/** A big plain message for an empty or unconnected screen, and the smaller line under it. */
export function message(g: CanvasRenderingContext2D, big: string, small: string[], y = 230) {
  g.fillStyle = INK
  g.font = '600 52px "Barlow Condensed", sans-serif'
  g.fillText(big, 40, y)
  g.fillStyle = MUTED
  g.font = '500 32px "Barlow", sans-serif'
  small.forEach((s, i) => g.fillText(fit(g, s, W - 80), 40, y + 64 + i * 44))
}

function sectionLabel(g: CanvasRenderingContext2D, y: number, text: string) {
  g.fillStyle = MUTED
  g.font = '600 28px "Barlow Condensed", sans-serif'
  g.fillText(text.toUpperCase().split('').join(String.fromCharCode(8202)), 40, y)
}

const linkWord = (link: string) => (link === 'down' ? 'The bridge isn’t answering — start JARVIS (jarvis start) and this fills in.' : 'Waiting for the bridge (port 8788); this fills in once it answers.')

// ---- Needs you

const KIND: [RegExp, string][] = [
  [/^sites:lead:/, 'INQUIRY'],
  [/^sites:booking:/, 'BOOKED'],
  [/^leads:agreement:/, 'PROPOSAL'],
  [/^leads:interested:/, 'INTERESTED'],
  [/^leads:callback:/, 'CALL BACK'],
  [/^leads:close:/, 'CLOSING'],
  [/^leads:review:/, 'CLIENT'],
  [/^sites:undelivered:/, 'UNDELIVERED'],
  [/^outreach:reply:/, 'REPLIED'],
  [/^outreach:due:/, 'OVERDUE'],
  [/^outreach:uncertain:/, 'CHECK SEND'],
  [/^outreach:draft:/, 'APPROVE'],
  [/^outreach:meeting:/, 'MEETING'],
  [/^outreach:call:/, 'NO INBOX'],
  [/^outreach:followup:/, 'FOLLOW-UP'],
  [/^automaton:site-down/, 'SITE DOWN'],
  [/^paper:ready:/, 'PAPER'],
  [/^build:/, 'BUILD'],
]
const kindOfItem = (i: Item) => KIND.find(([re]) => re.test(i.id))?.[1] ?? projectLabel(i.project).toUpperCase()
const kindRank = (i: Item) => {
  const k = KIND.findIndex(([re]) => re.test(i.id))
  return k === -1 ? KIND.length : k
}

type Need = { tag: string; color: string; text: string; note: string; act: Act; rank: number; at: number }

/** Everything waiting on Markus: Needs items (the lead engine's call list as one line), jobs that need him, failed or stuck. */
function needsOf(s: HubState, now: number): Need[] {
  const items = Object.values(s.items).filter((i) => OPEN.has(i.state))
  const calls = items.filter((i) => i.id.startsWith('leads:call:'))
  const out: Need[] = items
    .filter((i) => !i.id.startsWith('leads:call:'))
    .map((i) => ({ tag: kindOfItem(i), color: i.priority === 'P1' ? AMBER : i.priority === 'P2' ? INK : MUTED, text: i.title, note: ago(i.updatedAt, now), act: itemSel(i), rank: Number(i.priority[1]) * 100 + kindRank(i), at: i.updatedAt }))
  if (calls.length) {
    const b = openBatch(s)
    out.push({ tag: 'CALL LIST', color: INK, text: b ? `Call batch ${b.n}: ${calls.length} to call` : `${calls.length} calls to make`, note: '', act: { kind: 'page', page: 'needs' }, rank: 200 + KIND.length, at: Math.max(...calls.map((c) => c.updatedAt)) })
  }
  for (const j of Object.values(s.jobs)) {
    if (j.state === 'needs_markus') out.push({ tag: 'JOB ASKS', color: AMBER, text: j.title, note: ago(j.updatedAt, now), act: jobSel(j), rank: 100 + KIND.length, at: j.updatedAt })
    else if (j.state === 'failed' && now - j.updatedAt < DAY) out.push({ tag: 'FAILED', color: RED, text: j.title, note: ago(j.updatedAt, now), act: jobSel(j), rank: 150, at: j.updatedAt })
    else if (j.stale && ACTIVE.has(j.state)) out.push({ tag: 'STUCK', color: AMBER, text: `${j.title} — no heartbeat`, note: ago(j.heartbeatAt ?? j.updatedAt, now), act: jobSel(j), rank: 160, at: j.updatedAt })
  }
  return out.sort((a, b) => a.rank - b.rank || b.at - a.at)
}

const NEED_TOP = 168
const NEED_STEP = CALM ? 92 : 70
const NEED_ROWS = CALM ? 4 : 6

function attentionView(s: HubState | null, link: string, now: number): View {
  const accent = AMBER
  if (!s) return { sig: `att|${link}`, accent, hits: [], draw: screen('Needs you', accent, (g) => message(g, link === 'down' ? 'Not connected' : 'Connecting…', [linkWord(link)])) }
  const needs = needsOf(s, now)
  const shown = needs.slice(0, needs.length > NEED_ROWS ? NEED_ROWS - 1 : NEED_ROWS)
  const p1 = needs.filter((n) => n.color === AMBER || n.color === RED).length
  const hits: Hit[] = shown.map((n, i) => ({ y0: NEED_TOP + i * NEED_STEP - 48, y1: NEED_TOP + i * NEED_STEP + 22, act: n.act }))
  const sig = JSON.stringify(['att', shown.map((n) => [n.tag, n.text, n.note]), needs.length, p1])
  const draw = screen('Needs you', accent, (g) => {
    g.textAlign = 'right'
    g.font = '600 40px "Barlow Condensed", sans-serif'
    g.fillStyle = needs.length ? accent : MUTED
    g.fillText(needs.length ? `${needs.length} WAITING${p1 ? ` · ${p1} URGENT` : ''}` : 'CLEAR', W - 40, 80)
    g.textAlign = 'left'
    if (!needs.length) return message(g, 'Nothing waiting on you', ['New inquiries, booked calls, proposals to send,', 'questions from jobs and failed runs land here.'])
    shown.forEach((n, i) => {
      const y = NEED_TOP + i * NEED_STEP
      if (i) {
        g.fillStyle = RULE
        g.fillRect(40, y - 52, W - 80, 1)
      }
      listRow(g, y, n.tag, n.color, n.text, n.note)
    })
    if (needs.length > shown.length) {
      g.fillStyle = MUTED
      g.font = '500 32px "Barlow", sans-serif'
      g.fillText(`+ ${needs.length - shown.length} more — open the Needs page`, 226, NEED_TOP + shown.length * NEED_STEP)
    }
  })
  return { sig, accent, draw, hits }
}

// ---- Projects

const PROJ_TOP = 128
const PROJ_STEP = 100
const PROJ_ROWS = CALM ? 4 : 5

function projectsView(tiles: TileView[] | null, err: string | null): View {
  const accent = STONE
  if (!tiles)
    return {
      sig: `proj|${err}`,
      accent,
      hits: [],
      draw: screen('Projects', accent, (g) => message(g, err ? 'Briefs unavailable' : 'Reading the briefs…', err ? [`The bridge’s /api/streams answered: ${err}`, 'The project milestones come from bases/*/BRIEF.md.'] : ['Milestones come from each project’s bases/*/BRIEF.md.'])),
    }
  tiles = tiles.slice(0, PROJ_ROWS)
  const hits: Hit[] = tiles.map((_, i) => ({ y0: PROJ_TOP + i * PROJ_STEP, y1: PROJ_TOP + (i + 1) * PROJ_STEP, act: { kind: 'page', page: 'projects' } }))
  const sig = JSON.stringify(tiles.map((t) => [t.id, t.working.length, t.needs.length, t.progress]))
  const draw = screen('Projects', accent, (g) => {
    tiles.forEach((t, i) => {
      const y = PROJ_TOP + i * PROJ_STEP
      const state = t.needs.length ? `${t.needs.length} NEED${t.needs.length === 1 ? 'S' : ''} YOU` : t.working.length ? `${t.working.length} WORKING` : 'IDLE'
      g.fillStyle = INK
      g.font = CALM ? '500 40px "Barlow", sans-serif' : '600 40px "Barlow Condensed", sans-serif'
      g.fillText(CALM ? t.name : t.name.toUpperCase(), 40, y + 42)
      g.textAlign = 'right'
      g.font = '600 32px "Barlow Condensed", sans-serif'
      g.fillStyle = t.needs.length ? AMBER : t.working.length ? STEEL : DIM
      g.fillText(state, W - 40, y + 42)
      const count = t.progress ? `${t.progress.done}/${t.progress.total}` : ''
      g.fillStyle = MUTED
      g.font = '500 28px "IBM Plex Mono", monospace'
      if (count) g.fillText(count, W - 40, y + 86)
      g.textAlign = 'left'
      // The brief's checklist as segments: one per milestone, ticked ones lit.
      const bx = 40
      const bw = W - 80 - 130
      if (t.progress) {
        const n = t.progress.total
        const sw = bw / n
        for (let k = 0; k < n; k++) {
          g.fillStyle = k < t.progress.done ? GREEN : '#2a2622'
          g.fillRect(bx + k * sw, y + 58, Math.max(2, sw - 3), 8)
        }
        g.fillStyle = MUTED
        g.font = '500 28px "Barlow", sans-serif'
        g.fillText(fit(g, t.progress.next ? `Next: ${t.progress.next}` : 'Every milestone ticked', bw), bx, y + 94)
      } else {
        g.fillStyle = DIM
        g.font = '500 26px "Barlow", sans-serif'
        g.fillText('No milestones in its brief yet', bx, y + 86)
      }
    })
  })
  return { sig, accent, draw, hits }
}

// ---- Work

const WORK_TOP = 178
const WORK_STEP = CALM ? 80 : 62

function workView(s: HubState | null, link: string, now: number): View {
  const accent = STEEL
  if (!s) return { sig: `work|${link}`, accent, hits: [], draw: screen('Work', accent, (g) => message(g, link === 'down' ? 'Not connected' : 'Connecting…', [linkWord(link)])) }
  const all = Object.values(s.jobs)
  const by = (a: Job, b: Job) => (a.createdAt ?? a.updatedAt) - (b.createdAt ?? b.updatedAt)
  const live = all.filter((j) => ACTIVE.has(j.state)).sort(by)
  const queued = all.filter((j) => j.state === 'queued').sort(by)
  const review = all.filter((j) => (j.state === 'completed' || j.state === 'failed') && now - j.updatedAt < DAY).sort((a, b) => b.updatedAt - a.updatedAt)
  const going = [...live, ...queued].slice(0, CALM ? 2 : 3)
  const done = review.slice(0, (CALM ? 5 : 7) - Math.max(1, going.length) - 1)
  const rows: { j: Job; y: number; act: Act }[] = []
  let y = WORK_TOP
  going.forEach((j) => {
    rows.push({ j, y, act: { kind: 'pin', id: j.id } })
    y += WORK_STEP
  })
  if (!going.length) y += WORK_STEP
  const reviewY = y + 6
  y = reviewY + 58
  done.forEach((j) => {
    rows.push({ j, y, act: jobSel(j) })
    y += WORK_STEP
  })
  const hits = rows.map((r) => ({ y0: r.y - 46, y1: r.y + 16, act: r.act }))
  const note = (j: Job) => (ACTIVE.has(j.state) ? (j.total ? `${Math.min(j.done ?? 0, j.total)}/${j.total} · ` : '') + dur(now - (j.createdAt ?? j.updatedAt)) : j.state === 'queued' ? `queued ${ago(j.createdAt ?? j.updatedAt, now)}` : ago(j.updatedAt, now))
  const sig = JSON.stringify(['work', rows.map((r) => [r.j.id, r.j.state, r.j.stale, note(r.j)]), live.length, queued.length, review.length])
  const draw = screen('Work', accent, (g) => {
    g.textAlign = 'right'
    g.font = '600 40px "Barlow Condensed", sans-serif'
    g.fillStyle = live.length ? accent : MUTED
    g.fillText(`${live.length} RUNNING · ${queued.length} QUEUED`, W - 40, 80)
    g.textAlign = 'left'
    if (!going.length) {
      g.fillStyle = MUTED
      g.font = '500 36px "Barlow", sans-serif'
      g.fillText('Nothing running — ask JARVIS for the next job', 40, WORK_TOP)
    }
    for (const r of rows) {
      const j = r.j
      const tag = j.state === 'failed' ? 'FAILED' : j.state === 'completed' ? 'DONE' : j.stale ? 'STUCK' : j.state === 'queued' ? 'QUEUED' : 'RUNNING'
      const color = j.state === 'failed' ? RED : j.state === 'completed' ? GREEN : j.stale ? AMBER : j.state === 'queued' ? MUTED : STEEL
      listRow(g, r.y, tag, color, j.title, note(j))
    }
    g.fillStyle = RULE
    g.fillRect(40, reviewY - 34, W - 80, 1)
    sectionLabel(g, reviewY, `To review · finished in the last day${review.length > done.length ? ` · ${review.length} in all` : ''}`)
    if (!done.length) {
      g.fillStyle = DIM
      g.font = '500 34px "Barlow", sans-serif'
      g.fillText('Nothing finished in the last day', 40, reviewY + 58)
    }
  })
  return { sig, accent, draw, hits }
}

// ---- Business

const BIZ_TOP = 170
const BIZ_STEP = CALM ? 84 : 60

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`

/** Payments the kit reported (closing.mjs writes "<name> paid $X" to the activity log); only as far back as the log goes. */
function paymentsOf(s: HubState) {
  const paid = s.activity.map((a) => a.title.match(/ paid \$([\d,.]+)$/)).filter((m): m is RegExpMatchArray => m !== null)
  return { n: paid.length, total: paid.reduce((t, m) => t + Number(m[1].replace(/,/g, '')), 0) }
}

function businessView(s: HubState | null, link: string, now: number): View {
  const accent = SAGE
  if (!s) return { sig: `biz|${link}`, accent, hits: [], draw: screen('Business', accent, (g) => message(g, link === 'down' ? 'Not connected' : 'Connecting…', [linkWord(link)])) }
  const items = Object.values(s.items).filter((i) => OPEN.has(i.state))
  const newest = (re: RegExp) => items.filter((i) => re.test(i.id)).sort((a, b) => b.updatedAt - a.updatedAt)
  const inq = newest(/^sites:lead:/)
  const booked = newest(/^sites:booking:/).filter((i) => !/^Call cancelled/.test(i.title))
  const proposals = newest(/^leads:(agreement|interested|close):/)
  const toSend = proposals.filter((i) => i.id.startsWith('leads:agreement:')).length
  const a = s.projects.automaton
  const sites = a?.sites ?? null
  const stage = (id: string) => sites?.filter((x) => x.stage === id).length ?? 0
  const toReview = sites?.filter((x) => x.stage === 'needs_review').sort((x, y) => y.updatedAt - x.updatedAt) ?? []
  const leads = a?.leads ?? null
  const topStages = leads
    ? Object.entries(leads.byStage)
        .filter(([, n]) => n > 0)
        .sort((x, y) => y[1] - x[1])
        .slice(0, 2)
        .map(([k, n]) => `${n} ${k.replace(/_/g, ' ')}`)
    : []
  const pay = paymentsOf(s)
  const out = s.projects.outreach
  const outTop = (out?.queue ?? []).map((id) => s.items[id]).find((i) => i && OPEN.has(i.state))
  const spent = s.expenses?.month
  const lab = s.projects.finance?.data?.masterHub
  const strategies = lab?.strategies ?? []
  const trades = strategies.reduce((t, x) => t + x.trades, 0)
  const lines: { state: string; label: string; value: string; act: Act }[] = [
    {
      state: inq.length ? 'warn' : 'ok',
      label: 'Inquiries',
      value: inq.length ? `${inq.length} new · ${inq[0].title.replace(/^New lead on [^:]+: /, '')}, ${ago(inq[0].updatedAt, now)}` : 'none waiting for a reply',
      act: inq.length ? itemSel(inq[0]) : { kind: 'page', page: 'needs' },
    },
    { state: booked.length ? 'live' : 'off', label: 'Calls', value: booked.length ? `${booked.length} booked · ${booked[0].title.replace(/^Call (booked|moved): /, '')}` : 'none booked', act: booked.length ? itemSel(booked[0]) : { kind: 'page', page: 'needs' } },
    {
      state: toSend ? 'warn' : proposals.length ? 'live' : 'off',
      label: 'Proposals',
      value: proposals.length ? `${toSend} to send · ${proposals.length - toSend} interested` : 'none open',
      act: proposals.length ? itemSel(proposals[0]) : { kind: 'page', page: 'automaton' },
    },
    {
      // Miami outreach: who needs a decision, who replied, meetings, and what's overdue. Sending stays off.
      state: !out?.ok ? 'off' : out.overdue || out.replies ? 'warn' : out.decide ? 'live' : 'ok',
      label: 'Outreach',
      value: !out?.ok
        ? `unavailable — ${out?.error ?? 'not read yet'}`
        : [
            out.overdue ? `${out.overdue} overdue` : '',
            out.replies ? `${out.replies} replied` : '',
            out.decide ? `${out.decide} to approve` : '',
            out.stages?.meeting ? `${out.stages.meeting} meeting` : '',
            out.history?.wins ? `${out.history.wins} won` : '',
            `${out.history?.sends ?? 0} sent`,
          ]
            .filter(Boolean)
            .join(' · ') + (out.liveSending ? '' : ' (sending off)'),
      act: outTop ? itemSel(outTop) : out?.desk ? { kind: 'url', url: `${BRIDGE_HTTP_URL}${out.desk}` } : { kind: 'page', page: 'needs' },
    },
    {
      state: sites ? (toReview.length ? 'warn' : 'ok') : 'off',
      label: 'Sites',
      value: sites ? `${stage('deployed')} live · ${stage('client_ready')} ready · ${toReview.length} to review` : `unavailable — ${a?.sitesError ?? 'not read yet'}`,
      act: toReview[0]?.previewUrl ? { kind: 'url', url: toReview[0].previewUrl } : { kind: 'page', page: 'automaton' },
    },
    { state: leads ? 'ok' : 'off', label: 'Leads', value: leads ? [`${leads.total}`, ...topStages].join(' · ') : `unavailable — ${a?.leadsError ?? 'not read yet'}`, act: { kind: 'page', page: 'automaton' } },
    {
      state: pay.n ? 'ok' : 'off',
      label: 'Revenue',
      value: pay.n ? `${money(pay.total)} paid (${pay.n} in recent log) · no invoices` : 'no payment yet · no invoice feed',
      act: { kind: 'page', page: 'automaton' },
    },
    { state: spent ? 'ok' : 'off', label: 'Spent', value: spent ? `${money(spent.total)} this month` : 'expense ledger not loaded', act: { kind: 'page', page: 'finance' } },
    {
      state: strategies.length ? 'live' : 'off',
      label: 'Paper',
      value: strategies.length ? `${strategies.length} strategies · ${trades} trades, no real money` : lab?.error ?? lab?.equityError ?? 'strategy lab not read yet',
      act: { kind: 'page', page: 'finance' },
    },
  ]
  // Desk A: the five that need the most attention, more on the Automaton and Finance pages.
  if (CALM) lines.splice(5)
  const hits = lines.map((l, i) => ({ y0: BIZ_TOP + i * BIZ_STEP - 44, y1: BIZ_TOP + i * BIZ_STEP + 16, act: l.act }))
  const draw = screen('Business', accent, (g) => {
    lines.forEach((l, i) => row(g, BIZ_TOP + i * BIZ_STEP, l.state, l.label, l.value))
  })
  return { sig: JSON.stringify(['biz', lines.map((l) => [l.state, l.value])]), accent, draw, hits }
}

// ---------------------------------------------------------------- the four screens

function useTiles(on: boolean): { tiles: TileView[] | null; err: string | null } {
  const jobs = useHub((s) => s.state?.jobs)
  const items = useHub((s) => s.state?.items)
  const sessions = useHub((s) => s.code.sessions)
  const streams = useStreams((s) => s.data?.streams)
  const err = useStreams((s) => s.err)
  return useMemo(() => ({ tiles: on && streams ? buildMission({ jobs, items, sessions, streams }) : null, err }), [on, jobs, items, sessions, streams, err])
}

/** Keeps the project briefs fresh for the Projects screen. */
function StreamsFeed() {
  useStreamsLive()
  return null
}

function DeskScreen({ index, mount, width, bezel }: { index: number; mount: THREE.Object3D; width: number; bezel: number }) {
  const slot = useStation((s) => s.screenSlots[index])
  const pinned = useStation((s) => s.pins[index] !== null)
  const hub = useHub((s) => s.state)
  const link = useHub((s) => s.link)
  const term = useHub((s) => s.term)
  const role = ROLE[index]
  const job = slot?.job ? hub?.jobs[slot.job.id] : undefined
  const running = job ? ACTIVE.has(job.state) : role === 'work'
  const now = useNow(running ? 1000 : 15000)
  const { tiles, err } = useTiles(role === 'projects')
  const ctx = useMemo<Ctx>(() => ({ now, term, state: hub, pinned }), [now, term, hub, pinned])
  const view = useMemo(() => {
    if (job) return { kind: 'job' as const, ...jobView(job, ctx) }
    const v = role === 'attention' ? attentionView(hub, link, now) : role === 'work' ? workView(hub, link, now) : role === 'projects' ? projectsView(tiles, err) : businessView(hub, link, now)
    return { kind: 'list' as const, ...v }
  }, [job, ctx, role, hub, link, now, tiles, err])
  useEffect(() => {
    HITS[index] = view.kind === 'list' ? view.hits : []
  }, [index, view])
  const img = useImage(view.kind === 'job' ? view.urls : [])
  const sig = view.kind === 'job' ? JSON.stringify({ ...view.v, sig: img?.src ?? '' }) : view.sig
  const draw = view.kind === 'job' ? drawJob(view.v, img) : view.draw
  const tex = useCanvasTex(W, H, draw, [sig])
  return <Monitor mount={mount} tex={tex} slotKey={slot?.key ?? ''} accent={view.kind === 'job' ? view.v.accent : view.accent} pinned={pinned} width={width} bezel={bezel} />
}

/** The console's four monitors, by mount (mon_0..3). */
export function DeskScreens({ mounts, width = SCREEN_W, bezel = 0.03 }: { mounts: (THREE.Object3D | undefined | null)[]; width?: number; bezel?: number }) {
  return (
    <>
      <ScreenDriver />
      <StreamsFeed />
      {mounts.map((m, i) => m && <DeskScreen key={i} index={i} mount={m} width={width} bezel={bezel} />)}
    </>
  )
}
