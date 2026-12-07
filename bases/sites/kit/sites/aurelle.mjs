/**
 * Aurelle Tower, the full-floor concept demo of the property explorer (public/explorer/aurelle/). A fictional
 * building: its facts come from the explorer's own property.json, so the page and the
 * assistant can never disagree. The booking link comes from BOOKING_URL_AURELLE (a Cal.com
 * link) once there is one; until then the widget offers the contact form instead.
 *
 * A real client's building is a copy of this file with its own property.json.
 */
import property from '../public/explorer/aurelle/property.json' with { type: 'json' }
import { explorerFacts } from '../lib/explorer-facts.mjs'

const name = property.property.name

export default {
  id: property.booking.site,
  name,
  origins: [],
  accent: property.theme.palette.accent,
  // the chat panel matches the page: light on a light palette
  theme: (([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b > 150)(property.theme.palette.bg.match(/\w\w/g).map((h) => parseInt(h, 16))) ? 'light' : 'dark',
  greeting: `Hi, I can answer questions about ${name}: the residences, what's available, prices, the amenities, or arranging a private tour.`,
  suggestions: ['Which floors are available?', 'Tell me about the penthouse', 'Arrange a private tour'],
  booking: { label: 'Book a private tour' },
  contact: {},
  reminder: {
    call: `private tour call for ${name}`,
    covers: `We'll go through the residences you're interested in at ${name} and set up a time to see them.`,
    bring: 'It helps to know the floors, the size and the budget you have in mind.',
  },
  thanks: "Thanks, we've got your details and will be in touch within one business day.",
  facts: explorerFacts(property),
}
