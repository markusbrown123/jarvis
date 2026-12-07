import type { CodeSession } from '../hub/client'
import type { Job } from '../hub/types'
import { QUIET_MS, lastLine } from './feed'

/**
 * What the Tasks sidebar shows, from the hub's job feed and the desk's Claude
 * Code sessions: what is running now (with the job's own step count when it
 * reports one) and what finished in the last hour (with the reason, when it
 * didn't go well). Pure; the sidebar feeds it the live state.
 */

export type TaskState = 'running' | 'retrying' | 'stopping' | 'needs' | 'quiet'

export type TaskRow = {
  id: string
  kind: 'job' | 'desk'
  title: string
  project: string
  state: TaskState
  /** One line: what it is doing now. */
  status: string
  /** The job's own count of steps, or null when it doesn't report one — never invented. */
  progress: { done: number; total: number } | null
  since: number
  beat: number
}

export type DoneRow = {
  id: string
  title: string
  outcome: 'done' | 'failed' | 'stopped'
  durationMs: number | null
  at: number
  /** One line on why it didn't finish; empty when it did. */
  reason: string
  /** What Retry starts again, or null when this kind of job can't be restarted from here. */
  retry: { title: string; project: string; instructions: string } | null
}

export const FINISHED_MS = 3600000
const FINISHED_MAX = 8
/** The bridge keeps this much of a background job's instructions (runner.mjs). */
const SUMMARY_MAX = 400

const ACTIVE = new Set(['running', 'retrying', 'cancel_requested', 'needs_markus'])
const ENDED = new Set(['completed', 'failed', 'canceled'])

const sentence = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

/** A job's own step count, when it reports a usable one. */
export function progressOf(j: Pick<Job, 'done' | 'total'>): { done: number; total: number } | null {
  if (typeof j.total !== 'number' || typeof j.done !== 'number' || !(j.total > 0) || j.done < 0) return null
  return { done: Math.min(j.done, j.total), total: j.total }
}

/** Why a job ended early, in a few plain words (the bridge writes it into the job's stage; runner.mjs). */
export function reasonOf(j: Pick<Job, 'stage' | 'blocker'>): string {
  const text = `${j.stage ?? ''} ${j.blocker ?? ''}`.trim()
  if (/max_turns|turn limit/i.test(text)) return 'Hit the turn limit'
  if (/restart/i.test(text)) return 'JARVIS restarted mid-run'
  if (/rate.?limit|\b429\b|overloaded|usage limit/i.test(text)) return 'Hit a usage limit'
  if (/unauthori[sz]ed|\bauth|\b40[13]\b|api key|log ?in|sign[- ]?in|credential/i.test(text)) return 'Sign-in or key problem'
  if (/ended without a result/i.test(text)) return 'Ended without a result'
  const err = /^error:\s*(.+)/i.exec(j.stage ?? '')
  if (err) return clip(sentence(err[1].trim()), 90)
  const ended = /^ended:\s*(.+)/i.exec(j.stage ?? '')
  if (ended) return clip(sentence(ended[1].replace(/_/g, ' ').trim()), 90)
  if (j.blocker) return clip(sentence(j.blocker.trim()), 90)
  return clip(sentence((j.stage ?? '').trim()) || 'Ended early', 90)
}

function activeJob(j: Job, now: number): TaskRow | null {
  if (!ACTIVE.has(j.state)) return null
  const beat = j.heartbeatAt ?? j.updatedAt
  if (now - beat > QUIET_MS) return null
  const state: TaskState = j.stale ? 'quiet' : j.state === 'needs_markus' ? 'needs' : j.state === 'retrying' ? 'retrying' : j.state === 'cancel_requested' ? 'stopping' : 'running'
  const stage = (j.stage ?? j.nextStep ?? '').trim()
  const status =
    state === 'quiet'
      ? 'No recent activity'
      : state === 'needs'
        ? j.blocker?.trim() || 'Waiting for you'
        : state === 'stopping'
          ? 'Stopping…'
          : state === 'retrying'
            ? stage
              ? `Retrying — ${stage}`
              : 'Retrying'
            : stage || 'Working'
  return {
    id: j.id,
    kind: 'job',
    title: j.title,
    project: j.project,
    state,
    status: clip(sentence(status), 140),
    progress: progressOf(j),
    since: j.lease?.claimedAt ?? j.createdAt ?? j.updatedAt,
    beat,
  }
}

function activeDesk(s: CodeSession, now: number): TaskRow | null {
  if (s.state === 'ready' || now - s.updatedAt > QUIET_MS) return null
  const lines = s.lines ?? []
  const tool = [...lines].reverse().find((l) => l.kind === 'tool')
  const turn = [...lines].reverse().find((l) => l.kind === 'you')
  const state: TaskState = s.state === 'approval' ? 'needs' : 'running'
  return {
    id: s.id,
    kind: 'desk',
    title: s.title,
    project: s.project,
    state,
    status: s.approval ? `Asking to use ${s.approval.tool}` : sentence(lastLine(tool?.text, 100)) || 'Working',
    progress: null,
    since: turn?.at ?? s.createdAt,
    beat: s.updatedAt,
  }
}

function endedJob(j: Job, now: number): DoneRow | null {
  if (!ENDED.has(j.state) || now - j.updatedAt > FINISHED_MS) return null
  const outcome = j.state === 'completed' ? 'done' : j.state === 'failed' ? 'failed' : 'stopped'
  const start = j.lease?.claimedAt ?? j.createdAt
  const summary = (j.summary ?? '').trim()
  const retry =
    outcome === 'failed' && j.source === 'jarvis' && summary
      ? {
          title: j.title,
          project: j.project,
          instructions: j.summary!.length >= SUMMARY_MAX ? `An earlier run of this job ended early. Its instructions were cut off after ${SUMMARY_MAX} characters, so work from the title and this start, and check the project for what is already done:\n\n${summary}` : summary,
        }
      : null
  return { id: j.id, title: j.title, outcome, durationMs: start ? Math.max(0, j.updatedAt - start) : null, at: j.updatedAt, reason: outcome === 'failed' ? reasonOf(j) : '', retry }
}

/** Needs-you first, then the most recently active; finished: newest first. */
export function buildTasks(jobs: Record<string, Job> | undefined, sessions: CodeSession[] | undefined, now = Date.now()): { active: TaskRow[]; finished: DoneRow[] } {
  const list = Object.values(jobs ?? {})
  const active = [...list.map((j) => activeJob(j, now)), ...(sessions ?? []).map((s) => activeDesk(s, now))]
    .filter((r): r is TaskRow => r !== null)
    .sort((a, b) => Number(b.state === 'needs') - Number(a.state === 'needs') || b.beat - a.beat || a.id.localeCompare(b.id))
  const finished = list
    .map((j) => endedJob(j, now))
    .filter((r): r is DoneRow => r !== null)
    .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
    .slice(0, FINISHED_MAX)
  return { active, finished }
}

/** A running timer: 3:42, or 1:05:09 past the hour. */
export function clockOf(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

/** How long something took: 42s, 3m 12s, 1h 05m. */
export function durationOf(ms: number | null): string {
  if (ms === null) return ''
  const s = Math.round(ms / 1000)
  if (s < 1) return '<1s'
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}
