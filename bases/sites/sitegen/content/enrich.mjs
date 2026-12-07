/**
 * Content layer of the sitegen formula: turns a researched niche pack (research/<niche>.json) into page content on top of a site that
 * sitegen has already built. It only adds files and rewrites copy in the built pages; sitegen itself is untouched, so it keeps working
 * while the generator is being rebuilt. Everything it writes uses the site's own colour/type tokens (var(--bg), --ink, --btn ...).
 *
 *   enrich(siteDir, { biz, pack, cfg, credits })
 *     biz     the business JSON the site was built from
 *     pack    the niche pack (hero promises, trust strip, how it works, FAQ, services, emergency flow, proof themes)
 *     cfg     { promise: 0, flow: { slug: 'emergency'|'book', nav, cta }, rating: { value, count }, photos: { hero, how, proof, services: { slug: role } } }
 *     credits sitegen/content/sites/<slug>/credits.json contents (photos already copied into <siteDir>/assets/photos)
 *
 * Added to the home page: a promise headline in the customers' register, a trust strip answering the top fears, the how-it-works steps,
 * a sample-only proof block (rating figures and themes, never invented quotes, names or avatars), the FAQ, and a fast-help band.
 * New pages: /services/<slug>/ with real detail per service, /faq/, /emergency/ or /book/ (client-side triage, no network), /credits/.
 * Nothing is hidden behind scroll reveals: every section is visible without JavaScript.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const digits = (p) => String(p ?? '').replace(/\D/g, '')
const pretty = (p) => { const d = digits(p).replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(p ?? '') }
const tel = (p) => `tel:${digits(p).length === 10 ? '+1' : '+'}${digits(p)}`

const ICONS = {
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  broom: '<path d="M14 3l-4 8M8 11l-3 3 5 7 7-3 1-5z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
  phone: '<path d="M6 3h4l2 5-2.5 1.5a11 11 0 005 5L16 12l5 2v4a2 2 0 01-2 2A16 16 0 014 5a2 2 0 012-2z"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
}
const ICON_ORDER = ['shield', 'doc', 'clock', 'broom', 'key', 'home']
const icon = (n, cls = 'cx-ic') => `<svg class="${cls}" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] ?? ICONS.shield}</svg>`

/** Same balanced line split as the generator's mask-line headline, so the swapped headline animates like the original. */
function maskLines(text) {
  const words = String(text).trim().split(/\s+/)
  const n = words.length <= 3 ? 1 : words.length <= 6 || text.length < 30 ? 2 : 3
  const per = Math.ceil(words.length / n)
  const out = []
  for (let i = 0; i < n; i++) out.push(words.slice(i * per, (i + 1) * per).join(' '))
  return out.filter(Boolean).map((l, i) => `<span class="ln k${Math.min(i, 3)}"><span>${esc(l)}</span></span>`).join('')
}

