/**
 * Everything on the page that is not the 3D lot: the car panel, the dialogs (reserve, details,
 * contact, info, fleet list), the reservation steps and the photo mode for phones without 3D.
 * Prices always come from the server (action=quote); this file only shows them.
 */
export const $ = (s, el = document) => el.querySelector(s)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export const S = { company: null, cid: 'demo', car: null, onSelect: () => {} }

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

/* ------------------------------------------------------------------ brand */

export function applyBrand(c) {
  const b = c.brand ?? {}
  const root = document.documentElement.style
  for (const [k, v] of Object.entries(b.colors ?? {})) root.setProperty(`--${k}`, v)
  if (b.fonts?.display) root.setProperty('--display', b.fonts.display)
  if (b.fonts?.body) root.setProperty('--body', b.fonts.body)
  document.title = `${b.name} | ${b.tagline ?? 'Car rental'}`
  const mark = $('#mark')
  mark.innerHTML = b.logo ? `<img src="${esc(b.logo)}" alt="${esc(b.name)}" height="28">` : esc(b.mark ?? b.name)
  $('#hero-eyebrow').textContent = b.tagline ?? ''
  $('#hero-title').textContent = b.headline ?? b.name
  $('#hero-sub').textContent = b.sub ?? ''
  const call = $('#call-top')
  call.href = `tel:${(c.contact?.phone ?? '').replace(/[^\d+]/g, '')}`
  $('#demo-badge').hidden = !c.demo
}

/* ------------------------------------------------------------------ the car panel */

