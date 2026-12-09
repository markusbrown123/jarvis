// Run in a JamesEdition results page that is open in the browser (one page at a time, human pace).
// Returns the visible result cards as pipe-separated text; the operator saves it to
// ~/.jarvis/luxmarket/inbox/<view>-p<page>.psv and runs `node bridge/luxmarket/collect.mjs ingest`.
// The browser pane blocks pages from posting to localhost, so nothing is sent anywhere from the page.
// It only reads; it never opens contact, phone, WhatsApp or inquiry controls (disallowed by robots.txt).
function cap(view, page) {
  const s = (x) => String(x ?? '').replace(/[|\n]/g, '/').trim()
  const cs = [...document.querySelectorAll('.ListingCard[data-id]')]
  const rows = cs.map((c) => {
    const d = c.dataset
    const t = c.innerText
    const unit = (c.querySelector('.ListingCard__price-period')?.innerText.match(/hour|night|day|week|month/) ?? [''])[0]
    const line = [...c.querySelectorAll('.ListingCard__tag')].map((x) => x.innerText).join(' ')
    return [d.id, c.querySelector('a[href]')?.getAttribute('href'), line, d.priceUsd, d.price, d.currency, unit,
      /on request/i.test(t) ? 1 : '', d.country, d.countrySubdivision, d.city, d.officeId, d.brand, d.model,
      d.lat ? (+d.lat).toFixed(4) : '', d.lng ? (+d.lng).toFixed(4) : '', (t.match(/View (\d+) photos/) ?? t.match(/1 \/ (\d+)/) ?? [])[1],
      (/\bVideo\b/.test(t) ? 'v' : '') + (/3D|Virtual tour/i.test(t) ? 't' : '')].map(s).join('|')
  })
  const m = document.body.innerText.match(/\d[\d,]*\s*-\s*\d[\d,]*\s+of\s+([\d,]+)/)
  const meta = new URLSearchParams({ view, page, total: m ? m[1].replace(/,/g, '') : '', category: cs[0]?.dataset.category ?? '', url: location.href })
  return ['#' + meta, 'id|href|line|priceUsd|price|currency|unit|por|country|subdivision|city|officeId|brand|model|lat|lng|photos|flags', ...rows].join('\n')
}
