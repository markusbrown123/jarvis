// Staff queue for one business. The staff key comes from the link (#key=…)
// once, is kept for this tab only, and is sent as a header, never in a URL.
(() => {
  const $ = (id) => document.getElementById(id)
  const biz = new URLSearchParams(location.search).get('biz')
  const fromLink = new URLSearchParams(location.hash.slice(1)).get('key')
  if (fromLink) { sessionStorage.setItem(`staff-${biz}`, fromLink); history.replaceState(null, '', location.pathname + location.search) }
  const key = sessionStorage.getItem(`staff-${biz}`)
  document.body.dataset.biz = biz || ''
  let filter = 'open', data = null, busy = false
  const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.includes('-') ? e.setAttribute(k, v) : (e[k] = v); e.append(...kids.filter((k) => k != null)); return e }
  const when = (ts) => new Date(ts).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })

  async function call(path, opts = {}) {
    const res = await fetch(path, { ...opts, headers: { 'x-staff-key': key || '', 'content-type': 'application/json' }, cache: 'no-store' })
    const out = await res.json(); if (!res.ok) throw new Error(out.error || 'Request failed.'); return out
  }
  function card(r) {
    const li = el('li', { className: 'svc-card' })
    li.dataset.id = r.id; li.dataset.status = r.status
    const badge = el('span', { className: 'badge', textContent: r.statusText }); badge.dataset.s = r.status
    const contact = /@/.test(r.contact) ? el('a', { href: `mailto:${r.contact}`, textContent: r.contact }) : el('a', { href: `tel:${r.contact.replace(/[^\d+]/g, '')}`, textContent: r.contact })
    const dl = el('dl')
    const row = (k, v) => dl.append(el('dt', { textContent: k }), el('dd', {}, v))
    row('Contact', contact)
    for (const [k, v] of r.rows) if (v) row(k, v)
    row('Sent', r.sent || when(r.createdAt))
    if (r.slot) row('Reserved', el('b', { textContent: r.slot.label }))
    const acts = el('div', { className: 'actions' })
    if (r.status === 'received') {
      const sel = el('select', { 'aria-label': `Time for ${r.name}` }, el('option', { value: '', textContent: 'Pick an open time…' }))
      for (const s of data.slots) sel.append(el('option', { value: s.start, textContent: s.label }))
      const b = el('button', { className: 'btn btn-main', type: 'button', textContent: 'Reserve time' })
      b.addEventListener('click', () => { if (!sel.value) { sel.focus(); return } act(r.id, 'reserve', sel.value) })
      acts.append(sel, b, button('Cancel request', () => act(r.id, 'cancel')))
    } else if (r.status === 'booked') {
      acts.append(button('Mark done', () => act(r.id, 'done'), 'btn-main'), button('Release time', () => act(r.id, 'release')), button('Cancel', () => act(r.id, 'cancel')))
    }
    li.append(el('h2', {}, el('span', { textContent: r.name }), badge), dl, acts)
    return li
  }
  const button = (t, fn, cls = 'btn-line') => { const b = el('button', { className: `btn ${cls}`, type: 'button', textContent: t }); b.addEventListener('click', fn); return b }
  async function act(id, action, slot) {
    busy = true
    try { await call(`/api/staff/action?biz=${biz}`, { method: 'POST', body: JSON.stringify({ id, action, slot }) }); await load() }
    catch (e) { showErr(e.message); await load() } finally { busy = false }
  }
  const showErr = (m) => { $('err').hidden = !m; $('err').textContent = m || '' }
  function render() {
    const list = data.requests.filter((r) => filter === 'all' || r.status === 'received' || r.status === 'booked')
    const open = data.requests.filter((r) => r.status === 'received').length
    const booked = data.requests.filter((r) => r.status === 'booked').length
    $('sum').textContent = `${open} waiting for a time · ${booked} booked`
    $('q').replaceChildren(...(list.length ? list.map(card) : [el('li', { className: 'svc-card muted', textContent: 'Nothing here yet.' })]))
  }
  async function load() {
    if (!key) { showErr('Open this page from the staff link the service printed when it started.'); $('sum').textContent = ''; return }
    try {
      data = await call(`/api/staff/queue?biz=${biz}`)
      $('biz-name').textContent = data.business; document.title = `Staff queue · ${data.business}`
      showErr(''); render()
    } catch (e) { showErr(e.message); $('sum').textContent = '' }
  }
  document.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.f; document.querySelectorAll('[data-f]').forEach((o) => o.setAttribute('aria-pressed', String(o === b))); if (data) render()
  }))
  load()
  setInterval(() => { if (!document.hidden && !busy && !document.activeElement?.closest('#q select')) load() }, 10000)
})()
