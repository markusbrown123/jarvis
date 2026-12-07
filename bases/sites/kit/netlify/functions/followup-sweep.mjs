/**
 * Hourly: draft the reminder for each booked call a client's owner is due to send (09:00 the day before, owner's
 * time), and tell any owner whose email did not go through. After three tries the draft goes on JARVIS's feed so
 * Markus can pass it to them by hand. Sends nothing to a customer.
 */
import { sweep } from '../../lib/drafts.mjs'
import { resolveSite } from '../../lib/clients.mjs'

export default async () => {
  const done = await sweep({ resolveSite, base: (process.env.KIT_PUBLIC_URL || process.env.URL || '').replace(/\/+$/, '') })
  return new Response(JSON.stringify(done), { headers: { 'content-type': 'application/json' } })
}

export const config = { schedule: '@hourly' }
