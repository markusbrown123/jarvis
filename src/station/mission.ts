import type { CodeSession, Stream } from '../hub/client'
import type { Item, Job } from '../hub/types'
import { buildFeed, lastLine, tileOf, type FeedRow, type Tile } from './feed'

/**
 * Mission control: the five streams of Markus's current focus
 * (bases/PRIORITIES.md) as tiles, each with who is working on it now, what is
 * waiting on him, what finished lately and how many of its brief's milestones
 * are ticked. Pure: the panel feeds it the hub's jobs, items and desk sessions
 * and the streams' briefs. Every figure is a count of something real.
 */

export const TILES: { id: Tile; name: string; line: string }[] = [
  { id: 'higgsfield', name: 'Higgsfield walkthroughs', line: 'room-to-room clips for real listings' },
  { id: 'pipeline', name: 'Walkthrough pipeline', line: 'real estate: photos in, video out' },
  { id: 'explorer', name: 'Tower explorer', line: 'click a floor, walk room to room' },
  { id: 'automaton', name: 'Automaton', line: 'bot, booking and follow-up for automaton.llc' },
  { id: 'premium', name: 'Premium websites', line: 'sites for agents, buildings and trades' },
]

export type Progress = { done: number; total: number; pct: number; next: string | null }

export type NeedRow = {
  key: string
  kind: 'item' | 'job' | 'desk' | 'milestone'
  title: string
  why: string
  priority?: string
  itemId?: string
  row?: FeedRow
}

export type DoneRow = { id: string; title: string; ok: boolean; at: number; last: string }

export type TileView = {
  id: Tile
  name: string
  line: string
  working: FeedRow[]
  needs: NeedRow[]
  finished: DoneRow[]
  /** Null when the brief can't be read: the bar says so rather than showing nothing as zero. */
  progress: Progress | null
}

type Milestone = Stream['milestones'][number]

const HIGGSFIELD = /\b(higgsfield|kling|seedance|transitions?)\b/i
const EXPLORER = /\b(explorer|walk mode|tower)\b/i
const PREMIUM = /\b(premium|playbook|packages?|proposal|price|plan|client site|template|lane)\b/i

/** A milestone's name: what comes before its first " — " or ":". */
const lead = (text: string) => text.split(/ — |: /)[0].replace(/`/g, '').trim()

/** A milestone that was dropped (struck through) counts for nothing, in either direction. */
const live = (m: Milestone) => !m.text.startsWith('~~')

/**
 * Which milestones of its brief belong to a tile. Real estate: the pipeline is
 * the whole brief and Higgsfield the milestones that name it (so it is a part
 * of the pipeline, not a separate count). Sites: the first match of explorer,
 * then premium, else Automaton, on the milestone's name.
 */
export function tileMilestones(tile: Tile, streams: Stream[] | undefined): Milestone[] | null {
  const by = (id: string) => streams?.find((s) => s.id === id)?.milestones.filter(live)
  if (tile === 'pipeline') return by('realestate') ?? null
  if (tile === 'higgsfield') return by('realestate')?.filter((m) => HIGGSFIELD.test(m.text)) ?? null
  const sites = by('sites')
  if (!sites) return null
  const kind = (m: Milestone): Tile => (EXPLORER.test(lead(m.text)) ? 'explorer' : PREMIUM.test(lead(m.text)) ? 'premium' : 'automaton')
  return sites.filter((m) => kind(m) === tile)
}

export function progressOf(ms: Milestone[] | null): Progress | null {
  if (!ms?.length) return null
  const done = ms.filter((m) => m.done).length
  const next = ms.find((m) => !m.done)
  return { done, total: ms.length, pct: Math.round((done / ms.length) * 100), next: next ? lead(next.text).slice(0, 140) : null }
}

const OPEN = new Set(['open', 'in_progress', 'verifying'])
const FINISHED = new Set(['completed', 'failed'])
export const RECENT_MS = 7 * 86400000
const DONE_SHOWN = 6

export function buildMission(
  input: { jobs: Record<string, Job> | undefined; sessions: CodeSession[] | undefined; items: Record<string, Item> | undefined; streams: Stream[] | undefined },
  now = Date.now(),
): TileView[] {
  const feed = buildFeed(input.jobs, input.sessions, now)
  const items = Object.values(input.items ?? {}).filter((i) => OPEN.has(i.state))
  const jobs = Object.values(input.jobs ?? {}).filter((j) => FINISHED.has(j.state) && now - j.updatedAt <= RECENT_MS)
  return TILES.map((t) => {
    const mine = feed.filter((r) => r.tile === t.id)
    const ms = tileMilestones(t.id, input.streams)
    const needs: NeedRow[] = [
      ...mine.filter((r) => r.state === 'needs').map((r): NeedRow => ({ key: r.id, kind: r.kind, title: r.name, why: r.last || r.stage, row: r })),
      ...items
        .filter((i) => tileOf({ project: i.project, title: i.title, summary: i.why }) === t.id)
        .sort((a, b) => a.priority.localeCompare(b.priority) || b.updatedAt - a.updatedAt)
        .map((i): NeedRow => ({ key: i.id, kind: 'item', title: i.title, why: lastLine(i.why, 140), priority: i.priority, itemId: i.id })),
      ...(ms ?? []).filter((m) => m.waiting).map((m): NeedRow => ({ key: `m:${m.text}`, kind: 'milestone', title: lead(m.text), why: 'Milestone waiting on you' })),
    ]
    const finished = jobs
      .filter((j) => tileOf(j) === t.id)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, DONE_SHOWN)
      .map((j): DoneRow => ({ id: j.id, title: j.title, ok: j.state === 'completed', at: j.updatedAt, last: lastLine(j.last ?? j.summary ?? j.blocker, 140) }))
    return { ...t, working: mine.filter((r) => r.state !== 'needs'), needs, finished, progress: progressOf(ms) }
  })
}
