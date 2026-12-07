// The tower landing page: everything on it is read from one property.json (its `site` block carries the
// page's own copy, section order and scroll chapters). Pure functions, no DOM, so the browser mounts the
// same markup the build tool prerenders for search engines and for a visitor with scripts off.
import { indexProperty, floorSummary, totals, makeFormat, fill, imageryLabel, isFullFloor } from '../model.mjs'
import { renderInquiry } from '../../shared/inquiry.mjs'
import { renderTourPage, validateTour, TOUR } from './tour.mjs'

export const SECTIONS = ['hero', 'architecture', 'tower', 'facts', 'residences', 'ledger', 'rooms', 'walk', 'amenities', 'neighbourhood', 'visit', 'inquiry']
export const FACTS = ['residences', 'floors', 'available', 'from', 'area', 'beds', 'top']

export const LP_COPY = {
  navTower: 'The tower',
  navRooms: 'Rooms',
  navVisit: 'Visit',
  navArchitecture: 'Architecture',
  navNeighbourhood: 'Neighbourhood',
  navInquire: 'Inquire',
  menuOpen: 'Menu',
  heroResidences: 'Explore residences',
  architectureEyebrow: 'The architecture',
  neighbourhoodEyebrow: 'The neighbourhood',
  inquiryEyebrow: 'Inquire',
  inquiryTitle: 'Ask about a residence',
  inquiryLede: 'Tell us which floor interests you. A member of the sales team replies within one business day, with plans, pricing and a time to visit.',
  inquiryTopic: 'Residence',
  inquiryOr: 'Prefer to talk first?',
  inquireUnit: 'Inquire about this residence',
  inquire: 'Inquire',
  details: 'Details',
  priceOnRequest: 'Price on request',
  pendingNote: 'Pricing and availability for this floor are confirmed on request.',
  resPlan: 'Plan',
  resRooms: 'Rooms',
  resExplore: 'Explore the floor',
  quickActions: 'Quick actions',
  heroCta: 'Explore the tower',
  scrollCue: 'Scroll to rise',
  priceFrom: 'From',
  otherFloors: '{plan} is available from {price}, on floor {level}.',
  elevation: 'Elevation',
  towerEyebrow: 'The tower',
  towerTitle: 'Rise through {name}',
  towerLede: 'Scroll to climb from the lobby to the crown. At the top, hover or tap any floor.',
  levelWord: 'Level',
  levelRange: 'Levels {from} to {to}',
  levelOne: 'Level {from}',
  hoverHint: 'Hover a floor to see its residence',
  tapHint: 'Tap a floor to see its residence',
  stepInside: 'Step inside',
  exploreFloor: 'Explore floor',
  residencesEyebrow: 'The residences',
  planFloors: 'Floors {from} to {to}',
  planFloorsOne: 'Floor {from}',
  planCount: '{n} residences',
  planCountOne: '{n} residence',
  planAvailable: '{n} available',
  planNone: 'None available',
  planFrom: 'From',
  planExplore: 'Explore a floor',
  ledgerEyebrow: 'Availability',
  ledgerTitle: 'Floor by floor',
  ledgerLede: 'Open any floor to see its plan, its rooms and a walk-through.',
  ledgerAll: 'All residences',
  ledgerOpen: 'Open',
  roomsEyebrow: 'The rooms',
  roomsTitle: 'Step into the rooms',
  roomsLede: 'Choose a residence, then a room. Each opens full screen inside the explorer.',
  roomsOpen: 'Open room view',
  walkEyebrow: 'Walk it',
  walkTitle: 'Walk the residence, room to room',
  walkBody: 'Move through the home the way you would in person: forward into the next room, sideways along the glass, back the way you came.',
  walkKeys: 'Use W A S D or the arrow keys',
  walkNote: 'The walk uses the rooms above in plan order.',
  amenitiesEyebrow: 'The building',
  visitEyebrow: 'Visit',
  imageNote: 'Illustrative',
  developerLabel: 'Developer',
  locationLabel: 'Location',
  skip: 'Skip to content',
  menu: 'Sections',
  factLabels: {
    residences: 'Residences',
    floors: 'Levels',
    available: 'Available now',
    from: 'Priced from',
    area: 'Whole-floor homes',
    beds: 'Bedrooms',
    top: 'To the crown',
  },
}

export const DEFAULT_SITE = {
  // a file with no section list keeps the original page; architecture, neighbourhood and inquiry are opted into
  sections: ['hero', 'tower', 'facts', 'residences', 'ledger', 'rooms', 'walk', 'amenities', 'visit'],
  facts: ['residences', 'floors', 'from', 'area'],
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o)
export const fillPath = (s, ctx) => String(s ?? '').replace(/\{([\w.]+)\}/g, (m, k) => {
  const v = get(ctx, k)
  return v == null || typeof v === 'object' ? m : String(v)
})
const pad2 = (n) => String(n).padStart(2, '0')

/** "3, 5 to 9, 12" style compression of a list of levels. */
export function rangeLabel(levels) {
  const ls = [...new Set(levels)].sort((a, b) => a - b)
  const out = []
  for (let i = 0; i < ls.length; ) {
    let j = i
    while (j + 1 < ls.length && ls[j + 1] === ls[j] + 1) j++
    out.push(j > i ? [ls[i], ls[j]] : [ls[i]])
    i = j + 1
  }
  return out
}

/** Column spans on a six-column grid that leave no hole: tile 0 full width, the rest in rows of 3, 2 or 1. */
export function roomSpans(n) {
  if (n <= 0) return []
  if (n === 1) return [6]
  if (n === 2) return [3, 3]
  const out = [6]
  let r = n - 1
  while (r > 0) {
    if (r === 1) out.push(6), (r = 0)
    else if (r === 2 || r === 4) out.push(3, 3), (r -= 2)
    else out.push(2, 2, 2), (r -= 3)
  }
  return out
}

/** Spans for `n` cards when the row holds `cols` (2 or 3): the last card or two stretch to fill the row. */
export function cardSpans(n, cols) {
  const w = 6 / cols
  const out = Array(n).fill(w)
  const rem = n % cols
  if (rem === 1 && n > 1) out[n - 1] = 6
  else if (rem === 1) out[0] = 6
  else if (rem === 2 && cols === 3) out[n - 1] = out[n - 2] = 3
  return out
}

