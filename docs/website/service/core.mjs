// The service rules, with no I/O: open slots, new requests, reservations and
// what the customer and staff may see. "booked" is set in one place only,
// reserve(), and only after the slot was checked as open.
import { randomBytes } from 'node:crypto'
import { BUSINESSES } from './businesses.mjs'

export const DAYS_AHEAD = 7
export const LEAD_MS = 2 * 3600e3 // a window must start at least 2 hours from now

/* ---- time zones without libraries ---- */
const offset = (ts, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]))
  return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ts
}
export const zoned = (y, m, d, h, tz) => { // wall-clock time in tz → epoch ms
  const guess = Date.UTC(y, m, d, h)
  const first = guess - offset(guess, tz)
  return guess - offset(first, tz)
}
const localDate = (ts, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]))
  return { y: +p.year, m: p.month - 1, d: +p.day, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) }
}
export const label = (slot, tz) => {
  const f = (o) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o })
  const day = f({ weekday: 'short', month: 'short', day: 'numeric' }).format(slot.start)
  const t = (ts) => f({ hour: 'numeric', minute: '2-digit' }).format(ts).replace(':00', '')
  return `${day}, ${t(slot.start)}–${t(slot.end)}`
}

export const parts = (slot, tz) => {
  const f = (o) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o })
  const hm = (ts) => f({ hour: 'numeric', minute: '2-digit' }).format(ts).replace(':00', '')
  const [h0, h1] = [hm(slot.start), hm(slot.end)]
  const same = h0.slice(-2) === h1.slice(-2)
  return {
    label: label(slot, tz),
    day: f({ weekday: 'long', month: 'long', day: 'numeric' }).format(slot.start),
    dayShort: f({ weekday: 'short', month: 'short', day: 'numeric' }).format(slot.start),
    time: same ? `${h0.slice(0, -3)}–${h1}` : `${h0}–${h1}`,
  }
}

/* ---- slots ---- */
const active = (r) => r.status === 'booked' || (r.status === 'done' && r.slot) // a completed visit still used its window
export function allSlots(biz, now) {
  const b = BUSINESSES[biz]; const out = []
  for (let i = 0; i <= DAYS_AHEAD; i++) {
    const { y, m, d, wd } = localDate(now + i * 864e5, b.tz)
    for (const [day, h0, h1] of b.windows) if (day === wd) out.push({ start: zoned(y, m, d, h0, b.tz), end: zoned(y, m, d, h1, b.tz) })
  }
  return out.filter((s) => s.start >= now + LEAD_MS).sort((a, b2) => a.start - b2.start)
}
export function openSlots(state, biz, now) {
  const taken = new Set(state.requests.filter((r) => r.biz === biz && active(r)).map((r) => r.slot.start))
  return allSlots(biz, now).filter((s) => !taken.has(s.start)).map((s) => ({ ...s, ...parts(s, BUSINESSES[biz].tz) }))
}

/* ---- validation ---- */
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
export function validate(biz, body) {
  const b = BUSINESSES[biz]; if (!b) return { error: 'Unknown business.' }
  const errors = {}
  const name = str(body.name, 80); if (!name) errors.name = 'Please add your name.'
  const contact = str(body.contact, 120)
  if (!contact) errors.contact = 'Please add a phone number or email.'
  else if (!/@.+\./.test(contact) && contact.replace(/\D/g, '').length < 10) errors.contact = 'Please enter a phone number or an email address.'
  const fields = {}
  for (const [k, f] of Object.entries(b.fields)) {
    const v = str(body[k], f.max || 120)
    if (f.optional && !v) { fields[k] = ''; continue }
    if (f.options && !(v in f.options)) errors[k] = `Please choose ${f.label.toLowerCase()}.`
    else if (f.pattern && !f.pattern.test(v)) errors[k] = `Please enter a valid ${f.label}.`
    else if (f.min && v.length < f.min) errors[k] = `Please add the ${f.label.toLowerCase()}.`
    fields[k] = v
  }
  fields.details = str(body.details, 1000)
  return Object.keys(errors).length ? { errors } : { value: { name, contact, fields } }
}

