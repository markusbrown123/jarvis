import { create } from 'zustand'
import { BRIDGE_HTTP_URL } from '../config'
import type { HubState, TermLine } from './types'

/**
 * The live connection to the command center.
 *
 * One EventSource on /api/stream: the bridge pushes the whole state on every
 * change (it is small, and a full snapshot can never drift the way patches
 * can). The browser reconnects on its own; while it is down the dashboard says
 * so and keeps showing the last state it had, marked as stale.
 */

export type Link = 'connecting' | 'live' | 'down'

export type View = 'station' | 'overview' | 'projects' | 'roblox' | 'finance' | 'automaton' | 'needs' | 'jobs' | 'terminal' | 'activity' | 'settings'

export type Graphics = 'low' | 'high' | 'ultra'

type Prefs = {
  view: View
  navCollapsed: boolean
  needsCollapsed: boolean
  immersive: boolean
  reducedMotion: boolean
  /** A few bong hits in a few minutes bring on a gentle high in the station for half a minute (station/high.ts); off here turns all of it off. */
  highEffect: boolean
  lowPower: boolean
  selectedGame: string | null
  selectedSite: string | null
  sitePreviewMode: 'desktop' | 'mobile'
  chartSymbol: string | null
  graphics: Graphics
  autoStart: boolean
  /** Say important things out loud when they land (hub/announce.ts). */
  announce: boolean
  /** A short chime (and one reactor pulse) when something needs Markus (hub/attention.ts). */
  attentionChime: boolean
  /** How loud that chime is, 0..1. */
  chimeVolume: number
  /** The living backdrop behind the dashboard pages (backdrop/Backdrop.tsx). */
  backdrop: boolean
  /** Set once the chime has been turned down to silent at Markus's request (loadPrefs), so the slider still works after. */
  chimeSilenced?: boolean
  /** What the voice view shows: the burst (scene/BurstView.tsx) or the crystal core. */
  voiceVisual: 'burst' | 'core'
  /** Roblox is paused: its page, tasks and zone stay hidden (and the bridge leaves them out) until this is on. */
  showRoblox: boolean
  layoutVersion: number
}

const PREFS_KEY = 'jarvis.dashboard'
/** A phone or tablet (JARVIS over Tailscale): a touch screen, no mouse. */
export const TOUCH = window.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false
const DEFAULT_PREFS: Prefs = {
  view: 'overview',
  navCollapsed: false,
  needsCollapsed: false,
  immersive: false,
  reducedMotion: false,
  highEffect: true,
  lowPower: false,
  selectedGame: null,
  selectedSite: null,
  sitePreviewMode: 'desktop',
  chartSymbol: null,
  // A phone has a fraction of the Mac's GPU and memory, and Safari drops a
  // page that asks for too much: it starts light (switch up in the station).
  graphics: TOUCH ? 'low' : 'ultra',
  autoStart: true,
  announce: true,
  attentionChime: false,
  chimeVolume: 0.6,
  // A full-screen shader behind the pages: not on a phone's GPU.
  backdrop: !TOUCH,
  voiceVisual: 'burst',
  showRoblox: false,
  layoutVersion: 2,
}

function loadPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}')
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const prefs = { ...DEFAULT_PREFS, reducedMotion: prefersReduced, ...saved, immersive: false }
    // The station arrived after people had a saved view; open there once.
    // Not on a phone: there he's mostly for talking, and the overview is quick.
    if ((saved.layoutVersion ?? 1) < 2) Object.assign(prefs, { view: TOUCH ? 'overview' : 'station', layoutVersion: 2 })
    // On the Mac every launch opens with the station's flight in (unless
    // auto-start is off, which brings back the start screen and the last view).
    if (!TOUCH && prefs.autoStart) prefs.view = 'station'
    // Markus asked for the attention chime to be silent (2026-12-08). Its volume goes to 0 once; the reactor pulse stays.
    if (!saved.chimeSilenced) Object.assign(prefs, { chimeVolume: 0, chimeSilenced: true })
    if (!prefs.showRoblox && prefs.view === 'roblox') prefs.view = 'overview'
    return prefs
  } catch {
    return DEFAULT_PREFS
  }
}