/** Links out to the explorer and the walk. `base` reaches the explorer folder from the page; `p` is the `?p=` key. */
export function makeLinks({ base = '../', p, propertyId }) {
  const q = p ? `?p=${encodeURIComponent(p)}` : ''
  return {
    explorer: (unitId, roomId) => `${base}${q}${unitId ? `#/u/${unitId}${roomId ? `/${roomId}` : ''}` : ''}`,
    walk: (unitId, roomId) => `${base}walk/#/${propertyId}-${unitId}${roomId ? `/${roomId}` : ''}`,
  }
}

/** Everything the page shows, resolved from the file. */
export function buildModel(raw, { system = 'ft', links, asset = (x) => x } = {}) {
  const ix = indexProperty(raw)
  const { p } = ix
  const P = p.property
  const f = makeFormat(p, system)
  const site = { ...DEFAULT_SITE, ...(raw.site ?? {}) }
  site.copy = { ...(raw.site?.copy ?? {}) }
  const c = { ...LP_COPY, ...p.copy, ...site.copy, factLabels: { ...LP_COPY.factLabels, ...(site.copy.factLabels ?? {}) } }
  const tot = totals(ix)
  const units = [...ix.units.values()]
  const lk = links ?? makeLinks({ propertyId: P.id })
  const open = units.filter((u) => u.status === 'available' && u.price != null)
  const fromPrice = open.length ? Math.min(...open.map((u) => u.price)) : null
  const vars = { name: P.name, tagline: P.tagline ?? '', location: P.location ?? '', developer: P.developer ?? '', ...tot, residences: tot.residences }
  const concept = !!p.disclosure?.concept

  const plans = Object.entries(p.types).map(([key, t]) => {
    const us = units.filter((u) => u.typeKey === key).sort((a, b) => a.level - b.level)
    const avail = us.filter((u) => u.status === 'available' && u.price != null)
    const rep = [...avail].sort((a, b) => a.price - b.price)[0] ?? us[us.length - 1] ?? null
    const lv = rangeLabel(us.map((u) => u.level))
    return {
      key,
      name: t.name,
      beds: t.beds,
      baths: t.baths,
      area: t.area,
      view: t.view,
      blurb: t.blurb,
      count: us.length,
      available: avail.length,
      from: avail.length ? Math.min(...avail.map((u) => u.price)) : null,
      levels: lv,
      levelMin: us.length ? us[0].level : null,
      levelMax: us.length ? us[us.length - 1].level : null,
      rep,
      image: rep?.image ?? null,
      alt: rep?.alt ?? '',
      rooms: (rep?.rooms ?? []).filter((r) => r.image).map((r) => ({ id: r.id, name: r.name, blurb: r.blurb ?? '', image: r.image, alt: r.alt ?? r.name, size: r.size, href: lk.explorer(rep.id, r.id) })),
    }
  }).filter((pl) => pl.count > 0)

  const ledger = units
    .map((u) => ({ id: u.id, level: u.level, name: u.name, typeKey: u.typeKey, beds: u.beds, baths: u.baths, area: u.area, view: u.view, status: u.status, price: u.price, href: lk.explorer(u.id) }))
    .sort((a, b) => b.level - a.level)

  // top of the tower first, the way the page hovers it
  const stack = [...ix.floors].sort((a, b) => b.level - a.level).map((fl) => {
    const us = fl.resolved ?? []
    const sum = floorSummary(fl)
    if (!us.length) return { level: fl.level, kind: 'amenity', name: fl.name ?? `${c.floor} ${fl.level}`, blurb: fl.blurb ?? '' }
    const first = us.find((u) => u.status === 'available') ?? us[0]
    return {
      level: fl.level,
      kind: 'residence',
      single: us.length === 1,
      unit: first,
      count: us.length,
      available: sum.available,
      from: sum.from,
      href: lk.explorer(first.id),
      walk: us.length === 1 ? lk.walk(first.id) : null,
    }
  })

  const amenities = (p.amenities ?? []).map((a, i) => ({ n: pad2(i + 1), name: a.name, level: a.level, blurb: a.blurb ?? '' }))
  // what the inquiry form offers: every residence that is not sold, top floor first, with its price only when the file has one
  const topics = units
    .filter((u) => u.status !== 'sold')
    .sort((a, b) => b.level - a.level)
    .map((u) => ({ value: u.id, label: `${c.floor} ${u.level} · ${u.name} · ${u.status === 'available' && u.price != null ? f.priceShort(u.price) : u.status === 'available' ? c.priceOnRequest : f.status(u.status)}` }))

  const planCtx = Object.fromEntries(plans.map((pl) => [pl.key, { name: pl.name, beds: pl.beds, baths: pl.baths, area: f.area(pl.area), view: pl.view, count: pl.count, available: pl.available, from: pl.from != null ? f.priceShort(pl.from) : '', levelFrom: pl.levelMin, levelTo: pl.levelMax }]))
  const top = (() => {
    const lv = ix.levelsWithUnits.at(-1)
    const u = lv != null ? ix.byLevel.get(lv)?.resolved?.[0] : null
    return u?.elevation != null ? f.elev(u.elevation) : null
  })()
  const textCtx = { ...vars, plan: planCtx, from: fromPrice != null ? f.priceShort(fromPrice) : '', top: top ?? '' }
  const chapters = (site.chapters ?? []).map((ch) => ({
    levels: ch.levels,
    eyebrow: fillPath(ch.eyebrow ?? '', textCtx),
    title: fillPath(ch.title ?? '', textCtx),
    body: fillPath(ch.body ?? '', textCtx),
  }))

  const areas = plans.map((pl) => pl.area)
  const bedsAll = plans.map((pl) => pl.beds)
  const factVal = {
    residences: () => f.n(tot.residences),
    floors: () => f.n(tot.floors),
    available: () => f.n(tot.available),
    from: () => (fromPrice != null ? f.priceShort(fromPrice) : null),
    area: () => (areas.length ? (Math.min(...areas) === Math.max(...areas) ? f.area(areas[0]) : `${f.area(Math.min(...areas)).replace(/\s\D+$/, '')} to ${f.area(Math.max(...areas))}`) : null),
    beds: () => (bedsAll.length ? (Math.min(...bedsAll) === Math.max(...bedsAll) ? String(bedsAll[0]) : `${Math.min(...bedsAll)} to ${Math.max(...bedsAll)}`) : null),
    top: () => top,
  }
  const facts = (site.facts ?? []).map((k) => ({ key: k, value: factVal[k]?.() ?? null, label: c.factLabels[k] ?? k })).filter((x) => x.value)

  const walkUnit = (() => {
    const lv = site.walk?.level
    const u = lv != null ? ix.units.get(String(lv)) ?? units.find((x) => x.level === lv) : null
    return u ?? plans[0]?.rep ?? units[0]
  })()

  // a section whose content the file does not have is left out, so its number is not skipped
  const tour = site.mode === 'tour'
  const sections = tour ? [...TOUR, 'inquiry'] : (site.sections ?? SECTIONS).filter((s) => SECTIONS.includes(s) && (s !== 'architecture' || site.architecture) && (s !== 'neighbourhood' || site.neighbourhood))
  const num = Object.fromEntries(sections.filter((s) => !['hero', 'facts'].includes(s)).map((s, i) => [s, pad2(i + 1)]))
  const hasRooms = plans.some((pl) => pl.rooms.length)
  const seo = {
    title: site.seo?.title ?? (concept ? `${P.name}: concept demo of the Automaton tower website` : `${P.name}${P.location ? `, ${P.location}` : ''}`),
    description: site.seo?.description ?? fillPath(c.towerLede, vars) + ` ${P.name}${P.location ? `, ${P.location}` : ''}.`,
  }
  return { tour, raw, ix, p, P, f, c, system, site, tot, vars, concept, full: isFullFloor(raw), plans, ledger, stack, amenities, chapters, facts, walkUnit, num, walkHref: walkUnit ? lk.walk(walkUnit.id) : null, walkRoomHref: walkUnit ? lk.walk(walkUnit.id, walkUnit.rooms.find((r) => r.image)?.id) : null, sections, hasRooms, fromPrice, top, asset, links: lk, label: imageryLabel(p), seo, textCtx, topics, architecture: site.architecture ?? null, neighbourhood: site.neighbourhood ?? null, amenityImage: site.amenityImage ?? null }
}

