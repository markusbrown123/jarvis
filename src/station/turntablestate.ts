import { useSyncExternalStore } from 'react'
import { getMusicVolume, onMusicVolume } from '../lib/musicvolume'
import { musicPlaying } from '../lib/musicsync'
import { OPTION_RESTORE_MS } from '../lib/optionmute'
import { useStore } from '../store'

/**
 * The record player's stations and its sound (turntable.tsx draws the deck).
 *
 * Each station is a live YouTube jazz stream played in a hidden embed. The
 * page's CSP does not allow the IFrame API script, so the embed is driven the
 * way that script drives it: JSON messages to the iframe (enablejsapi=1) and
 * its replies back. The iframe sits off-screen, is made only when the record
 * goes on and is removed when it stops, so a stopped record costs nothing.
 *
 * Volume follows the Music slider and its mute (lib/musicvolume.ts) and
 * nothing else: it is on its own audio path, so the ambient bed, its slider
 * and its mute (lib/ambient.ts) never reach it. It dips while JARVIS speaks,
 * and goes silent while Option is held and for a moment after (the same
 * moment the mic takes to come back, optionmute.ts).
 */

export type Station = {
  n: number
  name: string
  line: string
  video: string
  /** If the stream's own video has gone, the channel's current live broadcast is tried. */
  channel?: string
  live: boolean
  paper: string
  ink: string
  accent: string
}

export const STATIONS: Station[] = [
  { n: 1, name: 'Piano Radio', line: 'Relaxing slow jazz piano', video: 'Dx5qFachd3A', live: true, paper: '#1b2a4a', ink: '#f1e3b8', accent: '#d9b25f' },
  { n: 2, name: 'Coffee Lounge', line: 'Chill-out lounge jazz', video: 'fEvM-OUbaKs', live: true, paper: '#6a3f26', ink: '#f6e8d2', accent: '#e8a35a' },
  { n: 3, name: 'Winter Cafe', line: 'Good-vibes jazz for golden hours', video: '1QS9jbvlEU8', live: false, paper: '#d3e0ea', ink: '#17283a', accent: '#4f7ea3' },
  // The newest live broadcast on the @96nightstreet channel when this was written (resolved from its /live page).
  { n: 4, name: 'Night Street', line: 'Noir jazz after midnight', video: 'lUQTB8SWKHk', channel: 'UCzeASqH0-1SOAz_85l9MG-w', live: true, paper: '#0b0b0f', ink: '#f2c230', accent: '#f2c230' },
  { n: 5, name: 'House Mix', line: 'Morning routine house, long mix', video: '8B4soa7z098', live: false, paper: '#e9e2d3', ink: '#1d2a24', accent: '#e0603a' },
]

export type RecordState = { playing: boolean; index: number; status: 'idle' | 'loading' | 'on' | 'error' }

const KEY = 'jarvis.turntable.station'
const YT = 'https://www.youtube.com'
const DUCK = 0.35
const TAIL_S = 60

export const stepIndex = (i: number, dir: 1 | -1, n = STATIONS.length) => (((i + dir) % n) + n) % n

/** The embed's volume, 0..1, from the Music slider. */
export function recordVolume(level: number, muted: boolean, speaking: boolean, held: boolean): number {
  if (muted || held || !(level >= 0)) return 0
  return Math.min(1, level) * (speaking ? DUCK : 1)
}

export function embedSrc(st: Station, origin: string, live = false): string {
  const q = new URLSearchParams({ enablejsapi: '1', autoplay: '1', controls: '0', disablekb: '1', fs: '0', playsinline: '1', rel: '0', iv_load_policy: '3', origin })
  if (live && st.channel) {
    q.set('channel', st.channel)
    return `${YT}/embed/live_stream?${q}`
  }
  q.set('loop', '1')
  q.set('playlist', st.video)
  return `${YT}/embed/${st.video}?${q}`
}

/** A random second to start a recorded video from, leaving its last minute unplayed (0 when it is too short for that). */
export function randomStart(duration: number, rnd = Math.random): number {
  const room = duration - TAIL_S
  return room > 0 ? Math.floor(rnd() * room) : 0
}

/** What a message from the embed says, or null for anything that is not about the player. */
export function parseReply(data: unknown): { event: string; info?: unknown } | null {
  try {
    const m = typeof data === 'string' ? JSON.parse(data) : data
    if (m && typeof m === 'object' && typeof (m as { event?: unknown }).event === 'string') return m as { event: string; info?: unknown }
  } catch {
    /* not ours */
  }
  return null
}

const FATAL = new Set([2, 5, 100, 101, 150])

function loadIndex(): number {
  try {
    const n = Number(localStorage.getItem(KEY))
    if (Number.isInteger(n) && n >= 0 && n < STATIONS.length) return n
  } catch {
    /* blocked — start at the first */
  }
  return 0
}

let state: RecordState = { playing: false, index: typeof localStorage === 'undefined' ? 0 : loadIndex(), status: 'idle' }
const subs = new Set<() => void>()
const sub = (cb: () => void) => {
  subs.add(cb)
  return () => void subs.delete(cb)
}
function set(p: Partial<RecordState>) {
  state = { ...state, ...p }
  for (const f of subs) f()
}

export const getRecord = (): RecordState => state
export const useRecord = (): RecordState => useSyncExternalStore(sub, getRecord)