/** The desk's Claude Code terminal (bridge/hub/code.mjs). */
export type CodeLine = { n: number; kind: 'you' | 'text' | 'tool' | 'out' | 'error' | 'note'; text: string; at: number }
export type CodeSession = {
  id: string
  project: string
  cwd: string
  title: string
  state: 'working' | 'approval' | 'ready' | 'queued'
  /** Place in the line for a free slot while state is 'queued' (bridge/hub/queue.mjs). */
  queuePosition?: number | null
  approval: { id: string; tool: string; detail: string } | null
  cost: number
  createdAt: number
  updatedAt: number
  lines: CodeLine[]
}

/** An idea on the desk's board (bridge/hub/ideas.mjs). */
export type Idea = {
  id: string
  title: string
  text: string
  notes: string
  project: string
  state: 'new' | 'developing' | 'building' | 'done' | 'parked'
  source: string
  createdAt: number
  updatedAt: number
}

type HubStore = {
  state: HubState | null
  ideas: Idea[]
  term: TermLine[]
  /** Claude Code at the desk: whether it can change things by itself, and its sessions, newest first. */
  code: { writes: boolean; sessions: CodeSession[] }
  link: Link
  lastUpdate: number
  prefs: Prefs
  paletteOpen: boolean
  toast: string | null
  setPrefs: (p: Partial<Prefs>) => void
  go: (v: View) => void
  setPalette: (open: boolean) => void
  say: (msg: string | null, ms?: number) => void
}

export const useHub = create<HubStore>((set, get) => ({
  state: null,
  term: [],
  code: { writes: false, sessions: [] },
  ideas: [],
  link: 'connecting',
  lastUpdate: 0,
  prefs: loadPrefs(),
  paletteOpen: false,
  toast: null,
  setPrefs: (p) => {
    const prefs = { ...get().prefs, ...p }
    if (!prefs.showRoblox && prefs.view === 'roblox') prefs.view = 'overview'
    try {
      const { immersive: _i, ...persist } = prefs
      localStorage.setItem(PREFS_KEY, JSON.stringify(persist))
    } catch {
      /* preferences are per-browser conveniences */
    }
    const roblox = prefs.showRoblox !== get().prefs.showRoblox
    set({ prefs })
    // The bridge leaves Roblox out of the stream unless the page asks for it when it connects.
    if (roblox && source) window.location.reload()
  },
  go: (view) => get().setPrefs({ view, immersive: false }),
  setPalette: (paletteOpen) => set({ paletteOpen }),
  say: (toast, ms = 4000) => {
    set({ toast })
    if (toast) setTimeout(() => get().toast === toast && set({ toast: null }), ms)
  },
}))

let source: EventSource | null = null

/** A bridge that sends a beat every 15 s and has said nothing for this long is stalled, not quiet. */
const STREAM_STALE_MS = 50000
const REDIAL_MS = [1000, 2000, 4000, 8000, 15000]
let lastEvent = 0
let beating = false
let redials = 0
let redialTimer = 0

export function connectHub() {
  if (source) return
  openStream()
  watchStream()
  trackPresence()
}

/** Dial the bridge's stream again on a backoff, for the cases where the browser has given up on its own. */
function redialLater() {
  clearTimeout(redialTimer)
  redialTimer = window.setTimeout(openStream, REDIAL_MS[Math.min(redials++, REDIAL_MS.length - 1)])
}

/**
 * The dashboard never stays "offline": a dropped stream is redialled by the
 * browser or, when it gives up, here; a stalled one (no beat for a while, as
 * after the Mac sleeps or the network changes) is cut and redialled; and the
 * tab coming back or the network returning dials at once.
 */
function watchStream() {
  const now = () => {
    redials = 0
    openStream()
  }
  setInterval(() => {
    if (!beating || Date.now() - lastEvent < STREAM_STALE_MS) return
    useHub.setState({ link: 'down' })
    openStream()
  }, 5000)
  window.addEventListener('online', now)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (useHub.getState().link !== 'live' || Date.now() - lastEvent > STREAM_STALE_MS / 2)) now()
    if (document.visibilityState === 'visible' && pendingFrame !== null) {
      clearTimeout(applyTimer)
      applyTimer = 0
      applyState(pendingFrame)
    }
  })
}

