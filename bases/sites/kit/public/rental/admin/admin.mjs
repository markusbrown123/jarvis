/**
 * The rental company's staff dashboard: reservations to confirm or decline, analytics, the fleet
 * (prices, specs, photos, 3D models, blocked dates) and the site's branding and pricing rules.
 * The staff key lives in sessionStorage for this tab only; every call sends it to /api/rental-admin.
 */
const $ = (s, el = document) => el.querySelector(s)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const A = { c: sessionStorage.getItem('rental.c') ?? new URLSearchParams(location.search).get('c') ?? 'demo', key: sessionStorage.getItem('rental.key') ?? '', data: null, tab: 'bookings', filter: 'open' }

async function call(body, method = 'POST') {
  const opts = { method, headers: { authorization: `Bearer ${A.key}` } }
  let url = '/api/rental-admin'
  if (method === 'GET') url += `?${new URLSearchParams({ c: A.c, ...body })}`
  else {
    opts.headers['content-type'] = 'application/json'
    opts.body = JSON.stringify({ c: A.c, ...body })
  }
  const r = await fetch(url, opts)
  const out = await r.json().catch(() => ({}))
  if (r.status === 401) signOut('That staff key was not accepted.')
  if (!r.ok) throw Object.assign(new Error(out.error ?? `Error ${r.status}`), { body: out })
  return out
}
let toastTimer = 0
function toast(msg, bad = false) {
  const t = $('#a-toast')
  t.textContent = msg
  t.className = `a-toast${bad ? ' bad' : ''}`
  t.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (t.hidden = true), 3200)
}
const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: A.data?.company.currency ?? 'USD', maximumFractionDigits: 0 }).format(n ?? 0)
const when = (iso) => new Date(iso).toLocaleString('en-US', { timeZone: A.data?.company.timezone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/* ------------------------------------------------------------------ sign in */

$('#a-c').value = A.c
$('#a-login').addEventListener('submit', async (e) => {
  e.preventDefault()
  A.c = $('#a-c').value.trim()
  A.key = $('#a-key').value
  $('#a-login-err').textContent = ''
  try {
    await load()
    sessionStorage.setItem('rental.c', A.c)
    sessionStorage.setItem('rental.key', A.key)
  } catch (x) {
    $('#a-login-err').textContent = x.message
  }
})
function signOut(msg) {
  sessionStorage.removeItem('rental.key')
  A.key = ''
  A.data = null
  $('#a-login').hidden = false
  $('#a-tabs').hidden = $('#a-out').hidden = true
  document.querySelectorAll('main > section').forEach((s) => (s.hidden = true))
  $('#a-login-err').textContent = msg ?? ''
}
$('#a-out').onclick = () => signOut()

async function load() {
  A.data = await call({ action: 'overview' }, 'GET')
  $('#a-login').hidden = true
  $('#a-tabs').hidden = $('#a-out').hidden = false
  $('#a-name').textContent = `${A.data.company.brand.name} · dashboard`
  $('#a-site').href = `/rental/?c=${encodeURIComponent(A.c)}`
  show(A.tab)
}
document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => show(b.dataset.tab)))
function show(tab) {
  A.tab = tab
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)))
  document.querySelectorAll('main > section').forEach((s) => (s.hidden = s.id !== `tab-${tab}`))
  ;({ bookings, analytics, fleet, settings })[tab]()
}
const demoNote = () => (A.data.company.demo ? '<p class="a-demo">Demonstration company: the fleet, prices and any requests here are sample data.</p>' : '')

/* ------------------------------------------------------------------ reservations */

