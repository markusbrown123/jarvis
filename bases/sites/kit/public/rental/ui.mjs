/**
 * Everything on the page that is not the 3D lot: the car panel, the dialogs (reserve, details,
 * contact, info, fleet list), the reservation steps and the photo mode for phones without 3D.
 * Prices always come from the server (action=quote); this file only shows them.
 */
import { HOUR, rentalDays, addDays, typedDates, meetMinimum, overlaps } from './days.mjs'

export const $ = (s, el = document) => el.querySelector(s)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export const S = { company: null, cid: 'demo', car: null, dates: null, delivery: null, onSelect: () => {} }

export const api = {
  async get(action, params = {}) {
    const q = new URLSearchParams({ action, c: S.cid, ...params })
    const r = await fetch(`/api/rental?${q}`)
    const out = await r.json().catch(() => ({}))
    if (!r.ok) throw Object.assign(new Error(out.error ?? `Something went wrong (${r.status}).`), { status: r.status, body: out })
    return out
  },
  async post(body) {
    const r = await fetch('/api/rental', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ c: S.cid, ...body }) })
    const out = await r.json().catch(() => ({}))
    if (!r.ok) throw Object.assign(new Error(out.error ?? `Something went wrong (${r.status}).`), { status: r.status, body: out })
    return out
  },
}

export const money = (n) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: S.company?.currency ?? 'USD', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n)
const tz = () => S.company?.timezone ?? 'America/New_York'
const fmtDay = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: tz(), weekday: 'short', month: 'short', day: 'numeric' })
// a date range with its year, once when both ends share it: 'Mon, May 10–Fri, May 14, 2027'
const fmtRange = (from, to) => {
  const year = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: tz(), year: 'numeric' })
  const range = year(from) === year(to) ? `${fmtDay(from)}–${fmtDay(to)}, ${year(to)}` : `${fmtDay(from)}, ${year(from)}–${fmtDay(to)}, ${year(to)}`
  return range.replace(/ /g, '\u00a0')   // each date stays on one line; a long range wraps after the dash
}
const fmtWhen = (iso) => new Date(iso).toLocaleString('en-US', { timeZone: tz(), weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
export const carName = (c) => `${c.make} ${c.model}`

/** A wall-clock date and time at the company (its time zone), as an ISO instant. */
function zonedISO(date, time, zone) {
  const [Y, M, D] = date.split('-').map(Number)
  const [h, m] = time.split(':').map(Number)
  const wall = Date.UTC(Y, M - 1, D, h, m)
  let t = wall
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(t)).map((x) => [x.type, x.value]))
    const seen = Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute)
    t += wall - seen
  }
  return new Date(t).toISOString()
}
const localDate = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: tz() })
const fmtTime = (t) => { const [h, m] = t.split(':').map(Number); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }
/** The first morning a car can be picked up. */
const firstDay = () => localDate(Date.now() + ((S.company.booking?.minLeadHours ?? 0) + 24) * 3.6e6)
/**
 * The renter's dates, kept while they move between cars, views and dialogs, and carried into Reserve.
 * A car that rents for longer than the dates chosen stretches the return, and says so.
 */
