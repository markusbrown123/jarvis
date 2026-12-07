import { useSyncExternalStore } from 'react'

/**
 * How loud the record player is, on its own: 0..1 plus a mute that keeps the
 * level. Kept in this browser only. It is separate from the ambient bed
 * (lib/ambient.ts) and from the voice's master mute, so muting or lowering the
 * room's sound never touches the record, and the other way round.
 */

const KEY = 'jarvis.music.v1'
const DEFAULT_LEVEL = 0.5

type Setting = { level: number; muted: boolean }

function clamp(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : DEFAULT_LEVEL
}

function load(): Setting {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Setting> | null
    if (raw) return { level: clamp(Number(raw.level ?? DEFAULT_LEVEL)), muted: raw.muted === true }
  } catch {
    /* unreadable or blocked — start at the default */
  }
  return { level: DEFAULT_LEVEL, muted: false }
}

let current: Setting = load()
const listeners = new Set<() => void>()

function commit(next: Setting) {
  current = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* per-browser preference only */
  }
  for (const l of listeners) l()
}

export function setMusicLevel(level: number): void {
  // Moving the slider is a request to hear it again.
  commit({ level: clamp(level), muted: false })
}

export function toggleMusicMuted(): void {
  commit({ ...current, muted: !current.muted })
}

export function onMusicVolume(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export const getMusicVolume = (): Setting => current

export function useMusicVolume(): Setting {
  return useSyncExternalStore(onMusicVolume, () => current)
}
