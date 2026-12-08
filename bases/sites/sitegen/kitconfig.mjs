/**
 * What a client site ships with besides its pages: which of the kit's layers are switched on, and the
 * facts the assistant may answer from, written out of the same business record the site is built from
 * (so the page and the assistant cannot disagree). Pure functions; nothing here talks to the kit.
 *
 * Packages are PACKAGES.md's three layers: `site` (none), `bot` (assistant and booking), `followup`
 * (those and the drafted replies and reminders). They are switches, not prices.
 */

export const PACKAGE_FEATURES = {
  site: { assistant: false, booking: false, followup: false, textback: false },
  bot: { assistant: true, booking: true, followup: false, textback: true },
  followup: { assistant: true, booking: true, followup: true, textback: true },
}

/** Markus's own Cal.com discovery call: the booking link a site ships with until its owner has a calendar of their own. */
export const DEFAULT_BOOKING_URL = 'https://cal.com/markus-brown-tg4mc0/discovery-call'

/** The agreement plan (kit/lib/agreement.mjs) that describes what each package switches on. */
export const PACKAGE_PLAN = { site: 'launch', bot: 'assist', followup: 'premium' }

export function featuresFor(pkg) {
  if (!Object.hasOwn(PACKAGE_FEATURES, pkg)) throw new Error(`package is one of: ${Object.keys(PACKAGE_FEATURES).join(', ')}`)
  return { ...PACKAGE_FEATURES[pkg] }
}

const line = (label, v) => (v ? `${label}: ${v}` : null)

/**
 * The assistant's written facts. Only what the owner's own record says: services, area, hours,
 * licence, reviews, contact, the owner's own words about the business and any FAQ or price notes
 * the owner approved. Anything not given is not said; the assistant is told to offer a call.
 */
export function factsFor(m) {
  const g = m.google
  const out = []
  out.push(`${m.name} is a ${m.noun} business${m.city ? ` in ${m.city}${m.st ? `, ${m.st}` : ''}` : ''}${m.areaText ? `, serving ${m.areaText}${m.areas?.length ? ' and nearby' : ''}` : ''}.`)
  out.push(['SERVICES', ...m.services.map((s) => `- ${s.name}${s.description ? `: ${s.description}` : ''}`)].join('\n'))
  const details = [
    line('Phone', m.phone),
    m.email && line('Email', m.email),
    m.hoursText?.length && `Hours:\n${m.hoursText.map((h) => `- ${h}`).join('\n')}`,
    m.license && line('Licence', m.license),
    m.insured && 'Insured: yes',
    g?.rating && `Google rating: ${g.rating} out of 5 from ${g.reviews} reviews`,
    m.emergency && line('Emergencies', m.emergency),
  ].filter(Boolean)
  out.push(['THE BUSINESS', ...details].join('\n'))
  if (m.about) out.push(`IN THE OWNER'S WORDS\n${m.about}`)
  if (m.faq?.length) out.push(['QUESTIONS CUSTOMERS ASK, ANSWERED BY THE OWNER', ...m.faq.filter((f) => f?.q && f?.a).map((f) => `Q: ${f.q}\nA: ${f.a}`)].join('\n'))
  out.push(
    ['PRICE AND TIMING', m.pricingNotes ? m.pricingNotes : `${m.name} gives an estimate once they have heard about the job. No price, discount, timeline or appointment time is quoted in chat; offer the call or take their details.`].join('\n'),
  )
  out.push(
    `HOW TO GET STARTED\nCall ${m.phone}${m.bookingUrl ? ', or book a time from the site' : ''}, or leave a name and number and ${m.name} will call back. The assistant cannot book on anyone's behalf, see a calendar or send messages; the buttons on the site do that.`,
  )
  return out.join('\n\n')
}

/** The site block the kit stores for a client (kit/lib/clients.mjs cleanSiteBlock accepts exactly this). */
export function siteBlock(m, { bookingUrl } = {}) {
  const town = m.city
  const bookingLabel = m.bookingLabel || 'Book a call'
  const r = m.reminder ?? {}
  return {
    facts: factsFor({ ...m, bookingUrl }),
    greeting: `Hi, I can answer questions about ${m.name}: what we do, where we work and how to get an estimate.`,
    suggestions: ['What services do you offer?', town ? `Do you work in ${town}?` : 'Where do you work?', bookingUrl ? 'Book a time' : 'How do I get an estimate?'],
    accent: m.accent,
    theme: m.look.pal.theme === 'dusk' ? 'dark' : 'light',
    ...(bookingUrl ? { booking: { url: bookingUrl, label: bookingLabel } } : {}),
    // The client's Google write-a-review link, for the post-job review request the owner approves (kit/lib/drafts.mjs).
    ...(m.google?.reviewUrl ? { review: { url: m.google.reviewUrl } } : {}),
    reminder: {
      call: r.call || `call with ${m.name}`,
      signoff: r.signoff || m.ownerName || m.name,
      covers: r.covers || "We'll talk through the work you need done and what the next step is.",
      bring: r.bring || 'It helps to have the address and a short description of the work ready, and photos if you have them.',
    },
  }
}
