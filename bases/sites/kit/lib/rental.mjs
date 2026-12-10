/**
 * Exotic car rental: pricing, availability and the company record. Pure functions here; the
 * API (netlify/functions/rental.mjs) and the admin (rental-admin.mjs) store what they return.
 *
 * A company is a base file in rental/companies/<id>.mjs plus whatever its staff changed in the
 * dashboard (kept in the rental-config store). The price a customer sees is always worked out
 * here, on the server, from that record: the page never sends a price it expects to be trusted.
 */
import COMPANIES from '../rental/companies/index.mjs'
import { store } from './store.mjs'

import { HOUR, DAY, rentalDays, overlaps } from '../public/rental/days.mjs'   // the page counts days with the same rule

export { HOUR, DAY, rentalDays }

/** The company as its customers see it: the base file with the dashboard's changes on top. */
export async function loadCompany(id) {
  const base = COMPANIES[id]
  if (!base) return null
  const saved = await store('rental-config').get(id, { type: 'json' }).catch(() => null)
  return mergeCompany(base, saved)
}

export function mergeCompany(base, saved) {
  if (!saved) return structuredClone(base)
  const out = { ...structuredClone(base), ...structuredClone(saved) }
  out.brand = { ...base.brand, ...(saved.brand ?? {}), colors: { ...base.brand.colors, ...(saved.brand?.colors ?? {}) } }
  return out
}

/**
 * The pictures every car needs, in the order a renter sees them. Each media item on a vehicle names one
 * of these views; `ask` is what the owner is told to shoot. Photos alone are enough to list a car.
 */
export const SHOTS = [
  { view: 'front34', kind: 'exterior', label: 'Front ¾', ask: 'Front three-quarter from headlamp height, the whole car with both bumpers and wheels in frame' },
  { view: 'profile', kind: 'exterior', label: 'Profile', ask: 'Full side profile, level, the whole car from bumper to bumper' },
  { view: 'rear34', kind: 'exterior', label: 'Rear ¾', ask: 'Rear three-quarter from the opposite side, the whole car in frame' },
  { view: 'detail', kind: 'exterior', label: 'Detail', ask: 'The front corner close up: wheel, brake and headlamp' },
  { view: 'cockpit', kind: 'interior', label: 'Cockpit', ask: 'From just outside the open passenger door at eye height, across the dashboard to the steering wheel' },
  { view: 'driver', kind: 'interior', label: "Driver's seat", ask: "From the driver's seat: the whole steering wheel, the instruments and the centre screen switched on" },
  { view: 'rear', kind: 'interior', label: 'Rear seats', ask: 'The rear seats through the open rear door' },
  { view: 'cargo', kind: 'interior', label: 'Cargo', ask: 'The boot or cargo space, tailgate open' },
]
const SHOT_VIEWS = new Set(SHOTS.map((s) => s.view))

/** What the public page may know: no staff keys, no internal notes, and only the media the owner approved. */
export function publicCompany(c) {
  const { admin, internal, ...rest } = c
  return {
    ...rest,
    shots: SHOTS.map(({ ask: _a, ...s }) => s),
    fleet: rest.fleet.filter((v) => !v.hidden).map(({ internal: _i, ...v }) => (v.media ? { ...v, media: v.media.filter((m) => m.approved) } : v)),
  }
}

/**
 * The shots a car still lacks from its owner: none approved, or only representative imagery (renders
 * of a sample model, illustrations). A car without the rear seats has a cargo shot instead, and the
 * other way round, so only one of the two is asked for.
 */
export function missingShots(v) {
  const own = new Set((v.media ?? []).filter((m) => m.approved && !m.representative).map((m) => m.view))
  return SHOTS.filter((s) => !own.has(s.view) && !(s.view === 'cargo' && own.has('rear')) && !(s.view === 'rear' && own.has('cargo')))
}

export const money = (n, cur = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n)

const r2 = (n) => Math.round(n * 100) / 100

