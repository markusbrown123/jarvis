import { useSyncExternalStore } from 'react'

/**
 * The desk's RGB: the light strips, the keyboard glow and the light over the
 * desk, set by Markus instead of following JARVIS's state. Off (the default)
 * leaves everything as it was. Solid holds one colour; Cycle turns through the
 * rainbow at the chosen speed. Kept in this browser only.
 */

const KEY = 'jarvis.deskRgb.v1'

export type DeskRgb = { on: boolean; mode: 'solid' | 'cycle'; color: string; speed: number }

export const DESK_PRESETS: { name: string; color: string }[] = [
  { name: 'Cyan', color: '#00e5ff' },
  { name: 'Purple', color: '#9b4dff' },
  { name: 'Red', color: '#ff2a3d' },
  { name: 'Green', color: '#22ff7a' },
  { name: 'Warm white', color: '#ffc98a' },
]

const NAMED: Record<string, string> = {
  ...Object.fromEntries(DESK_PRESETS.map((p) => [p.name.toLowerCase(), p.color])),
  white: '#ffffff',
  'warm white': '#ffc98a',
  blue: '#2f6bff',
  pink: '#ff4fd8',
  magenta: '#ff2bd6',
  orange: '#ff8a1f',
  yellow: '#ffe14a',
  violet: '#9b4dff',
  teal: '#14e0c4',
}

const HEX = /^#[0-9a-f]{6}$/i
const DEFAULT: DeskRgb = { on: false, mode: 'solid', color: DESK_PRESETS[0].color, speed: 0.3 }

/** A hex colour or a plain colour name ("purple", "warm white") as #rrggbb, or null. */
export function parseDeskColor(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim().toLowerCase()
  if (HEX.test(v)) return v
  return NAMED[v] ?? null
}

function sanitize(raw: Partial<DeskRgb> | null | undefined): DeskRgb {
  const color = parseDeskColor(raw?.color) ?? DEFAULT.color
  const speed = Number(raw?.speed)
  return {
    on: raw?.on === true,
    mode: raw?.mode === 'cycle' ? 'cycle' : 'solid',
    color,
    speed: Number.isFinite(speed) ? Math.min(1, Math.max(0.02, speed)) : DEFAULT.speed,
  }
}

function load(): DeskRgb {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<DeskRgb> | null)
  } catch {
    return DEFAULT
  }
}

let current: DeskRgb = load()
const listeners = new Set<() => void>()

export const getDeskRgb = () => current

export function setDeskRgb(patch: Partial<DeskRgb>): void {
  current = sanitize({ ...current, ...patch })
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    /* per-browser preference only */
  }
  for (const l of listeners) l()
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useDeskRgb(): DeskRgb {
  return useSyncExternalStore(subscribe, () => current)
}

const FAV_KEY = 'jarvis.deskRgb.favs.v1'
const MAX_FAVS = 14

function cleanFavs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  for (const v of raw) {
    const c = typeof v === 'string' ? v.trim().toLowerCase() : ''
    if (HEX.test(c)) seen.add(c)
  }
  return [...seen].slice(0, MAX_FAVS)
}

function loadFavs(): string[] {
  try {
    return cleanFavs(JSON.parse(localStorage.getItem(FAV_KEY) ?? 'null'))
  } catch {
    return []
  }
}

let favs: string[] = loadFavs()
const favListeners = new Set<() => void>()

function setFavs(next: string[]): void {
  favs = cleanFavs(next)
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(favs))
  } catch {
    /* per-browser preference only */
  }
  for (const l of favListeners) l()
}

/** Saves a colour as a favourite (newest last; the oldest drops off at 14). */
export function addDeskFavourite(color: string): void {
  const c = parseDeskColor(color)
  if (c && !favs.includes(c)) setFavs([...favs, c].slice(-MAX_FAVS))
}

export function removeDeskFavourite(color: string): void {
  setFavs(favs.filter((c) => c !== color))
}

const subscribeFavs = (cb: () => void) => {
  favListeners.add(cb)
  return () => favListeners.delete(cb)
}

export function useDeskFavourites(): string[] {
  return useSyncExternalStore(subscribeFavs, () => favs)
}

/** Seconds for one full turn of the rainbow at a speed of 0..1. */
export const cycleSeconds = (speed: number) => 24 / (0.1 + speed * 3.9)

/** JARVIS's `desk_rgb` tool: a colour or name, a mode ("solid", "cycle" or "off") and a cycle speed of 0..100. */
export function applyDeskRgbCommand(args: { color?: unknown; mode?: unknown; speed?: unknown } | undefined): void {
  const a = args ?? {}
  if (a.mode === 'off') return setDeskRgb({ on: false })
  const patch: Partial<DeskRgb> = { on: true }
  const color = parseDeskColor(a.color)
  if (color) patch.color = color
  if (a.mode === 'cycle' || a.mode === 'solid') patch.mode = a.mode
  else if (color) patch.mode = 'solid'
  const speed = Number(a.speed)
  if (a.speed !== undefined && Number.isFinite(speed)) patch.speed = speed / 100
  setDeskRgb(patch)
}
