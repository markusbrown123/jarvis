/**
 * sitegen — one business's facts in, a complete static website out.
 *
 *   build(business, { mode: 'preview' | 'live', outDir, kit, now })
 *
 * Pages: home, services, about, contact, privacy, terms, accessibility, 404; plus robots.txt,
 * sitemap.xml (live), _headers (Netlify security headers), the stylesheet, a small script for
 * the form and menu, and an SVG favicon. No fonts, images, analytics or scripts from anywhere
 * else, so the Content-Security-Policy can be strict: nothing on the page can talk to anything
 * but the site itself and the kit that receives its form. The one exception is opt-in: a live
 * site whose record carries the client's own GA4 ID (`analytics.ga4`) loads Google Analytics,
 * and its policy and privacy page say so. The launch standard (`launch.mjs`) lists the rest.
 *
 * preview: a rough idea for a business we haven't spoken to yet. Built only from their public
 *   Google listing, marked as a preview on every page, not indexed, form switched off, and gaps
 *   shown as "this is where … goes" boxes rather than invented content.
 * live: the real site after the sale. Refuses to build until the facts it needs are confirmed
 *   (`check(business)` lists what's missing), and never shows a placeholder.
 *
 * Every value from the business is escaped; JSON-LD has "<" escaped so it can't close its tag.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { glyph, scene } from './art.mjs'
import { accessibility, copyFor, privacyPolicy, STATES, terms } from './copy.mjs'
import { DEFAULT_BOOKING_URL, featuresFor, siteBlock, PACKAGE_PLAN } from './kitconfig.mjs'
import { BODY, look } from './look.mjs'
import { voice } from './voice.mjs'
import { fxCss } from './fx/css.mjs'
import { lightboxCss, wantsLightbox } from './fx/lightbox.mjs'
import { premiumHome, usedModules } from './fx/modules.mjs'
import { GA4, GSC, isPlaceholder, photoName } from './launch.mjs'

const FX_DIR = join(dirname(fileURLToPath(import.meta.url)), 'fx')

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const digits = (p) => String(p ?? '').replace(/\D/g, '')
const e164 = (p) => (digits(p).length === 10 ? `+1${digits(p)}` : `+${digits(p)}`)
const pretty = (p) => {
  const d = digits(p).replace(/^1(?=\d{10}$)/, '')
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(p ?? '')
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const placeName = (a) => (typeof a === 'string' ? a : a?.name)

// Google's hours lines ("Monday: 7:00 AM – 6:00 PM") → [{ day, ranges: [[open, close] as HH:MM] } | closed]
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
function to24(t, meridiem) {
  const m = t.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i)
  if (!m) return null
  let h = Number(m[1]) % 12
  const mer = (m[3] ?? meridiem ?? '').toUpperCase()
  if (mer === 'PM') h += 12
  return `${String(h).padStart(2, '0')}:${m[2] ?? '00'}`
}
export function parseHours(lines = []) {
  const out = []
  for (const raw of lines ?? []) {
    const line = String(raw).replace(/[\u00a0\u2009\u202f]/g, ' ').replace(/[–—]/g, '-')
    const [dayPart, rest = ''] = line.split(/:\s(.+)/)
    const day = DAYS.find((d) => d.toLowerCase() === dayPart.trim().toLowerCase())
    if (!day) continue
    if (/closed/i.test(rest)) out.push({ day, closed: true })
    else if (/24 hours/i.test(rest)) out.push({ day, ranges: [['00:00', '23:59']] })
    else {
      const ranges = rest.split(',').map((r) => {
        const [a, b] = r.split('-').map((x) => x.trim())
        const mer = b?.match(/AM|PM/i)?.[0]
        return a && b ? [to24(a, mer), to24(b)] : null
      }).filter((r) => r && r[0] && r[1])
      if (ranges.length) out.push({ day, ranges })
    }
  }
  return out
}
const hhmm = (t) => {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`
}
// Consecutive days with the same hours, e.g. "Mon–Fri 7 am–6 pm", "Sun closed".
function hoursSummary(lines) {
  const days = parseHours(lines)
  const label = (d) => (d.closed ? 'closed' : d.ranges.map(([a, b]) => (a === '00:00' && b === '23:59' ? 'open 24 hours' : `${hhmm(a)}–${hhmm(b)}`)).join(', '))
  const groups = []
  for (const d of days) {
    const g = groups.at(-1)
    if (g && g.label === label(d) && DAYS.indexOf(d.day) === DAYS.indexOf(g.to) + 1) g.to = d.day
    else groups.push({ from: d.day, to: d.day, label: label(d) })
  }
  return groups.map((g) => `${g.from.slice(0, 3)}${g.to !== g.from ? '–' + g.to.slice(0, 3) : ''} ${g.label}`)
}

/** What a live build still needs from the owner. Empty means ready. */
export function check(b) {
  const missing = []
  if (!b.name) missing.push('business name')
  if (digits(b.telephone).length < 10) missing.push('phone number')
  if (!/^https:\/\//.test(b.url ?? '')) missing.push('the live https:// address')
  if (!(b.areaServed?.length || b.address?.addressLocality)) missing.push('the towns they serve')
  if (!b.about) missing.push('a few lines about the business, in the owner\'s words')
  if (!b.services?.length) missing.push('their services')
  if (!b.privacyContact && !b.email) missing.push('an email for privacy requests')
  return missing
}

function model(b, mode, now, premium = true) {
  const c = copyFor(b.trade)
  const areas = (b.areaServed ?? []).map(placeName).filter(Boolean)
  const city = areas[0] ?? b.address?.addressLocality ?? ''
  const st = b.address?.addressRegion ?? b.state ?? ''
  const services = (b.services?.length ? b.services.map((s) => [s.name, s.description ?? '']) : c.services).map(([name, description]) => ({ name, description, id: slug(name) }))
  // The legal pages give an email for privacy requests even when the owner doesn't want one in the footer.
  const mail = b.email ?? b.privacyContact
  const contactLine = [mail && `email ${mail}`, `call ${pretty(b.telephone)}`].filter(Boolean).join(' or ')
  const lk = look({ ...b, accent: /^#[0-9a-f]{6}$/i.test(b.accent ?? '') ? b.accent : undefined }, { premium })
  return {
    ...b,
    mode,
    preview: mode === 'preview',
    sample: mode === 'live' && b.sample === true,
    noun: b.noun ?? c.noun,
    look: lk,
    fx: !!lk.fx,
    accent: lk.pal.btn,
    areas,
    city,
    st,
    services,
    tel: e164(b.telephone),
    phone: pretty(b.telephone),
    areaText: areas.length ? areas.join(', ') : city,
    stateName: STATES[st] ?? null,
    contactLine,
    date: now.toISOString().slice(0, 10),
    base: mode === 'live' ? b.url.replace(/\/?$/, '/') : null,
    // Launch standard (live only): the client's own GA4 and Search Console IDs, never invented ones.
    // Samples are built live too, but are noindex and never measured.
    ga4: mode === 'live' && b.sample !== true && GA4.test(b.analytics?.ga4 ?? '') ? b.analytics.ga4 : null,
    gsc: mode === 'live' && b.sample !== true && GSC.test(b.analytics?.searchConsole ?? '') ? b.analytics.searchConsole : null,
  }
}

// ---------------------------------------------------------------- page parts

const NAV = [
  ['/', 'Home'],
  ['/services/', 'Services'],
  ['/about/', 'About'],
  ['/quote/', 'Get a quote'],
  ['/contact/', 'Contact'],
]

function schema(m) {
  const node = {
    '@context': 'https://schema.org',
    '@type': m.type ?? (m.trade === 'realestate' ? 'RealEstateAgent' : 'HomeAndConstructionBusiness'),
    name: m.name,
    telephone: m.tel,
    ...(m.base ? { url: m.base, '@id': `${m.base}#business` } : {}),
    ...(m.email ? { email: m.email } : {}),
    ...(m.areas.length ? { areaServed: (m.areaServed ?? []).map((a) => (typeof a === 'string' ? { '@type': 'City', name: a } : a)) } : {}),
    // A shopfront shows its address; a service-area business is described by areaServed alone.
    ...(m.showAddress && m.address?.streetAddress
      ? { address: { '@type': 'PostalAddress', streetAddress: m.address.streetAddress, addressLocality: m.address.addressLocality, addressRegion: m.address.addressRegion, postalCode: m.address.postalCode, addressCountry: 'US' } }
      : {}),
    ...(parseHours(m.hoursText).length
      ? { openingHoursSpecification: parseHours(m.hoursText).filter((d) => !d.closed).flatMap((d) => d.ranges.map(([opens, closes]) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: d.day, opens, closes }))) }
      : {}),
    ...(m.sameAs?.length || m.google?.url ? { sameAs: [...new Set([...(m.sameAs ?? []), ...(m.google?.url ? [m.google.url] : [])])] } : {}),
    ...(m.google?.url ? { hasMap: m.google.url } : {}),
    makesOffer: m.services.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name } })),
  }
  return `<script type="application/ld+json">${JSON.stringify(node).replace(/</g, '\\u003c')}</script>`
}