const busyCache = new Map()
async function busy(car) {
  if (!busyCache.has(car.id)) busyCache.set(car.id, api.get('busy', { car: car.id }).then((x) => x.busy).catch(() => null))
  return busyCache.get(car.id)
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
  if (!changed && !panel.hidden) return
  panel.hidden = false
  panel.classList.remove('swap')
  void panel.offsetWidth
  $('#p-make').textContent = car.make
  $('#p-model').textContent = car.model
  $('#p-meta').textContent = [car.year, car.color, car.model3d ? null : '3D model pending: shown under cover'].filter(Boolean).join(' · ')
  $('#p-daily').textContent = money(car.daily)
  $('#p-weekly').textContent = car.weekly ? money(car.weekly) : 'On request'
  const pol = S.company.policies ?? {}
  const spec = [
    ['Power', car.hp ? `${car.hp} hp` : null], ['Transmission', car.transmission], ['Seats', car.seats], ['Colour', car.color],
    ['Mileage', car.mileagePerDay ? `${car.mileagePerDay} mi / day included` : null], ['Deposit', money(car.deposit ?? pol.deposit ?? 0)],
    ['Minimum age', car.minAge ?? pol.minAge], ['Minimum rental', car.minDays ? `${car.minDays} days` : '1 day'],
  ].filter(([, v]) => v != null && v !== '')
  $('#p-specs').innerHTML = spec.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')
  $('#p-desc').textContent = car.description ?? ''
  const av = $('#p-avail')
  av.className = 'p-avail'
  av.textContent = 'Checking availability…'
  busy(car).then((ranges) => {
    if (S.car !== car) return
    if (!ranges) return (av.textContent = 'Availability: ask us')
    const soon = Date.now() + (S.company.booking?.minLeadHours ?? 0) * 3.6e6
    const now = ranges.find((r) => Date.parse(r.from) <= soon + 2 * 86400e3 && Date.parse(r.to) > soon)
    if (!now) {
      av.classList.add('ok')
      av.textContent = ranges.length ? `Available now · booked ${fmtDay(ranges[0].from)}–${fmtDay(ranges[0].to)}` : 'Available now'
    } else {
      av.classList.add('busy')
      av.textContent = `Booked until ${fmtDay(now.to)}`
    }
  })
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
  const d = dlg('details')
  d.innerHTML = `${head(carName(car), 'd-title')}<div class="sh-body">
    <p class="p-make" style="margin-bottom:.8rem">${esc(car.year)} · ${esc(car.color ?? '')}</p>
    ${photos.length ? `<div class="photos">${photos.map((p) => `<img src="${esc(p)}" alt="${esc(carName(car))}" loading="lazy">`).join('')}</div>`
      : `<img src="/rental/posters/${esc(car.id)}.jpg" alt="${esc(carName(car))}" style="width:100%;display:block" onerror="this.remove()">
         <p class="empty-photos">Interior and detail photos: the company adds them from its dashboard.</p>`}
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
  d.showModal()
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

export function fleetList() {
  const d = dlg('fleet-list')
  d.innerHTML = `${head('The fleet', 'f-title')}<div class="sh-body"><ul class="fleet-list">${S.company.fleet
    .map((v) => `<li><button type="button" data-car="${esc(v.id)}">${esc(carName(v))}<span>${money(v.daily)} / day</span></button></li>`).join('')}</ul></div>`
  d.showModal()
}

export function info(section) {
  const c = S.company
  const pol = c.policies ?? {}
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n)
  const d = dlg('info')
  d.innerHTML = `${head(c.brand.name, 'i-title')}<div class="sh-body info">
    <nav class="row2" style="grid-template-columns:repeat(3,1fr);margin-bottom:.4rem">
      <button type="button" data-open="fleet-list">Fleet</button><button type="button" data-reserve="">Reserve</button><button type="button" data-contact>Contact</button>
    </nav>
    <h2 class="sec" id="sec-services">Services</h2>
    <div class="info-grid">${(c.services ?? []).map((s) => `<div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>`).join('')}</div>
    <h2 class="sec">Delivery and service area</h2>
    <p>${esc(c.serviceArea ?? '')}</p>
    <table class="lines">${(c.delivery ?? []).map((x) => `<tr><td>${esc(x.label)}</td><td>${x.fee ? `${money(x.fee)}${x.returnFee ? ` + ${money(x.returnFee)} collection` : ''}` : 'Free'}</td></tr>`).join('')}</table>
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

export function reserve(car = S.car ?? S.company.fleet[0]) {
  const c = S.company
  const bk = c.booking ?? {}
  const times = []
  const [oh, om] = (bk.times?.open ?? '08:00').split(':').map(Number)
  const [ch, cm] = (bk.times?.close ?? '21:00').split(':').map(Number)
  for (let m = oh * 60 + om; m <= ch * 60 + cm; m += bk.times?.stepMinutes ?? 30) times.push(`${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  const label = (t) => { const [h, m] = t.split(':').map(Number); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }
  const first = localDate(Date.now() + ((bk.minLeadHours ?? 0) + 24) * 3.6e6)
  const addDays = (d, n) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) }
  const st = {
    step: 0, car: car.id, fromD: first, fromT: '10:00', toD: addDays(first, Math.max(3, car.minDays ?? 1)), toT: '10:00',
    delivery: 'pickup', address: '', protection: c.protection?.[0]?.id ?? null, extras: [], quote: null, error: '',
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
      if (dl?.needsAddress && !st.address.trim()) {        // say it here rather than ask the server
        st.quote = null
        st.error = `Add the ${dl.addressLabel ?? 'delivery address'}.`
        return paintFoot()
      }
      try {
        const q = await api.post({ action: 'quote', ...body() })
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
    $('[data-total]', f).innerHTML = st.quote ? `<span class="note">Estimated total</span><br><b style="font:400 1.3rem var(--display)">${money(st.quote.total)}</b>` : `<span class="err" style="margin:0">${esc(st.error)}</span>`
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
        ${c.delivery.map((x) => `<label class="opt"><input type="radio" name="delivery" value="${esc(x.id)}" ${x.id === st.delivery ? 'checked' : ''}><span><b>${esc(x.label)}</b></span><span class="amt">${x.fee ? `${money(x.fee + (x.returnFee ?? 0))}` : 'Free'}</span></label>`).join('')}</fieldset>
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
      <table class="lines">${q.lines.map((l) => `<tr><td>${esc(l.label)}</td><td>${money(l.amount)}</td></tr>`).join('')}
      <tr><td>Tax (${q.taxRate}%)</td><td>${money(q.tax)}</td></tr><tr class="total"><td>Estimated total</td><td>${money(q.total)}</td></tr></table>
      <p class="note">Security deposit: ${money(q.securityDeposit)}, held on your card at handover and released after the return. ${q.mileage ? `${q.mileage} miles included.` : ''}</p>
      <div class="status-card pending"><b>Nothing is charged now</b><p style="margin:.4rem 0 0">This sends a reservation <em>request</em>. The car is held for you while the team checks your documents; it is confirmed only when they call or email you.</p></div>`
      : `<p class="err">${esc(st.error || 'Working out the price…')}</p>`
  }

  const paint = () => {
    d.innerHTML = `${head('Reserve', 'r-title')}<form class="sh-body" id="r-form" novalidate>
      <ol class="steps" aria-label="Step ${st.step + 1} of 4: ${STEPS[st.step]}">${STEPS.map((_, i) => `<li class="${i <= st.step ? 'on' : ''}"></li>`).join('')}</ol>
      <p class="p-make" style="margin:0 0 .2rem">Step ${st.step + 1} of 4</p><h3 style="font:400 1.3rem var(--display);margin:0">${STEPS[st.step]}</h3>
      ${stepHtml()}<p class="err" id="r-err" role="alert"></p></form>
      <div class="sh-foot"><div data-total></div><div style="display:flex;gap:.5rem">
      ${st.step ? '<button type="button" data-back>Back</button>' : ''}<button type="button" class="solid" data-next>${st.step === 3 ? 'Send request' : 'Continue'}</button></div></div>`
    paintFoot()
    if (st.step === 0) showBusy()
  }

  const showBusy = async () => {
    const v = c.fleet.find((x) => x.id === st.car)
    const ranges = await busy(v)
    const el = $('#r-busy', d)
    if (el && ranges?.length) el.textContent = `Already booked: ${ranges.slice(0, 4).map((r) => `${fmtDay(r.from)}–${fmtDay(r.to)}`).join(', ')}`
  }

  const read = () => {
    const f = $('#r-form', d)
    if (!f) return
    const g = (n) => f.elements[n]
    if (st.step === 0) {
      st.car = g('car').value; st.fromD = g('fromD').value; st.fromT = g('fromT').value; st.toD = g('toD').value; st.toT = g('toT').value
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
    }
    if (e.target.name === 'car') {
      showBusy()
      S.onSelect(st.car, { quiet: true })
    }
    if (st.step < 2) requote()
  }

  d.onclick = async (e) => {
    if (e.target.closest('[data-policies]')) {
      e.preventDefault()
      return info('policies')
    }
    if (e.target.closest('[data-back]')) {
      read()
      st.step--
      return paint()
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
        if (!a.available) err.textContent = `Those dates overlap a booking (${a.conflicts.map((x) => `${fmtDay(x.from)}–${fmtDay(x.to)}`).join(', ')}). Pick other dates or another car.`
        else if (!st.quote) err.textContent = st.error
        else { st.step = 1; paint() }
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
      return paint()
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
      return paint()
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
      st.quote = await api.post({ action: 'quote', ...body() })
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
      ${statusCard({ ...r, car: carName(v), from: r.quote.from, to: r.quote.to, total: r.quote.total })}
      <p>What happens next: the team checks the car, your licence and insurance, then calls or emails you to confirm. Until then this is a request and the car is held for you${c.booking?.requestHoldHours ? ` for up to ${c.booking.requestHoldHours} hours` : ''}.</p>
      <p class="note">Keep your reference to check where it stands (Info → Check a reservation).</p>
      ${r.demo ? '<p class="note">Demonstration site: no real company receives this request.</p>' : ''}
    </div><div class="sh-foot"><span></span><button type="button" class="solid" data-close>Done</button></div>`
    d.onclick = null
  }

  paint()
  requote()
  if (!d.open) d.showModal()
}

/* ------------------------------------------------------------------ photo mode */

export function lite(reason) {
  document.body.classList.add('lite-mode')
  $('#stage').hidden = true
  $('#loader').classList.add('done')
  $('.hint').hidden = true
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
      return select(t.dataset.car)
    }
    const o = t.dataset.open
    if (o === 'fleet-list') {
      document.querySelectorAll('dialog[open]').forEach((x) => x.close())
      return fleetList()
    }
    if (o === 'info') return info(t.dataset.section)
  })
  $('#btn-reserve').onclick = () => reserve(S.car)
  $('#btn-details').onclick = () => details(S.car)
  $('#btn-contact').onclick = () => contact(S.car)
  $('#sheet-grip').onclick = () => $('#panel').classList.toggle('open')
}
