// The inquiry form both site families use (the tower site and the studio template). It posts to the kit's own
// lead endpoint (`POST /api/lead`, netlify/functions/lead.mjs), the same one the chat widget uses, so every inquiry
// lands in the leads store and on JARVIS's feed. Nothing here emails anyone.
//
// renderInquiry() is pure (it runs in Node for the prerendered pages too); mountInquiry() adds the browser behaviour:
// checks before sending, a sending state, a success panel, and an error that keeps what was typed and says what to do.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export const INQUIRY_COPY = {
  name: 'Name',
  email: 'Email',
  phone: 'Phone',
  phoneHint: 'Optional if you give an email',
  topic: 'About',
  topicAny: 'Anything',
  message: 'Message',
  messagePlaceholder: 'What would you like to know?',
  send: 'Send inquiry',
  sending: 'Sending…',
  needContact: 'Add an email or a phone number so we can reply.',
  badEmail: 'That email address does not look complete.',
  badPhone: 'That phone number looks too short.',
  okTitle: 'Thank you. Your inquiry is in.',
  okBody: 'We reply within one business day.',
  again: 'Send another',
  failTitle: 'That did not send.',
  failBody: 'Nothing was lost: your details are still in the form. Try again in a moment.',
  failContact: 'Or reach us directly: {contact}.',
  retry: 'Try again',
  privacy: 'We use your details only to answer this inquiry.',
  noscript: 'This form needs JavaScript to send.',
}

/**
 * The form's markup. `topics` is an optional list of { value, label } (residences, services, projects); `topic` the
 * preselected value. `contact` is a plain-text fallback (an email or a phone) shown on error and without scripts.
 */