/* ---- requests ---- */
const newId = () => randomBytes(4).toString('hex')
export function createRequest(state, biz, body, now) {
  // the same submission sent twice (double tap, retry after a dropped reply) returns the first record
  const nonce = typeof body.nonce === 'string' ? body.nonce.slice(0, 64) : ''
  const seen = nonce && state.requests.find((x) => x.biz === biz && x.nonce === nonce)
  if (seen) return { status: 200, body: { token: seen.token, ...customerView(seen) } }
  const v = validate(biz, body); if (!v.value) return { status: 400, body: v }
  const r = { id: newId(), token: randomBytes(18).toString('base64url'), nonce, biz, createdAt: now, ...v.value, status: 'received', slot: null, history: [{ at: now, status: 'received', by: 'customer' }] }
  if (body.slot) { // the customer picked a time: reserve it or refuse the whole request
    const res = reserve(state, r, Number(body.slot), now, 'customer', true)
    if (res.status !== 200) return res
  }
  state.requests.push(r)
  return { status: 201, body: { token: r.token, ...customerView(r) } }
}
export function reserve(state, r, start, now, by, isNew = false) {
  if (r.status === 'done' || r.status === 'cancelled') return { status: 409, body: { error: 'This request is closed.' } }
  const slot = openSlots(state, r.biz, now).find((s) => s.start === start)
  if (!slot) return { status: 409, body: { error: 'That time is no longer open. Please pick another.', field: 'slot', slots: openSlots(state, r.biz, now) } }
  r.slot = { start: slot.start, end: slot.end }
  r.status = 'booked'
  r.history.push({ at: now, status: 'booked', by, slot: r.slot })
  return { status: 200, body: isNew ? null : customerView(r) }
}
export function staffAction(state, biz, id, action, slot, now) {
  const r = state.requests.find((x) => x.id === id && x.biz === biz)
  if (!r) return { status: 404, body: { error: 'No such request for this business.' } }
  if (action === 'reserve') return reserve(state, r, Number(slot), now, 'staff')
  const next = { release: 'received', done: 'done', cancel: 'cancelled' }[action]
  if (!next) return { status: 400, body: { error: 'Unknown action.' } }
  if (action === 'release' && r.status !== 'booked') return { status: 409, body: { error: 'Only a booked request can be released.' } }
  if (action === 'done' && r.status !== 'booked') return { status: 409, body: { error: 'Only a booked visit can be marked done.' } }
  if (action !== 'done') r.slot = null // releasing or cancelling frees the slot
  r.status = next
  r.history.push({ at: now, status: next, by: 'staff' })
  return { status: 200, body: staffView(r) }
}

/* ---- views ---- */
export const STATUS_TEXT = {
  received: 'Request received', booked: 'Booked', done: 'Visit completed', cancelled: 'Cancelled',
}
export function customerView(r) {
  const b = BUSINESSES[r.biz]
  const opt = (k) => (b.fields[k] && b.fields[k].options ? b.fields[k].options[r.fields[k]] || '' : '')
  return {
    biz: b.id, business: b.name, phone: b.phone, tel: b.tel, page: b.page, visit: b.visit, hours: b.hours,
    ref: `${b.ref}-${r.id.toUpperCase()}`, name: r.name, contact: r.contact,
    place: r.fields.zip || r.fields.address || '', preference: opt('preference'), claim: opt('claim'), details: r.fields.details,
    urgent: !!b.urgent && r.fields.issue === b.urgent,
    history: r.history.map((h) => { const p = h.slot && parts(h.slot, b.tz); return { at: h.at, status: h.status, text: STATUS_TEXT[h.status], slot: p ? `${p.dayShort}, ${p.time}` : '' } }),
    status: r.status, statusText: STATUS_TEXT[r.status],
    slot: r.status === 'booked' || r.status === 'done' ? { ...r.slot, ...parts(r.slot, b.tz) } : null,
    what: Object.entries(b.fields).filter(([, f]) => f.options).map(([k, f]) => f.options[r.fields[k]])[0] || '',
    createdAt: r.createdAt,
  }
}
export function staffView(r) {
  const b = BUSINESSES[r.biz]
  const rows = Object.entries(b.fields).map(([k, f]) => [f.label, f.options ? f.options[r.fields[k]] || '' : r.fields[k]])
  if (r.fields.details) rows.push(['Notes', r.fields.details])
  const sent = new Intl.DateTimeFormat('en-US', { timeZone: b.tz, weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(r.createdAt)
  return { id: r.id, sent, ref: `${b.ref}-${r.id.toUpperCase()}`, biz: r.biz, createdAt: r.createdAt, name: r.name, contact: r.contact, fields: r.fields, rows, status: r.status, statusText: STATUS_TEXT[r.status], slot: r.slot ? { ...r.slot, label: label(r.slot, b.tz) } : null, history: r.history }
}
export const queue = (state, biz) => state.requests.filter((r) => r.biz === biz).sort((a, b) => b.createdAt - a.createdAt).map(staffView)
