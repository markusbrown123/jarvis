// Tallpine request: property and concern first, open inspection times as a
// ruled schedule (only what the schedule really has), or a callback with a
// preferred time. A saved request turns into the inspection receipt.
(() => {
  const form = document.querySelector('form[data-biz="tallpine"]'); if (!form) return
  const $ = (id) => document.getElementById(id)
  const V = window.SvcViews.tallpine
  const btn = form.querySelector('button[type=submit]'), doneBox = $('tp-done')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const mode = () => (form.elements.mode ? form.elements.mode.value : 'callback')
  const picked = () => form.querySelector('input[name=slot]:checked')
  const concern = () => { const c = form.querySelector('input[name=concern]:checked'); return c ? c.value : '' }

  // Hail or wind: say whether a claim is open (the FAQ's adjuster answer, where the request is made).
  // Hidden and disabled for any other concern, so the answer is never sent with it.
  function claim() {
    const off = concern() !== 'Hail or wind damage', fs = $('tp-claim')
    fs.hidden = off; fs.disabled = off
    if (off) form.querySelectorAll('input[name=claim]').forEach((r) => { r.checked = false })
  }

  function update() {
    claim()
    if (!form.svc.live) return
    const slotMode = mode() === 'slot'
    form.querySelector('.tp-slots').hidden = !slotMode
    $('tp-cb').hidden = slotMode
    const p = picked(), place = form.elements.address.value.trim()
    const parts = [concern() || 'Concern not chosen', place || 'address not added']
    parts.push(slotMode ? (p ? `${p.dataset.short}, ${p.dataset.time}` : 'pick a time above') : 'we call to arrange the time')
    $('tp-review').textContent = parts.join(' · ')
    btn.textContent = slotMode && p ? `Book inspection, ${p.dataset.short} ${p.dataset.time}` : 'Request my inspection'
  }
  form.addEventListener('svc:slots', (e) => {
    const { slots } = e.detail
    const keep = picked() && picked().value
    const days = new Map(); slots.forEach((s) => { if (!days.has(s.dayShort)) days.set(s.dayShort, []); days.get(s.dayShort).push(s) })
    const box = $('tp-days'); box.replaceChildren()
    for (const [day, list] of days) {
      const row = document.createElement('div'); row.className = 'tp-day'
      const d = document.createElement('span'); d.className = 'tp-d'; d.textContent = day; row.append(d)
      const times = document.createElement('div'); times.className = 'tp-times'
      for (const s of list) {
        const l = document.createElement('label'); l.className = 'rc tp-t'
        l.innerHTML = '<input type="radio" name="slot"><span></span>'
        const r = l.querySelector('input'); r.value = s.start; r.dataset.short = s.dayShort; r.dataset.time = s.time
        r.setAttribute('aria-label', `${s.day}, ${s.time}`)
        l.querySelector('span').textContent = s.time
        times.append(l)
      }
      row.append(times); box.append(row)
    }
    const empty = slots.length === 0
    // the hero's "next open inspection" follows the real schedule
    if ($('tp-next')) { $('tp-next').textContent = empty ? 'Call to arrange' : `${slots[0].dayShort}, ${slots[0].time}`; $('tp-next-note').textContent = empty ? 'No open times this week. Leave a request below and we’ll call.' : 'Lakewood and west Denver. Book it below.' }
    $('tp-empty').hidden = !empty
    $('tp-empty').textContent = empty ? 'No open inspection times on the schedule this week. We’ll call you to arrange one.' : ''
    form.querySelector('input[name=mode][value=slot]').disabled = empty
    if (empty) form.querySelector('input[name=mode][value=callback]').checked = true
    const back = keep && form.querySelector(`input[name=slot][value="${keep}"]`); if (back) back.checked = true
    // a short path: three days first, the rest on request (a kept choice stays visible)
    const rows = [...box.children]
    if (rows.length > 3) {
      const keepRow = back && back.closest('.tp-day')
      rows.forEach((r, i) => { if (i >= 3 && r !== keepRow) r.hidden = true })
      const more = document.createElement('button'); more.type = 'button'; more.className = 'tp-more'
      more.textContent = `Show ${rows.length - 3} more days`
      more.addEventListener('click', () => { const first = rows.find((r) => r.hidden); rows.forEach((r) => { r.hidden = false }); more.remove(); if (first) first.querySelector('input').focus() })
      box.append(more)
    }
    update()
  })
  form.addEventListener('input', update)
  form.addEventListener('change', update)
  form.addEventListener('svc:live', update)
  form.addEventListener('svc:done', (e) => {
    const { view, link, restored } = e.detail
    const box = V.receipt(view, { link })
    const again = document.createElement('button'); again.type = 'button'; again.className = 'tp-again'; again.textContent = 'Request another inspection'
    again.addEventListener('click', () => form.svc.reset())
    box.querySelector('.rc-acts').append(again)
    const demo = document.createElement('p'); demo.className = 'svc-demo'; demo.textContent = 'Local demo: saved on this computer only. Nothing was emailed or texted.'; box.append(demo)
    doneBox.replaceChildren(box); form.hidden = true; doneBox.hidden = false
    if (!restored) {
      if (!still.matches) { doneBox.classList.remove('tp-in'); void doneBox.offsetWidth; doneBox.classList.add('tp-in') }
      doneBox.focus({ preventScroll: true })
      doneBox.scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' })
    }
  })
  form.addEventListener('svc:reset', () => {
    doneBox.hidden = true; form.hidden = false
    form.querySelector('input[name=mode][value=slot]').checked = true
    form.elements.details.value = ''
    form.elements.address.focus()
  })
  // A link that names a concern carries it into the request (and starts a new one after a receipt)
  const choose = (c) => { const r = form.querySelector(`input[name=concern][value="${c}"]`); if (r) { r.checked = true; form.svc.saveDraft && form.svc.saveDraft(); update() } }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-concern], a[href="#request"]'); if (!a) return
    if (form.hidden) form.svc.reset()
    if (!a.dataset.concern) return
    e.preventDefault(); choose(a.dataset.concern)
    form.elements.address.scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' }) // the field lands under the header, the concerns below it
    history.replaceState(null, '', '#request')
    form.elements.address.focus({ preventScroll: true })
  })
  const Q = { hail: 'Hail or wind damage', leak: 'A leak', repair: 'A repair', replacement: 'A replacement quote' }
  const q = new URLSearchParams(location.search).get('concern'); if (Q[q]) choose(Q[q])
  update()
})()
