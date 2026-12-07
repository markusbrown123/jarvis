import type { Job } from '../hub/types'

/**
 * Guards for text that would go to JARVIS as if Markus had typed it, used by
 * Wispr Flow mode and "Send now". Text the page itself put on the clipboard
 * (a Copy button on a job or error card) or a job's own words are never his
 * message, and the same message twice in a row is one message.
 */

export const REPEAT_MS = 8000
const COPIED_MS = 10 * 60 * 1000

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

const copied: { text: string; at: number }[] = []

/** Remember text the page itself copied (every Copy button goes through writeClipboard). */
export function noteCopied(text: string, now = Date.now()): void {
  const t = norm(text)
  if (!t) return
  while (copied.length && now - copied[0].at > COPIED_MS) copied.shift()
  copied.push({ text: t, at: now })
}

export function wasCopiedHere(text: string, now = Date.now()): boolean {
  const t = norm(text)
  return copied.some((c) => c.text === t && now - c.at <= COPIED_MS)
}

/** What the job cards and the error banner say, as the page would show or copy it. */
export function cardTexts(jobs: Record<string, Job> | undefined, error: string | null): Set<string> {
  const out = new Set<string>()
  const add = (s?: string | null) => {
    const t = s ? norm(s) : ''
    if (t) out.add(t)
  }
  add(error)
  for (const j of Object.values(jobs ?? {})) {
    for (const f of [j.stage, j.last, j.nextStep, j.blocker, j.summary]) {
      add(f)
      if (f && j.title) {
        add(`${j.title}: ${f}`)
        add(`${j.title} ${f}`)
      }
    }
    add(j.title)
  }
  return out
}

export function isCardText(text: string, jobs: Record<string, Job> | undefined, error: string | null, now = Date.now()): boolean {
  return wasCopiedHere(text, now) || cardTexts(jobs, error).has(norm(text))
}

/** The same message again within a few seconds is the same message. */
export function isRepeat(text: string, last: { text: string; at: number } | null, now = Date.now()): boolean {
  return Boolean(last) && norm(text) === norm(last!.text) && now - last!.at < REPEAT_MS
}