// -------------------------------------------------------------------------------- render

const eyebrow = (n, text) => `<p class="eyebrow"><i>${esc(n)}</i><span>${esc(text)}</span></p>`
const lvlLabel = (c, from, to) => (from === to ? fill(c.levelOne, { from }) : fill(c.levelRange, { from, to }))
const rangeText = (c, r) => r.map(([a, b]) => (b == null ? fill(c.planFloorsOne, { from: a }) : fill(c.planFloors, { from: a, to: b }))).join(', ')

function statusChip(m, s) {
  return `<span class="chip" data-s="${esc(s)}">${esc(m.f.status(s))}</span>`
}

export function renderHeader(m) {
  const c = m.c
  const has = (s) => m.sections.includes(s)
  const form = has('inquiry')
  const nav = [
    has('architecture') && ['architecture', c.navArchitecture],
    has('tower') && ['tower', c.navTower],
    has('residences') && ['residences', c.navResidences],
    has('rooms') && m.hasRooms && !form && ['rooms', c.navRooms],
    has('amenities') && m.amenities.length && ['amenities', c.navAmenities],
    has('neighbourhood') && ['neighbourhood', c.navNeighbourhood],
    has('visit') && !form && ['visit', c.navVisit],
    form && ['inquiry', c.navInquire],
  ].filter(Boolean)
  return `<header class="lp-top" id="lp-top">
  <a class="brand" href="#top" aria-label="${esc(m.P.name)}"><b>${esc(m.P.name)}</b><span>${esc(m.P.location ?? '')}</span></a>
  <nav id="lp-nav" data-nav aria-label="${esc(c.menu)}">${nav.map(([id, label]) => `<a href="#${id}">${esc(label)}</a>`).join('')}</nav>
  <div class="seg unit-toggle" role="group" aria-label="Units"><button type="button" data-act="units" data-v="ft" aria-pressed="true">${esc(c.ft)}</button><button type="button" data-act="units" data-v="m" aria-pressed="false">${esc(c.m)}</button></div>
  <button type="button" class="btn ghost small hide-sm" data-act="tour">${esc(c.tour)}</button>
  ${form ? `<a class="btn primary small" href="#inquiry">${esc(c.navInquire)}</a>` : `<button type="button" class="btn primary small" data-act="book">${esc(c.book)}</button>`}
  <button type="button" class="lp-menu" data-nav-toggle="(max-width: 1000px)" aria-controls="lp-nav" aria-expanded="false"><span class="sr">${esc(c.menuOpen)}</span><i></i><i></i></button>
</header>`
}

