/**
 * The composable premium modules: each renders markup for one pattern (a hero, a services layout, a photo
 * layout, a timeline, a marquee, counters, a closing title). `premiumHome` picks them by the direction's seeded
 * choices and a section-order recipe, so two businesses get different pages from the same parts.
 *
 * Rules every module follows:
 *  - the default markup is fully visible and readable with no JS (hidden/pinned states only exist under html.fx);
 *  - nothing here claims anything about the business: no invented reviews, years, awards, prices or team;
 *  - illustrations (the drawn scenes) are decorative and labelled "Illustration" where they stand in for photos,
 *    and a real photo (`m.photos`) always replaces them.
 *
 * The patterns are original implementations of common techniques (sticky stages, scroll-progress variables,
 * mask-line reveals, bento grids, marquees); no template's code, copy or imagery was copied.
 */
import { hash } from '../colour.mjs'
import { layers, plate, sceneKind, sprite, svgLayer, WORLDS } from './scenes.mjs'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const pad2 = (n) => String(n).padStart(2, '0')

/** "Roof repair and replacement in Trenton, NJ." → 2 or 3 balanced lines, each in a mask wrapper. */
export function maskLines(text, max = 3) {
  const words = String(text).trim().split(/\s+/)
  const n = words.length <= 3 ? 1 : words.length <= 6 || text.length < 30 ? 2 : max
  const per = Math.ceil(words.length / n)
  const out = []
  for (let i = 0; i < n; i++) out.push(words.slice(i * per, (i + 1) * per).join(' '))
  return out.filter(Boolean).map((l, i) => `<span class="ln k${Math.min(i, 3)}"><span>${esc(l)}</span></span>`).join('')
}

// ---------------------------------------------------------------- chapter copy (no claims, only what a visit looks like)

const URGENT = new Set(['hvac', 'plumbing', 'electrical', 'roofing', 'garagedoor', 'pest', 'tree'])
function chapters(m, v) {
  if (m.trade === 'realestate')
    return {
      labels: ['Arrival', 'The area', 'Inside', 'Your tour'],
      beats: [
        [v.head, v.lead],
        [['Know the', 'neighbourhood.'], 'Tell us where you want to live and what matters, and we show you what is there.'],
        [['Walk it before', 'you visit.'], 'Listings come with photos, floor plans and a clear next step.'],
        [['Step inside.'], 'Book a private tour, or call.'],
      ],
    }
  if (URGENT.has(m.trade))
    return {
      labels: ['The problem', 'The call', 'The price', 'The fix'],
      beats: [
        [v.head, v.lead],
        [['Call, and tell us', 'what is happening.'], 'Describe it by phone or with the form, and we plan the visit.'],
        [['We look, then', 'we price it.'], 'Scope and cost are agreed before any work begins.'],
        [['Fixed, and left', 'tidy.'], 'Work is scheduled with you, and the site is cleaned up after.'],
      ],
    }
  return {
    labels: ['The idea', 'The plan', 'The price', 'The work'],
    beats: [
      [v.head, v.lead],
      [['Tell us what', 'you have in mind.'], 'Describe the job and the place, by phone or with the form.'],
      [['A plan and', 'a clear price.'], 'Scope and cost are agreed before any work begins.'],
      [['Done properly,', 'left tidy.'], 'The work is scheduled with you, and the site is cleaned up after.'],
    ],
  }
}
const asLines = (b) => (Array.isArray(b) ? b.map((l, i) => `<span class="ln k${Math.min(i, 3)}"><span>${esc(l)}</span></span>`).join('') : maskLines(b))

// ---------------------------------------------------------------- shared pieces

