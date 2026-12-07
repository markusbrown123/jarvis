/**
 * Good / better / best options page, added to a built site as /options/.
 *
 * A post-build step: it takes the site's own /quote/ page (same palette, type, header and footer),
 * swaps the body for the owner's priced menu, and writes options/index.html, assets/options.css and
 * assets/options.js. Nothing in sitegen.mjs changes. Prices come only from the owner's menu file; a
 * menu with a missing price is refused, and a sample menu says it is a sample on the page.
 *
 *   node sitegen/options.mjs --site <built site dir> --menu <menu.json>
 *
 * The page posts to the kit's /api/lead as an "OPTION REQUEST" (when the quote page it was built from
 * is live); in a preview it is switched off, like the quote form. No inline script or style, so the
 * site's strict Content-Security-Policy holds. Optional deposit: the owner's own Stripe Payment Link.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const PRICE = /^\$\d[\d,]*(\.\d{2})?(\s?\/\s?(mo|month|yr|year|visit))?$/i
export const TIER_LABELS = ['Good', 'Better', 'Best']

/** Throws a plain message for the first thing wrong with a menu; returns the menu when it is fit to show. */
export function validateMenu(menu) {
  const fail = (msg) => { throw new Error(`options menu: ${msg}`) }
  if (!menu || !Array.isArray(menu.jobs) || !menu.jobs.length) fail('needs at least one job')
  if (menu.jobs.length > 5) fail('at most 5 jobs')
  menu.jobs.forEach((j, i) => {
    if (!j.job) fail(`job ${i + 1} has no name`)
    if (!Array.isArray(j.tiers) || j.tiers.length !== 3) fail(`"${j.job}" needs exactly three options (good, better, best)`)
    j.tiers.forEach((t, k) => {
      if (!t.name) fail(`"${j.job}" option ${k + 1} has no name`)
      if (!PRICE.test(String(t.price ?? '').trim())) fail(`"${j.job}" / "${t.name}": the owner's price is missing or not a dollar amount (got ${JSON.stringify(t.price)})`)
      if (!Array.isArray(t.includes) || !t.includes.length) fail(`"${j.job}" / "${t.name}" lists nothing included`)
    })
    if (j.tiers.filter((t) => t.recommended).length > 1) fail(`"${j.job}" has more than one recommended option`)
  })
  if (menu.deposit?.url && !/^https:\/\//.test(menu.deposit.url)) fail('the deposit link must be https')
  return menu
}

const tierCard = (j, ji, t, ti) => {
  const id = `o-${ji}-${ti}`
  const rec = t.recommended ? '<span class="o-rec">Recommended</span>' : ''
  return `<label class="o-card${t.recommended ? ' o-card-rec' : ''}" for="${id}"><input id="${id}" type="radio" name="option" value="${ji}:${ti}" required><span class="o-card-in">
    <span class="o-tier">${TIER_LABELS[ti]}${rec}</span>
    <span class="o-name">${esc(t.name)}</span>
    <span class="o-price">${esc(t.price)}</span>${t.priceNote ? `<span class="o-note">${esc(t.priceNote)}</span>` : ''}
    ${t.summary ? `<span class="o-sum">${esc(t.summary)}</span>` : ''}
    <ul class="o-inc">${t.includes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${t.warranty ? `<span class="o-war">${esc(t.warranty)}</span>` : ''}
  </span></label>`
}

export function optionsBody(m, menu, kit) {
  validateMenu(menu)
  const off = !kit
  const dis = off ? ' disabled' : ''
  const name = esc(m.name)
  const jobs = menu.jobs.map((j, ji) => `<fieldset class="o-job" data-job="${ji}"><legend>${esc(j.job)}</legend>${j.intro ? `<p class="o-intro">${esc(j.intro)}</p>` : ''}<div class="o-cards">${j.tiers.map((t, ti) => tierCard(j, ji, t, ti)).join('')}</div></fieldset>`).join('\n    ')
  const tabs = menu.jobs.length > 1 ? `<div class="o-tabs" role="group" aria-label="What do you need?" hidden>${menu.jobs.map((j, ji) => `<button type="button" class="o-tab" data-tab="${ji}" aria-pressed="${ji === 0}">${esc(j.job)}</button>`).join('')}</div>` : ''
  const lead = menu.lead ?? `Pick the option that fits. Each one has its price written next to it, so there is nothing to haggle over; we confirm the details and the date when we call.`
  const sample = menu.sample ? `<p class="gap" role="note"><strong>Sample:</strong> ${name} is a fictional company. These prices and guarantees are made up to show how the page works; every real owner sets their own.</p>` : ''
  const dep = menu.deposit?.url ? `<p class="o-dep-line">Want to hold the date now? A ${esc(menu.deposit.amount ?? 'small')} deposit${menu.deposit.note ? `, ${esc(menu.deposit.note)}` : ''}, is on the next screen.</p>` : ''
  const done = `<div class="o-done" hidden><h2>Request received</h2><p class="o-done-msg"></p><p class="o-done-pick"></p>${menu.deposit?.url ? `<p><a class="btn btn-call o-dep" href="${esc(menu.deposit.url)}" rel="noopener" target="_blank">Hold the date with a ${esc(menu.deposit.amount ?? '')} deposit</a></p><p class="small">${esc(menu.deposit.note ?? 'The deposit is paid to us through Stripe; we never see your card.')}</p>` : ''}<p>Need it sooner? Call <a href="tel:${esc(m.tel)}">${esc(m.phone)}</a>.</p></div>`
  return `<section class="page-head"><div class="wrap"><h1>${esc(menu.title ?? 'Choose your option')}</h1><p class="lead">${esc(lead)}</p></div></section>
<section class="band"><div class="wrap options">
  <form class="form o-form" id="options"${off ? '' : ` data-kit="${esc(kit.url)}" data-site="${esc(kit.site)}"`} novalidate>
    ${off ? '<div class="gap" role="note"><strong>Preview:</strong> This options form is switched off in the preview. On the live site it sends straight to the owner, and they call you back.</div>' : ''}
    ${sample}
    ${tabs}
    ${jobs}
    <fieldset class="o-who"><legend>Where do we call?</legend>
      <label for="o-name">Name</label><input id="o-name" name="name" autocomplete="name" required${dis}>
      <label for="o-phone">Phone</label><input id="o-phone" name="phone" type="tel" autocomplete="tel" required${dis}>
      <label for="o-where">Town or ZIP code</label><input id="o-where" name="where" autocomplete="postal-code" required${dis}>
      <label for="o-details">Anything we should know <span class="opt">(optional)</span></label><textarea id="o-details" name="details" rows="3"${dis}></textarea>
      <div class="trap" aria-hidden="true"><label for="o-web">Leave this empty</label><input id="o-web" name="website" tabindex="-1" autocomplete="off"></div>
    </fieldset>
    ${dep}
    <div class="o-nav"><button class="btn btn-call o-send" type="submit"${dis}>Send my choice</button></div>
    <p class="small">We use these details only to get back to you. <a href="/privacy/">Privacy policy</a>.</p>
    <p class="form-status" role="status" aria-live="polite"></p>
    ${done}
  </form>
</div></section>`
}

export const optionsCss = `/* options page: built on the site's own variables */
.o-form{position:relative}
.o-tabs{display:flex;gap:.5rem;flex-wrap:wrap;margin:0 0 1.2rem}
.o-js .o-tabs{display:flex}
.o-tab{min-height:44px;padding:.5rem 1rem;border:2px solid var(--line);border-radius:var(--pill);background:var(--bg);color:var(--ink);font:600 1rem/1.2 var(--body);cursor:pointer}
.o-tab[aria-pressed="true"]{border-color:var(--btn);background:var(--alt);box-shadow:inset 0 0 0 1px var(--btn)}
.o-tab:focus-visible{outline:3px solid var(--link);outline-offset:2px}
.o-job{border:0;margin:0 0 1.6rem;padding:0;min-width:0}
.o-job legend{font:800 1.4rem/1.2 var(--display);text-transform:uppercase;margin-bottom:.4rem;padding:0}
.o-js .o-job[hidden]{display:none}
.o-intro{margin:.2rem 0 .9rem;color:var(--soft)}
.o-cards{display:grid;gap:.9rem;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));align-items:stretch}
.o-card{position:relative;display:block;margin:0;font-weight:400}
.o-card input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer;min-height:0;z-index:1}
.o-card-in{display:flex;flex-direction:column;gap:.35rem;height:100%;padding:1.1rem 1.1rem 1.2rem;border:2px solid var(--line);border-radius:calc(var(--r) * 1.2);background:var(--card);transition:border-color .15s,box-shadow .15s}
.o-card-rec .o-card-in{border-color:var(--btn)}
.o-card input:checked+.o-card-in{border-color:var(--btn);background:var(--alt);box-shadow:0 0 0 3px var(--btn)}
.o-card input:focus-visible+.o-card-in{outline:3px solid var(--link);outline-offset:3px}
.o-tier{display:flex;align-items:center;gap:.5rem;font:700 .8rem/1 var(--body);letter-spacing:.08em;text-transform:uppercase;color:var(--soft)}
.o-rec{background:var(--spark);color:var(--on-spark);border-radius:99px;padding:.25rem .6rem;letter-spacing:.04em}
.o-name{font:800 1.3rem/1.15 var(--display);color:var(--ink)}
.o-price{font:800 2rem/1.1 var(--display);color:var(--ink)}
.o-note{font-size:.88rem;color:var(--soft)}
.o-sum{color:var(--ink)}
.o-inc{margin:.4rem 0 0;padding-left:1.15rem;display:grid;gap:.3rem}
.o-war{margin-top:auto;padding-top:.6rem;font-weight:600;color:var(--link)}
.o-who{border:0;margin:0 0 1rem;padding:0;min-width:0}
.o-who legend{font:800 1.35rem/1.2 var(--display);text-transform:uppercase;margin-bottom:.6rem;padding:0}
.o-dep-line{margin:.2rem 0 1rem;color:var(--soft)}
.o-nav{display:flex;gap:.7rem;flex-wrap:wrap;margin-top:.6rem}
.o-done h2{margin-top:0}
`

export const optionsJs = (menu) => `// The options page: one job's three options at a time, then a send to the site kit.
const f = document.getElementById('options')
if (f) {
  const menu = ${JSON.stringify(menu.jobs.map((j) => ({ job: j.job, tiers: j.tiers.map((t) => ({ name: t.name, price: t.price })) }))).replace(/</g, '\\u003c')}
  const jobs = [...f.querySelectorAll('.o-job')], tabs = [...f.querySelectorAll('.o-tab')]
  const status = f.querySelector('.form-status'), send = f.querySelector('.o-send')
  const labels = ['Good', 'Better', 'Best']
  const show = (i) => {
    jobs.forEach((j, n) => { j.hidden = n !== i })
    tabs.forEach((t, n) => t.setAttribute('aria-pressed', String(n === i)))
  }
  if (tabs.length) {
    document.documentElement.classList.add('o-js')
    f.classList.add('o-js'); show(0)
    tabs.forEach((t, n) => t.addEventListener('click', () => { status.textContent = ''; show(n) }))
    f.addEventListener('change', (e) => { if (e.target.name === 'option') { const [ji] = e.target.value.split(':').map(Number); show(ji) } })
  }
  if (f.dataset.kit) f.addEventListener('submit', async (e) => {
    e.preventDefault()
    const d = Object.fromEntries(new FormData(f))
    if (!d.option) { status.textContent = 'Please choose one of the options first.'; return }
    if (!d.name || !d.phone || !d.where) { status.textContent = 'Please add your name, phone and town or ZIP code.'; return }
    const [ji, ti] = d.option.split(':').map(Number)
    const j = menu[ji], t = j && j.tiers[ti]
    if (!t) { status.textContent = 'Please choose one of the options first.'; return }
    const pick = labels[ti] + ': ' + t.name + ' (' + t.price + ')'
    send.disabled = true; status.textContent = 'Sending…'
    const message = ['OPTION REQUEST', 'Job: ' + j.job, 'Option: ' + pick, 'Where: ' + d.where, d.details && ('Details: ' + d.details)].filter(Boolean).join('\\n')
    try {
      const res = await fetch(f.dataset.kit + '/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: d.name, phone: d.phone, website: d.website, message, site: f.dataset.site, page: location.pathname }) })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(out.error || 'failed')
      f.querySelectorAll('.o-tabs,.o-job,.o-who,.o-nav,.o-dep-line,.small,.form-status,.gap').forEach((n) => { n.hidden = true })
      const done = f.querySelector('.o-done'); done.hidden = false
      done.querySelector('.o-done-msg').textContent = out.message || 'Thanks, we have your details and will call you back.'
      done.querySelector('.o-done-pick').textContent = 'You chose: ' + j.job + ', ' + pick + '. We confirm the final price and date on the call.'
    } catch { status.textContent = 'That didn\\'t go through. Please call instead.'; send.disabled = false }
  })
}
`

/**
 * Adds /options/ to a built site. Returns the files written.
 * Reads the site's /quote/ page for the head, header and footer, and for the kit address when it is live.
 */
export function addOptionsPage(siteDir, menu, { siteName = '' } = {}) {
  validateMenu(menu)
  const qPath = join(siteDir, 'quote/index.html')
  if (!existsSync(qPath)) throw new Error(`no quote page at ${qPath}: build the site first`)
  const q = readFileSync(qPath, 'utf8')
  const iHead = q.indexOf('<section class="page-head">')
  const iEnd = q.indexOf('</main>')
  if (iHead < 0 || iEnd < 0) throw new Error('the quote page does not have the expected structure')
  const kitM = q.match(/data-kit="([^"]*)" data-site="([^"]*)"/)
  const kit = kitM ? { url: kitM[1], site: kitM[2] } : null
  const name = (q.match(/<title>[^|]*\|\s*([^<]*)<\/title>/) ?? [])[1] ?? siteName
  const tel = (q.match(/href="tel:([^"]+)"/) ?? [])[1] ?? ''
  const phone = (q.match(/class="callbar btn btn-call" href="tel:[^"]*">Call ([^<]*)</) ?? [])[1] ?? tel
  const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  const m = { name: unesc(name), tel, phone: unesc(phone) }
  const title = menu.title ?? 'Choose your option'
  let prefix = q.slice(0, iHead)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)} | ${esc(m.name)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(`${m.name}: pick a good, better or best option with the price written next to it, then tell us where and we call you back.`)}">`)
    .replace('<script src="/assets/quote.js" defer></script>', '<link rel="stylesheet" href="/assets/options.css">\n<script src="/assets/options.js" defer></script>')
    .replace(/ aria-current="page"/g, '')
  const html = `${prefix}${optionsBody(m, menu, kit)}\n${q.slice(iEnd)}`
  mkdirSync(join(siteDir, 'options'), { recursive: true })
  mkdirSync(join(siteDir, 'assets'), { recursive: true })
  writeFileSync(join(siteDir, 'options/index.html'), html)
  writeFileSync(join(siteDir, 'assets/options.css'), optionsCss)
  writeFileSync(join(siteDir, 'assets/options.js'), optionsJs(menu))
  const files = ['options/index.html', 'assets/options.css', 'assets/options.js']
  const hp = join(siteDir, '_headers')
  if (existsSync(hp)) {
    const h = readFileSync(hp, 'utf8')
    const block = h.match(/(^|\n)(\/quote\/\*\n(?: {2}.*\n?)+)/)
    if (block && !h.includes('/options/*')) { writeFileSync(hp, h.replace(block[2], `${block[2].replace(/\n?$/, '\n')}\n${block[2].replace('/quote/*', '/options/*')}`)); files.push('_headers') }
  }
  const sp = join(siteDir, 'sitemap.xml')
  if (existsSync(sp)) {
    const s = readFileSync(sp, 'utf8')
    const loc = s.match(/<url>\s*<loc>([^<]*)\/quote\/<\/loc>[\s\S]*?<\/url>/)
    if (loc && !s.includes('/options/')) { writeFileSync(sp, s.replace(loc[0], `${loc[0]}\n  ${loc[0].replace('/quote/', '/options/')}`)); files.push('sitemap.xml') }
  }
  return files
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined }
  const site = arg('--site'), menuPath = arg('--menu')
  if (!site || !menuPath) { console.error('usage: node sitegen/options.mjs --site <built site dir> --menu <menu.json>'); process.exit(2) }
  try {
    const files = addOptionsPage(site, JSON.parse(readFileSync(menuPath, 'utf8')))
    console.log(`wrote ${files.join(', ')} in ${site}`)
  } catch (err) { console.error(err.message); process.exit(1) }
}
