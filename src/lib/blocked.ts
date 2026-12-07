/**
 * Markus's standing rule (Dec 7): do not work on, show or mention Ridge Rd or
 * Furman St until tomorrow. This is the page's copy of bridge/hub/blocked.mjs
 * (the bridge is plain Node and cannot import from src); bridge/test/blocked.test.mjs
 * holds both to the same cases. The block lifts on its own at HELD_UNTIL (local time).
 */

export const HELD_UNTIL = new Date(2026, 11, 8, 6, 0, 0).getTime()

const TERMS = /ridge[\s_.-]*(rd|road)\b|furman|\brumson\b|\bzpid[\s:=_-]*(39365240|2079500609)\b/i

export const held = (now: number = Date.now()): boolean => now < HELD_UNTIL

/** True while the block is up and `text` (a path, URL, title or sentence) names one of the two. */
export function isBlocked(text: unknown, now: number = Date.now()): boolean {
  if (!held(now) || typeof text !== 'string' || !text) return false
  let t = text
  try {
    t = decodeURIComponent(text)
  } catch {
    /* a half-escaped URL is checked as it came */
  }
  return TERMS.test(text) || TERMS.test(t)
}

/** `text` with every sentence or line that names them replaced by `mark`; untouched when the block is down. */
export function scrub(text: string, now: number = Date.now(), mark = '(held until tomorrow)'): string {
  if (!held(now) || !isBlocked(text, now)) return text
  return text
    .split(/(?<=[.!?\n])\s+|\n/)
    .map((s) => (isBlocked(s, now) ? mark : s))
    .filter((s, i, a) => s !== mark || a[i - 1] !== mark)
    .join(' ')
}