const MOVES = {
  requested: [['confirmed', 'Confirm'], ['declined', 'Decline'], ['cancelled', 'Cancel']],
  awaiting_deposit: [['deposit_paid', 'Mark paid'], ['cancelled', 'Cancel']],
  deposit_paid: [['confirmed', 'Confirm'], ['declined', 'Decline'], ['cancelled', 'Cancel']],
  confirmed: [['cancelled', 'Cancel']],
  expired: [['confirmed', 'Confirm anyway'], ['declined', 'Decline']],
}
const OPEN = new Set(['requested', 'awaiting_deposit', 'deposit_paid'])
const badge = (r) => `<span class="badge ${r.status === 'confirmed' ? 'ok' : OPEN.has(r.status) ? 'pending' : 'off'}">${esc(r.label)}</span>`

function bookings() {
  const el = $('#tab-bookings')
  const all = A.data.reservations
  const list = A.filter === 'open' ? all.filter((r) => OPEN.has(r.status)) : A.filter === 'confirmed' ? all.filter((r) => r.status === 'confirmed') : all
  el.innerHTML = `${demoNote()}<div class="a-bar"><h2>Reservations</h2><div class="a-tabs">
    ${[['open', `Waiting (${all.filter((r) => OPEN.has(r.status)).length})`], ['confirmed', 'Confirmed'], ['all', `All (${all.length})`]]
      .map(([k, l]) => `<button type="button" data-filter="${k}" aria-pressed="${A.filter === k}">${l}</button>`).join('')}
    <button type="button" data-reload>Refresh</button></div></div>
    ${list.length ? `<table class="a-t"><thead><tr><th>Reference</th><th>Car and dates</th><th>Customer</th><th>Handover</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map((r) => `<tr><td>${esc(r.ref)}<small>${new Date(r.created).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></td>
      <td>${esc(r.carName)}<small>${when(r.from)} → ${when(r.to)} · ${r.quote?.days} day${r.quote?.days > 1 ? 's' : ''}</small></td>
      <td>${esc(r.customer.name)}<small><a href="tel:${esc(r.customer.phone)}">${esc(r.customer.phone)}</a> · <a href="mailto:${esc(r.customer.email)}">${esc(r.customer.email)}</a>${r.customer.age ? ` · age ${esc(r.customer.age)}` : ''}</small>${r.notes ? `<small>“${esc(r.notes)}”</small>` : ''}</td>
      <td>${esc(r.delivery ?? '')}${r.address ? `<small>${esc(r.address)}</small>` : ''}${r.extras?.length ? `<small>Extras: ${esc(r.extras.join(', '))}</small>` : ''}</td>
      <td>${money(r.quote?.total)}<small>Deposit hold ${money(r.quote?.securityDeposit)}</small></td>
      <td>${badge(r)}</td>
      <td><div class="acts">${(MOVES[r.status] ?? []).map(([to, l]) => `<button type="button" class="${to === 'confirmed' ? 'solid' : ''}" data-move="${to}" data-ref="${esc(r.ref)}">${l}</button>`).join('')}</div></td></tr>`).join('')}
    </tbody></table>` : '<p class="note">Nothing here.</p>'}`
}
document.addEventListener('click', async (e) => {
  const f = e.target.closest('[data-filter]')
  if (f) {
    A.filter = f.dataset.filter
    return bookings()
  }
  if (e.target.closest('[data-reload]')) return load().then(() => toast('Up to date'))
  const m = e.target.closest('[data-move]')
  if (!m) return
  const to = m.dataset.move
  if (['declined', 'cancelled'].includes(to) && !confirm(`${to === 'declined' ? 'Decline' : 'Cancel'} ${m.dataset.ref}? The car's dates are freed.`)) return
  m.disabled = true
  try {
    const r = await call({ action: 'status', ref: m.dataset.ref, status: to })
    toast(`${r.ref}: ${r.label}. Tell the customer by phone or email; the site does not email them.`)
    await load()
  } catch (x) {
    toast(x.message, true)
    m.disabled = false
  }
})

/* ------------------------------------------------------------------ analytics */

