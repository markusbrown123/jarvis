/**
 * JARVIS building Markus's projects himself (streams.mjs BUILT): the newer
 * ones with a base folder, and Automaton's client sites, whose runs work in
 * bases/sites and only read the Automaton repos.
 *
 * Each run is a background job in the project's base folder: it reads the
 * brief, does the next unticked milestone as far as it can without Markus,
 * ticks it and rewrites the Status line, commits that folder and pushes it.
 * What only Markus can do — a choice that's his, an account, photos, money —
 * comes back as NEED lines and goes on his Needs list, and the milestone is
 * marked "(waiting on Markus)" in the brief: later runs pass over it to the
 * next one that can move, until those needs are done or he notes an answer.
 * Only when nothing left can move does a run say BLOCKED, and the project
 * waits for him rather than guessing. What he says about a project goes into
 * its brief (note), so the next run has it.
 *
 * On its own it runs them side by side, each in its own lane: a project's
 * next run starts at least GAP after its own last one finished
 * (JARVIS_AUTOPILOT_GAP_MIN, default 120), one new start a tick so the
 * allowance is read between them, Markus's focus first when several are due,
 * and none while the 5-hour allowance is past 70%. Each project can be
 * paused; JARVIS_NO_AUTOPILOT=1 turns the whole thing off. Every run, and
 * every result, shows on the Projects page and in Jobs.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as hub from './store.mjs'
import { BUILT, SECRET_CMD, STREAMS, WAITING, baseDir, milestones } from './streams.mjs'
import { parseNeeds } from './needline.mjs'

const FILE = join(hub.DATA_DIR, 'autopilot.json')
const GAP = Math.max(1, Number(process.env.JARVIS_AUTOPILOT_GAP_MIN) || 120) * 60000
const TICK = 5 * 60000
const MAX_ALLOWANCE = 70

/**
 * The night shift. While Markus sleeps the allowance would otherwise sit
 * unused, and he asked for the work to go on while he sleeps and for the
 * credits to be used. So at night each project runs every NIGHT_GAP instead
 * of GAP, up to NIGHT_ALLOWANCE of the 5-hour window. The night ends at 5am
 * (JARVIS_NIGHT_HOURS, e.g. "1-6"), early enough that the window has room
 * again when he's up, and it keeps to the day pace if the weekly allowance is
 * already past WEEKLY_GUARD, so a busy week isn't run dry.
 */
const NIGHT_HOURS = (() => {
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(process.env.JARVIS_NIGHT_HOURS ?? '0-5')
  return m ? [Number(m[1]), Number(m[2])] : [0, 5]
})()
const NIGHT_GAP = Math.max(1, Number(process.env.JARVIS_AUTOPILOT_NIGHT_GAP_MIN) || 45) * 60000
const NIGHT_ALLOWANCE = 85
const WEEKLY_GUARD = 85

/** How hard to run right now: the day pace, or the night shift. */
export function pace(at = new Date(), windows = hub.snapshot().usage?.windows ?? {}) {
  const h = at.getHours()
  const [from, to] = NIGHT_HOURS
  const inNight = from <= to ? h >= from && h < to : h >= from || h < to
  const weekly = windows.seven_day?.usedPct
  if (inNight && !(typeof weekly === 'number' && weekly > WEEKLY_GUARD)) return { night: true, gap: NIGHT_GAP, maxAllowance: NIGHT_ALLOWANCE }
  return { night: false, gap: GAP, maxAllowance: MAX_ALLOWANCE }
}

const read = () => {
  try {
    return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}
  } catch {
    return {}
  }
}
let saved = { paused: {}, lastAt: {}, blocked: {}, ...read() }
const publishBlocked = () => hub.setBlockedProjects(BUILT.filter((p) => saved.blocked[p]))
const save = () => {
  writeFileSync(FILE, JSON.stringify(saved, null, 2))
  publishBlocked()
}
publishBlocked()

const streamOf = (project) => STREAMS.find((s) => s.project === project)
const jobsOf = (project) => Object.values(hub.snapshot().jobs).filter((j) => j.project === project && j.autopilot)
const running = (project) => jobsOf(project).some((j) => j.state === 'running' || j.state === 'queued' || j.state === 'cancel_requested')
/** What's waiting on Markus for this project (open, from these runs). */
const waiting = (project) => Object.values(hub.snapshot().items).filter((i) => i.id.startsWith(`${project}:need:`) && !['resolved', 'canceled'].includes(i.state))

