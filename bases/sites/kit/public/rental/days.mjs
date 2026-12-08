/**
 * The one day-count rule, shared by the price (lib/rental.mjs, on the server) and the page (the
 * booking sheet's "N days"), so the sheet never says a different number from the bill.
 */
export const HOUR = 3_600_000
export const DAY = 24 * HOUR
const GRACE = HOUR                 // up to an hour late on the last day is not charged as a day

/** Whole rental days between pickup and return (epoch ms), at least one. */
export function rentalDays(from, to) {
  const ms = to - from
  if (!(ms > 0)) return 0
  return Math.max(1, Math.ceil((ms - GRACE) / DAY))
}

/** Calendar arithmetic on 'YYYY-MM-DD' dates (noon UTC, so no time zone moves a date). */
export const addDays = (d, n) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) }
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400e3)

/**
 * A date typed into the booking sheet. Typing 12102029 passes through 2026-01-10, 2026-12-01 and
 * 0002-12-10 on the way, so the sheet acts only on a whole date it can use: a pickup on or after
 * `min` (the return moves with it, keeping the length), or a return after the pickup.
 * Returns the new dates, or null to wait for the rest of the typing.
 */
export function typedDates(which, value, dates, min) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') || Number.isNaN(Date.parse(`${value}T12:00:00Z`))) return null
  if (which === 'from') {
    if (value < min) return null
    return { ...dates, from: value, to: addDays(value, Math.max(0, daysBetween(dates.from, dates.to))) }   // a same-day trip stays one
  }
  return value > dates.from ? { ...dates, to: value } : null
}

/**
 * The return ({ to, toT }) the renter keeps, or the first one after it the bill counts as the car's minimum:
 * moved on a day at a time, so a trip whose times already make the minimum stays as it is. A day further can
 * overshoot across a clock change (Nov 2 10:00 am to Nov 3 11:00 am is 25 hours, one day; to Nov 4 11:00 am
 * is 50, three), so on that day the pickup's time is taken when it bills the minimum and the renter's doesn't.
 * `at(date, time)` is the instant (epoch ms) of a date and time on the company's clock, the one the bill counts in.
 */
export function meetMinimum(d, min, at) {
  const bills = (to, toT) => rentalDays(at(d.from, d.fromT), at(to, toT))
  let to = d.to
  if (bills(to, d.toT) >= min) return { to, toT: d.toT }
  for (let i = 0; i < 400; i++) {
    to = addDays(to, 1)
    const keep = bills(to, d.toT)
    const same = bills(to, d.fromT)
    if (keep === min) return { to, toT: d.toT }
    if (same >= min && (keep < min || same < keep)) return { to, toT: d.fromT }
    if (keep >= min) return { to, toT: d.toT }
  }
  return { to, toT: d.toT }
}

/**
 * Ranges overlap when each starts before the other ends; a turnaround buffer sits after every booking.
 * One rule for the server's holds (lib/rental.mjs) and the booking sheet's "Available on your dates".
 */
export function overlaps(a, b, bufferMs = 0) {
  return Date.parse(a.from) < Date.parse(b.to) + bufferMs && Date.parse(b.from) < Date.parse(a.to) + bufferMs
}
