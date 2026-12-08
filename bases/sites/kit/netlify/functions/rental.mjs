/**
 * /api/rental — the public side of a rental company's site.
 *
 *   GET  ?action=company&c=<id>                         the company as its page shows it
 *   GET  ?action=availability&c&car&from&to             { available, conflicts } (dates only)
 *   GET  ?action=busy&c&car                             booked/blocked ranges for the date picker
 *   POST { action: 'quote', c, car, from, to, delivery, address, protection, extras }   the server's price
 *   POST { action: 'reserve', ...quote fields, name, email, phone, age, notes, website }   a reservation
 *   GET  ?action=status&c&ref&email                     where a reservation stands
 *   GET  ?action=file&key=<key>                         an uploaded photo or 3D model
 *
 * A reservation is a REQUEST until the company confirms it (payments.mode 'request'), or waits
 * for a Stripe reservation payment first (mode 'deposit', with that company's Stripe key set).
 * Either way the page says plainly that it is not confirmed yet. The car is held while a request
 * is open, so two customers can't book the same days; the hold lapses if staff don't act.
 */
import { addEvent, store } from '../../lib/store.mjs'
import { clean, json, readJson } from '../../lib/http.mjs'
import { HOLDS, LABELS, busyRanges, overlaps, conflicts, loadCompany, publicCompany, quote, reservationRef, reservations } from '../../lib/rental.mjs'
import { esc, sendMail } from '../../lib/mail.mjs'

export const config = { path: '/api/rental' }
export const deps = { fetch: (...a) => fetch(...a), now: () => Date.now() }

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i
const FILE_TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', glb: 'model/gltf-binary', mp4: 'video/mp4' }

const stripeKey = (id) => process.env[`RENTAL_STRIPE_KEY_${id.toUpperCase()}`]

async function checkout(company, r, base) {
  const key = stripeKey(company.id)
  const p = new URLSearchParams()
  p.set('mode', 'payment')
  p.set('success_url', `${base}/rental/?c=${company.id}&ref=${r.ref}&paid=1`)
  p.set('cancel_url', `${base}/rental/?c=${company.id}&ref=${r.ref}`)
  p.set('client_reference_id', `${company.id}:${r.ref}`)
  p.set('customer_email', r.customer.email)
  p.set('line_items[0][quantity]', '1')
  p.set('line_items[0][price_data][currency]', (company.currency ?? 'usd').toLowerCase())
  p.set('line_items[0][price_data][unit_amount]', String(Math.round(r.quote.dueNow * 100)))
  p.set('line_items[0][price_data][product_data][name]', `Reservation ${r.ref}: ${r.carName}`)
  p.set('metadata[company]', company.id)
  p.set('metadata[ref]', r.ref)
  p.set('expires_at', String(Math.floor(deps.now() / 1000) + 3600))
  const res = await deps.fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/x-www-form-urlencoded' }, body: p.toString(),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok || !out.url) throw new Error(`stripe ${res.status}: ${out?.error?.message ?? 'no session'}`)
  return out
}

/** The company's own inbox hears about every request (when email is set up). Never the customer from here. */
async function notifyCompany(company, r) {
  const to = company.notifyEmail
  if (!to) return
  const row = (k, v) => (v ? `<tr><td style="padding:3px 12px 3px 0;color:#666">${k}</td><td>${esc(String(v))}</td></tr>` : '')
  await sendMail({
    to, replyTo: r.customer.email,
    subject: `Reservation request ${r.ref}: ${r.carName}, ${r.quote.days} day${r.quote.days > 1 ? 's' : ''}`,
    html: `<p>A new reservation request on your website. It is <b>not confirmed</b> until you confirm it in the dashboard.</p><table>
${row('Car', r.carName)}${row('Pickup', r.from)}${row('Return', r.to)}${row('Handover', r.delivery)}${row('Where', r.address)}
${row('Name', r.customer.name)}${row('Phone', r.customer.phone)}${row('Email', r.customer.email)}${row('Age', r.customer.age)}
${row('Estimated total', `${r.quote.total} ${r.quote.currency}`)}${row('Notes', r.notes)}</table>`,
  }).catch((e) => console.error('rental notify failed', e.message))
}

