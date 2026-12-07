/**
 * POST /api/missed-call?site=<client id> — Twilio's webhook for a call the business did not answer.
 *
 * Form-encoded (CallSid, From, To, CallStatus or DialCallStatus). Needs TWILIO_AUTH_TOKEN; without it
 * the endpoint says so and does nothing. A missed call is kept, put on JARVIS's feed, and a text to the
 * caller is drafted for the owner to send themselves (lib/textback.mjs). Nothing is sent to anyone.
 */
import { addEvent, store, timeKey } from '../../lib/store.mjs'
import { json } from '../../lib/http.mjs'
import { resolveSite } from '../../lib/clients.mjs'
import { featuresOf } from '../../lib/sites.mjs'
import { createDraft, notifyOwner, publicBase } from '../../lib/drafts.mjs'
import { mailConfigured } from '../../lib/mail.mjs'
import { MISSED, callerPhone, draftTextback, signatureOk } from '../../lib/textback.mjs'

const twiml = () => new Response('<?xml version="1.0" encoding="UTF-8"?><Response/>', { status: 200, headers: { 'content-type': 'text/xml' } })
const SIX_HOURS = 6 * 3600_000

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  const token = process.env.TWILIO_AUTH_TOKEN
  if (!token) return json(503, { error: 'missed-call text-back is not set up on this kit yet' })
  const params = Object.fromEntries(new URLSearchParams(await req.text()))
  const base = publicBase(req)
  const url = `${base}${new URL(req.url).pathname}${new URL(req.url).search}`
  if (!signatureOk(token, url, params, req.headers.get('x-twilio-signature'))) return json(403, { error: 'bad signature' })

  const site = await resolveSite(new URL(req.url).searchParams.get('site'))
  if (!site?.client || !featuresOf(site).textback) return json(404, { error: 'unknown site' })
  const status = String(params.DialCallStatus || params.CallStatus || '').toLowerCase()
  const phone = callerPhone(params.From)
  if (!MISSED.has(status) || !phone || phone === callerPhone(params.To)) return twiml()

  const at = Date.now()
  const key = `${site.id}/${timeKey(at)}`
  await store('missedcalls').setJSON(key, { key, site: site.id, phone, sid: String(params.CallSid ?? '').slice(0, 64), status, at })
  await addEvent('missed_call', site.id, key, at)
  const { subject, body } = draftTextback(site)
  const { draft, created } = await createDraft({ site, kind: 'missedcall', ref: `${phone}:${Math.floor(at / SIX_HOURS)}`, to: { phone }, subject, body, about: [`A call to ${site.name} at ${new Date(at).toUTCString()} was not answered (${status}).`] })
  if (created && site.notifyEmail && mailConfigured() && site.followupTo !== 'markus') await notifyOwner(draft, base)
  return twiml()
}

export const config = { path: '/api/missed-call' }
