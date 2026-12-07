/**
 * One line for every heavy Claude session: background jobs (job_start,
 * project_work, the autopilot, reviews) and desk Claude Code turns (desk_code,
 * self_build). Each is a whole agent process, and thirty-odd at once drove the
 * Mac's load average to 37 and slowed JARVIS down.
 *
 * At most `limit` (default 3, set from Settings or by voice, kept in
 * <data dir>/queue.json) run at once. The rest wait here, best first: what
 * Markus is focused on (real estate walkthroughs, the tower explorer, premium
 * sites), then fixes he just asked for, then self-review, research and the
 * autopilot's own picks, each in the order they came. A waiting session starts
 * when a slot frees and the 1-minute load average is no higher than the number
 * of CPU cores, checked every 20 seconds.
 *
 * It only decides about starts: a session that is running is never paused,
 * killed or counted out, whatever the limit is changed to.
 */

import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { cpus, homedir, loadavg } from 'node:os'
import { join } from 'node:path'

export const DEFAULT_LIMIT = 3
export const MAX_LIMIT = 24
export const CHECK_MS = 20_000
/** A runaway loop can't pile up an unbounded line. */
export const MAX_WAITING = 60

export const FOCUS = 0
export const FIX = 1
export const LATER = 2
export const TIER_LABEL = ['focus', 'fix', 'research']

const DATA_DIR = process.env.JARVIS_DATA_DIR ?? join(homedir(), '.jarvis')

const FOCUS_WORDS = /\b(walk-?throughs?|tower|towers|explorer|premium[- ](?:sites?|websites?)|aurelle)\b/i
const LATER_WORDS = /\b(self[- ]?review|review|research|audit|survey|scan|investigate)\b/i

/**
 * Which tier a start belongs to. `origin` is 'user' for anything Markus asked
 * for (voice, the desk, the dashboard) and 'auto' for what JARVIS started on
 * his own. Only the title, and the brief too when Markus wrote it, are read for
 * his focus: a self-review's brief quotes everything he said all week.
 */
export function tierFor({ project, title = '', text = '', origin = 'user' }) {
  const head = origin === 'user' ? `${title}\n${String(text).slice(0, 1500)}` : title
  if (FOCUS_WORDS.test(head)) return FOCUS
  if (LATER_WORDS.test(title)) return LATER
  if (project === 'realestate') return FOCUS
  return origin === 'user' ? FIX : LATER
}

const clamp = (n) => Math.min(MAX_LIMIT, Math.max(1, Math.floor(n)))

export function createQueue({
  file = process.env.JARVIS_QUEUE_FILE ?? join(DATA_DIR, 'queue.json'),
  load = () => loadavg()[0],
  cores = () => cpus().length,
  now = Date.now,
} = {}) {
  let limit = readLimit()
  /** id → { tier, title, at } */
  const running = new Map()
  /** { id, tier, title, seq, wait, start } */
  let waiting = []
  let seq = 0
  let timer = null
  const listeners = new Set()

  function readLimit() {
    try {
      const n = Number(JSON.parse(readFileSync(file, 'utf8')).limit)
      if (Number.isFinite(n) && n >= 1) return clamp(n)
    } catch {
      /* no file yet, or unreadable: the default */
    }
    return DEFAULT_LIMIT
  }

  const overloaded = () => load() > cores()
  const order = () => [...waiting].sort((a, b) => a.tier - b.tier || a.seq - b.seq)

  function status() {
    const sorted = order()
    return {
      limit,
      running: running.size,
      waiting: sorted.map((w, i) => ({ id: w.id, title: w.title, tier: TIER_LABEL[w.tier], position: i + 1 })),
      load: Math.round(load() * 100) / 100,
      cores: cores(),
      loadHigh: overloaded(),
      updatedAt: now(),
    }
  }

  function changed() {
    const sorted = order()
    const why = running.size >= limit ? `${running.size} of ${limit} sessions are running` : `the Mac is busy (load ${Math.round(load() * 10) / 10}, ${cores()} cores)`
    sorted.forEach((w, i) => {
      try {
        w.wait?.({ position: i + 1, total: sorted.length, why })
      } catch (err) {
        console.warn('[queue] wait callback failed:', err.message)
      }
    })
    const s = status()
    for (const fn of listeners) {
      try {
        fn(s)
      } catch (err) {
        console.warn('[queue] listener failed:', err.message)
      }
    }
  }

  function arm() {
    if (waiting.length && !timer) {
      timer = setInterval(drain, CHECK_MS)
      timer.unref?.()
    } else if (!waiting.length && timer) {
      clearInterval(timer)
      timer = null
    }
  }

  function launch(entry) {
    running.set(entry.id, { tier: entry.tier, title: entry.title, at: now() })
    try {
      entry.start()
    } catch (err) {
      running.delete(entry.id)
      throw err
    }
  }

  /** Start waiting sessions while there is a free slot and the Mac is not overloaded. */
  function drain() {
    while (waiting.length && running.size < limit && !overloaded()) {
      const next = order()[0]
      waiting = waiting.filter((w) => w !== next)
      try {
        launch(next)
      } catch (err) {
        console.warn(`[queue] "${next.title}" did not start:`, err.message)
        next.failed?.(err)
      }
    }
    arm()
    changed()
  }

  /**
   * Run `start` now if a slot is free and nothing is already waiting, else line
   * it up and call `wait({ position, total, why })` whenever its place changes.
   * `start` must lead to release(id) when the session ends. `failed(err)` is
   * called if a queued start throws later. Returns { queued }.
   */
  function submit({ id, tier = FIX, title = id, start, wait = null, failed = null }) {
    if (running.has(id) || waiting.some((w) => w.id === id)) throw new Error(`${id} is already in the queue.`)
    if (running.size < limit && !waiting.length) {
      launch({ id, tier, title, start })
      changed()
      return { queued: false }
    }
    if (waiting.length >= MAX_WAITING) throw new Error(`${waiting.length} sessions are already waiting; wait for some to start before adding more.`)
    waiting.push({ id, tier, title, seq: ++seq, start, wait, failed })
    arm()
    changed()
    return { queued: true }
  }

  /** A session ended (done, failed or stopped): its slot goes to the next in line. */
  function release(id) {
    if (!running.delete(id)) return false
    drain()
    return true
  }

  /** Take a waiting session out of the line. */
  function cancel(id) {
    const before = waiting.length
    waiting = waiting.filter((w) => w.id !== id)
    if (waiting.length === before) return false
    arm()
    changed()
    return true
  }

  function setLimit(n) {
    const v = Number(n)
    if (!Number.isFinite(v) || v < 1) throw new Error(`The limit has to be a number from 1 to ${MAX_LIMIT}.`)
    limit = clamp(v)
    try {
      const tmp = `${file}.tmp`
      writeFileSync(tmp, JSON.stringify({ limit }))
      renameSync(tmp, file)
    } catch (err) {
      console.warn('[queue] could not save the limit:', err.message)
    }
    drain()
    return limit
  }

  return {
    submit,
    release,
    cancel,
    setLimit,
    limit: () => limit,
    drain,
    status,
    isWaiting: (id) => waiting.some((w) => w.id === id),
    onChange(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}

export const queue = createQueue()
