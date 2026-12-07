/** The idle cinematic: after this long at the desk with no input the station turns to a film (switch and delay, per browser). */

const ON_KEY = 'jarvis.station.idleCine'
const SEC_KEY = 'jarvis.station.idleCineSeconds'
export const IDLE_CINE_DEFAULT = 90
export const IDLE_CINE_MIN = 15
export const IDLE_CINE_MAX = 600
export const IDLE_CINE_CHOICES = [15, 30, 45, 60, 90, 120, 180, 300, 600]

export function idleCineOn(): boolean {
  try {
    return localStorage.getItem(ON_KEY) !== '0'
  } catch {
    return true
  }
}

export function setIdleCineOn(on: boolean) {
  try {
    localStorage.setItem(ON_KEY, on ? '1' : '0')
  } catch {
    /* per-browser preference only */
  }
}

export function idleCineSeconds(): number {
  try {
    const n = Number(localStorage.getItem(SEC_KEY))
    return Number.isFinite(n) && n >= IDLE_CINE_MIN && n <= IDLE_CINE_MAX ? Math.round(n) : IDLE_CINE_DEFAULT
  } catch {
    return IDLE_CINE_DEFAULT
  }
}

export function setIdleCineSeconds(seconds: number) {
  try {
    localStorage.setItem(SEC_KEY, String(Math.min(IDLE_CINE_MAX, Math.max(IDLE_CINE_MIN, Math.round(seconds)))))
  } catch {
    /* per-browser preference only */
  }
}
