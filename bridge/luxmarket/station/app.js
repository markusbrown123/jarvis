// Station page: reads the local API only (127.0.0.1). Every external link opens the source page.
const $ = (s, el = document) => el.querySelector(s)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const link = (url, text) => (url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text ?? url)}</a>` : '')
const num = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'))
const get = (p) => fetch(p).then((r) => r.json())
const post = (p, b) => fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => ({ ok: r.ok, data: await r.json() }))

function price(l) {
  if (l.price_on_request) return '<span class="por">Price on request</span>'
  if (l.price == null) return '—'
  const orig = `${num(l.price)} ${esc(l.currency ?? '')}${l.rate_unit ? ` / ${esc(l.rate_unit)}` : ''}`
  return l.currency !== 'USD' && l.price_usd ? `${orig}<br><small>≈ $${num(Math.round(l.price_usd))}</small>` : orig
}
const TXN = { sale: 'For sale', rent: 'For rent', charter: 'Charter service', wanted: 'Wanted ad' }

async function status() {
  const s = await get('/api/state')
  const src = s.checkpoint.sources?.jamesedition
  const pages = s.coverage.rows.reduce((a, r) => a + r.pages_checked, 0)
  $('#status').innerHTML = `
    <div class="pill ${src?.status === 'blocked' ? 'warn' : ''}"><b>Automated HTTP:</b> ${src ? `${esc(src.status)} — ${esc(src.reason)} (${esc(src.at?.slice(0, 16).replace('T', ' '))} UTC). Not circumvented.` : 'not run'}</div>
    <div class="pill"><b>Browser reads:</b> ${pages} results pages, human-paced; robots.txt paths only</div>
    <div class="pill"><b>Checkpoint:</b> ${s.checkpoint.paused ? 'paused' : 'ready'} · saved ${esc(s.checkpoint.saved_at?.slice(0, 16).replace('T', ' '))} UTC</div>
    <div class="pill"><b>Stored:</b> ${num(s.saved.global.count)} listings · South Florida ${num(s.saved.south_florida.count)} · SF ${num(s.saved.san_francisco.count)} · Dubai ${num(s.saved.dubai.count)}</div>`
  $('#covtable tbody').innerHTML = s.coverage.rows.map((r) => `<tr>
    <th scope="row">${esc(r.label)}</th>
    <td>${r.published_total == null ? '<span class="unk">unknown</span>' : num(r.published_total) + (r.published_lower_bound ? '+' : '')}</td>
    <td>${r.region_totals.map((x) => `${esc(x.view.split('·')[1] ?? x.view)} ${num(x.total)}`).join('<br>') || '—'}</td>
    <td>${num(r.unique_listings)}</td><td>${r.pages_checked}${r.pages_partial ? ` <small>(${r.pages_partial} partial)</small>` : ''}${r.pages_blocked ? ` <small class="warn">${r.pages_blocked} blocked</small>` : ''}</td>
    <td>${num(r.sellers)}</td><td><small>${esc(r.last_page ?? '—')}</small></td>
    <td><small>${r.unknown.map(esc).join('<br>')}</small></td></tr>`).join('')
  const m = s.miami
  $('#miami').innerHTML = m.available
    ? `<h3>Miami research workbook (outreach pilot) — separate counts</h3><p>${m.total} prospects: ${Object.entries(m.by_segment).map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}. Read-only from the pilot database; not merged with marketplace counts.</p><p class="note">${m.names.map(esc).join(' · ')}</p>`
    : '<p>Miami workbook not found.</p>'
  const f = s.flags
  $('#flags').innerHTML = `<h3>Needs confirmation</h3><p class="note">Stale (not checked in 30 days): ${f.stale.length}. Conflicting or doubtful details:</p><ul class="plain">${f.conflicts.map((c) => c.conflicts.map((x) => `<li><b>${esc(c.title)}</b> — ${esc(x.field)}: ${esc(x.was ?? '')} → ${esc(x.now)}${x.note ? ` <small>(${esc(x.note)})</small>` : ''}</li>`).join('')).join('')}</ul>`
  $('#view').innerHTML = Object.entries(s.saved).map(([k, v]) => `<option value="${k}">${esc(v.label)} (${v.count})</option>`).join('')
}

async function search(e) {
  e?.preventDefault()
  const p = new URLSearchParams(new FormData($('#searchform')))
  const rows = await get('/api/listings?' + p)
  $('#count').textContent = `${rows.length} listing${rows.length === 1 ? '' : 's'}. Offers that look like the same asset share a group mark (◆).`
  const groups = {}
  for (const r of rows) groups[r.fingerprint] = (groups[r.fingerprint] ?? 0) + 1
  $('#results tbody').innerHTML = rows.map((l) => `<tr>
    <td>${link(l.url, l.title)}${groups[l.fingerprint] > 1 ? ' <span title="same asset as another offer">◆</span>' : ''}${l.conflicts ? ' <span class="warn" title="needs confirmation">⚑</span>' : ''}<br><small>#${esc(l.listing_id)} · ${esc(l.category ?? '')}</small></td>
    <td><span class="tx ${esc(l.txn)}">${TXN[l.txn] ?? esc(l.txn)}</span></td><td>${price(l)}</td>
    <td>${esc(l.seller_name ?? (l.office_id ? 'office ' + l.office_id : '—'))}</td>
    <td>${esc([l.city, l.country].filter(Boolean).join(', ') || '—')}</td><td><small>${esc(l.media_coverage ?? '—')}</small></td>
    <td><small>${esc(l.rights_status)}</small></td><td><small>${esc(l.last_checked?.slice(0, 10))}</small></td></tr>`).join('')
}

async function queues() {
  const q = await get('/api/queues')
  q.sellers ??= []; q.watchlist ??= []
  $('#qmethod').textContent = q.method ? `${q.method} ${q.evidence_supports ?? ''}` : 'No queue file yet.'
  const label = { ready: 'Ready for a walkthrough', needs_media: 'Needs better media', both: 'Ready + needs better media' }
  $('#qlist').innerHTML = q.sellers.map((s) => `<article class="card seller">
    <header><span class="rank">${s.rank}</span><div><h3>${esc(s.seller)}</h3><small>${esc(s.where)} · <span class="q ${s.queue}">${label[s.queue]}</span> · friction ${s.scores.friction} · evidence ${s.scores.evidence} · repeat ${s.scores.repeat} · channel ${s.scores.channel}</small></div></header>
    <p class="reason">${esc(s.reason)} <small>${link(s.reason_source, 'source')}</small></p>
    ${s.listings.map((l) => `<div class="lst"><b>${link(l.url, l.title)}</b>
      <p><b>Buyer's decision:</b> ${esc(l.buyer_decision)}</p>
      ${l.ready_frames ? `<p><b>Frames that answer it:</b> ${Object.entries(l.ready_frames).map(([k, v]) => `${esc(k)} ${v.map(esc).join(', ')}`).join(' · ')}${l.inspected ? ` <small>(${esc(l.inspected)} inspected)</small>` : ''}</p>` : ''}
      <p><b>Shot to request:</b> ${esc(l.shot_to_request)} <small>${esc(l.why)}</small></p></div>`).join('')}
    ${s.flags?.length ? `<p class="note">⚑ ${s.flags.map(esc).join(' · ')}</p>` : ''}
  </article>`).join('')
  $('#watch').innerHTML = q.watchlist.map((w) => `<li><b>${esc(w.seller)}</b> — ${esc(w.why_not_ranked)} ${link(w.source, 'source')}</li>`).join('')
  const c = q.rental_campaign
  if (c) $('#campaign').innerHTML = `<h3>Rental campaign (${c.targets.join(', ')}; excluding ${c.excluded.join(', ')})</h3><p>${esc(c.finding)} ${link(c.source, 'source')}</p>`
  $('#calllist').innerHTML = q.sellers.filter((s) => s.opener).map((s) => `<article class="card call">
    <h3>${s.rank}. ${esc(s.seller)}</h3>
    <p><b>Channel:</b> ${esc(s.channel.phone ?? '')}${s.channel.inbox ? ' · ' + esc(s.channel.inbox) : ''} ${link(s.channel.contact_page, 'contact page')} <small>(${esc(s.channel.source)}; ${esc(s.channel.use)})</small></p>
    <p><b>Listing:</b> ${link(s.listings[0].url, s.listings[0].title)}</p>
    <p><b>Observed:</b> ${esc(s.reason)}</p>
    <blockquote>${esc(s.opener)}</blockquote>
    <ol>${s.discovery.map((d) => `<li>${esc(d)}</li>`).join('')}</ol></article>`).join('')
  const drafts = await get('/api/drafts')
  $('#drafts').innerHTML = drafts.map((d) => `<details class="card"><summary>${esc(d.name)}</summary><pre>${esc(d.text)}</pre></details>`).join('')
}

function renderMatch(m) {
  const st = { met: '✓', 'not met': '✕', unknown: '?' }
  const head = `<p class="note">Read as: ${esc(JSON.stringify({ region: m.req.region ?? m.req.place, kind: m.req.kind, party: m.req.party, duration: m.req.duration, budget_usd: m.req.budget_usd, features: m.req.features }))} · ${m.checked} stored listings checked.</p>`
  if (!m.matches.length) return head + `<div class="card zero"><b>No match.</b> ${esc(m.zero)}</div>`
  return head + m.matches.map((x) => `<article class="card"><b>${link(x.url, x.title)}</b> <small>${esc(x.seller ?? '')}</small>
    <ul class="checks">${x.checks.map((c) => `<li class="${c.state.replace(' ', '-')}"><span>${st[c.state]}</span> ${esc(c.req)} — ${esc(c.why)}</li>`).join('')}</ul>
    ${x.question ? `<p><b>Still needs the operator:</b> ${esc(x.question)}</p>` : ''}</article>`).join('') +
    (m.intro ? `<details class="card" open><summary>Introduction draft (${esc(m.intro.status)})</summary><pre>${esc(m.intro.body)}</pre></details>` : '')
}

async function doMatch(e) {
  e?.preventDefault()
  const r = await post('/api/match', { text: $('#brief').value })
  $('#matchout').innerHTML = renderMatch(r.data)
}

async function inquiry(e) {
  e.preventDefault()
  const f = Object.fromEntries(new FormData($('#inqform')))
  f.consent = !!f.consent
  const r = await post('/api/inquiry', f)
  $('#inqout').innerHTML = r.ok
    ? `<div class="card ok">Saved locally as test inquiry #${r.data.id} — ${esc(r.data.status)}. Routed to: ${esc(r.data.payload.route_to)}. ${f.consent ? 'Buyer name included (consent given).' : 'Buyer name withheld (no consent).'}</div>`
    : `<div class="card zero">Refused: ${esc(r.data.error)}</div>`
}