// ---------------------------------------------------------------- the embed

let frame: HTMLIFrameElement | null = null
let ready = false
let triedLive = false
let liveEmbed = false
let duration = 0
let seeked = false
let hello: ReturnType<typeof setInterval> | undefined
let giveUp: ReturnType<typeof setTimeout> | undefined
let watching = false
let held = false
let restore: ReturnType<typeof setTimeout> | undefined

function post(msg: object) {
  frame?.contentWindow?.postMessage(JSON.stringify(msg), YT)
}
const command = (func: string, args: unknown[] = []) => post({ event: 'command', func, args })

function applyVolume() {
  if (!frame || !ready) return
  const a = getMusicVolume()
  const v = recordVolume(a.level, a.muted, useStore.getState().phase === 'speaking', held)
  if (v <= 0) command('mute')
  else {
    command('unMute')
    command('setVolume', [Math.round(v * 100)])
  }
}

function unmount() {
  clearInterval(hello)
  clearTimeout(giveUp)
  frame?.remove()
  frame = null
  ready = false
  duration = 0
  seeked = false
}

// Recorded videos start somewhere new each time; a live stream has no length and plays from now.
function seekRandom() {
  if (!ready || seeked || liveEmbed || STATIONS[state.index].live || !(duration > 0)) return
  seeked = true
  command('seekTo', [randomStart(duration), true])
}

function mount(live = false) {
  unmount()
  liveEmbed = live
  const f = document.createElement('iframe')
  f.src = embedSrc(STATIONS[state.index], location.origin, live)
  f.allow = 'autoplay; encrypted-media'
  f.title = 'Record player'
  f.tabIndex = -1
  f.setAttribute('aria-hidden', 'true')
  // Off-screen, not hidden: a player that is display:none or tiny may be paused by the browser or the embed.
  Object.assign(f.style, { position: 'fixed', left: '-10000px', top: '0', width: '320px', height: '240px', border: '0', pointerEvents: 'none' })
  const knock = () => post({ event: 'listening', id: 1, channel: 'widget' })
  f.addEventListener('load', () => {
    knock()
    clearInterval(hello)
    hello = setInterval(knock, 400)
  })
  frame = f
  document.body.appendChild(f)
  clearTimeout(giveUp)
  giveUp = setTimeout(() => {
    if (state.playing && state.status === 'loading') set({ status: 'error' })
  }, 25000)
}

function onMessage(e: MessageEvent) {
  if (!frame || e.source !== frame.contentWindow || e.origin !== YT) return
  const m = parseReply(e.data)
  if (!m) return
  const d = Number((m.info as { duration?: unknown } | null | undefined)?.duration)
  if (d > 0) {
    duration = d
    seekRandom()
  }
  if (m.event === 'onReady' || (m.event === 'initialDelivery' && !ready)) {
    ready = true
    clearInterval(hello)
    applyVolume()
    command('playVideo')
    seekRandom()
  } else if (m.event === 'onStateChange') {
    if (m.info === 1) set({ status: 'on' })
    else if (m.info === 3) set({ status: 'loading' })
    else if (m.info === 0) {
      seeked = false
      seekRandom()
      command('playVideo')
    } else if (m.info === -1) command('playVideo')
  } else if (m.event === 'onError' && FATAL.has(Number(m.info))) {
    if (STATIONS[state.index].channel && !triedLive) {
      triedLive = true
      mount(true)
    } else set({ status: 'error' })
  }
}

function startWatching() {
  if (watching) return
  watching = true
  window.addEventListener('message', onMessage)
  onMusicVolume(applyVolume)
  let was = useStore.getState().phase
  useStore.subscribe((s) => {
    if (s.phase === was) return
    const wasSpeaking = was === 'speaking'
    was = s.phase
    if (wasSpeaking || s.phase === 'speaking') applyVolume()
  })
  // Option is Wispr Flow's dictation key: silent while it is down, back a moment after it is up (never consumed here).
  const down = (e: KeyboardEvent) => {
    if (e.key !== 'Alt') return
    clearTimeout(restore)
    held = true
    applyVolume()
  }
  const up = (e: KeyboardEvent) => {
    if (e.key === 'Alt') later()
  }
  const later = () => {
    clearTimeout(restore)
    restore = setTimeout(() => {
      held = false
      applyVolume()
    }, OPTION_RESTORE_MS)
  }
  window.addEventListener('keydown', down, { capture: true })
  window.addEventListener('keyup', up, { capture: true })
  // A key released while the page was elsewhere never arrives.
  window.addEventListener('focus', () => held && later())
}

// ---------------------------------------------------------------- what the deck does

export function playRecord() {
  if (typeof document === 'undefined') return
  startWatching()
  triedLive = false
  set({ playing: true, status: 'loading' })
  mount()
  musicPlaying(true)
}

export function stopRecord() {
  unmount()
  set({ playing: false, status: 'idle' })
  musicPlaying(false)
}

export const toggleRecord = () => (state.playing ? stopRecord() : playRecord())

export function stepStation(dir: 1 | -1) {
  const index = stepIndex(state.index, dir)
  try {
    localStorage.setItem(KEY, String(index))
  } catch {
    /* per-browser preference only */
  }
  set({ index })
  if (state.playing) playRecord()
}
