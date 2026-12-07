// The premium client template ("studio"): five pages rendered from one site.json. Pure functions, no DOM; the build
// tool (tools/studio-site.mjs) writes static HTML, and public/studio/studio.js only adds behaviour on top, so every
// page reads fully with scripts off, with reduced motion, and while it loads.
//
// A new client = a copy of studio/sample/site.json with its own brand, theme, nav, copy, images, projects and inquiry
// destination, plus its images. Nothing here names the sample client.
import { renderInquiry } from '../public/shared/inquiry.mjs'

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const pad2 = (n) => String(n).padStart(2, '0')

export const PAGES = ['home', 'services', 'work', 'project', 'contact']

/** Where a page lives, relative to the site's base. */
export function pagePath(page, slug) {
  if (page === 'home') return ''
  if (page === 'project') return `work/${slug}/`
  return `${page}/`
}

/** Resolved site: defaults filled in, images and links resolved against the base. */
export function buildSite(raw) {
  const base = raw.base ?? '/'
  const href = (page, slug, hash) => `${base}${pagePath(page, slug)}${hash ? `#${hash}` : ''}`
  const asset = (p) => (/^(https?:)?\//.test(p) ? p : `${base}${p}`)
  const img = (key) => {
    const i = raw.images?.[key]
    if (!i) throw new Error(`image "${key}" is not in images`)
    return { key, src: asset(i.src), small: i.small ? asset(i.small) : null, alt: i.alt ?? '', w: i.size?.[0] ?? 2000, h: i.size?.[1] ?? 1131 }
  }
  const services = (raw.services ?? []).map((s, i) => ({ ...s, n: pad2(i + 1), href: href('services', null, s.slug), image: s.image ? img(s.image) : null }))
  const projects = (raw.projects ?? []).map((p, i) => ({
    ...p,
    n: pad2(i + 1),
    href: href('project', p.slug),
    cover: img(p.cover),
    gallery: (p.gallery ?? [p.cover]).map(img),
    compare: p.compare ? { ...p.compare, before: img(p.compare.before), after: img(p.compare.after) } : null,
    serviceName: services.find((s) => s.slug === p.service)?.name ?? p.category,
  }))
  return { raw, base, href, asset, img, services, projects, brand: raw.brand, home: raw.home ?? {}, contact: raw.contact ?? {}, inquiry: raw.inquiry ?? {} }
}

/** Data checks. Returns { errors, warnings } (what a client is still missing goes in warnings). */
export function validateStudio(raw) {
  const errors = []
  const warnings = []
  if (!raw.brand?.name) errors.push('brand.name is missing')
  if (!raw.inquiry?.site) errors.push('inquiry.site is missing: the form needs the kit site id that receives the leads')
  for (const k of ['paper', 'ink', 'muted', 'line', 'accent', 'accentInk']) if (!raw.theme?.palette?.[k]) errors.push(`theme.palette.${k} is missing`)
  const imgs = raw.images ?? {}
  const need = (key, where) => key && !imgs[key] && errors.push(`${where}: image "${key}" is not in images`)
  need(raw.home?.image, 'home.image')
  for (const s of raw.services ?? []) need(s.image, `services.${s.slug}.image`)
  const slugs = new Set()
  for (const p of raw.projects ?? []) {
    if (!/^[a-z0-9-]+$/.test(p.slug ?? '')) errors.push(`project "${p.title}": slug must be lower-case letters, digits and dashes`)
    if (slugs.has(p.slug)) errors.push(`project slug "${p.slug}" is used twice`)
    slugs.add(p.slug)
    need(p.cover, `projects.${p.slug}.cover`)
    for (const g of p.gallery ?? []) need(g, `projects.${p.slug}.gallery`)
    if (p.compare) for (const k of ['before', 'after']) p.compare[k] ? need(p.compare[k], `projects.${p.slug}.compare.${k}`) : errors.push(`projects.${p.slug}.compare.${k} is missing`)
    if ((p.gallery ?? []).length < 3) warnings.push(`projects.${p.slug}: ${(p.gallery ?? []).length} photo(s); a case study reads best with 3 to 8`)
    if (p.service && !(raw.services ?? []).some((s) => s.slug === p.service)) errors.push(`projects.${p.slug}.service "${p.service}" is not a service`)
  }
  for (const [k, i] of Object.entries(imgs)) if (!i.alt) warnings.push(`images.${k} has no alt text`)
  if (raw.home?.featured && !slugs.has(raw.home.featured)) errors.push(`home.featured "${raw.home.featured}" is not a project`)
  if (!raw.contact?.email && !raw.contact?.phone) warnings.push('contact has no email or phone: the form error message has nothing to offer instead')
  if (raw.sample) warnings.push('sample: true: pages carry the sample note and noindex; set false for a real client')
  return { errors, warnings }
}

// ------------------------------------------------------------------------------------------------ pieces

const pic = (im, { sizes = '100vw', eager = false, cls = '' } = {}) =>
  `<img${cls ? ` class="${cls}"` : ''} src="${esc(im.small ?? im.src)}"${im.small ? ` srcset="${esc(im.small)} 960w, ${esc(im.src)} 2000w" sizes="${esc(sizes)}"` : ''} alt="${esc(im.alt)}" width="${im.w}" height="${im.h}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`

const label = (t) => `<p class="st-label">${esc(t)}</p>`
const arrow = '<svg class="st-arrow" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'

function header(s, page) {
  const nav = (s.raw.nav ?? []).map((n) => `<a href="${esc(s.href(n.page, n.slug, n.hash))}"${n.page === page && !n.hash ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`).join('')
  const cta = s.raw.cta
  return `<a class="st-skip" href="#main">Skip to content</a>
<header class="st-top" id="st-top">
  <a class="st-brand" href="${esc(s.href('home'))}"><b>${esc(s.brand.name)}</b>${s.brand.descriptor ? `<span>${esc(s.brand.descriptor)}</span>` : ''}</a>
  <nav class="st-nav" id="st-nav" data-nav aria-label="Main">${nav}${cta ? `<a class="st-nav-cta" href="${esc(s.href(cta.page))}">${esc(cta.label)}</a>` : ''}</nav>
  ${cta ? `<a class="st-btn st-top-cta" href="${esc(s.href(cta.page))}">${esc(cta.label)}</a>` : ''}
  <button type="button" class="st-menu" data-nav-toggle="(max-width: 900px)" aria-controls="st-nav" aria-expanded="false"><span class="st-sr">Menu</span><i></i><i></i></button>
</header>`
}

function footer(s) {
  const c = s.contact
  return `<footer class="st-foot">
  <div class="st-foot-in">
    <div class="st-foot-brand"><b>${esc(s.brand.name)}</b><p>${esc(s.brand.tagline ?? '')}</p></div>
    <div><p class="st-label">Pages</p><ul>${(s.raw.nav ?? []).map((n) => `<li><a href="${esc(s.href(n.page, n.slug, n.hash))}">${esc(n.label)}</a></li>`).join('')}</ul></div>
    <div><p class="st-label">Contact</p><ul>${c.email ? `<li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : ''}${c.phone ? `<li><a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a></li>` : ''}${c.area ? `<li>${esc(c.area)}</li>` : ''}${s.brand.location ? `<li>${esc(s.brand.location)}</li>` : ''}</ul></div>
  </div>
  ${s.raw.sample ? `<p class="st-sample">${esc(s.raw.sampleNote ?? 'Sample content.')}</p>` : ''}
</footer>`
}

function ctaBand(s, title, body, topic) {
  const q = topic ? `?topic=${encodeURIComponent(topic)}` : ''
  return `<section class="st-band" aria-labelledby="st-band-title"><div class="st-wrap st-band-in rv">
  <h2 id="st-band-title">${esc(title)}</h2>${body ? `<p>${esc(body)}</p>` : ''}
  <a class="st-btn st-btn-light" href="${esc(s.href('contact'))}${q}">${esc(s.raw.cta?.label ?? 'Get in touch')}${arrow}</a>
</div></section>`
}

/** The project index: a ruled list that shows each project's photo beside the pointer on desktop, cards on phones. */
function workList(s, projects) {
  return `<ol class="st-index" data-index>${projects
    .map(
      (p) => `<li class="rv" data-cat="${esc(p.category)}"><a href="${esc(p.href)}">
  <span class="st-index-n">${esc(p.n)}</span>
  <span class="st-index-thumb">${pic(p.cover, { sizes: '(max-width: 900px) 100vw, 30vw' })}</span>
  <span class="st-index-title">${esc(p.title)}</span>
  ${p.summary ? `<span class="st-index-sum">${esc(p.summary)}</span>` : ''}
  <span class="st-index-meta">${esc(p.category)}${p.place ? ` · ${esc(p.place)}` : ''}</span>
  ${arrow}
</a></li>`,
    )
    .join('')}</ol>`
}

function faq(items) {
  return `<ol class="st-faq">${items.map((f, i) => `<li class="rv"><details${i === 0 ? ' open' : ''}><summary><span class="st-faq-n">${pad2(i + 1)}</span><span>${esc(f.q)}</span><i aria-hidden="true"></i></summary><p>${esc(f.a)}</p></details></li>`).join('')}</ol>`
}

function process(steps) {
  return `<ol class="st-steps">${steps.map((p, i) => `<li class="rv"><span class="st-steps-n">${pad2(i + 1)}</span><h3>${esc(p.name)}</h3><p>${esc(p.body)}</p></li>`).join('')}</ol>`
}

// ------------------------------------------------------------------------------------------------ pages

export function renderHome(s) {
  const h = s.home
  const hero = s.img(h.image)
  const feat = s.projects.find((p) => p.slug === h.featured)
  return `<section class="st-hero" aria-labelledby="st-hero-title">
  <div class="st-hero-media">${pic(hero, { eager: true })}</div>
  <div class="st-hero-shade"></div>
  <div class="st-wrap st-hero-copy">
    <p class="st-label st-label-light">${esc(s.brand.location || s.brand.descriptor || '')}</p>
    <h1 id="st-hero-title">${esc(h.title)}</h1>
    <p class="st-lede">${esc(h.lede)}</p>
    <div class="st-cta"><a class="st-btn st-btn-light" href="${esc(s.href('work'))}">See the work${arrow}</a><a class="st-btn st-btn-line" href="${esc(s.href('contact'))}">${esc(s.raw.cta?.label ?? 'Contact')}</a></div>
  </div>
  ${feat ? `<a class="st-hero-feat" href="${esc(feat.href)}"><span class="st-label st-label-light">Featured project</span><b>${esc(feat.title)}</b><span>${esc(feat.category)}${feat.place ? ` · ${esc(feat.place)}` : ''}</span>${arrow}</a>` : ''}
</section>

<section class="st-statement" id="studio" aria-labelledby="st-studio-title"><div class="st-wrap">
  <p class="st-big rv">${esc(h.statement)}</p>
  <div class="st-split rv">${label('The studio')}<div><h2 id="st-studio-title">${esc(h.studioTitle)}</h2><p>${esc(h.studioBody)}</p></div></div>
</div></section>

<section class="st-sec" aria-labelledby="st-work-title"><div class="st-wrap">
  <div class="st-head rv">${label('Work')}<h2 id="st-work-title">${esc(h.workTitle ?? 'Selected work')}</h2><a class="st-link" href="${esc(s.href('work'))}">All projects${arrow}</a></div>
  ${workList(s, s.projects)}
</div></section>

<section class="st-sec st-tint" aria-labelledby="st-svc-title"><div class="st-wrap st-sticky-split">
  <div class="st-sticky rv">${label('Services')}<h2 id="st-svc-title">${esc(h.servicesTitle ?? 'Services')}</h2><a class="st-link" href="${esc(s.href('services'))}">How we work${arrow}</a></div>
  <ol class="st-svc">${s.services.map((v) => `<li class="rv"><a href="${esc(v.href)}"><span class="st-svc-n">${esc(v.n)}</span><span><b>${esc(v.name)}</b><span>${esc(v.summary)}</span></span>${arrow}</a></li>`).join('')}</ol>
</div></section>

<section class="st-sec" aria-labelledby="st-proc-title"><div class="st-wrap">
  <div class="st-head rv">${label('Process')}<h2 id="st-proc-title">${esc(h.processTitle ?? 'Process')}</h2></div>
  ${process(h.process ?? [])}
</div></section>

${h.faq?.length ? `<section class="st-sec st-tint" aria-labelledby="st-faq-title"><div class="st-wrap st-sticky-split">
  <div class="st-sticky rv">${label('Questions')}<h2 id="st-faq-title">${esc(h.faqTitle ?? 'Questions')}</h2></div>
  ${faq(h.faq)}
</div></section>` : ''}

${ctaBand(s, h.ctaTitle, h.ctaBody)}`
}

export function renderServices(s) {
  const h = s.home
  return `<section class="st-page-head"><div class="st-wrap">
  ${label('Services')}<h1>${esc(h.servicesTitle ?? 'Services')}</h1><p class="st-lede">${esc(s.brand.tagline ?? '')}</p>
  <nav class="st-chips" aria-label="Services">${s.services.map((v) => `<a href="#${esc(v.slug)}">${esc(v.name)}</a>`).join('')}</nav>
</div></section>
${s.services
  .map((v, i) => {
    const work = s.projects.filter((p) => p.service === v.slug)
    return `<section class="st-sec st-service${i % 2 ? ' st-flip' : ''}" id="${esc(v.slug)}" aria-labelledby="st-s-${esc(v.slug)}"><div class="st-wrap st-service-in">
  ${v.image ? `<figure class="st-service-fig rv">${pic(v.image, { sizes: '(max-width: 900px) 100vw, 50vw' })}</figure>` : ''}
  <div class="st-service-copy rv"><p class="st-label">${esc(v.n)}</p><h2 id="st-s-${esc(v.slug)}">${esc(v.name)}</h2><p class="st-lede">${esc(v.summary)}</p><p>${esc(v.body)}</p>
    ${v.includes?.length ? `<ul class="st-includes">${v.includes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <div class="st-cta"><a class="st-btn" href="${esc(s.href('contact'))}?topic=${encodeURIComponent(v.slug)}">Ask about ${esc(v.name.toLowerCase())}${arrow}</a>${work.length ? `<a class="st-link" href="${esc(work[0].href)}">See ${esc(work[0].title)}${arrow}</a>` : ''}</div>
  </div>
</div></section>`
  })
  .join('\n')}
<section class="st-sec st-tint" aria-labelledby="st-proc-title"><div class="st-wrap">
  <div class="st-head rv">${label('Process')}<h2 id="st-proc-title">${esc(h.processTitle ?? 'Process')}</h2></div>
  ${process(h.process ?? [])}
</div></section>
${ctaBand(s, h.ctaTitle, h.ctaBody)}`
}

export function renderWork(s) {
  const cats = [...new Set(s.projects.map((p) => p.category))]
  return `<section class="st-page-head"><div class="st-wrap">
  ${label('Work')}<h1>${esc(s.home.workTitle ?? 'Work')}</h1><p class="st-lede">${esc(`${s.projects.length} projects. Choose one to see how it was made.`)}</p>
  ${cats.length > 1 ? `<div class="st-chips" role="group" aria-label="Filter projects"><button type="button" data-filter="" aria-pressed="true">All</button>${cats.map((c) => `<button type="button" data-filter="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}</div>` : ''}
</div></section>
<section class="st-sec st-sec-tight" aria-label="Projects"><div class="st-wrap">
  <ul class="st-grid" data-grid>${s.projects
    .map(
      (p) => `<li class="rv" data-cat="${esc(p.category)}"><a class="st-card" href="${esc(p.href)}"><figure>${pic(p.cover, { sizes: '(max-width: 700px) 100vw, 50vw' })}</figure><span class="st-card-meta"><span>${esc(p.n)}</span><span>${esc(p.category)}</span></span><b>${esc(p.title)}</b><span class="st-card-sum">${esc(p.summary)}</span></a></li>`,
    )
    .join('')}</ul>
  <p class="st-empty" data-empty hidden>No projects in this category yet.</p>
</div></section>
${ctaBand(s, s.home.ctaTitle, s.home.ctaBody)}`
}

export function renderProject(s, slug) {
  const i = s.projects.findIndex((p) => p.slug === slug)
  if (i < 0) throw new Error(`no project "${slug}"`)
  const p = s.projects[i]
  const next = s.projects[(i + 1) % s.projects.length]
  const facts = [{ label: 'Place', value: p.place }, { label: 'Scope', value: p.scope }, { label: 'Service', value: p.serviceName }, ...(p.facts ?? [])].filter((f) => f.value)
  const story = [
    ['The brief', p.brief],
    ['The approach', p.approach],
    ['The result', p.outcome],
  ].filter(([, t]) => t)
  return `<article aria-labelledby="st-p-title">
<header class="st-case-head"><div class="st-wrap">
  <nav class="st-crumbs" aria-label="Breadcrumb"><a href="${esc(s.href('work'))}">Work</a><span aria-hidden="true">/</span><span aria-current="page">${esc(p.title)}</span></nav>
  <h1 id="st-p-title">${esc(p.title)}</h1><p class="st-lede">${esc(p.summary)}</p>
</div></header>
<figure class="st-case-cover"><a href="${esc(p.cover.src)}" data-gallery="${esc(p.slug)}">${pic(p.cover, { eager: true })}</a></figure>
<section class="st-sec"><div class="st-wrap st-case-body">
  <dl class="st-facts rv">${facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>
  <div class="st-story">${story.map(([t, body]) => `<section class="rv"><h2>${esc(t)}</h2><p>${esc(body)}</p></section>`).join('')}</div>
</div></section>
${compare(p)}
${p.gallery.length > 1 ? `<section class="st-sec st-sec-tight" aria-label="Photographs"><div class="st-wrap"><ul class="st-gallery">${p.gallery
  .slice(1)
  .map((g) => `<li class="rv"><a href="${esc(g.src)}" data-gallery="${esc(p.slug)}">${pic(g, { sizes: '(max-width: 700px) 100vw, 50vw' })}</a></li>`)
  .join('')}</ul></div></section>` : ''}
</article>
${ctaBand(s, `Planning something like ${p.title}?`, s.home.ctaBody, p.service)}
<nav class="st-next" aria-label="Next project"><a class="st-wrap" href="${esc(next.href)}"><span class="st-label">Next project</span><b>${esc(next.title)}</b>${arrow}</a></nav>`
}

/**
 * The case study's proof when the project has one: the same view before and after, one over the other, with a range
 * input as the handle (arrow keys, Home and End move it). Without the script the two photos sit side by side.
 */
function compare(p) {
  const c = p.compare
  if (!c) return ''
  const b = c.beforeLabel ?? 'Before'
  const a = c.afterLabel ?? 'After'
  return `<section class="st-sec st-sec-tight" aria-labelledby="st-cmp-title"><div class="st-wrap st-cmp-wrap rv">
  <div class="st-cmp-head"><h2 id="st-cmp-title">${esc(c.title ?? 'Before and after')}</h2>${c.caption ? `<p>${esc(c.caption)}</p>` : ''}</div>
  <figure class="st-cmp" data-cmp style="--x:50%">
    <div class="st-cmp-pane st-cmp-after">${pic(c.after, { sizes: '(max-width: 900px) 100vw, 1360px' })}<span class="st-cmp-tag">${esc(a)}</span></div>
    <div class="st-cmp-pane st-cmp-before">${pic(c.before, { sizes: '(max-width: 900px) 100vw, 1360px' })}<span class="st-cmp-tag">${esc(b)}</span></div>
    <span class="st-cmp-line" aria-hidden="true"><span></span></span>
    <input class="st-cmp-range" type="range" min="0" max="100" step="1" value="50" aria-label="${esc(`${b} and ${a.toLowerCase()}: how much of the ${b.toLowerCase()} photo shows`)}" aria-valuetext="50% ${esc(b.toLowerCase())}" hidden>
  </figure>
</div></section>`
}

export function renderContact(s) {
  const c = s.contact
  const inq = s.inquiry
  const topics = [...s.services.map((v) => ({ value: v.slug, label: v.name })), ...(inq.other ? [{ value: 'other', label: inq.other }] : [])]
  return `<section class="st-page-head"><div class="st-wrap">
  ${label('Contact')}<h1>${esc(s.home.ctaTitle ?? 'Get in touch')}</h1><p class="st-lede">${esc(s.home.ctaBody ?? '')}</p>
</div></section>
<section class="st-sec st-sec-tight"><div class="st-wrap st-contact">
  <div class="st-contact-form">${renderInquiry({ id: 'st-iq', site: inq.site, endpoint: inq.endpoint ?? '/api/lead', topics, topicLabel: inq.topicLabel, contact: c.email || c.phone || '', copy: inq.copy ?? {} })}<script type="application/json" id="st-iq-copy">${JSON.stringify(inq.copy ?? {}).replace(/</g, '\\u003c')}</script></div>
  <aside class="st-contact-side">
    <div>${label('Write or call')}<ul>${c.email ? `<li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : ''}${c.phone ? `<li><a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a></li>` : ''}${c.hours ? `<li>${esc(c.hours)}</li>` : ''}</ul></div>
    ${c.area ? `<div>${label('Where we work')}<p>${esc(c.area)}</p></div>` : ''}
    <div>${label('What happens next')}<ol class="st-next-steps"><li>${esc(c.reply ?? 'We reply to every inquiry.')}</li><li>If it looks like a fit, we arrange a site visit.</li><li>After the visit you get a written note of what we would do and how we would price it.</li></ol></div>
  </aside>
</div></section>`
}

// ------------------------------------------------------------------------------------------------ document

const TITLES = {
  home: (s) => s.raw.seo?.home ?? `${s.brand.name}: ${s.brand.descriptor ?? ''}`,
  services: (s) => `Services · ${s.brand.name}`,
  work: (s) => `Work · ${s.brand.name}`,
  contact: (s) => `Contact · ${s.brand.name}`,
}

export function renderDocument(s, page, slug) {
  const body = { home: renderHome, services: renderServices, work: renderWork, contact: renderContact }[page]?.(s) ?? (page === 'project' ? renderProject(s, slug) : null)
  if (body == null) throw new Error(`unknown page ${page}`)
  const proj = page === 'project' ? s.projects.find((p) => p.slug === slug) : null
  const title = proj ? `${proj.title} · ${s.brand.name}` : TITLES[page](s)
  const desc = proj ? proj.summary : page === 'home' ? (s.raw.seo?.description ?? s.brand.tagline) : s.brand.tagline
  const t = s.raw.theme
  const p = t.palette
  const vars = `--paper:${p.paper};--surface:${p.surface ?? p.paper};--ink:${p.ink};--muted:${p.muted};--line:${p.line};--accent:${p.accent};--accent-ink:${p.accentInk};--night:${p.night ?? p.ink};--display:${t.fonts.display};--body:${t.fonts.body};--mono:${t.fonts.mono ?? 'ui-monospace, monospace'};--radius:${t.radius ?? '4px'}`
  const faces = (t.fonts.files ?? []).map((f) => `@font-face{font-family:${JSON.stringify(f.family)};src:url(${JSON.stringify(s.asset(f.src))}) format("woff2");font-weight:${f.weight ?? '400'};font-style:${f.style ?? 'normal'};font-display:swap}`).join('')
  const preload = (t.fonts.files ?? []).slice(0, 2).map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${esc(s.asset(f.src))}">`).join('\n')
  const og = proj ? proj.cover : s.home.image ? s.img(s.home.image) : null
  return `<!doctype html>
<html lang="${esc(s.raw.lang ?? 'en')}" style="${esc(vars)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc ?? '')}">
<meta name="theme-color" content="${esc(p.paper)}">
${s.raw.sample ? '<meta name="robots" content="noindex">\n' : ''}<meta property="og:title" content="${esc(title)}">
${og ? `<meta property="og:image" content="${esc(og.src)}">\n` : ''}<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${preload}
<style>${faces}</style>
<link rel="stylesheet" href="${esc(s.asset('studio.css'))}">
<script type="module" src="${esc(s.asset('studio.js'))}"></script>
</head>
<body data-page="${esc(page)}">
${header(s, page === 'project' ? 'work' : page)}
<main id="main">
${body}
</main>
${footer(s)}
</body>
</html>
`
}

/** Every page of the site: [{ path, html }]. */
export function buildPages(raw) {
  const s = buildSite(raw)
  const out = ['home', 'services', 'work', 'contact'].map((page) => ({ path: pagePath(page), html: renderDocument(s, page) }))
  for (const p of s.projects) out.push({ path: pagePath('project', p.slug), html: renderDocument(s, 'project', p.slug) })
  return out
}
