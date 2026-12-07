import { useSyncExternalStore } from 'react'

/** Whether the diagnostics panel is shown: off unless switched on in Settings, remembered per browser. */

const KEY = 'jarvis.diagnostics'
const listeners = new Set<() => void>()

function initial(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

let on = initial()

export const diagnosticsOn = () => on

export function setDiagnostics(next: boolean) {
  if (next === on) return
  on = next
  try {
    if (next) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    /* no storage: it lasts until this page closes */
  }
  listeners.forEach((l) => l())
}

export function useDiagnostics(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    diagnosticsOn,
  )
}
