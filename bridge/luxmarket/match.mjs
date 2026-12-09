/**
 * Buyer brief → sourced matches. A brief in plain language is read into requirements; each stored
 * listing is checked against each requirement as met / not met / unknown, with the source of the fact.
 * Nothing is inferred into a fact: a weekly charter rate does not answer a four-hour budget, it makes
 * the budget "unknown" and becomes the question for the operator. Zero matches are reported as such.
 */
import { inSaved, SAVED } from './views.mjs'

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 }
const n = (s) => {
  if (s == null) return null
  if (/^\d+$/.test(s)) return +s
  const [t, u] = s.toLowerCase().split('-')
  return u ? TENS[t] + WORDS[u] : WORDS[t] ?? null
}
const TENS = { twenty: 20, thirty: 30, forty: 40 }
const NUM = '(?<![\\w-])(\\d+|(?:twenty|thirty|forty)-(?:one|two|three|four|five|six|seven|eight|nine)|' + Object.keys(WORDS).join('|') + ')'

export function parseBrief(text) {
  const t = text.toLowerCase()
  const req = { text }
  for (const [k, s] of Object.entries(SAVED)) if (k !== 'global' && s.cities.test(t)) req.region = k
  if (!req.region) req.place = text.split(',')[0].trim()
  const g = t.match(new RegExp(NUM + '\\s+(guests|people|persons|pax|adults)'))
  if (g) req.party = n(g[1])
  const d = t.match(new RegExp(NUM + '\\s+(hours?|days?|nights?|weeks?)'))
  if (d) req.duration = { value: n(d[1]), unit: d[2].replace(/s$/, '') }
  const b = t.match(/\$\s?([\d,.]+)\s*(k|m)?/) ?? t.match(/budget\D{0,10}([\d,.]+)\s*(k|m)?/)
  if (b) req.budget_usd = +b[1].replace(/,/g, '') * (b[2] === 'k' ? 1e3 : b[2] === 'm' ? 1e6 : 1)
  if (/\bbuy|purchase|for sale/.test(t)) req.kind = 'purchase'
  else if (/on the water|yacht|boat|charter|cruise|sail/.test(t)) req.kind = 'yacht_charter'
  else if (/\bstay|villa rental|nights?\b|vacation/.test(t)) req.kind = 'stay'
  else if (/\b(rent|drive)\b.*\b(car|suv|escalade|g ?63|s ?580)|\b(car|suv) rental/.test(t)) req.kind = 'car_rental'
  const ASSET = { Yacht: /yacht|boat/, Helicopter: /helicopter/, Jet: /\bjet\b|aircraft|plane/, Car: /\bcar\b|suv|escalade|g ?63|s ?580/, Watch: /watch/, 'Real Estate': /villa|house|home|apartment|condo|penthouse/ }
  for (const [cat, re] of Object.entries(ASSET)) if (re.test(t)) { req.asset = cat; break }
  req.features = []
  for (const f of ['shaded dining', 'jacuzzi', 'water toys', 'pool', 'gym', 'beach', 'ocean view', 'chef', 'tender', 'jet ski', 'flybridge']) if (t.includes(f)) req.features.push(f)
  return req
}

const span = (d) => `${d.value} ${d.unit}${d.value === 1 ? '' : 's'}`
const HOURS = { hour: 1, day: 24, night: 24, week: 168, month: 720 }

function checkBudget(req, l) {
  if (!req.budget_usd) return null
  if (l.price_on_request) return { req: 'budget', state: 'unknown', why: 'price on request', src: l.url }
  if (!l.price_usd) return { req: 'budget', state: 'unknown', why: 'no price published', src: l.url }
  if ((l.txn === 'rent' || l.txn === 'charter') && !l.rate_unit) return { req: 'budget', state: 'unknown', why: 'rate published without a period (per hour, day or week)', src: l.url }
  if (!req.duration || !l.rate_unit) return { req: 'budget', state: l.price_usd <= req.budget_usd ? 'met' : 'not met', why: `listed at $${Math.round(l.price_usd).toLocaleString('en-US')}${l.rate_unit ? ' per ' + l.rate_unit : ''}`, src: l.url }
  const wantH = req.duration.value * (HOURS[req.duration.unit] ?? 1)
  const unitH = HOURS[l.rate_unit] ?? 168
  if (wantH >= unitH) {
    const cost = l.price_usd * (wantH / unitH)
    return { req: 'budget', state: cost <= req.budget_usd ? 'met' : 'not met', why: `$${Math.round(l.price_usd).toLocaleString('en-US')} per ${l.rate_unit} → about $${Math.round(cost).toLocaleString('en-US')} for ${span(req.duration)}`, src: l.url }
  }
  // a shorter booking than the published unit: the listing says nothing about its price, so budget fit stays unknown
  return { req: 'budget', state: 'unknown', why: `${rateName(req.duration)} rate requires operator confirmation. Only a ${l.rate_unit}ly rate is published ($${Math.round(l.price_usd).toLocaleString('en-US')} per ${l.rate_unit}).`, src: l.url }
}

