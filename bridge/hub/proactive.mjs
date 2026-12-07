/**
 * JARVIS speaks first.
 *
 * Watches the hub and the desk's Claude Code sessions and, when something
 * finishes, fails, gets stuck or needs Markus (a new Needs item, a cloud build's
 * question, a desk session waiting on a decision), says one short line:
 *
 *   - page open and he is at it: the line goes to the page, which speaks it
 *     (output only, so a muted microphone does not matter) and shows a toast;
 *   - page closed, hidden, or idle past the Settings "Go Clean after idle"
 *     time: a text through phone.notify instead; and a call (phone_call, never
 *     urgent, so voicecall.mjs's night hold and daily cap apply) only for a
 *     genuine blocker, and only once he has been gone for the phone's away time.
 *
 * Events landing within thirty seconds of the last line are batched into the
 * next one, and at most ten lines go out an hour. A desk session or job with no
 * progress for ten minutes is "stuck", once per stall. Quiet hours are the
 * phone's (Settings → Phone); the switch is Settings → Proactive talk
 * (phone.proactive). Anything naming Ridge Rd or Furman St is dropped before it
 * is said or sent, whatever the date.
 *
 * What phone.mjs's own reporter already texts when he is away (a job of
 * JARVIS's finishing or failing, a P1/P2 Needs item) is not texted twice.
 */

import { isBlocked } from './blocked.mjs'
import { scrub, spoken } from './voicecall.mjs'
import { inQuietHours } from './phone.mjs'

export const SETTLE_MS = 2000
export const BATCH_MS = 30_000
export const STUCK_MS = 10 * 60_000
export const ACK_MS = 5000
export const PER_HOUR = 10
const SWEEP_MS = 60_000
const OPEN = 1

/** The held names, whatever the date: isBlocked with time 0 is always inside the hold. */
const named = (...parts) => isBlocked(parts.filter((p) => typeof p === 'string').join(' '), 0)