/** Is [from, to) a weekend package: picked up Friday, back by Monday noon, at most 3 days? */
function isWeekend(from, to, tz) {
  const day = (t) => new Date(new Date(t).toLocaleString('en-US', { timeZone: tz })).getDay()
  return day(from) === 5 && rentalDays(from, to) <= 3 && [0, 1].includes(day(to))
}

/**
 * The full price of one request, line by line. Throws an Error with a customer-facing message
 * when the request can't be priced (unknown car, bad dates, a service the company doesn't offer).
 */
export function quote(company, req, now = Date.now()) {
  const car = company.fleet.find((v) => v.id === req.car && !v.hidden)
  if (!car) throw new Error('That vehicle is not in the fleet.')
  const from = Date.parse(req.from)
  const to = Date.parse(req.to)
  if (!Number.isFinite(from) || !Number.isFinite(to)) throw new Error('Choose a pickup and a return time.')
  if (to <= from) throw new Error('The return has to be after the pickup.')
  const lead = (company.booking?.minLeadHours ?? 0) * HOUR
  if (from < now + lead) throw new Error(`Pickups can be booked from ${company.booking?.minLeadHours ?? 0} hours ahead.`)
  const days = rentalDays(from, to)
  const maxDays = company.booking?.maxDays ?? 60
  if (days > maxDays) throw new Error(`Online bookings are up to ${maxDays} days; call us for longer.`)
  const minDays = car.minDays ?? company.booking?.minDays ?? 1
  if (days < minDays) throw new Error(`The ${car.model} rents for at least ${minDays} days.`)

  const lines = []
  const weeks = car.weekly ? Math.floor(days / 7) : 0
  const rest = days - weeks * 7
  let base = weeks * car.weekly + rest * car.daily
  if (car.weekly && rest * car.daily > car.weekly) base = (weeks + 1) * car.weekly     // never dearer than one more week
  base = Math.min(base, days * car.daily)
  const weekend = company.packages?.weekend
  let label = `${days} day${days > 1 ? 's' : ''}`
  if (weekend?.enabled && isWeekend(from, to, company.timezone ?? 'America/New_York')) {
    const w = car.daily * weekend.days * (1 - weekend.pct / 100)
    if (w < base) {
      base = w
      label = `Weekend package (${weekend.days} days, ${weekend.pct}% off)`
    }
  }
  lines.push({ id: 'rental', label: `${car.make} ${car.model}, ${label}`, amount: r2(base) })

  const tier = [...(company.discounts ?? [])].sort((a, b) => b.minDays - a.minDays).find((d) => days >= d.minDays)
  if (tier && !label.startsWith('Weekend') && !(weeks > 0 && tier.skipWithWeekly)) {
    lines.push({ id: 'discount', label: `${tier.pct}% off ${tier.minDays}+ days`, amount: r2(-base * tier.pct / 100) })
  }

  const handover = (company.delivery ?? []).find((d) => d.id === (req.delivery || 'pickup'))
  if (!handover) throw new Error('Choose pickup or a delivery option.')
  if (handover.needsAddress && !req.estimate && !String(req.address ?? '').trim()) throw new Error(`Add the ${handover.addressLabel ?? 'delivery address'}.`)
  // a handover the team prices on request (beyond the service area): no amount here, and the quote says so
  if (handover.quote) lines.push({ id: 'delivery', label: `${handover.label}: priced by the team`, amount: 0, quoted: true })
  if (handover.fee) lines.push({ id: 'delivery', label: handover.label, amount: handover.fee })
  if (handover.returnFee) lines.push({ id: 'collection', label: `${handover.label}: collection`, amount: handover.returnFee })

  if (req.protection) {
    const p = (company.protection ?? []).find((x) => x.id === req.protection)
    if (!p) throw new Error('That protection package is not offered.')
    if (p.perDay) lines.push({ id: 'protection', label: `${p.label} × ${days}`, amount: r2(p.perDay * days) })
  }
  for (const id of new Set(req.extras ?? [])) {
    const x = (company.extras ?? []).find((e) => e.id === id)
    if (!x) throw new Error('One of the extras is not offered.')
    const n = x.per === 'day' ? days : 1
    lines.push({ id: `extra:${id}`, label: n > 1 ? `${x.label} × ${n}` : x.label, amount: r2(x.price * n) })
  }
  // an estimate can add the miles the customer expects to drive beyond the included allowance
  const included = car.mileagePerDay ? car.mileagePerDay * days : null
  const mileRate = company.policies?.extraMileRate
  if (req.estimate && included != null && mileRate && req.miles > included) {
    const over = req.miles - included
    lines.push({ id: 'miles', label: `Estimated extra miles: ${over} beyond the ${included} included`, amount: r2(over * mileRate) })
  }
  for (const f of company.fees ?? []) {
    lines.push({ id: `fee:${f.id}`, label: f.label, amount: r2(f.pct ? base * f.pct / 100 : f.amount) })
  }
  const subtotal = r2(lines.reduce((s, l) => s + l.amount, 0))
  const tax = r2(subtotal * (company.taxRate ?? 0) / 100)
  const total = r2(subtotal + tax)
  const deposit = car.deposit ?? company.policies?.deposit ?? 0
  const dueNow = company.payments?.mode === 'deposit' ? r2(company.payments.reservationFee ?? 0) : 0
  return {
    car: car.id, days, from: new Date(from).toISOString(), to: new Date(to).toISOString(), lines, subtotal, tax,
    taxRate: company.taxRate ?? 0, total, securityDeposit: deposit, dueNow, currency: company.currency ?? 'USD',
    mileage: included, minAge: car.minAge ?? company.policies?.minAge,
    toQuote: handover.quote ? { label: handover.label, note: handover.quoteNote ?? null } : null,
  }
}

