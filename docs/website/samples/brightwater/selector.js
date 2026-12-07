// Service selector: the choice updates one result line and carries into the booking form.
// Without JS the options are plain links to the form (?issue=…#book).
(() => {
  const RESULTS = {
    'no-heat': { text: '<b>No heat is urgent.</b> Call the 24/7 line and we\'ll tell you when a technician can be there. Online requests are answered in office hours.', primary: ['Call (585) 555-0142', 'tel:+15855550142'], secondary: ['Book online instead', '#book'] },
    'no-cooling': { text: '<b>Book a cooling repair.</b> Tell us what the system is doing and we\'ll offer the earliest visit. In a heat wave, calling is quicker.', primary: ['Book a cooling repair', '#book'], secondary: ['Call (585) 555-0142', 'tel:+15855550142'] },
    replace: { text: '<b>Start with a sizing visit.</b> We measure the house and quote furnace, AC or heat pump options in writing, with running costs side by side.', primary: ['Book a sizing visit', '#book'], secondary: ['Call with a question', 'tel:+15855550142'] },
    maintenance: { text: '<b>Book a tune-up.</b> One visit a year checks the system, cleans what needs it and catches small faults before the season.', primary: ['Book a tune-up', '#book'], secondary: ['Call (585) 555-0142', 'tel:+15855550142'] },
  }
  const result = document.getElementById('help-result')
  const select = document.getElementById('issue')
  if (!result || !select) return
  const text = result.querySelector('.r-text'), actions = result.querySelector('.r-actions')
  const [pBtn, sBtn] = actions.querySelectorAll('a')

  // Upgrade the link options to toggle buttons in place
  const opts = [...document.querySelectorAll('.opts .opt')].map((a) => {
    const b = document.createElement('button')
    b.type = 'button'; b.className = a.className; b.dataset.issue = a.dataset.issue; b.innerHTML = a.innerHTML
    b.setAttribute('aria-pressed', 'false')
    a.replaceWith(b)
    return b
  })

  const choose = (issue, announce) => {
    const r = RESULTS[issue]; if (!r) return
    opts.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.issue === issue)))
    select.value = issue
    result.setAttribute('aria-live', announce ? 'polite' : 'off')
    result.classList.remove('swap'); void result.offsetWidth // restart, so the latest choice wins
    text.innerHTML = r.text
    pBtn.textContent = r.primary[0]; pBtn.href = r.primary[1]
    sBtn.textContent = r.secondary[0]; sBtn.href = r.secondary[1]
    pBtn.className = 'btn btn-main'; sBtn.className = 'btn btn-line'
    result.classList.add('swap')
  }
  opts.forEach((b) => b.addEventListener('click', () => choose(b.dataset.issue, true)))

  // Any "book" link that names an issue preselects it in the form
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-issue]'); if (!a) return
    e.preventDefault(); select.value = a.dataset.issue; choose(a.dataset.issue, false)
    document.getElementById('book').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    document.querySelector('#book-form [name=name]').focus({ preventScroll: true })
    history.replaceState(null, '', '#book')
  })
  // Booking links in the result move focus into the form once there
  ;[pBtn, sBtn].forEach((a) => a.addEventListener('click', () => { if (a.getAttribute('href') === '#book') setTimeout(() => document.querySelector('#book-form [name=name]').focus({ preventScroll: true }), 0) }))

  // Arriving from a no-JS link or a shared URL: ?issue=… preselects both
  const q = new URLSearchParams(location.search).get('issue')
  if (q && RESULTS[q]) choose(q, false)
})()
