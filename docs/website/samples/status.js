// Customer status: reads the request's token from the link (#t=…), asks the
// local service for that one request, and shows the status its staff set.
(() => {
  const $ = (id) => document.getElementById(id)
  const token = new URLSearchParams(location.hash.slice(1)).get('t')
  const SUB = {
    received: (r) => `${r.business} has your request and will call you to set a time.`,
    booked: (r) => `Your ${r.visit} with ${r.business} is booked. The time below is reserved for you.`,
    done: (r) => `${r.business} marked your ${r.visit} as done.`,
    cancelled: (r) => `This request was cancelled. Call ${r.business} if that’s a surprise.`,
  }
  const ORDER = ['received', 'booked', 'done']
  let last = ''
  async function load(manual) {
    if (!token) { $('sub').textContent = ''; $('err').hidden = false; $('err').textContent = 'This link is missing its request code. Use the link you got after sending the form.'; return }
    try {
      const res = await fetch('/api/status', { headers: { 'x-request-token': token }, cache: 'no-store' })
      const r = await res.json()
      if (!res.ok) throw new Error(r.error)
      document.body.dataset.biz = r.biz
      document.title = `${r.statusText} · ${r.business}`
      $('biz-name').textContent = r.business
      $('biz-call').hidden = false; $('biz-call').href = `tel:${r.tel}`; $('biz-call').textContent = `Call ${r.phone}`
      $('title').textContent = r.status === 'booked' ? 'Booked' : r.statusText
      $('sub').textContent = SUB[r.status](r)
      $('badge').textContent = r.statusText; $('badge').dataset.s = r.status
      $('slot').hidden = !r.slot; if (r.slot) $('slot').textContent = r.slot.label
      $('what').textContent = r.what ? `About: ${r.what}` : ''
      const k = ORDER.indexOf(r.status)
      document.querySelectorAll('.steps3 li').forEach((li, i) => { li.classList.toggle('on', r.status !== 'cancelled' && i <= k); li.toggleAttribute('aria-current', i === k) })
      $('back').href = r.page
      $('card').hidden = false; $('err').hidden = true
      const sig = r.status + (r.slot ? r.slot.start : '')
      $('checked').textContent = manual || (last && sig !== last) ? `Updated ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ''
      last = sig
    } catch (e) {
      $('err').hidden = false; $('err').textContent = e.message || 'We couldn’t load your request. Try again, or call the business.'
    }
  }
  $('refresh').addEventListener('click', () => load(true))
  load(); setInterval(() => { if (!document.hidden) load() }, 10000)
})()
