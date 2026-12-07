/**
 * Which luxury real estate agents and brokerages are worth a call, and why: every point comes
 * with a reason in words, because the reasons are what Markus says on the phone.
 *
 * score = price tier (0–40) + active listings (0–25) + weak current marketing (0–40: a poor
 * or missing site, no video) + fit (small). Excluded outright: closed, no phone, on the
 * Do-Not-Call list, already contacted or called.
 *
 * Price tier comes from the prices on their own home page when there are any; otherwise from
 * the market the business sits in, which is an estimate and capped at "high".
 */

export const STARTING_TOWNS = ['New Jersey', 'New York, NY', 'Philadelphia, PA']
export const QUERIES = ['luxury real estate agent', 'luxury real estate brokerage']

const TIER = {
  ultra: { pts: 40, text: 'Their listings run to $5M and up' },
  high: { pts: 30, text: 'Their listings sit around $2M to $5M' },
  upper: { pts: 18, text: 'Their listings sit around $1M to $2M' },
  mid: { pts: 6, text: 'Their listed prices are mostly under $1M' },
  unknown: { pts: 8, text: 'Price level unknown' },
}

// Markets where full-floor and high-end listings are the norm. Checked against name, address and city.
const HIGH_MARKETS =
  /\b(manhattan|tribeca|soho|noho|upper east side|upper west side|central park|west village|greenwich village|chelsea|hudson yards|park avenue|fifth avenue|madison avenue|east hampton|southampton|bridgehampton|sagaponack|rumson|alpine|saddle river|short hills|harding|mendham|far hills|bernardsville|princeton|rittenhouse|chestnut hill|gladwyne|main line|bryn mawr|villanova|radnor)\b/i
const UPPER_MARKETS = /\b(new york|brooklyn|hoboken|jersey city|weehawken|montclair|summit|ridgewood|westfield|millburn|livingston|red bank|philadelphia|haddonfield|cherry hill)\b/i

// Big brokerages have their own marketing teams, so an office listing is a weaker lead than a boutique.
export const BIG_BRAND = /\b(sotheby'?s|christie'?s|douglas elliman|corcoran|compass|coldwell banker|keller williams|re\/?max|century 21|exp realty|berkshire hathaway|weichert|howard hanna|real broker|engel\s*&\s*v[oö]lkers|halstead|brown harris stevens|serhant|barnes)\b/i
const LUXURY_WORDS = /\b(luxury|estates?|fine (homes|properties)|prestige|signature|penthouse|waterfront|manor)\b/i

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const money = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M` : `$${Math.round(n / 1000)}K`)

/** The price tier and where it came from. */
export function priceTier(lead) {
  const prices = lead.site?.re?.prices ?? []
  if (prices.length >= 2 || (prices.length === 1 && (lead.site?.re?.listings ?? 0) <= 2)) {
    const m = median(prices)
    const tier = m >= 5e6 ? 'ultra' : m >= 2e6 ? 'high' : m >= 1e6 ? 'upper' : 'mid'
    return { tier, from: 'site', median: m }
  }
  const where = `${lead.name ?? ''} ${lead.address ?? ''} ${lead.city ?? ''}`
  if (HIGH_MARKETS.test(where)) return { tier: 'high', from: 'market' }
  if (UPPER_MARKETS.test(where)) return { tier: 'upper', from: 'market' }
  return { tier: 'unknown', from: 'none' }
}

export function score(lead, { area = '', dnc = new Set(), contacted = new Set() } = {}) {
  const reasons = []
  const why = (pts, text) => (reasons.push({ pts, text }), pts)
  let excluded = null
  if (lead.businessStatus && lead.businessStatus !== 'OPERATIONAL') excluded = 'not operating'
  else if (!lead.phone) excluded = 'no phone number'
  else if (dnc.has(lead.phone) || lead.stage === 'dnc') excluded = 'on the Do-Not-Call list'
  else if (contacted.has(lead.phone) && !(lead.calls ?? []).length) excluded = 'already contacted by Automaton'
  else if ((lead.calls ?? []).length && !['no_answer', 'voicemail'].includes(lead.calls.at(-1).outcome)) excluded = 'already called'

  // price tier
  const t = priceTier(lead)
  if (t.from === 'site') why(TIER[t.tier].pts, `${TIER[t.tier].text} (median ${money(t.median)} on their own home page).`)
  else if (t.from === 'market') why(TIER[t.tier].pts, `Works in a high-end market (${lead.city ?? 'their area'}); their prices weren't visible, so this is an estimate.`)
  else why(TIER.unknown.pts, 'Price level unknown: their site shows no prices and the area is not a known high-end market.')
  if (LUXURY_WORDS.test(lead.name ?? '')) why(4, 'Markets itself as luxury.')
  const re = lead.site?.re
  if (re?.fullFloor) why(6, 'Mentions full-floor or penthouse residences: the building explorer fits them.')

  // active listings, as far as the home page shows
  const n = re?.listings ?? 0
  const lp = n >= 13 ? 25 : n >= 6 ? 20 : n >= 3 ? 12 : n >= 1 ? 6 : 0
  if (lp) why(lp, `About ${n} active listings visible on their home page${n >= 13 ? ' (a busy book)' : ''}.`)
  else if (re) why(0, 'No listings visible on their home page.')
  else why(0, 'Active listings unknown: no site to read.')

  // weak current marketing
  const s = lead.site?.status
  const siteWeak = !s ? 12 : s === 'weak' ? Math.min(24, 10 + 4 * (lead.site.notes?.length ?? 1)) : { none: 25, social: 24, parked: 24, broken: 22, ok: 0 }[s] ?? 0
  why(siteWeak, {
    none: 'No website at all.',
    social: 'Only a social or directory page, no site of their own.',
    parked: 'Their domain shows a parked or "coming soon" page.',
    broken: "Their website doesn't load.",
    weak: `Their site is weak: ${(lead.site?.notes ?? []).length} problems a visitor would notice.`,
    ok: 'Their site is reasonable.',
    undefined: 'Website not checked yet.',
  }[s])
  if (re && !re.video) why(15, 'No video on their home page: listings are shown as still photos only.')
  else if (!re && s && s !== 'ok' && s !== 'weak') why(8, 'No site to show video on.')
  else if (re?.video) why(0, 'They already show video on their home page.')

  // fit
  if (BIG_BRAND.test(lead.name ?? '')) why(-10, 'Part of a large brokerage, which usually has its own marketing team.')
  if ((lead.reviews ?? 0) >= 10) why(4, `${lead.reviews} Google reviews${lead.rating ? ` at ${lead.rating}★` : ''}: an established practice.`)
  if (lead.rating != null && lead.rating < 3.5) why(-8, `Rated ${lead.rating}★: reputation problems a video won't fix.`)
  if (lead.city && area.toLowerCase().includes(lead.city.toLowerCase())) why(3, `Based in ${lead.city}, the area we're working.`)

  const total = Math.max(0, Math.round(reasons.reduce((a, r) => a + r.pts, 0)))
  return { total, excluded, reasons, tier: t.tier, scoredAt: new Date().toISOString() }
}

export { cap, money }
