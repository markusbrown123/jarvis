/**
 * A lead (what Google says about a business) → the facts file the site generator builds from.
 * Only public listing data goes in; everything else is left for the owner to give us.
 */
import { TRADES } from './score.mjs'
import { reviewUrlFor } from '../../sitegen/launch.mjs'

export function fromLead(lead) {
  return {
    id: lead.id,
    name: lead.name,
    trade: lead.trade,
    type: TRADES[lead.trade]?.schema ?? 'HomeAndConstructionBusiness',
    telephone: lead.phone,
    areaServed: lead.city ? [lead.city] : [],
    address: { addressLocality: lead.city, addressRegion: lead.state, postalCode: lead.zip },
    showAddress: false,
    state: lead.state,
    hoursText: lead.hours ?? null,
    // The listing as Google shows it, kept so the launch check can compare the site's name, phone and address with it,
    // and the write-a-review link from the place ID for the post-job review request.
    google: lead.rating || lead.placeId
      ? {
          ...(lead.rating ? { rating: lead.rating, reviews: lead.reviews } : {}),
          url: lead.mapsUrl,
          ...(lead.placeId ? { reviewUrl: reviewUrlFor(lead.placeId) } : {}),
          listing: { name: lead.name, phone: lead.phoneDisplay ?? lead.phone, address: lead.address ?? null },
        }
      : null,
  }
}
