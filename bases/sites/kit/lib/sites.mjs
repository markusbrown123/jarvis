/**
 * The sites this kit serves. Add one: a module in sites/ and a line here.
 * A paying client's site needs neither: its facts live on its client record (lib/clients.mjs),
 * set through the admin function, so a new client never means a new deploy of the kit.
 */
import { createHmac } from 'node:crypto'
import automaton from '../sites/automaton.mjs'
import walkthroughs from '../sites/walkthroughs.mjs'
import calder from '../sites/calder.mjs'
import aurelle from '../sites/aurelle.mjs'
import studioSample from '../sites/studio-sample.mjs'

const SITES = { automaton, walkthroughs, calder, aurelle, 'studio-sample': studioSample }

export const getSite = (id) => (typeof id === 'string' && Object.hasOwn(SITES, id) ? SITES[id] : null)

/** What a site has switched on. A built-in site has everything; a client has what its package says, nothing until set. */
export const featuresOf = (site) => ({
  assistant: site?.features ? Boolean(site.features.assistant) : !site?.client,
  booking: site?.features ? Boolean(site.features.booking) : !site?.client,
  followup: site?.features ? Boolean(site.features.followup) : !site?.client,
  textback: site?.features ? Boolean(site.features.textback) : !site?.client,
})

/**
 * The secret for one client's Cal.com webhook, worked out from the kit's own CAL_WEBHOOK_SECRET so each client's
 * calendar account signs with a secret of its own and nothing extra is stored. Whoever holds the master can print it.
 */
export const webhookSecretFor = (siteId, master) => createHmac('sha256', master).update(`cal-webhook:${siteId}`).digest('hex')

/** The booking link for a site: BOOKING_URL_<SITE> (e.g. a Cal.com link), else its own, else none yet. A site without booking has none. */
export function bookingFor(site) {
  if (!featuresOf(site).booking) return null
  const url = process.env[`BOOKING_URL_${site.id.toUpperCase()}`] || site.booking?.url || null
  return url && /^https:\/\//.test(url) ? { url, label: site.booking?.label ?? 'Book a call' } : null
}

/** What the widget may know about a site: never its instructions or anything private. */
export const publicConfig = (site) => ({
  id: site.id,
  name: site.name,
  accent: site.accent,
  theme: site.theme === 'light' ? 'light' : 'dark',
  greeting: site.greeting,
  suggestions: site.suggestions,
  booking: bookingFor(site),
  contact: site.contact,
  thanks: site.thanks,
})