const skyStyle = (h) => (Array.isArray(h.sky) && h.sky.length ? ` style="--sky-a:${esc(h.sky[0])};--sky-b:${esc(h.sky[1] ?? h.sky[0])}"` : '')
const words = (t) =>
  String(t ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>`)
    .join(' ')

export function renderHero(m) {
  const c = m.c
  const h = m.p.hero
  const pos = m.site.heroPosition ?? '50% 58%'
  return `<section class="lp-hero" id="top" data-sec="hero" aria-label="${esc(m.P.name)}">
  <div class="lp-hero-stage">
    <div class="lp-hero-world" id="lp-hero-world"${skyStyle(h)}><img src="${esc(m.asset(h.image))}" alt="${esc(h.alt)}" width="${h.size[0]}" height="${h.size[1]}" style="object-position:${esc(pos)}" fetchpriority="high" decoding="async"></div>
    <div class="lp-hero-shade"></div>
    <div class="lp-hero-copy" id="lp-hero-copy">
      <p class="eyebrow plain">${esc(fill(c.heroEyebrow, m.vars))}</p>
      <h1>${words(fill(c.heroTitle, m.vars))}</h1>
      <p class="lede">${esc(fill(c.heroSub, m.vars))}</p>
      <div class="cta">${m.sections.includes('residences') && m.sections.includes('inquiry') ? `<a class="btn primary" href="#residences">${esc(c.heroResidences)}</a><a class="btn ghost" href="#tower">${esc(c.heroCta)}</a>` : `<a class="btn primary" href="#tower">${esc(c.heroCta)}</a><button type="button" class="btn ghost" data-act="tour">${esc(c.tour)}</button>`}</div>
    </div>
    <p class="lp-cue" id="lp-cue" aria-hidden="true"><span>${esc(c.scrollCue)}</span><i></i></p>
    ${m.concept ? `<p class="lp-tag">${esc(c.conceptTag)}</p>` : ''}
    <p class="lp-imagery">${esc(m.label)}</p>
  </div>
</section>`
}

export function renderFacts(m) {
  if (!m.facts.length) return ''
  return `<section class="lp-facts" data-sec="facts" aria-label="${esc(m.P.name)}"><dl style="--n:${m.facts.length}">${m.facts.map((x) => `<div class="rv"><dd class="num">${esc(x.value)}</dd><dt>${esc(x.label)}</dt></div>`).join('')}</dl></section>`
}

export function renderChapters(m) {
  return m.chapters
    .map((ch, i) => {
      const [a, b] = ch.levels ?? []
      return `<li class="lp-chapter" data-from="${a ?? ''}" data-to="${b ?? a ?? ''}"><p class="eyebrow plain">${esc(ch.eyebrow || (a != null ? lvlLabel(m.c, a, b ?? a) : ''))}</p><h3>${esc(ch.title)}</h3><p>${esc(ch.body)}</p><span class="lp-lv num">${a != null ? esc(lvlLabel(m.c, a, b ?? a)) : ''}</span></li>`
    })
    .join('')
}

export function renderTower(m) {
  const c = m.c
  const h = m.p.hero
  const t = h.tower
  const n = m.stack.length
  const edges = t.edges ?? Array.from({ length: n + 1 }, (_, i) => t.y[0] + ((t.y[1] - t.y[0]) * i) / n)
  const zTop = edges[0]
  const zBot = edges[n]
  return `<section class="lp-tower" id="tower" data-sec="tower" aria-labelledby="lp-tower-title" data-chapters="${m.chapters.length}" data-headroom="${h.headroom ?? 0}">
  <div class="lp-stage">
    <div class="lp-title"><p class="eyebrow"><i>${esc(m.num.tower)}</i><span>${esc(c.towerEyebrow)}</span></p><h2 id="lp-tower-title">${esc(fill(c.towerTitle, m.vars))}</h2><p class="lede">${esc(fill(c.towerLede, m.vars))}</p></div>
    <div class="lp-view">
      <div class="lp-world" id="lp-world"${skyStyle(h)}>
        <img src="${esc(m.asset(h.image))}" alt="" width="${h.size[0]}" height="${h.size[1]}" decoding="async" draggable="false">
        <div class="lp-zone" id="lp-zone" tabindex="0" role="group" aria-label="${esc(`${m.P.name}: ${c.hoverHint}`)}" data-top="${zTop}" data-bottom="${zBot}" data-edges="${esc(edges.join(','))}" style="left:${t.x[0] * 100}%;top:${zTop * 100}%;width:${(t.x[1] - t.x[0]) * 100}%;height:${(zBot - zTop) * 100}%"><div class="lp-band" id="lp-band"></div></div>
      </div>
      <div class="lp-vignette"></div>
      <div class="lp-scan" id="lp-scan" aria-hidden="true"><i></i></div>
      <span class="lp-lead" id="lp-lead" hidden></span>
      <div class="lp-hud" aria-hidden="true"><span class="eyebrow plain">${esc(c.levelWord)}</span><b class="num" id="lp-hud-level">${esc(pad2(m.stack.at(-1)?.level ?? 1))}</b><span class="num" id="lp-hud-elev"></span></div>
      <p class="lp-hint" id="lp-hint"><i></i>${esc(c.hoverHint)}</p>
      <div class="lp-card" id="lp-card" role="region" aria-live="polite" aria-label="${esc(c.floor)}" hidden></div>
    </div>
    <ol class="lp-chapters" id="lp-chapters">${renderChapters(m)}</ol>
  </div>
</section>`
}

export function renderPlans(m) {
  const c = m.c
  const d = cardSpans(m.plans.length, 3)
  const tb = cardSpans(m.plans.length, 2)
  const cards = m.plans
    .map((pl, i) => {
      const from = pl.from != null ? `<p class="from"><span>${esc(c.planFrom)}</span><b class="num">${esc(m.f.price(pl.from))}</b></p>` : `<p class="from"><b>${esc(pl.rep ? m.f.status(pl.rep.status) : '')}</b></p>`
      return `<article class="lp-plan rv" style="--sd:${d[i]};--st:${tb[i]}">
  <a class="lp-plan-img" href="${esc(pl.rep ? m.links.explorer(pl.rep.id) : '#')}" tabindex="-1" aria-hidden="true"><img src="${esc(m.asset(pl.image))}" alt="" loading="lazy" decoding="async"><span class="lp-corner">${esc(c.imageNote)}</span></a>
  <div class="lp-plan-body">
    <p class="meta num">${esc(rangeText(c, pl.levels))} · ${esc(fill(pl.count === 1 ? c.planCountOne : c.planCount, { n: pl.count }))} · ${esc(pl.available ? fill(c.planAvailable, { n: pl.available }) : c.planNone)}</p>
    <h3>${esc(pl.name)}</h3>
    <ul class="spec num"><li>${esc(m.f.beds(pl.beds))}</li><li>${esc(m.f.baths(pl.baths))}</li><li>${esc(m.f.area(pl.area))}</li>${m.full ? `<li>${esc(c.wholeFloor)}</li>` : ''}</ul>
    ${pl.view ? `<p class="view"><span>${esc(c.facing)}</span> ${esc(pl.view)}</p>` : ''}
    ${pl.blurb ? `<p class="blurb">${esc(pl.blurb)}</p>` : ''}
    <div class="lp-plan-foot">${from}<div class="cta"><a class="btn primary small" href="${esc(pl.rep ? m.links.explorer(pl.rep.id) : '#')}">${esc(c.planExplore)}</a>${pl.rep && m.sections.includes('inquiry') ? `<a class="btn ghost small" href="#inquiry" data-act="inquire" data-unit="${esc(pl.rep.id)}">${esc(c.inquire)}</a>` : pl.rep ? `<a class="btn ghost small" href="${esc(m.links.walk(pl.rep.id))}">${esc(c.walk)}</a>` : ''}</div></div>
  </div>
</article>`
    })
    .join('')
  return `<section class="lp-sec lp-residences" id="residences" data-sec="residences" aria-labelledby="lp-res-title">
  <div class="lp-head rv">${eyebrow(m.num.residences, c.residencesEyebrow)}<h2 id="lp-res-title">${esc(c.residencesTitle)}</h2><p class="lede">${esc(c.residencesLede)}</p></div>
  <div class="lp-plans" data-n="${m.plans.length}">${cards}</div>
</section>`
}

export function renderLedger(m, filter = 'all') {
  const c = m.c
  const rows = m.ledger
    .map(
      (r) => `<tr data-plan="${esc(r.typeKey)}" data-s="${esc(r.status)}"><th scope="row" class="num">${esc(pad2(r.level))}</th><td class="nm">${esc(r.name)}</td><td class="num hide-sm">${esc(m.f.beds(r.beds))} · ${esc(m.f.baths(r.baths))}</td><td class="num hide-sm">${esc(m.f.area(r.area))}</td><td class="hide-md">${esc(r.view ?? '')}</td><td class="pr num">${r.status === 'available' && r.price != null ? esc(m.f.price(r.price)) : r.status === 'available' ? `<span class="por">${esc(c.priceOnRequest)}</span>` : statusChip(m, r.status)}</td><td class="go"><a href="${esc(r.href)}" data-act="res" data-unit="${esc(r.id)}" aria-haspopup="dialog" aria-label="${esc(`${c.details}: ${c.floor} ${r.level}, ${r.name}`)}">${esc(c.details)}<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M7 5l5 5-5 5"/></svg></a></td></tr>`,
    )
    .join('')
  const chips = [['all', c.ledgerAll], ...m.plans.map((pl) => [pl.key, pl.name])]
    .map(([k, label]) => `<button type="button" class="chipbtn" data-act="ledger-filter" data-v="${esc(k)}" aria-pressed="${k === filter}">${esc(label)}</button>`)
    .join('')
  return `<section class="lp-sec lp-ledger" id="availability" data-sec="ledger" aria-labelledby="lp-led-title">
  <div class="lp-head rv">${eyebrow(m.num.ledger, c.ledgerEyebrow)}<h2 id="lp-led-title">${esc(c.ledgerTitle)}</h2><p class="lede">${esc(c.ledgerLede)}</p></div>
  <div class="lp-filters rv" role="group" aria-label="${esc(c.ledgerTitle)}">${chips}</div>
  <div class="lp-table rv"><table><thead><tr><th scope="col">${esc(c.tableLevel)}</th><th scope="col">${esc(c.tableUnit)}</th><th scope="col" class="hide-sm">${esc(c.tableBeds)} · ${esc(c.tableBaths)}</th><th scope="col" class="hide-sm">${esc(c.tableSize)}</th><th scope="col" class="hide-md">${esc(c.tableView)}</th><th scope="col">${esc(c.tablePrice)}</th><th scope="col"><span class="sr">${esc(c.ledgerOpen)}</span></th></tr></thead><tbody>${rows}</tbody></table></div>
</section>`
}