export default async (req) => {
  const url = new URL(req.url)
  const isPost = req.method === 'POST'
  if (!['GET', 'POST'].includes(req.method)) return json(405, { error: 'GET or POST' })
  let body = {}
  if (isPost) {
    try {
      body = await readJson(req, 16_000)
    } catch {
      return json(400, { error: 'Bad request.' })
    }
  }
  const q = (k) => (isPost ? body[k] : url.searchParams.get(k))
  const action = q('action')

  if (action === 'file') {
    const key = url.searchParams.get('key') ?? ''
    if (!/^[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9.-]+$/.test(key)) return json(400, { error: 'bad key' })
    const data = await store('rental-files').get(key, { type: 'arrayBuffer' })
    if (!data) return json(404, { error: 'not found' })
    const ext = key.split('.').pop()
    return new Response(data, { status: 200, headers: { 'content-type': FILE_TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'public, max-age=86400' } })
  }

  const company = await loadCompany(String(q('c') ?? ''))
  if (!company) return json(404, { error: 'Unknown company.' })

  if (action === 'company') return json(200, publicCompany(company), { 'cache-control': 'no-store' })

  const now = deps.now()
  if (action === 'busy') {
    const all = await reservations(company.id, company, now)
    return json(200, { car: q('car'), busy: busyRanges(company, all, String(q('car')), now) })
  }
  if (action === 'availability') {
    if (!Number.isFinite(Date.parse(q('from'))) || !Number.isFinite(Date.parse(q('to')))) return json(400, { error: 'from and to are required' })
    const all = await reservations(company.id, company, now)
    const c = conflicts(company, all, String(q('car')), q('from'), q('to'))
    return json(200, { available: c.length === 0, conflicts: c })
  }

  const request = {
    car: clean(body.car, 60), from: clean(body.from, 40), to: clean(body.to, 40), delivery: clean(body.delivery, 40) || 'pickup',
    address: clean(body.address, 300), protection: clean(body.protection, 40) || null,
    extras: Array.isArray(body.extras) ? body.extras.slice(0, 10).map((x) => clean(x, 40)) : [],
  }
  if (action === 'quote' && isPost) {
    // an estimate (the trip-cost and compare tools) may leave out the delivery address and adds expected miles
    const est = body.estimate === true ? { estimate: true, miles: Math.max(0, Math.min(20000, Math.round(+body.miles || 0))) } : {}
    try {
      return json(200, quote(company, { ...request, ...est }, now))
    } catch (e) {
      return json(422, { error: e.message })
    }
  }

  if (action === 'reserve' && isPost) {
    if (body.website) return json(200, { ok: true, status: 'requested', label: LABELS.requested, ref: 'R-000000-000000' })
    const customer = { name: clean(body.name, 120), email: clean(body.email, 254).toLowerCase(), phone: clean(body.phone, 40), age: +body.age || null }
    if (!customer.name) return json(422, { error: 'Add your full name.' })
    if (!EMAIL.test(customer.email)) return json(422, { error: 'Add an email address we can reach you on.' })
    if (customer.phone.replace(/\D/g, '').length < 7) return json(422, { error: 'Add a phone number we can call.' })
    let price
    try {
      price = quote(company, request, now)
    } catch (e) {
      return json(422, { error: e.message })
    }
    if (customer.age && price.minAge && customer.age < price.minAge) return json(422, { error: `Drivers for this car must be at least ${price.minAge}.` })
    if (!body.agree) return json(422, { error: 'Please agree to the rental terms.' })
    const all = await reservations(company.id, company, now)
    const clash = conflicts(company, all, request.car, price.from, price.to)
    if (clash.length) return json(409, { error: 'Those dates are no longer free for this car. Pick other dates or another car.', conflicts: clash })
    const car = company.fleet.find((v) => v.id === request.car)
    const r = {
      ref: reservationRef(now), company: company.id, car: car.id, carName: `${car.make} ${car.model}`, from: price.from, to: price.to,
      delivery: (company.delivery.find((d) => d.id === request.delivery) ?? {}).label, deliveryId: request.delivery, address: request.address,
      protection: request.protection, extras: request.extras, customer, notes: clean(body.notes, 1000), quote: price,
      created: now, status: 'requested', history: [{ at: now, status: 'requested', by: 'customer' }], demo: Boolean(company.demo),
    }
    let payUrl = null
    if (company.payments?.mode === 'deposit' && price.dueNow > 0 && stripeKey(company.id)) {
      try {
        const s = await checkout(company, r, `${url.protocol}//${url.host}`)
        r.status = 'awaiting_deposit'
        r.stripeSession = s.id
        payUrl = s.url
      } catch (e) {
        console.error('rental checkout failed', e.message)       // falls back to a plain request
      }
    }
    // Write, then re-check: if another request for the same days landed in the same moment, the later one stands down.
    const key = `${company.id}/${r.ref}`
    await store('rental-reservations').setJSON(key, r)
    const buf = (company.booking?.turnaroundHours ?? 0) * 3_600_000
    const earlier = (x) => x.created < r.created || (x.created === r.created && x.ref < r.ref)
    const lost = (await reservations(company.id, company, now)).some((x) => x.ref !== r.ref && x.car === r.car && HOLDS.has(x.status) && earlier(x) && overlaps(x, r, buf))
    if (lost) {
      r.status = 'cancelled'
      r.history.push({ at: now, status: 'cancelled', by: 'system', note: 'simultaneous booking' })
      await store('rental-reservations').setJSON(key, r)
      return json(409, { error: 'Someone booked those dates a moment ago. Pick other dates or another car.' })
    }
    await addEvent('rental_request', company.id, r.ref, now)
    await notifyCompany(company, r)
    return json(200, { ok: true, ref: r.ref, status: r.status, label: LABELS[r.status], payUrl, quote: price, demo: r.demo })
  }

  if (action === 'status') {
    const r = await store('rental-reservations').get(`${company.id}/${clean(q('ref'), 40)}`, { type: 'json' })
    if (!r || r.customer.email !== clean(q('email'), 254).toLowerCase()) return json(404, { error: 'No reservation with that reference and email.' })
    return json(200, { ref: r.ref, status: r.status, label: LABELS[r.status], car: r.carName, from: r.from, to: r.to, total: r.quote.total })
  }
  return json(400, { error: 'Unknown action.' })
}
