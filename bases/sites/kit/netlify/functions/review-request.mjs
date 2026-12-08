/**
 * /api/admin/review-request — after a finished job, draft the Google review request for the owner to send. Bearer KIT_ADMIN_KEY only
 * (JARVIS, when Markus or the owner marks a job done).
 *
 *   POST { site, name, email?, phone?, job?, ref? }  → { ok, token, created, route }
 *
 * The kit never writes to the customer. The draft waits on the owner's approve page (/d/<token>), where they read it, change it and
 * send it themselves; the owner is emailed the link only on the owner route, exactly as for an enquiry. Every customer gets the same
 * request: nothing here can filter by how happy they are, offer anything, or write the review (FTC 2024 rule; Google policy).
 */
import { resolveSite } from '../../lib/clients.mjs'
import { followupRoute, notifyOwner, publicBase, reviewDraft } from '../../lib/drafts.mjs'
import { addEvent } from '../../lib/store.mjs'
import { adminOk, clean, json, readJson } from '../../lib/http.mjs'

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i

export default async (req) => {
  if (!adminOk(req)) return json(401, { error: 'unauthorised' })
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  let b
  try {
    b = await readJson(req, 8_000)
  } catch (e) {
    return json(e.status ?? 400, { error: e.message })
  }
  const site = await resolveSite(b.site)
  if (!site) return json(404, { error: 'unknown site' })
  // Like an enquiry: no follow-up in the package, no draft, and the customer's details are not stored.
  const route = followupRoute(site)
  if (route === 'none') return json(409, { error: "this site's package has no follow-up, so there is no owner draft to make" })
  if (!site.review?.url) return json(409, { error: "this site has no Google review link (site.review.url from the client's place ID)" })
  const customer = { name: clean(b.name, 100), email: clean(b.email, 254).toLowerCase(), phone: clean(b.phone, 40), job: clean(b.job, 200) }
  if (customer.email && !EMAIL.test(customer.email)) return json(400, { error: 'check: email' })
  if (!customer.email && !customer.phone) return json(400, { error: 'an email or phone for the customer' })
  const ref = clean(b.ref, 120) || `${customer.email || customer.phone}:${customer.job}`
  const { draft, created } = await reviewDraft(site, customer, ref)
  if (created) {
    await addEvent('review_request', site.id, draft.token)
    if (route === 'owner') await notifyOwner(draft, publicBase(req))
  }
  return json(created ? 201 : 200, { ok: true, token: draft.token, created, route })
}

export const config = { path: '/api/admin/review-request' }
