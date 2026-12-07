/**
 * The reminder for a booked call, drafted the day before for Markus to send.
 *
 * Pure functions, no network: JARVIS's feed reader (bridge/hub/sitekit.mjs) and
 * tools/reminders.mjs both use them. Nothing here sends anything.
 *
 * When: 09:00 (REMINDER_HOUR) in the owner's time zone (KIT_OWNER_TZ, default
 * America/New_York) on the calendar day before the call. A call booked after
 * that moment is drafted straight away, unless it is under MIN_LEAD_MS away
 * (too late to be a reminder). Cancelled and past calls get none; a moved call
 * gets a fresh one for its new time.
 */

export const REMINDER_HOUR = 9
export const MIN_LEAD_MS = 2 * 3600_000
const DEFAULT_TZ = 'America/New_York'

const validZone = (tz) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return typeof tz === 'string' && tz ? tz : null
  } catch {
    return null
  }
}
export const ownerZone = (env = process.env) => validZone(env.KIT_OWNER_TZ) ?? DEFAULT_TZ

/** Wall-clock parts of an instant in a zone. */
function parts(ms, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
  const o = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, Number(p.value)]))
  return { y: o.year, m: o.month, d: o.day, h: o.hour, mi: o.minute, s: o.second }
}

/** The instant at which the wall clock in `tz` reads y-m-d h:mi (DST-safe; a skipped hour lands just after). */
export function zonedToUtc({ y, m, d, h = 0, mi = 0 }, tz) {
  const want = Date.UTC(y, m - 1, d, h, mi)
  let guess = want
  for (let i = 0; i < 3; i++) {
    const p = parts(guess, tz)
    const seen = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s)
    guess += want - seen
  }
  return guess
}

/** 09:00 in the owner's zone on the day before the call, as ms. */
export function reminderAt(startMs, tz = DEFAULT_TZ, hour = REMINDER_HOUR) {
  const p = parts(startMs, tz)
  const dayBefore = new Date(Date.UTC(p.y, p.m - 1, p.d - 1))
  return zonedToUtc({ y: dayBefore.getUTCFullYear(), m: dayBefore.getUTCMonth() + 1, d: dayBefore.getUTCDate(), h: hour }, tz)
}

export const reminderId = (b) => `sites:reminder:${b.uid}:${b.start}`

/**
 * Where a booking stands: 'none' (cancelled, past, or no usable time),
 * 'later' (not yet the day before), 'due' (draft it now), 'too_late' (under two hours away).
 */
export function reminderState(b, now = Date.now(), tz = DEFAULT_TZ) {
  const start = Date.parse(b?.start)
  if (!b || b.status === 'cancelled' || Number.isNaN(start) || start <= now) return { state: 'none' }
  if (start - now < MIN_LEAD_MS) return { state: 'too_late', at: reminderAt(start, tz) }
  const at = reminderAt(start, tz)
  return { state: now >= at ? 'due' : 'later', at }
}

export const firstName = (name) => {
  const n = String(name ?? '').trim().split(/\s+/)[0]
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'there'
}

/** "Thursday, December 10 at 2:00 PM EST" in a zone. */
export function whenIn(startMs, tz) {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' }).format(startMs)
  const time = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(startMs)
  return `${day} at ${time}`
}

const httpsOnly = (u) => (typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u) ? u : '')

// Cal.com merges the booker's own `metadata` over its video link, so a link on another host is only put
// in the draft once Markus has looked at it (reminderItem says so).
const KNOWN_CALL_HOSTS = /(^|\.)(cal\.com|daily\.co|meet\.google\.com|zoom\.us|zoom\.com|teams\.microsoft\.com|teams\.live\.com|whereby\.com|webex\.com|gotomeeting\.com)$/i
export function knownJoinLink(u) {
  const url = httpsOnly(u)
  if (!url) return ''
  try {
    return KNOWN_CALL_HOSTS.test(new URL(url).hostname) ? url : ''
  } catch {
    return ''
  }
}

/**
 * The draft: { subject, body, whenForThem, whenForOwner }. The wording of what the call
 * covers and what to bring comes from the site's `reminder` block (kit/sites/*.mjs), so it
 * can only say what's written there.
 */
export function draftReminder(b, site, { tz = DEFAULT_TZ, signoff = 'Markus' } = {}) {
  const start = Date.parse(b.start)
  const theirZone = validZone(b.timeZone) ?? tz
  const r = site?.reminder ?? {}
  const sender = r.signoff || signoff
  const call = r.call || 'call'
  const whenForThem = whenIn(start, theirZone)
  const whenForOwner = whenIn(start, tz)
  const minutes = Date.parse(b.end) > start ? Math.round((Date.parse(b.end) - start) / 60000) : 0
  const length = minutes ? `${minutes}-minute ` : ''
  const join = knownJoinLink(b.joinUrl)
  const lines = [
    `Hi ${firstName(b.name)},`,
    '',
    `A quick reminder that we have our ${length}${call} on ${whenForThem}.`,
    r.covers && '',
    r.covers,
    r.bring && '',
    r.bring,
    join && '',
    join && `You can join here: ${join}`,
    '',
    'If that time no longer works, use the link in your booking confirmation email to pick another, or just reply and tell me.',
    '',
    `See you then,`,
    sender,
  ].filter((l) => l !== undefined && l !== false && l !== null)
  return {
    subject: `Reminder: our ${call}, ${new Intl.DateTimeFormat('en-US', { timeZone: theirZone, weekday: 'long' }).format(start)} at ${new Intl.DateTimeFormat('en-US', { timeZone: theirZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(start)}`,
    body: lines.join('\n'),
    whenForThem,
    whenForOwner,
  }
}

/**
 * What the Needs item for a reminder should hold. `b` is the booking record
 * (uid, site, status, title, start, end, name, email, timeZone, joinUrl, answers).
 */
export function reminderItem(b, site, { tz = DEFAULT_TZ } = {}) {
  const d = draftReminder(b, site, { tz })
  const them = d.whenForThem === d.whenForOwner ? '' : ` (${d.whenForThem} for them)`
  const odd = httpsOnly(b.joinUrl) && !knownJoinLink(b.joinUrl) ? ` The join link (${b.joinUrl}) is on an unfamiliar site, so it is left out of the draft: check it, add it yourself if it is right.` : ''
  return {
    id: reminderId(b),
    title: `Send a reminder: ${b.name || b.email}, ${d.whenForOwner}`.slice(0, 140),
    why: `${b.name || 'They'} booked a ${site?.reminder?.call ?? 'call'} for ${d.whenForOwner}${them}. Nothing goes out until you send it.${odd}`,
    instructions: `To: ${b.email}\nSubject: ${d.subject}\n\n${d.body}`,
    subject: d.subject,
    body: d.body,
  }
}
