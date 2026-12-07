/**
 * Background jobs JARVIS starts himself.
 *
 * Each is its own agent session, separate from the conversation: talking to
 * him, interrupting him or telling him to stop talking never touches one. The
 * job's progress goes into the hub (stage = the tool it is using, heartbeat on
 * every message), and cancelling one aborts that session — the job shows
 * "cancellation requested" until the session has actually stopped, and only
 * then "canceled".
 *
 * The same permission gate as the conversation applies: read-only unless the
 * bridge was started with writes enabled.
 */

import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { query } from '@anthropic-ai/claude-agent-sdk'
import * as hub from './store.mjs'
import * as memory from './memory.mjs'
import { ledger } from './ledger.mjs'
import { SEED } from './ledger-seed.mjs'
import { expand, loadConfig } from './config.mjs'
import { BASE_PROJECTS, baseDir, priorities } from './streams.mjs'
import { queue, tierFor } from './queue.mjs'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

// Runaway guard: the queue (queue.mjs) limits how many run at once; starts per
// minute are limited too, so a loop that starts, fails and restarts jobs can't
// churn through sessions or fill the line.
const START_WINDOW_MS = 60_000
const START_BURST = 16

/** Where a job for this project should run: its local repo if there is one. */
export function cwdFor(project) {
  const cfg = loadConfig()
  const pick = (cands = []) => cands.map(expand).find((p) => p && existsSync(join(p, '.git')))
  // JARVIS's own repo, for work on himself.
  if (project === 'jarvis') return REPO
  if (project === 'automaton') return pick(cfg.automaton.repoCandidates) ?? homedir()
  if (project === 'roblox') {
    const repo = pick(cfg.roblox.repoCandidates)
    return repo && existsSync(join(repo, cfg.roblox.studioPath)) ? join(repo, cfg.roblox.studioPath) : repo ?? homedir()
  }
  if (project === 'finance') return pick(cfg.finance.services.flatMap((s) => s.repoCandidates ?? [])) ?? homedir()
  // The newer streams work in their base (bases/<project>), inside JARVIS's own repo.
  if (BASE_PROJECTS.includes(project)) return baseDir(project)
  return homedir()
}

