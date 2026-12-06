import { chime, CHIME_MS } from '../lib/sfx'
import { useHub } from './client'
import type { HubState } from './types'

/**
 * The attention chime: when JARVIS needs Markus, one short chime and one
 * pulse of the reactor. What counts: a new Needs item, a job finishing or
 * failing, a job or Claude Code session asking a question. (A restart being
 * needed has no signal in the hub's state yet; whoever adds one calls
 * `requestAttention()`, as will the speak-first feature.)
 *
 * It is output only, so it plays with the mic muted. It waits for him to finish
 * a sentence, rings at most once every 30 seconds, and merges whatever lands
 * together into that one chime. Nothing the keyboard does reaches it: it is
 * fire-and-forget oscillators with no key handler in sight.
 */

export const CHIME_GAP_MS = 30_000

type Controller = { request: () => void; busy: () => boolean }
let live: Controller | null = null
let pulseAt = 0

/** Everything in the hub right now that asks for Markus, one stable key each. */
export function attentionKeys(s: HubState, sessions: { id: string; approval: { id: string } | null }[] = []): Set<string> {
  const keys = new Set<string>()
  for (const i of Object.values(s.items ?? {})) {
    if (i.state === 'open' || i.state === 'in_progress' || i.state === 'verifying') keys.add(`item:${i.id}`)
  }
  for (const j of Object.values(s.jobs ?? {})) {
    if (j.state === 'completed' || j.state === 'failed') keys.add(`job:${j.id}:${j.state}`)
    else if (j.state === 'needs_markus' || j.state === 'waiting') keys.add(`ask:${j.id}:${j.state}`)
  }
  for (const c of sessions) if (c.approval) keys.add(`code:${c.id}:${c.approval.id}`)
  return keys
}

export function startAttention({ speaking, now = Date.now, every = 500 }: { speaking: () => boolean; now?: () => number; every?: number }) {
  const seen = new Set<string>()
  let primed = false
  let pending = false
  let lastAt = -Infinity
  let ringingUntil = 0

  const take = () => {
    const { state, code } = useHub.getState()
    if (!state) return
    const keys = attentionKeys(state, code.sessions)
    let fresh = false
    for (const k of keys) {
      if (seen.has(k)) continue
      seen.add(k)
      fresh = true
    }
    // What was already there when he started is in the briefing, not news.
    if (!primed) primed = true
    else if (fresh) pending = true
  }
  take()
  const off = useHub.subscribe((st, prev) => {
    if (st.state !== prev.state || st.code !== prev.code) take()
  })

  const timer = window.setInterval(() => {
    if (!pending) return
    if (!useHub.getState().prefs.attentionChime) {
      pending = false
      return
    }
    // Wait out his sentence, and the gap since the last chime.
    if (speaking() || now() - lastAt < CHIME_GAP_MS) return
    pending = false
    lastAt = now()
    ringingUntil = lastAt + CHIME_MS
    pulseAt = Date.now()
    chime(useHub.getState().prefs.chimeVolume)
  }, every)

  live = { request: () => (pending = true), busy: () => now() < ringingUntil }
  return () => {
    off()
    window.clearInterval(timer)
    live = null
  }
}

/** Ask for a chime and a pulse (merged and rate-limited like any other). */
export function requestAttention() {
  live?.request()
}

/** True while the chime is still ringing: speech holds off until it's done. */
export function attentionBusy() {
  return live?.busy() ?? false
}

/** 0..1, added to the reactor's level: one swell and fade after a chime. */
export function attentionPulse(at = Date.now()): number {
  const t = (at - pulseAt) / 1000
  if (t < 0 || t > 1.4) return 0
  return 0.7 * Math.sin(Math.min(1, t / 0.15) * (Math.PI / 2)) * Math.exp(-Math.max(0, t - 0.15) * 3.2)
}