function analytics() {
  const a = A.data.analytics
  const max = Math.max(1, ...a.cars.map((c) => c.bookedDays))
  $('#tab-analytics').innerHTML = `${demoNote()}<div class="a-bar"><h2>Last ${a.windowDays} days</h2></div>
    <div class="tiles"><div><b>${a.requests}</b><span>Requests</span></div><div><b>${a.pending}</b><span>Waiting for you</span></div>
    <div><b>${a.confirmed}</b><span>Confirmed</span></div><div><b>${Math.round(a.conversion * 100)}%</b><span>Request → confirmed</span></div>
    <div><b>${money(a.revenue)}</b><span>Confirmed revenue</span></div></div>
    <h3 style="font:400 1.2rem var(--display)">Booked days by car</h3>
    ${a.cars.map((c) => `<div class="barrow"><span>${esc(c.name)}</span><i style="width:${(c.bookedDays / max) * 100}%"></i><span>${c.bookedDays} d · ${money(c.revenue)}</span></div>`).join('')}`
}

/* ------------------------------------------------------------------ fleet */

const FIELDS = [
  ['make', 'Make'], ['model', 'Model'], ['year', 'Year', 'number'], ['daily', 'Daily rate', 'number'], ['weekly', 'Weekly rate', 'number'],
  ['hp', 'Horsepower', 'number'], ['transmission', 'Transmission'], ['seats', 'Seats', 'number'], ['color', 'Colour'], ['colorHex', 'Colour (for the cover)', 'color'],
  ['mileagePerDay', 'Miles included a day', 'number'], ['deposit', 'Security deposit', 'number'], ['minAge', 'Minimum age', 'number'], ['minDays', 'Minimum days', 'number'],
  ['bay', 'Parking bay', 'number'], ['id', 'Id (in links)'],
]
let draft = null
const hex6 = (h) => (/^#[0-9a-f]{3}$/i.test(h ?? '') ? `#${[...h.slice(1)].map((x) => x + x).join('')}` : /^#[0-9a-f]{6}$/i.test(h ?? '') ? h : '#333333')
function fleet() {
  draft ??= structuredClone(A.data.company.fleet)
  const el = $('#tab-fleet')
  el.innerHTML = `${demoNote()}<div class="a-bar"><h2>Fleet (${draft.length})</h2><div style="display:flex;gap:.5rem">
    <button type="button" data-add>Add a car</button><button type="button" data-discard>Discard changes</button><button type="button" class="solid" data-save-fleet>Save fleet</button></div></div>
    ${draft.map((v, i) => `<details class="veh" data-i="${i}"><summary><b>${esc(v.make)} ${esc(v.model)}</b><span>${money(v.daily)}/day · bay ${esc(v.bay ?? i + 1)} · ${v.model3d ? '3D model' : 'no 3D model (shown under cover)'} · ${(v.photos ?? []).length} photos${v.interior360 ? ' · 360 interior' : ''}${v.hidden ? ' · hidden' : ''}</span></summary>
      <div class="grid">${FIELDS.map(([k, l, t]) => `<div><label class="f" for="v${i}-${k}">${l}</label><input id="v${i}-${k}" data-k="${k}" ${t ? `type="${t}"` : ''} value="${esc(t === 'color' ? hex6(v[k]) : v[k] ?? '')}"></div>`).join('')}
      <div class="wide"><label class="f" for="v${i}-description">Description</label><textarea id="v${i}-description" data-k="description" rows="2">${esc(v.description ?? '')}</textarea></div>
      <div class="wide"><label class="f" for="v${i}-model3d">3D model (GLB)</label><input id="v${i}-model3d" data-k="model3d" value="${esc(v.model3d ?? '')}" placeholder="Upload a .glb or leave empty for the cover"></div>
      <div class="wide"><label class="f" for="v${i}-interior360">Interior 360° photo (equirectangular, 2:1, taken from the driver's seat)</label><input id="v${i}-interior360" data-k="interior360" value="${esc(v.interior360 ?? '')}" placeholder="Upload a 360 photo, or leave empty"></div>
      <div class="wide"><label class="f" for="v${i}-photos">Photos (one address per line; the first is the cover photo on phones)</label><textarea id="v${i}-photos" data-k="photos" rows="3">${esc((v.photos ?? []).join('\n'))}</textarea>
        <div class="thumbs">${(v.photos ?? []).map((p) => `<img src="${esc(p)}" alt="">`).join('')}</div></div>
      <div class="wide"><label class="f" for="v${i}-blocks">Unavailable dates (one range a line: 2026-12-20 to 2026-12-27; service, private use)</label><textarea id="v${i}-blocks" data-k="blocks" rows="2">${esc((v.blocks ?? []).map((b) => `${b.from.slice(0, 10)} to ${b.to.slice(0, 10)}`).join('\n'))}</textarea></div>
      <div class="wide ups"><label class="up">Upload photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-up="photo"></label>
        <label class="up">Upload 3D model (.glb)<input type="file" accept=".glb,model/gltf-binary" data-up="glb"></label>
        <label class="up">Upload interior 360<input type="file" accept="image/jpeg,image/webp" data-up="pano"></label>
        <label class="opt" style="margin:0"><input type="checkbox" data-k="hidden" ${v.hidden ? 'checked' : ''}><span>Hide from the site</span></label>
        <button type="button" data-remove="${i}" style="margin-left:auto">Remove car</button></div></div></details>`).join('')}`
}
const NUM = new Set(FIELDS.filter((f) => f[2] === 'number').map((f) => f[0]))
document.addEventListener('input', (e) => {
  const box = e.target.closest('.veh')
  const k = e.target.dataset.k
  if (!box || !k) return
  const v = draft[+box.dataset.i]
  const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value
  if (k === 'photos') v.photos = val.split('\n').map((s) => s.trim()).filter(Boolean)
  else if (k === 'blocks') {
    v.blocks = val.split('\n').map((l) => l.match(/(\d{4}-\d{2}-\d{2})\D+(\d{4}-\d{2}-\d{2})/)).filter(Boolean)
      .map((m) => ({ from: `${m[1]}T00:00:00Z`, to: `${m[2]}T23:59:00Z`, note: 'blocked' }))
  } else if (k === 'model3d') v.model3d = val.trim() || null
  else if (k === 'interior360') v.interior360 = val.trim() || null
  else if (NUM.has(k)) v[k] = val === '' ? null : +val
  else v[k] = val
})
const toB64 = (file) => new Promise((ok, no) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).split(',')[1])
  r.onerror = () => no(r.error)
  r.readAsDataURL(file)
})
document.addEventListener('change', async (e) => {
  const kind = e.target.dataset.up
  if (!kind) return
  const box = e.target.closest('.veh')
  const target = box ? draft[+box.dataset.i] : null
  for (const file of e.target.files) {
    toast(`Uploading ${file.name}…`)
    try {
      const r = await call({ action: 'upload', name: file.name, data: await toB64(file) })
      if (kind === 'photo') target.photos = [...(target.photos ?? []), r.url]
      if (kind === 'glb') target.model3d = r.url
      if (kind === 'pano') target.interior360 = r.url
      if (kind === 'logo') {
        $('#s-logo').value = r.url
      }
      toast(`${file.name} uploaded. Save to publish it.`)
    } catch (x) {
      toast(`${file.name}: ${x.message}`, true)
    }
  }
  if (box) {
    const open = +box.dataset.i
    fleet()
    $(`.veh[data-i="${open}"]`).open = true
  }
})
document.addEventListener('click', async (e) => {
  if (e.target.closest('[data-add]')) {
    draft.push({ id: `car-${draft.length + 1}`, make: 'Make', model: 'Model', daily: 500, bay: draft.length + 1, model3d: null, photos: [] })
    fleet()
    document.querySelector('.veh:last-of-type').open = true
  }
  if (e.target.closest('[data-discard]')) {
    draft = null
    fleet()
  }
  const rm = e.target.closest('[data-remove]')
  if (rm && confirm('Remove this car from the fleet? (Saved only when you press Save fleet.)')) {
    draft.splice(+rm.dataset.remove, 1)
    fleet()
  }
  if (e.target.closest('[data-save-fleet]')) {
    try {
      await call({ action: 'fleet', fleet: draft })
      draft = null
      await load()
      toast('Fleet saved: the site shows it now.')
    } catch (x) {
      toast(`${x.message} ${(x.body?.errors ?? []).join('; ')}`, true)
    }
  }
})