const mix = (a, b, t) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return '#' + pa.map((x, i) => Math.round(x * (1 - t) + pb[i] * t).toString(16).padStart(2, '0')).join('')
}
const auroraCols = (d) => {
  const t = d.tokens
  return d.dark ? [t.bg, mix(t.bg, t.accent2, 0.55), mix(t.bg, t.accent, 0.5), mix(t.bg, t.sky1, 0.8)] : [mix(t.bg, '#ffffff', 0.4), mix(t.bg, t.accent, 0.22), mix(t.bg, t.accent2, 0.2), mix(t.bg, t.sky1, 0.7)]
}
const aurora = (d, cls = '') => `<canvas class="aur ${cls}" data-bg="aurora" data-c="${auroraCols(d).join(',')}" aria-hidden="true"></canvas>`
const PART = { dust: 'dust', embers: 'embers', frost: 'frost', drops: 'drops', sparks: 'sparks' }
const fxFor = (m, d) => {
  if (PART[d.bg]) return PART[d.bg]
  if (m.trade === 'hvac') return 'frost'
  if (m.trade === 'plumbing') return 'drops'
  if (m.trade === 'electrical') return 'sparks'
  if (m.trade === 'roofing' || m.trade === 'paving' || m.trade === 'concrete') return 'dust'
  return 'dust'
}
const particles = (m, d) => (d.dark ? `<canvas class="prt" data-fx="${fxFor(m, d)}" aria-hidden="true"></canvas>` : '')

const hud = (d, extra = '') =>
  d.hud ? `<div class="hud${d.hud === 2 ? ' hud2' : ''}" aria-hidden="true"><i class="cr c1"></i><i class="cr c2"></i><i class="cr c3"></i><i class="cr c4"></i>${extra}</div>` : ''

/** The photo or a drawn stand-in for slot i. Real photos always win; a live site without photos gets no gallery. */
function picture(m, ctx, i, opts = {}) {
  const ph = m.photos?.[i % (m.photos?.length || 1)]
  const cap = opts.caption === false ? '' : opts.caption ?? ''
  if (m.photos?.length)
    return `<figure class="plate${opts.cls ? ' ' + opts.cls : ''}"><img src="${esc(ph.src)}" alt="${esc(ph.alt)}" width="${esc(ph.width ?? 1200)}" height="${esc(ph.height ?? 900)}" loading="lazy" decoding="async">${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`
  const world = opts.world ?? WORLDS[(i + ctx.worldShift) % WORLDS.length]
  return `<figure class="plate ${world}${opts.cls ? ' ' + opts.cls : ''}">${plate(ctx.kind, opts.crop ?? i + ctx.cropShift, world)}${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`
}
const hasWork = (m) => m.photos?.length >= 3 || m.preview || m.sample

// ---------------------------------------------------------------- heroes