export function renderInquiry({ id = 'inquiry-form', site, endpoint = '/api/lead', topics = [], topic = '', topicLabel, contact = '', copy = {} } = {}) {
  const c = { ...INQUIRY_COPY, ...copy }
  const f = (k) => `${id}-${k}`
  const topicField = topics.length
    ? `<div class="iq-field iq-wide"><label for="${f('topic')}">${esc(topicLabel ?? c.topic)}</label><select id="${f('topic')}" name="topic"><option value="">${esc(c.topicAny)}</option>${topics.map((t) => `<option value="${esc(t.value)}"${t.value === topic ? ' selected' : ''}>${esc(t.label)}</option>`).join('')}</select></div>`
    : ''
  return `<form class="iq" id="${esc(id)}" data-site="${esc(site)}" data-endpoint="${esc(endpoint)}" data-contact="${esc(contact)}" novalidate>
  <div class="iq-grid">
    <div class="iq-field"><label for="${f('name')}">${esc(c.name)}</label><input id="${f('name')}" name="name" autocomplete="name" maxlength="100"></div>
    <div class="iq-field"><label for="${f('email')}">${esc(c.email)}</label><input id="${f('email')}" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" aria-describedby="${f('email-err')}"><p class="iq-err" id="${f('email-err')}" hidden></p></div>
    <div class="iq-field"><label for="${f('phone')}">${esc(c.phone)} <span class="iq-hint">${esc(c.phoneHint)}</span></label><input id="${f('phone')}" name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="40" aria-describedby="${f('phone-err')}"><p class="iq-err" id="${f('phone-err')}" hidden></p></div>
    ${topicField}
    <div class="iq-field iq-wide"><label for="${f('message')}">${esc(c.message)}</label><textarea id="${f('message')}" name="message" rows="4" maxlength="1800" placeholder="${esc(c.messagePlaceholder)}"></textarea></div>
    <div class="iq-trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
  </div>
  <p class="iq-err iq-form-err" id="${f('err')}" role="alert" hidden></p>
  <div class="iq-foot"><button type="submit" class="btn primary">${esc(c.send)}</button><p class="iq-note">${esc(c.privacy)}</p></div>
  <noscript><p class="iq-note">${esc(c.noscript)}${contact ? ` ${esc(c.failContact.replace('{contact}', contact))}` : ''}</p></noscript>
  <div class="iq-status" role="status" aria-live="polite"></div>
</form>`
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i

/** Check the fields the way the lead endpoint will. Returns { ok, errors: { field: message } }. */
export function checkInquiry(v, copy = {}) {
  const c = { ...INQUIRY_COPY, ...copy }
  const errors = {}
  const email = String(v.email ?? '').trim()
  const phone = String(v.phone ?? '').trim()
  if (!email && !phone) errors.email = c.needContact
  if (email && !EMAIL.test(email)) errors.email = c.badEmail
  if (phone && (phone.replace(/\D/g, '').length < 7 || /[^\d\s()+.\-x]/i.test(phone))) errors.phone = c.badPhone
  return { ok: !Object.keys(errors).length, errors }
}

/** The JSON body for /api/lead. The topic (a residence, a service, a project) leads the message so the reply knows what it is about. */
export function inquiryPayload(v, { site, page = '', topicLabel = '' } = {}) {
  const msg = String(v.message ?? '').trim()
  const about = topicLabel ? `About: ${topicLabel}` : ''
  return {
    site,
    name: String(v.name ?? '').trim(),
    email: String(v.email ?? '').trim(),
    phone: String(v.phone ?? '').trim(),
    message: [about, msg].filter(Boolean).join('\n\n'),
    page,
    website: String(v.website ?? ''),
  }
}

/** Preselect a topic (e.g. "Inquire about Floor 12") and move the visitor to the form. */
export function setTopic(form, value) {
  const sel = form?.querySelector('select[name="topic"]')
  if (!sel) return
  if ([...sel.options].some((o) => o.value === value)) sel.value = value
}

/** Browser behaviour. `copy` overrides the strings; `onSent(payload)` runs after a success. */
export function mountInquiry(form, { copy = {}, onSent, fetchImpl } = {}) {
  if (!form || form.dataset.mounted) return
  form.dataset.mounted = '1'
  const c = { ...INQUIRY_COPY, ...copy }
  const doFetch = fetchImpl ?? ((...a) => fetch(...a))
  const btn = form.querySelector('button[type="submit"]')
  const status = form.querySelector('.iq-status')
  const formErr = form.querySelector('.iq-form-err')
  const contact = form.dataset.contact
  const fieldErr = (name, msg) => {
    const input = form.elements[name]
    const p = form.querySelector(`#${input?.id}-err`)
    if (!input || !p) return
    input.setAttribute('aria-invalid', msg ? 'true' : 'false')
    p.textContent = msg ?? ''
    p.hidden = !msg
  }
  const values = () => Object.fromEntries(new FormData(form).entries())
  form.addEventListener('input', (e) => {
    if (e.target.getAttribute('aria-invalid') === 'true') fieldErr(e.target.name, null)
  })
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (form.dataset.state === 'sending') return
    const v = values()
    const chk = checkInquiry(v, c)
    fieldErr('email', chk.errors.email)
    fieldErr('phone', chk.errors.phone)
    formErr.hidden = true
    if (!chk.ok) {
      form.elements[chk.errors.email ? 'email' : 'phone']?.focus()
      return
    }
    const sel = form.querySelector('select[name="topic"]')
    const topicLabel = sel && sel.value ? sel.options[sel.selectedIndex].text : ''
    const payload = inquiryPayload(v, { site: form.dataset.site, page: location.pathname + location.search, topicLabel })
    form.dataset.state = 'sending'
    btn.disabled = true
    btn.textContent = c.sending
    status.textContent = c.sending
    try {
      const res = await doFetch(form.dataset.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      const out = await res.json().catch(() => ({}))
      if (!res.ok || !out.ok) throw Object.assign(new Error(out.error || `status ${res.status}`), { status: res.status })
      form.dataset.state = 'sent'
      const done = document.createElement('div')
      done.className = 'iq-done'
      done.tabIndex = -1
      done.innerHTML = `<p class="iq-done-title">${esc(c.okTitle)}</p><p>${esc(out.message || c.okBody)}</p>${topicLabel ? `<p class="iq-note">${esc(`About: ${topicLabel}`)}</p>` : ''}<button type="button" class="iq-again btn ghost small">${esc(c.again)}</button>`
      form.hidden = true
      form.after(done)
      done.focus()
      status.textContent = c.okTitle
      done.querySelector('button').addEventListener('click', () => {
        form.reset()
        form.hidden = false
        done.remove()
        delete form.dataset.state
        btn.disabled = false
        btn.textContent = c.send
        form.elements.name?.focus()
      })
      onSent?.(payload)
    } catch (err) {
      form.dataset.state = 'error'
      btn.disabled = false
      btn.textContent = c.retry
      const server = err.status === 400 && /check/.test(err.message) ? ` (${err.message})` : ''
      formErr.innerHTML = `<b>${esc(c.failTitle)}</b> ${esc(c.failBody)}${esc(server)}${contact ? ` ${esc(c.failContact.replace('{contact}', contact))}` : ''}`
      formErr.hidden = false
      status.textContent = c.failTitle
    }
  })
}
