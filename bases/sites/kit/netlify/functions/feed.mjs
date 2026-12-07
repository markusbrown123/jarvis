/**
 * GET /api/feed?since=<ms> — what's come in since then, for JARVIS.
 *
 * Authorization: Bearer <KIT_ADMIN_KEY>. Each event comes with its lead or
 * booking, oldest first, at most 100 at a time; `cursor` is what to send as
 * `since` next.
 */
import { store } from '../../lib/store.mjs'
import { resolveSite } from '../../lib/clients.mjs'
import { featuresOf } from '../../lib/sites.mjs'
import { followupRoute } from '../../lib/drafts.mjs'
import { adminOk as authorised, json } from '../../lib/http.mjs'

// Which store an event's record lives in: a lead, a booking, or a client (agreed, paid, intake).
const recordOf = (e) =>
  e.type === 'lead' ? store('leads').get(e.ref, { type: 'json' }) : e.type === 'draft_undelivered' ? store('drafts').get(`t/${e.ref}`, { type: 'json' }) : e.type.startsWith('booking') ? store('bookings').get(e.ref, { type: 'json' }) : store('clients').get(`c/${e.ref}`, { type: 'json' })

export default async (req) => {
  if (req.method !== 'GET') return json(405, { error: 'GET only' })
  if (!authorised(req)) return json(401, { error: 'unauthorised' })
  const since = Number(new URL(req.url).searchParams.get('since')) || 0
  const events = store('events')
  const { blobs } = await events.list()
  const after = blobs
    .map((b) => b.key)
    .filter((k) => Number(k.split('-')[0]) > since)
    .sort()
    .slice(0, 100)
  const out = []
  // What each site has switched on and how its reminders read, so the follow-up drafts only for sites whose package includes them.
  const infos = new Map()
  const infoOf = async (id) => {
    if (!infos.has(id)) {
      const s = await resolveSite(id).catch(() => null)
      infos.set(id, s ? { name: s.name, client: Boolean(s.client), features: featuresOf(s), route: followupRoute(s), reminder: s.reminder ?? null } : null)
    }
    return infos.get(id)
  }
  for (const key of after) {
    const e = await events.get(key, { type: 'json' })
    if (!e) continue
    const record = await recordOf(e)
    out.push({ ...e, record, siteInfo: ['lead', 'booking', 'booking_rescheduled', 'booking_cancelled'].includes(e.type) ? await infoOf(e.site) : undefined })
  }
  return json(200, { events: out, cursor: out.length ? out.at(-1).at : since, more: after.length === 100 })
}

export const config = { path: '/api/feed' }
