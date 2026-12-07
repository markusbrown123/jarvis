// Shared sample form: clear inline validation. Opened from disk it confirms
// without sending. Served by service/server.mjs it sends the request to that
// business's queue, offers its open times, and links to the request's status.
document.querySelectorAll('form[data-demo]').forEach((form) => {
  const status = form.querySelector('.status')
  const note = form.querySelector('.sample-note')
  const btn = form.querySelector('button[type=submit]')
  const slotField = form.querySelector('.slot-field')
  const slotSel = slotField && slotField.querySelector('select')
  const biz = form.dataset.biz
  let live = false

  const msg = (el) => {
    if (el.validity.valueMissing) return `Please add ${el.dataset.label || 'this'}.`
    if (el.validity.patternMismatch && el.name === 'zip') return 'Please enter a 5-digit ZIP code.'
    return el.validationMessage
  }
  const errOf = (el) => document.getElementById(el.getAttribute('aria-describedby'))
  const setErr = (el, text) => { el.setAttribute('aria-invalid', String(!!text)); const e = errOf(el); if (e) e.textContent = text || '' }
  const check = (el) => {
    if (el.name === 'contact') el.setCustomValidity(el.value && !/@.+\./.test(el.value) && el.value.replace(/\D/g, '').length < 10 ? 'Please enter a phone number or an email address.' : '')
    const bad = !el.checkValidity()
    setErr(el, bad ? msg(el) : '')
    return !bad
  }
  form.querySelectorAll('[required]').forEach((el) => el.addEventListener('blur', () => { if (el.value) check(el) }))

  const fillSlots = (slots) => {
    if (!slotSel) return
    const keep = slotSel.value
    slotSel.length = 1
    const days = new Map()
    for (const s of slots) { const [d1, d2, time] = s.label.split(', '); const day = `${d1}, ${d2}`; if (!days.has(day)) days.set(day, []); days.get(day).push([s.start, time]) }
    for (const [day, list] of days) {
      const g = document.createElement('optgroup'); g.label = day
      for (const [start, time] of list) g.append(new Option(`${day.split(', ')[0]} ${time}`, start))
      slotSel.append(g)
    }
    slotSel.value = [...slotSel.options].some((o) => o.value === keep) ? keep : ''
  }
  const loadSlots = () => fetch(`/api/slots?biz=${biz}`).then((r) => r.json()).then((d) => fillSlots(d.slots)).catch(() => {})

  if (biz && location.protocol.startsWith('http')) {
    fetch('/api/health').then((r) => r.ok && r.json()).then((d) => {
      if (!d || !d.ok) return
      live = true
      form.dataset.live = ''
      if (slotField) { slotField.hidden = false; loadSlots() }
      if (note) note.textContent = 'Local demo: requests go to this business’s staff queue on this computer. Nothing is emailed or texted.'
    }).catch(() => {})
  }

  const show = (html) => { status.innerHTML = html; status.hidden = false }
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const fields = [...form.querySelectorAll('[required]')]
    const bad = fields.filter((el) => !check(el))
    if (slotSel) setErr(slotSel, '')
    if (bad.length) { status.hidden = true; bad[0].focus(); return }
    const sel = form.querySelector('select:not([name=slot])')
    if (!live) {
      const what = sel ? ` for “${sel.options[sel.selectedIndex].text}”` : ''
      status.textContent = `Sample only: nothing was sent. On a live site, your request${what} goes straight to the office, and they call you back.`
      status.hidden = false
      return
    }
    const body = Object.fromEntries(new FormData(form)); body.biz = biz
    btn.disabled = true; const label = btn.textContent; btn.textContent = 'Sending…'
    try {
      const res = await fetch('/api/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const out = await res.json()
      if (res.status === 201) {
        const link = `/samples/status.html#t=${encodeURIComponent(out.token)}`
        try { localStorage.setItem(`req-${biz}`, out.token) } catch {}
        show(out.status === 'booked'
          ? `<b>Booked: ${out.slot.label}.</b> That time is reserved for you with ${out.business}. <a href="${link}">See your booking</a>`
          : `<b>Request received.</b> ${out.business} will call you to set a time. <a href="${link}">Track your request</a>`)
        form.reset(); if (slotSel) loadSlots()
        status.querySelector('a').focus()
      } else if (res.status === 409 && out.field === 'slot') {
        fillSlots(out.slots || []); slotSel.value = ''; setErr(slotSel, out.error); slotSel.focus(); status.hidden = true
      } else if (out.errors) {
        const first = Object.keys(out.errors).map((k) => form.elements[k]).find(Boolean)
        for (const [k, v] of Object.entries(out.errors)) if (form.elements[k]) setErr(form.elements[k], v)
        if (first) first.focus(); status.hidden = true
      } else show(`Something went wrong: ${out.error || 'please call us instead.'}`)
    } catch {
      show('We couldn’t send that. Please call us instead.')
    } finally { btn.disabled = false; btn.textContent = label }
  })
})