const WORD_OF = Object.fromEntries(Object.entries(WORDS).map(([w, v]) => [v, w]))
const rateName = (d) => { const w = WORD_OF[d.value] ?? String(d.value); return `${w[0].toUpperCase()}${w.slice(1)}-${d.unit}` }

/** Only an operator's own published minimum can rule a booking out; nothing is inferred from the rate unit. */
function checkMinimum(req, l, d) {
  const min = d.min_duration
  if (!req.duration || !min?.value || !HOURS[min.unit]) return null
  const ok = req.duration.value * (HOURS[req.duration.unit] ?? 1) >= min.value * HOURS[min.unit]
  return { req: `booking of ${span(req.duration)}`, state: ok ? 'met' : 'not met', why: ok ? `operator's published minimum is ${span(min)}` : `the operator publishes a minimum booking of ${span(min)}${min.text ? ` ("${min.text}")` : ''}, which rules out ${span(req.duration)}`, src: min.src ?? l.url }
}

export function evaluate(req, l) {
  const d = l.detail ? (typeof l.detail === 'string' ? JSON.parse(l.detail) : l.detail) : {}
  const checks = []
  if (req.region) checks.push({ req: `location: ${SAVED[req.region].label}`, state: inSaved(req.region, l) ? 'met' : 'not met', why: `${l.city ?? '?'}, ${l.country ?? '?'}`, src: l.url })
  if (req.place) {
    const where = `${l.city ?? ''} ${l.subdivision ?? ''} ${l.country ?? ''} ${d.home_port ?? ''}`.toLowerCase()
    checks.push({ req: `location: ${req.place}`, state: where.includes(req.place.toLowerCase()) ? 'met' : 'not met', why: `${l.city ?? '?'}, ${l.country ?? '?'}`, src: l.url })
  }
  if (req.kind === 'yacht_charter') checks.push({ req: 'offered for charter or rent', state: l.category === 'Yacht' && (l.txn === 'charter' || l.txn === 'rent') ? 'met' : 'not met', why: l.txn_evidence ?? l.txn, src: l.url })
  if (req.kind === 'stay') checks.push({ req: 'offered as a stay', state: l.category === 'Vacation rental' || (l.category === 'Real Estate' && l.txn === 'rent') ? 'met' : 'not met', why: l.txn_evidence, src: l.url })
  if (req.kind === 'car_rental') checks.push({ req: 'offered for rent', state: l.category === 'Car' && l.txn === 'rent' ? 'met' : 'not met', why: l.txn === 'sale' ? 'listed for sale; no operator evidence of rental' : l.txn_evidence, src: l.url })
  if (req.kind === 'purchase') checks.push({ req: 'for sale', state: l.txn === 'sale' ? 'met' : 'not met', why: l.txn_evidence ?? l.txn, src: l.url })
  if (req.asset && req.kind !== 'yacht_charter') checks.push({ req: req.asset.toLowerCase(), state: l.category === req.asset ? 'met' : 'not met', why: l.category ?? 'category unknown', src: l.url })
  if (req.party) {
    // overnight bookings are limited by berths; day trips by the licensed day-cruising number
    const overnight = req.duration && (/night|week|month/.test(req.duration.unit) || (req.duration.unit === 'day' && req.duration.value > 1))
    const cap = overnight ? d.guests_sleeping ?? d.guests ?? null : d.guests_cruising ?? d.guests ?? null
    checks.push(cap == null
      ? { req: `${req.party} guests`, state: 'unknown', why: overnight ? 'sleeping capacity not documented on the listing' : 'day-cruising capacity not documented on the listing', src: l.url }
      : { req: `${req.party} guests`, state: cap >= req.party ? 'met' : 'not met', why: `listing states ${cap} guests ${overnight ? 'sleeping' : 'cruising'}`, src: d.source ?? l.url })
  }
  const mn = checkMinimum(req, l, d)
  if (mn) checks.push(mn)
  const b = checkBudget(req, l)
  if (b) checks.push(b)
  for (const f of req.features ?? []) {
    const hay = JSON.stringify(d.features ?? d.description ?? '').toLowerCase()
    const key = f === 'shaded dining' ? /(shaded|covered|bimini|hard ?top).{0,40}(dining|table)|(dining|table).{0,40}(shade|covered|bimini)/ : new RegExp(f)
    const denied = hay && new RegExp(`\\b(no|without|not)\\s+(a\\s+)?${f.split(' ').pop()}`).test(hay)
    const met = hay && key.test(hay) && !denied
    checks.push({ req: f, state: denied ? 'not met' : met ? 'met' : 'unknown', why: denied ? 'the listing says it has none' : met ? 'stated in the listing text' : 'not stated on the listing', src: l.url })
  }
  const failed = checks.filter((c) => c.state === 'not met')
  const unknown = checks.filter((c) => c.state === 'unknown')
  return { listing_id: l.listing_id, title: l.title, url: l.url, seller: l.seller_name, checks, ok: failed.length === 0 && checks.length > 0, unknown: unknown.length, met: checks.filter((c) => c.state === 'met').length }
}

