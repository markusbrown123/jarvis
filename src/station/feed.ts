import type { CodeSession } from '../hub/client'
import type { Job } from '../hub/types'

/**
 * The live activity feed: what is running right now on the current focus
 * (bases/PRIORITIES.md), one row per background job, Claude Code session or
 * desk session. Anything else — the paused streams, idle sessions, jobs that
 * went quiet hours ago — is left out rather than greyed. Pure: the panels feed
 * it the hub's jobs and desk sessions.
 */

export type Focus = 'walkthroughs' | 'explorer' | 'websites'
export const FOCUS_ORDER: Focus[] = ['walkthroughs', 'explorer', 'websites']
export const FOCUS_LABEL: Record<Focus, string> = { walkthroughs: 'Walkthroughs', explorer: 'Explorer', websites: 'Websites' }

export type FeedState = 'running' | 'retrying' | 'stopping' | 'needs' | 'quiet'

export type FeedRow = {
  id: string
  kind: 'job' | 'desk'
  focus: Focus
  tile: Tile
  name: string
  state: FeedState
  stage: string
  last: string
  /** When this spell of work started, and the latest sign of life (ms). */
  since: number
  beat: number
}

/** A job nobody has heard from for this long is old noise, not activity. */
export const QUIET_MS = 3 * 3600000

const ACTIVE = new Set(['running', 'retrying', 'cancel_requested', 'needs_markus'])
const EXPLORER = /\b(explorer|calder|street view)\b/i
const WALKTHROUGHS = /(^|[\\/])realestate\b|\breal[- ]estate\b/i
const WEBSITES = /(^|[\\/])bases[\\/]sites\b|\bautomaton|premium-client/i

/** Which part of the focus this belongs to, or null when it isn't on it (Roblox, finance, the influencer, YouTube, JARVIS himself). */
export function focusOf(x: { project?: string | null; cwd?: string | null; title?: string | null; summary?: string | null }): Focus | null {
  const where = `${x.cwd ?? ''}`
  const text = `${x.title ?? ''} ${x.summary ?? ''} ${where}`
  const project = x.project ?? ''
  const sites = project === 'automaton' || WEBSITES.test(where)
  const estate = project === 'realestate' || WALKTHROUGHS.test(where)
  if (!sites && !estate) return null
  if (EXPLORER.test(text)) return 'explorer'
  return estate ? 'walkthroughs' : 'websites'
}

/** The five streams Markus watches on the mission-control tiles (mission.ts). */
export type Tile = 'higgsfield' | 'pipeline' | 'explorer' | 'automaton' | 'premium'

const HIGGSFIELD = /\b(higgsfield|kling|seedance|transitions?)\b/i
const PREMIUM = /\b(premium|playbook|packages?|proposal|price|pricing|trades?|hvac|roofing|plumbing|electrical|blue[- ]collar|agent site|template)\b/i

/** Which of the five tiles this belongs to, or null when it isn't on the focus. */
export function tileOf(x: { project?: string | null; cwd?: string | null; title?: string | null; summary?: string | null }): Tile | null {
  const focus = focusOf(x)
  if (!focus) return null
  if (focus === 'explorer') return 'explorer'
  const text = `${x.title ?? ''} ${x.summary ?? ''}`
  if (focus === 'walkthroughs') return HIGGSFIELD.test(text) ? 'higgsfield' : 'pipeline'
  return PREMIUM.test(text) ? 'premium' : 'automaton'
}

/** The last non-empty line of some text, trimmed to a line's worth. */
export function lastLine(text: string | undefined | null, max = 160): string {
  const line = (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean).pop() ?? ''
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

function jobRow(j: Job, now: number): FeedRow | null {
  if (!ACTIVE.has(j.state)) return null
  const focus = focusOf(j)
  if (!focus) return null
  const beat = j.heartbeatAt ?? j.updatedAt
  if (now - beat > QUIET_MS) return null
  const state: FeedState = j.stale ? 'quiet' : j.state === 'needs_markus' ? 'needs' : j.state === 'retrying' ? 'retrying' : j.state === 'cancel_requested' ? 'stopping' : 'running'
  return {
    id: j.id,
    kind: 'job',
    focus,
    tile: tileOf(j) ?? 'pipeline',
    name: j.title,
    state,
    stage: j.stage ?? j.nextStep ?? '',
    last: j.last ?? (state === 'needs' ? j.blocker ?? '' : ''),
    since: j.lease?.claimedAt ?? j.createdAt ?? j.updatedAt,
    beat,
  }
}

function deskRow(s: CodeSession, now: number): FeedRow | null {
  if (s.state === 'ready') return null
  const focus = focusOf(s)
  if (!focus || now - s.updatedAt > QUIET_MS) return null
  const lines = s.lines ?? []
  const text = [...lines].reverse().find((l) => l.kind === 'text' || l.kind === 'out' || l.kind === 'error')
  const tool = [...lines].reverse().find((l) => l.kind === 'tool')
  const turn = [...lines].reverse().find((l) => l.kind === 'you')
  return {
    id: s.id,
    kind: 'desk',
    focus,
    tile: tileOf(s) ?? 'pipeline',
    name: `Claude Code · ${s.title}`,
    state: s.state === 'approval' ? 'needs' : 'running',
    stage: s.approval ? `asking to use ${s.approval.tool}` : lastLine(tool?.text, 100),
    last: lastLine(text?.text),
    since: turn?.at ?? s.createdAt,
    beat: s.updatedAt,
  }
}

/** Needs-you first, then by part of the focus, then the most recently active. */
export function buildFeed(jobs: Record<string, Job> | undefined, sessions: CodeSession[] | undefined, now = Date.now()): FeedRow[] {
  const rows = [...Object.values(jobs ?? {}).map((j) => jobRow(j, now)), ...(sessions ?? []).map((s) => deskRow(s, now))].filter((r): r is FeedRow => r !== null)
  return rows.sort((a, b) => Number(b.state === 'needs') - Number(a.state === 'needs') || FOCUS_ORDER.indexOf(a.focus) - FOCUS_ORDER.indexOf(b.focus) || b.beat - a.beat || a.id.localeCompare(b.id))
}

export const STATE_WORD: Record<FeedState, string> = { running: 'Running', retrying: 'Retrying', stopping: 'Stopping', needs: 'Needs you', quiet: 'No heartbeat' }
