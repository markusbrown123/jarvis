/**
 * When the "Needs you" banner shows: a Needs item is open, the opening flight is over, no desk screen is
 * up as the page, and he hasn't dismissed this very item this session. A dismissed item stays hidden;
 * a different item (or the same one after it was snoozed and came back as a new top step) shows again.
 */
export type BannerInput = { cardKey: string | null | undefined; dismissed: readonly string[]; introDone: boolean; screenUp: boolean }

export const bannerVisible = ({ cardKey, dismissed, introDone, screenUp }: BannerInput): boolean => Boolean(cardKey) && introDone && !screenUp && !dismissed.includes(cardKey as string)

const KEY = 'jarvis.station.bannerDismissed'

/** The dismissed item keys of this browser session (kept in sessionStorage; empty if that is unavailable). */
export function loadDismissed(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-50) : []
  } catch {
    return []
  }
}

export function saveDismissed(keys: readonly string[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(keys.slice(-50)))
  } catch {
    /* private window: the choice lasts until the page reloads */
  }
}