function head(m, { title, description, path }) {
  const full = title === m.name ? title : `${title} | ${m.name}`
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
${m.preview || m.sample ? '<meta name="robots" content="noindex, nofollow">' : ''}
${m.preview ? '' : `<link rel="canonical" href="${esc(m.base + path.replace(/^\//, ''))}">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(m.base + path.replace(/^\//, ''))}">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(description)}">
${m.ogImage ? `<meta property="og:image" content="${esc(m.ogImage)}">` : ''}`}
${m.gsc ? `<meta name="google-site-verification" content="${esc(m.gsc)}">\n` : ''}<meta name="theme-color" content="${esc(m.accent)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/site.css">
${m.fx && path === '/' ? `<link rel="preload" href="/assets/fonts/${m.look.fx.files[0].file}.woff2" as="font" type="font/woff2" crossorigin>
<script src="/assets/cinematic.js" defer></script>
${wantsLightbox(m) ? '<script src="/assets/lightbox.js" defer></script>\n' : ''}` : ''}<script src="/assets/site.js" defer></script>
${m.ga4 ? `<script src="/assets/ga.js" data-ga="${esc(m.ga4)}" defer></script>\n` : ''}${widget(m)}
${schema(m)}
</head>`
}

// The property tour (a built site's /tour/ folder) is one more link when the site has one.
const quoteLabel = (m) => (m.trade === 'realestate' ? 'Book a tour' : 'Get a quote')
const navFor = (m) => {
  const nav = NAV.map(([href, label]) => [href, href === '/quote/' ? quoteLabel(m) : label])
  return m.tour ? [...nav.slice(0, -1), [m.tour.href, m.tour.label], nav.at(-1)] : nav
}
const links = (m, path) => navFor(m).map(([href, label]) => `<li><a href="${esc(href)}"${href === path ? ' aria-current="page"' : ''}>${esc(label)}</a></li>`).join('')

const darkHeader = (m) => ['field', 'poster'].includes(m.look.hero)

function header(m, path) {
  const mark = esc((m.name.match(/[A-Za-z0-9]/) ?? ['A'])[0].toUpperCase())
  const fxClass = m.fx ? ` fx-on dir-${m.look.fx.id} nav-${m.look.fx.nav}${path === '/' ? ' fx-home' : ''}` : ''
  return `<body class="t-${m.look.type} th-${m.look.pal.theme} hero-${m.look.hero} sv-${m.look.services} pr-${m.look.process}${m.look.flip ? ' flip' : ''}${darkHeader(m) ? ' hdr-dark' : ''}${fxClass}">
<a class="skip" href="#main">Skip to content</a>
${m.fx && path === '/' ? '<div class="sp-bar" aria-hidden="true"></div>' : ''}
${m.preview ? `<div class="preview-bar" role="note">Preview made by Automaton for ${esc(m.name.replace(/\.+$/, ''))}. Not live, and not yet approved by the owner.</div>` : ''}
${m.sample ? `<div class="preview-bar" role="note">Sample site by Automaton. ${esc(m.name.replace(/\.+$/, ''))} is a fictional business, shown to demonstrate what a client site looks like.</div>` : ''}
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="/"><span class="mark" aria-hidden="true">${mark}</span><span class="brand-name">${esc(m.name)}</span></a>
    <nav aria-label="Main">
      <ul class="nav-wide">${links(m, path)}</ul>
      <details class="menu"><summary>Menu</summary><ul>${links(m, path)}</ul></details>
    </nav>
    <a class="btn btn-call top-call" href="tel:${esc(m.tel)}">Call ${esc(m.phone)}</a>
  </div>
</header>
<main id="main">`
}

function footer(m) {
  return `</main>
<footer class="foot">
  <div class="wrap foot-in">
    <address>
      <strong class="foot-name">${esc(m.name)}</strong><br>
      ${m.showAddress && m.address?.streetAddress ? `${esc(m.address.streetAddress)}<br>${esc(m.address.addressLocality)}, ${esc(m.address.addressRegion)} ${esc(m.address.postalCode ?? '')}<br>` : m.areaText ? `Serving ${esc(m.areaText)}<br>` : ''}
      <a href="tel:${esc(m.tel)}">${esc(m.phone)}</a>${m.email ? `<br><a href="mailto:${esc(m.email)}">${esc(m.email)}</a>` : ''}${m.license ? `<br>${esc(m.license)}` : ''}
    </address>
    <ul class="foot-links">
      ${navFor(m).map(([href, label]) => `<li><a href="${esc(href)}">${esc(label)}</a></li>`).join('')}
      <li><a href="/privacy/">Privacy</a></li><li><a href="/terms/">Terms</a></li><li><a href="/accessibility/">Accessibility</a></li>
    </ul>
  </div>
  ${m.preview ? '' : `<div class="wrap"><p class="small foot-facts">${esc(plainFacts(m))} Call <a href="tel:${esc(m.tel)}">${esc(m.phone)}</a>.${m.google?.url ? ` <a href="${esc(m.google.url)}" rel="noopener noreferrer">Find us on Google</a>` : ''}</p></div>`}
  ${m.fx ? `<span class="foot-mark wrap" aria-hidden="true">${esc(m.name.replace(/\.+$/, ''))}</span>` : ''}
  <p class="wrap small">© ${m.date.slice(0, 4)} ${esc(m.name.replace(/\.+$/, ''))}. Website by Automaton.</p>
</footer>
<a class="callbar btn btn-call" href="tel:${esc(m.tel)}">Call ${esc(m.phone)}</a>
</body>
</html>
`
}

/** Who, what, where and when, in one sentence (the footer adds the phone), on every live page (search engines and AI answers read text). */
function plainFacts(m) {
  const n = m.name.replace(/\.+$/, '')
  const where = [m.address?.addressLocality || m.city, m.st].filter(Boolean).join(', ')
  const hrs = m.hoursText?.length ? ` Hours: ${hoursSummary(m.hoursText).join('; ')}.` : ''
  return `${n}: ${m.noun}${where ? ` in ${where}` : ''}${m.areaText && m.areaText !== m.city ? `, serving ${m.areaText}` : ''}.${hrs}`
}

const gap = (m, text) => (m.preview ? `<div class="gap" role="note"><strong>Preview:</strong> ${esc(text)}</div>` : '')

function hours(m) {
  if (m.hoursText?.length) return `<ul class="hours">${m.hoursText.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`
  return ''
}

/** The facts we really have (Google's rating and reviews, hours, area, phone), as label/value/link. */
function facts(m) {
  const g = m.google
  return [
    g?.rating && { k: 'Google rating', big: String(g.rating), v: `out of 5 · ${g.reviews} reviews`, href: g.url },
    m.hoursText?.length && { k: 'Hours', v: hoursSummary(m.hoursText).join(' · ') },
    m.areaText && { k: 'Area', v: `${m.areaText}${m.areas.length ? ' and nearby' : ''}` },
    m.license && { k: 'Licensed', v: m.license },
    m.insured && { k: 'Insured', v: 'Fully insured' },
  ].filter(Boolean)
}
const factHtml = (f) => `<li><span class="fact-k">${esc(f.k)}</span>${f.big ? `<span class="fact-big"><span class="stars" aria-hidden="true">★</span>${esc(f.big)}</span>` : ''}<span class="fact-v">${f.href ? `<a href="${esc(f.href)}" rel="noopener noreferrer">${esc(f.v)}</a>` : esc(f.v)}</span></li>`
const factList = (m, cls) => {
  const f = facts(m)
  return f.length ? `<ul class="${cls}" aria-label="At a glance">${f.map(factHtml).join('')}</ul>` : ''
}
const art = (m, tone) => scene(m.look, m.trade, tone ?? (m.look.pal.theme === 'dusk' ? 'dark' : 'light'))
const ctas = (m) => `<div class="ctas"><a class="btn btn-call" href="tel:${esc(m.tel)}">Call ${esc(m.phone)}</a><a class="btn btn-ghost" href="/quote/">${quoteLabel(m)}</a>${bookLink(m, 'btn btn-ghost')}</div>`

// ---------------------------------------------------------------- the kit's parts (assistant, booking)

/** The booking link, only on a live site whose package includes booking. */
const bookLink = (m, cls) => (m.kit?.features.booking && m.kit.bookingUrl ? `<a class="${cls}" href="${esc(m.kit.bookingUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.kit.bookingLabel)}<span class="sr"> (opens in a new tab)</span></a>` : '')

/** The assistant's script, only on a live site whose package includes it. The one external script the page loads, from the kit. */
const widget = (m) => (m.kit?.features.assistant ? `<script src="${esc(m.kit.url)}/kit/widget.js" data-site="${esc(m.kit.site)}" data-lift="72" defer></script>` : '')

// ---------------------------------------------------------------- pages

function heroHtml(m, v) {
  const l = m.look
  const lead = `<p class="lead">${esc(v.lead)}</p>`
  const h1 = `<h1>${esc(v.head)}</h1>`
  const name = `<p class="hero-name">${esc(m.name)}</p>`
  if (l.hero === 'split')
    return `<section class="hero"><div class="wrap hero-in"><div class="hero-copy">${name}${h1}${lead}${ctas(m)}${factList(m, 'chips')}</div><div class="hero-art">${art(m)}</div></div></section>`
  if (l.hero === 'field')
    return `<section class="hero"><div class="wrap hero-in"><div class="hero-copy">${name}${h1}${lead}${ctas(m)}${factList(m, 'bigfacts')}</div><div class="hero-art">${art(m, 'dark')}</div></div></section>`
  if (l.hero === 'poster') {
    const stats = factList(m, 'statbar')
    return `<section class="hero"><div class="wrap">${name}${h1}</div><div class="wrap hero-in"><div class="hero-copy">${lead}${ctas(m)}</div><div class="hero-art">${art(m, 'light')}</div></div>${stats ? `<div class="statbar-wrap"><div class="wrap">${stats}</div></div>` : ''}</section>`
  }
  return `<section class="hero"><div class="wrap hero-in"><div class="hero-art">${art(m)}</div><div class="hero-copy">${name}${h1}${lead}${ctas(m)}${factList(m, 'dl-facts')}</div></div></section>`
}

function servicesBlock(m, v) {
  const l = m.look
  const title = `<h2>${esc(v.words.services)}</h2>`
  const intro = `<p class="sec-lead">${esc(cap(m.noun))} for homes and businesses${m.areaText ? ` in ${esc(m.areaText)}` : ''}.</p>`
  const item = {
    cards: (s) => `<li class="card"><h3><a href="/services/#${esc(s.id)}">${esc(s.name)}</a></h3><p>${esc(s.description)}</p></li>`,
    tiles: (s, i) => `<li class="tile${i % 4 === 0 ? ' tile-field' : ''}">${glyph(l, i)}<h3><a href="/services/#${esc(s.id)}">${esc(s.name)}</a></h3><p>${esc(s.description)}</p></li>`,
    rows: (s, i) => `<li class="row"><span class="row-n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><h3><a href="/services/#${esc(s.id)}">${esc(s.name)}</a></h3><p>${esc(s.description)}</p></li>`,
    split: (s) => `<li class="srow"><h3><a href="/services/#${esc(s.id)}">${esc(s.name)}</a></h3><p>${esc(s.description)}</p></li>`,
  }[l.services]
  const list = `<ul class="svc svc-${l.services}">${m.services.map(item).join('')}</ul>`
  if (l.services === 'split')
    return `<section class="band"><div class="wrap split"><div class="split-head">${title}${intro}<p><a class="btn btn-ghost" href="/services/">All services</a></p></div>${list}</div></section>`
  return `<section class="band${l.services === 'tiles' ? ' alt' : ''}"><div class="wrap">${title}${intro}${list}</div></section>`
}

function processBlock(m, v) {
  return `<section class="band${m.look.services === 'tiles' ? '' : ' alt'}"><div class="wrap"><h2>${esc(v.words.process)}</h2><ol class="process">${v.steps.map(([t, d], i) => `<li><span class="p-n" aria-hidden="true">${i + 1}</span><strong>${esc(t)}</strong><span>${esc(d)}</span></li>`).join('')}</ol></div></section>`
}

function home(m) {
  if (!m.fx) return classicHome(m)
  const v = voice(m, m.look)
  return `${head(m, { title: `${cap(m.noun)} in ${m.city}${m.st ? `, ${m.st}` : ''}`, description: `${m.name}: ${m.noun} ${m.trade === 'realestate' ? '' : 'for homes and businesses '}in ${m.areaText || m.city}. Call ${m.phone}.`, path: '/' })}
${header(m, '/')}
${premiumHome(m, v, fxHelpers(m))}
${footer(m)}`
}

const fxHelpers = (m) => ({
  cap,
  parseHours,
  ctas: ctas(m),
  ctaPrimary: `<a class="btn btn-call" href="tel:${esc(m.tel)}">Call ${esc(m.phone)}</a>`,
  ctaGhost: `<a class="btn btn-ghost" href="/quote/">${quoteLabel(m)}</a>`,
  book: bookLink(m, 'btn btn-ghost'),
  facts: (cls) => (cls === 'statbar-wrap' ? '' : factList(m, cls)),
})

function classicHome(m) {
  const g = m.google
  const v = voice(m, m.look)
  return `${head(m, { title: `${cap(m.noun)} in ${m.city}${m.st ? `, ${m.st}` : ''}`, description: `${m.name}: ${m.noun} for homes and businesses in ${m.areaText || m.city}. Call ${m.phone}.`, path: '/' })}
${header(m, '/')}
${heroHtml(m, v)}
${servicesBlock(m, v)}
${m.photos?.length ? `<section class="band alt"><div class="wrap"><h2>Recent work</h2><ul class="photos">${m.photos.map((p) => `<li><img src="${esc(p.src)}" alt="${esc(p.alt)}" width="${esc(p.width ?? 800)}" height="${esc(p.height ?? 600)}" loading="lazy" decoding="async"></li>`).join('')}</ul></div></section>` : m.preview ? `<section class="band alt"><div class="wrap"><h2>Recent work</h2><ul class="frames" aria-label="Photo placeholders">${['A finished job', 'Before and after', 'The crew and the trucks'].map((t) => `<li class="frame"><span>${t}</span></li>`).join('')}</ul>${gap(m, `${m.name}'s own job photos go here. Real photos are what make people call.`)}</div></section>` : ''}
${processBlock(m, v)}
${g?.rating ? `<section class="band reviews"><div class="wrap rev"><p class="rev-big"><span class="stars" aria-hidden="true">★</span>${esc(g.rating)}</p><div><h2>${esc(v.words.reviews)}</h2><p>${esc(g.rating)} out of 5 from ${esc(g.reviews)} reviews on Google.</p><p><a href="${esc(g.url ?? '#')}" rel="noopener noreferrer">Read the reviews on Google</a></p></div></div></section>` : ''}
<section class="cta">
  <div class="wrap cta-in">
    <h2>${esc(v.close)}</h2>
    <div class="cta-btns"><a class="btn btn-call" href="tel:${esc(m.tel)}">Call ${esc(m.phone)}</a><a class="btn btn-ghost" href="/quote/">Get a quote</a>${bookLink(m, 'btn btn-ghost')}</div>
  </div>
</section>
${footer(m)}`
}

function servicesPage(m) {
  return `${head(m, { title: `${cap(m.noun)} services`, description: `${m.services.map((s) => s.name).join(', ')}, from ${m.name}${m.city ? ` in ${m.city}` : ''}.`, path: '/services/' })}
${header(m, '/services/')}
<section class="page-head"><div class="wrap"><h1>Services</h1><p class="lead">${esc(cap(m.noun))} for homes and businesses${m.areaText ? ` in ${esc(m.areaText)}` : ''}.</p></div></section>
<section class="band"><div class="wrap">
  ${m.services.map((s, i) => `<article class="service" id="${esc(s.id)}">${glyph(m.look, i)}<div><h2>${esc(s.name)}</h2><p>${esc(s.description)}</p></div></article>`).join('\n  ')}
  <p class="svc-cta"><a class="btn btn-call" href="tel:${esc(m.tel)}">Call ${esc(m.phone)}</a> <a class="btn btn-ghost" href="/contact/">Request an estimate</a></p>
</div></section>
${footer(m)}`
}

function about(m) {
  return `${head(m, { title: 'About', description: `About ${m.name}: ${m.noun} for homes and businesses${m.areaText ? ` in ${m.areaText}` : ''}. Who we are and where we work. Call ${m.phone}.`, path: '/about/' })}
${header(m, '/about/')}
<section class="page-head"><div class="wrap"><h1>About ${esc(m.name)}</h1></div></section>
<section class="band"><div class="wrap about">
<div class="prose">
  ${m.about ? m.about.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('\n  ') : gap(m, `${m.name}'s story goes here, in the owner's words: how long they've been doing this, who does the work, what they're proud of. We write it together on a short call.`)}
  ${m.areaText ? `<h2>${esc(voice(m, m.look).words.area)}</h2><p>${esc(m.areaText)}${m.areas.length ? ' and nearby' : ''}.</p>` : ''}
    ${hours(m) ? `<h2>Hours</h2>${hours(m)}` : ''}
</div>
<div class="about-art">${art(m)}</div>
</div></section>
${footer(m)}`
}

function contact(m, kit) {
  const off = m.preview || !kit
  return `${head(m, { title: 'Contact', description: `Contact ${m.name}: call ${m.phone} or send a few details about the job and we'll call you back with an estimate.`, path: '/contact/' })}
${header(m, '/contact/')}
<section class="page-head"><div class="wrap"><h1>Contact</h1><p class="lead">The fastest way is to call: <a href="tel:${esc(m.tel)}">${esc(m.phone)}</a>.</p></div></section>
<section class="band"><div class="wrap contact">
  <form class="form" id="estimate"${off ? '' : ` data-kit="${esc(kit.url.replace(/\/$/, ''))}" data-site="${esc(kit.site)}"`} novalidate>
    <h2>Request an estimate</h2>
    ${off ? gap(m, 'This form is switched off in the preview. On the live site it sends straight to the owner, and they call you back.') : ''}
    <label for="f-name">Name</label><input id="f-name" name="name" autocomplete="name" required${off ? ' disabled' : ''}>
    <label for="f-phone">Phone</label><input id="f-phone" name="phone" type="tel" autocomplete="tel" required${off ? ' disabled' : ''}>
    <label for="f-email">Email <span class="opt">(optional)</span></label><input id="f-email" name="email" type="email" autocomplete="email"${off ? ' disabled' : ''}>
    <label for="f-msg">What do you need done, and where?</label><textarea id="f-msg" name="message" rows="4"${off ? ' disabled' : ''}></textarea>
    <div class="trap" aria-hidden="true"><label for="f-web">Leave this empty</label><input id="f-web" name="website" tabindex="-1" autocomplete="off"></div>
    <button class="btn btn-call" type="submit"${off ? ' disabled' : ''}>Send my request</button>
    <p class="small">We use these details only to get back to you. <a href="/privacy/">Privacy policy</a>.</p>
    <p class="form-status" role="status" aria-live="polite"></p>
  </form>
  <div>
    <h2>Call</h2><p><a class="big-tel" href="tel:${esc(m.tel)}">${esc(m.phone)}</a></p>
    ${bookLink(m, 'btn btn-call') ? `<h2>Book a time</h2><p>Pick a time that suits you and ${esc(m.name.replace(/\.+$/, ''))} will call you then.</p><p>${bookLink(m, 'btn btn-call')}</p>` : ''}
    ${m.kit?.features.textback ? `<h2>Missed us?</h2><p>If we can't pick up, we may follow up with one text to the number you called from.</p>` : ''}
    ${hours(m) ? `<h2>Hours</h2>${hours(m)}` : ''}
    ${m.areaText ? `<h2>Area</h2><p>${esc(m.areaText)}</p>` : ''}
    ${!m.preview && m.google?.url ? `<h2>On Google</h2><p><a href="${esc(m.google.url)}" rel="noopener noreferrer">Find us on Google</a> for directions, hours and reviews.</p>${m.google.reviewUrl ? `<p>Worked with us? <a href="${esc(m.google.reviewUrl)}" rel="noopener noreferrer">Leave a Google review</a>.</p>` : ''}` : ''}
  </div>
</div></section>
${footer(m)}`
}

// ---------------------------------------------------------------- the instant quote page

const TIMING = {
  urgent: ['Emergency, today', 'This week', 'Within a month', 'Just pricing it out'],
  plain: ['As soon as possible', 'This week', 'Within a month', 'Just pricing it out'],
}
const URGENT_TRADES = new Set(['hvac', 'plumbing', 'electrical', 'roofing', 'plumber', 'electrician', 'roofer'])

/** Options for the quote: the business's own services, and a range for one only if the owner gave it (`quote.ranges`). */
function quoteOptions(m) {
  const ranges = m.quote?.ranges ?? {}
  const jobs = m.services.slice(0, 8).map((sv) => ({ name: sv.name, range: typeof ranges[sv.name] === 'string' ? ranges[sv.name] : '' }))
  jobs.push({ name: 'Something else', range: '' })
  return { jobs, timing: URGENT_TRADES.has(String(m.trade ?? '').toLowerCase()) ? TIMING.urgent : TIMING.plain }
}

function quotePage(m, kit) {
  const off = m.preview || !kit
  const q = m.look.quote
  const { jobs, timing } = quoteOptions(m)
  const dis = off ? ' disabled' : ''
  const tile = (name, value, label, sub = '') => `<label class="q-opt"><input type="radio" name="${name}" value="${esc(value)}" required${dis}><span class="q-opt-in"><span class="q-opt-t">${esc(label)}</span>${sub ? `<span class="q-opt-s">${esc(sub)}</span>` : ''}</span></label>`
  const ranged = jobs.some((j) => j.range)
  const steps = [
    `<fieldset class="q-step"><legend><span class="q-n">1</span>What do you need done?</legend><div class="q-opts">${jobs.map((j) => tile('job', j.name, j.name, j.range)).join('')}</div></fieldset>`,
    `<fieldset class="q-step"><legend><span class="q-n">2</span>How soon?</legend><div class="q-opts">${timing.map((t) => tile('timing', t, t)).join('')}</div></fieldset>`,
    `<fieldset class="q-step"><legend><span class="q-n">3</span>Where is the job?</legend><label for="q-where">Town or ZIP code</label><input id="q-where" name="where" autocomplete="postal-code" required${dis}><label for="q-details">Anything we should know <span class="opt">(optional)</span></label><textarea id="q-details" name="details" rows="3"${dis}></textarea></fieldset>`,
    `<fieldset class="q-step"><legend><span class="q-n">4</span>Where do we send the quote?</legend><label for="q-name">Name</label><input id="q-name" name="name" autocomplete="name" required${dis}><label for="q-phone">Phone</label><input id="q-phone" name="phone" type="tel" autocomplete="tel" required${dis}><label for="q-email">Email <span class="opt">(optional)</span></label><input id="q-email" name="email" type="email" autocomplete="email"${dis}><div class="trap" aria-hidden="true"><label for="q-web">Leave this empty</label><input id="q-web" name="website" tabindex="-1" autocomplete="off"></div></fieldset>`,
  ]
  const lead = `Tell us the job, the timing and the address, and we call you back with a firm number. ${ranged ? 'Ranges shown are typical; the final price is confirmed once we have seen the job.' : 'We do not guess a price from a description: an honest quote needs a look at the job.'}`
  const summary = q === 'panel' ? `<aside class="q-side" aria-live="polite"><h2>Your quote request</h2><dl class="q-sum"><dt>Job</dt><dd data-sum="job">Not chosen yet</dd><dt>Timing</dt><dd data-sum="timing">Not chosen yet</dd><dt>Where</dt><dd data-sum="where">Not entered yet</dd></dl><h3>What happens next</h3><ol><li>You send this form.</li><li>We call you to confirm the details.</li><li>You get a firm quote, with no obligation.</li></ol></aside>` : ''
  return `${head(m, { title: 'Get a quote', description: `Get a quote from ${m.name}: choose the job, tell us when and where, and we call you back with a firm number.`, path: '/quote/' }).replace('</head>', '<script src="/assets/quote.js" defer></script>\n</head>')}
${header(m, '/quote/')}
<section class="page-head"><div class="wrap"><h1>Get a quote</h1><p class="lead">${esc(lead)}</p></div></section>
<section class="band"><div class="wrap quote q-${q}">
  <form class="form q-form" id="quote"${off ? '' : ` data-kit="${esc(kit.url.replace(/\/$/, ''))}" data-site="${esc(kit.site)}"`} novalidate>
    ${off ? gap(m, 'This quote form is switched off in the preview. On the live site it sends straight to the owner, and they call you back.') : ''}
    <div class="q-bar" aria-hidden="true"><span></span></div>
    ${steps.join('\n    ')}
    <div class="q-nav"><button class="btn btn-ghost q-back" type="button" hidden>Back</button><button class="btn btn-call q-next" type="button" hidden>Next</button><button class="btn btn-call q-send" type="submit"${dis}>Send my quote request</button></div>
    <p class="small">We use these details only to get back to you. <a href="/privacy/">Privacy policy</a>.${m.kit?.features.textback ? ' If we miss your call, we may text you back on the number you called from.' : ''}</p>
    <p class="form-status" role="status" aria-live="polite"></p>
    <div class="q-done" hidden><h2 tabindex="-1">Request received</h2><p class="q-done-msg"></p><p class="q-done-range"></p><p>Need it sooner? Call <a href="tel:${esc(m.tel)}">${esc(m.phone)}</a>.</p>${bookLink(m, 'btn btn-call')}</div>
  </form>
  ${summary}
</div></section>
${footer(m)}`
}

const quoteJs = (ranges) => `// The quote page: one step at a time for the 'steps' layout, a live summary for 'panel', and a send to the site kit.
const box = document.querySelector('.quote')
const f = document.getElementById('quote')
if (box && f) {
  const steps = [...f.querySelectorAll('.q-step')]
  const stepped = box.classList.contains('q-steps')
  const back = f.querySelector('.q-back'), next = f.querySelector('.q-next'), send = f.querySelector('.q-send'), bar = f.querySelector('.q-bar span'), status = f.querySelector('.form-status')
  const ranges = ${JSON.stringify(ranges).replace(/</g, '\\u003c')}
  let at = 0
  const show = (i) => {
    at = i
    steps.forEach((s, n) => { s.hidden = n !== at })
    back.hidden = at === 0; next.hidden = at === steps.length - 1; send.hidden = at !== steps.length - 1
    bar.style.width = ((at + 1) / steps.length * 100) + '%'
  }
  const ok = (s) => [...s.querySelectorAll('input[required]')].every((i) => (i.type === 'radio' ? s.querySelector('input[name="' + i.name + '"]:checked') : i.value.trim()))
  if (stepped) {
    box.classList.add('q-js'); show(0)
    back.onclick = () => { status.textContent = ''; show(at - 1) }
    next.onclick = () => { if (ok(steps[at])) { status.textContent = ''; show(at + 1) } else status.textContent = 'Please choose an option or fill in the field first.' }
  }
  const sum = (k) => box.querySelector('[data-sum="' + k + '"]')
  f.addEventListener('input', () => { const d = Object.fromEntries(new FormData(f)); for (const k of ['job', 'timing', 'where']) if (sum(k) && d[k]) sum(k).textContent = d[k] })
  if (f.dataset.kit) f.addEventListener('submit', async (e) => {
    e.preventDefault()
    const d = Object.fromEntries(new FormData(f))
    const bad = steps.findIndex((s) => !ok(s))
    if (bad >= 0) { if (stepped) show(bad); status.textContent = 'Please complete every step: the job, the timing, where, and your name and phone.'; return }
    send.disabled = true; status.textContent = 'Sending…'
    const message = ['QUOTE REQUEST', 'Job: ' + d.job, 'Timing: ' + d.timing, 'Where: ' + d.where, d.details && ('Details: ' + d.details)].filter(Boolean).join('\\n')
    try {
      const res = await fetch(f.dataset.kit + '/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: d.name, phone: d.phone, email: d.email, website: d.website, message, site: f.dataset.site, page: location.pathname }) })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(out.error || 'failed')
      f.querySelectorAll('.q-step,.q-nav,.q-bar,.small,.form-status').forEach((n) => { n.hidden = true })
      const done = f.querySelector('.q-done'); done.hidden = false
      done.querySelector('.q-done-msg').textContent = out.message || 'Thanks, we have your details and will call you back.'
      if (ranges[d.job]) done.querySelector('.q-done-range').textContent = 'Typical range for this job: ' + ranges[d.job] + '. We confirm the final price once we have seen it.'
      done.querySelector('h2').focus() // the receipt replaces a taller form: bring it on screen and announce it
    } catch { status.textContent = 'That didn\\'t go through. Please call instead.'; send.disabled = false }
  })
}
`

function legal(m, title, path, sections, intro) {
  return `${head(m, { title, description: `${title} for the ${m.name} website: plain-language details${m.city ? ` from a ${m.noun} business in ${m.city}` : ''}.`, path })}
${header(m, path)}
<section class="page-head"><div class="wrap"><h1>${esc(title)}</h1>${intro ? `<p class="lead">${esc(intro)}</p>` : ''}</div></section>
<section class="band"><div class="wrap prose">
  ${sections.map(([h, p]) => `<h2>${esc(h)}</h2><p>${esc(p)}</p>`).join('\n  ')}
</div></section>
${footer(m)}`
}

function notFound(m) {
  return `${head(m, { title: 'Page not found', description: `${m.name}: page not found.`, path: '/404.html' })}
${header(m, '')}
<section class="page-head"><div class="wrap"><h1>That page isn't here</h1><p class="lead"><a href="/">Go to the home page</a>, or call <a href="tel:${esc(m.tel)}">${esc(m.phone)}</a>.</p></div></section>
${footer(m)}`
}

// ---------------------------------------------------------------- files

const SECURITY = `  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin`
// The pages the generator writes, so a tour folder can have its own policy (Netlify combines every matching rule,
// and two policies would both apply, so the strict one is listed per path instead of as /*).
const SITE_PATHS = ['/', '/index.html', '/services/*', '/about/*', '/quote/*', '/contact/*', '/privacy/*', '/terms/*', '/accessibility/*', '/404.html', '/assets/*', '/favicon.svg', '/robots.txt', '/sitemap.xml']

// Google Analytics 4, only when the client's own measurement ID is set (gtag.js, its beacons and its pixel).
const GA_SCRIPT = ' https://www.googletagmanager.com'
const GA_CONNECT = ' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com'

function headers(m, kit) {
  const kitOrigin = kit && !m.preview ? new URL(kit.url).origin : ''
  const csp = (style) => [
    "default-src 'self'",
    `img-src 'self' data:${m.ga4 ? GA_CONNECT : ''}`,
    `style-src ${style}`,
    `script-src 'self'${kitOrigin && kit.features?.assistant ? ' ' + kitOrigin : ''}${m.ga4 ? GA_SCRIPT : ''}`,
    `connect-src 'self'${kitOrigin ? ' ' + kitOrigin : ''}${m.ga4 ? GA_CONNECT : ''}`,
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    'upgrade-insecure-requests',
  ].join('; ')
  const robots = m.preview || m.sample ? '  X-Robots-Tag: noindex, nofollow\n' : ''
  if (!m.tour)
    return `/*
  Content-Security-Policy: ${csp("'self'")}
${SECURITY}
${robots}
/assets/*
  Cache-Control: public, max-age=604800
`
  // The tour's pages set a few positions with inline style attributes, so that folder alone allows them (styles only: no scripts, no other origins).
  const strict = `  Content-Security-Policy: ${csp("'self'")}\n${SECURITY}\n${robots}`
  return `${SITE_PATHS.map((p) => `${p}\n${strict}`).join('\n')}
${m.tour.href}*
  Content-Security-Policy: ${csp("'self' 'unsafe-inline'")}
${SECURITY}
${robots}
/assets/*
  Cache-Control: public, max-age=604800
`
}

// Live sites are open to search engines and to the crawlers that AI answers cite (named, so a later blanket rule can't shut them out).
const CRAWLERS = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'PerplexityBot']
const robotsTxt = (m) => `${CRAWLERS.map((c) => `User-agent: ${c}\nAllow: /\n`).join('\n')}\nUser-agent: *\nAllow: /\n\nSitemap: ${m.base}sitemap.xml\n`

/** GA4 from a file, not an inline script, so the policy stays 'self' + Google; the ID is the client's own, from the page's data-ga. */
const GA_JS = `(function(){var s=document.currentScript,id=s&&s.getAttribute('data-ga');if(!/^G-[A-Z0-9]{4,16}$/.test(id||''))return;
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;gtag('js',new Date());gtag('config',id,{allow_google_signals:false,allow_ad_personalization_signals:false});
var g=document.createElement('script');g.async=true;g.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);document.head.appendChild(g)})()
`

const RADIUS = { grotesk: '.75rem', editorial: '.15rem', condensed: '.2rem', rounded: '1.4rem', slab: '.4rem' }

const css = (m) => {
  const { pal: p, font: f, type } = m.look
  const r = m.look.radius ?? RADIUS[type]
  const pill = m.look.pill ?? (type === 'rounded' ? '999px' : r)
  const caps = f.caps ? 'text-transform:uppercase;' : ''
  return `:root{--bg:${p.bg};--alt:${p.alt};--card:${p.card};--line:${p.line};--ink:${p.ink};--soft:${p.soft};--btn:${p.btn};--on-btn:${p.onBtn};--link:${p.link};--deep:${p.deep};--on-deep:${p.onDeep};--soft-deep:${p.softDeep};--field:${p.field};--on-field:${p.onField};--soft-field:${p.softField};--spark:${p.spark};--on-spark:${p.onSpark};--display:${f.display};--body:${m.look.bodyFont ?? BODY};--r:${r};--pill:${pill};--max:72rem;color-scheme:${p.theme === 'dusk' ? 'dark' : 'light'}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.62 var(--body);padding-bottom:4.75rem;overflow-x:hidden}
@media(min-width:48rem){body{padding-bottom:0}}
a{color:var(--link)}a:focus-visible,button:focus-visible,summary:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid var(--spark);outline-offset:3px}
h1,h2,h3{font-family:var(--display);font-weight:${f.weight};letter-spacing:${f.track};line-height:${f.lh};margin:0 0 .6rem;${caps}text-wrap:balance}
h1{font-size:clamp(2.15rem,6vw,4.1rem);max-width:18ch}h2{font-size:clamp(1.55rem,3.4vw,2.4rem)}h3{font-size:1.2rem;line-height:1.2}
${f.caps ? 'h1{font-size:clamp(2.6rem,9vw,6rem);max-width:14ch}h3{font-size:1.35rem}' : ''}
p{margin:0 0 1rem}.wrap{max-width:var(--max);margin:0 auto;padding:0 1.25rem}.small{font-size:.9rem;color:var(--soft)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.skip{position:absolute;left:-999px}.skip:focus{left:1rem;top:1rem;background:var(--card);color:var(--ink);padding:.5rem 1rem;z-index:10}
.preview-bar{background:var(--deep);color:var(--on-deep);font-size:.9rem;padding:.55rem 1.25rem;text-align:center}
.stars{color:var(--spark);margin-right:.25em}

/* header */
.top{background:var(--bg);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5}
.top-in{display:flex;align-items:center;gap:1rem;min-height:4.25rem}
.brand{display:flex;align-items:center;gap:.7rem;margin-right:auto;text-decoration:none;color:var(--ink);padding:.4rem 0;min-width:0}
.brand-name{font-family:var(--display);font-weight:${f.weight};font-size:1.12rem;line-height:1.15;letter-spacing:${f.track};${caps}overflow-wrap:anywhere}
.mark{flex:none;display:grid;place-items:center;width:2.3rem;height:2.3rem;border-radius:var(--r);background:var(--spark);color:var(--on-spark);font:${f.weight} 1.15rem/1 var(--display)}
.menu summary{cursor:pointer;list-style:none;padding:.6rem .95rem;border:1px solid var(--line);border-radius:var(--pill);min-height:44px;display:flex;align-items:center;font-weight:600}.menu summary::-webkit-details-marker{display:none}
.menu ul{list-style:none;margin:0;padding:.5rem;position:absolute;right:1.25rem;background:var(--card);border:1px solid var(--line);border-radius:var(--r);min-width:12rem;box-shadow:0 18px 40px rgba(0,0,0,.18)}
.menu a,.nav-wide a{display:block;padding:.6rem .85rem;color:var(--ink);text-decoration:none;min-height:44px;border-radius:var(--pill)}
.menu a[aria-current],.nav-wide a[aria-current]{font-weight:700;color:var(--link)}.nav-wide a:hover{background:var(--alt)}
.nav-wide{display:none;list-style:none;margin:0;padding:0;gap:.2rem}
@media(min-width:48rem){.nav-wide{display:flex}.menu{display:none}}
.hdr-dark .top{background:var(--field);border-bottom-color:transparent}.hdr-dark .brand,.hdr-dark .nav-wide a{color:var(--on-field)}
.hdr-dark .menu ul{background:var(--deep);border-color:var(--field)}.hdr-dark .menu a{color:var(--on-deep)}
.hdr-dark .nav-wide a:hover{background:rgba(255,255,255,.12)}.hdr-dark .nav-wide a[aria-current]{color:var(--spark)}
.hdr-dark .menu summary{border-color:var(--soft-field);color:var(--on-field)}

/* buttons */
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:.75rem 1.4rem;border-radius:var(--pill);font-weight:700;text-decoration:none;border:2px solid var(--btn);font-size:1rem;cursor:pointer;font-family:var(--body);transition:transform .15s ease,box-shadow .15s ease,background .15s ease}
.btn-call{background:var(--btn);color:var(--on-btn)}.btn-ghost{background:transparent;color:var(--link);border-color:currentColor}
.btn:hover{transform:translateY(-2px);box-shadow:0 10px 24px rgba(0,0,0,.18)}.btn[disabled]{opacity:.5;cursor:not-allowed;transform:none;box-shadow:none}
.top .top-call{display:none}@media(min-width:48rem){.top .top-call{display:inline-flex}}
.hdr-dark .top-call,.hero-field .hero .btn-call,.hero-poster .hero .btn-call,.cta .btn-call{background:var(--spark);color:var(--on-spark);border-color:var(--spark)}
.hero-field .hero .btn-ghost,.hero-poster .hero .btn-ghost{color:var(--on-field)}
.callbar{position:fixed;left:.75rem;right:.75rem;bottom:.75rem;z-index:6;box-shadow:0 8px 26px rgba(0,0,0,.28)}@media(min-width:48rem){.callbar{display:none}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important;animation:none!important}.btn:hover{transform:none}}

/* hero */
.hero{padding:clamp(2.25rem,6vw,5rem) 0 clamp(2.5rem,6vw,5rem)}.hero-name{font-weight:700;color:var(--link);margin-bottom:.8rem;font-size:1rem}
.hero-in{display:grid;gap:2rem;align-items:center}
.lead{font-size:clamp(1.05rem,1.8vw,1.25rem);color:var(--soft);max-width:38rem}.ctas{display:flex;flex-wrap:wrap;gap:.75rem;margin:1.6rem 0 1.4rem}
.hero-art{border-radius:calc(var(--r) * 1.6);overflow:hidden;background:var(--alt);aspect-ratio:4/3;width:100%}.art{display:block;width:100%;height:100%}
@media(min-width:60rem){.hero-in{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}.flip .hero-in{direction:rtl}.flip .hero-in>*{direction:ltr}}
@media(prefers-reduced-motion:no-preference){.hero-copy>*{animation:rise .7s ease both}.hero-copy>*:nth-child(2){animation-delay:.07s}.hero-copy>*:nth-child(3){animation-delay:.14s}.hero-copy>*:nth-child(4){animation-delay:.21s}@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}}
.chips{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:.6rem}.chips li{display:flex;flex-direction:column;gap:.1rem;padding:.65rem 1rem;border:1px solid var(--line);border-radius:var(--r);background:var(--card);max-width:100%}
.fact-k{font-size:.78rem;font-weight:700;color:var(--soft);letter-spacing:.02em}.fact-v{font-size:.98rem}.fact-v a{color:var(--link)}.fact-big{font:${f.weight} 2rem/1 var(--display)}
.hero-field .hero{background:var(--field);color:var(--on-field)}
.th-dusk.hero-split .hero,.th-dusk.hero-editorial .hero{background:var(--field)}.th-dusk .hero-name{color:var(--spark)}
.hero-field h1{color:var(--on-field)}.hero-field .hero-name{color:var(--spark)}.hero-field .lead{color:var(--soft-field)}
.hero-field .hero-art{background:var(--deep);aspect-ratio:1/1;max-height:30rem}
@media(min-width:60rem){.hero-field .hero{padding-bottom:0}.hero-field .hero-in{align-items:end}.hero-field .hero-art{border-radius:calc(var(--r) * 2) calc(var(--r) * 2) 0 0;aspect-ratio:5/4}.hero-field .hero-copy{padding-bottom:2rem}}
.bigfacts{list-style:none;margin:0;padding:1.2rem 0 0;border-top:1px solid rgba(255,255,255,.22);display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))}
.bigfacts .fact-k{color:var(--soft-field)}.bigfacts li{display:flex;flex-direction:column;gap:.15rem}.bigfacts .fact-v a{color:var(--on-field)}.bigfacts .fact-big{color:var(--on-field)}

.hero-poster .hero{background:var(--field);color:var(--on-field);padding-bottom:0}
.hero-poster h1{color:var(--on-field);max-width:none;margin-bottom:.4rem}.hero-poster .hero-name{color:var(--spark)}.hero-poster .hero-in{padding-top:1rem}
.hero-poster .lead{color:var(--soft-field)}
.hero-poster .hero-art{background:var(--spark);aspect-ratio:4/3;max-height:26rem;border-radius:calc(var(--r) * 2) calc(var(--r) * 2) 0 0;align-self:end}.hero-poster .hero-copy{align-self:center;padding-bottom:1.5rem}
.statbar-wrap{background:var(--deep);color:var(--on-deep)}.statbar{list-style:none;margin:0;padding:1.4rem 0;display:grid;gap:1.1rem;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))}
.statbar li{display:flex;flex-direction:column;gap:.1rem}.statbar .fact-k{color:var(--soft-deep)}.statbar .fact-big{color:var(--spark)}.statbar .fact-v a{color:var(--on-deep)}

.hero-editorial .hero{border-bottom:1px solid var(--line)}.hero-editorial .hero-art{aspect-ratio:3/4;max-height:34rem}
.hero-editorial h1{max-width:16ch}.hero-editorial .lead{font-style:italic}
@media(min-width:60rem){.hero-editorial .hero-in{grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr)}}
.dl-facts{list-style:none;margin:0;padding:0;border-top:1px solid var(--ink)}.dl-facts li{display:grid;grid-template-columns:8rem 1fr;gap:.2rem 1rem;padding:.7rem 0;border-bottom:1px solid var(--line);align-items:baseline}.dl-facts .fact-big{grid-column:2}.dl-facts .fact-k{grid-row:1}.dl-facts .fact-v{grid-column:2}

/* sections */
.band{padding:clamp(2.75rem,6.5vw,5rem) 0}.band.alt{background:var(--alt)}.sec-lead{color:var(--soft);max-width:36rem;margin-bottom:1.6rem}
.page-head{padding:clamp(2.25rem,5vw,3.5rem) 0 1.2rem;border-bottom:1px solid var(--line)}.page-head .lead{margin-bottom:0}.page-head h1{max-width:20ch}
.hero-field .page-head,.hero-poster .page-head{background:var(--field);color:var(--on-field);border:0;padding-bottom:2.5rem}.hero-field .page-head .lead,.hero-poster .page-head .lead{color:var(--soft-field)}
.hero-field .page-head h1,.hero-poster .page-head h1{color:var(--on-field)}.hero-field .page-head a,.hero-poster .page-head a{color:var(--spark)}

.svc{list-style:none;padding:0;margin:0}
.svc-cards{display:grid;gap:1rem;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))}
.card{background:var(--card);border:1px solid var(--line);border-top:5px solid var(--spark);border-radius:var(--r);padding:1.3rem;transition:transform .2s ease,box-shadow .2s ease}.card:hover{transform:translateY(-3px);box-shadow:0 14px 30px rgba(0,0,0,.1)}
.card h3 a,.tile h3 a,.row h3 a,.srow h3 a{color:inherit;text-decoration:none}.card p,.tile p,.row p,.srow p{margin:0;color:var(--soft)}
.svc-tiles{display:grid;gap:1rem;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr))}
.tile{background:var(--card);border-radius:calc(var(--r) * 1.4);padding:1.5rem;display:flex;flex-direction:column;gap:.6rem;min-height:12rem}.glyph{width:3.2rem;height:3.2rem;flex:none}
.tile-field{background:var(--field);color:var(--on-field)}.tile-field p{color:var(--soft-field)}
.svc-rows{border-top:2px solid var(--ink)}.row{display:grid;gap:.2rem 1.4rem;grid-template-columns:3.4rem 1fr;padding:1.15rem .2rem;border-bottom:1px solid var(--line);align-items:baseline}
.row-n{font:${f.weight} 1.9rem/1 var(--display);color:var(--link);grid-row:1/3}.row h3{margin:0}.row p{grid-column:2}
@media(min-width:56rem){.row{grid-template-columns:4.5rem minmax(0,1fr) minmax(0,1.3fr);align-items:center}.row-n{grid-row:auto;font-size:2.4rem}.row p{grid-column:3}}
.split{display:grid;gap:2rem}@media(min-width:60rem){.split{grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:4rem}.split-head{position:sticky;top:6rem;align-self:start}}
.svc-split .srow{padding:1.05rem 0;border-bottom:1px solid var(--line)}.svc-split{border-top:1px solid var(--line)}.srow h3{margin-bottom:.15rem}

.process{list-style:none;padding:0;margin:1.6rem 0 0;display:grid;gap:1.3rem}@media(min-width:48rem){.process{grid-template-columns:repeat(3,1fr);gap:2rem}}
.process li{display:flex;flex-direction:column;gap:.35rem;position:relative}.process strong{font-family:var(--display);font-size:1.2rem;font-weight:${f.weight};${caps}line-height:1.2}.process span:last-child{color:var(--soft)}
.p-n{display:grid;place-items:center;width:2.6rem;height:2.6rem;border-radius:var(--pill);background:var(--spark);color:var(--on-spark);font:${f.weight} 1.15rem/1 var(--display)}
.pr-rail .process li:not(:last-child)::after{content:"";position:absolute;left:3.3rem;right:-1rem;top:1.3rem;border-top:2px dashed var(--line);display:none}@media(min-width:48rem){.pr-rail .process li:not(:last-child)::after{display:block}}
.pr-numerals .p-n{width:auto;height:auto;background:none;color:var(--link);font-size:4.4rem;line-height:.9;border-radius:0;display:block}

.frames{list-style:none;padding:0;margin:0 0 1rem;display:grid;gap:.8rem;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr))}
.frame{aspect-ratio:4/3;border:2px dashed var(--line);border-radius:var(--r);display:grid;place-items:center;color:var(--soft);background:var(--card);font-weight:600;padding:1rem;text-align:center}
.gap{border:2px dashed var(--line);border-radius:var(--r);padding:1rem 1.2rem;color:var(--soft);background:var(--card);margin:.5rem 0 1rem}
.photos{list-style:none;padding:0;display:grid;gap:.75rem;grid-template-columns:repeat(auto-fill,minmax(14rem,1fr))}.photos img{width:100%;height:auto;border-radius:var(--r)}
.rev{display:flex;flex-wrap:wrap;align-items:center;gap:1.2rem 2.4rem}.rev-big{font:${f.weight} clamp(4rem,12vw,7.5rem)/.9 var(--display);margin:0;letter-spacing:${f.track}}.rev h2{margin-bottom:.3rem}.rev p{margin:0 0 .4rem;color:var(--soft)}
.cta{background:var(--deep);color:var(--on-deep);padding:clamp(2.5rem,6vw,4.2rem) 0;position:relative;overflow:hidden}.cta::before{content:"";position:absolute;right:-5rem;top:-5rem;width:16rem;height:16rem;border-radius:50%;background:var(--spark);opacity:.18}
.cta-in{position:relative;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:1.2rem 2rem}.cta h2{color:var(--on-deep);margin:0;max-width:24ch}

/* inner pages */
.prose{max-width:46rem}.service{display:grid;grid-template-columns:3.4rem 1fr;gap:0 1.2rem;border-bottom:1px solid var(--line);padding:1.3rem 0}.service h2{font-size:1.5rem}.service p{margin:0;color:var(--soft)}.svc-cta{margin-top:1.8rem}.hours{list-style:none;padding:0}
.about{display:grid;gap:2.5rem}@media(min-width:56rem){.about{grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr)}}.about-art{border-radius:calc(var(--r) * 1.6);overflow:hidden;background:var(--alt);aspect-ratio:4/3;align-self:start}
.contact{display:grid;gap:2.5rem}@media(min-width:56rem){.contact{grid-template-columns:3fr 2fr}}
.form{background:var(--card);border:1px solid var(--line);border-radius:calc(var(--r) * 1.4);padding:1.4rem}
.form label{display:block;font-weight:600;margin:.9rem 0 .3rem}.opt{font-weight:400;color:var(--soft)}
.form input,.form textarea{width:100%;font:inherit;padding:.7rem .8rem;border:1px solid var(--soft);border-radius:var(--r);min-height:48px;background:var(--bg);color:var(--ink)}
.form button{margin-top:1.2rem}.trap{position:absolute;left:-9999px}.form-status{font-weight:600;margin-top:1rem}.big-tel{font:${f.weight} 1.9rem/1.1 var(--display)}
/* quote page */
.quote [hidden]{display:none!important}
.q-form{position:relative}.q-step{border:0;margin:0 0 1.4rem;padding:0;min-width:0}.q-step legend{font:${f.weight} 1.35rem/1.2 var(--display);${caps}display:flex;align-items:center;gap:.7rem;margin-bottom:.9rem;padding:0}.q-n{display:inline-grid;place-items:center;width:2rem;height:2rem;border-radius:50%;background:var(--btn);color:var(--on-btn);font:700 .95rem/1 var(--body)}
.q-opts{display:grid;gap:.6rem;grid-template-columns:repeat(auto-fill,minmax(13rem,1fr))}.form .q-opt{position:relative;margin:0;display:block;font-weight:400}.q-opt input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer;min-height:0}
.q-opt-in{display:flex;flex-direction:column;gap:.15rem;justify-content:center;min-height:56px;padding:.7rem 1rem;border:2px solid var(--line);border-radius:var(--r);background:var(--bg);font-weight:600}.q-opt-s{font-weight:400;font-size:.9rem;color:var(--soft)}
.q-opt input:checked+.q-opt-in{border-color:var(--btn);background:var(--alt);box-shadow:inset 0 0 0 1px var(--btn)}.q-opt input:focus-visible+.q-opt-in{outline:3px solid var(--link);outline-offset:2px}
.q-nav{display:flex;gap:.7rem;flex-wrap:wrap;margin-top:1rem}.q-nav .btn{margin-top:0}.q-bar{height:.45rem;background:var(--line);border-radius:99px;overflow:hidden;margin-bottom:1.3rem;display:none}.q-bar span{display:block;height:100%;width:25%;background:var(--btn);transition:width .25s ease}
.q-js .q-bar{display:block}.q-done{scroll-margin-top:6rem}.q-done h2{margin-top:0}.q-done h2:focus{outline:none}
.q-panel{display:grid;gap:2rem}@media(min-width:56rem){.q-panel{grid-template-columns:minmax(0,1.5fr) minmax(0,.9fr);align-items:start}.q-side{position:sticky;top:6rem}}
.q-side{background:var(--deep);color:var(--on-deep);border-radius:calc(var(--r) * 1.4);padding:1.4rem}.q-side h2,.q-side h3{color:var(--on-deep);margin-top:0}.q-side h3{font-size:1.05rem;margin-top:1.2rem}.q-sum{display:grid;grid-template-columns:auto 1fr;gap:.4rem 1rem;margin:0}.q-sum dt{color:var(--soft-deep)}.q-sum dd{margin:0;font-weight:600}.q-side ol{padding-left:1.2rem;margin:.4rem 0 0}
.q-ladder .q-opts{grid-template-columns:1fr;gap:0}.q-ladder .q-opt-in{flex-direction:row;justify-content:space-between;align-items:center;border-width:0 0 1px;border-radius:0;background:transparent;padding-inline:.2rem}.q-ladder .q-opt input:checked+.q-opt-in{background:var(--alt);box-shadow:inset .3rem 0 0 var(--btn);padding-left:.9rem}
.q-ladder .q-step{margin-bottom:2rem}.q-steps .q-opts{grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))}.q-steps .q-opt-in{min-height:76px;font-size:1.05rem}
.cta-btns{display:flex;flex-wrap:wrap;gap:.7rem}.cta .btn-ghost{color:var(--on-deep);border-color:var(--on-deep)}
.foot{background:var(--alt);border-top:1px solid var(--line);padding:2.6rem 0 1.5rem}.foot-name{font-family:var(--display);font-size:1.2rem}.foot-in{display:grid;gap:1.5rem}@media(min-width:48rem){.foot-in{grid-template-columns:1fr 1fr}}
.foot address{font-style:normal;line-height:1.9}.foot-facts{margin:1.6rem 0 0;max-width:68ch}.foot-facts a{white-space:nowrap}.foot address a{display:inline-block;padding:.3rem 0;min-height:32px}.foot-links{list-style:none;padding:0;margin:0;columns:2}.foot-links a{display:inline-block;padding:.35rem 0;min-height:32px}
${m.fx ? fxCss(m) : ''}${wantsLightbox(m) ? lightboxCss() : ''}`
}

const js = `// Menu closes after a choice; the estimate form posts to the site kit and says plainly what happened.
document.addEventListener('click', (e) => { const m = document.querySelector('.menu[open]'); if (m && e.target.closest('.menu a')) m.removeAttribute('open') })
const form = document.getElementById('estimate')
if (form && form.dataset.kit) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const status = form.querySelector('.form-status')
    const data = Object.fromEntries(new FormData(form))
    if (!data.name || !data.phone) { status.textContent = 'Please add your name and phone number.'; return }
    const button = form.querySelector('button'); button.disabled = true; status.textContent = 'Sending…'
    try {
      const res = await fetch(form.dataset.kit + '/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...data, site: form.dataset.site, page: location.pathname }) })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(out.error || 'failed')
      form.reset(); status.textContent = out.message || 'Thanks, we have your details and will call you back.'
    } catch { status.textContent = 'That didn\\'t go through. Please call instead.'; button.disabled = false }
  })
}
`

const favicon = (m) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${esc(m.accent)}"/><text x="32" y="44" font-family="Arial, sans-serif" font-size="34" font-weight="700" text-anchor="middle" fill="#fff">${esc((m.name.match(/[A-Za-z0-9]/) ?? ['A'])[0].toUpperCase())}</text></svg>`

/**
 * A built page served under a folder instead of a domain root (a preview behind JARVIS's
 * signed path, or /<token>/ on the previews site): its root-relative links, re-pointed.
 */
export const rebase = (html, root) => html.replace(/\b(href|src|action)="\/(?!\/)/g, `$1="${root.replace(/\/?$/, '/')}`)

const HTTPS = /^https:\/\/[^\s"'<>]{4,300}$/

/**
 * The kit option as a build wants it: the package's switches (`package`: site | bot | followup, or explicit
 * `features`), the Cal.com link when booking is on. Throws on a package that needs something it lacks.
 */
export function kitOption(kit) {
  if (!kit) return null
  const features = kit.features ?? (kit.package ? featuresFor(kit.package) : { assistant: false, booking: false, followup: false })
  if (features.booking && !HTTPS.test(kit.bookingUrl ?? '')) throw new Error('booking is on but there is no https:// booking link (the client\'s Cal.com event)')
  if (features.followup && !(features.assistant && features.booking)) throw new Error('follow-up needs the assistant and booking')
  return { ...kit, url: String(kit.url ?? '').replace(/\/$/, ''), features, bookingLabel: kit.bookingLabel || 'Book a call' }
}

/**
 * Everything a client site ships with, in one call: `build` (the option for build()) and `admin` (the body to POST
 * to the kit's /api/admin/clients, which stores the assistant's facts and switches on the package). Nothing is sent.
 */
export function kitShip(business, { package: pkg, kitUrl, clientId, bookingUrl, bookingLabel, now = new Date() }) {
  const features = featuresFor(pkg)
  bookingUrl ||= DEFAULT_BOOKING_URL
  const kit = kitOption({ url: kitUrl, site: clientId, features, bookingUrl: features.booking ? bookingUrl : undefined, bookingLabel })
  const m = model(business, 'live', now)
  const admin = { id: clientId, plan: PACKAGE_PLAN[pkg], features }
  if (features.assistant || features.booking) admin.site = siteBlock({ ...m, bookingLabel }, { bookingUrl: features.booking ? bookingUrl : undefined })
  return { build: kit, admin }
}

export function build(business, { mode = 'preview', outDir, kit: kitIn = null, tour = null, now = new Date(), premium = true, dummy = false } = {}) {
  if (!outDir) throw new Error('outDir is required')
  const kit = kitOption(kitIn)
  if (mode === 'live') {
    const missing = check(business)
    if (missing.length) throw new Error(`not ready to build live; still needed: ${missing.join(', ')}`)
    if (!kit?.url || !kit?.site) throw new Error('a live site needs its kit (url and site id) for the form')
    // Never ship an invented measurement ID: a labelled test build says so with dummy: true.
    for (const [k, v] of [['analytics.ga4', business.analytics?.ga4], ['analytics.searchConsole', business.analytics?.searchConsole]])
      if (v && isPlaceholder(v) && !dummy && business.sample !== true) throw new Error(`${k} "${v}" looks like a placeholder, not the client's own; build with dummy: true only for a labelled test`)
  }
  const m = { ...model(business, mode, now, premium && business.premium !== false), kit: mode === 'live' ? kit : null, tour: tour ? { href: tour.href ?? '/tour/', label: tour.label ?? 'Tour' } : null }
  // Photos given as local files (`file`, with `subject`: what the photo shows) are copied in under descriptive names on a
  // live build: <business>-<subject>-<city>.jpg, never IMG_4382.jpg. Without a subject the original name stays and the launch check says so.
  const copies = []
  if (mode === 'live' && m.photos?.length) {
    const taken = new Set()
    m.photos = m.photos.map((p) => {
      if (!p.file) return p
      const ext = (extname(p.file) || '.jpg').toLowerCase().replace('.jpeg', '.jpg')
      const base = p.subject ? photoName(m, p.subject, 1, '') : p.file.split('/').pop().replace(/\.[^.]+$/, '')
      let n = 1
      while (taken.has(`${base}${n > 1 ? `-${n}` : ''}${ext}`)) n++
      const name = `${base}${n > 1 ? `-${n}` : ''}${ext}`
      taken.add(name)
      copies.push([p.file, `assets/photos/${name}`])
      return { ...p, src: `/assets/photos/${name}` }
    })
  }
  const files = {
    'index.html': home(m),
    'services/index.html': servicesPage(m),
    'about/index.html': about(m),
    'contact/index.html': contact(m, kit),
    'quote/index.html': quotePage(m, kit),
    'assets/quote.js': quoteJs(m.quote?.ranges ?? {}),
    'privacy/index.html': legal(m, 'Privacy policy', '/privacy/', privacyPolicy(m, { date: m.date, analytics: !!m.ga4, assistant: !!business.assistant || !!m.kit?.features.assistant, booking: !!m.kit?.features.booking, textback: !!m.kit?.features.textback }), 'What happens to the details you send us.'),
    'terms/index.html': legal(m, 'Terms of use', '/terms/', terms(m, { date: m.date })),
    'accessibility/index.html': legal(m, 'Accessibility', '/accessibility/', accessibility(m, { date: m.date })),
    '404.html': notFound(m),
    'assets/site.css': css(m),
    'assets/site.js': js,
    'favicon.svg': favicon(m),
    _headers: headers(m, kit),
    'robots.txt': m.preview || m.sample ? 'User-agent: *\nDisallow: /\n' : robotsTxt(m),
  }
  if (m.ga4) files['assets/ga.js'] = GA_JS
  if (!m.preview && !m.sample) {
    const pages = ['', 'services/', 'about/', 'quote/', 'contact/', 'privacy/', 'terms/', 'accessibility/', ...(m.tour ? [m.tour.href.replace(/^\//, '')] : [])]
    files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${esc(m.base + p)}</loc><lastmod>${m.date}</lastmod></url>`).join('\n')}\n</urlset>\n`
  }
  for (const [rel, body] of Object.entries(files)) {
    const f = join(outDir, rel)
    mkdirSync(dirname(f), { recursive: true })
    writeFileSync(f, body)
  }
  for (const [from, rel] of copies) {
    mkdirSync(dirname(join(outDir, rel)), { recursive: true })
    copyFileSync(from, join(outDir, rel))
    files[rel] = true
  }
  if (m.fx) {
    mkdirSync(join(outDir, 'assets/fonts'), { recursive: true })
    writeFileSync(join(outDir, 'assets/cinematic.js'), readFileSync(join(FX_DIR, 'runtime.js'), 'utf8'))
    for (const f of m.look.fx.files) copyFileSync(join(FX_DIR, 'fonts', `${f.file}.woff2`), join(outDir, 'assets/fonts', `${f.file}.woff2`))
    files['assets/cinematic.js'] = true
    if (wantsLightbox(m)) {
      writeFileSync(join(outDir, 'assets/lightbox.js'), readFileSync(join(FX_DIR, 'lightbox.js'), 'utf8'))
      files['assets/lightbox.js'] = true
    }
    for (const f of m.look.fx.files) files[`assets/fonts/${f.file}.woff2`] = true
  }
  return { outDir, files: Object.keys(files), pages: Object.keys(files).filter((f) => f.endsWith('.html')), fx: m.fx ? usedModules(m) : null }
}
