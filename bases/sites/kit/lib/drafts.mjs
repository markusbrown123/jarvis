/**
 * Follow-up drafts for a client's site, for the business owner to approve.
 *
 * Where a draft goes (`followupRoute`):
 *   owner   the owner gets an email with the enquiry and a reply already written, and a link to
 *           /d/<token> where they read it, change it and send it from their own email or phone.
 *           The kit never writes to the customer; nothing is sent in the owner's name.
 *   markus  Markus's Needs list through JARVIS (a hand-held client, or the owner cannot be emailed yet).
 *   none    the package has no follow-up.
 *
 * The wording is plain templates from the site's own written facts: no model, no cost, and nothing
 * (price, promise, time) that the site has not already said.
 */
import { randomBytes } from 'node:crypto'
import { store, addEvent } from './store.mjs'
import { featuresOf, bookingFor } from './sites.mjs'
import { draftReminder, firstName, knownJoinLink, ownerZone, reminderState, whenIn } from './reminders.mjs'
import { esc, mailConfigured, sendMail } from './mail.mjs'

export const MAX_TRIES = 3

/** Where this site's follow-up drafts go. */
export function followupRoute(site, env = process.env) {
  if (!featuresOf(site).followup) return 'none'
  if (!site?.client) return 'markus'
  if (site.followupTo === 'markus') return 'markus'
  return site.notifyEmail && mailConfigured(env) ? 'owner' : 'markus'
}

const signoffOf = (site) => site?.reminder?.signoff || site?.name || 'The team'
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/** The reply to a new enquiry. */
export function draftLeadReply(site, lead) {
  const book = bookingFor(site)
  const lines = [
    `Hi ${firstName(lead.name)},`,
    '',
    `Thanks for getting in touch with ${site.name}. I have your message and I'd like to help.`,
    '',
    book ? `The quickest way to fix a time with me is here: ${book.url}` : 'What time today or tomorrow suits you for a quick call?',
    lead.phone ? `If you would rather talk it through, I can call you on ${lead.phone}.` : 'Reply with a number that suits you and I will call.',
    '',
    'Best,',
    signoffOf(site),
  ]
  return { subject: `Your enquiry to ${site.name}`, body: lines.join('\n') }
}

/** Confirmation of a booked (or moved) call. */
export function draftConfirmation(site, b, tz = ownerZone()) {
  const r = site?.reminder ?? {}
  const start = Date.parse(b.start)
  const zone = b.timeZone || tz
  const when = whenIn(start, zone)
  const join = knownJoinLink(b.joinUrl)
  const call = r.call || 'call'
  const lines = [
    `Hi ${firstName(b.name)},`,
    '',
    `This is to confirm our ${call} on ${when}.`,
    r.covers && '',
    r.covers,
    r.bring && '',
    r.bring,
    join && '',
    join && `You can join here: ${join}`,
    '',
    'If that time no longer works, use the link in your booking confirmation email to pick another, or just reply and tell me.',
    '',
    'Best,',
    signoffOf(site),
  ].filter((l) => l !== undefined && l !== false && l !== null)
  return { subject: `Confirming our ${call}, ${when}`, body: lines.join('\n') }
}

/**
 * The post-job review request, for the owner to send from their own email or phone. Every customer gets the same words:
 * no asking only the happy ones, nothing offered for a review, and no review written or edited for them (FTC 2024
 * fake-review rule; Google's review policy). Null when the site has no Google review link.
 */
export function draftReviewRequest(site, customer) {
  const url = site?.review?.url
  if (!url) return null
  const lines = [
    `Hi ${firstName(customer.name)},`,
    '',
    `Thank you for choosing ${site.name}${customer.job ? ` for ${customer.job}` : ''}.`,
    '',
    'If you have a minute, would you leave a review on Google about how it went? Honest feedback, good or bad, helps us and helps your neighbours choose.',
    url,
    '',
    'Thanks,',
    signoffOf(site),
  ]
  return { subject: `How did we do? ${site.name}`, body: lines.join('\n') }
}

const token = () => randomBytes(16).toString('hex')
const S = () => store('drafts')

export const getDraft = async (t) => (/^[0-9a-f]{32}$/.test(String(t)) ? S().get(`t/${t}`, { type: 'json' }) : null)
export const putDraft = (d) => S().setJSON(`t/${d.token}`, d)

/**
 * Make a draft once per (kind, ref): asking again returns the one already made. `to` is who the owner will write to.
 * → { draft, created }
 */
export async function createDraft({ site, kind, ref, to, subject, body, about, bookingUid = null }) {
  const key = `r/${kind}:${ref}`
  const have = await S().get(key, { type: 'json' })
  if (have) {
    const d = await getDraft(have.token)
    if (d) return { draft: d, created: false }
  }
  const d = { token: token(), site: site.id, siteName: site.name, ownerEmail: site.notifyEmail ?? null, kind, ref, to, subject, body, about, bookingUid, state: 'pending', tries: 0, notified: false, at: Date.now() }
  await putDraft(d)
  await S().setJSON(key, { token: d.token })
  return { draft: d, created: true }
}

