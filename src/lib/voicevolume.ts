import { useSyncExternalStore } from 'react'

/**
 * How loud JARVIS's own voice is, independent of the system volume, so music
 * can play loud while he stays quiet. 0..1 plus a mute that keeps the level.
 * Kept in this browser only. Speech is never held back when it is zero: he
 * still "speaks" it silently, so the transcript, the orb and the turn timing
 * behave exactly as they do with sound. The mute is the master mute: the
 * ambient bed, the cues and the terrace's sounds go quiet with it and come back
 * at their own levels (`masterMuted`).
 */

const KEY = 'jarvis.voiceVolume.v1'

type Setting = { level: number; muted: boolean }

function clamp(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1
}

function load(): Setting {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Setting> | null
    if (raw) return { level: clamp(Number(raw.level ?? 1)), muted: raw.muted === true }
  } catch {
    /* unreadable or blocked — start at full */
  }
  return { level: 1, muted: false }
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

/** The gain to play at right now: 0 when muted. */
export function voiceGain(): number {
  return current.muted ? 0 : current.level
}

/** The Mute button is the page's master mute: every other sound (cues, bed, rain, terrace) follows it too. */
export const masterMuted = (): boolean => current.muted

export function setVoiceLevel(level: number): void {
  // Moving the slider is a request to hear him again.
  commit({ level: clamp(level), muted: false })
}

export function toggleVoiceMuted(): void {
  commit({ ...current, muted: !current.muted })
}

export function onVoiceVolume(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useVoiceVolume(): Setting {
  return useSyncExternalStore(onVoiceVolume, () => current)
}