export function renderRoomGrid(m, key) {
  const pl = m.plans.find((x) => x.key === key) ?? m.plans.find((x) => x.rooms.length)
  if (!pl) return ''
  const spans = roomSpans(pl.rooms.length)
  return pl.rooms
    .map(
      (r, i) => `<a class="lp-room${i === 0 ? ' lead' : ''}" href="${esc(r.href)}" style="--span:${spans[i]}"><figure><img src="${esc(m.asset(r.image))}" alt="${esc(r.alt)}" loading="lazy" decoding="async"><figcaption><b>${esc(r.name)}</b>${r.size ? `<span class="num">${esc(m.f.dims(r.size))}</span>` : ''}${r.blurb && i === 0 ? `<em>${esc(r.blurb)}</em>` : ''}</figcaption></figure><span class="lp-corner">${esc(m.c.imageNote)}</span><span class="lp-open">${esc(m.c.roomsOpen)}</span></a>`,
    )
    .join('')
}

export function renderRooms(m, key) {
  if (!m.hasRooms) return ''
  const c = m.c
  const withRooms = m.plans.filter((p) => p.rooms.length)
  const cur = withRooms.find((p) => p.key === key) ?? withRooms[0]
  const tabs = withRooms.length > 1 ? `<div class="lp-filters rv" role="group" aria-label="${esc(c.roomsTitle)}">${withRooms.map((p) => `<button type="button" class="chipbtn" data-act="rooms-plan" data-v="${esc(p.key)}" aria-pressed="${p.key === cur.key}">${esc(p.name)}</button>`).join('')}</div>` : ''
  return `<section class="lp-sec lp-rooms" id="rooms" data-sec="rooms" aria-labelledby="lp-rooms-title">
  <div class="lp-head rv">${eyebrow(m.num.rooms, c.roomsEyebrow)}<h2 id="lp-rooms-title">${esc(c.roomsTitle)}</h2><p class="lede">${esc(c.roomsLede)}</p></div>
  ${tabs}
  <div class="lp-rooms-grid rv" id="lp-rooms-grid">${renderRoomGrid(m, cur.key)}</div>
</section>`
}