async function briefs() {
  const b = (await get('/api/briefs')).sort((x, y) => x.order - y.order)
  $('#brieflist').innerHTML = b.map((x) => `<article class="card brief"><h3>${esc(x.title)}</h3>
    <p><small>Rechecked ${esc(x.rechecked)} · ${link(x.listing, 'listing')}</small></p>
    <p><b>Transaction:</b> ${esc(x.transaction)}</p>
    <table class="facts">${x.facts.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
    ${x.guest_questions ? `<h4>Frames that answer a guest's questions</h4><ul class="plain">${x.guest_questions.map((g) => `<li><b>${esc(g.q)}</b> frames ${g.frames.map((n) => esc(n)).join(', ')} — ${esc(g.note)}</li>`).join('')}</ul>` : ''}
    ${x.photos_inspected ? `<h4>The four advertised photos</h4><ul class="plain">${x.photos_inspected.map((p) => `<li><b>${esc(p.n)}.</b> ${esc(p.shows)} — <small>${esc(p.answers)}</small></li>`).join('')}</ul>` : ''}
    ${x.missing ? `<h4>Missing coverage, in order</h4><ol>${x.missing.map((m) => `<li><b>${esc(m.shot)}</b> — ${esc(m.why)}</li>`).join('')}</ol>` : ''}
    ${x.not_shown ? `<p><b>Not shown:</b> ${x.not_shown.map(esc).join(' · ')}</p>` : ''}
    <p class="note">⚑ ${(x.flags ?? []).map(esc).join(' · ')}</p>
    ${x.routing ? `<p><b>Routing:</b> ${esc(x.routing)}</p>` : ''}
    <p><b>Rights:</b> ${esc(x.rights)}</p>
    ${x.walkthrough ? `<p><a class="btn" href="${esc(x.walkthrough)}">Open the walkthrough</a></p>` : ''}</article>`).join('')
}

async function offer() {
  const o = await get('/api/offer')
  const intro = await get('/api/introductions')
  $('#offerbox').innerHTML = !o ? '' : `<p class="note">${esc(o.status)}</p><div class="cards3">${o.packages.map((p) => `<article class="card"><h3>${esc(p.name)}</h3><p>${esc(p.what)}</p><p><b>${esc(p.proposed_price)}</b></p>${p.needs ? `<p class="note">Needs: ${esc(p.needs)}</p>` : ''}</article>`).join('')}</div>
    <article class="card"><h3>Qualified introductions</h3><p>${esc(o.introductions.rule)}</p><p>${intro.length} recorded · fee quotable on ${intro.filter((i) => i.fee_quotable).length}.</p></article>`
}

$('#searchform').addEventListener('submit', search)
$('#matchform').addEventListener('submit', doMatch)
$('#inqform').addEventListener('submit', inquiry)
document.querySelector('[data-brief]').addEventListener('click', (e) => { $('#brief').value = e.target.dataset.brief; doMatch() })
await status()
await Promise.all([search(), queues(), briefs(), offer()])
