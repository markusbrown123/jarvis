// Exotic car rental: server pricing, holds and double-booking, the staff API.
// npm test
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { quote, rentalDays, overlaps, busyRanges, mergeCompany, publicCompany, isLapsed, checkVehicle, missingShots, SHOTS, DAY, HOUR } from '../lib/rental.mjs'
import rental, { deps as rdeps } from '../netlify/functions/rental.mjs'
import admin from '../netlify/functions/rental-admin.mjs'
import demo from '../rental/companies/demo.mjs'
import * as pageDays from '../public/rental/days.mjs'

const KEY = 'r'.repeat(32)
const NOW = Date.parse('2027-03-01T12:00:00Z')
const at = (d, h = 10) => new Date(Date.parse(`2027-03-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00-05:00`)).toISOString()

beforeEach(() => {
  globalThis.__kitMemory = {}
  process.env.RENTAL_ADMIN_KEY_DEMO = KEY
  delete process.env.RENTAL_STRIPE_KEY_DEMO
  rdeps.now = () => NOW
})

const post = (path, body, headers = {}) => new Request(`https://kit.example${path}`, {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const get = (path, headers = {}) => new Request(`https://kit.example${path}`, { headers })
const call = async (fn, req) => { const r = await fn(req); return { status: r.status, body: await r.json() } }
const booking = (o = {}) => ({ action: 'reserve', c: 'demo', car: 'amg-g63', from: at(10), to: at(13), delivery: 'pickup',
  name: 'Test Customer', email: 'test@example.com', phone: '305 555 0199', age: 30, agree: true, ...o })

test('days: an hour of grace, then a new day', () => {
  assert.equal(rentalDays(Date.parse(at(10)), Date.parse(at(11))), 1)
  assert.equal(rentalDays(Date.parse(at(10)), Date.parse(at(11)) + 50 * 60_000), 1)
  assert.equal(rentalDays(Date.parse(at(10)), Date.parse(at(11)) + 90 * 60_000), 2)
})

test('days: the booking sheet counts with the rule the bill uses', () => {
  assert.equal(pageDays.rentalDays, rentalDays)
  // Dec 3 10:00 am to Dec 8 5:30 pm is billed as 6 days, though the dates are 5 apart
  const from = Date.parse('2029-12-03T10:00:00-05:00')
  const to = Date.parse('2029-12-08T17:30:00-05:00')
  assert.equal(pageDays.daysBetween('2029-12-03', '2029-12-08'), 5)
  assert.equal(pageDays.rentalDays(from, to), 6)
  assert.equal(quote(demo, { car: 'amg-g63', from: new Date(from).toISOString(), to: new Date(to).toISOString(), delivery: 'pickup' }, NOW).days, 6)
})

test('days: a car\'s minimum is met as the bill counts it, times included', () => {
  // New York wall-clock times, as the sheet and Reserve read them
  const ny = (d, t) => Date.parse(`${d}T${t}:00-05:00`)
  const mm = (d, min, at = ny) => pageDays.meetMinimum(d, min, at)
  // Dec 3 10:00 am to Dec 4 5:30 pm is billed as two days: a two-day car keeps that return
  assert.deepEqual(mm({ from: '2029-12-03', fromT: '10:00', to: '2029-12-04', toT: '17:30' }, 2), { to: '2029-12-04', toT: '17:30' })
  // Dec 3 to Dec 4 at 10:00 am is one: the return moves a day, and no further than it must
  assert.deepEqual(mm({ from: '2029-12-03', fromT: '10:00', to: '2029-12-04', toT: '10:00' }, 2), { to: '2029-12-05', toT: '10:00' })
  // a same-day trip, 10:00 am to 5:30 pm, is a day: a one-day car keeps it
  assert.deepEqual(mm({ from: '2029-12-03', fromT: '10:00', to: '2029-12-03', toT: '17:30' }, 1), { to: '2029-12-03', toT: '17:30' })
  assert.equal(quote(demo, { car: 'rolls-cullinan', from: new Date(ny('2029-12-03', '10:00')).toISOString(), to: new Date(ny('2029-12-04', '17:30')).toISOString(), delivery: 'pickup' }, NOW).days, 2)
  // across the Nov 4, 2029 fall-back: Nov 2 10:00 am to Nov 3 11:00 am is 25 hours, one day after the grace
  // hour; Nov 4 at 11:00 am would be 50 hours and three days, so the return is Nov 4 at the pickup's 10:00 am: two
  const zoned = (d, t) => Date.parse(`${d}T${t}:00${d >= '2029-11-04' ? '-05:00' : '-04:00'}`)
  const dst = { from: '2029-11-02', fromT: '10:00', to: '2029-11-03', toT: '11:00' }
  assert.equal(pageDays.rentalDays(zoned(dst.from, dst.fromT), zoned(dst.to, dst.toT)), 1)
  const r = mm(dst, 2, zoned)
  assert.deepEqual(r, { to: '2029-11-04', toT: '10:00' })
  assert.equal(pageDays.rentalDays(zoned(dst.from, dst.fromT), zoned(r.to, r.toT)), 2)
})

test('availability: the sheet and the holds share one overlap rule, the turnaround after a booking included', () => {
  assert.equal(pageDays.overlaps, overlaps)
  const buf = demo.booking.turnaroundHours * HOUR
  const booked = { from: '2029-12-04T12:00:00-05:00', to: '2029-12-06T10:00:00-05:00', kind: 'booked' }
  // a return at 7:30 am leaves the four-hour turnaround before a noon pickup; 8:30 am doesn't
  assert.equal(overlaps(booked, { from: '2029-12-01T10:00:00-05:00', to: '2029-12-04T07:30:00-05:00' }, buf), false)
  assert.equal(overlaps(booked, { from: '2029-12-01T10:00:00-05:00', to: '2029-12-04T08:30:00-05:00' }, buf), true)
  // busy ranges say which is which, so the sheet adds the turnaround only after bookings
  const r = busyRanges({ ...demo, fleet: demo.fleet.map((v) => (v.id === 'amg-g63' ? { ...v, blocks: [{ from: '2029-12-20T00:00:00Z', to: '2029-12-21T00:00:00Z' }] } : v)) },
    [{ car: 'amg-g63', status: 'requested', from: booked.from, to: booked.to }], 'amg-g63', NOW)
  assert.deepEqual(r.map((x) => x.kind), ['booked', 'unavailable'])
  // a booking returned at 9:00 am still holds the car at 10:00 am, through its turnaround: the sheet sees
  // what the holds refuse (an 11:00 am pickup), and it is gone once the turnaround has passed
  const back = [{ car: 'amg-g63', status: 'requested', from: '2029-12-01T09:00:00-05:00', to: '2029-12-03T09:00:00-05:00' }]
  const at10 = Date.parse('2029-12-03T10:00:00-05:00')
  const seen = busyRanges(demo, back, 'amg-g63', at10)
  assert.equal(seen.length, 1)
  const want = { from: '2029-12-03T11:00:00-05:00', to: '2029-12-04T11:00:00-05:00' }
  assert.equal(overlaps(seen[0], want, buf), true)
  assert.equal(busyRanges(demo, back, 'amg-g63', Date.parse('2029-12-03T13:30:00-05:00')).length, 0)
})

test('sheet dates: typing 12102029 lands on Dec 10, 2029, and the return can be typed too', () => {
  const min = '2026-12-08'
  let dates = { from: '2026-12-11', to: '2026-12-14' }
  // what a date field holds after each key of 1 2 1 0 2 0 2 9, starting from Dec 11, 2026
  const pickup = ['2026-01-11', '2026-12-11', '2026-12-01', '2026-12-10', '0002-12-10', '0020-12-10', '0202-12-10', '2029-12-10']
  for (const v of pickup) dates = pageDays.typedDates('from', v, dates, min) ?? dates
  assert.deepEqual(dates, { from: '2029-12-10', to: '2029-12-13' })
  // the return, typed 12152029 from Dec 13, 2029
  const ret = ['2029-01-13', '2029-12-13', '2029-12-01', '2029-12-15', '0002-12-15', '0020-12-15', '0202-12-15', '2029-12-15']
  for (const v of ret) dates = pageDays.typedDates('to', v, dates, min) ?? dates
  assert.deepEqual(dates, { from: '2029-12-10', to: '2029-12-15' })
  // never a past pickup, never a return on or before the pickup, nothing from a part-typed field
  assert.equal(pageDays.typedDates('from', '2026-02-10', dates, min), null)
  assert.equal(pageDays.typedDates('to', '2029-12-10', dates, min), null)
  assert.equal(pageDays.typedDates('from', '', dates, min), null)
  // pickup and return times ride along
  assert.equal(pageDays.typedDates('to', '2029-12-16', { ...dates, toT: '17:30' }, min).toT, '17:30')
  // a same-day trip moved a day stays a same-day trip (the times chosen in Reserve make it a day)
  assert.deepEqual(pageDays.typedDates('from', '2029-12-04', { from: '2029-12-03', to: '2029-12-03' }, min), { from: '2029-12-04', to: '2029-12-04' })
})

test('price: weekly rate caps a long rental, multi-day discount, delivery both ways, tax', () => {
  const q = quote(demo, { car: 'amg-g63', from: at(2), to: at(9), delivery: 'hotel', address: 'Hotel X' }, NOW)
  assert.equal(q.days, 7)
  assert.equal(q.lines[0].amount, 5995)                       // one week, not 7 x 995
  assert.ok(!q.lines.some((l) => l.id === 'discount'))        // 10% tier skipped with a weekly rate
  assert.ok(q.lines.some((l) => l.id === 'discount') === false)
  assert.equal(q.lines.filter((l) => l.id === 'delivery' || l.id === 'collection').reduce((s, l) => s + l.amount, 0), 200)
  assert.equal(q.tax, Math.round(q.subtotal * 7) / 100)
  assert.equal(q.securityDeposit, 5000)
  const three = quote(demo, { car: 'mercedes-s580', from: at(2), to: at(5) }, NOW)
  assert.equal(three.lines.find((l) => l.id === 'discount').amount, -Math.round(595 * 3 * 5) / 100)
})

test('price: weekend package only when it is cheaper and Friday-to-Monday', () => {
  const fri = quote(demo, { car: 'mercedes-s580', from: at(5, 12), to: at(8, 11) }, NOW)    // 5 Mar 2027 is a Friday
  assert.match(fri.lines[0].label, /Weekend package/)
  assert.equal(fri.lines[0].amount, Math.round(595 * 3 * 0.85 * 100) / 100)
  const tue = quote(demo, { car: 'mercedes-s580', from: at(2), to: at(5) }, NOW)
  assert.doesNotMatch(tue.lines[0].label, /Weekend/)
})

test('price: refuses what it cannot honestly price', () => {
  assert.throws(() => quote(demo, { car: 'nope', from: at(2), to: at(3) }, NOW), /not in the fleet/)
  assert.throws(() => quote(demo, { car: 'amg-g63', from: at(3), to: at(2) }, NOW), /after the pickup/)
  assert.throws(() => quote(demo, { car: 'amg-g63', from: new Date(NOW + HOUR).toISOString(), to: at(4) }, NOW), /12 hours ahead/)
  assert.throws(() => quote(demo, { car: 'amg-g63', from: at(2), to: at(3), delivery: 'airport' }, NOW), /flight number/)
  assert.throws(() => quote(demo, { car: 'rolls-cullinan', from: at(2), to: at(3) }, NOW), /at least 2 days/)
  assert.throws(() => quote(demo, { car: 'amg-g63', from: at(2), to: at(3), extras: ['jetpack'] }, NOW), /not offered/)
})

test('overlap with a turnaround buffer', () => {
  const a = { from: at(10), to: at(12) }
  assert.ok(overlaps(a, { from: at(11), to: at(14) }))
  assert.ok(!overlaps(a, { from: at(12, 11), to: at(14) }))
  assert.ok(overlaps(a, { from: at(12, 11), to: at(14) }, 4 * HOUR))
})

test('public company hides staff-only fields; dashboard changes merge over the base', () => {
  const c = mergeCompany({ ...demo, admin: { x: 1 } }, { brand: { name: 'Other' }, taxRate: 0 })
  assert.equal(c.brand.name, 'Other')
  assert.equal(c.brand.colors.accent, demo.brand.colors.accent)
  assert.equal(c.taxRate, 0)
  assert.equal(publicCompany(c).admin, undefined)
})

test('reserve: a request, clearly not confirmed, priced on the server', async () => {
  const r = await call(rental, post('/api/rental', booking({ total: 1 })))
  assert.equal(r.status, 200)
  assert.equal(r.body.status, 'requested')
  assert.match(r.body.label, /not confirmed/)
  assert.ok(r.body.quote.total > 2000)
  const s = await call(rental, get(`/api/rental?action=status&c=demo&ref=${r.body.ref}&email=test@example.com`))
  assert.equal(s.body.status, 'requested')
  const wrong = await call(rental, get(`/api/rental?action=status&c=demo&ref=${r.body.ref}&email=other@example.com`))
  assert.equal(wrong.status, 404)
})

test('reserve: no double booking while a request holds the car; a declined request frees it', async () => {
  const first = await call(rental, post('/api/rental', booking()))
  const clash = await call(rental, post('/api/rental', booking({ from: at(12), to: at(15), email: 'b@example.com' })))
  assert.equal(clash.status, 409)
  const other = await call(rental, post('/api/rental', booking({ car: 'mercedes-s580', from: at(12), to: at(15) })))
  assert.equal(other.status, 200)
  const av = await call(rental, get(`/api/rental?action=availability&c=demo&car=amg-g63&from=${at(11)}&to=${at(12)}`))
  assert.equal(av.body.available, false)
  const no = await call(admin, post('/api/rental-admin', { c: 'demo', action: 'status', ref: first.body.ref, status: 'declined' }))
  assert.equal(no.status, 401)
  const ok = await call(admin, post('/api/rental-admin', { c: 'demo', action: 'status', ref: first.body.ref, status: 'declined' }, { authorization: `Bearer ${KEY}` }))
  assert.equal(ok.body.status, 'declined')
  const again = await call(rental, post('/api/rental', booking({ from: at(12), to: at(15), email: 'b@example.com' })))
  assert.equal(again.status, 200)
})

test('reserve: checks the driver, the terms and the bot trap', async () => {
  assert.equal((await call(rental, post('/api/rental', booking({ age: 21 })))).status, 422)
  assert.equal((await call(rental, post('/api/rental', booking({ agree: false })))).status, 422)
  assert.equal((await call(rental, post('/api/rental', booking({ email: 'x' })))).status, 422)
  const bot = await call(rental, post('/api/rental', booking({ website: 'spam' })))
  assert.equal(bot.status, 200)
  const ov = await call(admin, get('/api/rental-admin?c=demo&action=overview', { authorization: `Bearer ${KEY}` }))
  assert.equal(ov.body.reservations.length, 0)
})

test('a request lapses after the hold window and stops holding the car', () => {
  assert.ok(isLapsed({ status: 'requested', created: NOW - 49 * HOUR }, demo, NOW))
  assert.ok(!isLapsed({ status: 'requested', created: NOW - 47 * HOUR }, demo, NOW))
  assert.ok(!isLapsed({ status: 'confirmed', created: NOW - 9 * DAY }, demo, NOW))
})

test('staff: confirm, analytics, fleet edits checked, settings limited, uploads', async () => {
  const auth = { authorization: `Bearer ${KEY}` }
  const r = await call(rental, post('/api/rental', booking()))
  await call(admin, post('/api/rental-admin', { c: 'demo', action: 'status', ref: r.body.ref, status: 'confirmed' }, auth))
  const ov = await call(admin, get('/api/rental-admin?c=demo&action=overview', auth))
  assert.equal(ov.body.analytics.confirmed, 1)
  assert.equal(ov.body.analytics.revenue, r.body.quote.total)
  assert.equal(ov.body.reservations[0].label, 'Confirmed')
  const fleet = structuredClone(demo.fleet)
  fleet[0].daily = 1095
  assert.equal((await call(admin, post('/api/rental-admin', { c: 'demo', action: 'fleet', fleet }, auth))).status, 200)
  const pub = await call(rental, get('/api/rental?action=company&c=demo'))
  assert.equal(pub.body.fleet[0].daily, 1095)
  fleet[1].daily = 'free'
  const bad = await call(admin, post('/api/rental-admin', { c: 'demo', action: 'fleet', fleet }, auth))
  assert.equal(bad.status, 422)
  assert.equal((await call(admin, post('/api/rental-admin', { c: 'demo', action: 'settings', patch: { id: 'x' } }, auth))).status, 422)
  assert.equal((await call(admin, post('/api/rental-admin', { c: 'demo', action: 'settings', patch: { brand: { name: 'Northshore' } } }, auth))).status, 200)
  assert.equal((await call(rental, get('/api/rental?action=company&c=demo'))).body.brand.name, 'Northshore')
  const up = await call(admin, post('/api/rental-admin', { c: 'demo', action: 'upload', name: 'Front 1.JPG', data: Buffer.from('jpegdata').toString('base64') }, auth))
  assert.equal(up.status, 200)
  const file = await rental(get(up.body.url))
  assert.equal(file.headers.get('content-type'), 'image/jpeg')
  assert.equal((await call(admin, post('/api/rental-admin', { c: 'demo', action: 'upload', name: 'x.exe', data: 'AA==' }, auth))).status, 422)
})

test('a vehicle check: a 360 interior photo must be a site path or https, like the 3D model', () => {
  const ok = { ...demo.fleet[0], interior360: '/api/rental?action=file&key=demo/abc/cabin.jpg' }
  assert.deepEqual(checkVehicle(ok), [])
  assert.match(checkVehicle({ ...ok, interior360: 'javascript:alert(1)' }).join(), /interior360/)
})

test('an estimate (trip cost, compare): no address needed, expected miles priced past the allowance; a booking still needs both', async () => {
  const base = { action: 'quote', c: 'demo', car: 'amg-g63', from: at(2), to: at(5), delivery: 'hotel' }
  const plain = await call(rental, post('/api/rental', base))
  assert.equal(plain.status, 422)                                      // a real quote still asks for the hotel
  const est = await call(rental, post('/api/rental', { ...base, estimate: true, miles: 600 }))
  assert.equal(est.status, 200)
  const miles = est.body.lines.find((l) => l.id === 'miles')
  assert.equal(miles.amount, (600 - 150 * 3) * demo.policies.extraMileRate) // 150 a day included for 3 days
  const within = await call(rental, post('/api/rental', { ...base, estimate: true, miles: 300 }))
  assert.ok(!within.body.lines.some((l) => l.id === 'miles'))
  const r = await call(rental, post('/api/rental', booking({ delivery: 'hotel', estimate: true })))
  assert.equal(r.status, 422)                                          // reserve ignores the estimate flag
  assert.match(r.body.error, /hotel/)
})

test('vehicle media: named views only, renters see approved items, and the owner is asked for what is missing', () => {
  const car = { ...demo.fleet[0], media: [
    { view: 'front34', kind: 'exterior', src: '/rental/media/x/front34.jpg', approved: true, representative: true },
    { view: 'cockpit', kind: 'interior', src: '/api/rental?action=file&key=demo/a/cockpit.jpg', approved: true },
    { view: 'driver', kind: 'interior', src: '/api/rental?action=file&key=demo/a/driver.jpg', approved: false },
  ] }
  assert.deepEqual(checkVehicle(car), [])
  assert.match(checkVehicle({ ...car, media: [{ view: 'selfie', src: '/a.jpg' }] }).join(), /unknown view/)
  assert.match(checkVehicle({ ...car, media: [{ view: 'profile', src: 'javascript:alert(1)' }] }).join(), /media src/)
  const pub = publicCompany({ ...demo, fleet: [car] })
  assert.deepEqual(pub.fleet[0].media.map((m) => m.view), ['front34', 'cockpit'])   // the unapproved draft stays out
  assert.equal(pub.shots.length, SHOTS.length)
  assert.equal(pub.shots[0].ask, undefined)                                          // the owner's instructions stay private
  const missing = missingShots(car).map((s) => s.view)
  assert.ok(missing.includes('front34'))          // a representative render does not count as the owner's photo
  assert.ok(!missing.includes('cockpit'))
  assert.ok(missing.includes('driver'))           // not approved yet
  assert.ok(!missingShots({ ...car, media: [...car.media, { view: 'cargo', src: '/c.jpg', approved: true }] }).some((s) => s.view === 'rear'))
})

test('delivery beyond the service area: priced by the team, no amount, and the quote says so before submission', () => {
  const at = (d) => new Date(NOW + d * DAY).toISOString()
  const base = quote(demo, { car: 'amg-g63', from: at(2), to: at(5), delivery: 'pickup' }, NOW)
  const far = quote(demo, { car: 'amg-g63', from: at(2), to: at(5), delivery: 'further', address: 'Naples, FL' }, NOW)
  assert.equal(far.total, base.total)
  assert.ok(far.toQuote && /before anything is confirmed/.test(far.toQuote.note))
  assert.deepEqual(far.lines.filter((l) => l.quoted).map((l) => l.amount), [0])
  assert.equal(base.toQuote, null)
  assert.throws(() => quote(demo, { car: 'amg-g63', from: at(2), to: at(5), delivery: 'further' }, NOW), /delivery address/)
  assert.equal(quote(demo, { car: 'amg-g63', from: at(2), to: at(5), delivery: 'further', estimate: true }, NOW).toQuote.label, 'Delivery outside Miami-Dade and Broward')
})