export function createRunner({ model, effort, canUseTool, mcpServers }) {
  const recentStarts = []

  // A job of ours still marked running from before a restart (jarvis update,
  // restart, a reboot) can't be: its session went with the old bridge. Left
  // as it was, it would read "running" for good and hold the autopilot up. The
  // same for one still waiting in the queue, which was only in memory.
  for (const j of Object.values(hub.snapshot().jobs)) {
    if (j.worker === 'JARVIS background agent' && ['running', 'cancel_requested', 'queued'].includes(j.state))
      hub.upsertJob({ id: j.id, state: j.state === 'cancel_requested' ? 'canceled' : 'failed', stage: j.state === 'queued' ? 'stopped: JARVIS restarted before it started' : 'stopped: JARVIS restarted mid-run', queuePosition: null, updatedAt: Date.now() })
  }
  // The dashboard's view of the line, now and on every change.
  queue.onChange((s) => hub.setQueue(s))
  hub.setQueue(queue.status())
  // The same for the task ledger: what was running is marked died, once, before anything new starts.
  ledger.recover()
  ledger.seed(SEED)

  /**
   * `onDone(output)` is called with the job's final text when it finishes properly.
   * It runs now if there is a free slot, otherwise it is queued (state "queued")
   * and starts by itself when its turn comes. `origin` is 'auto' for what JARVIS
   * starts on his own, which waits behind what Markus asked for.
   */
  function start({ title, project = 'other', instructions, notify = null, onDone = null, autopilot = false, cwd: at = null, origin = 'user' }) {
    // Roblox is paused (bases/PRIORITIES.md): nothing, however it was triggered, starts a job for it.
    if (project === 'roblox') throw new Error('Roblox is paused; no new Roblox jobs are started.')
    const nowMs = Date.now()
    while (recentStarts.length && nowMs - recentStarts[0] > START_WINDOW_MS) recentStarts.shift()
    if (recentStarts.length >= START_BURST) {
      throw new Error(`${recentStarts.length} background jobs were started in the last minute; wait a bit before starting more.`)
    }
    recentStarts.push(nowMs)
    const id = `jarvis:${Date.now().toString(36)}`
    const cwd = at ?? cwdFor(project)
    const now = Date.now()
    const base = {
      id,
      source: 'jarvis',
      project,
      title,
      worker: 'JARVIS background agent',
      summary: instructions.slice(0, 400),
      cwd,
      cancel: 'supported',
      notify,
      // Started by JARVIS's own autopilot on a project (autopilot.mjs).
      autopilot,
      createdAt: now,
    }
    ledger.record({ id, kind: 'job', title, request: instructions, owner: autopilot ? 'jarvis autopilot' : 'jarvis', project, cwd, status: 'queued' })
    const abort = new AbortController()
    const { queued } = queue.submit({
      id,
      title,
      tier: tierFor({ project, title, text: instructions, origin }),
      start: () => launch({ ...base, abort, instructions, onDone }),
      wait: ({ position, total, why }) => {
        const first = !hub.getJob(id)
        hub.upsertJob({ ...base, state: 'queued', queuePosition: position, stage: `queued — ${position} of ${total} in line (${why})` })
        if (first) hub.registerCanceller(id, () => dequeue(id))
      },
      failed: (err) => {
        hub.forgetCanceller(id)
        settle(id, 'died', 'failed', `Error: ${String(err?.message ?? err).slice(0, 200)}`)
        hub.upsertJob({ id, state: 'failed', stage: `error: ${String(err?.message ?? err).slice(0, 200)}`, queuePosition: null, updatedAt: Date.now() })
      },
    })
    return { id, cwd, queued }
  }

  /** Whichever way the job ends, the ledger hears it once; a job that reached `done` or `died` is not touched again. */
  const settle = (id, status, outcome, note = null) => {
    if (['running', 'queued'].includes(ledger.get(id)?.status)) ledger.update(id, { status, outcome, note })
  }

  /** Cancelling a job that has not started: out of the line, and it says so. */
  function dequeue(id) {
    queue.cancel(id)
    settle(id, 'done', 'canceled', 'Canceled on request before it started.')
    hub.forgetCanceller(id)
    hub.upsertJob({ id, state: 'canceled', stage: 'canceled before it started', queuePosition: null, updatedAt: Date.now() })
  }

  /** The job's session itself: called by the queue once a slot is free. */
  function launch({ abort, instructions, onDone, ...base }) {
    const { id, title, project, cwd } = base
    const now = Date.now()
    hub.upsertJob({
      ...base,
      state: 'running',
      stage: 'starting',
      queuePosition: null,
      expectsHeartbeat: true,
      staleAfterMs: 10 * 60000,
      heartbeatAt: now,
      updatedAt: now,
    })
    hub.registerCanceller(id, () => abort.abort())
    ledger.update(id, { status: 'running' })
    const session = query({
      prompt: instructions,
      options: {
        abortController: abort,
        cwd,
        model,
        effort,
        maxTurns: 120,
        settingSources: [],
        permissionMode: 'default',
        mcpServers,
        systemPrompt: {
          type: 'preset',
          preset: 'claude_code',
          // What JARVIS has learned and knows goes into every job, and every
          // job hands back what it learned — so the work improves run to run.
          append:
            'You are running as a background job for JARVIS, Markus’s assistant. Nobody is watching this session live. ' +
            'Do the task, then end with a short plain-language result: what you did, what you found, and anything Markus must do. ' +
            'After the result, add one line per lesson worth keeping for next time — a mistake you made and fixed, a dead end, ' +
            'something that worked notably well, a fact about the project you had to dig for — each starting exactly with "LESSON: ". ' +
            'Skip lessons if there are none. ' +
            'Never send messages, emails or calls, never deploy, publish or pay, and never touch live customer data.' +
            priorities() +
            memory.promptBlock({ conversation: false }),
        },
        canUseTool,
      },
    })
    ;(async () => {
      let lastText = ''
      try {
        for await (const msg of session) {
          const at = Date.now()
          if (msg.type === 'assistant') {
            for (const block of msg.message?.content ?? []) {
              if (block.type === 'text' && block.text.trim()) {
                lastText = block.text.trim()
                hub.term(`job:${title}`, lastText, 'text')
                const line = lastText.split('\n').map((l) => l.trim()).filter(Boolean).pop() ?? ''
                hub.upsertJob({ id, last: line.slice(0, 200), heartbeatAt: at, updatedAt: at })
              }
              if (block.type === 'tool_use') {
                ledger.noteTool(id, block.name, block.input)
                const what = block.input?.description ? ` — ${String(block.input.description).slice(0, 80)}` : ''
                hub.upsertJob({ id, stage: `using ${block.name}${what}`, heartbeatAt: at, updatedAt: at })
                hub.term(`job:${title}`, `${block.name.replace(/^mcp__\w+?__/, '')}${what}`, 'tool')
              }
            }
          }
          if (msg.type === 'result') {
            hub.observeRequest({
              id: msg.uuid,
              inputTokens: msg.usage?.input_tokens ?? 0,
              outputTokens: msg.usage?.output_tokens ?? 0,
              cacheReadTokens: msg.usage?.cache_read_input_tokens ?? 0,
              cacheWriteTokens: msg.usage?.cache_creation_input_tokens ?? 0,
              costUsd: msg.total_cost_usd ?? 0,
            })
            const okResult = msg.subtype === 'success' && !msg.is_error
            if (okResult) settle(id, 'done', 'completed')
            else settle(id, 'died', 'failed', `Ended early: ${msg.subtype}`)
            const output = String(msg.result ?? lastText)
            if (okResult && onDone) {
              try {
                onDone(output)
              } catch (err) {
                console.warn(`[hub] job "${title}" follow-up failed:`, err.message)
              }
            }
            // Keep what it learned, and the result itself, in JARVIS's memory.
            for (const m of output.matchAll(/^\s*LESSON:\s*(.+)$/gm)) {
              try {
                memory.remember({ text: m[1].trim(), topic: project === 'other' ? 'lesson' : `lesson:${project}`, source: `job:${title}` })
              } catch {
                /* an empty lesson line */
              }
            }
            memory.logTurn({ channel: 'job', role: 'jarvis', text: `Background job "${title}" (${project}) ${okResult ? 'finished' : 'ended early'}: ${output.slice(0, 3500)}` })
            hub.upsertJob({
              id,
              state: okResult ? 'completed' : 'failed',
              stage: okResult ? 'finished' : `ended: ${msg.subtype}`,
              output: String(msg.result ?? lastText).slice(-4000),
              heartbeatAt: at,
              updatedAt: at,
            })
          }
        }
      } catch (err) {
        const at = Date.now()
        if (abort.signal.aborted) settle(id, 'done', 'canceled', 'Canceled on request before it finished.')
        else settle(id, 'died', 'failed', `Error: ${String(err?.message ?? err).slice(0, 200)}`)
        hub.upsertJob(
          abort.signal.aborted
            ? { id, state: 'canceled', stage: 'stopped on request', output: lastText.slice(-2000), updatedAt: at }
            : { id, state: 'failed', stage: `error: ${String(err?.message ?? err).slice(0, 200)}`, output: lastText.slice(-2000), updatedAt: at },
        )
      } finally {
        // An abort that lands between messages can end the stream without
        // throwing; the job still has to say it stopped.
        if (abort.signal.aborted) settle(id, 'done', 'canceled', 'Canceled on request before it finished.')
        else settle(id, 'died', 'failed', 'The session ended without a result.')
        const job = hub.getJob(id)
        if (job && (job.state === 'running' || job.state === 'cancel_requested')) {
          hub.upsertJob({ id, state: abort.signal.aborted ? 'canceled' : 'failed', stage: abort.signal.aborted ? 'stopped on request' : 'ended without a result', updatedAt: Date.now() })
        }
        hub.forgetCanceller(id)
        queue.release(id)
      }
    })()
  }

  return { start }
}