// ---------------------------------------------------------------- images
function variants(siteDir, role) {
  const dir = join(siteDir, 'assets/photos')
  const src = join(dir, `${role}.jpg`)
  if (!existsSync(src)) return null
  const dims = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', src]).toString()
  const W = Number(dims.match(/pixelWidth: (\d+)/)[1]), H = Number(dims.match(/pixelHeight: (\d+)/)[1])
  const made = { 2000: `/assets/photos/${role}.jpg` }
  for (const w of [640, 1280]) {
    const f = join(dir, `${role}-${w}.jpg`)
    if (!existsSync(f)) execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '78', '--resampleWidth', String(w), src, '--out', f], { stdio: 'ignore' })
    made[w] = `/assets/photos/${role}-${w}.jpg`
  }
  return { W, H, made }
}
function img(siteDir, credits, role, { sizes = '100vw', cls = '', eager = false, ratio } = {}) {
  const v = variants(siteDir, role)
  const c = credits?.photos?.find((p) => p.role === role)
  if (!v || !c) return ''
  const w = v.W, h = ratio ? Math.round(w / ratio) : v.H
  return `<img class="${cls}" src="${v.made[1280]}" srcset="${v.made[640]} 640w, ${v.made[1280]} 1280w, ${v.made[2000]} ${Math.min(v.W, 2000)}w" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(c.alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
}

// ---------------------------------------------------------------- page shell
function shell(siteDir) {
  const s = readFileSync(join(siteDir, 'services/index.html'), 'utf8')
  const head = s.slice(0, s.indexOf('<main'))
  const foot = s.slice(s.indexOf('</main>') + '</main>'.length)
  return { head, foot }
}
function pageHtml({ head, foot }, { title, desc, path, body, ld }) {
  let h = head
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(desc)}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, (m, a, b) => `${a}${esc((m.match(/href="([^"]*)"/)[1].replace(/\/[^/]*$/, '') || '') + path)}${b}`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(desc)}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, (m, a, b) => `${a}${esc((m.match(/content="([^"]*)"/)[1].replace(/\/[^/]*$/, '') || '') + path)}${b}`)
    .replace(/ aria-current="page"/g, '')
    .replace('</head>', `<link rel="stylesheet" href="/assets/content.css">${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}</head>`)
  return `${h}<main id="main">${body}</main>${foot}`
}

// ---------------------------------------------------------------- blocks
const callBtn = (biz, cls = 'btn btn-call') => `<a class="${cls}" href="${tel(biz.telephone)}">Call ${esc(pretty(biz.telephone))}</a>`

function trustStrip(pack) {
  return `<section class="cx cx-trust" aria-label="What you can count on"><div class="wrap"><ul>${pack.trustStrip.slice(0, 4).map((t, i) => `<li>${icon(ICON_ORDER[i % ICON_ORDER.length])}<strong>${esc(t.title)}</strong><span>${esc(t.text)}</span></li>`).join('')}</ul></div></section>`
}

function howItWorks(pack, photo, flowHref, flowLabel) {
  const steps = pack.howItWorks.slice(0, 5)
  return `<section class="cx cx-how" id="how-it-works"><div class="wrap"><div class="cx-head"><p class="cx-eyebrow">How it works</p><h2>${esc(pack.howTitle ?? 'From the first call to a job you can check')}</h2></div>
<div class="cx-how-grid${photo ? ' has-photo' : ''}">${photo ? `<figure class="cx-how-photo">${photo}</figure>` : ''}<ol>${steps.map((s, i) => `<li><span class="cx-n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div></li>`).join('')}</ol></div>
${flowHref ? `<p class="cx-more"><a href="${flowHref}">${esc(flowLabel)} <span aria-hidden="true">→</span></a></p>` : ''}</div></section>`
}

function faqBlock(items, { id = 'faq', title = 'Questions people ask before they call', lead = '', biz, all = false } = {}) {
  return `<section class="cx cx-faq" id="${id}"><div class="wrap cx-faq-in"><div class="cx-head"><p class="cx-eyebrow">Straight answers</p><h2>${esc(title)}</h2>${lead ? `<p>${esc(lead)}</p>` : ''}<p class="cx-faq-cta">${callBtn(biz)}${all ? '' : ' <a class="btn btn-ghost" href="/faq/">All questions</a>'}</p></div>
<div class="cx-qa">${items.map((q, i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join('')}</div></div></section>`
}

function proofBlock(pack, rating, biz) {
  const themes = pack.proof?.themes?.slice(0, 4) ?? []
  const stars = '<svg viewBox="0 0 120 22" width="120" height="22" aria-hidden="true" fill="currentColor">' + [0, 1, 2, 3, 4].map((i) => `<path transform="translate(${i * 24 + 1} 1)" d="M10 1l2.8 6 6.5.7-4.9 4.4 1.4 6.4L10 15.2 4.2 18.5l1.4-6.4L.7 7.7 7.2 7z"/>`).join('') + '</svg>'
  return `<section class="cx cx-proof" id="proof"><div class="wrap cx-proof-in"><div class="cx-score"><p class="cx-eyebrow">What customers say</p><p class="cx-big">${esc(rating.value)}<small>/ 5</small></p>${stars}<p class="cx-score-n">${esc(rating.count)} Google reviews</p><p class="cx-sample-note"><b>Sample figures.</b> ${esc(biz.name)} is fictional, so this rating and count are illustrative. A live site shows the business's own Google rating, its real review count and a link to read them.</p></div>
<ul class="cx-themes">${themes.map((t) => `<li><strong>${esc(t.theme)}</strong><span>${esc(t.line)}</span></li>`).join('')}</ul></div></section>`
}

function flowBand(pack, biz, href, kind) {
  const e = pack.emergency
  return `<section class="cx cx-emerg" aria-label="${kind === 'book' ? 'Book a tour' : 'Emergency help'}"><div class="wrap cx-emerg-in"><div>${icon(kind === 'book' ? 'key' : 'alert', 'cx-ic big')}<h2>${esc(e.headline)}</h2><p>${esc(e.lead)}</p></div><div class="cx-emerg-btns">${callBtn(biz)}<a class="btn btn-ghost" href="${href}">${kind === 'book' ? 'Plan your tour' : 'Get help steps'}</a></div></div></section>`
}

// ---------------------------------------------------------------- pages
function servicePage(ctx, svc, others, photoRole) {
  const { siteDir, credits, biz, pack } = ctx
  const photo = photoRole ? img(siteDir, credits, photoRole, { sizes: '(min-width:72rem) 72rem, 100vw', cls: 'cx-svc-img', eager: true, ratio: 2.2 }) : ''
  const detail = (svc.detail ?? []).map((p) => `<p>${esc(p)}</p>`).join('')
  const body = `<article class="cx-svc">
<header class="cx-svc-hero wrap"><nav class="cx-crumb" aria-label="Breadcrumb"><a href="/services/">Services</a> <span aria-hidden="true">/</span> <span>${esc(svc.name)}</span></nav><h1>${esc(svc.name)}</h1><p class="cx-lede">${esc(svc.summary)}</p></header>
${photo ? `<figure class="cx-svc-fig wrap">${photo}</figure>` : ''}
<div class="wrap cx-svc-grid"><div class="cx-svc-main">
${svc.signs?.length ? `<h2>What you might be noticing</h2><ul class="cx-signs">${svc.signs.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
<h2>What this involves</h2>${detail}
${svc.steps?.length ? `<h2>What happens on the visit</h2><ol class="cx-steps">${svc.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
${svc.faq?.length ? `<h2>Common questions</h2><div class="cx-qa">${svc.faq.map((q) => `<details><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join('')}</div>` : ''}
</div><aside class="cx-aside"><div class="cx-card"><h2>${esc(ctx.cfg.asideTitle ?? 'Talk to a person')}</h2><p>${esc(ctx.cfg.asideText ?? 'Describe what is happening and we will tell you what the visit looks like and what to expect before anything starts.')}</p><p>${callBtn(biz)}</p><p><a class="btn btn-ghost" href="/quote/">Get a quote</a></p></div>
<div class="cx-card"><h2>Other services</h2><ul class="cx-links">${others.map((o) => `<li><a href="/services/${o.slug}/">${esc(o.name)}</a></li>`).join('')}</ul></div></aside></div></article>`
  return pageHtml(ctx.shell, { title: `${svc.name} | ${biz.name}`, desc: `${svc.summary} ${biz.name}.`.slice(0, 190), path: `/services/${svc.slug}/`, body })
}

function servicesIndex(ctx, svcs) {
  const { siteDir, credits, biz, pack, cfg } = ctx
  const cards = svcs.map((s) => {
    const role = cfg.photos?.services?.[s.slug]
    const im = role ? img(siteDir, credits, role, { sizes: '(min-width:60rem) 24rem, 90vw', cls: 'cx-card-img', ratio: 1.5 }) : ''
    return `<li class="cx-svc-card"><a href="/services/${s.slug}/">${im ? `<figure>${im}</figure>` : ''}<div><h2>${esc(s.name)}</h2><p>${esc(s.summary)}</p>${s.signs?.length ? `<p class="cx-signs-line"><b>Sounds like:</b> ${esc(s.signs.slice(0, 2).join(' · '))}</p>` : ''}<span class="cx-go">See the detail <span aria-hidden="true">→</span></span></div></a></li>`
  }).join('')
  const body = `<section class="cx cx-svc-index"><div class="wrap"><header class="cx-head"><p class="cx-eyebrow">Services</p><h1>${esc(cfg.servicesTitle ?? 'What we do, and what it involves')}</h1><p>${esc(cfg.servicesLead ?? '')}</p></header><ul class="cx-svc-cards">${cards}</ul></div></section>
${faqBlock(pack.faq.slice(0, 4), { biz, lead: '' })}`
  return pageHtml(ctx.shell, { title: `Services | ${biz.name}`, desc: `${svcs.map((s) => s.name).join(', ')} from ${biz.name}.`.slice(0, 190), path: '/services/', body })
}

function faqPage(ctx) {
  const { biz, pack } = ctx
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: pack.faq.map((q) => ({ '@type': 'Question', name: q.q, acceptedAnswer: { '@type': 'Answer', text: q.a } })) }
  const body = faqBlock(pack.faq, { id: 'faq', title: ctx.cfg.faqTitle ?? 'Questions people ask before they hire', lead: ctx.cfg.faqLead ?? '', biz, all: true }) +
    (pack.objections?.length ? `<section class="cx cx-obj"><div class="wrap"><div class="cx-head"><p class="cx-eyebrow">Worried about</p><h2>The things people tell us they dread</h2></div><ul>${pack.objections.map((o) => `<li><strong>${esc(o.objection)}</strong><span>${esc(o.reply)}</span></li>`).join('')}</ul></div></section>` : '')
  return pageHtml(ctx.shell, { title: `Questions and answers | ${biz.name}`, desc: `Straight answers to what people ask before hiring ${biz.name}.`, path: '/faq/', body, ld })
}

function flowPage(ctx, kind) {
  const { biz, pack, cfg, siteDir, credits } = ctx
  const e = pack.emergency
  const photoRole = cfg.photos?.flow
  const photo = photoRole ? img(siteDir, credits, photoRole, { sizes: '(min-width:60rem) 28rem, 90vw', cls: 'cx-flow-img', ratio: 1.3 }) : ''
  const body = `<section class="cx cx-flow"><div class="wrap cx-flow-in">
<header class="cx-head cx-flow-head"><p class="cx-eyebrow">${kind === 'book' ? 'Book' : 'Fast help'}</p><h1>${esc(e.headline)}</h1><p class="cx-lede">${esc(e.lead)}</p><p>${callBtn(biz)}</p></header>
<div class="cx-flow-grid">
<form class="cx-triage" data-triage data-phone="${esc(pretty(biz.telephone))}" aria-labelledby="triage-h"><h2 id="triage-h">${kind === 'book' ? 'Tell us what you are looking for' : 'Tell us what is happening'}</h2><p class="cx-hint">Nothing is sent from this page. It builds a short note you can read out on the phone or copy.</p>
${e.triage.map((q, i) => `<label class="cx-q"><span>${esc(q)}</span><input type="text" name="q${i}" autocomplete="off" data-q="${esc(q)}"></label>`).join('')}
<div class="cx-triage-actions"><button type="button" class="btn btn-ghost" data-build>Build my note</button>${callBtn(biz)}</div>
<div class="cx-note" data-note hidden><h3>Your note</h3><pre data-note-text></pre><button type="button" class="btn btn-ghost" data-copy>Copy note</button> <span data-copied hidden>Copied</span></div></form>
<aside class="cx-wait"><h2>${kind === 'book' ? 'Before the first tour' : 'While you wait'}</h2>${photo ? `<figure>${photo}</figure>` : ''}<ul>${e.whileYouWait.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></aside>
</div></div></section>
<script src="/assets/content.js" defer></script>`
  return pageHtml(ctx.shell, { title: `${kind === 'book' ? 'Book' : 'Emergency help'} | ${biz.name}`, desc: e.lead.slice(0, 190), path: `/${kind === 'book' ? 'book' : 'emergency'}/`, body })
}

function creditsPage(ctx) {
  const { credits, biz } = ctx
  const rows = credits.photos.map((p) => `<li><strong>${esc(p.role)}</strong>: photo by <a href="${esc(p.photographerUrl ?? p.sourceUrl)}" rel="noopener noreferrer">${esc(p.photographer)}</a> on <a href="${esc(p.sourceUrl)}" rel="noopener noreferrer">${esc(p.source === 'pexels' ? 'Pexels' : 'Unsplash')}</a>, ${esc(p.licence)}.</li>`).join('')
  const body = `<section class="cx cx-credits"><div class="wrap"><div class="cx-head"><p class="cx-eyebrow">Credits</p><h1>Photo credits</h1><p>${esc(biz.name)} is a sample, so every photo on it is free-licence stock. On a live site these are replaced by the business's own job photos. The same list is in <a href="/assets/photos/credits.json">credits.json</a>.</p></div><ul class="cx-credit-list">${rows}</ul></div></section>`
  return pageHtml(ctx.shell, { title: `Photo credits | ${biz.name}`, desc: 'Photo credits and licences for the stock images on this sample site.', path: '/credits/', body })
}

// ---------------------------------------------------------------- home rewrite
function swapHero(html, promise) {
  let done = false
  html = html.replace(/<h1([^>]*)>([\s\S]*?)<\/h1>/, (m, attrs, inner) => {
    done = true
    const sr = inner.match(/^<span class="sr">[\s\S]*?<\/span>/)?.[0] ?? ''
    const a = attrs.replace(/\s*class="[^"]*"/, '')
    return `<h1${promise.headline.length > 30 ? ' class="long"' : ''}${a}>${sr}${maskLines(promise.headline)}</h1>`
  })
  if (!done) return html
  return html.replace(/(<\/h1>\s*)<p class="(lead|fl-p)"([^>]*)>[\s\S]*?<\/p>/, (m, pre, cls, rest) => `${pre}<p class="${cls}"${rest}>${esc(promise.sub)}</p>`)
}

function insertBefore(html, re, block) {
  const i = html.search(re)
  return i < 0 ? html : html.slice(0, i) + block + html.slice(i)
}

function addNavLink(html, href, label) {
  return html.replace(/(<ul class="nav-wide">[\s\S]*?)(<li><a href="\/contact\/">)/, `$1<li><a href="${href}">${esc(label)}</a></li>$2`)
    .replace(/(<details class="menu">[\s\S]*?)(<li><a href="\/contact\/">)/, `$1<li><a href="${href}">${esc(label)}</a></li>$2`)
    .replace(/(<ul class="foot-links">\s*)(<li><a href="\/">)/, `$1$2`)
    .replace(/(<li><a href="\/privacy\/">)/, `<li><a href="/faq/">Questions</a></li><li><a href="${href}">${esc(label)}</a></li><li><a href="/credits/">Photo credits</a></li>$1`)
}

export function enrich(siteDir, { biz, pack, cfg, credits }) {
  const sh = shell(siteDir)
  const ctx = { siteDir, biz, pack, cfg, credits, shell: sh }
  const kind = cfg.flow?.slug === 'book' ? 'book' : 'emergency'
  const flowHref = `/${kind}/`
  const svcs = pack.services.filter((s) => biz.services.some((b) => slugify(b.name) === s.slug))
  const extra = pack.services.filter((s) => !svcs.includes(s) && cfg.extraServices?.includes(s.slug))
  const all = [...svcs, ...extra]

  mkdirSync(join(siteDir, 'assets'), { recursive: true })
  writeFileSync(join(siteDir, 'assets/content.css'), CSS)
  writeFileSync(join(siteDir, 'assets/content.js'), JS)

  // pages
  const put = (path, html) => { mkdirSync(join(siteDir, path), { recursive: true }); writeFileSync(join(siteDir, path, 'index.html'), html) }
  put('services', servicesIndex(ctx, all))
  for (const s of all) put(`services/${s.slug}`, servicePage(ctx, s, all.filter((o) => o !== s), cfg.photos?.services?.[s.slug]))
  put('faq', faqPage(ctx))
  put(kind === 'book' ? 'book' : 'emergency', flowPage(ctx, kind))
  put('credits', creditsPage(ctx))

  // every page: nav + footer links, service anchors → detail pages
  const pages = ['index.html', 'about/index.html', 'contact/index.html', 'quote/index.html', 'privacy/index.html', 'terms/index.html', 'accessibility/index.html', '404.html', 'services/index.html', 'faq/index.html', `${kind === 'book' ? 'book' : 'emergency'}/index.html`, 'credits/index.html', ...all.map((s) => `services/${s.slug}/index.html`)]
  for (const p of pages) {
    const f = join(siteDir, p)
    if (!existsSync(f)) continue
    let h = readFileSync(f, 'utf8')
    h = h.replace(/href="\/services\/#([a-z0-9-]+)"/g, (m, s) => (all.some((x) => x.slug === s) ? `href="/services/${s}/"` : m))
    if (!h.includes(`href="${flowHref}"`) || p === 'index.html') h = addNavLink(h, flowHref, cfg.flow?.nav ?? (kind === 'book' ? 'Book a tour' : 'Emergency help'))
    if (!/content\.css/.test(h)) h = h.replace('</head>', '<link rel="stylesheet" href="/assets/content.css"></head>')
    writeFileSync(f, h)
  }

  // home
  const f = join(siteDir, 'index.html')
  let h = readFileSync(f, 'utf8')
  const promise = pack.heroPromises[cfg.promise ?? 0]
  h = swapHero(h, promise)
  const trust = trustStrip(pack)
  h = insertBefore(h, /<section class="band[^"]*"[^>]*id="services"/, trust)
  const how = howItWorks(pack, cfg.photos?.how ? img(siteDir, credits, cfg.photos.how, { sizes: '(min-width:60rem) 30rem, 90vw', cls: 'cx-how-img', ratio: 0.9 }) : '', flowHref, cfg.flow?.more ?? (kind === 'book' ? 'Plan your first tour' : 'What to do while you wait'))
  const procRe = /<section class="band process2">[\s\S]*?<\/section>/
  h = procRe.test(h) ? h.replace(procRe, how) : insertBefore(h, /<section class="cta/, how)
  const proof = proofBlock(pack, cfg.rating, biz)
  const faq = faqBlock(pack.faq.slice(0, 6), { biz })
  const band = flowBand(pack, biz, flowHref, kind)
  h = insertBefore(h, /<section class="cta/, proof + faq + band)
  writeFileSync(f, h)
  return { pages: all.length + 4, services: all.map((s) => s.slug) }
}

// ---------------------------------------------------------------- styles (tokens only, no hard-coded palette)
const CSS = `.cx{padding:clamp(3rem,7vw,6rem) 0;position:relative}
.cx .wrap{width:min(100% - 2.5rem,var(--max,72rem));margin-inline:auto}
.cx h1,.cx h2,.cx h3,.cx-svc h1,.cx-svc h2{font-family:var(--display);line-height:1.08;margin:0 0 .6em;color:var(--ink)}
.cx h2,.cx-svc h2{font-size:clamp(1.6rem,3.2vw,2.4rem)}
.cx h1,.cx-svc h1{font-size:clamp(2.2rem,5.4vw,4rem)}
.cx p,.cx li,.cx-svc p,.cx-svc li{color:var(--soft);line-height:1.62}
.cx-eyebrow{font-family:var(--mono,var(--body));font-size:.78rem;letter-spacing:.14em;text-transform:uppercase;color:var(--accent-text,var(--link));margin:0 0 .9rem}
.cx-head{max-width:46rem;margin-bottom:2.2rem}.cx-head p{font-size:1.08rem}
.cx-lede{font-size:clamp(1.1rem,2vw,1.35rem);max-width:42rem;color:var(--soft)}
.cx-ic{color:var(--accent-text,var(--link));flex:none}.cx-ic.big{width:44px;height:44px;margin-bottom:.8rem}
.cx-trust{padding:2.2rem 0;border-block:1px solid var(--line);background:var(--alt)}
.cx-trust ul{list-style:none;margin:0;padding:0;display:grid;gap:1.4rem;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr))}
.cx-trust li{display:grid;grid-template-columns:auto 1fr;gap:.2rem .9rem;align-items:start}
.cx-trust li .cx-ic{grid-row:span 2;margin-top:.15rem}.cx-trust strong{font-family:var(--display);color:var(--ink);font-size:1.05rem}.cx-trust span{font-size:.95rem;color:var(--soft)}
.cx-how-grid{display:grid;gap:2.4rem}@media(min-width:60rem){.cx-how-grid.has-photo{grid-template-columns:minmax(0,5fr) minmax(0,6fr);align-items:center}}
.cx-how-photo{margin:0;border-radius:var(--r);overflow:hidden;border:1px solid var(--line)}.cx-how-img{display:block;width:100%;height:100%;min-height:22rem;max-height:36rem;object-fit:cover}
.cx-how ol{list-style:none;margin:0;padding:0;display:grid;gap:1.5rem;counter-reset:s}
.cx-how li{display:grid;grid-template-columns:3.4rem 1fr;gap:1rem;padding-bottom:1.5rem;border-bottom:1px solid var(--line)}.cx-how li:last-child{border:0;padding:0}
.cx-n{font-family:var(--display);font-size:2rem;color:var(--accent-text,var(--link));line-height:1}
.cx-how h3{font-size:1.25rem;margin:0 0 .3rem}.cx-how p{margin:0}
.cx-more{margin:2rem 0 0}.cx-more a{color:var(--accent-text,var(--link));font-weight:600;text-underline-offset:.3em}
.cx-faq{background:var(--alt)}
.cx-faq-in{display:grid;gap:2.2rem}@media(min-width:60rem){.cx-faq-in{grid-template-columns:minmax(0,4fr) minmax(0,7fr);align-items:start}.cx-faq-in .cx-head{position:sticky;top:6rem}}
.cx-faq-cta{display:flex;flex-wrap:wrap;gap:.7rem;margin-top:1.4rem}
.cx-qa details{border-bottom:1px solid var(--line);padding:0}.cx-qa details:first-child{border-top:1px solid var(--line)}
.cx-qa summary{cursor:pointer;list-style:none;padding:1.1rem 2.4rem 1.1rem 0;font-family:var(--display);font-size:1.12rem;color:var(--ink);position:relative;line-height:1.3}
.cx-qa summary::-webkit-details-marker{display:none}
.cx-qa summary::after{content:"+";position:absolute;right:.2rem;top:50%;transform:translateY(-50%);font-size:1.6rem;color:var(--accent-text,var(--link));transition:transform .2s}
.cx-qa details[open] summary::after{transform:translateY(-50%) rotate(45deg)}
.cx-qa details p{margin:0 0 1.2rem;padding-right:2rem;max-width:44rem}
.cx-proof-in{display:grid;gap:2.4rem}@media(min-width:60rem){.cx-proof-in{grid-template-columns:minmax(0,4fr) minmax(0,7fr);align-items:center}}
.cx-big{font-family:var(--display);font-size:clamp(4rem,10vw,7rem);line-height:.95;color:var(--ink);margin:0}.cx-big small{font-size:1.4rem;color:var(--soft);margin-left:.4rem}
.cx-score svg{color:var(--accent-text,var(--link));display:block;margin:.6rem 0}.cx-score-n{margin:.2rem 0 1rem;color:var(--ink)!important}
.cx-sample-note{font-size:.85rem;border-left:3px solid var(--line);padding-left:.8rem;max-width:26rem}
.cx-themes{list-style:none;margin:0;padding:0;display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr))}
.cx-themes li{background:var(--card,var(--alt));border:1px solid var(--line);border-radius:var(--r);padding:1.3rem;display:flex;flex-direction:column;gap:.5rem}
.cx-themes strong{font-family:var(--display);color:var(--ink);font-size:1.12rem}.cx-themes span{font-size:.97rem}
.cx-emerg{background:var(--deep,var(--alt));padding:clamp(2.4rem,5vw,4rem) 0;border-block:1px solid var(--line)}
.cx-emerg h2,.cx-emerg h1{color:var(--on-deep,var(--ink))}.cx-emerg p{color:var(--soft-deep,var(--soft))}
.cx-emerg-in{display:grid;gap:1.6rem;align-items:center}@media(min-width:56rem){.cx-emerg-in{grid-template-columns:1fr auto}}
.cx-emerg-in p{max-width:40rem;margin:0}.cx-emerg-btns{display:flex;flex-wrap:wrap;gap:.7rem}
.cx-obj ul{list-style:none;margin:0;padding:0;display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(17rem,1fr))}
.cx-obj li{border-top:2px solid var(--accent,var(--btn));padding-top:.9rem;display:flex;flex-direction:column;gap:.4rem}.cx-obj strong{font-family:var(--display);color:var(--ink);font-size:1.1rem}
.cx-svc-index .cx-head{margin-top:1rem}
.cx-svc-cards{list-style:none;margin:0;padding:0;display:grid;gap:1.4rem;grid-template-columns:repeat(auto-fill,minmax(19rem,1fr))}
.cx-svc-card a{display:flex;flex-direction:column;height:100%;background:var(--card,var(--alt));border:1px solid var(--line);border-radius:var(--r);overflow:hidden;text-decoration:none;color:inherit;transition:transform .2s,border-color .2s}
.cx-svc-card a:hover,.cx-svc-card a:focus-visible{transform:translateY(-3px);border-color:var(--accent,var(--btn))}
.cx-svc-card figure{margin:0;aspect-ratio:3/2;overflow:hidden}.cx-card-img{width:100%;height:100%;object-fit:cover;display:block}
.cx-svc-card div{padding:1.2rem 1.3rem 1.4rem;display:flex;flex-direction:column;gap:.4rem;flex:1}.cx-svc-card h2{font-size:1.35rem;margin:0}.cx-svc-card p{margin:0;font-size:.97rem}
.cx-signs-line{font-size:.88rem!important}.cx-signs-line b{color:var(--ink)}.cx-go{margin-top:auto;padding-top:.6rem;color:var(--accent-text,var(--link));font-weight:600}
.cx-svc{padding:clamp(2rem,5vw,4rem) 0 clamp(3rem,6vw,5rem)}.cx-svc .wrap{width:min(100% - 2.5rem,var(--max,72rem));margin-inline:auto}
.cx-crumb{font-size:.9rem;color:var(--soft);margin-bottom:1rem}.cx-crumb a{color:var(--soft)}
.cx-svc-hero{margin-bottom:1.6rem}.cx-svc-fig{margin:0 auto 2.4rem;border-radius:var(--r);overflow:hidden;border:1px solid var(--line)}
.cx-svc-img{display:block;width:100%;height:auto;max-height:34rem;object-fit:cover;aspect-ratio:2.2/1}
.cx-svc-grid{display:grid;gap:2.4rem}@media(min-width:60rem){.cx-svc-grid{grid-template-columns:minmax(0,8fr) minmax(0,4fr);align-items:start}.cx-aside{position:sticky;top:6rem}}
.cx-svc-main h2{margin-top:2.2rem}.cx-svc-main h2:first-child{margin-top:0}.cx-svc-main p{max-width:44rem;font-size:1.05rem}
.cx-signs,.cx-steps{margin:0 0 1rem;padding-left:1.2rem;max-width:44rem}.cx-signs li,.cx-steps li{margin:.4rem 0}.cx-signs li::marker{color:var(--accent-text,var(--link))}.cx-steps li::marker{color:var(--accent-text,var(--link));font-weight:700}
.cx-card{background:var(--card,var(--alt));border:1px solid var(--line);border-radius:var(--r);padding:1.4rem;margin-bottom:1rem}.cx-card h2{font-size:1.3rem}.cx-card p{margin:.4rem 0 .8rem}
.cx-links{list-style:none;margin:0;padding:0}.cx-links li{border-bottom:1px solid var(--line)}.cx-links a{display:block;padding:.65rem 0;color:var(--ink);text-decoration:none}.cx-links a:hover{color:var(--accent-text,var(--link))}
.cx-flow-in .cx-head{margin-bottom:1.6rem}.cx-flow-grid{display:grid;gap:2rem}@media(min-width:60rem){.cx-flow-grid{grid-template-columns:minmax(0,7fr) minmax(0,5fr);align-items:start}}
.cx-triage{background:var(--card,var(--alt));border:1px solid var(--line);border-radius:var(--r);padding:1.6rem}
.cx-hint{font-size:.9rem}.cx-q{display:grid;gap:.35rem;margin:1rem 0}.cx-q span{color:var(--ink);font-weight:600}
.cx-q input{width:100%;padding:.8rem .9rem;border-radius:calc(var(--r) * .8);border:1px solid var(--line);background:var(--field,var(--bg));color:var(--on-field,var(--ink));font:inherit}
.cx-q input:focus-visible{outline:2px solid var(--accent,var(--btn));outline-offset:2px}
.cx-triage-actions{display:flex;flex-wrap:wrap;gap:.7rem;margin-top:1.2rem}
.cx-note{margin-top:1.4rem;border-top:1px solid var(--line);padding-top:1rem}.cx-note pre{white-space:pre-wrap;font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:calc(var(--r) * .8);padding:1rem;margin:.6rem 0 1rem}
.cx-wait h2{font-size:1.4rem}.cx-wait figure{margin:0 0 1.2rem;border-radius:var(--r);overflow:hidden;border:1px solid var(--line)}.cx-flow-img{display:block;width:100%;height:auto;object-fit:cover}
.cx-wait ul{margin:0;padding-left:1.2rem}.cx-wait li{margin:.55rem 0}.cx-wait li::marker{color:var(--accent-text,var(--link))}
.cx-credit-list{list-style:none;padding:0;margin:0;display:grid;gap:.7rem;max-width:50rem}.cx-credit-list a{color:var(--accent-text,var(--link))}
`
const JS = `(()=>{const f=document.querySelector('[data-triage]');if(!f)return;const note=f.querySelector('[data-note]'),out=f.querySelector('[data-note-text]');
f.querySelector('[data-build]').addEventListener('click',()=>{const lines=[...f.querySelectorAll('input[data-q]')].filter(i=>i.value.trim()).map(i=>i.dataset.q+' '+i.value.trim());
out.textContent=lines.length?lines.join('\\n'):'Add an answer or two above first.';note.hidden=false});
f.querySelector('[data-copy]').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(out.textContent);f.querySelector('[data-copied]').hidden=false}catch{}});})()`
