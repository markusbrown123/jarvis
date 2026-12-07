// Shared sample form: clear inline validation, then a demo confirmation (nothing is sent).
document.querySelectorAll('form[data-demo]').forEach((form) => {
  const status = form.querySelector('.status')
  const msg = (el) => {
    if (el.validity.valueMissing) return `Please add ${el.dataset.label || 'this'}.`
    if (el.validity.patternMismatch && el.name === 'zip') return 'Please enter a 5-digit ZIP code.'
    return el.validationMessage
  }
  const check = (el) => {
    const err = document.getElementById(el.getAttribute('aria-describedby'))
    if (el.name === 'contact') el.setCustomValidity(el.value && !/@.+\./.test(el.value) && el.value.replace(/\D/g, '').length < 10 ? 'Please enter a phone number or an email address.' : '')
    const bad = !el.checkValidity()
    el.setAttribute('aria-invalid', String(bad))
    if (err) err.textContent = bad ? msg(el) : ''
    return !bad
  }
  form.querySelectorAll('[required]').forEach((el) => el.addEventListener('blur', () => { if (el.value) check(el) }))
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const fields = [...form.querySelectorAll('[required]')]
    const bad = fields.filter((el) => !check(el))
    if (bad.length) { status.hidden = true; bad[0].focus(); return }
    const sel = form.querySelector('select')
    const what = sel ? ` for “${sel.options[sel.selectedIndex].text}”` : ''
    status.textContent = `Sample only: nothing was sent. On a live site, your request${what} goes straight to the office, and they call you back.`
    status.hidden = false
  })
})
