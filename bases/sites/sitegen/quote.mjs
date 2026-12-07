/**
 * The instant-quote page: a short form plus a range for the usual jobs in the trade.
 *
 * Honesty rule (PACKAGES.md): a price is the owner's to state. On a live site the ranges come only from
 * `business.quote.ranges` (what the owner confirmed); with none, the page says a written estimate follows a look.
 * A preview shows the trade's typical jobs with placeholder numbers, clearly marked "to be confirmed by the owner".
 */
// [job, low, high, unit] in whole dollars. Placeholders for the preview only; never shown on a live site.
const R = (...rows) => rows.map(([job, low, high, unit = '']) => ({ job, low, high, unit }))
export const QUOTE_PLACEHOLDERS = {
  hvac: R(['Furnace or AC repair', 150, 600], ['AC installation', 4500, 9500], ['Furnace replacement', 3800, 8500], ['Seasonal tune-up', 90, 200]),
  roofing: R(['Leak repair', 250, 900], ['Full shingle replacement', 6500, 16000], ['Roof inspection', 150, 400], ['Gutter replacement', 1200, 3500]),
  plumbing: R(['Leak or drain repair', 150, 600], ['Water heater replacement', 1200, 3200], ['Fixture installation', 150, 450], ['Main line repair', 1500, 6000]),
  electrical: R(['Outlet or switch repair', 120, 350], ['Panel upgrade', 1800, 4500], ['EV charger install', 800, 2200], ['Lighting installation', 150, 900]),
  paving: R(['Driveway sealcoating', 300, 900], ['New asphalt driveway', 4500, 12000], ['Crack filling', 200, 600], ['Parking lot striping', 400, 1800]),
  remodeling: R(['Bathroom remodel', 9000, 28000], ['Kitchen remodel', 18000, 60000], ['Basement finishing', 20000, 55000], ['Room addition', 35000, 120000]),
  landscaping: R(['Lawn care (monthly)', 120, 320], ['Garden bed install', 500, 2500], ['Patio or walkway', 3000, 12000], ['Spring or fall cleanup', 250, 800]),
  tree: R(['Tree removal', 400, 2500], ['Trimming and pruning', 250, 1200], ['Stump grinding', 150, 500], ['Storm cleanup', 300, 2500]),
  concrete: R(['Driveway', 4500, 12000], ['Patio', 2500, 8000], ['Sidewalk or steps', 1200, 5000], ['Repair and resurfacing', 500, 3000]),
  fencing: R(['Wood fence (per linear ft)', 25, 55, ' / ft'], ['Vinyl fence (per linear ft)', 35, 70, ' / ft'], ['Gate install', 350, 1200], ['Fence repair', 150, 600]),
  garagedoor: R(['Spring replacement', 180, 450], ['Opener installation', 350, 800], ['New door installed', 1100, 3500], ['Service call', 90, 250]),
  pest: R(['One-time treatment', 150, 400], ['Quarterly plan (per visit)', 90, 180], ['Rodent exclusion', 400, 1500], ['Termite inspection', 75, 250]),
  painting: R(['Single room', 350, 900], ['Exterior repaint', 3500, 9500], ['Cabinet refinishing', 2500, 7000], ['Whole-interior repaint', 3500, 9000]),
  pressure: R(['House wash', 250, 600], ['Driveway wash', 150, 400], ['Deck cleaning', 200, 550], ['Roof soft-wash', 350, 900]),
  cleaning: R(['Standard home clean', 120, 280], ['Deep clean', 250, 550], ['Move-out clean', 250, 600], ['Office clean (per visit)', 100, 400]),
}

const H = (plain, neighborly, precise) => ({ plain, neighborly, precise })
const WORDS = {
  title: H('Get a quote', 'A quick price check', 'Estimate ranges'),
  lead: H('Pick the job, give us your number, and we call you back with a price.', 'Tell us a little about the job. You\'ll get a call back with a real price, not a guess.', 'Typical ranges for common jobs below. Every job gets a written estimate before work starts.'),
  rangeHead: H('What jobs usually cost', 'What to expect', 'Typical ranges'),
  button: H('Send my quote request', 'Ask for my price', 'Request a written estimate'),
}
const money = (n) => `$${Number(n).toLocaleString('en-US')}`

/** The ranges to show, or [] when a live site has none from the owner. Bad rows are dropped. */
export function rangesFor(b, preview) {
  const own = (b.quote?.ranges ?? []).filter((r) => r && r.job && Number.isFinite(r.low) && Number.isFinite(r.high) && r.low >= 0 && r.high >= r.low).map((r) => ({ job: String(r.job), low: r.low, high: r.high, unit: r.unit ? String(r.unit) : '' }))
  if (own.length) return { rows: own, placeholder: false }
  if (preview) return { rows: QUOTE_PLACEHOLDERS[b.trade] ?? [], placeholder: true }
  return { rows: [], placeholder: false }
}

export const quoteWords = (look) => ({ title: WORDS.title[look.voice], lead: WORDS.lead[look.voice], rangeHead: WORDS.rangeHead[look.voice], button: WORDS.button[look.voice] })
export const fmtRange = (r) => `${money(r.low)}–${money(r.high)}${r.unit}`