// Palmetto's signature (m.signature.treatment 'windowlight'): the lit window the film flies through is cast, as a 2×2
// pane of light, onto the wall of the cream room it lands in. One SVG: a warm shade over the room with the panes cut out,
// and soft beams back toward the viewer. Decorative, aria-hidden; the record lives in the business JSON's signature.
function windowLight(id, fit = 'xMidYMid slice', lit = false) {
  const Q = [[812, 132], [1268, 176], [1312, 690], [770, 632]]
  const at = (u, w) => { const t = Q[0].map((a, k) => a + (Q[1][k] - a) * u), b = Q[3].map((a, k) => a + (Q[2][k] - a) * u); return t.map((a, k) => Math.round(a + (b[k] - a) * w)) }
  const g = 0.035, cuts = [[0, 0.5 - g / 2], [0.5 + g / 2, 1]]
  const panes = cuts.flatMap(([u0, u1]) => cuts.map(([w0, w1]) => [at(u0, w0), at(u1, w0), at(u1, w1), at(u0, w1)]))
  const poly = (pts) => 'M' + pts.map((pt) => pt.join(' ')).join('L') + 'Z'
  const beams = [[at(0, 0), at(0.5, 0), [560, -400], [-300, -400]], [at(1, 0), at(1, 0.5), [2400, -200], [2400, -700]], [at(0, 1), at(0, 0.5), [-500, 900], [-500, 1500]], [at(0.5, 1), at(1, 1), [2000, 1500], [700, 1500]]]
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="${fit}" aria-hidden="true" focusable="false"><defs><filter id="${id}-s" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter><filter id="${id}-b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="38"/></filter></defs><g class="wl-move"><path class="${lit ? 'wl-lit' : 'wl-shade'}" filter="url(#${id}-s)" fill-rule="evenodd" d="${lit ? '' : 'M-1600 -900H3200V1800H-1600Z'}${panes.map(poly).join('')}"/><g class="wl-beam" filter="url(#${id}-b)">${beams.map((b) => `<path d="${poly(b)}"/>`).join('')}</g></g></svg>`
}

function heroFilm(m, d, v, h, ctx) {
  const ch = chapters(m, v)
  const n = ch.beats.length
  const L = layers(ctx.kind, d.seed)
  const beats = ch.beats
    .map(([title, sub], i) => {
      const last = i === n - 1
      const tag = i === 0 ? 'h1' : 'h2'
      const longH = i === 0 && String(Array.isArray(title) ? title.join(' ') : title).length > 30
      const extra = i === 0 ? `${h.ctas}${h.facts('chips')}` : last ? `<div class="ctas">${h.ctaPrimary}${h.ctaGhost}</div>` : ''
      return `<div class="fl-beat fl-b${i}"><p class="chip">${pad2(i + 1)} / ${pad2(n)} &nbsp; ${esc(ch.labels[i])}</p><${tag} class="fl-h${longH ? ' long' : ''}">${i === 0 ? `<span class="sr">${esc(m.name)}: </span>` : ''}${asLines(title)}</${tag}><p class="fl-p">${esc(sub)}</p>${extra}</div>`
    })
    .join('')
  const wl = m.signature?.treatment === 'windowlight' ? windowLight('wl') : ''
  const textOnly = ch.beats
    .slice(1)
    .map(([title, sub], i) => `<li${wl && i === n - 2 ? ' class="ft-sun"' : ''}>${wl && i === n - 2 ? `<div class="ft-sun-bg" aria-hidden="true">${windowLight('wlt', 'xMaxYMid meet', true)}</div>` : ''}<span class="chip">${pad2(i + 2)} / ${pad2(n)} &nbsp; ${esc(ch.labels[i + 1])}</span><h2>${esc(Array.isArray(title) ? title.join(' ') : title)}</h2><p>${esc(sub)}</p></li>`)
    .join('')
  return `<section class="film hero-film" data-film data-beats="${n}" data-labels="${esc(ch.labels.join('|'))}"${d.letterbox ? ' data-letterbox' : ''} aria-label="Introduction">
  <div class="film-stage">
    <div class="fl fl-sky"></div>${aurora(d, 'fl')}
    <div class="fl fl-world">
      <div class="fl fl-stars">${svgLayer(`<g class="stars">${L.stars}</g>`, '')}</div>
      <div class="fl fl-far">${svgLayer(`<g class="far">${L.far}</g>`, '')}</div>
      <div class="fl fl-mid">${svgLayer(`<g class="mid">${L.mid}</g>`, '')}</div>
      <div class="fl fl-near">${svgLayer(`<g class="near">${L.near}</g>`, '')}</div>
    </div>
    ${particles(m, d).replace('class="prt"', 'class="prt fl"')}
    <div class="fl fl-glow"></div><div class="fl fl-scrim"></div><div class="fl fl-flood"></div>${wl ? `<div class="fl fl-sun">${wl}</div>` : ''}
    ${beats}
    <div class="fl fl-grain"></div><div class="fl fl-vig"></div>${d.letterbox ? '<div class="fl-bar t"></div><div class="fl-bar b"></div>' : ''}
    ${hud(d, `<div class="hud-ch"><span class="bn">01</span> / ${pad2(n)} &nbsp; <span>${esc(ch.labels[0])}</span></div><div class="hud-pc">000%</div><div class="hud-rail">${ch.labels.map(() => '<span></span>').join('')}</div>`)}
    <p class="fl-hint" aria-hidden="true">Scroll</p>
  </div>
</section>
<ol class="film-text">${textOnly}</ol>
<div class="film-fade" aria-hidden="true"></div>`
}

function heroIris(m, d, v, h, ctx) {
  const ch = chapters(m, v)
  const [t0, s0] = ch.beats[0]
  const [t3, s3] = ch.beats[3]
  const sc = (cls) => `<svg class="irs ${cls}" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><use href="#fxscene"/></svg>`
  return `<section class="iris hero-iris" data-iris aria-label="Introduction">
  <div class="iris-stage">
    <div class="ir-a w-a">${aurora(d, 'fl')}${sc('a')}${particles(m, d).replace('class="prt"', 'class="prt fl"')}<div class="fl fl-glow"></div><div class="fl fl-scrim"></div>
      <div class="ir-copy"><p class="chip">${pad2(1)} / 02 &nbsp; ${esc(ch.labels[0])}</p><h1 class="${String(Array.isArray(t0) ? t0.join(' ') : t0).length > 30 ? 'long' : ''}"><span class="sr">${esc(m.name)}: </span>${asLines(t0)}</h1><p class="fl-p">${esc(s0)}</p>${h.ctas}${h.facts('chips')}</div>
    </div>
    <div class="ir-b w-iris-b" data-b>${sc('b')}<div class="fl fl-glow"></div><div class="fl fl-scrim"></div>
      <div class="ir-copy"><p class="chip">${pad2(2)} / 02 &nbsp; ${esc(ch.labels[3])}</p><h2>${asLines(t3)}</h2><p class="fl-p">${esc(s3)}</p><div class="ctas">${h.ctaPrimary}${h.ctaGhost}</div></div>
    </div>
    <div class="fl fl-grain"></div>${hud(d)}
    <p class="fl-hint" aria-hidden="true">Scroll</p>
  </div>
</section>
<ol class="film-text">${ch.beats.slice(1, 3).map(([title, sub], i) => `<li><span class="chip">${esc(ch.labels[i + 1])}</span><h2>${esc(Array.isArray(title) ? title.join(' ') : title)}</h2><p>${esc(sub)}</p></li>`).join('')}</ol>
<div class="film-fade" aria-hidden="true"></div>`
}

function heroArch(m, d, v, h, ctx) {
  const ch = chapters(m, v)
  return `<section class="arch hero-arch${d.flip ? ' flip' : ''}">
  ${aurora(d, 'arch-bg')}
  <div class="wrap arch-in">
    <div class="arch-copy">
      <p class="chip" data-rv="up">${esc(m.name)}</p>
      <h1 data-rv="mask" class="${v.head.length > 30 ? 'long' : ''}">${asLines(v.head, 3)}</h1>
      <p class="lead" data-rv="up">${esc(v.lead)}</p>
      <div data-rv="up">${h.ctas}</div>${h.facts('chips')}
    </div>
    <div class="arch-media" aria-hidden="false">
      <div class="arch-main" data-par="0.04">${picture(m, ctx, 0, { cls: 'arch-plate', caption: !m.photos?.length ? 'Illustration' : '' })}</div>
      <div class="arch-small" data-par="-0.07">${picture(m, ctx, 3, { cls: 'arch-plate2', caption: false })}</div>
    </div>
  </div>
  <p class="arch-note wrap">${esc(ch.labels[0])} &middot; ${esc(m.areaText || m.city || '')}</p>
</section>`
}

function heroPoster(m, d, v, h, ctx) {
  const ch = chapters(m, v)
  const stages = ch.labels
  return `<section class="poster hero-poster">
  <div class="grid-bg" aria-hidden="true"></div>${particles(m, d)}
  <div class="wrap poster-in">
    <p class="chip" data-rv="up">${esc(m.name)}</p>
    <h1 data-rv="mask" class="${v.head.length > 30 ? 'long' : ''}">${asLines(v.head, 3)}</h1>
    <div class="poster-grid">
      <div class="poster-copy"><p class="lead" data-rv="up">${esc(v.lead)}</p><div data-rv="up">${h.ctas}</div></div>
      <div class="poster-media" data-rv="scale">
        <div class="poster-plate" data-par="0.05">${picture(m, ctx, 1, { caption: !m.photos?.length ? 'Illustration' : '' })}${hud(d)}</div>
        <ol class="stage-card" aria-label="How a job runs">${stages.map((s, i) => `<li><span class="bn">${pad2(i + 1)}</span><span>${esc(s)}</span></li>`).join('')}</ol>
      </div>
    </div>
  </div>
  ${(() => { const f = h.facts('statbar'); return f ? `<div class="statbar-wrap"><div class="wrap">${f}</div></div>` : '' })()}
</section>`
}

// ---------------------------------------------------------------- scroll sections

function marquee(m, d, h) {
  const items = [...m.services.map((s) => s.name), ...(m.areas?.length ? m.areas.map((a) => `Serving ${a}`) : []), m.license, m.insured && 'Fully insured'].filter(Boolean)
  if (items.length < 4) return ''
  const row = (hide) => `<ul class="track"${hide ? ' aria-hidden="true"' : ''}>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`
  return `<section class="marq" aria-label="What we do and where"><div class="marq-in">${row(false)}${row(true)}</div><button class="marq-pause" type="button" data-pause aria-pressed="false">Pause</button></section>`
}

function stats(m, d, h) {
  const g = m.google
  const days = (h.parseHours?.(m.hoursText) ?? []).filter((x) => !x.closed).length
  const rows = [
    g?.rating && { n: g.rating, dec: true, label: `Google rating, ${g.reviews} reviews`, href: g.url },
    m.services?.length >= 3 && { n: m.services.length, label: m.trade === 'realestate' ? 'Ways we help' : 'Services' },
    m.areas?.length >= 2 && { n: m.areas.length, label: m.trade === 'realestate' ? 'Areas we work in' : 'Towns served' },
    days >= 3 && { n: days, label: 'Days a week open' },
  ].filter(Boolean)
  if (rows.length < 3) return ''
  return `<section class="statband" aria-label="At a glance"><ul class="wrap stats">${rows
    .map((r) => `<li data-rv="up"><span class="num"><span data-count="${esc(r.n)}"${r.dec ? ' data-fmt="dec"' : ''}>${esc(r.n)}</span></span><span class="lbl">${r.href ? `<a href="${esc(r.href)}" rel="noopener noreferrer">${esc(r.label)}</a>` : esc(r.label)}</span></li>`)
    .join('')}</ul></section>`
}

function servicesStory(m, d, v, h, ctx) {
  const items = m.services.slice(0, 6)
  return `<section class="band story" data-story data-active="0" id="services">
  <div class="wrap story-grid">
    <div class="story-left">
      <div class="story-head"><h2 data-rv="up">${esc(v.words.services)}</h2><p class="sec-lead" data-rv="up">${esc(h.cap(m.noun))} ${m.trade === 'realestate' ? '' : 'for homes and businesses'}${m.areaText ? ` in ${esc(m.areaText)}` : ''}.</p></div>
      ${items
        .map((s, i) => `<article class="story-i${i === 0 ? ' on' : ''}" data-i><span class="sn">${pad2(i + 1)}</span><h3><a href="/services/#${esc(s.id)}">${esc(s.name)}</a></h3><p>${esc(s.description)}</p><div class="sp-m">${picture(m, ctx, i, { caption: false })}</div></article>`)
        .join('')}
    </div>
    <div class="story-right" aria-hidden="true"><div class="story-stage">${items.map((s, i) => `<div class="story-plate${i === 0 ? ' on' : ''}" data-plate>${picture(m, ctx, i, { caption: false })}</div>`).join('')}${hud(d)}</div></div>
  </div>
</section>`
}

function spans(n) {
  // On a 6-column grid: rows of three (span 2); a short tail is widened so no row is ever left with a hole.
  const out = []
  let r = n
  while (r > 0) {
    if (r === 1) { out.push(6); r = 0 }
    else if (r === 2 || r === 4) { out.push(...Array(r).fill(3)); r = 0 }
    else { out.push(2, 2, 2); r -= 3 }
  }
  return out
}
function servicesMissions(m, d, v, h, ctx) {
  const items = m.services.slice(0, 8)
  const sp = spans(items.length)
  return `<section class="band missions" id="services"><div class="wrap">
    <div class="sec-head"><h2 data-rv="mask">${maskLines(v.words.services, 2)}</h2><p class="sec-lead" data-rv="up">${esc(h.cap(m.noun))}${m.areaText ? ` in ${esc(m.areaText)}` : ''}.</p></div>
    <ul class="miss">${items
      .map((s, i) => `<li class="mi s${sp[i]}${items.length % 2 && i === items.length - 1 ? ' lo' : ''}" data-spot data-rv="up"><span class="mi-n">${d.hud ? 'MISSION ' : ''}${pad2(i + 1)}</span><h3><a href="/services/#${esc(s.id)}">${esc(s.name)}</a></h3><p>${esc(s.description)}</p><span class="mi-arrow" aria-hidden="true">&rarr;</span></li>`)
      .join('')}</ul>
  </div></section>`
}
function servicesRows(m, d, v, h) {
  const items = m.services.slice(0, 7)
  return `<section class="band rows2" id="services"><div class="wrap">
    <div class="sec-head"><h2 data-rv="mask">${maskLines(v.words.services, 2)}</h2><p class="sec-lead" data-rv="up">${esc(h.cap(m.noun))}${m.areaText ? ` in ${esc(m.areaText)}` : ''}.</p></div>
    <ul class="r2">${items.map((s, i) => `<li data-rv="up"><a href="/services/#${esc(s.id)}"><span class="r2-n">${pad2(i + 1)}</span><span class="r2-t">${esc(s.name)}</span><span class="r2-d">${esc(s.description)}</span><span class="r2-a" aria-hidden="true">&rarr;</span></a></li>`).join('')}</ul>
  </div></section>`
}

function work(m, d, v, h, ctx) {
  if (!hasWork(m)) return ''
  const cap = m.photos?.length ? '' : 'Illustration'
  const head = `<div class="sec-head"><h2 data-rv="mask">${maskLines(m.trade === 'realestate' ? 'Homes and views' : 'Recent work', 2)}</h2>${m.photos?.length ? '' : `<p class="sec-lead" data-rv="up">Drawn stand-ins. ${esc(m.name.replace(/\.+$/, ''))}'s own photos replace them on the live site.</p>`}</div>`
  const n = Math.min(Math.max(m.photos?.length || 5, 3), 6)
  const pics = (cls) => Array.from({ length: n }, (_, i) => picture(m, ctx, i, { cls: `${cls}${i}`, caption: cap && i % 2 === 0 ? cap : false }))
  if (d.photos === 'filmstrip')
    return `<section class="band work work-strip"><div class="wrap">${head}</div><div class="strip" role="region" aria-label="Photo strip, scrolls sideways" tabindex="0">${pics('fs').map((p) => `<div class="fs-i">${p}</div>`).join('')}</div></section>`
  if (d.photos === 'offset')
    return `<section class="band work work-offset"><div class="wrap">${head}<div class="off">${pics('of').slice(0, 4).map((p, i) => `<div class="of-i o${i}" data-rv="up">${p}</div>`).join('')}</div></div></section>`
  if (d.photos === 'diptych') {
    const a = picture(m, ctx, 0, { cls: 'cmp-a', caption: false, crop: 1, world: 'w-d' }), b = picture(m, ctx, 1, { cls: 'cmp-b', caption: false, crop: 1, world: 'w-b' })
    const isPhotos = m.photos?.length >= 2
    return `<section class="band work work-cmp"><div class="wrap">${head}<div class="cmp${isPhotos ? '' : ' cmp-ill'}" data-rv="scale"><div class="cmp-layer">${a}</div><div class="cmp-layer cmp-top">${b}</div><span class="cmp-tag l">Before</span><span class="cmp-tag r">After</span><span class="cmp-bar" aria-hidden="true"></span><input type="range" min="0" max="100" value="50" data-compare aria-label="Drag to compare before and after"></div></div></section>`
  }
  return `<section class="band work work-bento"><div class="wrap">${head}<div class="bento">${pics('bn').map((p, i) => `<div class="bn-i b${i}" data-rv="${i % 2 ? 'scale' : 'up'}">${p}</div>`).join('')}</div></div></section>`
}

function statement(m, d) {
  const text = String(m.about ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return ''
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [text]
  let out = ''
  for (const sn of sentences) { if ((out + sn).length > 230 && out) break; out += sn }
  out = out.trim()
  if (out.length < 40) return ''
  return `<section class="band statement" data-words><div class="wrap"><p class="chip" data-rv="up">About</p><p class="st-p">${out.split(' ').map((w) => `<span class="w">${esc(w)}</span>`).join(' ')}</p></div></section>`
}

function process(m, d, v) {
  return `<section class="band process2"><div class="wrap"><div class="sec-head"><h2 data-rv="mask">${maskLines(v.words.process, 2)}</h2></div>
  <ol class="tl" data-line>${v.steps.map(([t, s], i) => `<li data-rv="${i % 2 ? 'left' : 'up'}"><span class="tl-n">${pad2(i + 1)}</span><h3>${esc(t)}</h3><p>${esc(s)}</p></li>`).join('')}</ol></div></section>`
}

function reviews(m, d, v) {
  const g = m.google
  if (!g?.rating) return ''
  return `<section class="band reviews2"><div class="wrap rv2"><p class="rv-big" data-rv="scale"><span class="stars" aria-hidden="true">&#9733;</span><span data-count="${esc(g.rating)}" data-fmt="dec">${esc(g.rating)}</span></p><div data-rv="up"><h2>${esc(v.words.reviews)}</h2><p>${esc(g.rating)} out of 5 from ${esc(g.reviews)} reviews on Google.</p><p><a href="${esc(g.url ?? '#')}" rel="noopener noreferrer">Read the reviews on Google</a></p></div></div></section>`
}

function cta(m, d, v, h) {
  const btns = `<div class="cta-btns">${h.ctaPrimary}${h.ctaGhost}${h.book}</div>`
  if (d.cta === 'title')
    return `<section class="cta cta-title" aria-label="Contact">${aurora(d, 'cta-bg')}<div class="wrap"><p class="chip" data-rv="up">The end of the film</p><h2 data-rv="mask">${maskLines(v.close, 3)}</h2>${btns}</div></section>`
  if (d.cta === 'hud')
    return `<section class="cta cta-hud" aria-label="Contact">${particles(m, d)}<div class="wrap cta-in"><div><p class="chip" data-rv="up">Next step</p><h2 data-rv="mask">${maskLines(v.close, 3)}</h2></div>${btns}</div>${hud(d)}</section>`
  return `<section class="cta cta-plain" aria-label="Contact"><div class="wrap cta-in"><h2 data-rv="mask">${maskLines(v.close, 3)}</h2>${btns}</div></section>`
}

// ---------------------------------------------------------------- composition

const RECIPES = {
  A: ['hero', 'marquee', 'statement', 'services', 'work', 'stats', 'process', 'reviews', 'cta'],
  B: ['hero', 'stats', 'statement', 'work', 'services', 'marquee', 'process', 'reviews', 'cta'],
  C: ['hero', 'services', 'statement', 'process', 'work', 'marquee', 'stats', 'reviews', 'cta'],
}
const HEROES = { film: heroFilm, iris: heroIris, arch: heroArch, poster: heroPoster }
const SERVICES = { story: servicesStory, missions: servicesMissions, rows: servicesRows }

export function premiumHome(m, v, h) {
  const d = m.look.fx
  const kind = sceneKind(m.trade)
  const ctx = { kind, worldShift: hash(`${d.seed}:w`) % 4, cropShift: hash(`${d.seed}:c`) % 3 }
  const parts = { hero: HEROES[d.hero](m, d, v, h, ctx), marquee: marquee(m, d, h), stats: stats(m, d, h), services: SERVICES[d.services](m, d, v, h, ctx), work: work(m, d, v, h, ctx), statement: statement(m, d), process: process(m, d, v), reviews: reviews(m, d, v), cta: cta(m, d, v, h) }
  return `${sprite(kind, d.seed)}${RECIPES[d.recipe].map((k) => parts[k]).filter(Boolean).join('\n')}`
}

export const usedModules = (m) => {
  const d = m.look.fx
  return { hero: d.hero, services: d.services, photos: d.photos, bg: d.bg, nav: d.nav, recipe: d.recipe, cta: d.cta, direction: d.id, pair: d.pairKey }
}
