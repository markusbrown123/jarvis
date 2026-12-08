// Customer status: the request's token comes from the link (#t=…). The page
// asks the local service for that one request and draws it the way its own
// business does: Brightwater as an appointment, Tallpine as a receipt.
(() => {
  const $ = (id) => document.getElementById(id)
  const token = new URLSearchParams(location.hash.slice(1)).get('t')
  const THEME = {
    brightwater: { mark: '<svg viewBox="0 0 30 36" aria-hidden="true"><path d="M15 2 C15 2 4 15.5 4 23 a11 11 0 0 0 22 0 C26 15.5 15 2 15 2Z" fill="#2272d6"/><path d="M10 24 a5 5 0 0 0 5 5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>', short: 'Brightwater', vars: '--paper:#f2f5f9;--paper-2:#e6edf5;--ink:#0f1d2e;--muted:#556275;--line:#dde3ea;--line-strong:#b8c2ce;--accent:#1f68c9;--accent-ink:#1a5fb8;--accent-soft:#e1ecfa;--pop:#ffb547;--pop-ink:#2a1800;--display:Geist,sans-serif;', brand: 'Brightwater Climate Co.' },
    tallpine: { mark: '<svg viewBox="0 0 30 36" aria-hidden="true"><path d="M15 1 L22.5 12 H18.8 L25.5 21 H21 L28 31 H2 L9 21 H4.5 L11.2 12 H7.5 Z" fill="#1f5b3a"/><rect x="13.2" y="31" width="3.6" height="5" fill="#5b3b23"/></svg>', short: 'Tallpine', vars: '--paper:#ecebe4;--paper-2:#ecebe4;--ink:#17211b;--muted:#59635c;--line:#dcdad1;--line-strong:#b9b8ad;--accent:#1f5b3a;--accent-ink:#1f5b3a;--accent-soft:#dcebe0;--pop:#c4ec74;--pop-ink:#13210f;--display:"Big Shoulders Display",sans-serif;', brand: 'Tallpine Roofing & Exteriors' },
  }
  let last = ''
  async function load(manual) {
    if (!token) return fail('This link is missing its request code. Use the link you got after sending the form.')
    try {
      const res = await fetch('/api/status', { headers: { 'x-request-token': token }, cache: 'no-store' })
      const v = await res.json()
      if (!res.ok) throw new Error(v.error)
      const t = THEME[v.biz]
      document.body.dataset.biz = v.biz; document.body.setAttribute('style', t.vars)
      document.title = `${v.status === 'booked' ? 'Booked' : v.statusText} · ${v.business}`
      $('st-brand').innerHTML = t.mark; $('st-brand').append(Object.assign(document.createElement('span'), { textContent: t.short })); $('st-brand').setAttribute('aria-label', `${v.business}, back to the site`); $('st-brand').href = v.page
      $('st-call').hidden = false; $('st-call').href = `tel:${v.tel}`; $('st-call').textContent = 'Call'; $('st-call').setAttribute('aria-label', `Call ${v.business}, ${v.phone}`)
      $('back').href = v.page
      const view = v.biz === 'brightwater' ? window.SvcViews.brightwater.appointment(v, { page: true }) : window.SvcViews.tallpine.receipt(v, { page: true })
      $('st-view').replaceChildren(view)
      $('st-loading').hidden = true; $('err').hidden = true
      const sig = v.status + (v.slot ? v.slot.start : '')
      $('st-checked').textContent = manual ? `Checked ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: ${last && sig !== last ? 'updated' : 'no change'}.` : last && sig !== last ? 'Updated just now.' : ''
      last = sig
    } catch (e) { fail(e.message || 'We couldn’t load your request. Try again, or call the business.') }
  }
  const fail = (m) => { $('st-loading').hidden = true; $('err').hidden = false; $('err').textContent = m }
  $('refresh').addEventListener('click', () => load(true))
  load(); setInterval(() => { if (!document.hidden) load() }, 10000)
})()