/** Take the "(waiting on Markus)" marks off a project's milestones, so runs look at them again. */
function clearWaiting(project) {
  const file = join(baseDir(project), 'BRIEF.md')
  const body = readFileSync(file, 'utf8')
  const fresh = body.replace(/ *\(waiting on Markus\) *$/gim, '')
  if (fresh !== body) writeFileSync(file, fresh)
}

/**
 * One of a project's needs done since last time (marked Done, answered,
 * resolved — however it went): whatever there was waiting on Markus is worth
 * another look, and the project isn't stuck any more.
 */
function settle(project) {
  const open = waiting(project).map((i) => i.id)
  const before = saved.openNeeds?.[project]
  if (before && before.length === open.length && before.every((id) => open.includes(id))) return
  saved.openNeeds = { ...saved.openNeeds, [project]: open }
  if (before?.some((id) => !open.includes(id))) {
    clearWaiting(project)
    saved.blocked[project] = false
  }
  save()
}

/**
 * The milestone a run takes next: the first unticked one, passing over any a
 * run marked as waiting on Markus — so one thing only he can give doesn't
 * hold up the rest. The marks come off when he answers (note) or one of the
 * project's needs is done (settle).
 */
function nextFor(project) {
  settle(project)
  return milestones(streamOf(project).id).find((m) => !m.done && !m.waiting) ?? null
}

const today = () => new Date().toISOString().slice(0, 10)
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)

const BRIEF = (s, next, dir = baseDir(s.project)) => `You're working on Markus's "${s.name}" project, in its base folder (this directory). JARVIS runs this on his own, as part of building it; Markus follows the progress on his Projects page.

Read BRIEF.md and CLAUDE.md first, and whatever earlier runs left in this folder.

Do this milestone: "${next}". Do the real work — write the files, scripts or documents it needs here; research with sources where facts matter. Go as far as you can without Markus. Anything only he can give (a choice that's his, an account, photos, a login, money) you don't guess at: write it as a NEED line (below), and do the parts you can around it.

When you've finished or gone as far as you can:
1. In BRIEF.md tick the milestone if it's done ("- [x]"). If it can't go further without Markus, leave it unticked and end its line with "${WAITING}" — the next run takes the next milestone instead of coming back to it until he's answered. Add any next steps you now see as unticked "- [ ]" items under First milestones, and replace the line under "## Status" with one line on where it stands, dated ${today()}.
2. Save it — with the folder's full path, since a \`cd\` in one command carries into the next: \`git -C "${dir}" add .\`, then \`git -C "${dir}" commit -m "${s.id}: <what you did>" -- .\` (the \`-- .\` keeps the commit to this folder). Then, unless \`git -C "${dir}" rev-parse --abbrev-ref HEAD\` says main, \`git -C "${dir}" push\`. Don't pull, never push to main, never force-push. If the push is refused (GitHub has newer work), leave the commit here and say so: \`jarvis update\` brings the two together.
3. End with a short plain summary for Markus: what you did, and what's next.
4. Then, for each thing only Markus can do, one line exactly: "NEED: <the single action, as a short imperative> :: <one or two plain sentences saying exactly what to do, with the exact link, \`command\` or "words to say" inline> :: <why it matters, under 20 words>". If JARVIS can do or start any of it himself (open a signup page in Chrome, start a login, run a command), add ":: DO: <the request, as Markus would say it to JARVIS>", so JARVIS does it and asks only for the click that is truly Markus's (a login, a consent screen, a payment). Never point at a file or doc instead ("see kit/README.md"): a NEED that only does so is thrown away, so write the step itself. A step that adds a key or token is always \`${SECRET_CMD} set <NAME>\` (he types the value, hidden, and it goes into the Keychain; \`${SECRET_CMD} get <NAME>\` reads it back) — never a command with the value in it, and never a file.
5. If none of the milestones left can move without him — this one or any later one — a last line: "BLOCKED".

Never post, publish, upload, send messages or email, sign up for anything or pay. Keep to the brief's rules.`

