/**
 * The centre-screen "needs you" alert (needsalert.tsx): which waiting thing it shows, and when.
 *
 * Waiting things, in the order the alert takes them: the top Needs item, then a job that needs Markus,
 * then a Claude Code session asking to use a tool. It shows the first one he hasn't dismissed or snoozed.
 * It is hidden during the opening flight, the idle cinematic mode and while a desk screen is up as the page.
 */
export type Waiting = { key: string; kind: 'need' | 'job' | 'code'; title: string; line: string; ids: string[] }

type NeedLike = { key: string; title: string; action?: string; why?: string; ids: string[] } | null | undefined
type JobLike = { id: string; title: string; state: string; blocker?: string | null; stage?: string; nextStep?: string }
type SessionLike = { id: string; title: string; state: string; approval?: { tool: string; detail?: string } | null }

const clip = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

/** Everything waiting on him right now, first to show first. */
export function waitingQueue(need: NeedLike, jobs: readonly JobLike[], sessions: readonly SessionLike[]): Waiting[] {
  const out: Waiting[] = []
  if (need) {
    const line = need.action && need.action !== need.title ? need.action : (need.why ?? '')
    out.push({ key: need.key, kind: 'need', title: need.title, line: clip(line), ids: need.ids })
  }
  for (const j of jobs) {
    if (j.state !== 'needs_markus') continue
    out.push({ key: `job:${j.id}`, kind: 'job', title: j.title, line: clip(j.blocker || j.nextStep || j.stage || 'A background job is waiting on you'), ids: [j.id] })
  }
  for (const s of sessions) {
    if (s.state !== 'approval') continue
    out.push({ key: `code:${s.id}`, kind: 'code', title: s.title || 'Claude Code', line: clip(s.approval ? `Asking to use ${s.approval.tool}` : 'Claude Code is waiting for your go-ahead'), ids: [s.id] })
  }
  return out
}

export type AlertInput = { dismissed: readonly string[]; snoozedUntil: Readonly<Record<string, number>>; now: number; introDone: boolean; screenUp: boolean; mode: string }

/** The one to show, or null: nothing waiting, everything dismissed or snoozed, or the alert is out of place. */
export function pickAlert(queue: readonly Waiting[], { dismissed, snoozedUntil, now, introDone, screenUp, mode }: AlertInput): Waiting | null {
  if (!introDone || screenUp || mode === 'cinematic') return null
  return queue.find((w) => !dismissed.includes(w.key) && !((snoozedUntil[w.key] ?? 0) > now)) ?? null
}

const KEY = 'jarvis.station.alertDismissed'

/** The dismissed item keys of this browser session (sessionStorage; empty if that is unavailable). */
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
    /* private window: the choice lasts until the page reaches reload */
  }
}