function datesFor(car) {
  S.dates ??= { from: firstDay(), to: addDays(firstDay(), 3) }
  const min = car?.minDays ?? S.company.booking?.minDays ?? 1
  const d = { from: S.dates.from, to: S.dates.to, fromT: S.dates.fromT ?? '10:00', toT: S.dates.toT ?? '10:00' }
  // the minimum as the bill counts it, times included: Dec 3 10:00 am to Dec 4 5:30 pm is already two days
  const { to, toT } = meetMinimum(d, min, instant)
  return { ...d, to, toT, min, stretched: to !== S.dates.to }
}
/** A date and time on the company's clock, as epoch ms (what Reserve sends and the bill counts). */
const instant = (date, time) => Date.parse(zonedISO(date, time, tz()))
const showDay = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
const showDate = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })
// The sheet's date field being typed in. Not document.activeElement: Chrome fires a date field's change
// while it moves between the month, day and year parts, and reads <body> as focused at that moment.
let typingIn = null
/** A typed date the sheet couldn't use, said under the dates ('' clears it). */
function dateError(msg) {
  const e = $('#p-date-err')
  e.textContent = msg
  e.hidden = !msg
}
function paintDates(car) {
  const { from, to, fromT, toT, min, stretched } = datesFor(car)
  const f = $('#p-from')
  const t = $('#p-to')
  // a field being typed in is left alone until the renter leaves it (typedDates keeps any whole date)
  const set = (el, k, v) => { if (el[k] !== v && (k === 'min' || typingIn !== el)) el[k] = v }
  set(f, 'min', localDate(Date.now()))
  set(f, 'value', from)
  set(t, 'min', to > from ? addDays(from, 1) : from)   // a same-day return chosen with times in Reserve stays valid
  set(t, 'value', to)
  // counted as the bill counts them: pickup and return times included
  const n = rentalDays(instant(from, fromT), instant(to, toT))
  for (const [el, v] of [[$('#p-fromT'), fromT], [$('#p-toT'), toT]]) if (el && el.value !== v) el.value = v
  $('#p-days').textContent = `Trip: ${n} day${n === 1 ? '' : 's'}${stretched ? ` (the ${car.model} rents for at least ${min})` : ''}`
  // a phone's collapsed sheet says the dates in one line; a tap opens the sheet to change them
  const when = $('#p-when')
  const hr = (t) => fmtTime(t).replace(':00', '')
  if (when) when.innerHTML = `<span>${showDay(from).replace(/^\w+, /, '')}, ${hr(fromT)} – ${showDay(to).replace(/^\w+, /, '')}, ${hr(toT)} · ${n} day${n === 1 ? '' : 's'}</span><b>Change</b>`
  paintAvail(car, { from, to, fromT, toT })
  paintTotal(car, { from, to, fromT, toT })
}
/** The pickup and return times the company offers (its opening hours, in steps), as 'HH:MM'. */
function bookingTimes() {
  const t = S.company.booking?.times ?? {}
  const [oh, om] = (t.open ?? '08:00').split(':').map(Number)
  const [ch, cm] = (t.close ?? '21:00').split(':').map(Number)
  const out = []
  for (let m = oh * 60 + om; m <= ch * 60 + cm; m += t.stepMinutes ?? 30) out.push(`${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  return out
}
/**
 * The estimated total for the car on the renter's dates and times, priced by the server as a booking is
 * (action=quote): pickup at the showroom and the first protection package, taxes and fees in. It changes
 * in place as the dates do; the camera and the rest of the panel stay as they are.
 */
let totalSeq = 0
let totalTimer = 0
/** The pickup or delivery the renter chose in the panel (pickup until they choose). */
function handover() {
  const list = S.company.delivery ?? []
  return list.find((x) => x.id === S.delivery) ?? list.find((x) => !x.fee && !x.quote) ?? list[0]
}
function paintTotal(car, d) {
  const amt = $('#p-total-amt')
  const note = $('#p-total-note')
  if (!amt) return
  const seq = ++totalSeq
  amt.classList.add('pending')
  clearTimeout(totalTimer)
  totalTimer = setTimeout(async () => {
    const hand = handover()
    const warn = $('#p-del-note')
    try {
      // estimate: the address is asked for in Reserve, so a delivery choice is priced without one here
      const q = await api.post({
        action: 'quote', estimate: true, car: car.id, from: zonedISO(d.from, d.fromT, tz()), to: zonedISO(d.to, d.toT, tz()),
        delivery: hand?.id ?? 'pickup', protection: S.company.protection?.[0]?.id ?? null, extras: [],
      })
      if (seq !== totalSeq || S.car !== car) return
      amt.textContent = money(q.total)
      const where = hand?.quote ? 'delivery not included' : hand?.fee ? `${hand.label.toLowerCase()} included` : hand ? hand.label.replace(/^Pick up/, 'pickup') : ''
      note.textContent = `${q.days} day${q.days === 1 ? '' : 's'} · ${q.tax ? 'tax and fees included' : 'fees included'}${where ? ` · ${where}` : ''}`
      if (warn) { warn.hidden = !q.toQuote; warn.textContent = q.toQuote ? `${q.toQuote.note ?? `${q.toQuote.label} is priced by the team before anything is confirmed.`} It is not in this total.` : '' }
    } catch (e) {
      if (seq !== totalSeq || S.car !== car) return
      amt.textContent = '—'
      note.textContent = e.message
    }
    amt.classList.remove('pending')
  }, 180)
}
/** Whether the car is free on the renter's dates (the booking engine checks again at the first step). */
function paintAvail(car, d) {
  const av = $('#p-avail')
  av.className = 'p-avail'
  av.textContent = 'Checking availability…'
  busy(car).then((ranges) => {
    const now = datesFor(car)
    if (S.car !== car || ['from', 'to', 'fromT', 'toT'].some((k) => now[k] !== d[k])) return
    if (!ranges) return (av.textContent = 'Availability: ask us')
    // the pickup and return instants Reserve sends, on the company's clock (not the browser's), and the
    // turnaround after each booking that the server holds to (lib/rental.mjs conflicts)
    const want = { from: zonedISO(d.from, d.fromT, tz()), to: zonedISO(d.to, d.toT, tz()) }
    const buf = (S.company.booking?.turnaroundHours ?? 0) * HOUR
    const hit = ranges.find((r) => overlaps(r, want, r.kind === 'unavailable' ? 0 : buf))
    if (!hit) {
      av.classList.add('ok')
      av.textContent = 'Available on your dates'
    } else {
      av.classList.add('busy')
      av.textContent = `Booked ${fmtRange(hit.from, hit.to)}: try other dates`
    }
  })
}

/* ------------------------------------------------------------------ brand */

export function applyBrand(c) {
  const b = c.brand ?? {}
  const root = document.documentElement.style
  for (const [k, v] of Object.entries(b.colors ?? {})) root.setProperty(`--${k}`, v)
  if (b.fonts?.display) root.setProperty('--display', b.fonts.display)
  if (b.fonts?.body) root.setProperty('--body', b.fonts.body)
  if (b.fonts?.mark) root.setProperty('--mark', b.fonts.mark)
  document.title = `${b.name} | ${b.tagline ?? 'Car rental'}`
  const mark = $('#mark')
  mark.innerHTML = b.logo ? `<img src="${esc(b.logo)}" alt="${esc(b.name)}" height="28">` : esc(b.mark ?? b.name)
  $('#hero-eyebrow').textContent = b.tagline ?? ''
  $('#hero-title').textContent = b.headline ?? b.name
  $('#hero-sub').textContent = b.sub ?? ''
  const photo = $('#hero-photo')
  if (b.heroImage) {
    // the opening photo; the 3D garage fades in under it as you scroll (a smaller copy on phones when one exists)
    if (/\.jpg$/.test(b.heroImage)) photo.srcset = `${b.heroImage.replace(/\.jpg$/, '-1280.jpg')} 1280w, ${b.heroImage} ${b.heroWidth ?? 2560}w`
    photo.sizes = '100vw'
    photo.src = b.heroImage
    // art-directed crops of the same photo when the brand has them: a portrait for phones, a wide one above
    if (b.heroPortrait) $('#hero-src-phone').srcset = b.heroPortrait
    if (b.heroWide) {
      $('#hero-src-wide').srcset = /\.jpg$/.test(b.heroWide) ? `${b.heroWide.replace(/\.jpg$/, '-1280.jpg')} 1280w, ${b.heroWide} ${b.heroWidth ?? 1860}w` : b.heroWide
      $('#hero-src-wide').sizes = '100vw'
    }
    document.body.classList.toggle('hero-art', Boolean(b.heroPortrait && b.heroWide))
    photo.hidden = false
  }
  $('#hero-loc').textContent = b.location ?? ''
  $('#hero-loc').hidden = !b.location
  $('#hero').classList.add('ready')
  const call = $('#call-top')
  call.href = `tel:${(c.contact?.phone ?? '').replace(/[^\d+]/g, '')}`
  $('#demo-badge').hidden = !c.demo
  $('#p-demo').hidden = !c.demo
}

/* ------------------------------------------------------------------ the car panel */

const busyCache = new Map()
async function busy(car) {
  if (!busyCache.has(car.id)) busyCache.set(car.id, api.get('busy', { car: car.id }).then((x) => x.busy).catch(() => null))
  return busyCache.get(car.id)
}

/** Delivery in a phrase for the panel: the cheapest option that brings the car to the renter, each way. */
function deliveryFrom() {
  const paid = (S.company.delivery ?? []).filter((x) => x.fee)
  if (!paid.length) return null
  return `From ${money(Math.min(...paid.map((x) => x.fee)))} each way`
}

export function showCar(car) {
  const panel = $('#panel')
  const changed = S.car?.id !== car?.id
  S.car = car
  document.body.classList.toggle('has-panel', Boolean(car))
  if (!car) {
    panel.hidden = true
    return
  }
  $('#vb-note').hidden = Boolean(car.model3dVerified)
  if (!changed && !panel.hidden) return
  panel.hidden = false
  panel.classList.remove('swap')
  void panel.offsetWidth
  $('#p-make').textContent = car.make
  $('#p-model').textContent = car.model
  $('#p-meta').textContent = [car.year, car.color, car.model3d ? null : '3D model pending: shown under cover'].filter(Boolean).join(' · ')
  $('#p-daily').textContent = money(car.daily)
  $('#p-weekly').textContent = car.weekly ? `${money(car.weekly)} / week` : 'Weekly rate on request'
  const pol = S.company.policies ?? {}
  // the terms that decide the booking sit beside Reserve; the specifications open on demand
  const terms = [
    ['Security deposit', `${money(car.deposit ?? pol.deposit ?? 0)} card hold`],
    ['Included mileage', car.mileagePerDay ? `${car.mileagePerDay} mi / day` : 'Ask us'],
    ['Minimum age', car.minAge ?? pol.minAge], ['Minimum rental', car.minDays ? `${car.minDays} days` : '1 day'],
    ['Delivery', deliveryFrom()],
  ].filter(([, v]) => v != null && v !== '')
  $('#p-terms').innerHTML = terms.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')
  const spec = [['Power', car.hp ? `${car.hp} hp` : null], ['Transmission', car.transmission], ['Seats', car.seats], ['Colour', car.color]]
    .filter(([, v]) => v != null && v !== '')
  $('#p-specs').innerHTML = spec.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')
  $('#p-desc').textContent = car.description ?? ''
  for (const el of [$('#p-fromT'), $('#p-toT')]) if (el && !el.options.length) el.innerHTML = bookingTimes().map((t) => `<option value="${t}">${fmtTime(t)}</option>`).join('')
  const del = $('#p-del')
  if (del && !del.options.length) del.innerHTML = (S.company.delivery ?? []).map((x) => `<option value="${esc(x.id)}">${esc(x.label)}${x.quote ? ' (priced on request)' : x.fee ? ` (${money(x.fee + (x.returnFee ?? 0))})` : ''}</option>`).join('')
  if (del) del.value = handover()?.id ?? ''
  paintDates(car)
}

/* ------------------------------------------------------------------ the cabin: the owner's approved photos */

const shotLabel = (view) => S.company.shots?.find((s) => s.view === view)?.label ?? view
const mediaOf = (car, kind) => {
  // the owner's approved photos of the actual car come before any representative render, each group in
  // shot-list order, so a real front three-quarter photo leads the gallery as soon as it arrives
  const order = (m) => (m.representative ? 100 : 0) + (S.company.shots ?? []).findIndex((s) => s.view === m.view)
  return (car.media ?? []).filter((m) => !kind || m.kind === kind).sort((a, b) => order(a) - order(b))
}
const srcset = (m) => [...(m.sizes ?? []).map((w) => `${m.src.replace(/\.jpg$/, `-${w}.jpg`)} ${w}w`), `${m.src} ${m.width ?? 1600}w`].join(', ')
/** Shows one cabin photo of the car over the scene (view), its empty state ('none'), or nothing (null). */
export function cabin(car, view) {
  const box = $('#cabin')
  if (!car || !view) {
    box.hidden = true
    return
  }
  const m = mediaOf(car, 'interior').find((x) => x.view === view)
  box.hidden = false
  box.classList.toggle('empty', !m)
  if (!m) {
    box.innerHTML = `<div class="cabin-empty"><p class="p-make">Interior</p><p>Cabin photos of this ${esc(car.model)} are on their way.</p>
      <button type="button" data-contact="${esc(car.id)}">Ask for a video walk-round</button></div>`
    return
  }
  const narrow = innerWidth < innerHeight
  box.innerHTML = `<img src="${esc(m.src)}" ${m.sizes ? `srcset="${esc(srcset(m))}" sizes="(max-width: 860px) 100vw, 66vw"` : ''}
      alt="${esc(`${shotLabel(m.view)}: ${carName(car)}`)}" style="object-position:${esc((narrow ? m.focus?.mobile : m.focus?.desktop) ?? '50% 50%')}">
    <figcaption><span>${esc(shotLabel(m.view))}</span>${m.representative ? '<span class="rep">Representative image, not this exact car</span>' : ''}</figcaption>`
}

/* ------------------------------------------------------------------ dialogs */

const dlg = (id) => $(`#dlg-${id}`)
export function openDialog(id) {
  const d = dlg(id)
  if (!d.open) d.showModal()
  return d
}
const head = (title, id) => `<div class="sh-head"><h2 id="${id}">${esc(title)}</h2><button type="button" class="sh-close" data-close aria-label="Close">×</button></div>`
document.addEventListener('click', (e) => {
  const x = e.target.closest('[data-close]')
  if (x) x.closest('dialog').close()
  // a click on the backdrop (the dialog element itself, outside its box) closes it
  if (e.target.tagName === 'DIALOG') {
    const r = e.target.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close()
  }
})

export function details(car = S.car) {
  const c = S.company
  const pol = c.policies ?? {}
  const photos = car.photos ?? []
  const media = [...mediaOf(car, 'exterior'), ...mediaOf(car, 'interior')]
  const d = dlg('details')
  const gallery = media.length ? `<figure class="gallery" id="d-gal"><img id="d-gal-img" alt=""><figcaption id="d-gal-cap"></figcaption></figure>
    <div class="gal-thumbs" role="group" aria-label="Photos">${media.map((m, i) => `<button type="button" data-gal="${i}" aria-pressed="${!i}"><img src="${esc(m.src)}" alt="" loading="lazy"><span>${esc(shotLabel(m.view))}</span></button>`).join('')}</div>
    ${mediaOf(car, 'interior').length ? '' : '<p class="empty-photos">Cabin photos of this car are on their way.</p>'}`
    : photos.length ? `<div class="photos">${photos.map((p) => `<img src="${esc(p)}" alt="${esc(carName(car))}" loading="lazy">`).join('')}</div>`
    : `<img src="/rental/posters/${esc(car.id)}.jpg" alt="${esc(carName(car))}" style="width:100%;display:block" onerror="this.remove()">
       <p class="empty-photos">Interior and detail photos: the company adds them from its dashboard.</p>`
  d.innerHTML = `${head(carName(car), 'd-title')}<div class="sh-body">
    <p class="p-make" style="margin-bottom:.8rem">${esc(car.year)} · ${esc(car.color ?? '')}</p>
    ${gallery}
    <p style="margin:1.2rem 0">${esc(car.description ?? '')}</p>
    <table class="lines">
      <tr><td>Daily rate</td><td>${money(car.daily)}</td></tr>
      <tr><td>Weekly rate</td><td>${car.weekly ? money(car.weekly) : 'On request'}</td></tr>
      ${car.hp ? `<tr><td>Power</td><td>${car.hp} hp</td></tr>` : ''}
      <tr><td>Transmission</td><td>${esc(car.transmission ?? '')}</td></tr>
      <tr><td>Seats</td><td>${esc(car.seats ?? '')}</td></tr>
      <tr><td>Mileage included</td><td>${car.mileagePerDay ? `${car.mileagePerDay} miles a day` : 'Ask us'}</td></tr>
      <tr><td>Security deposit (a card hold)</td><td>${money(car.deposit ?? pol.deposit ?? 0)}</td></tr>
      <tr><td>Minimum driver age</td><td>${esc(car.minAge ?? pol.minAge)}</td></tr>
    </table>
    <h3 style="font:400 1.2rem var(--display);margin:1.6rem 0 .4rem">Requirements</h3>
    <p class="note">${esc(pol.license ?? '')} ${esc(pol.mileage ?? '')}</p>
  </div><div class="sh-foot"><button type="button" data-close>Back</button><button type="button" class="solid" data-reserve="${esc(car.id)}">Reserve now</button></div>`
  const show = (i) => {
    const m = media[i]
    if (!m) return
    const img = $('#d-gal-img', d)
    img.src = m.src
    if (m.sizes) img.srcset = srcset(m)
    img.sizes = '(max-width: 860px) 100vw, 640px'
    img.alt = `${shotLabel(m.view)}: ${carName(car)}`
    $('#d-gal-cap', d).innerHTML = `${esc(shotLabel(m.view))}${m.representative ? ' <span class="rep">Representative image, not this exact car</span>' : ''}`
    d.querySelectorAll('[data-gal]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.gal === i)))
  }
  show(0)
  d.onclick = (e) => {
    const b = e.target.closest('[data-gal]')
    if (b) show(+b.dataset.gal)
  }
  d.onkeydown = (e) => {
    const b = e.target.closest('[data-gal]')
    if (!b || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    const i = (+b.dataset.gal + (e.key === 'ArrowRight' ? 1 : -1) + media.length) % media.length
    show(i)
    d.querySelector(`[data-gal="${i}"]`).focus()
  }
  d.showModal()
}

/* ------------------------------------------------------------------ the hand-off from a photo to the 3D car */

// Choosing a car shows its photo at once, standing where the 3D car will stand, with its booking panel.
// lot.mjs draws the car from the photo's angle behind it and lets the photo go (release) once that frame
// is on screen, so the car doesn't jump and nothing of the opening shows in between. While the 3D loads
// (or if it fails) the photo stays, with the dates and Request reservation beside it.
const holdEl = () => $('#handoff')
export function hold(car) {
  const h = holdEl()
  const img = $('#handoff-img')
  h.dataset.car = car.id
  h.classList.remove('out', 'photo-view')
  h.hidden = false
  document.body.classList.add('holding')
  $('#handoff-note').textContent = ''
  clearTimeout(hold.slow)
  hold.slow = setTimeout(() => { if (holding(car.id)) $('#handoff-note').textContent = `${S.company.demo ? 'Sample photo. ' : ''}Opening the ${car.model} in 3D…` }, 700)
  hold.box = null
  hold.at = performance.now()
  hold.placed = false
  if (img.dataset.src !== photoOf(car)) {
    img.style.cssText = 'visibility:hidden'
    img.dataset.src = img.src = photoOf(car)
    img.alt = carName(car)
  }
  img.decode().catch(() => {}).then(() => { if (holding(car.id)) placeHold(hold.box) })
}
/** The photo has been placed and seen long enough that letting it go reads as a hand-off, not a flicker. */
export const holdReady = () => hold.placed && performance.now() - hold.at >= (matchMedia('(prefers-reduced-motion: reduce)').matches ? 250 : 550)
/** The photo is up (for this car, when one is named). */
export const holding = (id) => !holdEl().hidden && !holdEl().classList.contains('out') && (!id || holdEl().dataset.car === id)
/**
 * Stands the photo's car on a box of the screen ([left, top, right, bottom] in px): lot.mjs passes where the
 * 3D car is drawn; without one, the middle of the space the panel and controls leave, as the 3D view frames it.
 */
export function placeHold(box) {
  hold.box = box
  const img = $('#handoff-img')
  const car = S.company.fleet.find((v) => v.id === holdEl().dataset.car)
  const b = car?.photoBox
  if (!img.naturalWidth) return
  hold.placed = true
  if (holdEl().classList.contains('photo-view')) {     // the photo is the view: the whole car, in the free space
    img.className = 'fit'
    img.style.cssText = ''
    return
  }
  if (!b) {
    img.className = 'cover'
    img.style.cssText = ''
    return
  }
  img.className = ''
  const bw = (b[2] - b[0]) * img.naturalWidth
  const bh = (b[3] - b[1]) * img.naturalHeight
  if (!box) {
    const phone = innerWidth <= 860
    const panel = $('#panel')
    const top = ($('header.top')?.getBoundingClientRect().bottom ?? 60) + 56
    const right = !phone && !panel.hidden ? panel.getBoundingClientRect().left - 12 : innerWidth
    const bottom = (phone && !panel.hidden ? panel.getBoundingClientRect().top : innerHeight) - 72
    const fill = phone ? 0.94 : 0.84
    const k = Math.min(right * fill / bw, (bottom - top) * fill / bh)
    const cx = right / 2
    const cy = (top + bottom) / 2
    box = [cx - bw * k / 2, cy - bh * k / 2, cx + bw * k / 2, cy + bh * k / 2]
  }
  const s = (box[2] - box[0]) / bw
  const w = img.naturalWidth * s
  const h = img.naturalHeight * s
  img.style.cssText = `width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;left:${(box[0] - b[0] * w).toFixed(1)}px;top:${(box[1] - b[1] * h).toFixed(1)}px`
}
/** The 3D car is on screen behind the photo: the photo fades (cuts, with reduced motion) and goes. */
export function release() {
  const h = holdEl()
  if (h.hidden || h.classList.contains('out')) return
  clearTimeout(hold.slow)
  h.classList.add('out')
  document.body.classList.remove('holding')
  const gone = () => { if (h.classList.contains('out')) h.hidden = true }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) gone()
  else setTimeout(gone, 600)
}
/** The 3D didn't come: the photo is the view, and says so. */
export function holdFailed(car = null, why = 'failed') {
  clearTimeout(hold.slow)
  const text = `${S.company.demo ? 'Sample photo. ' : ''}${why === 'defects' && car ? `The ${car.model}’s 3D view is being reworked; book it from here.` : 'The 3D view isn’t available here.'}`
  const n = $('#handoff-note')
  if (n.textContent !== text) n.textContent = text
  if (!holdEl().classList.contains('photo-view')) {
    holdEl().classList.add('photo-view')
    placeHold(null)
  }
}
export function unhold() {
  clearTimeout(hold.slow)
  holdEl().hidden = true
  document.body.classList.remove('holding')
}

export function contact(car = S.car) {
  const ct = S.company.contact ?? {}
  const text = encodeURIComponent(car ? `Hello, I'd like to ask about the ${carName(car)}.` : 'Hello, I have a question about a rental.')
  const d = dlg('contact')
  d.innerHTML = `${head('Contact us', 'c-title')}<div class="sh-body">
    ${car ? `<p class="note" style="margin-top:0">About the ${esc(carName(car))}</p>` : ''}
    <div class="contact-actions">
      ${ct.phone ? `<a href="tel:${esc(ct.phone.replace(/[^\d+]/g, ''))}">Call ${esc(ct.phone)}</a>` : ''}
      ${ct.whatsapp ? `<a class="wa" href="https://wa.me/${esc(ct.whatsapp.replace(/\D/g, ''))}?text=${text}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      ${ct.email ? `<a href="mailto:${esc(ct.email)}?subject=${encodeURIComponent(car ? carName(car) : 'Rental question')}">Email ${esc(ct.email)}</a>` : ''}
    </div>
    <p class="note">${esc(ct.hours ?? '')}</p>
    ${(S.company.locations ?? []).map((l) => `<p class="note">${esc(l.name)}: ${esc(l.address)}</p>`).join('')}
    ${S.company.demo ? '<p class="note">Demonstration contact details: the numbers and address are placeholders.</p>' : ''}
  </div>`
  d.showModal()
}

const photoOf = (v) => v.photos?.[0] ?? `/rental/posters/${v.id}.jpg`
async function availText(v) {
  const ranges = await busy(v)
  if (!ranges) return ['', 'Availability: ask us']
  const soon = Date.now() + (S.company.booking?.minLeadHours ?? 0) * 3.6e6
  const buf = (S.company.booking?.turnaroundHours ?? 0) * HOUR   // after a booking, as on the sheet
  const now = ranges.find((r) => Date.parse(r.from) <= soon + 2 * 86400e3 && Date.parse(r.to) + (r.kind === 'unavailable' ? 0 : buf) > soon)
  return now ? ['busy', `Booked until ${fmtDay(now.to)}`] : ['ok', 'Available now']
}

export function fleetList(focusId) {
  const d = dlg('fleet-list')
  d.classList.add('wide')
  d.innerHTML = `${head('In the garage', 'f-title')}<div class="sh-body">
    <p class="note" style="margin-top:0">Every car with today's availability. Tick two to compare them side by side.</p>
    <div class="cards">${S.company.fleet.map((v) => `<article class="card">
      <img src="${esc(photoOf(v))}" alt="${esc(carName(v))}" loading="lazy" onerror="this.style.visibility='hidden'">
      <div class="card-body"><p class="p-make">${esc(v.make)}</p><h3>${esc(v.model)}</h3>
      <p class="note">${esc(v.year)} · ${esc(v.color ?? '')}${v.seats ? ` · ${esc(v.seats)} seats` : ''}</p>
      <div class="card-row"><span><b>${money(v.daily)}</b> / day</span><span class="p-avail" data-avail="${esc(v.id)}">…</span></div>
      <div class="card-acts"><button type="button" class="solid" data-reserve="${esc(v.id)}">Reserve</button><button type="button" data-car="${esc(v.id)}">See it in 3D</button></div>
      <label class="cmp"><input type="checkbox" value="${esc(v.id)}"> Compare</label></div></article>`).join('')}</div>
    <div class="cmp-bar" hidden><span></span><button type="button" class="solid" data-go-compare>Compare these two</button></div>
    ${S.company.demo ? '<p class="note">Sample photos made for the demonstration.</p>' : ''}</div>`
  d.showModal()
  // back from a car: the list opens on that car's card, its See it in 3D focused
  const back = focusId && d.querySelector(`[data-car="${CSS.escape(focusId)}"]`)
  if (back) {
    back.closest('.card').scrollIntoView({ block: 'center' })
    back.focus({ preventScroll: true })
  }
  for (const v of S.company.fleet) availText(v).then(([cls, t]) => {
    const el = d.querySelector(`[data-avail="${CSS.escape(v.id)}"]`)
    if (el) { el.className = `p-avail ${cls}`; el.textContent = t }
  })
  const picked = () => [...d.querySelectorAll('.cmp input:checked')].map((x) => x.value)
  d.onchange = (e) => {
    if (!e.target.closest('.cmp')) return
    let ids = picked()
    if (ids.length > 2) { e.target.checked = false; ids = picked() }
    const bar = $('.cmp-bar', d)
    bar.hidden = ids.length === 0
    $('span', bar).textContent = ids.length === 2 ? `${ids.map((id) => carName(S.company.fleet.find((v) => v.id === id))).join(' and ')}` : 'Pick one more car'
    $('[data-go-compare]', d).disabled = ids.length !== 2
  }
  d.onclick = (e) => {
    if (e.target.closest('[data-go-compare]')) compare(...picked())
  }
}

/* ------------------------------------------------------------------ estimates: trip cost and compare */

// An estimate is priced by the server like a booking (action=quote), for a pickup on the first
// bookable morning; it may leave out the delivery address and adds the miles the customer expects.
const trip = { days: 3, miles: 0, delivery: 'pickup', protection: null }
function estimate(carId, t = trip) {
  const bk = S.company.booking ?? {}
  const v = S.company.fleet.find((x) => x.id === carId)
  const days = Math.max(t.days, v?.minDays ?? bk.minDays ?? 1)
  const fromD = localDate(Date.now() + ((bk.minLeadHours ?? 0) + 24) * 3.6e6)
  const from = zonedISO(fromD, '10:00', tz())
  const to = new Date(Date.parse(from) + days * 86400e3).toISOString()
  return api.post({ action: 'quote', estimate: true, car: carId, from, to, delivery: t.delivery, protection: t.protection ?? S.company.protection?.[0]?.id ?? null, miles: t.miles })
}

export function tripCost(car = S.car ?? S.company.fleet[0]) {
  const c = S.company
  trip.protection ??= c.protection?.[0]?.id ?? null
  let carId = car.id
  const d = dlg('trip')
  d.innerHTML = `${head('What a trip costs', 't-title')}<form class="sh-body" id="t-form">
    <label class="f" for="t-car">Car</label>
    <select id="t-car" name="car">${c.fleet.map((x) => `<option value="${esc(x.id)}" ${x.id === carId ? 'selected' : ''}>${esc(carName(x))} · ${money(x.daily)}/day</option>`).join('')}</select>
    <label class="f" for="t-days">Days <output id="t-days-out"></output></label>
    <input id="t-days" name="days" type="range" min="1" max="${c.booking?.maxDays ?? 30}" value="${trip.days}">
    <label class="f" for="t-miles">Miles you expect to drive <output id="t-miles-out"></output></label>
    <input id="t-miles" name="miles" type="range" min="0" max="3000" step="50" value="${trip.miles}">
    <div class="row2"><div><label class="f" for="t-del">Pickup or delivery</label>
    <select id="t-del" name="delivery">${c.delivery.map((x) => `<option value="${esc(x.id)}" ${x.id === trip.delivery ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></div>
    <div><label class="f" for="t-prot">Protection</label>
    <select id="t-prot" name="protection">${(c.protection ?? []).map((x) => `<option value="${esc(x.id)}" ${x.id === trip.protection ? 'selected' : ''}>${esc(x.label)}${x.perDay ? ` (${money(x.perDay)}/day)` : ''}</option>`).join('')}</select></div></div>
    <div class="est" id="t-out" aria-live="polite"></div>
  </form><div class="sh-foot"><span class="note">An estimate, not a booking.</span><button type="button" class="solid" data-trip-reserve>Reserve these dates</button></div>`
  const f = $('#t-form', d)
  let seq = 0
  const paint = async () => {
    carId = f.elements.car.value
    trip.days = +f.elements.days.value
    trip.miles = +f.elements.miles.value
    trip.delivery = f.elements.delivery.value
    trip.protection = f.elements.protection.value || null
    $('#t-days-out', d).textContent = `· ${trip.days}`
    $('#t-miles-out', d).textContent = `· ${trip.miles ? trip.miles.toLocaleString('en-US') : 'not sure'}`
    const n = ++seq
    const out = $('#t-out', d)
    try {
      const q = await estimate(carId)
      if (n !== seq) return
      const extra = q.lines.find((l) => l.id === 'miles')
      out.innerHTML = `<div class="est-top"><div><span class="note">Estimated total, tax included</span><b>${money(q.total)}</b></div>
        <div><span class="note">Works out at</span><b class="per">${money(Math.round(q.total / q.days))}<small> / day</small></b></div></div>
        <table class="lines">${q.lines.map((l) => `<tr><td>${esc(l.label)}</td><td>${l.quoted ? 'To be quoted' : money(l.amount)}</td></tr>`).join('')}<tr><td>Tax (${q.taxRate}%)</td><td>${money(q.tax)}</td></tr></table>
        <p class="note">${q.days} days from ${fmtDay(q.from)}. ${q.mileage ? `${q.mileage.toLocaleString('en-US')} miles included${extra ? '' : trip.miles ? ', enough for your trip' : ''}.` : ''}
        Security deposit ${money(q.securityDeposit)}, held on your card and released after the return.${q.days !== trip.days ? ` This car rents for at least ${q.days} days.` : ''}</p>`
    } catch (e) {
      if (n === seq) out.innerHTML = `<p class="err">${esc(e.message)}</p>`
    }
  }
  d.oninput = paint
  d.onclick = (e) => {
    if (e.target.closest('[data-trip-reserve]')) {
      d.close()
      const from = datesFor().from
      S.dates = { from, to: addDays(from, trip.days) }
      reserve(c.fleet.find((x) => x.id === carId), { ...trip })
    }
  }
  paint()
  if (!d.open) d.showModal()
}

export function compare(a, b) {
  const c = S.company
  const ids = [a ?? S.car?.id ?? c.fleet[0].id]
  ids.push(b && b !== ids[0] ? b : c.fleet.find((v) => v.id !== ids[0]).id)
  const d = dlg('compare')
  document.querySelectorAll('dialog[open]').forEach((x) => x !== d && x.close())
  const pol = c.policies ?? {}
  const rows = [
    ['Per day', (v) => money(v.daily), (v) => -v.daily], ['Per week', (v) => (v.weekly ? money(v.weekly) : 'On request'), (v) => -(v.weekly ?? 1e9)],
    ['Power', (v) => (v.hp ? `${v.hp} hp` : '–'), (v) => v.hp ?? 0], ['Seats', (v) => v.seats ?? '–', (v) => v.seats ?? 0],
    ['Gearbox', (v) => v.transmission ?? '–'], ['Miles a day included', (v) => v.mileagePerDay ?? '–', (v) => v.mileagePerDay ?? 0],
    ['Security deposit', (v) => money(v.deposit ?? pol.deposit ?? 0), (v) => -(v.deposit ?? pol.deposit ?? 0)],
    ['Minimum age', (v) => v.minAge ?? pol.minAge, (v) => -(v.minAge ?? pol.minAge)], ['Minimum rental', (v) => (v.minDays ? `${v.minDays} days` : '1 day'), (v) => -(v.minDays ?? 1)],
  ]
  const paint = () => {
    const vs = ids.map((id) => c.fleet.find((v) => v.id === id))
    d.innerHTML = `${head('Side by side', 'k-title')}<div class="sh-body"><div class="cmp-grid">
      ${vs.map((v, i) => `<div class="cmp-col"><select data-slot="${i}" aria-label="Car ${i + 1}">${c.fleet.map((x) => `<option value="${esc(x.id)}" ${x.id === v.id ? 'selected' : ''}>${esc(carName(x))}</option>`).join('')}</select>
        <img src="${esc(photoOf(v))}" alt="${esc(carName(v))}"><p class="p-make">${esc(v.make)}</p><h3>${esc(v.model)}</h3><p class="note">${esc(v.description ?? '')}</p></div>`).join('')}</div>
      <table class="cmp-table">${rows.map(([k, f, score]) => {
        const sc = score ? vs.map(score) : null
        const best = sc && sc[0] !== sc[1] ? (sc[0] > sc[1] ? 0 : 1) : -1
        return `<tr><th scope="row">${k}</th>${vs.map((v, i) => `<td class="${i === best ? 'best' : ''}">${esc(f(v))}</td>`).join('')}</tr>`
      }).join('')}
      <tr class="trip"><th scope="row">${trip.days} days, estimated <button type="button" class="linkish" data-open-trip>change</button></th>${vs.map((v) => `<td data-est="${esc(v.id)}">…</td>`).join('')}</tr></table>
      <p class="note">The better figure in each row is in gold. Estimates include tax and use your trip settings.</p></div>
      <div class="sh-foot">${vs.map((v) => `<button type="button" class="${v === vs[0] ? 'solid' : ''}" data-reserve="${esc(v.id)}">Reserve the ${esc(v.model)}</button>`).join('')}</div>`
    for (const v of vs) estimate(v.id).then((q) => {
      const el = d.querySelector(`[data-est="${CSS.escape(v.id)}"]`)
      if (el) el.textContent = money(q.total)
    }).catch((e) => {
      const el = d.querySelector(`[data-est="${CSS.escape(v.id)}"]`)
      if (el) el.textContent = e.message
    })
  }
  d.onchange = (e) => {
    const slot = e.target.dataset.slot
    if (slot == null) return
    ids[+slot] = e.target.value
    paint()
  }
  d.onclick = (e) => {
    if (e.target.closest('[data-open-trip]')) { d.close(); tripCost(c.fleet.find((v) => v.id === ids[0])) }
  }
  paint()
  if (!d.open) d.showModal()
}

export function info(section) {
  const c = S.company
  const pol = c.policies ?? {}
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n)
  const d = dlg('info')
  d.innerHTML = `${head(c.brand.name, 'i-title')}<div class="sh-body info">
    <nav class="row2" style="grid-template-columns:repeat(3,1fr);margin-bottom:.4rem">
      <button type="button" data-open="fleet-list">Fleet</button><button type="button" data-reserve="">Reserve</button><button type="button" data-contact>Contact</button>
      <button type="button" data-open="trip">Trip cost</button><button type="button" data-open="compare">Compare</button>
    </nav>
    <h2 class="sec" id="sec-services">Services</h2>
    <div class="info-grid">${(c.services ?? []).map((s) => `<div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>`).join('')}</div>
    <h2 class="sec">Delivery and service area</h2>
    <p>${esc(c.serviceArea ?? '')}</p>
    <table class="lines">${(c.delivery ?? []).map((x) => `<tr><td>${esc(x.label)}</td><td>${x.quote ? 'Priced on request' : x.fee ? `${money(x.fee)}${x.returnFee ? ` + ${money(x.returnFee)} collection` : ''}` : 'Free'}</td></tr>`).join('')}</table>
    <h2 class="sec" id="sec-reviews">Reviews</h2>
    <div class="info-grid">${(c.reviews ?? []).map((r) => `<div><p class="stars" aria-label="${r.stars} of 5">${stars(r.stars)}</p><p>${esc(r.text)}</p><p class="note">${esc(r.name)}</p></div>`).join('')}</div>
    <h2 class="sec" id="sec-faq">Questions</h2>
    ${(c.faq ?? []).map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}
    <h2 class="sec" id="sec-policies">Policies</h2>
    ${[['Drivers', `Minimum age ${pol.minAge}. ${pol.license ?? ''}`], ['Security deposit', `From ${money(pol.deposit ?? 0)}, held on a card and released after the return; each car shows its own.`],
      ['Mileage', pol.mileage], ['Cancellation', pol.cancellation], ['Fuel', pol.fuel], ['Smoking and pets', pol.smoking]]
      .filter(([, v]) => v).map(([k, v]) => `<details><summary>${esc(k)}</summary><p>${esc(v)}</p></details>`).join('')}
    <h2 class="sec" id="sec-status">Check a reservation</h2>
    <form id="status-form" class="row2" style="align-items:end">
      <div><label class="f" for="st-ref">Reference</label><input id="st-ref" name="ref" placeholder="R-…" required autocomplete="off"></div>
      <div><label class="f" for="st-email">Email</label><input id="st-email" name="email" type="email" required autocomplete="email"></div>
      <button type="submit" style="grid-column:1/-1">Check</button>
    </form>
    <div id="status-out"></div>
    <h2 class="sec" id="sec-contact">Contact</h2>
    <p>${esc(c.contact?.phone ?? '')} · ${esc(c.contact?.email ?? '')}<br><span class="note">${esc(c.contact?.hours ?? '')}</span></p>
    ${c.demo ? '<p class="note">This is a demonstration site. The company, prices, policies and reviews are sample data.</p>' : ''}
  </div>`
  d.showModal()
  if (section) d.querySelector(`#sec-${section}`)?.scrollIntoView({ block: 'start' })
  $('#status-form', d).addEventListener('submit', async (e) => {
    e.preventDefault()
    const f = new FormData(e.target)
    const out = $('#status-out', d)
    out.innerHTML = '<p class="note">Checking…</p>'
    try {
      const r = await api.get('status', { ref: f.get('ref').trim(), email: f.get('email').trim() })
      out.innerHTML = statusCard(r)
    } catch (err) {
      out.innerHTML = `<p class="err">${esc(err.message)}</p>`
    }
  })
}

function statusCard(r) {
  const ok = r.status === 'confirmed'
  return `<div class="status-card ${ok ? '' : 'pending'}"><span class="note">${esc(r.ref)}</span><b>${esc(r.label)}</b>
    ${r.car ? `<p style="margin:.4rem 0 0">${esc(r.car)} · ${fmtWhen(r.from)} to ${fmtWhen(r.to)}${r.total ? ` · ${money(r.total)}` : ''}</p>` : ''}</div>`
}

/* ------------------------------------------------------------------ reserve */

const STEPS = ['When', 'Handover and extras', 'Driver', 'Review']

export function reserve(car = S.car ?? S.picked ?? S.company.fleet[0], pre = null) {
  const c = S.company
  const bk = c.booking ?? {}
  const times = bookingTimes()
  const label = fmtTime
  const dates = datesFor(car)
  const st = {
    step: 0, car: car.id, fromD: dates.from, fromT: dates.fromT, toD: dates.to, toT: dates.toT,
    delivery: handover()?.id ?? 'pickup', address: '', protection: c.protection?.[0]?.id ?? null, extras: [], quote: null, error: '',
  }
  if (pre) {                                         // from the trip-cost estimate: same length, handover and protection
    st.toD = addDays(st.fromD, Math.max(pre.days, car.minDays ?? 1))
    st.delivery = pre.delivery ?? st.delivery
    st.protection = pre.protection ?? st.protection
  }
  const minDate = localDate(Date.now())
  const d = dlg('reserve')
  const opt = (sel, xs) => xs.map((t) => `<option value="${t}" ${t === sel ? 'selected' : ''}>${label(t)}</option>`).join('')

  const iso = () => ({ from: zonedISO(st.fromD, st.fromT, tz()), to: zonedISO(st.toD, st.toT, tz()) })
  const body = () => ({ car: st.car, ...iso(), delivery: st.delivery, address: st.address, protection: st.protection, extras: st.extras })

  let qTimer = 0
  let qSeq = 0
  const requote = () => {
    clearTimeout(qTimer)
    qTimer = setTimeout(async () => {
      const seq = ++qSeq
      const dl = c.delivery.find((x) => x.id === st.delivery)
      if (dl?.needsAddress && !st.address.trim() && st.step > 0) {        // say it here rather than ask the server (the dates step comes before the address is asked)
        st.quote = null
        st.error = `Add the ${dl.addressLabel ?? 'delivery address'}.`
        return paintFoot()
      }
      try {
        const q = await api.post({ action: 'quote', ...body(), estimate: st.step === 0 && !st.address.trim() })
        if (seq !== qSeq) return
        st.quote = q
        st.error = ''
      } catch (e) {
        if (seq !== qSeq) return
        st.quote = null
        st.error = e.message
      }
      paintFoot()
      if (st.step === 3) paint()
    }, 220)
  }

  const paintFoot = () => {
    const f = $('.sh-foot', d)
    if (!f) return
    $('[data-total]', f).innerHTML = st.step === 3 ? '' : st.quote ? `<span class="note">Estimated total</span><br><b style="font:600 22px/1.2 var(--body)">${money(st.quote.total)}</b>` : `<span class="err" style="margin:0">${esc(st.error)}</span>`
  }

  const stepHtml = () => {
    const v = c.fleet.find((x) => x.id === st.car)
    if (st.step === 0) {
      return `<label class="f" for="r-car">Car</label>
        <select id="r-car" name="car">${c.fleet.map((x) => `<option value="${esc(x.id)}" ${x.id === st.car ? 'selected' : ''}>${esc(carName(x))} · ${money(x.daily)}/day</option>`).join('')}</select>
        <div class="row2"><div><label class="f" for="r-fromD">Pickup date</label><input id="r-fromD" name="fromD" type="date" min="${minDate}" value="${st.fromD}" required></div>
        <div><label class="f" for="r-fromT">Pickup time</label><select id="r-fromT" name="fromT">${opt(st.fromT, times)}</select></div></div>
        <div class="row2"><div><label class="f" for="r-toD">Return date</label><input id="r-toD" name="toD" type="date" min="${minDate}" value="${st.toD}" required></div>
        <div><label class="f" for="r-toT">Return time</label><select id="r-toT" name="toT">${opt(st.toT, times)}</select></div></div>
        <p class="note">Times are at ${esc(c.locations?.[0]?.name ?? 'our location')} (${esc(tz().replace('_', ' '))}). ${v.minDays ? `The ${esc(v.model)} rents for at least ${v.minDays} days.` : ''}
        ${c.packages?.weekend?.enabled ? esc(c.packages.weekend.label) + '.' : ''}</p>
        <p class="busy-list" id="r-busy"></p>`
    }
    if (st.step === 1) {
      const dl = c.delivery.find((x) => x.id === st.delivery)
      return `<fieldset style="border:0;padding:0;margin:0"><legend class="f" style="margin-top:0">Pickup or delivery</legend>
        ${c.delivery.map((x) => `<label class="opt"><input type="radio" name="delivery" value="${esc(x.id)}" ${x.id === st.delivery ? 'checked' : ''}><span><b>${esc(x.label)}</b></span><span class="amt">${x.quote ? 'Priced on request' : x.fee ? `${money(x.fee + (x.returnFee ?? 0))}` : 'Free'}</span></label>`).join('')}</fieldset>
        ${dl?.quote ? `<p class="p-warn" role="note">${esc(dl.quoteNote ?? `${dl.label} is priced by the team before anything is confirmed.`)} It is not in the estimated total.</p>` : ''}
        ${dl?.needsAddress ? `<label class="f" for="r-address">${esc(dl.addressLabel ?? 'Address')}</label><input id="r-address" name="address" value="${esc(st.address)}" autocomplete="street-address">` : ''}
        <fieldset style="border:0;padding:0;margin:0"><legend class="f">Protection</legend>
        ${(c.protection ?? []).map((x) => `<label class="opt"><input type="radio" name="protection" value="${esc(x.id)}" ${x.id === st.protection ? 'checked' : ''}><span><b>${esc(x.label)}</b><small>${esc(x.note ?? '')}</small></span><span class="amt">${x.perDay ? `${money(x.perDay)}/day` : 'Included'}</span></label>`).join('')}</fieldset>
        <fieldset style="border:0;padding:0;margin:0"><legend class="f">Extras</legend>
        ${(c.extras ?? []).map((x) => `<label class="opt"><input type="checkbox" name="extras" value="${esc(x.id)}" ${st.extras.includes(x.id) ? 'checked' : ''}><span><b>${esc(x.label)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ''}</span><span class="amt">${money(x.price)}${x.per === 'day' ? '/day' : ''}</span></label>`).join('')}</fieldset>`
    }
    if (st.step === 2) {
      const p = st.person ?? {}
      return `<div class="row2"><div><label class="f" for="r-name">Full name</label><input id="r-name" name="name" value="${esc(p.name ?? '')}" autocomplete="name" required></div>
        <div><label class="f" for="r-age">Age</label><input id="r-age" name="age" type="number" min="18" max="99" inputmode="numeric" value="${esc(p.age ?? '')}" required></div></div>
        <label class="f" for="r-email">Email</label><input id="r-email" name="email" type="email" value="${esc(p.email ?? '')}" autocomplete="email" required>
        <label class="f" for="r-phone">Phone</label><input id="r-phone" name="phone" type="tel" value="${esc(p.phone ?? '')}" autocomplete="tel" required>
        <label class="f" for="r-notes">Notes (flight, occasion, questions)</label><textarea id="r-notes" name="notes" rows="2">${esc(p.notes ?? '')}</textarea>
        <label class="trap" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off"></label>
        <label class="opt"><input type="checkbox" name="agree" ${p.agree ? 'checked' : ''} required><span>I have read the <a href="#" data-policies>rental terms</a>: minimum age ${esc(v.minAge ?? c.policies?.minAge)}, a ${money(v.deposit ?? c.policies?.deposit ?? 0)} security deposit held on a card, and a licence and insurance check at handover.</span></label>`
    }
    const q = st.quote
    return q ? `<p class="note" style="margin-top:0">${esc(carName(v))} · ${fmtWhen(q.from)} to ${fmtWhen(q.to)}</p>
      <table class="lines">${q.lines.map((l) => `<tr><td>${esc(l.label)}</td><td>${l.quoted ? 'To be quoted' : money(l.amount)}</td></tr>`).join('')}
      <tr><td>Tax (${q.taxRate}%)</td><td>${money(q.tax)}</td></tr><tr class="total"><td>Estimated total</td><td>${money(q.total)}</td></tr></table>
      ${q.toQuote ? `<p class="p-warn" role="note"><b>Delivery is not in this total.</b> ${esc(q.toQuote.note ?? `${q.toQuote.label} is priced by the team before anything is confirmed.`)}</p>` : ''}
      <p class="note">Security deposit: ${money(q.securityDeposit)}, held on your card at handover and released after the return. ${q.mileage ? `${q.mileage} miles included.` : ''}</p>
      <p class="r-nocharge"><b>Nothing is charged now.</b> This sends a reservation <em>request</em>. The car is held for you while the team checks your documents; it is confirmed only when they call or email you.</p>`
      : `<p class="err">${esc(st.error || 'Working out the price…')}</p>`
  }

  const paint = () => {
    d.innerHTML = `${head('Request a reservation', 'r-title')}<form class="sh-body" id="r-form" novalidate>
      <ol class="steps" aria-label="Step ${st.step + 1} of 4: ${STEPS[st.step]}">${STEPS.map((_, i) => `<li class="${i <= st.step ? 'on' : ''}"></li>`).join('')}</ol>
      <p class="p-make" style="margin:0 0 .2rem">Step ${st.step + 1} of 4</p><h3 class="r-step" id="r-step" tabindex="-1">${STEPS[st.step]}</h3>
      ${stepHtml()}<p class="err" id="r-err" role="alert"></p></form>
      <div class="sh-foot"><div data-total></div><div style="display:flex;gap:.5rem">
      ${st.step ? '<button type="button" data-back>Back</button>' : ''}<button type="button" class="solid" data-next>${st.step === 3 ? 'Send request' : 'Continue'}</button></div></div>`
    paintFoot()
    if (st.step === 0) showBusy()
  }

  const step = () => {
    paint()
    $('#r-step', d)?.focus()
  }

  const showBusy = async () => {
    const v = c.fleet.find((x) => x.id === st.car)
    const ranges = await busy(v)
    const el = $('#r-busy', d)
    if (el && ranges?.length) el.textContent = `Already booked: ${ranges.slice(0, 4).map((r) => fmtRange(r.from, r.to)).join('; ')}`
  }

  const read = () => {
    const f = $('#r-form', d)
    if (!f) return
    const g = (n) => f.elements[n]
    if (st.step === 0) {
      st.car = g('car').value; st.fromD = g('fromD').value; st.fromT = g('fromT').value; st.toD = g('toD').value; st.toT = g('toT').value
      // kept for the sheet whenever the return comes after the pickup, a same-day trip included
      const whole = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x ?? '')
      if (whole(st.fromD) && whole(st.toD) && st.fromD >= minDate && instant(st.toD, st.toT) > instant(st.fromD, st.fromT)) S.dates = { from: st.fromD, to: st.toD, fromT: st.fromT, toT: st.toT }
    } else if (st.step === 1) {
      st.delivery = f.querySelector('[name=delivery]:checked')?.value ?? 'pickup'
      st.address = g('address')?.value ?? ''
      st.protection = f.querySelector('[name=protection]:checked')?.value ?? null
      st.extras = [...f.querySelectorAll('[name=extras]:checked')].map((x) => x.value)
    } else if (st.step === 2) {
      st.person = { name: g('name').value.trim(), age: g('age').value, email: g('email').value.trim(), phone: g('phone').value.trim(), notes: g('notes').value, agree: g('agree').checked, website: g('website').value }
    }
  }

  d.oninput = d.onchange = (e) => {
    read()
    if (e.target.name === 'delivery') {
      const keep = st.address
      paint()
      st.address = keep
      d.querySelector(`[name=delivery][value="${CSS.escape(st.delivery)}"]`)?.focus()   // drawn again: keep the choice focused
    }
    if (e.target.name === 'car') {
      showBusy()
      S.picked = c.fleet.find((v) => v.id === st.car)   // Reserve opens on it again when no car is on screen
      S.onSelect(st.car, { quiet: true })
    }
    if (st.step < 2) requote()
  }

  d.onclose = () => {                                // Back, ×, Esc or Done: the sheet shows the dates chosen here
    read()
    if (S.car && $('#p-from')) paintDates(S.car)
  }

  d.onclick = async (e) => {
    if (e.target.closest('[data-policies]')) {
      e.preventDefault()
      return info('policies')
    }
    if (e.target.closest('[data-back]')) {
      read()
      st.step--
      return step()
    }
    if (!e.target.closest('[data-next]')) return
    read()
    const err = $('#r-err', d)
    const btn = e.target.closest('[data-next]')
    err.textContent = ''
    if (st.step === 0) {
      btn.disabled = true
      try {
        const a = await api.get('availability', { car: st.car, ...iso() })
        await requoteNow()
        if (!a.available) err.textContent = `Those dates overlap a booking (${a.conflicts.map((x) => fmtRange(x.from, x.to)).join('; ')}). Pick other dates or another car.`
        else if (!st.quote) err.textContent = st.error
        else { st.step = 1; step() }
      } catch (x) {
        err.textContent = x.message
      } finally {
        btn.disabled = false
      }
      return
    }
    if (st.step === 1) {
      await requoteNow()
      if (!st.quote) return (err.textContent = st.error)
      st.step = 2
      return step()
    }
    if (st.step === 2) {
      const p = st.person
      const v = c.fleet.find((x) => x.id === st.car)
      const minAge = v.minAge ?? c.policies?.minAge
      const miss = !p.name ? 'Add your full name.' : !/^\S+@\S+\.\S+$/.test(p.email) ? 'Add an email address we can reach you on.'
        : p.phone.replace(/\D/g, '').length < 7 ? 'Add a phone number we can call.' : !(+p.age > 0) ? 'Add your age.'
        : +p.age < minAge ? `Drivers for this car must be at least ${minAge}.` : !p.agree ? 'Please agree to the rental terms.' : ''
      if (miss) return (err.textContent = miss)
      st.step = 3
      return step()
    }
    btn.disabled = true
    btn.textContent = 'Sending…'
    try {
      const r = await api.post({ action: 'reserve', ...body(), ...st.person })
      busyCache.delete(st.car)
      if (r.payUrl) return location.assign(r.payUrl)
      done(r)
    } catch (x) {
      err.textContent = x.message
      btn.disabled = false
      btn.textContent = 'Send request'
      if (x.status === 409) busyCache.delete(st.car)
    }
  }

  const requoteNow = async () => {
    clearTimeout(qTimer)
    try {
      st.quote = await api.post({ action: 'quote', ...body(), estimate: st.step === 0 && !st.address.trim() })
      st.error = ''
    } catch (e) {
      st.quote = null
      st.error = e.message
    }
    paintFoot()
  }

  const done = (r) => {
    const v = c.fleet.find((x) => x.id === st.car)
    d.innerHTML = `${head('Request received', 'r-title')}<div class="sh-body">
      <div class="r-receipt"><p class="r-ref"><span class="note">Your reference</span><b>${esc(r.ref)}</b></p>
      <p>${esc(carName(v))} · ${fmtWhen(r.quote.from)} to ${fmtWhen(r.quote.to)} · ${money(r.quote.total)} estimated${r.quote.toQuote ? ', delivery to be quoted by the team' : ''}</p></div>
      <h3 class="r-step">What happens next</h3>
      <p>Not confirmed yet: the team checks the car, your licence and insurance, then calls or emails you to confirm. Until then the car is held for you${c.booking?.requestHoldHours ? ` for up to ${c.booking.requestHoldHours} hours` : ''}.</p>
      <p class="note">Keep your reference to check where it stands (Info → Check a reservation).</p>
      ${r.demo ? '<p class="note">Demonstration site: no real company receives this request.</p>' : ''}
    </div><div class="sh-foot"><span></span><button type="button" class="solid" data-close>Done</button></div>`
    d.onclick = null
    // the Send button that held focus is gone with the old content: put focus on the receipt's heading so
    // it is announced and stays in the dialog (focus had fallen to the page body)
    const h = $('#r-title', d)
    h.tabIndex = -1
    h.focus()
  }

  paint()
  requote()
  if (!d.open) d.showModal()
}

/* ------------------------------------------------------------------ the lot's row of cars */

/** A button per car in the garage, in the lot's order: Tab and Enter reach every car, and it works before the 3D has loaded. */
export function lotBar() {
  $('#lot-cars').innerHTML = S.company.fleet.map((v) => `<button type="button" class="lot-car" data-car="${esc(v.id)}">
    <span class="lc-make">${esc(v.make)}</span><span class="lc-model">${esc(v.model)}</span><span class="lc-rate">${money(v.daily)}<small> / day</small></span></button>`).join('')
  $('#lotbar').hidden = false
}

/* ------------------------------------------------------------------ photo mode */

export function lite(reason) {
  document.body.classList.add('lite-mode')
  $('#lotbar').hidden = true
  $('#stage').hidden = true
  $('#loader').classList.add('done')
  const track = $('#lite-track')
  track.innerHTML = S.company.fleet.map((v) => `<article class="lite-card">
    <img src="${esc(v.photos?.[0] ?? `/rental/posters/${v.id}.jpg`)}" alt="${esc(carName(v))}" loading="lazy" onerror="this.style.visibility='hidden'">
    <div class="lc-body"><p class="p-make">${esc(v.make)}</p><h3>${esc(v.model)}</h3>
    <div class="lc-row"><span><b>${money(v.daily)}</b> / day</span><span>${v.hp ? `${v.hp} hp · ` : ''}${esc(v.seats ?? '')} seats</span></div>
    <button type="button" class="solid" data-reserve="${esc(v.id)}">Reserve now</button>
    <div class="lc-two"><button type="button" data-details="${esc(v.id)}">Details</button><button type="button" data-contact="${esc(v.id)}">Contact</button></div></div></article>`).join('')
  $('#lite').hidden = false
  $('#lite').dataset.reason = reason
}

/* ------------------------------------------------------------------ wiring */

export function wire({ select }) {
  S.onSelect = select
  const car = (id) => S.company.fleet.find((v) => v.id === id)
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-reserve],[data-details],[data-contact],[data-open],[data-car]')
    if (!t) return
    if (t.hasAttribute('data-reserve')) {
      document.querySelectorAll('dialog[open]').forEach((x) => x.id !== 'dlg-reserve' && x.close())
      return reserve(car(t.dataset.reserve) ?? S.car ?? undefined)
    }
    if (t.hasAttribute('data-details')) return details(car(t.dataset.details) ?? S.car)
    if (t.hasAttribute('data-contact')) return contact(car(t.dataset.contact) ?? S.car)
    if (t.hasAttribute('data-car')) {
      t.closest('dialog')?.close()
      return S.onSelect(t.dataset.car)   // the 3D garage takes over this once it has loaded
    }
    const o = t.dataset.open
    if (o === 'fleet-list') {
      document.querySelectorAll('dialog[open]').forEach((x) => x.close())
      return fleetList()
    }
    if (o === 'info') return info(t.dataset.section)
    if (o === 'compare') return compare(S.car?.id)
    if (o === 'trip') return tripCost(S.car ?? undefined)
  })
  $('#btn-reserve').onclick = () => reserve(S.car)
  $('#btn-details').onclick = () => details(S.car)
  $('#btn-contact').onclick = () => contact(S.car)
  $('#btn-trip').onclick = () => tripCost(S.car)
  $('#btn-compare').onclick = () => compare(S.car?.id)
  $('#sheet-grip').onclick = (e) => e.currentTarget.setAttribute('aria-expanded', String($('#panel').classList.toggle('open')))
  $('#p-when').onclick = () => {
    $('#panel').classList.add('open')
    $('#sheet-grip').setAttribute('aria-expanded', 'true')
    $('#p-from').focus({ preventScroll: true })
  }
  // the phone's view controls sit on top of the booking sheet, whatever its height
  new ResizeObserver(() => {
    const p = $('#panel')
    document.body.style.setProperty('--sheet-h', `${p.hidden || innerWidth > 860 ? 0 : p.offsetHeight}px`)
  }).observe($('#panel'))
  // the dates in the panel: kept while the renter looks round, carried into Reserve. Typing passes through
  // dates nobody meant (12102025 is Dec 10, 2029 on its way to 2025, see typedDates), so a typed date counts
  // only once the renter leaves the field or presses Enter, and is checked then; a date from the picker
  // counts at once. A date that can't be used says so, and the dates in use come back.
  let keyed = null
  const commit = (el) => {
    if (!S.car) return
    const which = el.id === 'p-from' ? 'from' : 'to'
    const before = datesFor(S.car)
    const next = typedDates(which, el.value, S.dates, $('#p-from').min)
    if (next) {
      S.dates = { ...S.dates, ...next }
      dateError('')
    } else if (el.value !== before[which]) {
      const was = showDate(before[which])
      const whole = /^\d{4}-\d{2}-\d{2}$/.test(el.value)
      dateError(which === 'from'
        ? whole ? `${showDate(el.value)} has passed: pickups start ${showDate($('#p-from').min)}. Your pickup is still ${was}.` : `That pickup date isn’t complete. Your pickup is still ${was}.`
        : whole ? `The return has to be after the pickup. Your return is still ${was}.` : `That return date isn’t complete. Your return is still ${was}.`)
    }
    paintDates(S.car)
  }
  $('#p-del').onchange = (e) => { S.delivery = e.target.value; if (S.car) paintTotal(S.car, datesFor(S.car)) }
  for (const el of [$('#p-fromT'), $('#p-toT')]) {
    el.onchange = () => {
      if (!S.car) return
      S.dates = { ...S.dates, [el.id === 'p-fromT' ? 'fromT' : 'toT']: el.value }
      dateError('')
      paintDates(S.car)
    }
  }
  for (const el of [$('#p-from'), $('#p-to')]) {
    el.onkeydown = (e) => {
      if (e.key === 'Enter') { keyed = null; commit(el) } else if (e.key.length === 1 || /^(Backspace|Delete|ArrowUp|ArrowDown)$/.test(e.key)) keyed = el
    }
    el.onchange = () => { if (keyed !== el) commit(el) }
    el.onfocus = () => { typingIn = el }
    el.onblur = () => {
      typingIn = null
      if (keyed === el) { keyed = null; commit(el) } else if (S.car) paintDates(S.car)
    }
  }
}
