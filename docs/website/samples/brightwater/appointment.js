// Brightwater's appointment view: the confirmation on the page and the
// customer's status page. A booked visit leads with its date and arrival
// window; a callback leads with who will call and how. Text the customer
// typed is only ever set as text.
(() => {
  const ICONS = {
    'No heat': '<path d="M12 3c2 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.5 2 1.5 3 3 3-1-3 0-5.5 0-7.5z"/><path d="M4 4l16 16"/>',
    'No cooling': '<path d="M12 2v20M4 6l16 12M20 6L4 18M9 3l3 2 3-2M9 21l3-2 3 2"/>',
    'Replace a system': '<path d="M3 11l9-7 9 7M5 10v10h14V10"/><path d="M9.5 15.5a3 3 0 0 0 5-1.5M14.5 13a3 3 0 0 0-5 1.5"/>',
    Maintenance: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    'Something else': '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01"/>',
  }
  const icon = (what) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${ICONS[what] || ICONS['Something else']}</svg>`
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }
  const row = (dl, k, v) => { if (!v) return; const d = h('div'); d.append(h('dt', null, k), h('dd', null, v)); dl.append(d) }
  const ics = (v) => {
    const z = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Brightwater sample//EN', 'BEGIN:VEVENT', `UID:${v.ref}@brightwater.sample`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(v.slot.start)}`, `DTEND:${z(v.slot.end)}`,
      `SUMMARY:Brightwater visit: ${v.what}`, `DESCRIPTION:Arrival window ${v.slot.time}. Reference ${v.ref}. Questions: ${v.phone}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
    return URL.createObjectURL(new Blob([body], { type: 'text/calendar' }))
  }

  // view: the server's customer view. opts: { link (status page), page: true on the status page }
  function appointment(v, opts = {}) {
    const booked = (v.status === 'booked' || v.status === 'done') && v.slot
    const root = h('div', `ap ap-${v.status}`)
    const band = h('div', 'ap-band')
    const k = h('p', 'ap-k'); const badge = h('span', 'ap-badge', v.statusText); badge.dataset.s = v.status
    k.append(badge, h('span', 'ap-ref', `Ref ${v.ref}`)); band.append(k)
    const H = opts.page ? 'h1' : 'h3'
    if (booked) {
      band.append(h(H, 'ap-date', v.slot.day), h('p', 'ap-time', `${v.slot.time} arrival window`))
    } else if (v.status === 'cancelled') {
      band.append(h(H, 'ap-date', 'This request was cancelled'), h('p', 'ap-time', `Call ${v.phone} if that’s a surprise.`))
    } else {
      const mail = /@/.test(v.contact)
      band.append(h(H, 'ap-date', mail ? `We’ll reply to ${v.contact}` : `We’ll call you at ${v.contact}`), h('p', 'ap-time', `Brightwater’s office ${mail ? 'gets back to you' : 'calls'} in office hours: ${v.hours}, to agree a window.`))
    }
    root.append(band)

    const card = h('div', 'ap-card')
    const svc = h('p', 'ap-svc'); svc.innerHTML = `<span class="ap-ic">${icon(v.what)}</span>`; svc.append(h('b', null, v.what))
    card.append(svc)
    const dl = h('dl', 'ap-dl')
    if (v.status === 'done') row(dl, 'Visit', 'Completed')
    row(dl, 'Where', v.place ? `ZIP ${v.place}` : '')
    if (booked) row(dl, 'Contact', v.contact)
    row(dl, 'Your note', v.details)
    card.append(dl)
    root.append(card)

    const acts = h('div', 'ap-acts')
    if (v.urgent && !booked && v.status === 'received') {
      const u = h('p', 'ap-urgent'); u.append(h('span', null, 'No heat now? Don’t wait for the callback.'))
      const a = h('a', 'btn btn-pop', `Call ${v.phone}, 24/7`); a.href = `tel:${v.tel}`; u.append(a); acts.append(u)
    }
    if (!opts.page) { const a = h('a', 'btn btn-main', booked ? 'View your appointment' : 'Check your request'); a.href = opts.link; acts.append(a) }
    else if (booked && v.status === 'booked') { const a = h('a', 'btn btn-main', 'Add to calendar'); a.href = ics(v); a.download = 'brightwater-visit.ics'; acts.append(a) }
    if (opts.page) { const c = h('a', 'btn btn-line', `Call ${v.phone}`); c.href = `tel:${v.tel}`; acts.append(c) }
    root.append(acts)
    return root
  }
  ;(window.SvcViews = window.SvcViews || {}).brightwater = { appointment, icon }
})()
