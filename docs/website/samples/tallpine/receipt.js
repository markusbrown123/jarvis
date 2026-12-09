// Tallpine's inspection receipt: the confirmation on the page and the
// customer's status page. Property and concern lead; a time appears only once
// one is reserved; meaningful updates show as a short vertical history.
(() => {
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }
  const when = (ts) => new Date(ts).toLocaleString('en-US', { timeZone: 'America/Denver', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  const NEXT = {
    received: (v) => `Tallpine ${/@/.test(v.contact) ? 'gets back to you at' : 'calls you at'} ${v.contact} the same business day to set the inspection time${v.preference && v.preference !== 'Any time' ? ` (you asked for ${v.preference.toLowerCase()})` : ''}.`,
    booked: () => 'An inspector arrives in this hour. You don’t need to be home, but we need access to the roof and, if you have one, the attic. You get the photo report after.',
    done: () => 'The inspection is done. Tallpine sends the photo report and a written price, or a note that nothing needs doing.',
    cancelled: (v) => `This request was cancelled. Call ${v.phone} if that’s a surprise.`,
  }
  // view: the server's customer view. opts: { link (status page), page: true on the status page }
  function receipt(v, opts = {}) {
    const booked = (v.status === 'booked' || v.status === 'done') && v.slot
    const root = h('div', `rc-sheet rc-${v.status}`)
    const head = h('div', 'rc-head')
    head.append(h(opts.page ? 'h1' : 'h3', 'rc-title', 'Inspection request'), h('span', 'rc-ref', v.ref))
    root.append(head)
    const dl = h('dl', 'rc-rows')
    const row = (k, val, cls) => { if (!val) return; const d = h('div', cls); d.append(h('dt', null, k)); const dd = h('dd'); typeof val === 'string' ? (dd.textContent = val) : dd.append(val); d.append(dd); dl.append(d) }
    row('Property', v.place)
    row('Concern', v.what)
    row('Insurance claim', v.claim)
    const st = h('span', 'rc-status', v.status === 'booked' ? 'Booked' : v.statusText); st.dataset.s = v.status
    row('Status', st, 'rc-st')
    row('Inspection', booked ? `${v.slot.day}, ${v.slot.time}` : v.status === 'received' ? `To be arranged${v.preference ? ` · ${v.preference.toLowerCase()}` : ''}` : '', booked ? 'rc-time' : '')
    row('Your note', v.details)
    row('Next step', NEXT[v.status](v), 'rc-next')
    root.append(dl)
    if (opts.page && v.history && v.history.length > 1) {
      const hist = h('ol', 'rc-hist'); hist.setAttribute('aria-label', 'History')
      for (const e of v.history.slice().reverse()) {
        const li = h('li'); li.dataset.s = e.status
        li.append(h('b', null, e.status === 'booked' ? `Booked${e.slot ? `: ${e.slot}` : ''}` : e.text), h('small', null, when(e.at)))
        hist.append(li)
      }
      const sec = h('div', 'rc-histbox'); sec.append(h('h2', 'rc-k', 'Updates'), hist); root.append(sec)
    }
    const acts = h('div', 'rc-acts')
    if (!opts.page) { const a = h('a', 'btn btn-pop', 'Open your receipt'); a.href = opts.link; acts.append(a) }
    const c = h('a', 'btn btn-line', `Call ${v.phone}`); c.href = `tel:${v.tel}`; acts.append(c)
    root.append(acts)
    return root
  }
  ;(window.SvcViews = window.SvcViews || {}).tallpine = { receipt }
})()
