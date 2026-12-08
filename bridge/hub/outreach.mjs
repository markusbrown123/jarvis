/**
 * Miami outreach, run by JARVIS on Markus's local pilot (~/.jarvis/outreach/pilot: outreach.py,
 * coach.py and outreach.sqlite3, from START_HERE.md). The pilot's database stays the record:
 * JARVIS reads it through `outreach.py report --json` and changes it only through the pilot's own
 * commands (draft, edit, import, next, track) and the call desk's own "Finish this call" (coach.wrap).
 * Nothing here is in git: the prospects, drafts and the ledger below live in ~/.jarvis/outreach.
 *
 * Three jobs:
 * - Scout: a background job researches Miami signals and leaves JSON in inbox/; each pass checks
 *   it, drops duplicates (project, operator, contact) and imports the rest as research.
 * - Writer: a background job drafts the research leads and leaves JSON in inbox/; each draft is
 *   checked (one question at the end, no link that isn't verified as public) and saved by `edit`.
 *   A draft stays private until Markus approves its exact recipient and message on its signed
 *   review page. Approving twice never sends twice (one ledger entry per lead, address and
 *   message, and one per address), and an opted-out address is never sent to again.
 * - Reporter: counts, history, what changed since the last report and one next action per deal.
 *
 * Sending: live sending is OFF and not built. The provider is "off" (an approval is recorded and
 * nothing is sent) or "sandbox", which works only on a sandbox copy of the pilot (config.sandbox)
 * and delivers into a local test outbox. JARVIS never calls, texts or emails a business.
 */
import { spawn } from 'node:child_process'
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as hub from './store.mjs'

const PROJECT = 'automaton'
const EVERY = 60_000
const TZ = 'America/New_York'

export const dir = () => process.env.JARVIS_OUTREACH_DIR ?? join(hub.DATA_DIR, 'outreach')
const pilot = () => join(dir(), 'pilot')
const dbFile = () => join(pilot(), 'outreach.sqlite3')
const ledgerFile = () => join(dir(), 'jarvis.json')
const configFile = () => join(dir(), 'config.json')
const inbox = () => join(dir(), 'inbox')
export const installed = () => existsSync(join(pilot(), 'outreach.py')) && existsSync(dbFile())

// ---- config: nothing here turns live sending on
const DEFAULTS = { provider: 'off', sandbox: false, followUpDays: 5, report: { at: null, tz: TZ }, verifiedLinks: [] }
export function config() {
  try {
    const c = { ...DEFAULTS, ...JSON.parse(readFileSync(configFile(), 'utf8')) }
    return { ...c, report: { ...DEFAULTS.report, ...(c.report ?? {}), tz: TZ } }
  } catch {
    return { ...DEFAULTS }
  }
}

// ---- JARVIS's own ledger: approvals, provider ids and events, notes per lead, the last report
function readLedger() {
  try {
    return { approvals: {}, events: {}, notes: {}, research: [], lastReport: null, ...JSON.parse(readFileSync(ledgerFile(), 'utf8')) }
  } catch {
    return { approvals: {}, events: {}, notes: {}, research: [], lastReport: null }
  }
}
let L = null
const ledger = () => (L ??= readLedger())
function saveLedger() {
  mkdirSync(dir(), { recursive: true, mode: 0o700 })
  const tmp = `${ledgerFile()}.tmp`
  writeFileSync(tmp, JSON.stringify(ledger(), null, 2), { mode: 0o600 })
  renameSync(tmp, ledgerFile())
}
/** Tests and a pilot swap: forget what was read. */
export function reset() {
  L = null
  last = null
}