/** What a run handed back: its NEED lines go on the Needs list. */
function takeResult(project, output, startedAt) {
  const s = streamOf(project)
  // BLOCKED was worked out before any answer Markus gave while it ran: that answer stands.
  const answered = (saved.noteAt?.[project] ?? 0) > startedAt
  saved.blocked[project] = /^\s*BLOCKED\s*$/m.test(output) && !answered
  if (answered) clearWaiting(project)
  save()
  const { needs, rejected } = parseNeeds(output, `${s.name} can't move further without it.`)
  for (const n of needs) {
    hub.upsertItem({
      id: `${project}:need:${slug(n.title)}`,
      source: 'jarvis',
      project,
      title: n.title,
      why: n.why,
      instructions: n.what,
      priority: 'P2',
      resumes: 'He carries on with the project at its next run. Tell him your answer ("Jarvis, for the YouTube channel …") or mark this Done.',
      ...(n.doIt && { actions: [{ kind: 'ask', label: 'Do it for me', value: n.doIt }] }),
    })
  }
  for (const r of rejected) {
    hub.activity({ source: 'jarvis', project, level: 'warn', title: `${s.name}: a run asked for something without saying what to do`, detail: `${r.reason}: ${r.line}` })
  }
}

/** Run the next milestone of one project now. Returns what happened, in words. */
export function work(project, { runner, by = 'markus' } = {}) {
  const s = streamOf(project)
  if (!s || !BUILT.includes(project)) return { started: false, why: `${project} isn't one JARVIS builds himself.` }
  if (running(project)) return { started: false, why: `Already working on ${s.name}.` }
  const next = nextFor(project)
  if (!next)
    return {
      started: false,
      why: milestones(s.id).some((m) => !m.done) ? `Everything left in ${s.name}'s brief is waiting on you (see Needs).` : `Every milestone in ${s.name}'s brief is done; add the next ones to it.`,
    }
  const startedAt = Date.now()
  const { id } = runner.start({
    title: `${s.name}: ${next.text}`.slice(0, 120),
    project,
    instructions: BRIEF(s, next.text),
    // In its base, wherever the project's other jobs run (Automaton's in its repo).
    cwd: baseDir(project),
    notify: 'phone',
    autopilot: true,
    origin: by === 'markus' ? 'user' : 'auto',
    onDone: (output) => takeResult(project, output, startedAt),
  })
  saved.lastAt[project] = Date.now()
  save()
  hub.activity({ source: 'jarvis', project, title: `${by === 'markus' ? 'Working on' : 'Autopilot: working on'} ${s.name} — ${next.text}` })
  return { started: true, id, milestone: next.text }
}

