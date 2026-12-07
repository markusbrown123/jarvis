/**
 * Missed-call text-back (a stub: the draft is built and routed, nothing is sent).
 *
 * Twilio calls POST /api/missed-call?site=<client id> when a call to the business's number goes
 * unanswered. The kit checks Twilio's signature, keeps the missed call, and drafts a short text to
 * the caller for the owner to send from their own phone on the private approve page. Texting a
 * stranger automatically needs the business's Twilio number registered for US texting (A2P 10DLC),
 * which is not done, so no message is ever sent from here.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import { bookingFor } from './sites.mjs'

export const MISSED = new Set(['no-answer', 'busy', 'failed', 'canceled'])

/** Twilio's X-Twilio-Signature: base64 HMAC-SHA1 of the full URL plus every posted field (sorted by name) as name+value. */
export function twilioSignature(token, url, params) {
  const data = Object.keys(params).sort().reduce((s, k) => s + k + params[k], url)
  return createHmac('sha1', token).update(data).digest('base64')
}

export function signatureOk(token, url, params, given) {
  if (!token || !given) return false
  const a = Buffer.from(twilioSignature(token, url, params))
  const b = Buffer.from(String(given))
  return a.length === b.length && timingSafeEqual(a, b)
}

/** A US-style number in E.164, or null (short codes, withheld and foreign-looking values are dropped). */
export function callerPhone(v) {
  const d = String(v ?? '').replace(/[^\d+]/g, '')
  if (/^\+1\d{10}$/.test(d)) return d
  if (/^1?\d{10}$/.test(d)) return `+1${d.slice(-10)}`
  return null
}

/** The text for the owner to send. Short, plain, and it says who it is. */
export function draftTextback(site) {
  const book = bookingFor(site)
  const who = site?.name?.replace(/\.+$/, '') || 'us'
  const lines = [
    `Hi, this is ${who}. Sorry we missed your call.`,
    'Reply here with what you need done and the address and we will get back to you shortly.',
    book ? `Or pick a time that suits you: ${book.url}` : '',
  ].filter(Boolean)
  return { subject: `Missed call: ${who}`, body: lines.join(' ') }
}