/**
 * The bridge pushes the whole state; parsing it and redrawing every page on
 * each push is the page's biggest steady cost while jobs run. Frames that land
 * close together are folded into the newest (about five a second at most; one
 * every few seconds while the tab is hidden), and a frame that is replaced
 * before it is applied is never parsed.
 */
let pendingFrame: string | null = null
let applyTimer = 0
let lastApply = 0
function applyState(frame: string) {
  pendingFrame = frame
  if (applyTimer) return
  const gap = document.visibilityState === 'hidden' ? 3000 : 200
  applyTimer = window.setTimeout(
    () => {
      applyTimer = 0
      const raw = pendingFrame
      pendingFrame = null
      lastApply = Date.now()
      if (raw === null) return
      try {
        useHub.setState({ state: JSON.parse(raw), link: 'live', lastUpdate: lastApply })
      } catch {
        /* a malformed frame is skipped; the next one replaces it */
      }
    },
    Math.max(0, lastApply + gap - Date.now()),
  )
}

function openStream() {
  clearTimeout(redialTimer)
  source?.close()
  const es = new EventSource(`${BRIDGE_HTTP_URL}/api/stream${useHub.getState().prefs.showRoblox ? '?roblox=1' : ''}`)
  source = es
  lastEvent = Date.now()
  for (const name of ['state', 'term', 'code', 'ideas', 'beat']) {
    es.addEventListener(name, () => {
      lastEvent = Date.now()
      redials = 0
      if (name === 'beat') beating = true
    })
  }
  source.addEventListener('state', (e) => applyState((e as MessageEvent).data))
  // Terminal lines arrive on their own: a backlog on connect, then one at a
  // time. Ids make the reconnect backlog merge instead of repeat.
  source.addEventListener('term', (e) => {
    try {
      const lines = JSON.parse((e as MessageEvent).data) as TermLine[]
      const have = useHub.getState().term
      const last = have.at(-1)?.id ?? 0
      // Ids restart with the bridge; a batch that ends below what we hold is
      // a new bridge, so it replaces rather than merges.
      if (lines.length && lines[lines.length - 1].id < last) return useHub.setState({ term: lines })
      const fresh = lines.filter((l) => l.id > last)
      if (fresh.length) useHub.setState({ term: [...have, ...fresh].slice(-500) })
    } catch {
      /* skip a malformed frame */
    }
  })
  // The desk's Claude Code sessions: all of them on connect, then a line or a
  // state change at a time.
  source.addEventListener('code', (e) => {
    try {
      const ev = JSON.parse((e as MessageEvent).data)
      const { code } = useHub.getState()
      const byNew = (a: CodeSession, b: CodeSession) => b.createdAt - a.createdAt
      if (ev.op === 'all') return useHub.setState({ code: { writes: ev.writes, sessions: [...ev.sessions].sort(byNew) } })
      if (ev.op === 'gone') return useHub.setState({ code: { ...code, sessions: code.sessions.filter((x) => x.id !== ev.id) } })
      const had = code.sessions.find((x) => x.id === ev.session.id)
      const lines = had?.lines ?? []
      const next: CodeSession = { ...ev.session, lines: ev.op === 'line' && !lines.some((l) => l.n === ev.line.n) ? [...lines, ev.line].slice(-800) : lines }
      useHub.setState({ code: { ...code, sessions: had ? code.sessions.map((x) => (x.id === next.id ? next : x)) : [next, ...code.sessions].sort(byNew) } })
    } catch {
      /* skip a malformed frame */
    }
  })
  source.addEventListener('ideas', (e) => {
    try {
      useHub.setState({ ideas: JSON.parse((e as MessageEvent).data) })
    } catch {
      /* skip a malformed frame */
    }
  })
  source.onopen = () => useHub.setState({ link: 'live' })
  source.onerror = () => {
    useHub.setState({ link: 'down' })
    if (es.readyState === EventSource.CLOSED) redialLater()
  }
}

