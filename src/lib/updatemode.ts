import { useSyncExternalStore } from 'react'

/**
 * Update mode: for the stretches when builds restart JARVIS and refresh the
 * page over and over. The page loads straight to a black screen with only the
 * reactor on it — no intro, no panels, no microphone, nothing connected — and
 * stays that way across reloads until it is turned off.
 *
 * Kept apart from App.tsx on purpose: while it is on, App is not mounted at
 * all, so nothing in it can start the power-up or open the microphone.
 */

const KEY = 'jarvis.updateMode'
/** The same flag App.tsx sets for a reload the dev server did: the mic stays muted on that load. */
const AUTO_RELOAD_KEY = 'jarvis.autoReload'

const listeners = new Set<() => void>()

function initial(): boolean {
  try {
    // ?update=1 forces it on, and keeps it on for the reloads after.
    if (new URLSearchParams(window.location.search).get('update') === '1') {
      localStorage.setItem(KEY, '1')
      return true
    }
    return localStorage.getItem(KEY) === '1'
  } catch {
    return new URLSearchParams(window.location.search).get('update') === '1'
  }
}

let on = initial()

export const updateModeOn = () => on

/**
 * Turning it on reloads the page, so the microphone, the voice loop and the
 * camera of the page that was running are released with it. Turning it off
 * brings the normal page up in place, muted, with its usual opening.
 */
export function setUpdateMode(next: boolean) {
  if (next === on) return
  on = next
  try {
    if (next) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    /* no storage: it lasts until this page closes */
  }
  if (next) {
    window.location.reload()
    return
  }
  try {
    sessionStorage.setItem(AUTO_RELOAD_KEY, '1')
  } catch {
    /* private mode */
  }
  const url = new URL(window.location.href)
  if (url.searchParams.has('update')) {
    url.searchParams.delete('update')
    window.history.replaceState(null, '', url)
  }
  listeners.forEach((l) => l())
}

export function useUpdateMode(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    updateModeOn,
  )
}
