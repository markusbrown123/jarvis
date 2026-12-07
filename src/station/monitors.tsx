import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'
import { BRIDGE_HTTP_URL } from '../config'
import { isBlocked } from '../lib/blocked'
import { ago } from '../hub/format'
import { useHub } from '../hub/client'
import type { HubState, Item, Job, TermLine } from '../hub/types'
import { reactorState, useCanvasTex } from './shared'
import { PROJECT_PADS, ZONE, ZONES, zoneOfProject } from './layout'
import type { StationModel } from './model'
import { SCREENS, useStation, type ScreenSlot } from './stationStore'

/**
 * The desk's four monitors show what's being worked on. Each one is a job (title,
 * project, stage, progress, last output, elapsed time, done or failed), or when
 * fewer than four are going, the next Needs step and the calm status screens.
 * They re-assign as jobs start and finish, with a short power-flicker; click
 * one to pin its job there, double-click for the job's detail. Everything is
 * read from the same hub state as job_list and hub_overview — nothing is
 * invented: a figure that isn't known isn't drawn.
 */

// Drawn at 1024 across for crisp type; a little wider than the mounts were
// made for (as wide as the arc allows without the outer pair touching) and
// raised to match, so it reads from the chair.
const W = 1024
const H = 640
const SCREEN_W = 1.08
const RAISE = 0.08

type Draw = (g: CanvasRenderingContext2D) => void

/**
 * Frame, header and the right colours; the body is the monitor's own. Solid:
 * even a little see-through let the room behind show among the words.
 */
function screen(title: string, accent: string, body: Draw, size = 58): Draw {
  return (g) => {
    const bg = g.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#08192a')
    bg.addColorStop(1, '#030b14')
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    g.strokeStyle = accent
    g.globalAlpha = 0.85
    g.lineWidth = 5
    g.strokeRect(4, 4, W - 8, H - 8)
    g.globalAlpha = 1
    g.fillStyle = accent
    g.font = `600 ${size}px "Barlow Condensed", sans-serif`
    g.textBaseline = 'alphabetic'
    g.fillText(title.toUpperCase().split('').join(String.fromCharCode(8202)), 40, 80)
    g.fillRect(40, 100, W - 80, 3)
    body(g)
  }
}

const DOT: Record<string, string> = { ok: '#4ade80', live: '#a9d8ff', warn: '#f5a524', error: '#ef4444', bad: '#ef4444', off: '#5b5874' }
const MUTED = '#8a93ad'

/** Text cut to a width, with an ellipsis if it had to be. */
function fit(g: CanvasRenderingContext2D, text: string, width: number) {
  let v = text
  while (v.length > 3 && g.measureText(v).width > width) v = v.slice(0, -2)
  return v === text ? v : `${v}…`
}

