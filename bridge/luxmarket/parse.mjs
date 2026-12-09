/**
 * Turn a listing-results page into rows. Two inputs give the same row shape:
 * - card objects captured from a page open in the browser (see station/extract.js), and
 * - raw HTML fetched over HTTP (parseHtml), used when the site serves it to a plain client.
 * Transaction type comes from the view and the listing itself, never from a guess:
 * a sale view gives 'sale'; a rental view gives 'rent'; 'charter' needs the word charter or crew
 * in the operator's own listing text. A helicopter or car for sale is never turned into a charter
 * or a rental here.
 */

const CATEGORY = {
  Yacht: 'yachts', Car: 'cars', Motorcycle: 'motorcycles', Jet: 'jets', Helicopter: 'helicopters', Watch: 'watches',
  Jewelry: 'jewelry', 'Real Estate': 'real_estate', 'Vacation rental': 'vacation_rentals', Extraordinaire: 'collectibles', Lifestyle: 'lifestyle',
}
export const categoryKey = (c) => CATEGORY[c] ?? (c ? c.toLowerCase().replace(/\s+/g, '_') : 'unknown')

const CATNORM = { RealEstate: 'Real Estate', VacationRental: 'Vacation rental', Vacationrental: 'Vacation rental', Watches: 'Watch', Cars: 'Car', Yachts: 'Yacht' }
export const normCategory = (c) => (c ? CATNORM[c.replace(/\s+/g, '')] ?? c : null)
const num = (v) => (v == null || v === '' || Number.isNaN(+v) ? null : +v)

/** rate unit from the price period text: "per week", "/night", "per day", "per hour" */
export function rateUnit(t) {
  const s = (t ?? '').toLowerCase()
  for (const u of ['hour', 'night', 'day', 'week', 'month']) if (s.includes(u)) return u
  return null
}

export function txnFor(view, card) {
  const text = `${card.title ?? ''} ${card.description ?? ''}`.toLowerCase()
  if (!view?.rental) return { txn: 'sale', evidence: 'listed in a for-sale view' }
  if (/\bcharter|\bcrew(ed)?\b/.test(text)) return { txn: 'charter', evidence: `listing text says "${(text.match(/charter\w*|crew\w*/) ?? [''])[0]}"` }
  return { txn: 'rent', evidence: `listed in the ${view.label} view with a ${card.rate_unit ?? 'stated'} rate` }
}

/** normalise one captured card into a listing row */
export function cardToRow(card, view, { source = 'jamesedition', base = 'https://www.jamesedition.com', checked_at } = {}) {
  const priceText = card.priceText ?? ''
  const por = /on request|upon request|poa/i.test(priceText)
  const slugName = (card.href ?? '').split('/').pop()?.replace(/-\d+$/, '').replace(/-/g, ' ') ?? ''
  const year = num((card.line ?? card.title ?? '').match(/\b(19|20)\d{2}\b/)?.[0])
  const unit = rateUnit(card.period ?? priceText)
  const row = {
    source, listing_id: String(card.id), url: card.href?.startsWith('http') ? card.href : base + (card.href ?? ''),
    title: card.title ?? (slugName ? slugName.replace(/\b\w/g, (c) => c.toUpperCase()) : card.line ?? null), line: card.line ?? null, category: normCategory(card.category) ?? view?.category_label ?? null,
    brand: card.brand ?? null, model: card.model ?? null, year,
    city: card.city || null, subdivision: card.subdivision || null, country: card.country || null, country_code: card.countryCode || null,
    lat: num(card.lat), lng: num(card.lng),
    price: por ? null : num(card.price), currency: por ? null : card.currency || null, price_usd: por ? null : num(card.priceUsd),
    price_on_request: por, rate_unit: unit, office_id: card.officeId ? String(card.officeId) : null, agent_id: card.agentId ? String(card.agentId) : null,
    seller_name: card.officeName || null, photos: num(card.photos), has_video: (card.tags ?? []).some((t) => /video/i.test(t)),
    media_coverage: card.photos == null ? 'unknown' : `${card.photos} photos${(card.tags ?? []).some((t) => /video/i.test(t)) ? ' + video' : ''}${(card.tags ?? []).some((t) => /3d|virtual|tour/i.test(t)) ? ' + tour' : ''}`,
    rights_status: 'not granted', vessel: card.title, checked_at,
  }
  if (view?.key === 'vacation_rentals' || /^\/vacation-rentals\//.test(card.href ?? '')) row.category = 'Vacation rental'
  const t = txnFor(view, { ...card, rate_unit: unit })
  row.txn = t.txn
  row.txn_evidence = t.evidence
  // a rental with a price but no rate unit cannot be compared: keep the price and flag it for confirmation
  if (view?.rental && !unit && row.price != null) row.txn_evidence += '; no rate unit published (confirm per night/week/month/year)'
  // a "wanted" ad is a buyer's request, not an asset for sale
  if (/\bwanted\b/i.test(`${card.line ?? ''} ${card.href ?? ''}`)) { row.txn = 'wanted'; row.txn_evidence = 'listing is a purchase request ("wanted"), not an asset offered' }
  return row
}

const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? null
const decode = (s) => s?.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>') ?? null

/** Parse the result cards out of fetched HTML. */
export function parseHtml(html) {
  const out = []
  // card boundaries are the card elements themselves (class ListingCard + data-id), never child parts like ListingCard__body
  const re = /<div class="ListingCard(?:\s[^"]*)?"([^>]*\bdata-id="[^"]*"[^>]*)>/g
  const starts = [...html.matchAll(re)]
  starts.forEach((m, i) => {
    const tag = m[0]
    const body = html.slice(m.index, starts[i + 1]?.index ?? m.index + 20000)
    const id = attr(tag, 'data-id')
    if (!id) return
    out.push({
      id, href: decode(body.match(/<a href="([^"]+)"/)?.[1]), title: decode(body.match(/<a href="[^"]+" title="([^"]*)"/)?.[1]),
      price: attr(tag, 'data-price'), priceUsd: attr(tag, 'data-price-usd'), currency: attr(tag, 'data-currency'),
      country: attr(tag, 'data-country'), countryCode: attr(tag, 'data-country-code'), subdivision: attr(tag, 'data-country-subdivision'), city: attr(tag, 'data-city'),
      officeId: attr(tag, 'data-office-id'), agentId: attr(tag, 'data-agent-id'), category: attr(tag, 'data-category'), brand: attr(tag, 'data-brand'), model: attr(tag, 'data-model'),
      lat: attr(tag, 'data-lat'), lng: attr(tag, 'data-lng'),
      photos: body.match(/View (\d+) photos/)?.[1] ?? null,
      priceText: decode(body.match(/ListingCard__price"[^>]*>([^<]*)</)?.[1]?.trim()),
      period: decode(body.match(/ListingCard__price-period"[^>]*>([^<]*)</)?.[1]?.trim()),
      tags: [...body.matchAll(/ListingCard__tag"[^>]*>([^<]*)</g)].map((t) => t[1].trim()),
      officeName: decode(body.match(/ListingCard__office-logo[\s\S]*?alt="([^"]*)"/)?.[1]),
    })
  })
  const total = num(html.match(/of ([\d,]+) [a-z ]+(?:for sale|for rent|rentals?)/i)?.[1]?.replace(/,/g, ''))
  return { cards: out, published_total: total }
}
