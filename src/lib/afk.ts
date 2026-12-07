/** How long the desk sits untouched before the view turns Clean by itself (15 s to 5 min, default 45 s), per browser. */

const KEY = 'jarvis.station.afkSeconds'
export const AFK_DEFAULT = 45
export const AFK_MIN = 15
export const AFK_MAX = 300
export const AFK_CHOICES = [15, 30, 45, 60, 90, 120, 180, 240, 300]

export function afkSeconds(): number {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isFinite(n) && n >= AFK_MIN && n <= AFK_MAX ? Math.round(n) : AFK_DEFAULT
  } catch {
    return AFK_DEFAULT
  }
}

export function setAfkSeconds(seconds: number) {
  try {
    localStorage.setItem(KEY, String(Math.min(AFK_MAX, Math.max(AFK_MIN, Math.round(seconds)))))
  } catch {
    /* per-browser preference only */
  }
}

export const afkLabel = (s: number) => (s < 60 ? `${s} seconds` : `${s / 60} ${s === 60 ? 'minute' : 'minutes'}`.replace(/(\d)\.5 /, '$1½ '))