const QUESTION = {
  budget: (req) => `What would ${req.duration ? `${span(req.duration)}` : 'the booking'} cost, all in, for ${req.party ?? 'the'} guests?`,
  guests: (req) => `Is the vessel licensed for ${req.party} guests on a day cruise?`,
  default: (c) => `Can you confirm ${c.req}?`,
  // everything checkable is met: what is still never on a listing is availability and the all-in cost
  allmet: (req) => `Is it free for the buyer's dates${req.duration ? ` (${span(req.duration)})` : ''}, and what is the all-in cost (taxes, provisioning, delivery)?`,
}

export function match(listings, text) {
  const req = parseBrief(text)
  const evals = listings.map((l) => evaluate(req, l))
  const matches = evals.filter((e) => e.ok).sort((a, b) => b.met - a.met || a.unknown - b.unknown).slice(0, 5)
  for (const m of matches) {
    const u = m.checks.find((c) => c.state === 'unknown' && c.req === 'budget') ?? m.checks.find((c) => c.state === 'unknown')
    m.question = u ? (u.req === 'budget' ? QUESTION.budget(req) : /guests$/.test(u.req) ? QUESTION.guests(req) : QUESTION.default(u)) : QUESTION.allmet(req)
  }
  const reasons = {}
  if (!matches.length) for (const e of evals) for (const c of e.checks.filter((c) => c.state === 'not met')) reasons[c.req] = (reasons[c.req] ?? 0) + 1
  // the nearest misses, each with the requirement it fails and the page that says so
  const closest = matches.length ? [] : evals.filter((e) => e.checks.length).map((e) => ({ ...e, failed: e.checks.filter((c) => c.state === 'not met') }))
    .sort((a, b) => a.failed.length - b.failed.length || b.met - a.met).slice(0, 3)
    .map((e) => ({ title: e.title, url: e.url, fails: e.failed.map((c) => ({ req: c.req, why: c.why, src: c.src })) }))
  return {
    req, checked: listings.length, matches, closest,
    zero: matches.length ? null : `No stored listing meets this brief (0 of ${listings.length} checked). Most common gaps: ${Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} (${v})`).join(', ') || 'nothing comparable stored'}.${closest[0]?.fails[0] ? ` Closest: ${closest[0].title}, which fails “${closest[0].fails[0].req}”: ${closest[0].fails[0].why} (source: ${closest[0].fails[0].src}).` : ''}`,
  }
}

/** Introduction draft. The buyer's own details stay out until they consent. Never sent from here. */
export function introDraft(m, req, buyer = {}) {
  const who = buyer.consent === true ? `${buyer.name}${buyer.email ? ` (${buyer.email})` : ''}` : '[buyer’s name and contact are shared only after they consent]'
  const ask = [req.duration && `${span(req.duration)}`, req.party && `${req.party} guests`, req.dates && `dates: ${req.dates}`, req.budget_usd && `budget about $${req.budget_usd.toLocaleString('en-US')}`].filter(Boolean).join(', ')
  return {
    to: m.seller ?? 'listing seller', status: buyer.consent === true ? 'draft (buyer consented) — for Markus to review, not sent' : 'draft — waiting for buyer consent',
    body: `Hello ${m.seller ?? ''},\n\nA client is interested in ${m.title} (${m.url}): ${ask}.\n${m.question ? `Their open question: ${m.question}\n` : ''}\nBuyer: ${who}\n\nCould you confirm availability and an all-in quote?`,
  }
}