const KIND = { lead: 'New enquiry', booking: 'Call booked', reminder: 'Reminder due', missedcall: 'Missed call', review: 'Review request' }
export const publicBase = (req, env = process.env) => (env.KIT_PUBLIC_URL || env.URL || (req ? new URL(req.url).origin : '')).replace(/\/+$/, '')

/** The email to the owner: what happened, the reply that is ready, and the link. Counts the try; true once Resend took it. */
export async function notifyOwner(d, base, { extra = '' } = {}) {
  if (!d.ownerEmail || !base) return false
  d.tries = (d.tries ?? 0) + 1
  const url = `${base}/d/${d.token}`
  const who = d.to?.name || d.to?.phone || d.to?.email || 'a customer'
  const html = `<p>${esc(KIND[d.kind] ?? 'Follow-up')} on ${esc(d.siteName)}'s website: <strong>${esc(who)}</strong>.</p>
${extra}<p>${d.kind === 'reminder' ? 'A reminder for the call is' : 'A reply is'} written and waiting for you. Read it, change anything you like, and send it from your own email or phone. Nothing goes out unless you send it.</p>
<p><a href="${esc(url)}" style="background:#1f4fbf;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:700;display:inline-block">Review and send</a></p>
<p style="color:#777;font-size:13px">Or open: ${esc(url)}<br>This link is private to you; please do not forward it.</p>`
  const text = `${KIND[d.kind] ?? 'Follow-up'} on ${d.siteName}'s website: ${who}.\n\nA ${d.kind === 'reminder' ? 'reminder' : 'reply'} is written and waiting. Review, change and send it from your own email or phone: ${url}\n\nNothing goes out unless you send it.`
  d.notified = await sendMail({ to: d.ownerEmail, subject: `${KIND[d.kind] ?? 'Follow-up'}: ${who}, reply ready`, html, text, replyTo: d.to?.email })
  await putDraft(d)
  if (!d.notified && d.tries >= MAX_TRIES) await addEvent('draft_undelivered', d.site, d.token)
  return d.notified
}

/** A draft for a lead. */
export async function leadDraft(site, lead, ref) {
  const { subject, body } = draftLeadReply(site, lead)
  const about = [lead.message && `They wrote: ${clip(lead.message, 600)}`, lead.page && `From the page: ${lead.page}`].filter(Boolean)
  const { draft, created } = await createDraft({ site, kind: 'lead', ref, to: { name: lead.name, email: lead.email, phone: lead.phone }, subject, body, about })
  return { draft, created }
}

/** A review request after a finished job; `ref` makes it once per job. Null when the site has no review link. */
export async function reviewDraft(site, customer, ref) {
  const d = draftReviewRequest(site, customer)
  if (!d) return null
  const about = [customer.job && `Job: ${clip(customer.job, 200)}`, 'Send this to every customer the same way, whatever you expect them to say. Offer nothing for a review, and never write or edit one for them.'].filter(Boolean)
  return createDraft({ site, kind: 'review', ref, to: { name: customer.name, email: customer.email, phone: customer.phone }, subject: d.subject, body: d.body, about })
}

export async function bookingDraft(site, b, tz = ownerZone()) {
  const { subject, body } = draftConfirmation(site, b, tz)
  const about = [`${b.title || 'A call'} on ${whenIn(Date.parse(b.start), tz)} (your time)`, b.timeZone && `Their time zone: ${b.timeZone}`, ...Object.entries(b.answers ?? {}).map(([k, v]) => `${k}: ${v}`)].filter(Boolean)
  return createDraft({ site, kind: 'booking', ref: `${b.uid}:${b.start}`, to: { name: b.name, email: b.email }, subject, body, about, bookingUid: b.uid })
}

export async function reminderDraft(site, b, tz = ownerZone()) {
  const d = draftReminder(b, site, { tz })
  const about = [`${b.title || 'Call'} on ${d.whenForOwner} (your time); ${d.whenForThem} for them`]
  return createDraft({ site, kind: 'reminder', ref: `${b.uid}:${b.start}`, to: { name: b.name, email: b.email }, subject: d.subject, body: d.body, about, bookingUid: b.uid })
}

/** One pass for the scheduled function: reminders now due, and owners who have not yet been told. Returns what it did. */
export async function sweep({ now = Date.now(), resolveSite, base = publicBase(null) } = {}) {
  const done = { reminders: 0, emailed: 0, undelivered: 0 }
  const tz = ownerZone()
  const bookings = store('bookings')
  const { blobs } = await bookings.list()
  for (const { key } of blobs.slice(0, 500)) {
    const b = await bookings.get(key, { type: 'json' })
    if (!b || reminderState(b, now, tz).state !== 'due') continue
    const site = await resolveSite(b.site)
    if (!site || followupRoute(site) !== 'owner') continue
    const { draft, created } = await reminderDraft(site, b, tz)
    if (created) {
      done.reminders++
      if (await notifyOwner(draft, base)) done.emailed++
    }
  }
  const drafts = store('drafts')
  const { blobs: ds } = await drafts.list({ prefix: 't/' })
  for (const { key } of ds.slice(0, 500)) {
    const d = await drafts.get(key, { type: 'json' })
    if (!d || d.notified || d.state !== 'pending' || d.tries >= MAX_TRIES || (!d.tries && now - d.at < 600_000)) continue
    if (await notifyOwner(d, base)) done.emailed++
  }
  return done
}