/** Markus's word on a project, into its brief for the next run. */
export function note(project, text) {
  const s = streamOf(project)
  if (!s || !BUILT.includes(project)) throw new Error(`${project} has no base to note it in.`)
  const file = join(baseDir(project), 'BRIEF.md')
  const body = readFileSync(file, 'utf8')
  // One line, so nothing in it can read as a heading or a milestone.
  const line = `- ${today()}: ${String(text).replace(/\s+/g, ' ').trim().slice(0, 1000)}`
  // An answer from him may be what a milestone was waiting on: they're all worth another look.
  const fresh = body.replace(/ *\(waiting on Markus\) *$/gim, '').replace(/\n*$/, '\n')
  if (/^## From Markus$/m.test(fresh)) writeFileSync(file, fresh.replace(/^## From Markus\n/m, `## From Markus\n${line}\n`))
  else writeFileSync(file, `${fresh.replace(/\n*$/, '\n')}\n## From Markus\n${line}\n`)
  // An answer from him: worth another run even if the last one was stuck (or ends stuck while this is new).
  saved.blocked[project] = false
  saved.noteAt = { ...saved.noteAt, [project]: Date.now() }
  save()
  return line
}

export function setPaused(project, paused) {
  if (!BUILT.includes(project)) throw new Error(`${project} isn't one JARVIS builds himself.`)
  saved.paused[project] = Boolean(paused)
  save()
}

/** Each base project's autopilot, for the Projects page. */
export function status() {
  return Object.fromEntries(
    BUILT.map((p) => [
      p,
      { paused: Boolean(saved.paused[p]), lastAt: saved.lastAt[p] ?? null, waiting: waiting(p).length, blocked: Boolean(saved.blocked[p] && waiting(p).length), off: Boolean(process.env.JARVIS_NO_AUTOPILOT), next: nextFor(p)?.text ?? null },
    ]),
  )
}

const CAL = 'automaton:need:cal-com-account-and-a-test-booking'
const KIT = 'automaton:need:put-the-kit-live'

/** The "Do it for me" request on the put-the-kit-live step: ANTHROPIC_API_KEY goes from the Keychain straight into Netlify's settings, never printed. */
const kitAsk = () =>
  `Put the Automaton site kit live for me: in bases/sites/kit run \`npx netlify-cli login\` (I'll click Authorize in the browser tab), then init the site (build command none, publish public, functions netlify/functions), set the environment variables from the kit README (generate the random ones with openssl; set ANTHROPIC_API_KEY with \`npx netlify-cli env:set ANTHROPIC_API_KEY "$(${SECRET_CMD} get ANTHROPIC_API_KEY)"\` so the value never shows, and if \`${SECRET_CMD} get ANTHROPIC_API_KEY\` says it's missing, ask me to run \`${SECRET_CMD} set ANTHROPIC_API_KEY\`), and deploy a draft. Ask me for a yes before \`npx netlify-cli deploy --prod\`.`

/** Once: the Cal.com and "put the kit live" needs, as two steps in order with the exact action in each. */
function rewriteSitesNeeds() {
  if (saved.needsFormat >= 2) return
  if (saved.needsFormat === 1) {
    // Already rewritten once: only the kit step's request changes (the key now comes from jarvis-secret).
    if (hub.getItem(KIT)) hub.upsertItem({ id: KIT, actions: [{ kind: 'ask', label: 'Do it for me', value: kitAsk() }] })
    saved.needsFormat = 2
    return save()
  }
  if (!hub.getItem(CAL) && !hub.getItem(KIT)) {
    saved.needsFormat = 2
    return save()
  }
  const resumes = 'He carries on with the project at its next run.'
  hub.upsertItem({
    id: CAL,
    source: 'jarvis',
    project: 'automaton',
    title: 'Sign up for Cal.com with Google',
    instructions:
      'Open https://app.cal.com/signup, continue with Google, and allow calendar access (that consent screen is the only click that is yours). Then tell JARVIS "Cal done" and he creates the Discovery call and Walkthrough demo event types and the webhook.',
    why: "Bookings from the sites can't reach your calendar until Cal.com exists.",
    resumes,
    actions: [
      { kind: 'open', label: 'Open Cal.com signup', url: 'https://app.cal.com/signup' },
      {
        kind: 'ask',
        label: 'Do it for me',
        value:
          'Start the Cal.com signup for me: open https://app.cal.com/signup in my Chrome and stop at the Google sign-in and calendar consent screen, which is mine to click. When I say "Cal done", create the Discovery call and Walkthrough demo event types (15 minutes, Cal Video) and the booking webhook to the kit\'s /api/booking, then check the join link and time zone with one test booking.',
      },
    ],
  })
  hub.upsertItem({
    id: KIT,
    source: 'jarvis',
    project: 'automaton',
    title: 'Authorize the Netlify login so JARVIS can put the kit live',
    instructions:
      'Say "go" and JARVIS runs `npx netlify-cli login`, which opens a browser tab where you click Authorize (the only click that is yours). He then does init, the environment variables and the deploy, and asks for your yes before the production deploy.',
    why: "The bot and booking can't reach any site until the kit is live.",
    resumes,
    after: CAL,
    actions: [
      {
        kind: 'ask',
        label: 'Do it for me',
        value:
          kitAsk(),
      },
    ],
  })
  hub.upsertItem({ id: 'automaton:need:cal-com-account-test-booking', state: 'canceled' }, { fromSource: false })
  saved.needsFormat = 2
  save()
}

export function start({ runner, writes = true }) {
  rewriteSitesNeeds()
  // Read-only (jarvis --safe), a run could plan but not save anything: not worth an allowance on its own.
  if (process.env.JARVIS_NO_AUTOPILOT || !writes) return
  const tick = () => {
    try {
      const { gap, maxAllowance } = pace()
      const used = hub.snapshot().usage?.windows?.five_hour?.usedPct
      if (typeof used === 'number' && used > maxAllowance) return
      const jobs = Object.values(hub.snapshot().jobs)
      // Each project's own lane: GAP after its last run finished, whatever the others are doing.
      const lastEnd = (p) => Math.max(0, ...jobs.filter((j) => j.autopilot && j.project === p).map((j) => j.updatedAt ?? 0))
      const stuck = (p) => saved.blocked[p] && waiting(p).length > 0
      // In BUILT's order, Markus's focus first; one start a tick.
      const next = BUILT.find((p) => !saved.paused[p] && !stuck(p) && !running(p) && Date.now() - lastEnd(p) >= gap && nextFor(p))
      if (next) work(next, { runner, by: 'autopilot' })
    } catch (err) {
      console.warn('[hub] autopilot:', err.message)
    }
  }
  setTimeout(tick, 2 * 60000).unref()
  setInterval(tick, TICK).unref()
}