/** Words broken into at most `max` lines of `width`; the last is cut with an ellipsis if there's more. */
function wrap(g: CanvasRenderingContext2D, text: string, width: number, max: number) {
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
  g.arc(56, y - 14, 13, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#c9d6e8'
  g.font = '500 44px "Barlow", sans-serif'
  const x = 400
  g.fillText(fit(g, label, x - 110), 86, y)
  g.fillStyle = state === 'off' ? MUTED : '#eef4ff'
  g.font = '500 38px "IBM Plex Mono", monospace'
  g.fillText(fit(g, value, W - x - 40), x, y)
}

// ---------------------------------------------------------------- the monitor itself

/**
 * A screen hung on one of the console's mounts (mon_N in the model), facing
 * the chair. Each is a screen you can go into (SCREENS in the store): point
 * at it and its frame lights; click and the camera flies in (camera.tsx). A
 * screen showing a job is the exception: a click pins that job to it and a
 * double-click opens the job's detail; walking, E still takes you in.
 * When what it shows changes it flickers and a scan line wipes down it.
 */
function Monitor({ mount, tex, slotKey, accent, pinned }: { mount: THREE.Object3D; tex: THREE.Texture; slotKey: string; accent: string; pinned: boolean }) {
  // Writes depth so depth of field knows the screen is here, not the room behind it.
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }), [tex])
  const casing = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0a1119', metalness: 0.6, roughness: 0.45 }), [])
  const frame = useMemo(() => new THREE.MeshBasicMaterial({ color: '#8cdcff', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), [])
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
    frame.opacity += ((hot ? 0.35 : pinned ? 0.16 : 0) - frame.opacity) * Math.min(1, dt * 10)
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
          if (!job) return st.enterScreen(index)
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
        <boxGeometry args={[SCREEN_W + 0.03, sh + 0.03, 0.022]} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------- what goes on which screen

const GONE_FAILED = 30 * 60000
const GONE_DONE = 10 * 60000
const ACTIVE = new Set<Job['state']>(['running', 'retrying', 'cancel_requested'])

const projectLabel = (project: string) => PROJECT_PADS.find((p) => p.id === project)?.label ?? ZONES.find((z) => z.id === project)?.label ?? (project ? project[0].toUpperCase() + project.slice(1) : 'Jarvis')
const projectColor = (project: string) => PROJECT_PADS.find((p) => p.id === project)?.color ?? ZONE[zoneOfProject(project)].color
const jobZone = (j: Job) => (j.source === 'roblox' ? 'roblox' : zoneOfProject(j.project))
const nextNeed = (s: HubState | null): Item | null => {
  const id = s?.need?.id
  const it = id ? s?.items[id] : null
  return it && (it.state === 'open' || it.state === 'in_progress') ? it : null
}

/** Jobs worth a screen, most alive first, and what fills the screens left over. */
function candidates(s: HubState | null, now: number) {
  const all = Object.values(s?.jobs ?? {})
  const by = (a: Job, b: Job) => (a.createdAt ?? a.updatedAt) - (b.createdAt ?? b.updatedAt)
  const newest = (a: Job, b: Job) => b.updatedAt - a.updatedAt
  const jobs = [
    ...all.filter((j) => ACTIVE.has(j.state)).sort(by),
    ...all.filter((j) => j.state === 'needs_markus').sort(newest),
    ...all.filter((j) => j.state === 'failed' && now - j.updatedAt < GONE_FAILED).sort(newest),
    ...all.filter((j) => j.state === 'completed' && now - j.updatedAt < GONE_DONE).sort(newest),
  ].map((j) => `job:${j.id}`)
  const queued = all.filter((j) => j.state === 'queued').sort(by)[0]
  const fallbacks = [nextNeed(s) ? 'need' : '', 'business', 'systems', queued ? `job:${queued.id}` : '', 'work', 'zones'].filter(Boolean)
  return { jobs, fallbacks }
}

/**
 * Four screens' contents. Pinned jobs hold their screen; a job already on a
 * screen stays where it is; new jobs take the free ones; calm screens fill what
 * is left, staying put when they can.
 */
function placeSlots(prev: string[], pins: (string | null)[], jobs: string[], fallbacks: string[]) {
  const out: (string | null)[] = [0, 1, 2, 3].map((i) => (pins[i] ? `job:${pins[i]}` : null))
  const taken = new Set(out.filter((k): k is string => k !== null))
  const free = [0, 1, 2, 3].filter((i) => out[i] === null)
  const want = jobs.filter((k) => !taken.has(k)).slice(0, free.length)
  for (const i of free) {
    if (want.includes(prev[i])) {
      out[i] = prev[i]
      taken.add(prev[i])
    }
  }
  for (const k of want) {
    if (taken.has(k)) continue
    const i = free.find((x) => out[x] === null)
    if (i === undefined) break
    out[i] = k
    taken.add(k)
  }
  const left = free.filter((i) => out[i] === null)
  const fill = fallbacks.filter((k) => !taken.has(k)).slice(0, left.length)
  for (const i of left) {
    if (fill.includes(prev[i])) {
      out[i] = prev[i]
      fill.splice(fill.indexOf(prev[i]), 1)
    }
  }
  for (const i of left) if (out[i] === null) out[i] = fill.shift() ?? 'systems'
  return out as string[]
}

const CALM: Record<string, { name: string; page: ScreenSlot['page']; what: string }> = {
  systems: SCREENS[3],
  work: SCREENS[1],
  zones: SCREENS[2],
  business: SCREENS[0],
  need: { name: 'Needs Markus', page: 'needs', what: 'the next step waiting on you' },
}

function describeSlot(key: string, s: HubState | null): ScreenSlot {
  const j = key.startsWith('job:') ? s?.jobs[key.slice(4)] : undefined
  if (j) {
    const title = j.title.length > 64 ? `${j.title.slice(0, 63)}…` : j.title
    return { key, name: projectLabel(j.project), page: 'jobs', what: title, hint: 'click pins it here · double-click opens its detail', job: { id: j.id, zone: jobZone(j) } }
  }
  const c = CALM[key] ?? CALM.systems
  return { key, name: c.name, page: c.page, what: c.what, hint: 'click to use it', job: null }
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

/** Keeps the four screens' assignment up to date with the live jobs. */
function ScreenDriver() {
  const hub = useHub((s) => s.state)
  const pins = useStation((s) => s.pins)
  const now = useNow(15000)
  useEffect(() => {
    const st = useStation.getState()
    // A pin on a job that's gone lets go.
    const held = pins.map((p) => (p && hub?.jobs[p] ? p : null))
    if (hub && held.some((p, i) => p !== pins[i])) return void useStation.setState({ pins: held })
    const c = candidates(hub, now)
    const slots = placeSlots(
      st.screenSlots.map((x) => x.key),
      held,
      c.jobs,
      c.fallbacks,
    ).map((k) => describeSlot(k, hub))
    if (JSON.stringify(slots) !== JSON.stringify(st.screenSlots)) st.setScreenSlots(slots)
  }, [hub, pins, now])
  return null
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
const fileUrl = (p: string) => (isBlocked(p) ? '' : `${BRIDGE_HTTP_URL}/file?path=${encodeURIComponent(p)}`)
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
  const accent = failed ? '#ef4444' : done ? '#4ade80' : j.state === 'needs_markus' || j.stale ? '#f5a524' : projectColor(j.project)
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
    g.fillStyle = '#f5a524'
    g.beginPath()
    g.arc(52, y + 34 + i * 40 - 10, 8, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#eef4ff'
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
    g.fillStyle = '#5b5874'
    g.fillText('nothing reported yet', 40, y + 38)
  }
  shown.forEach((l, i) => {
    g.fillStyle = l.tone === 'error' ? '#f08a8a' : l.tone === 'tool' ? MUTED : '#dbe7f5'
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
      g.fillStyle = '#8cdcff'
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
    g.fillStyle = '#eef4ff'
    g.font = '500 40px "Barlow", sans-serif'
    const title = wrap(g, v.title, colW, 2)
    title.forEach((t, i) => g.fillText(t, 40, 158 + i * 46))
    let y = 158 + (title.length - 1) * 46 + 46
    // Stage.
    g.fillStyle = DOT[v.stageTone] ?? DOT.off
    g.beginPath()
    g.arc(52, y - 10, 9, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = v.stageTone === 'error' ? '#f08a8a' : '#c9d6e8'
    g.font = '500 28px "IBM Plex Mono", monospace'
    g.fillText(fit(g, v.stage || '—', colW - 40), 76, y)
    // Progress: as reported, or a hunting bar when the job gives no count.
    y += 30
    g.fillStyle = '#10243a'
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
    g.fillStyle = '#c9d6e8'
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
      g.fillStyle = '#050d17'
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
        g.fillStyle = '#5b5874'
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
      g.fillStyle = 'rgba(3, 11, 20, 0.78)'
      g.fillRect(x, 330, w, 26)
      g.fillStyle = '#c9d6e8'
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

// ---------------------------------------------------------------- the other screens

function needView(s: HubState | null, item: Item, model: StationModel | null) {
  const batch = item.id.startsWith('leads:call:') ? openBatch(s) : null
  const waiting = s?.need?.waiting ?? model?.items.length ?? 0
  const sig = JSON.stringify([item.id, item.title, item.why, item.priority, item.estimate, waiting, batch])
  const accent = '#f5a524'
  const draw = screen('Needs Markus', accent, (g) => {
    g.textAlign = 'right'
    g.font = '600 40px "Barlow Condensed", sans-serif'
    g.fillStyle = accent
    g.fillText(`${item.priority} · ${waiting} WAITING`, W - 40, 80)
    g.textAlign = 'left'
    g.fillStyle = '#eef4ff'
    g.font = '600 50px "Barlow", sans-serif'
    const title = wrap(g, item.title, W - 80, 2)
    title.forEach((t, i) => g.fillText(t, 40, 164 + i * 56))
    let y = 164 + title.length * 56 + 8
    if (item.why) {
      g.fillStyle = '#f3e3c8'
      g.font = '500 34px "Barlow", sans-serif'
      const lines = wrap(g, item.why, W - 80, batch ? 2 : 4)
      lines.forEach((t, i) => g.fillText(t, 40, y + i * 44))
      y += lines.length * 44 + 8
    }
    if (batch) drawBatch(g, batch, Math.max(y + 36, 430))
    else if (item.estimate) {
      g.fillStyle = MUTED
      g.font = '500 28px "IBM Plex Mono", monospace'
      g.fillText(fit(g, `about ${item.estimate}`, W - 80), 40, 600)
    }
  }, 46)
  return { sig, draw, accent }
}

/** The call batch as the lead engine's Needs items show it: open and ready, held until testing is done, or none. */
function callsLine(s: HubState | null): [string, string] {
  const need = s?.need
  if (!s || !need) return ['off', 'reading…']
  const open = Object.values(s.items).filter((i) => i.id.startsWith('leads:call:') && (i.state === 'open' || i.state === 'in_progress')).length
  if (need.testingFinished && open) return ['warn', `${open} to call`]
  if (need.held.calls) return ['off', `${need.held.calls} held until testing is done`]
  return ['off', 'none queued']
}

const PHASE_WORD: Record<string, string> = { offline: 'offline', boot: 'starting', dormant: 'standing by', waking: 'listening', listening: 'listening', thinking: 'thinking', tooling: 'working', speaking: 'speaking' }

function calmView(key: string, model: StationModel | null, phase: string, spent: number | undefined, calls: [string, string]) {
  if (key === 'work') {
    const jobs = model?.jobs
    const items = model?.items
    const live = jobs ? [...jobs.waiting, ...jobs.running, ...jobs.queued] : []
    const sig = `${live.map((j) => `${j.id}:${j.state}:${j.stale}`).join('|')}|${items?.map((i) => i.id).join('|')}`
    const accent = '#a5b4fc'
    return {
      sig,
      accent,
      draw: screen('Work', accent, (g) => {
        g.fillStyle = '#eef4ff'
        g.font = '600 64px "Barlow Condensed", sans-serif'
        g.fillText(jobs ? `${jobs.running.length} RUNNING · ${jobs.queued.length} QUEUED` : 'CONNECTING…', 40, 180)
        live.slice(0, 2).forEach((j, i) => row(g, 262 + i * 80, j.stale ? 'warn' : j.state === 'needs_markus' ? 'warn' : j.state === 'queued' ? 'off' : 'live', j.stale ? 'no heartbeat' : j.state.replace('_', ' '), j.title))
        g.fillStyle = items?.length ? '#f5a524' : MUTED
        g.font = '600 54px "Barlow Condensed", sans-serif'
        g.fillText(items?.length ? `${items.length} WAITING ON YOU` : 'NOTHING WAITING ON YOU', 40, 500)
        if (items?.length) {
          g.fillStyle = '#f3e3c8'
          g.font = '500 40px "Barlow", sans-serif'
          g.fillText(fit(g, items[0].title, W - 80), 40, 572)
        }
      }),
    }
  }
  if (key === 'zones') {
    const zones = model?.zones
    const sig = ZONES.map((z) => `${zones?.[z.id].state}:${zones?.[z.id].headline}`).join('|')
    const accent = '#c4b5fd'
    return {
      sig,
      accent,
      draw: screen('Zones', accent, (g) => {
        ZONES.forEach((z, i) => {
          const zm = zones?.[z.id]
          const state = !zm ? 'off' : zm.state === 'error' ? 'error' : zm.state === 'attention' ? 'warn' : zm.state === 'active' ? 'live' : zm.state === 'idle' ? 'ok' : 'off'
          row(g, 174 + i * 80, state, z.label, zm?.headline ?? 'reading…')
        })
      }),
    }
  }
  if (key === 'business') {
    const allowance = model?.caps.find((c) => c.id === 'allowance')
    const stage = (id: string) => model?.stages.find((x) => x.id === id)?.count ?? 0
    const lines: [string, string, string][] = model
      ? [
          [model.site.ok === null ? 'off' : model.site.ok ? 'ok' : 'error', 'automaton.llc', model.site.detail],
          [model.stagesReason ? 'off' : 'ok', 'Client sites', model.stagesReason ? `unavailable — ${model.stagesReason}` : `${stage('deployed')} deployed · ${stage('client_ready')} client ready · ${stage('needs_review')} to review`],
          [model.leads.total === null ? 'off' : 'ok', 'Leads', model.leads.total === null ? `unavailable — ${model.leads.reason ?? 'no access'}` : `${model.leads.total}`],
          [calls[0], 'Calls', calls[1]],
          [spent === undefined ? 'off' : 'ok', 'Spent', spent === undefined ? 'ledger not loaded' : `$${spent.toFixed(2)} this month`],
          [allowance?.state ?? 'off', 'Claude 5h', allowance?.detail ?? 'unavailable'],
        ]
      : []
    const accent = '#5eead4'
    return {
      sig: lines.map((l) => l.join(':')).join('|'),
      accent,
      draw: screen('Business', accent, (g) => {
        lines.forEach((l, i) => row(g, 174 + i * 72, l[0], l[1], l[2]))
        if (!lines.length) row(g, 174, 'off', 'Status', 'reading…')
        g.fillStyle = MUTED
        g.font = '400 28px "IBM Plex Mono", monospace'
        g.fillText('No broker connected — no positions or P&L', 40, 614)
      }),
    }
  }
  const caps = model?.caps
  const accent = '#7cc8ff'
  return {
    sig: `${phase}|${caps?.map((c) => `${c.state}:${c.detail}`).join('|')}`,
    accent,
    draw: screen('Jarvis · systems', accent, (g) => {
      g.fillStyle = reactorState().color.getStyle()
      g.font = '600 76px "Barlow Condensed", sans-serif'
      g.fillText((PHASE_WORD[phase] ?? phase).toUpperCase(), 40, 186)
      ;(caps ?? []).slice(0, 5).forEach((c, i) => row(g, 270 + i * 84, c.state, c.label, c.detail))
      if (!caps) row(g, 270, 'off', 'Status', 'reading…')
    }),
  }
}

// ---------------------------------------------------------------- the four screens

function DeskScreen({ index, mount }: { index: number; mount: THREE.Object3D }) {
  const slot = useStation((s) => s.screenSlots[index])
  const pinned = useStation((s) => s.pins[index] !== null)
  const model = useStation((s) => s.model)
  const hub = useHub((s) => s.state)
  const term = useHub((s) => s.term)
  const phase = useStore((s) => s.phase)
  const job = slot?.job ? hub?.jobs[slot.job.id] : undefined
  const running = job ? ACTIVE.has(job.state) : false
  const now = useNow(running ? 1000 : 15000)
  const ctx = useMemo<Ctx>(() => ({ now, term, state: hub, pinned }), [now, term, hub, pinned])
  const view = useMemo(() => {
    if (job) return { kind: 'job' as const, ...jobView(job, ctx) }
    if (slot?.key === 'need') {
      const item = nextNeed(hub)
      if (item) return { kind: 'need' as const, ...needView(hub, item, model) }
    }
    return { kind: 'calm' as const, ...calmView(slot?.key ?? 'systems', model, phase, hub?.expenses?.month.total, callsLine(hub)) }
  }, [job, ctx, slot?.key, hub, model, phase])
  const img = useImage(view.kind === 'job' ? view.urls : [])
  const sig = view.kind === 'job' ? JSON.stringify({ ...view.v, sig: img?.src ?? '' }) : view.sig
  const draw = view.kind === 'job' ? drawJob(view.v, img) : view.draw
  const tex = useCanvasTex(W, H, draw, [sig])
  return <Monitor mount={mount} tex={tex} slotKey={slot?.key ?? ''} accent={view.kind === 'job' ? view.v.accent : view.accent} pinned={pinned} />
}

/** The console's four monitors, by mount (mon_0..3). */
export function DeskScreens({ mounts }: { mounts: (THREE.Object3D | undefined | null)[] }) {
  return (
    <>
      <ScreenDriver />
      {mounts.map((m, i) => m && <DeskScreen key={i} index={i} mount={m} />)}
    </>
  )
}