// Ranges overlap when each starts before the other ends, a turnaround buffer after every booking: the
// rule lives with the day count (days.mjs) so the booking sheet checks availability the way the holds do
export { overlaps }

/** Statuses that hold the car. A request holds it until staff decline it or it lapses. */
export const HOLDS = new Set(['requested', 'awaiting_deposit', 'deposit_paid', 'confirmed'])
export const LABELS = {
  requested: 'Request received: not confirmed yet',
  awaiting_deposit: 'Waiting for the reservation payment: not confirmed yet',
  deposit_paid: 'Reservation paid: waiting for the team to confirm',
  confirmed: 'Confirmed',
  declined: 'Declined',
  cancelled: 'Cancelled',
  expired: 'Lapsed: not confirmed in time',
}

export function isLapsed(r, company, now = Date.now()) {
  const h = r.status === 'awaiting_deposit' ? company.payments?.holdHours ?? 1 : company.booking?.requestHoldHours ?? 48
  return ['requested', 'awaiting_deposit'].includes(r.status) && now - r.created > h * HOUR
}

/** Every reservation of a company (newest last), with lapsed requests marked lapsed. */
export async function reservations(companyId, company, now = Date.now()) {
  const s = store('rental-reservations')
  const { blobs } = await s.list({ prefix: `${companyId}/` })
  const out = []
  for (const { key } of blobs) {
    const r = await s.get(key, { type: 'json' })
    if (!r) continue
    if (isLapsed(r, company, now)) {
      r.status = 'expired'
      await s.setJSON(key, r)
    }
    out.push(r)
  }
  return out.sort((a, b) => a.created - b.created)
}

/** Conflicts for a car and a range: other holds and staff blocks. Customers see dates only. */
export function conflicts(company, all, car, from, to, ignoreRef = null) {
  const buf = (company.booking?.turnaroundHours ?? 0) * HOUR
  const want = { from, to }
  const holds = all.filter((r) => r.car === car && r.ref !== ignoreRef && HOLDS.has(r.status) && overlaps(r, want, buf))
  const v = company.fleet.find((x) => x.id === car)
  const blocks = (v?.blocks ?? []).filter((b) => overlaps(b, want, 0))
  return [...holds.map((r) => ({ from: r.from, to: r.to, kind: 'booked' })), ...blocks.map((b) => ({ from: b.from, to: b.to, kind: 'unavailable' }))]
}