/** A title as it is said: no paths, links or file names, short. */
export function plain(title) {
  let t = String(title ?? '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\S*\/\S*/g, ' ')
    .replace(/\b[\w.-]+\.(?:mjs|cjs|tsx?|jsx?|json|md|css|html?|py|sh|swift|lua|ya?ml|toml|webp|png|jpe?g|avif)\b/gi, ' ')
    .replace(/^cloud build:\s*/i, '')
    .replace(/[`*_#>"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (t.length > 70) t = t.slice(0, 70).replace(/\s+\S*$/, '').replace(/[,;:\s]+$/, '')
  return t || 'a task'
}

const SUBJECT = { job: 'the job', desk: 'the desk session', build: 'the cloud build' }
const RANK = { decision: 0, question: 0, needs: 0, failed: 1, stuck: 2, done: 3 }

const phrase = (e) => {
  const t = SUBJECT[e.subject] ? `${SUBJECT[e.subject]} ${e.title}` : e.title
  switch (e.kind) {
    case 'done':
      return `${t} is finished`
    case 'failed':
      return `${t} failed`
    case 'stuck':
      return `${t} has made no progress for ten minutes`
    case 'decision':
      return `${t} is waiting on your decision`
    case 'question':
      return `${t} has a question for you`
    default:
      return e.subject ? `${t} needs you` : `you are needed: ${e.title}`
  }
}

/** One short line in his voice for a batch: "Sir, ..." in one or two sentences. */
export function describe(events) {
  if (!events.length) return ''
  const list = [...events].sort((a, b) => RANK[a.kind] - RANK[b.kind])
  const parts = list.slice(0, 3).map(phrase)
  const more = list.length - 3
  const body = more > 0 ? `${parts.join(', ')}, and ${more} more` : parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]
  return spoken(`Sir, ${body}.`)
}

/**
 * createProactive({ hub, code, room, notify, call })
 *   hub     the store (subscribe, snapshot, nextNeed, activity)
 *   code    the desk's sessions (subscribe)
 *   room    the open pages (all, target, sendTo, size)
 *   notify  phone.notify;  call  voice.call
 * The rest is for tests.
 */
export function createProactive({ hub, code, room, notify, call, quiet = () => inQuietHours(), now = () => Date.now(), timers = { set: setTimeout, clear: clearTimeout } }) {
  const seen = new Set()
  const waiting = new Map()
  let queue = []
  let timer = null
  let lastFlush = -Infinity
  let said = []
  let ackSeq = 0

  const snap = () => hub.snapshot()
  const on = () => snap().phone?.proactive !== false
  const log = (title, detail = '', level = 'info') => hub.activity({ source: 'jarvis', project: 'jarvis', title, detail, level })

  // ------------------------------------------------------------ events

  /** Whether phone.mjs's reporter texts this kind of thing right now, so it is not texted twice. */
  const reporterTexts = (s, kind) => {
    const p = s.phone
    if (!p?.telegram?.paired || !p.reports?.[kind]) return false
    return p.reportWhen === 'always' || now() - (s.presence?.lastSeenAt ?? 0) > (p.awayMinutes ?? 10) * 60000
  }

  function push(ev) {
    if (seen.has(ev.key)) return
    seen.add(ev.key)
    if (seen.size > 2000) for (const k of [...seen].slice(0, 500)) seen.delete(k)
    if (!on() || named(ev.title, ...(ev.names ?? []))) return
    queue.push({ ...ev, title: plain(ev.title) })
    if (timer) return
    timer = timers.set(flush, Math.max(SETTLE_MS, lastFlush + BATCH_MS - now()))
  }

  let primed = false
  const jobBase = (j) => `job:${j.id}`
  function onHub(s) {
    if (!primed) {
      for (const j of Object.values(s.jobs)) if (['completed', 'failed', 'needs_markus'].includes(j.state)) seen.add(`${jobBase(j)}:${j.state}`)
      for (const i of Object.values(s.items)) if (i.state === 'open') seen.add(`item:${i.id}`)
      primed = true
      return
    }
    for (const j of Object.values(s.jobs)) {
      if (j.state === 'running' || j.state === 'queued' || j.state === 'retrying') {
        seen.delete(`${jobBase(j)}:completed`)
        seen.delete(`${jobBase(j)}:failed`)
        seen.delete(`${jobBase(j)}:needs_markus`)
        continue
      }
      const subject = String(j.id).startsWith('build:') ? 'build' : 'job'
      const names = [j.project, j.stage, j.cwd]
      if (j.state === 'completed' && j.source === 'jarvis') push({ key: `${jobBase(j)}:completed`, kind: 'done', subject, title: j.title, names, covered: reporterTexts(s, 'jobs') })
      else if (j.state === 'failed') push({ key: `${jobBase(j)}:failed`, kind: 'failed', subject, title: j.title, names, covered: j.source === 'jarvis' && reporterTexts(s, 'jobs') })
      else if (j.state === 'needs_markus') push({ key: `${jobBase(j)}:needs_markus`, kind: subject === 'build' ? 'question' : 'needs', subject, title: j.title, names, blocker: true })
    }
    const visible = new Set(hub.nextNeed().queue.map((i) => i.id))
    for (const i of Object.values(s.items)) {
      if (i.state !== 'open' || !['P1', 'P2'].includes(i.priority) || !visible.has(i.id)) continue
      push({
        key: `item:${i.id}`,
        kind: 'needs',
        title: i.title,
        names: [i.project, i.why, i.instructions],
        blocker: i.priority === 'P1' && i.urgent !== true,
        covered: reporterTexts(s, 'needs'),
      })
    }
  }

  // Desk sessions: what state each is in, what it last said, when it last moved.
  const deskState = new Map()
  const deskLine = new Map()
  const deskMoved = new Map()
  const deskInfo = new Map()
  function onCode(e) {
    if (e.op === 'gone') {
      for (const m of [deskState, deskLine, deskMoved, deskInfo]) m.delete(e.id)
      return
    }
    const m = e.session
    if (!m) return
    deskInfo.set(m.id, { title: m.title, names: [m.project, m.cwd] })
    deskMoved.set(m.id, now())
    if (e.op === 'line') return void deskLine.set(m.id, e.line)
    if (e.op !== 'meta') return
    const before = deskState.get(m.id)
    deskState.set(m.id, m.state)
    if (m.state === 'approval' && before !== 'approval' && m.approval) {
      push({ key: `desk:${m.id}:${m.approval.id}`, kind: 'decision', subject: 'desk', title: m.title, names: [m.project, m.cwd, m.approval.tool], blocker: true })
    } else if (m.state === 'ready' && (before === 'working' || before === 'approval')) {
      const last = deskLine.get(m.id)
      if (last?.text === 'Stopped.') return
      push({ key: `desk:${m.id}:${m.updatedAt}`, kind: last?.kind === 'error' ? 'failed' : 'done', subject: 'desk', title: m.title, names: [m.project, m.cwd] })
    }
  }

  /** No progress for ten minutes: a desk session that is working, or a job that is running. */
  function sweep() {
    const t = now()
    for (const [id, state] of deskState) {
      const moved = deskMoved.get(id) ?? t
      if (state === 'working' && t - moved > STUCK_MS) push({ key: `stuck:${id}:${moved}`, kind: 'stuck', subject: 'desk', title: deskInfo.get(id)?.title, names: deskInfo.get(id)?.names })
    }
    for (const j of Object.values(snap().jobs)) {
      if ((j.state !== 'running' && j.state !== 'retrying') || j.worker === 'Claude Code (cloud)' || j.source === 'roblox') continue
      const moved = j.heartbeatAt ?? j.updatedAt ?? t
      if (t - moved > Math.max(STUCK_MS, j.staleAfterMs ?? 0)) push({ key: `stuck:${j.id}:${moved}`, kind: 'stuck', subject: 'job', title: j.title, names: [j.project, j.stage, j.cwd] })
    }
  }

  // ------------------------------------------------------------ delivery

  async function flush() {
    timer = null
    const batch = queue
    queue = []
    if (!batch.length || !on()) return
    said = said.filter((at) => at > now() - 3600_000)
    if (said.length >= PER_HOUR) return log(`Held back ${batch.length} spoken ${batch.length === 1 ? 'line' : 'lines'}: ${PER_HOUR} an hour is the limit`)
    const text = describe(batch)
    if (!text || named(text)) return
    lastFlush = now()
    said.push(lastFlush)
    const blocker = batch.some((e) => e.blocker)
    try {
      const where = quiet() ? 'away' : await toPage(text, blocker)
      if (where === 'shown') return void log(`Spoke up: ${text}`)
      if (quiet() && !blocker) return void log(`Quiet hours, kept to myself: ${text}`)
      await toPhone(batch, text, blocker)
    } catch (err) {
      log(`Could not speak up: ${err.message}`, text, 'warn')
    }
  }

  /** The page speaks it and shows a toast, or says it is hidden, idle or muted-out; no answer in a few seconds counts as away. */
  async function toPage(text, blocker) {
    const open = room.all().filter((c) => c.socket.readyState === OPEN)
    const first = room.target()
    for (const c of first ? [first, ...open.filter((x) => x !== first)] : open) {
      const id = `pro${++ackSeq}`
      const result = await new Promise((resolve) => {
        const t = timers.set(() => {
          waiting.delete(id)
          resolve('away')
        }, ACK_MS)
        waiting.set(id, (r) => {
          timers.clear(t)
          resolve(r)
        })
        room.sendTo(c, { type: 'proactive', id, text, blocker })
      })
      if (result === 'shown') return 'shown'
    }
    return 'away'
  }

  async function toPhone(batch, text, blocker) {
    const s = snap()
    const gone = room.size === 0 || now() - (s.presence?.lastSeenAt ?? 0) > (s.phone?.awayMinutes ?? 10) * 60000
    if (blocker && gone) {
      const first = batch.find((e) => e.blocker)
      const r = await call({ reason: scrub(`${first.subject ? `${SUBJECT[first.subject]} ` : 'needs you: '}${first.title}`).slice(0, 120), message: text, urgent: false })
      log(`Rang about: ${text}`, r?.held ? `Not placed: ${r.held}` : r?.dryRun ? 'Dry run' : '')
      // A held, missed or answered call texts by itself; only a dry run or nothing to say needs this.
      if (r?.dryRun || r?.held === 'nothing to say') await notify({ title: 'JARVIS', message: text, force: true })
      return
    }
    const own = batch.filter((e) => !e.covered)
    if (!own.length) return void log(`Left to the phone report: ${text}`)
    const line = describe(own)
    const r = await notify({ title: 'JARVIS', message: line, force: true })
    log(`Texted him: ${line}`, r?.sent?.length ? `via ${r.sent.join(' + ')}` : 'no phone channel is set up')
  }

  return {
    describe,
    sweep,
    /** The page's answer to a line it was sent: { id, result: 'shown' | 'away' }. */
    ack({ id, result }) {
      const done = waiting.get(id)
      if (!done) return false
      waiting.delete(id)
      done(result === 'shown' ? 'shown' : 'away')
      return true
    },
    start() {
      onHub(snap())
      hub.subscribe(onHub)
      code?.subscribe(onCode)
      setInterval(sweep, SWEEP_MS).unref()
    },
  }
}

export function startProactive(deps) {
  const p = createProactive(deps)
  p.start()
  return p
}