export function renderWalk(m) {
  if (!m.walkUnit) return ''
  const c = m.c
  const room = m.walkUnit.rooms.find((r) => r.image)
  const keys = ['W', 'A', 'S', 'D']
  return `<section class="lp-sec lp-walk" id="walk" data-sec="walk" aria-labelledby="lp-walk-title">
  <div class="lp-walk-copy rv">${eyebrow(m.num.walk, c.walkEyebrow)}<h2 id="lp-walk-title">${esc(c.walkTitle)}</h2><p class="lede">${esc(c.walkBody)}</p>
    <p class="keys" aria-label="${esc(c.walkKeys)}">${keys.map((k) => `<kbd>${k}</kbd>`).join('')}<span>${esc(c.walkKeys)}</span></p>
    <div class="cta"><a class="btn primary" href="${esc(m.walkHref)}">${esc(`${c.walk}: ${c.floor} ${m.walkUnit.level}`)}</a><button type="button" class="btn ghost" data-act="tour">${esc(c.tour)}</button></div>
    <p class="note">${esc(c.walkNote)}</p></div>
  <a class="lp-walk-frame rv" href="${esc(m.walkHref)}" aria-label="${esc(`${c.walk}: ${c.floor} ${m.walkUnit.level}`)}">${room ? `<img src="${esc(m.asset(room.image))}" alt="" loading="lazy" decoding="async">` : ''}<span class="pad" aria-hidden="true"><i class="u"></i><i class="l"></i><i class="r"></i><i class="d"></i></span><span class="lp-corner">${esc(c.imageNote)}</span></a>
</section>`
}

export function renderAmenities(m) {
  if (!m.amenities.length) return ''
  const c = m.c
  return `<section class="lp-sec lp-amenities" id="amenities" data-sec="amenities" aria-labelledby="lp-am-title">
  <div class="lp-head rv">${eyebrow(m.num.amenities, c.amenitiesEyebrow)}<h2 id="lp-am-title">${esc(c.amenitiesTitle)}</h2>${c.amenitiesLede ? `<p class="lede">${esc(c.amenitiesLede)}</p>` : ''}</div>
  <div class="lp-am-wrap${m.amenityImage ? ' has-fig' : ''}">${m.amenityImage ? figure(m, m.amenityImage, 'lp-am-fig rv') : ''}<ol class="lp-am">${m.amenities.map((a) => `<li class="rv"><span class="lv num">${esc(pad2(a.level))}</span><div><h3>${esc(a.name)}</h3><p>${esc(a.blurb)}</p></div><span class="lvl num">${esc(`${c.level} ${a.level}`)}</span></li>`).join('')}</ol></div>
</section>`
}

export function renderVisit(m) {
  const c = m.c
  return `<section class="lp-visit" id="visit" data-sec="visit" aria-labelledby="lp-visit-title">
  <div class="lp-visit-bg" aria-hidden="true"><img src="${esc(m.asset(m.p.hero.image))}" alt="" loading="lazy" decoding="async"></div>
  <div class="lp-visit-in rv">${eyebrow(m.num.visit, c.visitEyebrow)}<h2 id="lp-visit-title">${esc(c.contactTitle)}</h2><p class="lede">${esc(c.contactLede)}</p>
    <div class="cta"><button type="button" class="btn primary" data-act="tour">${esc(c.tour)}</button><button type="button" class="btn ghost" data-act="book">${esc(c.book)}</button></div></div>
</section>`
}

export function renderFooter(m) {
  const c = m.c
  const d = m.p.disclosure
  return `<footer class="lp-foot" data-sec="footer">
  <div class="lp-foot-in">
    <div><b class="brand-name">${esc(m.P.name)}</b>${m.P.location ? `<p>${esc(c.locationLabel)}: ${esc(m.P.location)}</p>` : ''}${m.P.developer ? `<p>${esc(c.developerLabel)}: ${esc(m.P.developer)}</p>` : ''}</div>
    <div class="note"><p>${esc(m.label)}</p>${d?.note ? `<p>${esc(d.note)}</p>` : ''}</div>
    <p class="made">${esc(c.builtBy)}</p>
  </div>
</footer>`
}

const figure = (m, img, cls = '') => (img?.src ? `<figure class="lp-fig ${cls}"><a href="${esc(m.asset(img.src))}" data-gallery="tower" data-caption="${esc(img.caption ?? img.alt ?? '')}"><img src="${esc(m.asset(img.small ?? img.src))}"${img.small ? ` srcset="${esc(m.asset(img.small))} 960w, ${esc(m.asset(img.src))} 2000w" sizes="${esc(img.sizes ?? '(max-width: 900px) 100vw, 60vw')}"` : ''} alt="${esc(img.alt ?? '')}" width="${img.size?.[0] ?? 2000}" height="${img.size?.[1] ?? 1131}" loading="lazy" decoding="async"></a>${img.caption ? `<figcaption>${esc(img.caption)}</figcaption>` : ''}</figure>` : '')

/** Architecture: the building at eye level, what it is made of, and how big it is. From `site.architecture`. */
export function renderArchitecture(m) {
  const a = m.architecture
  if (!a) return ''
  const c = m.c
  const mats = (a.materials ?? []).map((x) => `<li><b>${esc(x.name)}</b>${x.note ? `<span>${esc(x.note)}</span>` : ''}</li>`).join('')
  return `<section class="lp-sec lp-arch" id="architecture" data-sec="architecture" aria-labelledby="lp-arch-title">
  ${figure(m, a.image, 'lp-arch-fig rv')}
  <div class="lp-arch-copy rv">${eyebrow(m.num.architecture, a.eyebrow ?? c.architectureEyebrow)}<h2 id="lp-arch-title">${esc(fillPath(a.title, m.textCtx))}</h2>${a.body ? `<p class="lede">${esc(fillPath(a.body, m.textCtx))}</p>` : ''}${mats ? `<ul class="lp-mats">${mats}</ul>` : ''}</div>
</section>`
}

