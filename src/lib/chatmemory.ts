import type { Turn } from '../store'

/**
 * The JARVIS chat and the unsent text box survive a reload, a reconnect or a restart, per browser.
 * Saved on every change; read back on load only if the last activity was within the window
 * (1 to 4 hours, default 4), otherwise the page starts fresh. Restoring only fills the store and the
 * box: it never speaks, runs a tool, sends the draft or touches the microphone.
 */

const CHAT_KEY = 'jarvis.chat.v1'
const DRAFT_KEY = 'jarvis.chatDraft.v1'
const WINDOW_KEY = 'jarvis.chatWindowHours'

export const MAX_TURNS = 50
export const DEFAULT_HOURS = 4
const HOUR = 60 * 60 * 1000

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const local = (): Store | null => {
  try {
    return localStorage
  } catch {
    return null
  }
}

export function windowHours(st: Store | null = local()): number {
  const n = Number(st?.getItem(WINDOW_KEY))
  return Number.isFinite(n) && n >= 1 && n <= 4 ? Math.round(n) : DEFAULT_HOURS
}

export function setWindowHours(hours: number, st: Store | null = local()) {
  try {
    st?.setItem(WINDOW_KEY, String(Math.min(4, Math.max(1, Math.round(hours)))))
  } catch {
    /* per-browser preference only */
  }
}

function read(key: string, st: Store | null, now: number): Record<string, unknown> | null {
  try {
    const raw = st?.getItem(key)
    if (!raw) return null
    const v = JSON.parse(raw) as Record<string, unknown>
    if (typeof v.at !== 'number' || now - v.at > windowHours(st) * HOUR) {
      st?.removeItem(key)
      return null
    }
    return v
  } catch {
    return null
  }
}

const valid = (t: unknown): t is Turn => {
  const x = t as Turn
  return !!x && typeof x.id === 'string' && (x.role === 'user' || x.role === 'jarvis') && typeof x.text === 'string'
}

export function loadChat(st: Store | null = local(), now = Date.now()): Turn[] {
  const v = read(CHAT_KEY, st, now)
  return v && Array.isArray(v.turns) ? v.turns.filter(valid).slice(-MAX_TURNS) : []
}

export function saveChat(turns: Turn[], st: Store | null = local(), now = Date.now()) {
  try {
    if (!turns.length) st?.removeItem(CHAT_KEY)
    else st?.setItem(CHAT_KEY, JSON.stringify({ at: now, turns: turns.slice(-MAX_TURNS) }))
  } catch {
    /* full or blocked: the chat just isn't remembered */
  }
}

export function loadDraft(st: Store | null = local(), now = Date.now()): string {
  const v = read(DRAFT_KEY, st, now)
  return v && typeof v.text === 'string' ? v.text : ''
}

export function saveDraft(text: string, st: Store | null = local(), now = Date.now()) {
  try {
    if (!text) st?.removeItem(DRAFT_KEY)
    else st?.setItem(DRAFT_KEY, JSON.stringify({ at: now, text }))
  } catch {
    /* full or blocked: the draft just isn't remembered */
  }
}

/**
 * Put the saved chat on screen and keep saving it. Call once, before the page renders. The write is
 * held back a moment while a reply streams in, and flushed when the page is hidden or closed.
 */
export function rememberChat(store: {
  getState: () => { turns: Turn[] }
  setState: (p: { turns: Turn[] }) => void
  subscribe: (fn: (s: { turns: Turn[] }, prev: { turns: Turn[] }) => void) => () => void
}) {
  const restored = loadChat()
  if (restored.length) store.setState({ turns: restored })
  let timer = 0
  const flush = () => {
    clearTimeout(timer)
    timer = 0
    saveChat(store.getState().turns)
  }
  store.subscribe((s, prev) => {
    if (s.turns === prev.turns) return
    clearTimeout(timer)
    timer = window.setTimeout(flush, 300)
  })
  window.addEventListener('pagehide', () => timer && flush())
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && timer && flush())
}
