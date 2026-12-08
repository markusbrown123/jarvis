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
    return { ...dates, from: value, to: addDays(value, Math.max(1, daysBetween(dates.from, dates.to))) }
  }
  return value > dates.from ? { ...dates, to: value } : null
}