/** Neighbourhood: what is around the building, in a few lines, with one picture. From `site.neighbourhood`. */
export function renderNeighbourhood(m) {
  const n = m.neighbourhood
  if (!n) return ''
  const c = m.c
  const places = (n.places ?? []).map((x) => `<li class="rv"><h3>${esc(x.name)}</h3>${x.note ? `<p>${esc(x.note)}</p>` : ''}</li>`).join('')
  return `<section class="lp-sec lp-hood" id="neighbourhood" data-sec="neighbourhood" aria-labelledby="lp-hood-title">
  <div class="lp-head rv">${eyebrow(m.num.neighbourhood, n.eyebrow ?? c.neighbourhoodEyebrow)}<h2 id="lp-hood-title">${esc(fillPath(n.title, m.textCtx))}</h2>${n.body ? `<p class="lede">${esc(fillPath(n.body, m.textCtx))}</p>` : ''}</div>
  ${figure(m, n.image, 'lp-hood-fig rv')}
  ${places ? `<ul class="lp-places">${places}</ul>` : ''}
</section>`
}

/** The inquiry: the shared form, posting to the kit's lead endpoint, with the residences as the topic list. */
export function renderInquirySection(m) {
  const c = m.c
  const site = m.p.booking?.site ?? m.P.id
  const endpoint = `${(m.p.booking?.kit ?? '').replace(/\/$/, '')}/api/lead`
  return `<section class="lp-inquiry" id="inquiry" data-sec="inquiry" aria-labelledby="lp-inq-title">
  <div class="lp-inquiry-in">
    <div class="lp-inquiry-copy rv">${eyebrow(m.num.inquiry, c.inquiryEyebrow)}<h2 id="lp-inq-title">${esc(c.inquiryTitle)}</h2><p class="lede">${esc(c.inquiryLede)}</p>
      <p class="lp-or">${esc(c.inquiryOr)}</p><div class="cta"><button type="button" class="btn ghost small" data-act="tour">${esc(c.tour)}</button><button type="button" class="btn ghost small" data-act="book">${esc(c.book)}</button></div></div>
    <div class="lp-inquiry-form rv">${renderInquiry({ id: 'lp-iq', site, endpoint, topics: m.topics, topicLabel: c.inquiryTopic, contact: m.P.contact?.email ?? m.P.contact?.phone ?? '', copy: m.site.inquiryCopy ?? {} })}</div>
  </div>
</section>`
}

/** One residence's details, for the dialog the ledger, plan cards and floor cards open. */
export function renderResidence(m, unitId) {
  const u = m.ix.units.get(String(unitId))
  if (!u) return ''
  const c = m.c
  const open = u.status === 'available'
  const price = open && u.price != null ? `<p class="lp-res-price num"><span>${esc(c.priceFrom)}</span><b>${esc(m.f.price(u.price))}</b></p>` : open ? `<p class="lp-res-price"><b>${esc(c.priceOnRequest)}</b></p><p class="lp-res-note">${esc(c.pendingNote)}</p>` : `<p class="lp-res-price">${statusChip(m, u.status)}</p>`
  const rooms = (u.rooms ?? []).map((r) => `<li><span>${esc(r.name)}</span>${r.size ? `<span class="num">${esc(m.f.dims(r.size))}</span>` : ''}</li>`).join('')
  const canInquire = u.status !== 'sold' && m.sections.includes('inquiry')
  return `<div class="lp-res-head"><p class="eyebrow plain num">${esc(`${c.floor} ${u.level}`)}${m.full ? ` · ${esc(c.wholeFloor)}` : ''}${u.elevation != null ? ` · ${esc(c.elevation)} ${esc(m.f.elev(u.elevation))}` : ''}</p><h2 id="lp-res-title">${esc(u.name)}</h2></div>
${price}
<ul class="spec num"><li>${esc(m.f.beds(u.beds))}</li><li>${esc(m.f.baths(u.baths))}</li><li>${esc(m.f.area(u.area))}</li></ul>
${u.view ? `<p class="view"><span>${esc(c.facing)}</span> ${esc(u.view)}</p>` : ''}
${u.image ? `<figure class="lp-res-plan"><img src="${esc(m.asset(u.image))}" alt="${esc(u.alt ?? `${c.resPlan}: ${u.name}`)}" loading="lazy" decoding="async"><figcaption>${esc(c.resPlan)} · ${esc(c.imageNote)}</figcaption></figure>` : ''}
${rooms ? `<div class="lp-res-rooms"><p class="eyebrow plain">${esc(c.resRooms)}</p><ul class="num">${rooms}</ul></div>` : ''}
<div class="cta">${canInquire ? `<a class="btn primary" href="#inquiry" data-act="inquire" data-unit="${esc(u.id)}">${esc(c.inquireUnit)}</a>` : ''}<a class="btn ghost" href="${esc(m.links.explorer(u.id))}">${esc(c.resExplore)}</a>${m.full ? `<a class="btn ghost" href="${esc(m.links.walk(u.id))}">${esc(c.walk)}</a>` : ''}</div>`
}

const RENDER = { hero: renderHero, architecture: renderArchitecture, facts: renderFacts, tower: renderTower, residences: renderPlans, ledger: renderLedger, rooms: renderRooms, walk: renderWalk, amenities: renderAmenities, neighbourhood: renderNeighbourhood, visit: renderVisit, inquiry: renderInquirySection }

/** The whole page body (what goes inside #app). */
export function renderPage(m) {
  if (m.tour) return renderTourPage(m, { footer: renderFooter })
  const body = m.sections.map((s) => RENDER[s]?.(m) ?? '').join('\n')
  const c = m.c
  const extra = m.sections.includes('inquiry')
    ? `<nav class="lp-dock" aria-label="${esc(c.quickActions)}">${m.sections.includes('residences') ? `<a class="btn ghost small" href="#residences">${esc(c.navResidences)}</a>` : ''}<a class="btn primary small" href="#inquiry">${esc(c.navInquire)}</a></nav>
<dialog class="lp-res" id="lp-res" aria-labelledby="lp-res-title"><button type="button" class="lp-res-x" data-act="res-close" aria-label="${esc(c.close)}">×</button><div class="lp-res-body"></div></dialog>`
    : ''
  return `<a class="skip" href="#main">${esc(c.skip)}</a>\n${renderHeader(m)}\n<main id="main">\n${body}\n</main>\n${renderFooter(m)}\n${extra}`
}

// -------------------------------------------------------------------------------- checks

