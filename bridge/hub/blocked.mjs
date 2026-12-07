/**
 * Markus's standing rule (Dec 7): do not work on, show or mention Ridge Rd or
 * Furman St until tomorrow. One place decides it, so the bridge's file routes,
 * the Inbox, the project screens and the speech filter cannot drift apart.
 * src/lib/blocked.ts is the page's copy; blocked.test.mjs holds both to the
 * same cases. The block lifts on its own at HELD_UNTIL (local time).
 */

export const HELD_UNTIL = new Date(2026, 11, 8, 6, 0, 0).getTime()

const TERMS = /ridge[\s_.-]*(rd|road)\b|furman|\brumson\b|\bzpid[\s:=_-]*(39365240|2079500609)\b/i

export const held = (now = Date.now()) => now < HELD_UNTIL

/** True while the block is up and `text` (a path, URL, title or sentence) names one of the two. */
export function isBlocked(text, now = Date.now()) {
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
export function scrub(text, now = Date.now(), mark = '(held until tomorrow)') {
  if (!held(now) || typeof text !== 'string' || !isBlocked(text, now)) return text
  return text
    .split(/(?<=[.!?\n])\s+|\n/)
    .map((s) => (isBlocked(s, now) ? mark : s))
    .filter((s, i, a) => s !== mark || a[i - 1] !== mark)
    .join(' ')
}


/** The standing rule, for the model's system prompt; empty once it has lifted. */
export const holdNote = (now = Date.now()) =>
  held(now)
    ? '\n\nSTANDING RULE FROM MARKUS (Dec 7, until tomorrow morning): do not work on, show or mention Ridge Rd or Furman St: not their photos, rooms, walkthroughs, listings or runs, not in speech, text, panels or blades, not in a tool call, job or note. If he asks about them, say only that they are on hold until tomorrow. Anything naming them is dropped before it reaches the screen or the speaker.'
    : ''
