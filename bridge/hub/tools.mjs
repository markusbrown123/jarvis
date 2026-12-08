/**
 * JARVIS's view of the command center, as tools.
 *
 * So "what's running?", "what needs me?" or "how is Turbo doing?" are
 * answered from the same live data the dashboard shows — never from memory —
 * and "show me Sky Spire" moves the dashboard. Background jobs are started,
 * listed and cancelled here too.
 */

import { execFileSync, spawn } from 'node:child_process'
import { openSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import * as hub from './store.mjs'
import { mayRestart } from './restartguard.mjs'
import * as ledger from './expenses.mjs'
import { ledger as taskLedger } from './ledger.mjs'
import { queue } from './queue.mjs'
import * as memory from './memory.mjs'
import * as ideas from './ideas.mjs'
import * as builds from './builds.mjs'
import * as streams from './streams.mjs'
import * as review from './review.mjs'
import * as autopilot from './autopilot.mjs'
import * as leads from './leadengine.mjs'
import * as realestate from './reengine.mjs'
import * as outreach from './outreach.mjs'
import * as paper from './papertrade.mjs'
import * as pulse from './pulse.mjs'
import * as tradeReview from './tradereview.mjs'
import * as closing from './closing.mjs'
import * as consultant from './consult.mjs'
import { OUTCOMES } from '../../bases/sites/engine/lib/batch.mjs'
import { TRADES } from '../../bases/sites/engine/lib/score.mjs'
import { loadConfig, saveConfig } from './config.mjs'

const ok = (text) => ({ content: [{ type: 'text', text }] })

/** JARVIS's own checkout, for building and updating himself. */
const SELF = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const git = (...args) => execFileSync('git', args, { cwd: SELF, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000 }).trim()

/** The launcher, run on its own: it stops this bridge, so it mustn't be this bridge's child. */
function launcher(what, grant) {
  if (grant?.ok !== true) throw new Error('A restart needs Markus saying yes in his latest message.')
  const log = openSync(join(hub.DATA_DIR, 'self.log'), 'a')
  const child = spawn('bash', [join(SELF, 'bin', 'jarvis'), what], { cwd: SELF, detached: true, stdio: ['ignore', log, log], env: { ...process.env, PATH: `${process.env.PATH ?? ''}:/opt/homebrew/bin:/usr/local/bin` } })
  child.unref()
}

/** The brief for changing JARVIS himself, here (desk Claude Code in his own repo). */
const SELF_BUILD = (what) => `Markus asked for this change to JARVIS — this repo is JARVIS himself, running right now:

${what}

Do it the way this codebase does things: read CLAUDE.md and the docs it points to (docs/STATION.md, docs/COMMAND_CENTER.md), match the code around the change, and keep to what was asked.
Then check it: npx tsc -b, npx oxlint, npm run build — and fix whatever they report. Changes to the page reload by themselves; anything under bridge/ needs JARVIS restarted.
Then commit on the current branch with a clear message, git pull --rebase, and git push, so the copy on GitHub (and Claude in the cloud) has it. Never push to main, never force-push.
Never restart, update or reload JARVIS yourself (no jarvis restart, jarvis update, kill or launchctl): only Markus does, by saying so.
End with two short lines for Markus: what changed, and whether he should say "restart yourself".`

/** The session queue in words: the limit, what runs, who waits, and the Mac's load. */
function queueReport() {
  const q = queue.status()
  const line = `${q.running} of ${q.limit} heavy sessions running, ${q.waiting.length} waiting.`
  const wait = q.waiting.slice(0, 10).map((w) => `${w.position}. ${w.title} (${w.tier})`).join('\n')
  return `${line} Load ${q.load} on ${q.cores} cores${q.loadHigh ? ' (too busy to start queued ones)' : ''}.${wait ? `\n${wait}` : ''}`
}

function ago(ts) {
  if (!ts) return 'unknown'
  const m = Math.round((Date.now() - ts) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  return h < 36 ? `${h} h ago` : `${Math.round(h / 24)} days ago`
}

function until(ts) {
  if (!ts) return 'unknown'
  const m = Math.max(0, Math.round((ts - Date.now()) / 60000))
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}

function allowance(s) {
  const out = []
  for (const [name, label] of [['five_hour', '5-hour'], ['seven_day', 'weekly']]) {
    const w = s.usage.windows[name]
    if (!w) out.push(`${label} window: unavailable (no status line reading)`)
    else if (w.resetsAt && w.resetsAt < Date.now()) out.push(`${label} window: reset since the last reading; needs a fresh one`)
    else out.push(`${label} window: ${w.usedPct.toFixed(0)}% used, resets in ${until(w.resetsAt)} (read ${ago(w.observedAt)})`)
  }
  return out.join('; ')
}

/** The whole Needs list in a few words, naming only the one step to do next. */
function needsLine({ queue, next, held }) {
  const hold = [held.calls && `${held.calls} calls`, held.keys && `${held.keys} keys or payments`].filter(Boolean)
  const held_ = hold.length ? ` Held back: ${hold.join(', ')}.` : ''
  if (!next) return `NEEDS MARKUS: nothing to do now.${held_}`
  return `NEEDS MARKUS: ${queue.length} ${queue.length === 1 ? 'step' : 'steps'}, next: "${next.title}" [${next.priority}].${held_}`
}

function overview() {
  const s = hub.snapshot()
  const jobs = Object.values(s.jobs)
  const running = jobs.filter((j) => j.state === 'running')
  const need = hub.nextNeed()
  const recent = [...s.activity].reverse().slice(0, 6)
  const am = s.projects.automaton
  const fi = s.projects.finance
  const lines = [
    `TASK LEDGER (read this before saying where things stand; work that died or was never verified done must be named, not skipped):\n${taskLedger.statusReport()}`,
    `RUNNING (${running.length}): ${running.map((j) => `${j.taskId ?? j.id} "${j.title}" on ${j.worker ?? '?'}${j.stale ? ' (no heartbeat — may be stuck)' : ''}`).join('; ') || 'nothing'}`,
    needsLine(need),
    `RECENT: ${recent.map((a) => `${ago(a.ts)} ${a.title}`).join('; ')}`,
    `ALLOWANCE: ${allowance(s)}`,
    `AUTOMATON: site ${am?.site ? (am.site.ok ? 'up' : 'not answering') : 'unchecked'}; ${am?.sites ? `${am.sites.length} sites (${['needs_review', 'needs_edits', 'client_ready', 'deployed'].map((st) => `${am.sites.filter((x) => x.stage === st).length} ${st.replace('_', ' ')}`).join(', ')})` : `site pipeline unavailable (${am?.sitesError ?? 'no access'})`}`,
    `FINANCE: monitoring only, no broker connected; ${(fi?.services ?? []).map((x) => `${x.name} ${x.up ? 'running' : 'not running'}`).join(', ')}`,
  ]
  return lines.join('\n')
}

function project(name, detail) {
  const s = hub.snapshot()
  const jobs = Object.values(s.jobs).filter((j) => j.project === name)
  if (name === 'roblox') {
    const rb = s.projects.roblox
    if (!rb?.games) return `Roblox studio not read yet${rb?.error ? `: ${rb.error}` : ''}.`
    const needle = (detail ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
    const game = needle ? rb.games.find((g) => g.id.replace(/-/g, '').includes(needle) || g.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(needle)) : null
    if (game) {
      const gj = jobs.filter((j) => j.game === game.id && j.state !== 'completed')
      const done = jobs.filter((j) => j.game === game.id && j.state === 'completed').sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4)
      return [
        `${game.name} (${game.id})${game.active ? ' — the active game' : game.next ? ' — up next' : ''}.`,
        `Status: ${game.readmeStatus ?? 'unknown'}. Published: ${game.published ? 'yes' : 'no'}.`,
        `Last Studio playtest: ${game.playtest?.latest ? `${game.playtest.latest.date} — ${game.playtest.latest.heading} (${game.playtest.pass} PASS, ${game.playtest.fail} FAIL, ${game.playtest.runtimeVerified} runtime-verified)` : 'none'}.`,
        `Open tasks: ${gj.map((j) => `${j.taskId} ${j.title} [${j.state}${j.stale ? ', stale' : ''}] next: ${j.nextStep ?? '-'}`).join(' | ') || 'none'}.`,
        `Recently done: ${done.map((j) => `${j.taskId} ${j.title}`).join(' | ') || 'none in 3 days'}.`,
      ].join('\n')
    }
    return [
      `Active game ${rb.activeGame}, next ${rb.nextGame}. Repo ${rb.source?.commit.short} "${rb.source?.commit.subject}" pushed ${ago(rb.source?.commit.committedAt)}.`,
      `Games: ${rb.games.map((g) => `${g.name} (${g.tasks.running} running, ${g.tasks.queued} queued, ${g.tasks.blocked} blocked${g.playtest?.latest ? `, playtest ${g.playtest.latest.date}` : ''})`).join('; ')}.`,
      `Live gameplay preview: ${rb.live?.reason ?? 'unavailable'}`,
    ].join('\n')
  }
  if (name === 'automaton') {
    const am = s.projects.automaton
    if (!am) return 'Automaton not checked yet.'
    return [
      `automaton.llc ${am.site?.ok ? `up (${am.site.ms} ms)` : `not answering (${am.site?.status || am.site?.error})`}, checked ${ago(am.site?.checkedAt)}.`,
      am.repo?.commit ? `Repo ${am.repo.branch} @ ${am.repo.commit.short}, ${am.repo.changedFiles} uncommitted files.` : 'Repo not found on this Mac.',
      am.sites ? `Sites: ${am.sites.slice(0, 12).map((x) => `${x.name} [${x.stage}]`).join('; ')}.` : `Site pipeline unavailable: ${am.sitesError ?? 'no access'}.`,
      am.leads ? `Leads by stage: ${Object.entries(am.leads.byStage).map(([k, v]) => `${k} ${v}`).join(', ')}.` : `Leads unavailable: ${am.leadsError ?? 'no access'}.`,
      am.board ? `Task board: ${am.board.active.length} active (${am.board.active.slice(0, 5).join(', ')}).` : '',
    ].join('\n')
  }
  const fi = s.projects.finance
  if (!fi) return 'Finance not checked yet.'
  return [
    'Monitoring only — no broker, account or execution connection exists; there are no positions or P&L to report.',
    `Services: ${fi.services.map((x) => `${x.name} ${x.up ? 'running' : 'not running'} (${x.url})`).join('; ')}.`,
    `Research: ${fi.research.map((r) => `${r.name} ${r.commit ? `@ ${r.commit.short}` : 'not on this Mac'}`).join('; ')}.`,
    `Charts in the dashboard: ${fi.charts.map((c) => c.symbol).join(', ')} (TradingView widget, public data).`,
    `Quant View: ${fi.quantView?.url ?? 'not identified yet — waiting on Markus'}.`,
  ].join('\n')
}

const VIEWS = ['station', 'overview', 'projects', 'finance', 'automaton', 'needs', 'jobs', 'terminal', 'activity', 'settings']

export function hubServer({ emit, runner, phone, voice, sources, code }) {
  return createSdkMcpServer({
    name: 'jarvis_hub',
    version: '1.0.0',
    // Small and asked for constantly: always in the prompt, so a project
    // question never pays an extra tool-search round trip first.
    alwaysLoad: true,
    tools: [
      tool(
        'hub_overview',
        'Live command-center summary: the task ledger (work that died or is not verified done), running jobs, things that need Markus, recent activity, Claude allowance, and one line per project (Automaton, Finance; Roblox is paused and left out). Use this for any "what\'s going on / what\'s running / what needs me / how much usage is left" question instead of guessing.',
        {},
        async () => ok(overview()),
      ),
      tool(
        'hub_project',
        'Detail for one project from live data. project: automaton | finance.',
        { project: z.enum(['automaton', 'finance']), detail: z.string().optional() },
        async ({ project: p, detail }) => ok(project(p, detail)),
      ),
      tool(
        'dashboard_show',
        `Switch Markus's dashboard to a view: ${VIEWS.join(', ')}. Optionally open the immersive voice view. Use when he asks to see or open something.`,
        { view: z.enum(VIEWS), game: z.string().optional(), immersive: z.boolean().optional() },
        async ({ view, game, immersive }) => {
          let gameId = null
          if (game) {
            const needle = game.toLowerCase().replace(/[^a-z0-9]/g, '')
            gameId = hub.snapshot().projects.roblox?.games?.find((g) => g.id.replace(/-/g, '').includes(needle) || g.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(needle))?.id ?? null
          }
          emit('dash', { view, game: gameId, immersive: Boolean(immersive) })
          return ok(`Showing ${view}${gameId ? ` (${gameId})` : ''}.`)
        },
      ),
      tool(
        'pulse_status',
        'Axiom\'s Pulse, watched all day: brand-new tokens on sol, robinhood, ely, bnb, base, eth, hype, arc and ink, in Axiom\'s three columns (new pairs, final stretch, migrated), the most traded in each right now, and what launches like them did in the hours after they appeared (by column, chain, buyers vs sellers, liquidity). Public data only. Use for "what\'s on the pulse", "anything hot", "what\'s been working on new launches". chain: one of the nine to narrow it.',
        { chain: z.enum(Object.keys(pulse.CHAINS)).optional() },
        async ({ chain }) => ok(pulse.summary({ chain })),
      ),
      tool(
        'paper_status',
        'The paper-trading tournament: pretend money only, each strategy started with $40. Solana memecoins (Axiom-style costs), Hyperliquid perps, and launches off the Pulse, each market with a random control to beat. Without a strategy: the scoreboard and whether anything is ready for real money. With one (its id): its settings, open positions and last trades, each with why it was taken. Use for "how is the trading going", "how much have we made", "why did it buy that".',
        { strategy: z.string().optional() },
        async ({ strategy }) => ok(strategy ? paper.detail(strategy) ?? `No strategy called ${strategy}.\n\n${paper.summary()}` : paper.summary()),
      ),
      tool(
        'paper_strategy',
        'Try a new paper-trading strategy, or stop one. Pretend money only. action add: market meme (Solana memecoins; kind filter: minLiq, minAgeH, minBuyRatio, minVolH1, h1Min, h1Max, m5Min, h24Min) | perp (Hyperliquid; kind trend: fast, slow; breakout: lookback; both lev 1-5) | pulse (new launches; kind filter: stage new|stretch|migrated|any, chains "all" or e.g. "sol,base", minLiq, minBuyRatio, minBuyers, minAgeMin, maxAgeMin); every kind also tp, sl (percent) and maxHoldH. Settings left out keep their defaults; all are kept within sane bounds. Each new strategy gets its own $40. Use when Markus suggests an idea, or when the results or research suggest one worth testing. action stop: stop one (its id), with why in note.',
        {
          action: z.enum(['add', 'stop']),
          id: z.string().optional(),
          market: z.enum(['meme', 'perp', 'pulse']).optional(),
          kind: z.enum(['filter', 'trend', 'breakout', 'random']).optional(),
          params: z.record(z.union([z.number(), z.string()])).optional(),
          note: z.string().optional(),
        },
        async ({ action, id, market, kind, params, note }) => {
          try {
            if (action === 'stop') {
              const st = paper.retireStrategy(id ?? '', note || 'stopped by JARVIS')
              return ok(`Stopped ${st.id}; its open positions were closed on paper.`)
            }
            if (!market || !kind) return ok('Say which market (meme, perp, pulse) and kind.')
            const st = paper.addStrategy({ id, market, kind, params: params ?? {}, note: note ?? '' })
            return ok(`Started ${st.id} with $${paper.START_USD} of pretend money. Settings: ${JSON.stringify(st.params)}.`)
          } catch (e) {
            return ok(`Couldn't: ${e.message}`)
          }
        },
      ),
      tool(
        'paper_review',
        'Review the paper trading now instead of waiting for tonight: a background job reads the scoreboard, every strategy\'s trades and the Pulse trends, may search the web, then starts up to two new strategies and stops failing ones (pretend money only), and sends Markus the summary. Use for "review the trading", "what should we change", "learn from the results".',
        {},
        async () => {
          try {
            const r = tradeReview.run({ runner })
            return ok(r.started ? 'Reviewing the paper trading now in the background; the summary comes to your phone when it\'s done.' : r.why)
          } catch (e) {
            return ok(`Couldn't start it: ${e.message}`)
          }
        },
      ),
      tool(
        'paper_pause',
        'Pause or resume new paper trades (open ones are still managed: stops and targets keep working). paused: true or false.',
        { paused: z.boolean() },
        async ({ paused }) => {
          paper.setPaused(paused)
          return ok(paused ? 'Paper trading paused for new trades.' : 'Paper trading resumed.')
        },
      ),
      tool(
        'leads_status',
        'Automaton\'s lead engines, the trade businesses and the luxury real estate agents: how many were found, the shortlist, the open call batch (who, whether now is a good time to call them), who is interested, and the Google spend so far. Use for "who do I call", "how are the leads", "what\'s the batch".',
        {},
        async () => ok(`${leads.summary()}\n\n${realestate.summary()}`),
      ),
      tool(
        'leads_outcome',
        `Record how a call to a business went, when Markus tells you ("Garcia said yes", "no answer at Ace", "they said don't call again"). business: its name or part of it. outcome: ${OUTCOMES.join(' | ')} | meeting_booked (Miami outreach only: a meeting agreed, with its date in callback_at and the details in note). note: what they said, and where they agreed to receive the preview link. callback_at: for a callback or a meeting, the agreed time as an ISO date-time with offset. "Don't call" is final: record do_not_call straight away. A Miami outreach prospect's call is saved where the call desk saves it.`,
        { business: z.string(), outcome: z.enum([...OUTCOMES, 'meeting_booked']), note: z.string().optional(), callback_at: z.string().optional() },
        async ({ business, outcome, note, callback_at }) => {
          const engine = leads.findLead(business) ? leads : realestate.findLead(business) ? realestate : null
          const l = engine?.findLead(business)
          if (!l) {
            const m = await outreach.findLead(business).catch(() => null)
            if (!m) return ok(`No business matches "${business}". leads_status lists the open batches; outreach_status lists the Miami prospects.`)
            try {
              const saved = await outreach.callOutcome(m, outcome, { note: note ?? '', callbackAt: callback_at ?? null })
              return ok(`Recorded for ${m.business}: ${saved.toLowerCase()}.`)
            } catch (e) {
              return ok(`Couldn't record that: ${e.message}`)
            }
          }
          if (outcome === 'meeting_booked') return ok('meeting_booked is for Miami outreach prospects; for this business use interested or callback.')
          try {
            const after = engine.outcome(l.id, outcome, { note: note ?? '', callbackAt: callback_at ?? null })
            return ok(`Recorded for ${after.name}: ${outcome.replace(/_/g, ' ')}${after.outcome && after.outcome !== outcome ? ` (now ${after.outcome})` : ''}.`)
          } catch (e) {
            return ok(`Couldn't record that: ${e.message}`)
          }
        },
      ),
      tool(
        'outreach_status',
        'Miami outreach (Markus\'s local pilot of Miami developers and exotic rental fleets): current stage counts and the all-time history (signals, drafts, sends, replies, meetings, proposals, wins), what changed since the last report, what is overdue, and one next action per active deal. Use for "how is the Miami outreach", "who replied", "what do I need to decide".',
        {},
        async () => ok(await outreach.summary()),
      ),
      tool(
        'outreach_record',
        'Record what happened with a Miami outreach prospect when Markus tells you (no mailbox is connected, so replies come from him): replied, meeting, proposal, won, closed (a bounce or a dead end, with why in note) or opted-out (they asked not to be contacted: record it at once; that address is never contacted again in any campaign). Also next_date: the agreed date of the next step (YYYY-MM-DD, New York). business: its name or part of it. Never use it to claim an email was sent.',
        { business: z.string(), stage: z.enum(['replied', 'meeting', 'proposal', 'won', 'closed', 'opted-out']).optional(), note: z.string().optional(), next_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() },
        async ({ business, stage, note, next_date }) => {
          const m = await outreach.findLead(business).catch(() => null)
          if (!m) return ok(`No Miami prospect matches "${business}".`)
          try {
            if (stage) await outreach.record(m, stage, note ?? '')
            if (next_date) await outreach.setNext(m, next_date)
            return ok(`${m.business}: ${[stage && `now ${stage}`, next_date && `next step on ${next_date}`].filter(Boolean).join(', ') || 'nothing to change'}.`)
          } catch (e) {
            return ok(`Couldn't record that: ${e.message}`)
          }
        },
      ),
      tool(
        'outreach_scout',
        'Start the Miami outreach prospect scout as a background job: it researches developer announcements, permits, construction updates, brokerage launches and rental fleet news around Miami, Brickell, Miami Beach and Sunny Isles, from public sources only, and JARVIS adds what is new as research leads (deduplicated). It contacts no one. focus: optional, e.g. "Sunny Isles new towers". Use when Markus asks to find more Miami prospects.',
        { focus: z.string().optional() },
        async ({ focus }) => {
          if (!outreach.installed()) return ok('The Miami outreach pilot is not installed.')
          try {
            const { id } = runner.start({ ...outreach.scoutJob(focus ?? ''), project: 'automaton', onDone: () => void outreach.tick() })
            return ok(`Started the scout (job ${id}). New prospects land as research once it finishes.`)
          } catch (e) {
            return ok(`Not started: ${e.message}`)
          }
        },
      ),
      tool(
        'outreach_write',
        'Start the Miami outreach writer as a background job: it verifies each research lead\'s detail on its source and writes a short first email (one verified detail, one concrete improvement, one low-pressure question, no unverified links). Drafts land on Needs for Markus to review; nothing is sent. ids: optional lead ids to redraft; default all research leads.',
        { ids: z.array(z.number()).optional() },
        async ({ ids }) => {
          if (!outreach.installed()) return ok('The Miami outreach pilot is not installed.')
          await outreach.tick()
          const job = outreach.writerJob(ids ?? null)
          if (!job) return ok('No Miami leads are waiting for a draft.')
          try {
            const { id } = runner.start({ ...job, project: 'automaton', onDone: () => void outreach.tick() })
            return ok(`Started the writer (job ${id}). The drafts land on Needs for you to review.`)
          } catch (e) {
            return ok(`Not started: ${e.message}`)
          }
        },
      ),
      tool(
        'leads_setup',
        `Where the lead engines search. For the trade businesses (the default engine): towns (each like "Trenton, NJ") and trades (${Object.keys(TRADES).join(', ')}). For luxury real estate agents and brokerages (engine "realestate"): towns only, starting with ${realestate.STARTING_TOWNS.join('; ')} when none are given; this is also what starts that engine searching, so use it only when Markus says to start or change it. Optional max_requests caps each weekly Google search (default 30, about $1). Use when Markus says where or what kind of businesses to look for.`,
        {
          engine: z.enum(['trades', 'realestate']).optional(),
          towns: z.array(z.string()).optional(),
          trades: z.array(z.enum(Object.keys(TRADES))).optional(),
          max_requests: z.number().int().min(1).max(100).optional(),
        },
        async ({ engine, towns, trades, max_requests }) => {
          const cap = max_requests ? { maxRequests: max_requests } : {}
          if (engine === 'realestate') {
            const cfg = realestate.setConfig({ armed: true, ...(towns?.length ? { areas: towns } : {}), ...cap })
            void realestate.tick()
            return ok(`Searching ${cfg.areas.join('; ')} for luxury real estate agents and brokerages, at most ${cfg.maxRequests} Google requests a week.`)
          }
          if (!towns?.length || !trades?.length) return ok('The trade engine needs at least one town and one trade. For real estate, say engine "realestate".')
          const cfg = leads.setConfig({ areas: towns, trades, ...cap })
          void leads.tick()
          return ok(`Searching ${cfg.areas.join('; ')} for ${cfg.trades.join(', ')}, at most ${cfg.maxRequests} Google requests a week.`)
        },
      ),
      tool(
        'close_prepare',
        'When an interested business is ready to buy: create their agreement link (plan launch or premium, one-time and monthly price in dollars) in the site kit. They read and agree to it, pay by card, then fill in their details; JARVIS builds the site for Markus to review and publish. Returns the link and the close page for Markus to send himself. Never send it yourself.',
        { business: z.string(), plan: z.enum(['launch', 'premium']), one_time_usd: z.number().min(0).max(100000), monthly_usd: z.number().min(0).max(10000).optional() },
        async ({ business, plan, one_time_usd, monthly_usd }) => {
          const l = leads.findLead(business)
          if (!l) return ok(`No business matches "${business}".`)
          try {
            const after = await closing.prepareAgreement(l.id, { plan, oneTimeUsd: one_time_usd, monthlyUsd: monthly_usd ?? 0 })
            return ok(`Agreement link for ${after.name} is ready (on Needs, with a copy button): ${after.client.agreementUrl}. Close page: ${closing.closeUrl(l.id)}.`)
          } catch (e) {
            return ok(`Couldn't create it: ${e.message}`)
          }
        },
      ),
      tool(
        'leads_search_now',
        'Run a lead engine\'s Google search now instead of waiting for the weekly one (spends Google Places requests, never more than the cap), then score, shortlist, build previews and open a batch. engine: "trades" (default) or "realestate" (only once it has been set up with leads_setup). Use when Markus asks to find leads now.',
        { engine: z.enum(['trades', 'realestate']).optional() },
        async ({ engine }) => ok((await (engine === 'realestate' ? realestate : leads).tick({ discover: true })).detail),
      ),
      tool(
        'needs_done',
        'Mark an item on Markus\'s Needs Markus list as Done, so it leaves the list for good (it stays gone after restarts, even if the studio queue still lists it). Use when he says something is done or to take it off the list. title: the item\'s title or a distinctive part of it, from hub_overview.',
        { title: z.string() },
        async ({ title }) => {
          const item = hub.dismissItem(title)
          return ok(item ? `Marked done: ${item.title}.` : `No single open item matches "${title}". Check hub_overview for the exact title.`)
        },
      ),
      tool(
        'needs_skip',
        'Skip the step Markus is looking at on his Needs list: it moves behind the others for a while and the next most important one shows. Use when he says skip, not now, or next. Then say only the new top step from hub_overview.',
        {},
        async () => {
          const item = hub.skipItem()
          if (!item) return ok('Nothing to skip: no step is waiting on him.')
          const { next } = hub.nextNeed()
          return ok(`Skipped: ${item.title}. ${next ? `Next: ${next.title}.` : 'Nothing else is waiting.'}`)
        },
      ),
      tool(
        'needs_testing_finished',
        'Record that Markus has finished testing the sites and demos, which lets the "Call ..." items (businesses to phone) show on his Needs list, last. ONLY when he says testing is finished; finished=false hides them again. Never decide this yourself.',
        { finished: z.boolean() },
        async ({ finished }) => ok(hub.setTestingFinished(finished) ? 'Noted: calls to businesses now show on his list, last.' : 'Noted: calls to businesses are hidden again until he says testing is done.'),
      ),
      tool(
        'job_start',
        'Start a long piece of work as a background job (research, reading a codebase, writing a report, a multi-step check) so the conversation stays free. It runs as its own agent in that project\'s folder with the same read/write permissions as you, and shows on the dashboard with live progress. Say briefly that it has started; do not wait for it. Never use it for sending messages, deploying, publishing or payments.',
        {
          title: z.string().describe('Short title shown on the dashboard'),
          project: z.enum(['automaton', 'finance', ...streams.BASE_PROJECTS, 'other']),
          instructions: z.string().describe('Complete, standalone instructions for the job'),
          notify: z.enum(['phone', 'urgent', 'call']).optional().describe('Text Markus\'s phone the result even if he is at the dashboard ("phone"), or also raise an urgent alert and ring him if it fails ("urgent"), or text and ring him when it finishes or fails ("call"). Use "phone" when he asks to be told when it is done, and "call" when he says "call me when it is done".'),
        },
        async ({ notify, ...args }) => {
          try {
            const { id, cwd, queued } = runner.start({ ...args, notify: notify ?? null })
            if (queued) return ok(`Queued background job ${id}: ${queue.limit()} heavy sessions are already running, so it is number ${hub.getJob(id)?.queuePosition ?? '?'} in line and starts by itself when a slot frees. It shows on the Jobs page.`)
            return ok(`Started background job ${id} in ${cwd}. It shows on the dashboard; it keeps running whatever happens in this conversation.`)
          } catch (err) {
            return ok(`Not started: ${err.message}`)
          }
        },
      ),
      tool(
        'hands_control',
        'Turn hand tracking on or off. On = the webcam runs and Markus\'s index finger becomes a cursor (pinch to click or drag a blade, open palm to scroll); video is processed on this Mac only. Only turn it on when he asks for it ("turn on hand control"), and turn it off when he asks or says he is done.',
        { enabled: z.boolean() },
        async ({ enabled }) => {
          emit('hands', { enabled })
          return ok(enabled ? 'Hand tracking is starting; the camera indicator shows while it is on.' : 'Hand tracking is off and the camera is released.')
        },
      ),
      tool(
        'update_mode',
        'Update mode: the interface shows only the blue reactor on a black screen, with no intro and the microphone muted, and stays that way across page reloads. Use when Markus says "update mode on" (builds are about to restart and refresh everything) or "update mode off" (back to the normal interface and opening).',
        { enabled: z.boolean() },
        async ({ enabled }) => {
          emit('updatemode', { enabled })
          return ok(enabled ? 'Update mode is on: the screen goes to the reactor alone, muted.' : 'Update mode is off: the normal interface is coming back.')
        },
      ),
      tool(
        'focus_mode',
        'Focus mode: a clean work layout. The room, reactor and decorative panels go away, leaving the conversation on the left, what is running now on the right and a slim top bar. Use when Markus says "focus mode on" / "let me work" / "clean view" (enabled true) or "focus mode off" / "bring the room back" (enabled false). It never leaves the conversation.',
        { enabled: z.boolean() },
        async ({ enabled }) => {
          emit('focusmode', { enabled })
          return ok(enabled ? 'Focus mode is on: just the conversation and what is running.' : 'Focus mode is off: the room is back.')
        },
      ),
      tool(
        'desk_rgb',
        'The desk\'s RGB lighting in the room: the light strips, keyboard glow and the light over the desk. Use when Markus says "make the desk purple", "desk lights cyan", "rainbow desk" / "cycle the desk lights" (mode cycle, optionally a speed 1-100) or "desk lights off" / "back to normal" (mode off). color is a name (cyan, purple, red, green, warm white, white, blue, pink, orange, yellow, teal) or #rrggbb. Remembered across reloads.',
        { color: z.string().optional(), mode: z.enum(['solid', 'cycle', 'off']).optional(), speed: z.number().min(1).max(100).optional() },
        async ({ color, mode, speed }) => {
          emit('deskrgb', { color, mode, speed })
          return ok(mode === 'off' ? 'The desk lights are back to JARVIS\'s own colours.' : mode === 'cycle' ? 'The desk lights are cycling through the rainbow.' : `The desk lights are ${color ?? 'on'}.`)
        },
      ),
      tool(
        'room_lights',
        'The room\'s lights: the house\'s ceiling lights and the desk\'s light, like a Hue app. Use when Markus says "dim the lights to thirty percent" (level 30), "lights up" / "full brightness" (level 100), "lights off" (on false) / "lights on" (on true), "warmer" / "cooler" or "make it cosy" (warmth 0-100, 0 warmest, 100 coolest), "dimmer" / "brighter" with no number (adjust), "desk light to 50" (zone desk, level 50) or a scene: Bright, Relax, Evening, Night, Cinema ("movie mode" is Cinema). This is the room\'s light level only; the desk\'s colour is desk_rgb. Remembered across reloads.',
        {
          level: z.number().min(0).max(100).optional(),
          on: z.boolean().optional(),
          warmth: z.number().min(0).max(100).optional(),
          scene: z.enum(['Bright', 'Relax', 'Evening', 'Night', 'Cinema']).optional(),
          zone: z.enum(['ceiling', 'desk']).optional(),
          adjust: z.enum(['dimmer', 'brighter', 'warmer', 'cooler']).optional(),
        },
        async ({ level, on, warmth, scene, zone, adjust }) => {
          emit('roomlight', { level, on, warmth, scene, zone, adjust })
          return ok(
            scene ? `The room lights are on the ${scene} scene.` : on === false ? 'The room lights are off.' : level !== undefined ? `The ${zone ?? 'room'} lights are at ${Math.round(level)} percent.` : 'The room lights are adjusted.',
          )
        },
      ),
      tool(
        'job_list',
        'List background and project jobs with their state, stage and last update.',
        { include_finished: z.boolean().optional() },
        async ({ include_finished }) => {
          const jobs = Object.values(hub.snapshot().jobs)
            .filter((j) => include_finished || !['completed', 'canceled'].includes(j.state))
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, 20)
          const list = jobs.map((j) => `${j.id} "${j.title}" [${j.state}${j.stale ? ', stale' : ''}] ${j.stage ?? ''} — ${ago(j.updatedAt)}${j.output ? ` — result: ${j.output.slice(0, 300)}` : ''}`).join('\n') || 'No jobs.'
          return ok(`${list}\n\nSESSION QUEUE:\n${queueReport()}\n\nTASK LEDGER:\n${taskLedger.statusReport()}`)
        },
      ),
      tool(
        'session_limit',
        'How many heavy Claude sessions (desk Claude Code, self builds, background jobs, project work) may run at once; the rest wait in a line and start by themselves, Markus\'s focus first, and only while the Mac is not overloaded. Use when he says "allow five sessions at once", "run two at a time", "raise / lower the session limit" (limit 1-24), or asks how many run at once or what is queued (omit limit). Changing it never stops anything already running; it only decides new starts. It is also in Settings.',
        { limit: z.number().int().min(1).max(24).optional() },
        async ({ limit }) => {
          if (limit === undefined) return ok(queueReport())
          try {
            queue.setLimit(limit)
            return ok(`Done: up to ${queue.limit()} sessions at once from now on. Nothing already running was touched.\n${queueReport()}`)
          } catch (err) {
            return ok(`Not changed: ${err.message}`)
          }
        },
      ),
      tool(
        'job_cancel',
        'Cancel a background job JARVIS started (id from job_list; omit to cancel the most recent running one). Only JARVIS\'s own jobs can be cancelled from here — Roblox studio tasks and Claude Code sessions are stopped where they run.',
        { id: z.string().optional() },
        async ({ id }) => {
          const jobs = Object.values(hub.snapshot().jobs)
          const target = id ? jobs.find((j) => j.id === id) : jobs.filter((j) => j.source === 'jarvis' && j.state === 'running').sort((a, b) => b.updatedAt - a.updatedAt)[0]
          if (!target) return ok('No matching running job.')
          if (target.cancel !== 'supported') return ok(`${target.title} can't be cancelled from here (${target.source}); it has to be stopped where it runs.`)
          return ok(hub.cancelJob(target.id) ? `Cancellation requested for "${target.title}". It shows as cancelled once it has actually stopped.` : 'It had already finished.')
        },
      ),
      tool(
        'expense_log',
        `Log a business expense Markus told you about (or that is on a receipt he sent). Only log what he actually said or what the receipt clearly shows — never guess an amount; if the amount or vendor is unclear, ask instead. date is YYYY-MM-DD (default today). business: ${ledger.BUSINESSES.join(' | ')}. category: ${ledger.CATEGORIES.join(' | ')} (ai = Claude/OpenAI/ElevenLabs etc; hosting = Netlify/Supabase/domains; software = other subscriptions). Confirm back in one short line with the amount, vendor and business.`,
        {
          amount: z.number().positive(),
          vendor: z.string(),
          business: z.enum(ledger.BUSINESSES),
          category: z.enum(ledger.CATEGORIES),
          date: z.string().optional(),
          currency: z.string().optional().describe('ISO code, default USD'),
          note: z.string().optional(),
          recurring: z.enum(['monthly', 'yearly']).optional(),
          receipt: z.string().optional().describe('Receipt file path, when logging from a receipt photo'),
        },
        async (args) => {
          try {
            const e = ledger.addExpense({ ...args, source: 'jarvis' })
            const m = ledger.summarize(ledger.inPeriod('this-month').filter((x) => x.business === e.business))
            return ok(`Logged ${ledger.describe(e)}. ${e.business} this month: ${ledger.money(m.total)} across ${m.count}.`)
          } catch (err) {
            return ok(`Not logged: ${err.message}`)
          }
        },
      ),
      tool(
        'expense_report',
        'Business spending from the ledger: totals by business and category, and the entries. period: this-month | last-month | this-year | all | YYYY-MM. Optional business/category filters. Use for any "how much did I spend / what are my expenses" question — never estimate.',
        { period: z.string().optional(), business: z.enum(ledger.BUSINESSES).optional(), category: z.enum(ledger.CATEGORIES).optional() },
        async ({ period = 'this-month', business, category }) => {
          const list = ledger.listExpenses({ period, business, category })
          if (!list.length) return ok(`No expenses logged for ${period}${business ? ` in ${business}` : ''}${category ? ` (${category})` : ''}.`)
          const sum = ledger.summarize(list)
          const fmt = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${ledger.money(v)}`).join(', ')
          return ok(
            [
              `${period}: ${ledger.money(sum.total)} in ${sum.count} expenses${sum.currencies.length > 1 ? ` (mixed currencies: ${sum.currencies.join(', ')} — totals are not converted)` : ''}.`,
              `By business: ${fmt(sum.byBusiness)}.`,
              `By category: ${fmt(sum.byCategory)}.`,
              `Entries:\n${list.slice(0, 40).map(ledger.describe).join('\n')}`,
            ].join('\n'),
          )
        },
      ),
      tool(
        'expense_fix',
        'Correct or delete a logged expense by id (ids are in expense_report). Use when Markus says an entry is wrong. delete=true removes it.',
        { id: z.string(), delete: z.boolean().optional(), amount: z.number().positive().optional(), vendor: z.string().optional(), business: z.enum(ledger.BUSINESSES).optional(), category: z.enum(ledger.CATEGORIES).optional(), date: z.string().optional(), note: z.string().optional() },
        async ({ id, delete: del, ...patch }) => {
          try {
            if (del) return ok(ledger.deleteExpense(id) ? `Deleted ${id}.` : `No expense ${id}.`)
            return ok(`Updated ${ledger.describe(ledger.updateExpense(id, patch))}.`)
          } catch (err) {
            return ok(`Not changed: ${err.message}`)
          }
        },
      ),
      tool(
        'streams',
        'The streams of work Markus and you are doing, each with its status from its base: real estate AI video walkthroughs, the YouTube automation channel, high-end client websites (Automaton), Roblox games for kids, MNQ trading and the portfolio (Finance, monitoring only), and the AI virtual influencer. Use for "what are we working on", "where are we with …", "what\'s next". For the detail of one, stream_brief.',
        {},
        async () => ok(streams.STREAMS.map((s) => `${s.id} · ${s.name} — ${s.line}. Status: ${streams.status(s.id)}`).join('\n')),
      ),
      tool(
        'stream_brief',
        'The full brief for one stream: what it is, how it works, the first milestones, the rules, its status. Read it before advising on or starting work on that stream. id: ' + streams.STREAMS.map((s) => s.id).join(' | '),
        { id: z.enum(streams.STREAMS.map((s) => s.id)) },
        async ({ id }) => {
          const b = streams.brief(id)
          return ok(b ? b.text : `No brief written for ${id}.`)
        },
      ),
      tool(
        'project_work',
        `Work on one of the projects you build yourself, now: a background job does the next milestone in its brief, in its folder, and it shows on the Projects page. project: ${streams.BUILT.join(' | ')}. Use for "work on the YouTube channel", "build the real estate one", "work on the client sites", "get going on the projects" (one call per project).`,
        { project: z.enum(streams.BUILT) },
        async ({ project }) => {
          const r = autopilot.work(project, { runner })
          return ok(r.started ? `Working on it now: ${r.milestone}. It shows on the Projects page and reaches your phone when it's done.` : r.why)
        },
      ),
      tool(
        'project_note',
        `Put what Markus said about one of these projects into its brief, so the next run builds on it: a choice he made, an answer to something it needed, a change of direction. project: ${streams.BUILT.join(' | ')}. Use his words.`,
        { project: z.enum(streams.BUILT), note: z.string() },
        async ({ project, note }) => {
          try {
            autopilot.note(project, note)
            return ok('Noted in its brief.')
          } catch (err) {
            return ok(`Not noted: ${err.message}`)
          }
        },
      ),
      tool(
        'project_autopilot',
        `Pause or resume your own work on one of these projects (you work on them side by side by yourself). project: ${streams.BUILT.join(' | ')}.`,
        { project: z.enum(streams.BUILT), on: z.boolean() },
        async ({ project, on }) => {
          autopilot.setPaused(project, !on)
          return ok(on ? 'Back on: I will keep working on it.' : 'Paused: I will leave it until you say.')
        },
      ),
      tool(
        'idea_save',
        `Put an idea of Markus's on the Ideas board at the desk, in his words as he said them. Use whenever he says "I have an idea", "idea:", "what if we…" or "note this idea". project: ${ideas.PROJECTS.join(' | ')}. Confirm in a few words and offer to develop it.`,
        { idea: z.string(), project: z.enum(ideas.PROJECTS).optional() },
        async ({ idea, project }) => {
          try {
            const i = ideas.add({ text: idea, project, source: 'voice' })
            return ok(`On the board (${i.id}).`)
          } catch (err) {
            return ok(`Not saved: ${err.message}`)
          }
        },
      ),
      tool(
        'idea_list',
        `The Ideas board: each idea's id, title, project and state (${ideas.STATES.join(', ')}), newest first. Use before developing or updating one.`,
        { state: z.enum(ideas.STATES).optional() },
        async ({ state }) => {
          const list = ideas.list().filter((i) => !state || i.state === state)
          if (!list.length) return ok(state ? `No ${state} ideas.` : 'The board is empty.')
          return ok(list.slice(0, 40).map((i) => `${i.id} · ${i.state} · ${i.project} · ${i.title}${i.notes ? ' (has notes)' : ''}`).join('\n'))
        },
      ),
      tool(
        'idea_develop',
        'Work on an idea from the board: add your notes (the angle worth taking, the first three steps, what it needs, the main risk, rough time or cost — from what you know of his projects and numbers, not generic advice) and/or move it along (developing, building, done, parked). The notes show at the desk; speak only the headline and the next step.',
        { id: z.string(), notes: z.string().optional(), state: z.enum(ideas.STATES).optional(), project: z.enum(ideas.PROJECTS).optional() },
        async ({ id, notes, state, project }) => {
          try {
            const i = ideas.update(id, { addNotes: notes, state, project })
            return ok(`Updated: ${i.title} (${i.state}).`)
          } catch (err) {
            return ok(`Not updated: ${err.message}`)
          }
        },
      ),
      tool(
        'desk_code',
        `Have Claude Code do something in one of Markus's project folders, at the desk where he can watch it work and answer it: start a session (task + project: ${ideas.PROJECTS.join(' | ')}) or continue one (session id from a previous call). Use when he says "have Claude Code…", "build this", or hands an idea over to be built. It works with the same permissions you have. Don't wait for it: say it has started at the desk.`,
        { task: z.string(), project: z.enum(ideas.PROJECTS).optional(), session: z.string().optional() },
        async ({ task, project, session }) => {
          if (!code) return ok('The desk terminal is not running.')
          try {
            const s = session ? code.send(session, task) : code.start({ project: project ?? 'other', prompt: task })
            if (s.state === 'queued') return ok(`Queued at the desk (session ${s.id}): number ${s.queuePosition} in line, and it starts by itself when a slot frees.`)
            return ok(`Claude Code is on it at the desk (session ${s.id}, in ${s.cwd}).`)
          } catch (err) {
            return ok(`Couldn't start it: ${err.message}`)
          }
        },
      ),
      tool(
        'self_build',
        'Change JARVIS himself, here on this Mac, now: a desk Claude Code session in his own repo builds it while Markus watches, checks it compiles, commits and pushes it. Use for small or urgent changes to his own interface, voice, gestures, tools or station, when Markus wants to watch, or when he says "do it here". For big work (a new project, new models or scenes, a large feature) or "send it to the cloud", use cloud_build. Write `what` as a full brief: what to add or change, how it should behave, where it shows. Say it has started at the desk; don\'t wait for it.',
        { what: z.string() },
        async ({ what }) => {
          if (!code) return ok('The desk terminal is not running.')
          try {
            const s = code.start({ project: 'jarvis', prompt: SELF_BUILD(what) })
            if (s.state === 'queued') return ok(`Queued at the desk (session ${s.id}): number ${s.queuePosition} in line, and the build starts by itself when a slot frees.`)
            return ok(`Building it into myself at the desk (session ${s.id}). When it's done, "restart yourself" loads anything that needs it.`)
          } catch (err) {
            return ok(`Couldn't start it: ${err.message}`)
          }
        },
      ),
      tool(
        'cloud_build',
        'Send a change to JARVIS himself to Claude Code in the cloud: it becomes a GitHub issue on his repo (label jarvis-build); a scheduled cloud session builds and tests it (screenshots included), pushes it and closes the issue — within the hour. It shows in Jobs, and Markus hears when it\'s done or if it has a question. Use for bigger work (a new project, new models or scenes, a large feature), when he says "send it to the cloud", or when he\'s away from the desk. `title` is short; `what` is the full brief: what to build, how it should behave, where it shows, anything he said about how it should look.',
        { title: z.string(), what: z.string() },
        async ({ title, what }) => {
          try {
            const b = await builds.request({ title, request: what })
            return ok(`Sent to the cloud: issue #${b.number} (${b.url}). It's picked up within the hour; I'll tell you when it's built.`)
          } catch (err) {
            return ok(`Couldn't send it: ${err.message}`)
          }
        },
      ),
      tool(
        'self_review',
        'Look back at yourself: a background job reads what Markus has asked you for over the last week, checks it against your own code and docs, saves what it learns about how he likes things done, and sends what is missing and buildable to Claude in the cloud (at most two). Use when he says "review yourself", "what have I asked you for that you haven\'t done", "learn from this week". It also runs by itself each night. The builds land on your branch; he still decides when you update yourself.',
        { days: z.number().int().min(1).max(30).optional() },
        async ({ days }) => {
          try {
            const r = review.run({ runner, days: days ?? 7 })
            return ok(r.started ? 'Reviewing myself now, as a background job. The result and anything I send to the cloud will show in Jobs and reach your phone.' : r.why)
          } catch (err) {
            return ok(`Not started: ${err.message}`)
          }
        },
      ),
      tool(
        'self_update',
        'Update JARVIS to the newest version on GitHub (what the cloud built, or fixes pushed for him): pulls it, installs what changed and restarts him — he goes quiet for about a minute. ONLY when Markus has just said "update yourself" (or yes to your question about it) in his latest message; a finished build is never a reason to call this. Says first if there\'s nothing new, or if local changes would be in the way.',
        {},
        async () => {
          const may = mayRestart()
          if (!may.ok) return ok(may.why)
          try {
            if (git('status', '--porcelain')) return ok('There are changes here that aren\'t committed yet, so I won\'t pull over them. Have them committed first (or run git stash).')
            const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
            git('fetch', '-q', 'origin', branch)
            const n = Number(git('rev-list', '--count', `HEAD..origin/${branch}`))
            if (!n) return ok('Already up to date.')
            launcher('update', may)
            return ok(`${n} new change${n === 1 ? '' : 's'}. Updating now — back in about a minute.`)
          } catch (err) {
            return ok(`Couldn't check for updates: ${err.message}`)
          }
        },
      ),
      tool(
        'self_restart',
        'Restart JARVIS on this Mac to load changes made to himself (the bridge side of a self_build). He goes quiet for about a minute. ONLY when Markus has just said "restart yourself" (or yes to your question about it) in his latest message; a self_build saying it needs one only means you ASK him. Never on your own, never from a job or an earlier yes.',
        {},
        async () => {
          const may = mayRestart()
          if (!may.ok) return ok(may.why)
          launcher('restart', may)
          return ok('Restarting — back in about a minute.')
        },
      ),
      tool(
        'memory_save',
        'Remember something for good — it survives restarts and is shown to you at the start of every session. One short factual sentence, written so it makes sense on its own later (who/what/where, numbers and names exact). topic: one word like automaton, roblox, trading, tradingview, quantview, tradovate, business, personal, setup.',
        { fact: z.string(), topic: z.string().optional() },
        async ({ fact, topic }) => {
          try {
            const f = memory.remember({ text: fact, topic, source: 'jarvis' })
            return ok(`Saved (${f.id}).`)
          } catch (err) {
            return ok(`Not saved: ${err.message}`)
          }
        },
      ),
      tool(
        'learn_lesson',
        'Write down a lesson so you never repeat a mistake. Use it whenever Markus corrects you, says you got something wrong, or something you tried failed — and when a job or approach worked notably well. State the rule to follow next time, concretely ("Before quoting Automaton numbers, call hub_project — I guessed once and was wrong"). project: automaton, finance, roblox, jarvis or general.',
        { lesson: z.string(), project: z.enum(['automaton', 'finance', 'roblox', 'jarvis', ...streams.BASE_PROJECTS, 'general']).optional() },
        async ({ lesson, project }) => {
          try {
            const f = memory.remember({ text: lesson, topic: project && project !== 'general' ? `lesson:${project}` : 'lesson', source: 'jarvis' })
            return ok(`Lesson kept (${f.id}). It is in front of you from now on.`)
          } catch (err) {
            return ok(`Not kept: ${err.message}`)
          }
        },
      ),
      tool(
        'memory_recall',
        'Search everything you remember: saved facts and every past conversation (voice and phone), including ones from before restarts. Use for "do you remember…", "what did I say about…", or anything not in the memory you were started with.',
        { query: z.string() },
        async ({ query }) => {
          const r = memory.recall(query)
          if (!r.facts.length && !r.turns.length) return ok(`Nothing on file about "${query}".`)
          const when = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
          return ok(
            [
              r.facts.length ? `Saved facts:\n${r.facts.map((f) => `- (${f.id}) [${f.topic}] ${f.text}`).join('\n')}` : '',
              r.turns.length ? `From past conversations:\n${r.turns.map((t) => `- ${when(t.ts)} ${t.role === 'user' ? 'Markus' : 'You'}: ${t.text.slice(0, 400)}`).join('\n')}` : '',
            ]
              .filter(Boolean)
              .join('\n\n'),
          )
        },
      ),
      tool(
        'memory_forget',
        'Delete a saved fact by id (ids come from memory_recall). Use when Markus says to forget something, or when a fact is replaced by a newer one.',
        { id: z.string() },
        async ({ id }) => ok(memory.forget(id) ? `Forgot ${id}.` : `No saved fact ${id}.`),
      ),
      tool(
        'finance_set_quant_view',
        'Record what "Quant View" is once Markus says (its name, and its link if he gives one), so the finance dashboard shows and links it. Only what he actually said — never guess a URL.',
        { name: z.string(), url: z.string().optional(), note: z.string().optional() },
        async ({ name, url, note }) => {
          if (url && !/^https?:\/\/\S+$/.test(url)) return ok('Not saved: that link is not a web address.')
          const cfg = loadConfig()
          cfg.finance.quantView = { name: name.slice(0, 80), url: url ?? cfg.finance.quantView?.url ?? null, note: note?.slice(0, 300) ?? null }
          saveConfig(cfg)
          await sources?.finance?.refresh?.()
          memory.remember({ text: `Quant View is ${name}${url ? ` (${url})` : ''}${note ? ` — ${note}` : ''}.`, topic: 'quantview', source: 'jarvis' })
          return ok(`Quant View set to ${name}${url ? ` (${url})` : ''}; the finance page shows it now.`)
        },
      ),
      tool(
        'consult_chatgpt',
        'A second opinion from Markus\'s ChatGPT (OpenAI Codex CLI, read-only, answers in text only: it cannot change files or send, post, deploy, pay or trade anything). Use before recommending on a plan, a decision or a hard problem. question: what you want its view on, with your own leaning. context: the facts it needs (it knows nothing of Markus\'s setup; no keys or passwords). rounds 1-3: each extra round makes it challenge its own answer. Takes up to a couple of minutes a round. Weigh its answer against your own and give Markus one brief combined recommendation; never read its raw output aloud.',
        { question: z.string(), context: z.string().optional(), rounds: z.number().int().min(1).max(consultant.MAX_ROUNDS).optional() },
        async ({ question, context, rounds }) => ok(await consultant.consult({ question, context, rounds })),
      ),
      tool(
        'phone_notify',
        'Message Markus\'s phone (Telegram; urgent also goes through Pushover, which repeats and breaks through Do Not Disturb). Use when he asks you to text/remind/alert him, or for something genuinely time-critical. urgent=true only for real emergencies or when he explicitly asks for an urgent alert. Never for routine chatter.',
        { message: z.string(), title: z.string().optional(), urgent: z.boolean().optional() },
        async ({ message, title, urgent }) => {
          if (!phone) return ok('The phone link is not running.')
          const r = await phone.notify({ title: title ?? 'JARVIS', message, urgent: Boolean(urgent), force: true })
          return ok(r.sent.length ? `Sent via ${r.sent.join(' + ')}${r.silent ? ' (silently — quiet hours)' : ''}.` : 'Not sent: no phone channel is set up yet (Settings → Phone).')
        },
      ),
      tool(
        'phone_call',
        'Ring Markus on his own phone (only his; the number is fixed in the config and cannot be changed here). Use when he asks to be called, or when he is out and must come back or decide something that cannot wait for a text. It says your `message` aloud and takes one short spoken answer (yes, no, later, or a short instruction); the outcome (answered, voicemail, no answer) goes on the activity feed and his answer is texted to him. If he does not pick up it falls back to a text, and an urgent call is retried once. `message`: one or two short sentences in your voice stating what is needed and the single next step. Never put a password, key, token, code or link in it. urgent=true only for a real emergency or when he says urgent: non-urgent calls are held 11pm to 8am New York (texted instead), and at most a few calls go out a day. Never for routine news. For "call me when X is done", start X with job_start notify "call" instead.',
        { reason: z.string().describe('Why, in a few words (shown on the activity feed)'), message: z.string(), urgent: z.boolean().optional() },
        async ({ reason, message, urgent }) => {
          if (!voice) return ok('The phone link is not running.')
          const r = await voice.call({ reason, message, urgent: Boolean(urgent) })
          if (r.dryRun) return ok(`Dry run: logged the call instead of dialling. It would say: ${r.said}`)
          if (r.placed) return ok('Ringing him now. The outcome goes on the activity feed, and if he does not pick up I will text him.')
          return ok(`Not rung (${r.held}). ${r.held === 'nothing to say' ? '' : 'I texted him instead.'}`.trim())
        },
      ),
    ],
  })
}
