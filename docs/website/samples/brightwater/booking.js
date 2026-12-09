// Brightwater booking: the frosted visit summary follows the chosen service,
// open arrival windows are grouped by day, callback is its own choice, and a
// saved request turns the form into the appointment view.
(() => {
  const form = document.getElementById('book-form'); if (!form) return
  const $ = (id) => document.getElementById(id)
  const V = window.SvcViews.brightwater
  const issue = form.elements.issue, btn = form.querySelector('button[type=submit]')
  const doneBox = $('bk-done'), wrap = form.parentElement
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const issueText = () => issue.options[issue.selectedIndex].text
  const mode = () => (form.elements.mode ? form.elements.mode.value : 'callback')
  const picked = () => form.querySelector('input[name=slot]:checked')

  // What happens on the visit, shown before the arrival window is chosen. Every line
  // restates a service detail the page already gives (services cards, "What happens when we come out").
  const REPAIR = ['You get the price before any work starts.', 'We test it with you, then send photos and the invoice.']
  const PLANS = {
    'no-heat': ['On a repair visit', ['The technician checks the furnace, boiler or heat pump and shows you what failed.', ...REPAIR]],
    'no-cooling': ['On a cooling repair visit', ['The technician checks the AC or heat pump and shows you what failed. Common parts are on the van.', ...REPAIR]],
    replace: ['On a sizing visit', ['We measure the house first, so the new system is sized to it, not to the old unit.', 'You get furnace, AC or heat pump options in writing, with running costs side by side.', 'If you go ahead, the old equipment is hauled away.']],
    maintenance: ['On a tune-up visit', ['The system is checked, cleaned and tested.', 'Small faults show up before the season does.', 'You get a written checklist after the visit.']],
    other: ['On a repair visit', ['The technician finds the fault and shows you what failed.', ...REPAIR]],
  }
  function plan() {
    const [head, steps] = PLANS[issue.value] || PLANS.other
    $('bk-plan-h').textContent = head
    $('bk-plan').querySelector('ol').replaceChildren(...steps.map((s) => { const li = document.createElement('li'); li.textContent = s; return li }))
    // The FAQ's visit fee, where an online booker sees it. The sizing visit is free (hero card);
    // the page states nothing about a tune-up's price, so nothing is shown for it.
    const fee = $('bk-fee'); fee.hidden = issue.value === 'maintenance'
    if (!fee.dataset.paid) fee.dataset.paid = fee.innerHTML
    if (issue.value === 'replace') fee.textContent = 'The sizing visit is free.'
    else fee.innerHTML = fee.dataset.paid
  }

  function update() {
    plan()
    $('bk-ic').innerHTML = V.icon(issueText())
    $('bk-urgent').hidden = issue.value !== 'no-heat'
    if (!form.svc.live) return
    const slotMode = mode() === 'slot'
    form.querySelector('.bk-slots').hidden = !slotMode
    $('bk-cb').hidden = slotMode
    const p = picked()
    $('bk-review').textContent = slotMode
      ? (p ? `${issueText()} · ${p.dataset.short}, ${p.dataset.time.replace(/ /g, '\u00a0')} arrival` : `${issueText()} · pick a window above`)
      : `${issueText()} · we call you to arrange a window`
    btn.textContent = slotMode ? (p ? `Book ${p.dataset.short}, ${p.dataset.time}` : 'Book this window') : 'Request a callback'
  }
  // Only the chosen day's windows are in the page: hidden radios in the same group
  // would keep its keyboard Tab stop (Chromium), so another day's windows wait aside.
  let wins = new Map()
  function showDay(day) {
    form.querySelectorAll('#bk-days input').forEach((r) => { r.checked = r.value === day })
    for (const [d, list] of wins) if (d !== day) list.forEach((w) => { w.querySelector('input').checked = false })
    $('bk-wins').replaceChildren(...(wins.get(day) || []))
  }
  form.addEventListener('svc:slots', (e) => {
    const { slots } = e.detail
    const keep = picked() && picked().value
    const days = new Map(); slots.forEach((s) => { if (!days.has(s.dayShort)) days.set(s.dayShort, []); days.get(s.dayShort).push(s) })
    const dayBox = $('bk-days'), winBox = $('bk-wins')
    dayBox.replaceChildren(); winBox.replaceChildren(); wins = new Map()
    for (const [day, list] of days) {
      const [wd, md] = day.split(', ')
      const t = document.createElement('label'); t.className = 'rc bk-day'
      t.innerHTML = '<input type="radio" name="day"><span><b></b><small></small></span>'
      t.querySelector('input').value = day; t.querySelector('b').textContent = wd; t.querySelector('small').textContent = md
      t.querySelector('input').setAttribute('aria-label', `${day}, ${list.length} open`)
      dayBox.append(t)
      for (const s of list) {
        const w = document.createElement('label'); w.className = 'rc bk-win'; w.dataset.day = day
        w.innerHTML = '<input type="radio" name="slot"><span><b></b><small>Arrival window</small></span>'
        const r = w.querySelector('input'); r.value = s.start; r.dataset.day = s.day; r.dataset.short = s.dayShort; r.dataset.time = s.time
        r.setAttribute('aria-label', `${s.day}, ${s.time} arrival window`)
        w.querySelector('b').textContent = s.time
        if (!wins.has(day)) wins.set(day, []); wins.get(day).push(w)
      }
    }
    const empty = slots.length === 0
    $('bk-empty').hidden = !empty
    $('bk-empty').textContent = empty ? 'No open arrival windows in the next week. Choose a callback and the office will fit you in.' : ''
    const slotRadio = form.querySelector('input[name=mode][value=slot]')
    slotRadio.disabled = empty
    if (empty) form.querySelector('input[name=mode][value=callback]').checked = true
    const back = keep && [...wins.values()].flat().find((w) => w.querySelector('input').value === keep)
    if (back) { showDay(back.dataset.day); back.querySelector('input').checked = true } else if (days.size) showDay([...days.keys()][0])
    update()
  })
  form.addEventListener('change', (e) => {
    if (e.target.name === 'day') showDay(e.target.value)
    update()
  })
  form.addEventListener('svc:live', update)
  form.addEventListener('svc:done', (e) => {
    const { view, link, restored } = e.detail
    const box = V.appointment(view, { link })
    const again = document.createElement('button'); again.type = 'button'; again.className = 'bk-again'; again.textContent = 'Book another visit'
    again.addEventListener('click', () => form.svc.reset())
    box.querySelector('.ap-acts').append(again)
    const demo = document.createElement('p'); demo.className = 'svc-demo'; demo.textContent = 'Local demo: saved on this computer only. Nothing was emailed or texted.'; box.append(demo)
    doneBox.replaceChildren(box)
    form.hidden = true; doneBox.hidden = false
    wrap.classList.toggle('is-done', true)
    if (!restored) {
      if (!still.matches) { doneBox.classList.remove('bk-in'); void doneBox.offsetWidth; doneBox.classList.add('bk-in') }
      doneBox.focus({ preventScroll: true })
      doneBox.scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' })
    }
  })
  form.addEventListener('svc:reset', () => {
    doneBox.hidden = true; form.hidden = false; wrap.classList.remove('is-done')
    form.querySelector('input[name=mode][value=slot]').checked = true
    form.elements.details.value = ''
    issue.focus()
  })
  // Choosing a service anywhere on the page after a confirmation starts a new request
  document.addEventListener('click', (e) => { if (form.hidden && e.target.closest('a[data-issue], a[href="#book"]')) form.svc.reset() }, true)
  update()
})()
