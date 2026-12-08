// Shared booking engine for the sample forms. It owns validation, drafts,
// sending, retries and the saved confirmation; each site draws its own screens
// from these events on the form:
//   svc:live   the local service answered (show the scheduling parts)
//   svc:slots  detail.slots: open times (site renders radios named "slot")
//   svc:done   detail { view, link, restored }: the saved request, as the server returned it
//   svc:reset  the customer starts a new request
// Opened from disk (no service) the form only confirms on the page, sending nothing.
document.querySelectorAll('form[data-demo]').forEach((form) => {
  const status = form.querySelector('.status')
  const note = form.querySelector('.sample-note')
  const btn = form.querySelector('button[type=submit]')
  const biz = form.dataset.biz
  const store = (() => { try { return sessionStorage } catch { return null } })()
  const KEY_DRAFT = `draft-${biz}`, KEY_DONE = `done-${biz}`
  const svc = form.svc = { live: false }
  const fire = (name, detail) => form.dispatchEvent(new CustomEvent(name, { detail }))
  const newNonce = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now())
  let nonce = newNonce()

  /* ---- validation ---- */
  const msg = (el) => {
    if (el.validity.valueMissing) return `Please ${el.type === 'radio' ? 'choose' : 'add'} ${el.dataset.label || 'this'}.`
    if (el.validity.patternMismatch && el.name === 'zip') return 'Please enter a 5-digit ZIP code.'
    return el.validationMessage
  }
  const holder = (el) => (el.type === 'radio' ? el.closest('fieldset') : el)
  const errOf = (el) => document.getElementById(holder(el).getAttribute('aria-describedby'))
  const setErr = (el, text) => {
    const h = holder(el); h.setAttribute('aria-invalid', String(!!text))
    const e = errOf(el); if (e) e.textContent = text || ''
  }
  const check = (el) => {
    if (el.name === 'contact') el.setCustomValidity(el.value && !/@.+\./.test(el.value) && el.value.replace(/\D/g, '').length < 10 ? 'Please enter a phone number or an email address.' : '')
    const bad = !el.checkValidity()
    setErr(el, bad ? msg(el) : '')
    return !bad
  }
  const required = () => {
    const seen = new Set()
    return [...form.querySelectorAll('[required]')].filter((el) => !el.closest('[hidden]') && !(el.type === 'radio' && seen.has(el.name)) && seen.add(el.name))
  }
  form.addEventListener('focusout', (e) => { const el = e.target; if (el.required && el.value && el.type !== 'radio') check(el) })
  form.addEventListener('change', (e) => { if (e.target.type === 'radio' && e.target.required) check(e.target) })
  const slotGroup = () => form.querySelector('[data-slot-group]')
  const mode = () => (form.elements.mode && form.elements.mode.value) || 'callback'
  const checkSlot = () => {
    const g = slotGroup(); if (!g || !svc.live || mode() !== 'slot') { if (g) setSlotErr(''); return true }
    const ok = !!form.querySelector('input[name=slot]:checked')
    setSlotErr(ok ? '' : 'Pick a time, or choose a callback instead.')
    return ok
  }
  const setSlotErr = (t) => { const g = slotGroup(); if (!g) return; g.setAttribute('aria-invalid', String(!!t)); const e = document.getElementById(g.getAttribute('aria-describedby')); if (e) e.textContent = t }

  /* ---- drafts: entries survive back, reloads and errors ---- */
  const saveDraft = () => { if (!store) return; const d = {}; for (const el of form.elements) if (el.name && el.name !== 'slot' && el.name !== 'day' && (el.type !== 'radio' || el.checked)) d[el.name] = el.value; store.setItem(KEY_DRAFT, JSON.stringify(d)) }
  const restoreDraft = () => {
    const d = store && JSON.parse(store.getItem(KEY_DRAFT) || 'null'); if (!d) return
    for (const [k, v] of Object.entries(d)) {
      const els = form.querySelectorAll(`[name="${k}"]`)
      els.forEach((el) => { if (el.type === 'radio') el.checked = el.value === v; else if (!el.value || el.tagName === 'SELECT') el.value = v })
    }
  }
  // the nonce changes only after a saved request or a reset: a resend after a lost reply, edited or not, stays one request
  form.addEventListener('input', saveDraft)
  form.addEventListener('change', (e) => { saveDraft(); if ((e.target.name === 'slot' || e.target.name === 'mode') && slotGroup() && slotGroup().getAttribute('aria-invalid') === 'true') checkSlot() })
  svc.saveDraft = saveDraft

  /* ---- service ---- */
  svc.loadSlots = () => fetch(`/api/slots?biz=${biz}`, { cache: 'no-store' }).then((r) => r.json()).then((d) => { fire('svc:slots', { slots: d.slots || [] }); saveDraft() }).catch(() => fire('svc:slots', { slots: [], error: true }))
  svc.reset = () => { store && store.removeItem(KEY_DONE); nonce = newNonce(); fire('svc:reset'); status.hidden = true; if (svc.live) svc.loadSlots() }
  const done = (view, token, restored) => {
    const link = `/samples/status.html#t=${encodeURIComponent(token)}`
    if (!restored && store) { store.setItem(KEY_DONE, JSON.stringify({ token, view })); store.removeItem(KEY_DRAFT) }
    fire('svc:done', { view, link, restored })
  }
  restoreDraft()
  if (biz && location.protocol.startsWith('http')) {
    fetch('/api/health', { cache: 'no-store' }).then((r) => r.ok && r.json()).then(async (d) => {
      if (!d || !d.ok) return
      svc.live = true; form.dataset.live = ''
      form.querySelectorAll('[data-live-only]').forEach((el) => { el.hidden = false })
      if (note) note.textContent = 'Local demo: requests go to this business’s staff queue on this computer. Nothing is emailed or texted.'
      fire('svc:live')
      const saved = store && JSON.parse(store.getItem(KEY_DONE) || 'null')
      if (saved) { // came back to the page: show the confirmation, with its current status
        const r = await fetch('/api/status', { headers: { 'x-request-token': saved.token }, cache: 'no-store' }).catch(() => null)
        const view = r && r.ok ? await r.json() : null
        if (view && view.biz === biz) return done(view, saved.token, true) // only this business's own record
        store.removeItem(KEY_DONE)
      }
      svc.loadSlots()
    }).catch(() => {})
  }

  /* ---- send ---- */
  const show = (text) => { status.textContent = text; status.hidden = false }
  let sending = false
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (sending) return // a second tap while the first is in flight does nothing
    const bad = required().filter((el) => !check(el))
    const slotOk = checkSlot()
    if (bad.length || !slotOk) { status.hidden = true; (bad[0] || form.querySelector('[data-slot-group] input')).focus(); return }
    if (!svc.live) {
      const sel = form.querySelector('select:not([name=slot]), input[type=radio][required]:checked')
      const what = sel ? ` for “${sel.tagName === 'SELECT' ? sel.options[sel.selectedIndex].text : sel.value}”` : ''
      show(`Sample only: nothing was sent. On a live site, your request${what} goes straight to the office, and they call you back.`)
      return
    }
    const body = Object.fromEntries(new FormData(form)); body.biz = biz; body.nonce = nonce
    if (mode() !== 'slot') delete body.slot; else delete body.preference
    delete body.day; delete body.mode
    sending = true; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); const label = btn.innerHTML; btn.textContent = 'Sending…'
    try {
      const res = await fetch('/api/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const out = await res.json()
      if (res.ok) { status.hidden = true; done(out, out.token, false); nonce = newNonce() }
      else if (res.status === 409 && out.field === 'slot') {
        fire('svc:slots', { slots: out.slots || [], taken: true }); setSlotErr(out.error); status.hidden = true
        const first = form.querySelector('[data-slot-group] input'); if (first) first.focus()
      } else if (out.errors) {
        for (const [k, v] of Object.entries(out.errors)) { const el = form.elements[k]; if (el) setErr(el.length && !el.tagName ? el[0] : el, v) }
        const k = Object.keys(out.errors)[0]; const el = form.elements[k]; if (el) (el.length && !el.tagName ? el[0] : el).focus(); status.hidden = true
      } else show(`That didn’t go through: ${out.error || 'please try again, or call us.'} Your entries are still here.`)
    } catch {
      show('We couldn’t reach the office. Your entries are still here: try again, or call us.')
    } finally { sending = false; btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = label; if (document.activeElement === document.body && !form.hidden) btn.focus() }
  })
})
