/**
 * The compliance gate for the outbound caller. Pure: every input is passed in, nothing dials.
 *
 * A call may start only if every check passes:
 *   - the number is not on the do-not-call list (final, and honoured the instant it is added)
 *   - it is inside calling hours in the lead's own time zone (the call sheet's windows)
 *   - today's daily cap is not spent
 *   - Markus said one yes to the batch on Needs, and that yes covers this lead and has not expired
 *   - if a call is recorded, the recording notice is spoken first
 */
import { callWindow } from '../../bases/sites/engine/lib/batch.mjs'

export const DEFAULT_DAILY_CAP = 10
export const APPROVAL_TTL_MS = 24 * 3600 * 1000
const TZ = 'America/New_York'

/** "+1 (609) 555-0111" -> "+16095550111"; null when it is not a US/NANP number. */
export function normalizePhone(p) {
  const d = String(p ?? '').replace(/\D/g, '')
  const ten = d.length === 11 && d[0] === '1' ? d.slice(1) : d
  return ten.length === 10 ? `+1${ten}` : null
}

/** In the lead's own words: any phrasing that asks not to be called again. */
const DNC_RE = /(don'?t|do not|never|stop|quit)\s+(you\s+)?(call|calling|contact|phone|bother|text)|take me off|remove (me|my number)|off (of )?(your|the) (call(ing)? )?list|\bdnc\b|cease and desist|report you|harass|unsubscribe/i
export const wantsNoMoreCalls = (text) => DNC_RE.test(String(text ?? ''))

/**
 * Is this lead on the list? `dnc` is the engine's Set of numbers (any format).
 * A lead the engine already marked dnc counts too.
 */
export function onDncList(lead, dnc) {
  if (lead?.stage === 'dnc' || lead?.outcome === 'do_not_call') return true
  const n = normalizePhone(lead?.phone)
  if (!n) return false
  for (const entry of dnc ?? []) if (normalizePhone(entry) === n) return true
  return false
}

/** Add a number to the list. Takes effect for the very next gate check; returns whether it was new. */
export function addDnc(dnc, phone) {
  const n = normalizePhone(phone)
  if (!n) return false
  if (onDncList({ phone: n }, dnc)) return false
  dnc.add(n)
  return true
}

/** Calling hours in the lead's time zone. A lead with no state has no known local time, so it is not callable. */
export function hoursCheck(lead, now = new Date()) {
  if (!lead?.state) return { ok: false, reason: 'no state on the lead, so its local time is unknown' }
  const w = callWindow(lead, now)
  return w.open ? { ok: true } : { ok: false, reason: `outside calling hours there (${w.theirTime}); next window ${w.next}` }
}

const dayOf = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d)

/** Calls already placed today (Markus's New York day). `ledger` is [{ at: ISO }]. */
export const callsToday = (ledger, now = new Date()) => (ledger ?? []).filter((c) => dayOf(new Date(c.at)) === dayOf(now)).length

export function capCheck(ledger, { cap = DEFAULT_DAILY_CAP, now = new Date() } = {}) {
  const n = callsToday(ledger, now)
  return n < cap ? { ok: true } : { ok: false, reason: `daily cap reached (${n} of ${cap})` }
}

/** The one Needs item that asks for a yes on a whole batch. Nothing dials until it is approved. */
export function batchApprovalItem(batch, leads) {
  const names = leads.map((l) => l.name).join(', ')
  return {
    id: `caller:batch:${batch.id}`,
    source: 'jarvis',
    project: 'Outbound caller',
    title: `Approve calling batch ${batch.n ?? batch.id}: ${leads.length} businesses`.slice(0, 140),
    why: `One yes starts all ${leads.length} calls, inside their local hours and today's cap: ${names}.`.slice(0, 300),
    instructions: 'Say yes to approve this batch, or leave it. Do-not-call numbers are always skipped. Approval lasts 24 hours.',
    priority: 'P2',
    state: 'open',
  }
}

/** Markus's yes. `state` is the persisted { approvals } object; returns the updated state. */
export function approveBatch(state, batch, now = new Date()) {
  const approvals = { ...(state?.approvals ?? {}) }
  approvals[batch.id] = { leadIds: [...batch.leadIds], approvedAt: now.toISOString() }
  return { ...state, approvals }
}

export function revokeBatch(state, batchId) {
  const approvals = { ...(state?.approvals ?? {}) }
  delete approvals[batchId]
  return { ...state, approvals }
}

export function approvalCheck(state, lead, now = new Date()) {
  for (const a of Object.values(state?.approvals ?? {})) {
    if (!a.leadIds.includes(lead?.id)) continue
    if (now.getTime() - Date.parse(a.approvedAt) <= APPROVAL_TTL_MS) return { ok: true }
    return { ok: false, reason: 'the batch approval has expired (24 hours); ask Markus again' }
  }
  return { ok: false, reason: 'no approval: Markus has not said yes to a batch containing this lead' }
}

/**
 * The gate. Returns { ok, reasons } and never throws. The do-not-call check runs first and alone
 * decides a blocked number, so a listed number can never be let through by another check.
 */
export function gate({ lead, dnc, ledger, approvals, now = new Date(), cap = DEFAULT_DAILY_CAP, recording = false, recordingNoticeSpoken = false }) {
  if (onDncList(lead, dnc)) return { ok: false, reasons: ['on the do-not-call list'] }
  const reasons = []
  if (!normalizePhone(lead?.phone)) reasons.push('no valid US phone number')
  for (const c of [hoursCheck(lead, now), capCheck(ledger, { cap, now }), approvalCheck(approvals, lead, now)]) if (!c.ok) reasons.push(c.reason)
  if (recording && !recordingNoticeSpoken) reasons.push('recording is on but the recording notice has not been spoken')
  return { ok: reasons.length === 0, reasons }
}