// ---- the pilot, run as `python3 -I` with none of the bridge's environment (no SMTP settings)
function py(args, { input = null, env = {} } = {}) {
  return new Promise((resolveP, reject) => {
    const child = spawn('python3', ['-I', ...args], {
      cwd: pilot(),
      env: { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: homedir(), LANG: 'en_US.UTF-8', ...env },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let out = ''
    let err = ''
    const t = setTimeout(() => child.kill('SIGKILL'), 20_000)
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    child.on('error', (e) => (clearTimeout(t), reject(e)))
    child.on('close', (code) => {
      clearTimeout(t)
      if (code === 0) resolveP(out)
      else reject(new Error((err.trim().split('\n').at(-1) || `exit ${code}`).slice(0, 300)))
    })
    child.stdin.end(input ?? '')
  })
}
const cli = (...args) => py([join(pilot(), 'outreach.py'), ...args.map(String)])

/** The read-only adapter: the pilot's own JSON report. */
export async function readReport() {
  return JSON.parse(await cli('report', '--json'))
}

/** What the JSON report leaves out, read straight from the database, read-only. */
function readExtras() {
  const db = new DatabaseSync(dbFile(), { readOnly: true })
  try {
    const q = (sql) => {
      try {
        return db.prepare(sql).all()
      } catch {
        return []
      }
    }
    return {
      history: Object.fromEntries(q('select stage, count(distinct lead) as n from events group by stage').map((r) => [r.stage, r.n])),
      suppressed: new Set(q('select address from suppressed').map((r) => String(r.address).toLowerCase())),
      delivered: new Set(q('select address from deliveries').map((r) => String(r.address).toLowerCase())),
      calls: q('select lead, outcome, at, note, due from calls order by at desc limit 20'),
    }
  } finally {
    db.close()
  }
}

// ---- small helpers
const MAIL = /^[^\s@<>,;:]+@[^\s@<>,;:]+\.[^\s@<>,;:]+$/
const URL_RE = /\bhttps?:\/\/[^\s<>"')]+/gi
const PRIVATE_URL = /\b(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|[\w-]+\.local|[\w.-]+\.ts\.net|100\.\d+\.\d+\.\d+|192\.168\.|10\.\d+\.)/i
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now)
export const msgHash = (subject, body) => createHash('sha256').update(`${subject}\n\n${body}`).digest('hex').slice(0, 16)
export const keyOf = (lead, address, hash) => createHash('sha256').update(`${lead}|${address}|${hash}`).digest('hex').slice(0, 24)
const journey = (r) => (/rent|fleet|car/i.test(r.segment) ? 'rental' : 'property')
const ACTIVE = new Set(['research', 'drafted', 'sending', 'uncertain', 'sent', 'replied', 'meeting', 'proposal'])
const SENT_STATES = new Set(['sending', 'sent', 'uncertain'])

/** Who the contact is, as far as the evidence goes: never a guessed name. */
function roleOf(r) {
  const n = ledger().notes[r.id]
  if (n?.role) return n.role
  if (!r.email) return 'No named contact yet (contact page only)'
  const local = r.email.split('@')[0]
  if (/sales/i.test(local)) return 'Sales desk (published inbox)'
  if (/info|hello|contact|office/i.test(local)) return 'General business inbox'
  if (/market/i.test(local)) return 'Marketing (published inbox)'
  return 'Published business inbox'
}

function approvalFor(r) {
  return Object.values(ledger().approvals).filter((a) => a.lead === r.id).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null
}

/** The next action on a lead and who owns it. */
export function nextOf(r) {
  const a = approvalFor(r)
  const due = r.next_date && ACTIVE.has(r.stage) ? r.next_date : ''
  const base = {
    research: ['Verify the contact and write the draft', 'JARVIS (writer)'],
    drafted: r.email ? ['Review the message and approve its exact recipient', 'Markus'] : ['Find a public business inbox, or call them from the call desk', 'JARVIS (scout) / Markus'],
    sending: ['Check the sending process', 'JARVIS'],
    uncertain: ['Reconcile with the sending provider before anything is retried', 'Markus'],
    sent: ['Check the inbox for a reply (no mailbox is connected)', 'Markus'],
    replied: ['Read the reply and agree the next step', 'Markus'],
    meeting: ['Prepare the sales meeting', 'Markus'],
    proposal: ['Check the proposal with the buyer', 'Markus'],
  }[r.stage] ?? ['None (archived)', '—']
  let [what, owner] = base
  if (r.stage === 'drafted' && a?.status === 'approved') [what, owner] = ['Approved; waiting for live sending, which is off', 'Markus']
  return { what, owner, due, overdue: Boolean(due && due < today()) }
}

// ---- signed links: the signature in the path is the credential, as for the call sheets
const sign = (what) => createHmac('sha256', hub.apiToken()).update(`outreach:${what}`).digest('hex').slice(0, 32)
export const reviewUrl = (id) => `/api/outreach/${sign(`lead:${id}`)}/lead/${id}`
export const deskUrl = () => `/api/outreach/${sign('desk')}/desk`

// ---- state the monitor and the Needs items read
let last = null
let status = { ok: false, detail: 'not run yet' }
export const engineStatus = () => status

function item(patch) {
  hub.upsertItem({ source: 'jarvis', project: PROJECT, state: 'open', ...patch })
}
function resolve(id) {
  const it = hub.getItem(id)
  if (it && it.state !== 'resolved') hub.upsertItem({ id, state: 'resolved' }, { fromSource: false })
}
const KINDS = ['draft', 'call', 'reply', 'due', 'uncertain', 'meeting', 'followup']

function sync(report, extras) {
  const cfg = config()
  const led = ledger()
  const want = new Map()
  const t = today()
  for (const r of report.leads) {
    const n = nextOf(r)
    const a = approvalFor(r)
    const facts = `Role: ${roleOf(r)}. Owner: ${n.owner}. Next: ${n.what}${n.due ? ` (due ${n.due})` : ''}. Source: ${r.source}`
    const actions = [
      { kind: 'open', label: 'Review draft', url: reviewUrl(r.id) },
      { kind: 'open', label: 'Source', url: r.source },
      { kind: 'open', label: 'Call desk', url: deskUrl() },
    ]
    const base = { why: `${r.observation} ${facts}`, prepared: r.body ? `${r.subject}\n\n${r.body}` : null, destination: { label: 'Source', url: r.source }, actions }
    if (r.stage === 'drafted' && r.email && a?.status !== 'approved')
      want.set(`outreach:draft:${r.id}`, { ...base, title: `Approve email to ${r.business} (${r.project})`, instructions: `Open "Review draft": check the message, then type the exact recipient (${r.email}) to approve it. Live sending is off, so approving records your decision and sends nothing.`, priority: 'P2' })
    if (r.stage === 'drafted' && !r.email)
      want.set(`outreach:call:${r.id}`, { ...base, title: `${r.business}: no public inbox yet — call or find one`, instructions: 'Call them from the call desk (check the number on their official page first), or let the scout find a published business inbox.', priority: 'P3' })
    if (r.stage === 'replied') want.set(`outreach:reply:${r.id}`, { ...base, title: `${r.business} replied: agree the next step`, instructions: 'Read the reply, then tell me the next step and its date ("meeting with … on …").', priority: 'P1' })
    if (r.stage === 'meeting' || r.stage === 'proposal') want.set(`outreach:meeting:${r.id}`, { ...base, title: `${r.business}: ${r.stage === 'meeting' ? 'meeting agreed' : 'proposal out'} — ${n.what.toLowerCase()}`, instructions: n.what, priority: 'P2' })
    if (r.stage === 'uncertain' || a?.status === 'uncertain') want.set(`outreach:uncertain:${r.id}`, { ...base, title: `Check whether the email to ${r.business} went out`, instructions: `The provider may have accepted it (ref ${a?.key ?? 'unknown'}). Nothing is retried until it's reconciled.`, priority: 'P1' })
    if (n.overdue) want.set(`outreach:due:${r.id}`, { ...base, title: `Overdue: ${r.business} — ${n.what.toLowerCase()} (due ${n.due})`, instructions: n.what, priority: 'P1' })
    // A follow-up is only suggested, and stays in review; a reply, bounce or opt-out ends it.
    const sentAt = a?.status === 'sent' ? a.sentAt : null
    if (r.stage === 'sent' && !r.next_date && sentAt && (Date.now() - Date.parse(sentAt)) / 864e5 >= cfg.followUpDays)
      want.set(`outreach:followup:${r.id}`, { ...base, title: `Follow-up suggested for ${r.business} (in review, not sent)`, instructions: 'A suggestion only: nothing is sent unless you approve a follow-up draft.', priority: 'P3' })
  }
  for (const [id, patch] of want) item({ id, ...patch })
  for (const r of report.leads) for (const k of KINDS) if (!want.has(`outreach:${k}:${r.id}`)) resolve(`outreach:${k}:${r.id}`)

  const leads = report.leads
  const queue = [...want.entries()].sort((x, y) => x[1].priority.localeCompare(y[1].priority)).map(([id]) => id)
  const approvals = Object.values(led.approvals)
  hub.setProject('outreach', {
    ok: true,
    error: null,
    provider: cfg.provider,
    liveSending: false,
    sandbox: Boolean(cfg.sandbox),
    total: report.total_leads,
    stages: report.current_stage_counts,
    history: { signals: extras.history.research ?? 0, drafts: extras.history.drafted ?? 0, sends: report.recorded_sends, replies: extras.history.replied ?? 0, meetings: extras.history.meeting ?? 0, proposals: extras.history.proposal ?? 0, wins: extras.history.won ?? 0, calls: extras.history.call ?? 0 },
    decide: leads.filter((r) => r.stage === 'drafted' && r.email && approvalFor(r)?.status !== 'approved').length,
    approvedUnsent: approvals.filter((a) => a.status === 'approved').length,
    noInbox: leads.filter((r) => r.stage === 'drafted' && !r.email).length,
    replies: leads.filter((r) => r.stage === 'replied').length,
    overdue: leads.filter((r) => nextOf(r).overdue).length,
    followUps: [...want.keys()].filter((k) => k.startsWith('outreach:followup:')).length,
    queue,
    desk: deskUrl(),
    today: t,
  })
}

/** One pass: take in what the jobs left, reconcile the provider, read the report, update Needs. */
export async function tick() {
  if (!installed()) {
    status = { ok: false, at: Date.now(), detail: `no pilot at ${pilot()}` }
    hub.setProject('outreach', { ok: false, error: 'pilot not installed', liveSending: false })
    return status
  }
  try {
    await ingestInbox()
    await reconcile()
    await ingestProvider()
    const report = await readReport()
    const extras = readExtras()
    last = { report, extras }
    sync(report, extras)
    await scheduledReport()
    status = { ok: true, at: Date.now(), detail: `${report.total_leads} prospects, ${report.recorded_sends} recorded sends` }
  } catch (e) {
    status = { ok: false, at: Date.now(), detail: e.message }
    hub.setProject('outreach', { ok: false, error: e.message, liveSending: false })
    console.warn('[hub] outreach:', e.message)
  }
  return status
}

// ---- sending: one approval per lead + address + message; one send per address, ever
function provider(cfg) {
  if (cfg.provider === 'sandbox') {
    if (!cfg.sandbox) throw new Error('The sandbox provider only runs on a sandbox copy of the pilot (config.sandbox).')
    return sandboxProvider()
  }
  if (cfg.provider === 'off') return null
  // There is deliberately no live provider: Markus enables live outreach himself, in his own words.
  throw new Error(`Live sending is disabled (provider "${cfg.provider}" is not available).`)
}

/** A controlled test inbox on disk: outbox.jsonl (what was "sent"), inbound.jsonl (replies, bounces, opt-outs). */
export function sandboxProvider() {
  const box = join(dir(), 'sandbox')
  mkdirSync(box, { recursive: true, mode: 0o700 })
  const outbox = join(box, 'outbox.jsonl')
  const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
  return {
    name: 'sandbox',
    /** Idempotent by key, as a real provider's idempotency header would be. */
    send({ key, to, subject, text }) {
      const had = read(outbox).find((m) => m.key === key)
      if (had) return { id: had.id, duplicate: true }
      const id = `sandbox-${randomUUID()}`
      appendFileSync(outbox, `${JSON.stringify({ id, key, to, subject, text, at: new Date().toISOString() })}\n`, { mode: 0o600 })
      return { id, duplicate: false }
    },
    lookup: (key) => read(outbox).find((m) => m.key === key) ?? null,
    outbox: () => read(outbox),
    inbound: () => read(join(box, 'inbound.jsonl')),
    /** For the proof: what a reply, bounce or opt-out on the test inbox looks like. */
    deliver(ev) {
      appendFileSync(join(box, 'inbound.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), ...ev })}\n`, { mode: 0o600 })
    },
  }
}

/**
 * Markus's approval of one draft: `to` must be the exact recipient and `hash` the message he
 * reviewed. Returns { status, detail }. Safe to repeat: the second call sends nothing.
 */
export async function approve(leadId, { to, hash }) {
  const report = await readReport()
  const extras = readExtras()
  const led = ledger()
  const r = report.leads.find((x) => x.id === Number(leadId))
  if (!r) return { status: 'refused', detail: 'No such lead.' }
  const address = String(r.email ?? '').trim().toLowerCase()
  const key = keyOf(r.id, address, msgHash(r.subject, r.body))
  // From here to the ledger write there is no await: two approvals can't both get past it.
  const had = led.approvals[key]
  // An approval given while sending was off never sends by itself later; approving again with a provider on does.
  const resend = had?.status === 'approved' && config().provider !== 'off'
  if (had && had.status !== 'not_sent' && !resend) return { status: had.status, detail: `Already ${had.status === 'approved' ? 'approved' : had.status} (${had.at.slice(0, 16)}); nothing was sent again.`, duplicate: true }
  if (r.stage !== 'drafted') return { status: 'refused', detail: `This lead is ${r.stage}; only a pending draft can be approved.` }
  if (!MAIL.test(address)) return { status: 'refused', detail: 'This lead has no verified public business inbox yet.' }
  if (String(to ?? '').trim().toLowerCase() !== address) return { status: 'refused', detail: 'Type the exact recipient shown to approve.' }
  if (hash !== msgHash(r.subject, r.body)) return { status: 'refused', detail: 'The draft changed since you opened it. Review it again.' }
  const optedOut = extras.suppressed.has(address) || report.leads.some((x) => x.stage === 'opted-out' && String(x.email).toLowerCase() === address)
  if (optedOut) return { status: 'refused', detail: `${address} opted out. It is never contacted again, in any campaign.` }
  const contacted = extras.delivered.has(address) || Object.values(led.approvals).some((a) => a.address === address && SENT_STATES.has(a.status))
  if (contacted) return { status: 'refused', detail: `${address} was already contacted; the pilot never sends a repeat.` }
  const links = [...`${r.subject}\n${r.body}`.matchAll(URL_RE)].map((m) => m[0])
  const cfg = config()
  const bad = links.find((u) => PRIVATE_URL.test(u) || !cfg.verifiedLinks.includes(u))
  if (bad) return { status: 'refused', detail: `The draft links to ${bad}, which isn't verified as openable by the prospect. Remove it or verify it first.` }
  let send
  try {
    send = provider(cfg)
  } catch (e) {
    return { status: 'refused', detail: e.message }
  }
  const entry = { key, lead: r.id, business: r.business, address, hash, subject: r.subject, at: new Date().toISOString(), provider: send?.name ?? 'off', status: send ? 'sending' : 'approved' }
  led.approvals[key] = entry
  saveLedger()
  if (!send) {
    hub.activity({ source: 'jarvis', project: PROJECT, title: `Outreach: approved the draft to ${r.business} (live sending is off; nothing sent)`, level: 'info' })
    await tick()
    return { status: 'approved', detail: 'Approved and recorded. Live sending is off, so nothing was sent.' }
  }
  try {
    const text = `${r.body}\n\n${cfg.footer ?? '[sandbox footer: business name, mailing address]'}\nTo opt out of further outreach, reply and I will remove you.`
    const out = send.send({ key, to: address, subject: r.subject, text })
    Object.assign(entry, { status: 'sent', providerId: out.id, sentAt: new Date().toISOString() })
    saveLedger()
    await cli('track', r.id, 'sent', `${send.name} ${out.id}`)
  } catch (e) {
    Object.assign(entry, { status: 'uncertain', detail: e.message })
    saveLedger()
    await tick()
    return { status: 'uncertain', detail: `The provider may have it: ${e.message}. Nothing is retried until it's reconciled.` }
  }
  hub.activity({ source: 'jarvis', project: PROJECT, title: `Outreach: sent to ${r.business} through the ${send.name} provider (${entry.providerId})`, level: 'success' })
  await tick()
  return { status: 'sent', detail: `Sent through the ${send.name} provider (${entry.providerId}).`, providerId: entry.providerId }
}

/** An uncertain send: the provider's records decide, never a blind retry. */
async function reconcile() {
  const cfg = config()
  const led = ledger()
  const open = Object.values(led.approvals).filter((a) => a.status === 'uncertain' || a.status === 'sending')
  if (!open.length) return
  let send
  try {
    send = provider(cfg)
  } catch {
    return
  }
  if (!send?.lookup) return
  for (const a of open) {
    const found = send.lookup(a.key)
    if (found) {
      Object.assign(a, { status: 'sent', providerId: found.id, sentAt: found.at, detail: 'reconciled with the provider' })
      try {
        await cli('track', a.lead, 'sent', `${send.name} ${found.id} (reconciled)`)
      } catch {}
    } else Object.assign(a, { status: 'not_sent', detail: 'not in the provider records; may be approved again' })
  }
  saveLedger()
}

/** Replies, bounces and opt-outs from a configured mailbox (only the sandbox's, today). Each event once. */
async function ingestProvider() {
  const cfg = config()
  let send
  try {
    send = provider(cfg)
  } catch {
    return
  }
  if (!send?.inbound) return
  const led = ledger()
  for (const ev of send.inbound()) {
    if (!ev.id || led.events[ev.id]) continue
    const a = Object.values(led.approvals).find((x) => x.providerId === ev.messageId)
    const stage = { reply: 'replied', bounce: 'closed', 'opt-out': 'opted-out' }[ev.type]
    let result = 'ignored: no matching send'
    if (a && stage) {
      try {
        await cli('track', a.lead, stage, `${ev.type === 'bounce' ? 'Bounced' : ev.type === 'reply' ? 'Reply received' : 'Asked to be removed'} (${ev.id})${ev.note ? `: ${ev.note}` : ''}`)
        result = stage
      } catch (e) {
        result = `not applied: ${e.message}`
      }
    }
    led.events[ev.id] = { at: new Date().toISOString(), type: ev.type, lead: a?.lead ?? null, result }
  }
  saveLedger()
}

// ---- what the scout and writer jobs leave in inbox/
const CSV_HEAD = ['business', 'segment', 'project', 'source', 'contact', 'email', 'observation', 'pitch']
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/[\r\n]+/g, ' ')}"`
const httpsUrl = (u) => /^https:\/\/[^\s]+$/.test(String(u ?? ''))
const STAGE_EVIDENCE = ['permit application', 'permit issued', 'sales launch', 'construction start', 'construction update', 'topping out', 'opening', 'established', 'fleet announcement']

/** Scout findings: checked, deduplicated by project, operator and contact, imported as research. */
export async function importScout(findings) {
  const report = await readReport()
  const led = ledger()
  const seen = new Set([...report.leads.map((r) => `${norm(r.business)}|${norm(r.project)}`), ...led.research.map((f) => `${norm(f.business)}|${norm(f.project)}`)])
  const emails = new Set([...report.leads.map((r) => String(r.email).toLowerCase()).filter(Boolean)])
  const out = { added: [], skipped: [] }
  const rows = []
  for (const f of findings ?? []) {
    const k = `${norm(f.business)}|${norm(f.project)}`
    const why = !f.business || !f.project ? 'needs an operator and a project' : !httpsUrl(f.source) ? 'needs an https source URL' : !f.signal || !/^\d{4}-\d{2}-\d{2}$/.test(f.checked ?? '') ? 'needs the exact signal and the date checked' : !STAGE_EVIDENCE.includes(f.stage) ? `stage must be one of: ${STAGE_EVIDENCE.join(', ')}` : f.email && (!MAIL.test(f.email) || !httpsUrl(f.emailSource)) ? 'an email needs the https page it is published on' : seen.has(k) ? 'already known (same project and operator)' : f.email && emails.has(f.email.toLowerCase()) ? 'already known (same contact)' : null
    if (why) {
      out.skipped.push(`${f.business ?? '?'} / ${f.project ?? '?'}: ${why}`)
      continue
    }
    seen.add(k)
    if (f.email) emails.add(f.email.toLowerCase())
    rows.push([f.business, f.segment, f.project, f.source, f.emailSource || f.contact || '', f.email ?? '', f.observation ?? f.signal, f.pitch ?? ''])
    led.research.push({ ...f, recordedAt: new Date().toISOString() })
    out.added.push(`${f.business} / ${f.project}`)
  }
  if (rows.length) {
    mkdirSync(join(dir(), 'tmp'), { recursive: true, mode: 0o700 })
    const file = join(dir(), 'tmp', `scout-${Date.now()}.csv`)
    writeFileSync(file, [CSV_HEAD.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n') + '\n', { mode: 0o600 })
    try {
      await cli('import', file)
    } finally {
      unlinkSync(file)
    }
    // Keep each finding's evidence (location, signal, milestone, role) beside its lead.
    const after = await readReport()
    for (const f of led.research.slice(-rows.length)) {
      const r = after.leads.find((x) => norm(x.business) === norm(f.business) && norm(x.project) === norm(f.project))
      if (r) led.notes[r.id] = { ...(led.notes[r.id] ?? {}), role: f.contactRole || led.notes[r.id]?.role, location: f.location, signal: f.signal, checked: f.checked, milestone: f.milestone ?? null, stage: f.stage }
    }
  }
  saveLedger()
  return out
}

/** A writer draft: one verified detail, one improvement, one low-pressure question; no unverified link. */
export function checkDraft({ subject, body }, cfg = config()) {
  if (!subject?.trim() || /[\r\n]/.test(subject)) return 'needs a one-line subject'
  if (!body?.trim() || body.length > 1400) return 'needs a body under 1400 characters'
  const questions = (body.match(/\?/g) ?? []).length
  if (questions !== 1) return `must end with exactly one question (has ${questions})`
  const lines = body.trim().split('\n').filter((l) => l.trim())
  const qLine = lines.findIndex((l) => l.includes('?'))
  if (qLine < lines.length - 3) return 'the question should be the last thing before the sign-off'
  const bad = [...`${subject}\n${body}`.matchAll(URL_RE)].map((m) => m[0]).find((u) => PRIVATE_URL.test(u) || !cfg.verifiedLinks.includes(u))
  if (bad) return `links to ${bad}, which isn't verified as openable by the prospect (the Aurelle and Meridian demos are concepts)`
  if (/ridge r(oa)?d|furman st|the station\b/i.test(body)) return 'mentions a private property'
  return null
}

export async function saveDraft(id, { subject, body }) {
  const report = await readReport()
  const r = report.leads.find((x) => x.id === Number(id))
  if (!r) throw new Error(`no lead ${id}`)
  if (approvalFor(r) && approvalFor(r).status !== 'not_sent') throw new Error('already approved; a new draft needs a new lead')
  const why = checkDraft({ subject, body })
  if (why) throw new Error(why)
  if (r.stage === 'research') await cli('draft', r.id)
  else if (r.stage !== 'drafted') throw new Error(`lead is ${r.stage}`)
  mkdirSync(join(dir(), 'tmp'), { recursive: true, mode: 0o700 })
  const file = join(dir(), 'tmp', `draft-${r.id}-${Date.now()}.txt`)
  writeFileSync(file, body.trim() + '\n', { mode: 0o600 })
  try {
    await cli('edit', r.id, subject.trim(), file)
  } finally {
    unlinkSync(file)
  }
  return r.business
}

async function ingestInbox() {
  if (!existsSync(inbox())) return
  for (const name of readdirSync(inbox()).filter((n) => n.endsWith('.json'))) {
    const file = join(inbox(), name)
    const done = join(inbox(), 'done')
    mkdirSync(done, { recursive: true, mode: 0o700 })
    let note
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'))
      if (data.kind === 'scout') {
        const r = await importScout(data.findings)
        note = `Scout: ${r.added.length} new research lead${r.added.length === 1 ? '' : 's'}${r.skipped.length ? `, ${r.skipped.length} skipped` : ''}`
        writeFileSync(join(done, `${name}.result.txt`), [...r.added.map((a) => `added: ${a}`), ...r.skipped.map((s) => `skipped: ${s}`)].join('\n'))
      } else if (data.kind === 'drafts') {
        const ok = []
        const bad = []
        for (const d of data.drafts ?? []) {
          try {
            ok.push(await saveDraft(d.id, d))
          } catch (e) {
            bad.push(`lead ${d.id}: ${e.message}`)
          }
        }
        note = `Writer: ${ok.length} draft${ok.length === 1 ? '' : 's'} ready for review${bad.length ? `, ${bad.length} sent back` : ''}`
        writeFileSync(join(done, `${name}.result.txt`), [...ok.map((b) => `drafted: ${b}`), ...bad.map((b) => `rejected: ${b}`)].join('\n'))
      } else note = null
    } catch (e) {
      note = `Outreach inbox: couldn't read ${name} (${e.message})`
    }
    renameSync(file, join(done, name))
    if (note) hub.activity({ source: 'jarvis', project: PROJECT, title: note, level: 'info' })
  }
}

// ---- the reporter
export async function summary({ save = true } = {}) {
  if (!installed()) return `Miami outreach: no pilot installed at ${pilot()}.`
  const report = last?.report ?? (await readReport())
  const extras = last?.extras ?? readExtras()
  const led = ledger()
  const prev = led.lastReport
  const stages = Object.fromEntries(report.leads.map((r) => [r.id, r.stage]))
  const changes = report.leads
    .filter((r) => prev?.stages?.[r.id] !== r.stage)
    .map((r) => (prev?.stages?.[r.id] ? `${r.business}: ${prev.stages[r.id]} → ${r.stage}` : `${r.business}: new (${r.stage})`))
  const c = report.current_stage_counts
  const h = extras.history
  const active = report.leads.filter((r) => ACTIVE.has(r.stage))
  const overdue = active.filter((r) => nextOf(r).overdue)
  const out = [
    `Miami outreach: ${report.total_leads} prospects. Sending is ${config().provider === 'off' ? 'off (approvals are recorded, nothing is sent)' : `through the ${config().provider} provider`}; live sending is disabled.`,
    `Now: ${Object.entries(c).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ') || 'nothing yet'}.`,
    `All time: ${h.research ?? 0} signals, ${h.drafted ?? 0} drafts, ${report.recorded_sends} sends, ${h.replied ?? 0} replies, ${h.meeting ?? 0} meetings, ${h.proposal ?? 0} proposals, ${h.won ?? 0} wins, ${h.call ?? 0} calls logged.`,
    prev ? (changes.length ? `Since ${prev.at.slice(0, 16).replace('T', ' ')} UTC: ${changes.join('; ')}.` : `No changes since ${prev.at.slice(0, 16).replace('T', ' ')} UTC.`) : 'First report.',
    overdue.length ? `Overdue: ${overdue.map((r) => `${r.business} (${nextOf(r).due})`).join(', ')}.` : 'Nothing overdue.',
    ...active.map((r) => {
      const n = nextOf(r)
      return `- ${r.business} (${journey(r)}, ${r.stage}): ${n.what} — ${n.owner}${n.due ? `, due ${n.due}` : ''}.`
    }),
  ].join('\n')
  if (save) {
    led.lastReport = { at: new Date().toISOString(), stages }
    saveLedger()
  }
  return out
}

/** Only if Markus sets config.report.at ("08:30", New York time): once a day, onto the activity feed. */
async function scheduledReport() {
  const at = config().report.at
  if (!/^\d{2}:\d{2}$/.test(at ?? '')) return
  const now = new Date()
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(now)
  const prev = ledger().lastReport?.at
  if (hm < at || (prev && today(new Date(prev)) === today(now))) return
  const text = await summary()
  hub.activity({ source: 'jarvis', project: PROJECT, title: 'Miami outreach: daily report', detail: text, level: 'info' })
}

// ---- calls: the call desk's "Finish this call" (coach.wrap) is the one place call outcomes are kept
export const DESK_OUTCOMES = ['No answer', 'Voicemail left', 'Spoke with team', 'Send preview requested', 'Meeting booked', 'Do not contact']
/** The lead engine's words (leads_outcome) for a Miami call, in the desk's terms. */
const FROM_ENGINE = { no_answer: 'No answer', voicemail: 'Voicemail left', interested: 'Send preview requested', callback: 'Spoke with team', not_interested: 'Spoke with team', wrong_number: 'No answer', do_not_call: 'Do not contact', meeting_booked: 'Meeting booked' }

const WRAP = 'import sys, json\nsys.path.insert(0, sys.argv[1])\nimport coach\nd = json.load(sys.stdin)\nwith coach.connect() as db:\n    coach.wrap(db, d)\nprint("ok")'
async function wrap(data) {
  await py(['-c', WRAP, pilot()], { input: JSON.stringify(data) })
}

export async function findLead(text) {
  if (!installed()) return null
  const report = last?.report ?? (await readReport())
  const n = norm(text)
  if (!n) return null
  return report.leads.find((r) => norm(r.business) === n) ?? report.leads.find((r) => norm(r.business).includes(n) || norm(r.project).includes(n)) ?? null
}

/** A call outcome from leads_outcome, saved through the call desk's own wrap. */
export async function callOutcome(lead, outcome, { note = '', callbackAt = null, date = '' } = {}) {
  const what = FROM_ENGINE[outcome]
  if (!what) throw new Error(`unknown outcome ${outcome}`)
  const due = callbackAt ? today(new Date(callbackAt)) : date
  const words = [outcome === 'wrong_number' ? 'Wrong number.' : '', outcome === 'not_interested' ? 'Not interested.' : '', outcome === 'callback' ? `Call back ${callbackAt}.` : '', note].filter(Boolean).join(' ')
  await wrap({ id: lead.id, callId: randomUUID(), outcome: what, note: words, date: due ?? '' })
  if (outcome === 'not_interested') await cli('track', lead.id, 'closed', `Not interested on a call${note ? `: ${note}` : ''}`).catch(() => {})
  hub.activity({ source: 'jarvis', project: PROJECT, title: `Call: ${lead.business}, ${what.toLowerCase()}`, level: outcome === 'meeting_booked' || outcome === 'interested' ? 'success' : 'info' })
  await tick()
  return what
}

/** Replies, meetings, proposals, wins and opt-outs Markus reports (no mailbox is connected). */
export async function record(lead, stage, note) {
  await cli('track', lead.id, stage, note || 'Reported by Markus')
  hub.activity({ source: 'jarvis', project: PROJECT, title: `Outreach: ${lead.business} → ${stage}`, level: ['won', 'meeting', 'replied'].includes(stage) ? 'success' : 'info' })
  await tick()
}

/** The agreed date of a lead's next step (New York date), through the pilot's own `next`. */
export async function setNext(lead, date) {
  await cli('next', lead.id, date)
  await tick()
}

// ---- jobs: the scout and the writer run as background jobs and leave JSON in inbox/
export function scoutJob(focus = '') {
  mkdirSync(inbox(), { recursive: true, mode: 0o700 })
  const file = join(inbox(), `scout-${today()}-${Date.now()}.json`)
  return {
    title: 'Miami outreach: prospect scout',
    cwd: inbox(),
    instructions: `Research new prospects for Markus's web studio around Miami, Brickell, Miami Beach and Sunny Isles${focus ? `, focusing on: ${focus}` : ''}. Read public sources only: developer announcements, city planning or permit records, construction updates, brokerage project launches, and exotic or luxury car rental fleet announcements.

For each candidate record: business (the operator: developer, brokerage or rental company), segment ("Real estate" or "Car rental"), project, location, source (the https URL of the evidence), signal (the exact words or fact you saw), checked (today's date, YYYY-MM-DD), milestone (a dated milestone, or null), stage (exactly one of: ${STAGE_EVIDENCE.join(', ')}; a permit application, a sales launch, a construction start and an opening are different events, so label only what the evidence shows), contactRole (for property: the developer, the sales brokerage or the marketing director; for rentals: the owner, fleet marketing or partnerships desk), contact (the https page with their published professional contact channel), email (only a public business inbox printed on that page, else ""), emailSource (the https page where that email appears, else ""), observation (one sentence, addressed to them, citing the verified detail), pitch (one concrete improvement: a launch microsite or an interactive floor-to-tour journey for a new development, a single residence demo for an established property, or for rentals connecting actual vehicle photos and interiors to their quote or reservation process).

Only public business facts. No personal emails, phone numbers or home addresses, and no private individuals. Never contact anyone, submit a form or sign up for anything. Skip anything already in this list: ${JSON.stringify((last?.report.leads ?? []).map((r) => `${r.business} / ${r.project}`))}.

Write the result as JSON to ${file}: {"kind":"scout","findings":[…]}. Do not touch any other file in ${dir()}. JARVIS checks each finding, drops duplicates and adds the rest as research leads.`,
  }
}

export function writerJob(ids = null) {
  const leads = (last?.report.leads ?? []).filter((r) => (ids?.length ? ids.includes(r.id) : r.stage === 'research'))
  if (!leads.length) return null
  mkdirSync(inbox(), { recursive: true, mode: 0o700 })
  const file = join(inbox(), `drafts-${today()}-${Date.now()}.json`)
  const brief = leads.map((r) => ({ id: r.id, business: r.business, segment: r.segment, project: r.project, source: r.source, observation: r.observation, pitch: r.pitch, current: r.body ? { subject: r.subject, body: r.body } : null, evidence: ledger().notes[r.id] ?? null }))
  return {
    title: `Miami outreach: write ${leads.length} draft${leads.length === 1 ? '' : 's'}`,
    cwd: inbox(),
    instructions: `Write short first-contact emails from Markus (a web studio owner) for these prospects: ${JSON.stringify(brief)}

For each: open its source URL and confirm the detail in "observation" is really there today; if it isn't, leave that lead out. Then write a subject (one line) and a body that cites that one verified detail, pitches one concrete improvement and ends with one low-pressure question, then "Markus". For a new development, offer a launch microsite or an interactive floor-to-tour journey; for an established property, a single residence demo; for a rental fleet, connect their actual vehicle photos and interiors to their quote or reservation process. Exactly one question mark, under 120 words, plain and specific, no hype. Do not include any link: the Aurelle and Meridian demos are concepts and aren't verified as openable by a prospect. Never mention any private home or the Station.

Write JSON to ${file}: {"kind":"drafts","drafts":[{"id":<id>,"subject":"…","body":"…"}]}. Do not send, post or submit anything, and do not touch any other file in ${dir()}. Each draft stays private until Markus approves it.`,
  }
}

// ---- serving: the review page with the approval, and the call desk (signed links)
const SAFE = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'x-frame-options': 'SAMEORIGIN', 'cache-control': 'private, no-store' }
const CSP_REVIEW = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'self'; base-uri 'none'"
const CSP_DESK = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; form-action 'none'; frame-ancestors 'self'; base-uri 'none'"
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const notFound = (res) => (res.writeHead(404, { 'content-type': 'text/plain', ...SAFE }), res.end('not found'), true)
const sendJson = (res, code, obj) => (res.writeHead(code, { 'content-type': 'application/json', ...SAFE }), res.end(JSON.stringify(obj)), true)
async function readBody(req, limit) {
  let body = ''
  for await (const chunk of req) {
    body += chunk
    if (body.length > limit) throw new Error('too large')
  }
  return body
}
const sigOk = (sig, what) => sig.length === 32 && timingSafeEqual(Buffer.from(sig), Buffer.from(sign(what)))

function reviewPage(r, { flash = '' } = {}) {
  const n = nextOf(r)
  const a = approvalFor(r)
  const cfg = config()
  const hash = msgHash(r.subject, r.body)
  const ev = ledger().notes[r.id]
  const can = r.stage === 'drafted' && r.email && (!a || a.status === 'not_sent')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Review: ${esc(r.business)}</title>
<style>body{margin:0;background:#f3f0e8;color:#192b31;font:16px/1.5 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:28px 5vw 60px}h1{font:32px/1.15 Georgia,serif;margin:6px 0 4px}dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px;margin:18px 0}dt{color:#4c595c}dd{margin:0}pre{white-space:pre-wrap;background:#fff;border:1px solid #c6cbc5;border-radius:6px;padding:16px;font:15px/1.5 system-ui,sans-serif}.note{padding:10px 14px;border-radius:6px;background:#e9e3d3}.ok{background:#e7f6ec}.warn{background:#fbeede}label{display:block;margin:14px 0 6px;font-weight:600}input[type=email]{font:inherit;padding:10px;border:1px solid #8c9f98;border-radius:5px;width:100%;max-width:420px}button{font:inherit;padding:10px 18px;border:0;border-radius:5px;background:#134f49;color:#fff;cursor:pointer;margin-top:12px}button:focus-visible,input:focus-visible{outline:3px solid #c87e1d}small{color:#4c595c}a{color:#005d60}</style>
<main><small>MIAMI OUTREACH · ${esc(journey(r).toUpperCase())} · PRIVATE DRAFT</small><h1>${esc(r.business)}</h1><div>${esc(r.project)} · ${esc(r.segment)}</div>
${flash ? `<p class="note ${/^(Approved|Sent)/.test(flash) ? 'ok' : 'warn'}" role="status">${esc(flash)}</p>` : ''}
<dl><dt>Stage</dt><dd>${esc(r.stage)}</dd><dt>Recipient</dt><dd>${r.email ? esc(r.email) : 'none verified yet'}</dd><dt>Role</dt><dd>${esc(roleOf(r))}</dd><dt>Owner</dt><dd>${esc(n.owner)}</dd><dt>Next action</dt><dd>${esc(n.what)}${n.due ? ` · due ${esc(n.due)}${n.overdue ? ' (overdue)' : ''}` : ''}</dd>
<dt>Verified detail</dt><dd>${esc(r.observation)}</dd><dt>Source</dt><dd><a href="${esc(r.source)}" rel="noopener noreferrer" target="_blank">${esc(r.source)}</a></dd><dt>Contact page</dt><dd>${r.contact ? `<a href="${esc(r.contact)}" rel="noopener noreferrer" target="_blank">${esc(r.contact)}</a>` : '—'}</dd>
${ev?.signal ? `<dt>Signal</dt><dd>${esc(ev.signal)} (${esc(ev.stage)}, checked ${esc(ev.checked)})</dd>` : ''}
${a ? `<dt>Approval</dt><dd>${esc(a.status)} · ${esc(a.at.slice(0, 16).replace('T', ' '))} UTC${a.providerId ? ` · ${esc(a.providerId)}` : ''}</dd>` : ''}</dl>
<h2 style="font:22px Georgia,serif">${esc(r.subject)}</h2><pre>${esc(r.body)}</pre>
<p><small>${cfg.provider === 'off' ? 'Live sending is off: approving records your decision for this exact recipient and message, and sends nothing.' : `Provider: ${esc(cfg.provider)} (a controlled test inbox). The business footer and an opt-out line are added when it goes out.`}</small></p>
${can ? `<form method="post" action="${esc(reviewUrl(r.id))}/approve"><input type="hidden" name="hash" value="${hash}"><label for="to">Type the recipient to approve this exact message</label><input id="to" name="to" type="email" autocomplete="off" required placeholder="${esc(r.email)}"><br><button type="submit">Approve</button></form>` : ''}
</main></html>`
}

/** True if it handled the request. */
export async function serve(req, res, path) {
  const m = path.match(/^\/api\/outreach\/([0-9a-f]{32})\/(lead\/(\d+)(\/approve)?|desk(\/(wrap|cue|caption))?)$/)
  if (!m) return false
  const [, sig, , id, approveTail, , deskTail] = m
  if (!installed()) return notFound(res)
  if (id) {
    if (!sigOk(sig, `lead:${id}`)) return notFound(res)
    const report = await readReport()
    const r = report.leads.find((x) => x.id === Number(id))
    if (!r) return notFound(res)
    if (approveTail && req.method === 'POST') {
      let form
      try {
        form = Object.fromEntries(new URLSearchParams(await readBody(req, 4000)))
      } catch {
        return (res.writeHead(413, SAFE), res.end(), true)
      }
      const out = await approve(r.id, { to: form.to, hash: form.hash })
      const fresh = (await readReport()).leads.find((x) => x.id === r.id) ?? r
      const flash = out.status === 'approved' ? 'Approved. Nothing was sent: live sending is off.' : out.status === 'sent' ? `Sent: ${out.detail}` : out.detail
      res.writeHead(out.status === 'refused' ? 409 : 200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP_REVIEW, ...SAFE })
      res.end(reviewPage(fresh, { flash }))
      return true
    }
    if (req.method !== 'GET' || approveTail) return notFound(res)
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP_REVIEW, ...SAFE })
    res.end(reviewPage(r))
    return true
  }
  if (!sigOk(sig, 'desk')) return notFound(res)
  const base = deskUrl()
  if (!deskTail && req.method === 'GET') {
    // The pilot's own page, built by coach.page() with captions and the local model off, posting here instead of to coach.py.
    let html = await py(['-c', 'import sys\nsys.path.insert(0, sys.argv[1])\nimport coach\nsys.stdout.write(coach.page())', pilot()])
    const swaps = [[`post('/wrap'`, `post('${base}/wrap'`], [`post('/cue'`, `post('${base}/cue'`], [`fetch('/caption'`, `fetch('${base}/caption'`]]
    for (const [from, to] of swaps) {
      if (!html.includes(from)) return (res.writeHead(500, { 'content-type': 'text/plain', ...SAFE }), res.end('The call desk page changed; update outreach.mjs before serving it.'), true)
      html = html.split(from).join(to)
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP_DESK, ...SAFE })
    res.end(html)
    return true
  }
  if (req.method !== 'POST') return notFound(res)
  // Captions stay off: nothing records or transcribes a call from JARVIS (Florida needs every party's consent).
  if (deskTail === 'caption') return sendJson(res, 403, { error: 'Call captions are off in JARVIS.' })
  let data
  try {
    data = JSON.parse(await readBody(req, 6500))
  } catch {
    return sendJson(res, 400, { error: 'Invalid request' })
  }
  if (deskTail === 'cue') {
    if (!process.env.JARVIS_CALL_MODEL) return sendJson(res, 400, { error: 'Local model is disabled' })
    try {
      const line = await py(['-c', 'import sys, json\nsys.path.insert(0, sys.argv[1])\nimport coach\nwith coach.connect() as db:\n    sys.stdout.write(coach.cue(db, json.load(sys.stdin)))', pilot()], { input: JSON.stringify(data), env: { JARVIS_CALL_MODEL: process.env.JARVIS_CALL_MODEL } })
      return sendJson(res, 200, { line })
    } catch (e) {
      return sendJson(res, 400, { error: e.message })
    }
  }
  try {
    await wrap(data)
    hub.activity({ source: 'jarvis', project: PROJECT, title: `Call desk: ${String(data.outcome ?? '')} saved`, level: 'info' })
    void tick()
    return sendJson(res, 200, { saved: true })
  } catch (e) {
    return sendJson(res, 400, { error: e.message })
  }
}

export function start() {
  if (process.env.JARVIS_NO_LEADS || process.env.JARVIS_NO_OUTREACH) return
  setTimeout(() => void tick(), 15_000).unref()
  setInterval(() => void tick(), EVERY).unref()
}