async function post(path: string, body?: unknown) {
  const res = await fetch(`${BRIDGE_HTTP_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? '{}' : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
  return data
}

async function get(path: string) {
  const res = await fetch(`${BRIDGE_HTTP_URL}${path}`)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
  return data
}

export type GalleryItem = { sha: string; name: string; label: string; device: string | null; path: string }
export type GallerySection = { id: string; title: string; note?: string; items: GalleryItem[] }
export type Gallery = { game: string; revision: string | null; sections: GallerySection[]; counts: Record<string, number> }

/** JARVIS building one of the base projects himself (bridge/hub/autopilot.mjs). */
export type Autopilot = { paused: boolean; lastAt: number | null; waiting: number; blocked: boolean; off: boolean; next: string | null }

/** A stream of work from its base (bridge/hub/streams.mjs): the Projects page. */
export type Stream = {
  id: string
  name: string
  project: string
  line: string
  base: string | null
  status: string
  milestones: { done: boolean; text: string; waiting?: boolean }[]
  /** When each milestone was done, newest first (from the brief's git history). */
  history: { text: string; at: number }[]
  brief: string
}

/** A project's own screen (bridge/hub/projectview.mjs): what is on disk and in the open lead batch. Links starting /api/ are the bridge's signed pages. */
export type ProjectOutput = { name: string; path: string; kind: 'image' | 'video' | 'page' | 'doc' | 'audio'; at: number; size: number }
export type InboxListing = { name: string; photos: number; clips: { label: string; draft: boolean; url: string }[]; thumb: string | null; review: string | null; at: number }
export type BatchRow = { id: string; name: string; trade: string; city: string; outcome: string | null; tries: number; callNow: boolean; sheet: string; preview: string | null }
export type ProjectView = {
  project: string
  folder: string
  brief: string
  outputs: ProjectOutput[]
  latest: { label: string; url?: string; path?: string } | null
  inbox?: { path: string; exists: boolean; listings: InboxListing[] }
  leads?: { batch: { n: number; rows: BatchRow[] } | null; stages: Record<string, number> }
  /** Set on a mission-bar panel's view (bases/panels.json): which panel, whether it carries the autopilot controls, its facts and links. */
  panel?: string
  autopilot?: boolean
  facts?: { label: string; path: string; at: number; n: number }[]
  links?: { label: string; url: string }[]
}

export const hubActions = {
  streams: (): Promise<{ streams: Stream[]; links: { label: string; url: string }[]; autopilot: Record<string, Autopilot> }> => get('/api/streams'),
  projectWork: (project: string) => post(`/api/autopilot/${project}/run`),
  projectPause: (project: string, paused: boolean) => post(`/api/autopilot/${project}/pause`, { paused }),
  projectNote: (project: string, text: string) => post(`/api/autopilot/${project}/note`, { text }),
  projectView: (project: string, panel?: string): Promise<ProjectView> => get(panel ? `/api/panels/${panel}/view` : `/api/projects/${project}/view`),
  projectOpen: (project: string, what: 'folder' | 'brief' | 'inbox' | 'file', path?: string, panel?: string): Promise<{ how: string }> =>
    post(panel ? `/api/panels/${panel}/open` : `/api/projects/${project}/open`, { what, path }),
  robloxGallery: (game: string): Promise<Gallery> => get(`/api/roblox/gallery?game=${encodeURIComponent(game)}`),
  robloxImages: (shas: string[]): Promise<{ files: Record<string, string | null> }> => post('/api/roblox/images', { shas }),
  checkItem: (id: string) => post(`/api/items/${encodeURIComponent(id)}/check`),
  snoozeItem: (id: string, hours = 4) => post(`/api/items/${encodeURIComponent(id)}/snooze?hours=${hours}`),
  startItem: (id: string) => post(`/api/items/${encodeURIComponent(id)}/start`),
  skipItem: (id: string) => post(`/api/items/${encodeURIComponent(id)}/skip`),
  testingFinished: (finished: boolean) => post('/api/needs/testing', { finished }),
  doneItem: (id: string) => post(`/api/items/${encodeURIComponent(id)}/done`),
  cancelItem: (id: string) => post(`/api/items/${encodeURIComponent(id)}/cancel`),
  reopenItem: (id: string) => post(`/api/items/${encodeURIComponent(id)}/reopen`),
  restoreDone: (key: string) => post('/api/dismissed/restore', { key }),
  cancelJob: (id: string) => post(`/api/jobs/${encodeURIComponent(id)}/cancel`),
  ledger: () => get('/api/ledger'),
  resumeTask: (id: string) => post(`/api/ledger/${encodeURIComponent(id)}/resume`),
  startJob: (title: string, project: string, instructions: string) => post('/api/jobs/start', { title, project, instructions }),
  refresh: (project: 'roblox' | 'automaton' | 'finance') => post(`/api/refresh/${project}`),
  financeService: (id: string, action: 'start' | 'stop') => post(`/api/finance/services/${encodeURIComponent(id)}/${action}`),
  setQuantView: (name: string, url: string) => post('/api/config/quant-view', { name, url }),
  addExpense: (e: Record<string, unknown>) => post('/api/expenses', e),
  deleteExpense: (id: string) => post(`/api/expenses/${encodeURIComponent(id)}/delete`),
  downloadExpenses: async (period = 'all') => {
    const res = await fetch(`${BRIDGE_HTTP_URL}/api/expenses.csv?period=${encodeURIComponent(period)}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(await res.blob())
    a.download = `jarvis-expenses-${period}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  },
  addMemory: (text: string, topic: string) => post('/api/memory', { text, topic }),
  forgetMemory: (id: string) => post(`/api/memory/${encodeURIComponent(id)}/forget`),
  clearConversation: () => post('/api/memory/clear-conversation'),
  codeStart: (project: string, prompt: string): Promise<{ session: CodeSession }> => post('/api/code/start', { project, prompt }),
  codeSend: (id: string, prompt: string) => post(`/api/code/${encodeURIComponent(id)}/send`, { prompt }),
  codeStop: (id: string) => post(`/api/code/${encodeURIComponent(id)}/stop`),
  codeApprove: (id: string, ask: string, allow: boolean) => post(`/api/code/${encodeURIComponent(id)}/approve`, { ask, allow }),
  codeClose: (id: string) => post(`/api/code/${encodeURIComponent(id)}/close`),
  ideaAdd: (text: string, project: string): Promise<{ idea: Idea }> => post('/api/ideas', { text, project }),
  ideaUpdate: (id: string, patch: Partial<Pick<Idea, 'title' | 'text' | 'notes' | 'project' | 'state'>>) => post(`/api/ideas/${encodeURIComponent(id)}`, patch),
  ideaDelete: (id: string) => post(`/api/ideas/${encodeURIComponent(id)}/delete`),
  phonePair: () => post('/api/phone/pair'),
  phoneUnpair: () => post('/api/phone/unpair'),
  phoneSettings: (p: Record<string, unknown>) => post('/api/phone/settings', p),
  queueSettings: (limit: number) => post('/api/queue/settings', { limit }),
  phoneTest: (channel: 'telegram' | 'pushover' | 'pushover-urgent') => post('/api/phone/test', { channel }),
  proactiveAck: (id: string, result: 'shown' | 'away') => post('/api/proactive/ack', { id, result }),
}

/**
 * Tells the bridge Markus is at the dashboard, so reports stay off his phone
 * while he is here. Only real input in a visible tab counts — a screen left
 * on in an empty room does not.
 */
let lastInput = Date.now()
export function trackPresence() {
  const mark = () => {
    lastInput = Date.now()
  }
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel']) window.addEventListener(ev, mark, { passive: true })
  const beat = () => {
    if (document.visibilityState === 'visible' && Date.now() - lastInput < 120000) void post('/api/presence').catch(() => {})
  }
  beat()
  setInterval(beat, 30000)
}

/** Voice activity counts as presence too. */
export const markPresent = () => {
  lastInput = Date.now()
}

/** Milliseconds since the last pointer, key, wheel or voice activity on this page. */
export const idleMs = () => Date.now() - lastInput

// Development only: lets the render and behaviour tests drive hub state.
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __hub?: typeof useHub }).__hub = useHub

/** A bridge-served file (renders on disk) as an <img> URL. */
export const fileUrl = (path: string) => `${BRIDGE_HTTP_URL}/file?path=${encodeURIComponent(path)}`