/** Check the `site` block against the rest of the file. Returns { errors, warnings }. */
export function validateSite(raw) {
  const errors = []
  const warnings = []
  const s = raw.site
  if (s == null) return { errors, warnings: ['no "site" block: the landing page falls back to default copy and sections'] }
  if (typeof s !== 'object' || Array.isArray(s)) return { errors: ['site must be an object'], warnings }
  const m = buildModel(raw)
  if (s.mode === 'tour') {
    const t = validateTour(raw, m)
    errors.push(...t.errors)
    warnings.push(...t.warnings)
  }
  if (s.sections && s.mode !== 'tour') {
    for (const k of s.sections) if (!SECTIONS.includes(k)) errors.push(`site.sections: "${k}" is not a section (${SECTIONS.join(', ')})`)
    if (new Set(s.sections).size !== s.sections.length) errors.push('site.sections lists a section twice')
    if (!s.sections.includes('hero')) warnings.push('site.sections has no "hero": the page will open on the next section')
  }
  for (const k of s.facts ?? []) if (!FACTS.includes(k)) errors.push(`site.facts: "${k}" is not a fact (${FACTS.join(', ')})`)
  for (const k of s.facts ?? []) if (FACTS.includes(k) && !m.facts.find((x) => x.key === k)) warnings.push(`site.facts: "${k}" has no value in this file and is left out`)
  const levels = m.ix.floors.map((f) => f.level)
  const min = Math.min(...levels)
  const max = Math.max(...levels)
  const covered = new Set()
  ;(s.chapters ?? []).forEach((ch, i) => {
    const w = `site.chapters[${i}]`
    if (!ch.title) errors.push(`${w}: title missing`)
    if (!ch.body) warnings.push(`${w}: body missing`)
    if (!Array.isArray(ch.levels) || ch.levels.length < 1 || ch.levels.length > 2 || !ch.levels.every(Number.isInteger)) return errors.push(`${w}.levels must be [from] or [from, to], whole numbers`)
    const [a, b = a] = ch.levels
    if (a > b) errors.push(`${w}.levels: from ${a} is above to ${b}`)
    if (a < min || b > max) errors.push(`${w}.levels ${a} to ${b} is outside the building (${min} to ${max})`)
    for (let l = a; l <= b; l++) covered.add(l)
    for (const field of ['eyebrow', 'title', 'body']) if (/\{[\w.]+\}/.test(m.chapters[i][field] ?? '')) errors.push(`${w}.${field}: unresolved {token}: ${(m.chapters[i][field].match(/\{[\w.]+\}/) ?? [])[0]}`)
  })
  if (s.mode === 'tour') {
    // the tour has no climb, so floor chapters are not needed
  } else if ((s.chapters ?? []).length) {
    const gaps = levels.filter((l) => !covered.has(l))
    if (gaps.length) warnings.push(`site.chapters leave levels without a chapter: ${rangeLabel(gaps).map(([a, b]) => (b ? `${a} to ${b}` : a)).join(', ')}`)
  } else warnings.push('site.chapters is empty: the tower section scrolls with no story on it')
  if (s.walk?.level != null && !levels.includes(s.walk.level)) errors.push(`site.walk.level ${s.walk.level} is not a floor`)
  if (s.walk?.level != null && !m.ix.units.get(String(s.walk.level)) && !m.ix.floors.find((f) => f.level === s.walk.level)?.resolved?.length) errors.push(`site.walk.level ${s.walk.level} is not a residence floor`)
  for (const k of Object.keys(s.copy ?? {})) if (!(k in LP_COPY) && !(k in m.p.copy)) warnings.push(`site.copy.${k} is not a known string and is ignored`)
  return { errors, warnings }
}

/** A complete static page for a property: what the build tool writes and what a search engine reads. */
export function renderDocument(m, { cssHref = 'tower.css', scriptSrc = 'tower.mjs', dataHref, iconHref = '../../favicon.svg', fontCss = '', themeVars = '' } = {}) {
  const files = m.p.theme.fonts?.files ?? []
  if (!fontCss && files.length) fontCss = files.map((f) => `@font-face{font-family:${JSON.stringify(f.family)};src:url(${JSON.stringify(m.asset(f.src))}) format("woff2");font-weight:${f.weight ?? '400'};font-style:${f.style ?? 'normal'};font-display:swap}`).join('')
  const preload = files.filter((f) => f.style !== 'italic').slice(0, 2).map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${esc(m.asset(f.src))}">`).join('\n')
  const ld = m.concept
    ? ''
    : `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'ApartmentComplex', name: m.P.name, description: m.seo.description, ...(m.P.location ? { address: { '@type': 'PostalAddress', addressLocality: m.P.location } } : {}) }).replace(/</g, '\\u003c')}</script>`
  return `<!doctype html>
<html lang="en" data-shape="${esc(m.p.theme.shape)}" data-caps="${esc(m.p.theme.caps)}"${themeVars ? ` style="${esc(themeVars)}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(m.seo.title)}</title>
<meta name="description" content="${esc(m.seo.description)}">
<meta name="theme-color" content="${esc(m.p.theme.palette.bg)}">
${m.concept ? '<meta name="robots" content="noindex">' : ''}
<link rel="icon" href="${esc(iconHref)}" type="image/svg+xml">
${preload}
<link rel="stylesheet" href="${esc(cssHref)}">
<script>
// back from the explorer's reverse camera move: paint its last frame (the floor's band on the façade) before anything else
try {
  var r = JSON.parse(sessionStorage.getItem('tour-return') || 'null')
  if (r && Date.now() - r.t < 20000 && /^[\\w-]+$/.test(r.unit) && new URLSearchParams(location.search).get('sel') === r.unit) {
    document.documentElement.classList.add('return-bridge')
    document.documentElement.style.setProperty('--return-frame', 'url("' + encodeURI(r.frame) + '")')
  }
} catch (e) {}
</script>
${fontCss ? `<style>${fontCss}</style>` : ''}
${ld}
<script type="module" src="${esc(scriptSrc)}"${dataHref ? ` data-property="${esc(dataHref)}"` : ''}></script>
</head>
<body>
<div id="app" data-prerendered>
${renderPage(m)}
</div>
</body>
</html>
`
}