/** Booked and blocked ranges for one car from now on: for the date picker, no names. */
export function busyRanges(company, all, car, now = Date.now()) {
  const v = company.fleet.find((x) => x.id === car)
  const buf = (company.booking?.turnaroundHours ?? 0) * HOUR
  return [
    // kind: a booking has the turnaround after it, a staff block doesn't (as in conflicts); a booking returned
    // an hour ago still holds the car until its turnaround ends
    ...all.filter((r) => r.car === car && HOLDS.has(r.status) && Date.parse(r.to) + buf > now).map((r) => ({ from: r.from, to: r.to, kind: 'booked' })),
    ...(v?.blocks ?? []).filter((b) => Date.parse(b.to) > now).map((b) => ({ from: b.from, to: b.to, kind: 'unavailable' })),
  ].sort((a, b) => Date.parse(a.from) - Date.parse(b.from))
}

export function reservationRef(now = Date.now()) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < 6; i++) s += abc[Math.floor(Math.random() * abc.length)]
  return `R-${new Date(now).toISOString().slice(2, 10).replace(/-/g, '')}-${s}`
}

/** Booking analytics for the dashboard: counts, confirmed revenue, utilisation per car over a window. */
export function analytics(company, all, now = Date.now(), windowDays = 30) {
  const since = now - windowDays * DAY
  const recent = all.filter((r) => r.created >= since)
  const by = (s) => recent.filter((r) => r.status === s).length
  const confirmed = all.filter((r) => r.status === 'confirmed')
  const revenue = confirmed.filter((r) => r.created >= since).reduce((s, r) => s + (r.quote?.total ?? 0), 0)
  const cars = company.fleet.map((v) => {
    const days = confirmed.filter((r) => r.car === v.id && Date.parse(r.to) > since && Date.parse(r.from) < now + windowDays * DAY)
      .reduce((s, r) => s + (r.quote?.days ?? 0), 0)
    return { id: v.id, name: `${v.make} ${v.model}`, bookedDays: days, revenue: confirmed.filter((r) => r.car === v.id).reduce((s, r) => s + (r.quote?.total ?? 0), 0) }
  })
  return { windowDays, requests: recent.length, confirmed: by('confirmed'), pending: by('requested') + by('deposit_paid') + by('awaiting_deposit'),
    declined: by('declined'), revenue: r2(revenue), conversion: recent.length ? r2(by('confirmed') / recent.length) : 0, cars }
}

/** Fleet edits from the dashboard, checked so a typo can't break the public page. */
export function checkVehicle(v) {
  const errs = []
  const num = (k, min = 0) => { if (v[k] != null && !(Number.isFinite(+v[k]) && +v[k] >= min)) errs.push(`${k} must be a number`) }
  if (!/^[a-z0-9-]{2,40}$/.test(v.id ?? '')) errs.push('id: 2-40 lowercase letters, digits or dashes')
  for (const k of ['make', 'model']) if (!String(v[k] ?? '').trim()) errs.push(`${k} is required`)
  if (!(+v.daily > 0)) errs.push('daily price is required')
  for (const k of ['weekly', 'hp', 'seats', 'deposit', 'minAge', 'mileagePerDay', 'year', 'minDays', 'length']) num(k)
  if (v.model3d && !/^(\/|https:\/\/)/.test(v.model3d)) errs.push('model3d must be a site path or https URL')
  if (v.interior360 && !/^(\/|https:\/\/)/.test(v.interior360)) errs.push('interior360 must be a site path or https URL')
  for (const b of v.blocks ?? []) if (!(Date.parse(b.from) < Date.parse(b.to))) errs.push('a blocked range ends before it starts')
  if (v.media != null && !Array.isArray(v.media)) errs.push('media must be a list')
  for (const m of Array.isArray(v.media) ? v.media : []) {
    if (!SHOT_VIEWS.has(m?.view)) errs.push(`media: unknown view ${String(m?.view).slice(0, 20)}`)
    if (!/^(\/|https:\/\/)/.test(m?.src ?? '')) errs.push('media src must be a site path or https URL')
  }
  return errs
}