/* ------------------------------------------------------------------ branding and pricing */

const JSON_KEYS = [['delivery', 'Pickup and delivery options'], ['protection', 'Protection packages'], ['extras', 'Extras'], ['discounts', 'Multi-day discounts'],
  ['packages', 'Packages (weekend)'], ['fees', 'Other fees'], ['policies', 'Policies'], ['services', 'Services'], ['faq', 'Questions'], ['reviews', 'Reviews'], ['locations', 'Locations']]
function settings() {
  const c = A.data.company
  const b = c.brand
  const col = (k, l) => `<div><label class="f" for="s-c-${k}">${l}</label><div class="swatch"><input type="color" id="s-c-${k}" data-color="${k}" value="${/^#[0-9a-f]{6}$/i.test(b.colors[k]) ? b.colors[k] : '#000000'}"><code>${esc(b.colors[k])}</code></div></div>`
  $('#tab-settings').innerHTML = `${demoNote()}<div class="a-bar"><h2>Branding and pricing</h2><div style="display:flex;gap:.5rem">
    <button type="button" data-reset>Reset to the original</button><button type="button" class="solid" data-save-settings>Save</button></div></div>
    <div class="set">
      <div class="a-card"><h3>Brand</h3>
        ${[['name', 'Company name'], ['mark', 'Wordmark'], ['tagline', 'Tagline'], ['headline', 'Headline'], ['sub', 'Sub-headline']].map(([k, l]) => `<label class="f" for="s-${k}">${l}</label><input id="s-${k}" data-brand="${k}" value="${esc(b[k] ?? '')}">`).join('')}
        <label class="f" for="s-logo">Logo (instead of the wordmark)</label><input id="s-logo" data-brand="logo" value="${esc(b.logo ?? '')}">
        <label class="up" style="margin-top:.5rem">Upload logo<input type="file" accept="image/png,image/webp,image/jpeg" data-up="logo"></label></div>
      <div class="a-card"><h3>Colours and type</h3><div class="row2">${col('bg', 'Background')}${col('accent', 'Accent')}${col('ink', 'Text')}${col('muted', 'Quiet text')}</div>
        <label class="f" for="s-fd">Display font (CSS)</label><input id="s-fd" data-font="display" value="${esc(b.fonts?.display ?? '')}">
        <label class="f" for="s-fb">Body font (CSS)</label><input id="s-fb" data-font="body" value="${esc(b.fonts?.body ?? '')}"></div>
      <div class="a-card"><h3>Contact and notices</h3>
        ${[['phone', 'Phone'], ['whatsapp', 'WhatsApp number'], ['email', 'Email'], ['hours', 'Hours']].map(([k, l]) => `<label class="f" for="s-ct-${k}">${l}</label><input id="s-ct-${k}" data-contact="${k}" value="${esc(c.contact?.[k] ?? '')}">`).join('')}
        <label class="f" for="s-notify">Send new requests to (email)</label><input id="s-notify" data-top="notifyEmail" type="email" value="${esc(c.notifyEmail ?? '')}">
        <label class="f" for="s-area">Service area</label><textarea id="s-area" data-top="serviceArea" rows="2">${esc(c.serviceArea ?? '')}</textarea></div>
      <div class="a-card"><h3>Booking and payment</h3>
        <label class="f" for="s-mode">Reservation</label><select id="s-mode" data-pay="mode"><option value="request" ${c.payments?.mode === 'request' ? 'selected' : ''}>Request, staff confirm (no payment online)</option><option value="deposit" ${c.payments?.mode === 'deposit' ? 'selected' : ''}>Reservation fee by card (Stripe), then staff confirm</option></select>
        <label class="f" for="s-fee">Reservation fee</label><input id="s-fee" data-pay="reservationFee" type="number" value="${esc(c.payments?.reservationFee ?? 0)}">
        <p class="note">Card payments need the company's Stripe key set on the server; until then requests go through without payment.</p>
        <div class="row2"><div><label class="f" for="s-tax">Tax %</label><input id="s-tax" data-top="taxRate" type="number" step="0.01" value="${esc(c.taxRate ?? 0)}"></div>
        <div><label class="f" for="s-lead">Book from (hours ahead)</label><input id="s-lead" data-booking="minLeadHours" type="number" value="${esc(c.booking?.minLeadHours ?? 0)}"></div>
        <div><label class="f" for="s-max">Longest online booking (days)</label><input id="s-max" data-booking="maxDays" type="number" value="${esc(c.booking?.maxDays ?? 30)}"></div>
        <div><label class="f" for="s-hold">Hold a request for (hours)</label><input id="s-hold" data-booking="requestHoldHours" type="number" value="${esc(c.booking?.requestHoldHours ?? 48)}"></div>
        <div><label class="f" for="s-turn">Turnaround between rentals (hours)</label><input id="s-turn" data-booking="turnaroundHours" type="number" value="${esc(c.booking?.turnaroundHours ?? 0)}"></div></div></div>
      ${JSON_KEYS.map(([k, l]) => `<div class="a-card"><h3>${l}</h3><p class="note">Edited as data; it is checked when you save.</p><textarea data-json="${k}" aria-label="${l}" spellcheck="false">${esc(JSON.stringify(c[k] ?? null, null, 2))}</textarea></div>`).join('')}
    </div>`
}
document.addEventListener('click', async (e) => {
  if (e.target.closest('[data-reset]')) {
    if (!confirm('Drop every change made in this dashboard (branding, prices, fleet) and go back to the original setup?')) return
    await call({ action: 'reset' })
    draft = null
    await load()
    return toast('Back to the original setup.')
  }
  if (!e.target.closest('[data-save-settings]')) return
  const c = A.data.company
  const patch = { brand: structuredClone(c.brand), contact: { ...c.contact }, payments: { ...c.payments }, booking: { ...c.booking } }
  const el = $('#tab-settings')
  el.querySelectorAll('[data-brand]').forEach((i) => (patch.brand[i.dataset.brand] = i.value.trim() || (i.dataset.brand === 'logo' ? null : '')))
  el.querySelectorAll('[data-color]').forEach((i) => (patch.brand.colors[i.dataset.color] = i.value))
  el.querySelectorAll('[data-font]').forEach((i) => (patch.brand.fonts = { ...patch.brand.fonts, [i.dataset.font]: i.value }))
  el.querySelectorAll('[data-contact]').forEach((i) => (patch.contact[i.dataset.contact] = i.value.trim()))
  el.querySelectorAll('[data-pay]').forEach((i) => (patch.payments[i.dataset.pay] = i.type === 'number' ? +i.value : i.value))
  el.querySelectorAll('[data-booking]').forEach((i) => (patch.booking[i.dataset.booking] = +i.value))
  el.querySelectorAll('[data-top]').forEach((i) => (patch[i.dataset.top] = i.type === 'number' ? +i.value : i.value.trim()))
  for (const t of el.querySelectorAll('[data-json]')) {
    try {
      patch[t.dataset.json] = JSON.parse(t.value)
    } catch {
      t.focus()
      return toast(`${t.getAttribute('aria-label')}: that isn't valid data (check commas and quotes).`, true)
    }
  }
  try {
    await call({ action: 'settings', patch })
    await load()
    toast('Saved: the site shows it now.')
  } catch (x) {
    toast(x.message, true)
  }
})

if (A.key) load().catch(() => signOut())
