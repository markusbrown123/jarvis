/**
 * automaton.llc: what the assistant knows and how it behaves there.
 *
 * `facts` is all it may answer from — taken from the live automaton.llc page
 * (2026-10-26). Change a fact here and the assistant changes with it. The
 * booking link comes from BOOKING_URL_AUTOMATON (a Cal.com link) once there
 * is one; until then the widget offers the contact form instead.
 */
// The approved offer (Markus, 2026-12-07: the live bot may quote this ladder). The assistant's facts
// below and the public page (public/index.html) both come from here; test/automaton-page.test.mjs fails
// when a price on the page disagrees with it.
export const offer = {
  launch: { name: 'Launch', once: 1200, monthly: 79 },
  premium: { name: 'Premium', once: 3500, monthly: 149 },
  signature: { name: 'Signature', once: 7500, monthly: 299 },
}
export const usd = (n) => `$${n.toLocaleString('en-US')}`
const priceLine = (p) => `${p.name.toUpperCase()} — ${usd(p.once)} one time, plus ${usd(p.monthly)} a month.`

export default {
  id: 'automaton',
  name: 'Automaton',
  origins: ['https://automaton.llc', 'https://www.automaton.llc'],
  accent: '#c8ff00',
  greeting: "Hi — I'm Automaton's assistant. Ask about a website for your business, what it costs, or how fast it goes live.",
  suggestions: [`What do I get for ${usd(offer.launch.once)}?`, 'How fast is it live?', 'Can it book calls for me?'],
  booking: { label: 'Book a 15-minute call' },
  contact: { phone: '(862) 325-3923', email: 'support@automaton.llc' },
  reminder: {
    call: 'discovery call',
    covers: "We'll talk through what your business needs from its website and which package fits (Launch, Premium or Signature), then I'll tell you what comes next.",
    bring: "It helps to have your current website (if you have one) and your Google Business Profile to hand.",
  },
  thanks: "Thanks — we've got your details and will be in touch within one business day.",
  facts: `Automaton (automaton.llc) is a small team, based at the University of Pennsylvania, building custom websites for local service businesses: plumbers, electricians, HVAC technicians, roofers, painters, landscapers, pest control, cleaning companies, contractors, locksmiths, restoration companies and more.

Three packages. Each is a one-time build price plus a monthly plan that covers hosting, SSL, uptime monitoring, support and small text and image edits.

${priceLine(offer.launch)}
- A premium website built for the trade and service area, not a template. Mobile-first, click-to-call buttons, SEO copy written for local searches ("[trade] in [city]"), schema markup, Google Maps, and a link to the Google Business Profile.
- A booking assistant on the site (a chat like this one that answers visitors from the business's own facts and books calls into the owner's calendar), a missed-call text-back so a call that goes unanswered still gets a reply, and an instant quote page.
- Usually designed and ready to review within 12–24 hours of the short survey; live the same day it's approved; typically under 48 hours from survey to live.
- Unlimited revisions before launch. Nothing is charged until the owner approves the preview — if they don't want it, they don't pay.
- The owner owns their content (business info, copy, photos, branding). An existing domain can be connected; Automaton handles the DNS. If they leave, their content can be exported.

${priceLine(offer.premium)}
- Everything in Launch, plus walkthrough videos for the business, follow-up written after every new lead and booking (sent only once the owner approves it), and extra pages.

${priceLine(offer.signature)} For real estate: agents, developers and buildings.
- Everything in Premium, plus an interactive building explorer (click a floor, see the residence, its price and rooms, then walk through it room by room) and walkthrough videos for each listing.

Which one fits: Launch for a trade business that wants to be found and booked; Premium when the site should also keep following up and show the work on video; Signature for real estate. If the visitor is unsure, offer a short call. These prices are the current ones; do not quote any other price.

Contact: call (862) 325-3923 or email support@automaton.llc.`,
}
