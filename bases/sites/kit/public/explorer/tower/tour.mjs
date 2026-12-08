// The tower as one connected architectural tour (`site.mode: "tour"`): five chapters, each a scroll-driven camera
// scene that settles into a calm, readable panel with one useful action. Pure: markup and checks only, runs in Node
// for the prerender. The browser side (camera, selection, compare) is tourplay.mjs.
//
//   arrival       street level to the entry to the lobby (matched stills); Explore residences straight away
//   architecture  rise along the façade, settle on a detail; each material opens a short explanation
//   residences    the moving tower becomes a stable elevation drawing; pick a floor, open its plan, compare, inquire
//   inside        the chosen residence's rooms; the choice is carried into the inquiry form
//   visit         the view from a residence window resolves into the location and Request a viewing
import { esc, fillPath, renderInquirySection } from './landing.mjs'

export const TOUR = ['arrival', 'architecture', 'residences', 'inside', 'visit']

export const TOUR_COPY = {
  navArrival: 'Arrival',
  navArchitecture: 'Architecture',
  navResidences: 'Residences',
  navInside: 'Inside',
  navVisit: 'Visit',
  navContact: 'Contact',
  explore: 'Explore residences',
  enterRes: 'Enter residence',
  allFloors: 'All floors',
  floorList: 'Choose a floor',
  pickHint: 'Point at a floor on the tower, or choose from the list.',
  pickHintTouch: 'Tap a floor on the tower, or choose from the list.',
  closeList: 'Close',
  floorsLabel: 'Floors',
  floorsHint: 'Each floor opens its residence. Up and down arrows move between floors and preview them; Enter or Space opens one.',
  selected: 'Selected residence',
  planDetails: 'Floor plan and details',
  enterFloor: 'Enter the 3D floor',
  openResidence: 'Open this residence',
  interior: 'Interior',
  conceptRender: 'Concept render',
  seeInside: 'See inside',
  inquire: 'Inquire',
  outdoor: 'Outdoor',
  keyFacts: 'Key dimensions',
  lowerFloor: 'Lower floor',
  higherFloor: 'Higher floor',
  unitsLabel: 'Units',
  compareTitle: 'Compare the available residences',
  compareLede: 'Sort by bedrooms, area or outdoor space. Select a row to make it your residence for the rest of the tour.',
  sortBy: 'Sort by',
  colFloor: 'Floor',
  colResidence: 'Residence',
  colBeds: 'Beds',
  colArea: 'Area',
  colBaths: 'Baths',
  colOutdoor: 'Outdoor',
  colPrice: 'Price',
  select: 'Select',
  selectedMark: 'Selected',
  none: 'No residences are available right now.',
  insideFor: 'Inside {residence}',
  insideRooms: 'The rooms',
  change: 'Choose another floor',
  walk: 'Walk this residence',
  viewing: 'Request a viewing',
  brochure: 'Download brochure',
  amenityFloor: 'Amenity floor',
  crown: 'Crown',
  illustrative: 'Illustrative',
  materialsTitle: 'What it is made of',
}

const pad2 = (n) => String(n).padStart(2, '0')

/** The tour's own data, resolved against the model: images, chapters, the default residence, outdoor space. */
export function tourModel(m) {
  const t = m.site.tour ?? {}
  const c = { ...TOUR_COPY, ...(t.copy ?? {}) }
  const img = (key) => {
    const i = (t.images ?? {})[key]
    if (!i) return null
    // `phone`: an optional crop of its own for phones ({src, small, size}), e.g. more sky so a tower's crown clears the header
    const ph = i.phone?.src ? { src: m.asset(i.phone.src), small: i.phone.small ? m.asset(i.phone.small) : null, w: i.phone.size?.[0] ?? 2000, h: i.phone.size?.[1] ?? 1131 } : null
    return { key, src: m.asset(i.src), small: i.small ? m.asset(i.small) : null, alt: i.alt ?? '', w: i.size?.[0] ?? 2000, h: i.size?.[1] ?? 1131, caption: i.caption ?? '', phone: ph }
  }
  const units = [...m.ix.units.values()]
  const outdoorOf = (u) => m.p.types?.[u.typeKey]?.outdoor ?? null
  const available = units.filter((u) => u.status === 'available').sort((a, b) => a.level - b.level)
  const pick = t.residences?.defaultLevel != null ? units.find((u) => u.level === t.residences.defaultLevel) : null
  const selected = pick ?? (m.walkUnit?.status === 'available' ? m.walkUnit : null) ?? available[0] ?? units[0] ?? null
  return { t, c, img, units, available, outdoorOf, selected }
}

const PHONE_MQ = '(max-width: 759px)'
// a camera frame covers the screen: it is as wide as the screen or as wide as its aspect needs at full height
const coverSizes = (w, h) => `max(100vw, ${Math.ceil((w / h) * 100)}vh)`
const phoneSrc = (ph) => (ph.small ? `${esc(ph.small)} ${Math.round(ph.w / 2)}w, ${esc(ph.src)} ${ph.w}w` : esc(ph.src))
const imgTag = (x, { eager = false, cls = '', sizes = '100vw', alt } = {}) =>
  x
    ? `${x.phone ? `<picture><source media="${PHONE_MQ}" srcset="${phoneSrc(x.phone)}" sizes="${esc(sizes === 'cover' ? coverSizes(x.phone.w, x.phone.h) : sizes)}" width="${x.phone.w}" height="${x.phone.h}">` : ''}<img${cls ? ` class="${cls}"` : ''} src="${esc(x.small ?? x.src)}"${x.small ? ` srcset="${esc(x.small)} 960w, ${esc(x.src)} ${x.w}w" sizes="${esc(sizes === 'cover' ? coverSizes(x.w, x.h) : sizes)}"` : ''} alt="${esc(alt ?? x.alt)}" width="${x.w}" height="${x.h}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" draggable="false">${x.phone ? '</picture>' : ''}`
    : ''

// One camera frame: an image and the camera keys it moves through ({at:[x,y] of the image, z: zoom, s:[x,y] of the screen}).
function frame(x, keys, { from, to, key = false, eager = false, decorative = true, extra = '' } = {}) {
  if (!x) return ''
  return `<div class="t-frame${key ? ' key' : ''}" data-in="${from}" data-out="${to}" data-w="${x.w}" data-h="${x.h}"${x.phone ? ` data-wm="${x.phone.w}" data-hm="${x.phone.h}"` : ''} data-keys="${esc(JSON.stringify(keys))}" style="--fx:${((keys[0]?.at?.[0] ?? 0.5) * 100).toFixed(1)}%;--fy:${((keys[0]?.at?.[1] ?? 0.5) * 100).toFixed(1)}%"><div class="t-world">${imgTag(x, { eager, sizes: 'cover', alt: decorative ? '' : undefined })}${extra}</div></div>`
}

const cap = (from, to, eyebrow, text) => `<p class="t-cap" data-in="${from}" data-out="${to}" aria-hidden="true">${eyebrow ? `<span>${esc(eyebrow)}</span>` : ''}${esc(text)}</p>`
const chHead = (n, eyebrow, title, id) => `<p class="eyebrow"><span>${esc(eyebrow)}</span></p><h2 id="${id}">${esc(title)}</h2>`
const anchor = (id, at) => `<span class="t-anchor" id="${id}" data-at="${at}"></span>`

// ------------------------------------------------------------------------------- 1. arrival
export function renderArrival(m, tm) {
  const a = tm.t.arrival ?? {}
  const c = tm.c
  const frames = a.frames ?? []
  const n = Math.max(1, frames.length)
  const end = 0.86
  const seg = end / n
  const pick = frames[0] ? renderHeroPicker(m, tm, frames[0].image) : ''
  const body = frames.map((f, i) => frame(tm.img(f.image), f.keys ?? [{ at: [0.5, 0.5], z: 1 }, { at: [0.5, 0.5], z: 1.2 }], { from: (i * seg).toFixed(3), to: ((i + 1) * seg).toFixed(3), key: i === 0, eager: i === 0, extra: i === 0 ? pick : '' })).join('')
  const caps = frames.map((f, i) => (f.caption ? cap((i * seg + seg * 0.25).toFixed(3), ((i + 1) * seg - 0.02).toFixed(3), f.eyebrow, f.caption) : '')).join('')
  const facts = m.facts.length ? `<dl class="t-facts">${m.facts.map((x) => `<div><dd class="num">${esc(x.value)}</dd><dt>${esc(x.label)}</dt></div>`).join('')}</dl>` : ''
  const am = m.amenities.length ? `<ul class="t-amen">${m.amenities.map((x) => `<li><span class="num">${esc(`${m.c.level} ${x.level}`)}</span><b>${esc(x.name)}</b><span>${esc(x.blurb)}</span></li>`).join('')}</ul>` : ''
  return `<section class="t-ch t-arrival${pick ? ' t-has-pick' : ''}" data-sec="t-arrival" aria-labelledby="t-hero-title">
  ${anchor('top', 0)}
  <div class="t-scene" data-len="300" data-len-m="190">
    <div class="t-stage">
      ${body}
      <div class="t-shade" aria-hidden="true"></div>
      ${caps}
      <div class="t-hero-copy" data-in="0" data-out="0.16">
        ${(a.eyebrow ?? m.c.heroEyebrow) ? `<p class="eyebrow plain">${esc(fillPath(a.eyebrow ?? m.c.heroEyebrow, m.textCtx))}</p>` : ''}
        <h1 id="t-hero-title">${esc(fillPath(a.title ?? m.c.heroTitle, m.textCtx))}</h1>
        <p class="lede">${esc(fillPath(a.lede ?? m.c.heroSub, m.textCtx))}</p>
        <div class="cta"><a class="btn primary" href="#residences"${pick ? ' data-act="t-explore"' : ''}>${esc(c.explore)}</a></div>
        ${m.concept ? `<p class="t-tag-line">${esc(m.c.conceptTag)}</p>` : ''}
      </div>
      ${pick ? `<div class="t-hsel" id="t-hsel" aria-live="polite" hidden>${tm.selected ? renderHeroCap(m, tm, tm.selected.id) : ''}</div>` : ''}
      ${m.concept ? `<p class="t-tag" aria-hidden="true">${esc(m.c.conceptTag)}</p>` : ''}
      <p class="t-cue" aria-hidden="true"><span>${esc(m.c.scrollCue)}</span><i></i></p>
    </div>
  </div>
  ${pick ? renderFloorList(m, tm, tm.selected?.id) : ''}
  <div class="t-panel t-arrival-panel">
    <div class="t-panel-head">${chHead(1, a.panelEyebrow ?? c.navArrival, fillPath(a.panelTitle ?? '', m.textCtx), 't-arrival-title')}${a.panelBody ? `<p class="lede">${esc(fillPath(a.panelBody, m.textCtx))}</p>` : ''}<div class="cta"><a class="btn primary" href="#residences">${esc(c.explore)}</a></div></div>
    <div class="t-panel-side">${facts}${am}</div>
  </div>
</section>`
}

// ------------------------------------------------------------------------------- 2. architecture
export function renderArchitectureTour(m, tm) {
  const a = { ...(m.architecture ?? {}), ...(tm.t.architecture ?? {}) }
  const c = tm.c
  const frames = a.frames ?? []
  const n = Math.max(1, frames.length)
  const end = 0.88
  const seg = end / n
  const body = frames.map((f, i) => frame(tm.img(f.image), f.keys ?? [{ at: [0.5, 0.5], z: 1 }], { from: (i * seg).toFixed(3), to: ((i + 1) * seg).toFixed(3), key: i === n - 1 })).join('')
  const caps = frames.map((f, i) => (f.caption ? cap((i * seg + seg * 0.2).toFixed(3), ((i + 1) * seg - 0.02).toFixed(3), f.eyebrow, fillPath(f.caption, m.textCtx)) : '')).join('')
  const mats = (a.materials ?? [])
    .map((x, i) => `<details class="t-mat"${i === 0 ? ' open' : ''}><summary><b>${esc(x.name)}</b>${x.note ? `<span>${esc(x.note)}</span>` : ''}<i aria-hidden="true"></i></summary>${x.text ? `<p>${esc(x.text)}</p>` : ''}</details>`)
    .join('')
  return `<section class="t-ch t-arch" data-sec="t-architecture" aria-labelledby="t-arch-title">
  ${anchor('architecture', 0)}
  <div class="t-scene" data-len="280" data-len-m="170">
    <div class="t-stage">${body}<div class="t-shade" aria-hidden="true"></div>${caps}
      <div class="t-ch-title" data-in="0" data-out="0.3"><p class="eyebrow"><span>${esc(a.eyebrow ?? c.navArchitecture)}</span></p></div>
    </div>
  </div>
  <div class="t-panel t-arch-panel">
    <div class="t-panel-head">${chHead(2, a.eyebrow ?? c.navArchitecture, fillPath(a.title ?? '', m.textCtx), 't-arch-title')}${a.body ? `<p class="lede">${esc(fillPath(a.body, m.textCtx))}</p>` : ''}</div>
    <div class="t-panel-side"><p class="eyebrow plain">${esc(c.materialsTitle)}</p><div class="t-mats">${mats}</div></div>
  </div>
</section>`
}

// ------------------------------------------------------------------------------- 3. residences
const statusText = (m, u) => (u.status === 'available' ? (u.price != null ? m.f.priceShort(u.price) : m.c.priceOnRequest) : m.f.status(u.status))
const outdoorText = (m, o) => (o ? `${o.kind ?? ''}${o.area ? `${o.kind ? ', ' : ''}${m.f.area(o.area)}` : ''}` : '—')

/** The elevation drawing: one button per residence floor, positioned by the same floor edges as the photograph. */
// A slab's curve on the photograph: hero.tower.slabs holds per edge the offsets (1/10000 of the image height) from that
// edge at evenly spaced points across the tower; without them the slab is the flat edge.
const slabAt = (tw, i) => {
  const s = tw.slabs?.[i]
  return s ? s.trim().split(/\s+/).map((v) => tw.edges[i] + Number(v) / 1e4) : [tw.edges[i], tw.edges[i]]
}
// Floor i's band: between slab i and slab i + 1. Returns its box (fractions of the image height) and a clip-path
// polygon in the box's own percentages, so it scales with the elevation at any crop, aspect or viewport.
export function band(tw, i) {
  const up = slabAt(tw, i)
  const lo = slabAt(tw, i + 1)
  const top = Math.min(...up)
  const bot = Math.max(...lo)
  const h = bot - top || 1e-6
  const pt = (ys, k, n) => `${((k / (n - 1)) * 100).toFixed(2)}% ${(((ys[k] - top) / h) * 100).toFixed(2)}%`
  const pts = [...up.map((_, k) => pt(up, k, up.length)), ...lo.map((_, k) => pt(lo, lo.length - 1 - k, lo.length))]
  // the glass alone: the band less the white slab along its top (about 0.38 of a storey thick in the photograph) and the
  // rail cap along its bottom, for light that should land on the windows and not on the concrete
  const storey = (tw.edges?.[i + 1] ?? bot) - (tw.edges?.[i] ?? top)
  const gp = (ys, k, n, dy) => `${((k / (n - 1)) * 100).toFixed(2)}% ${(((ys[k] - top + dy) / h) * 100).toFixed(2)}%`
  const glass = [...up.map((_, k) => gp(up, k, up.length, 0.38 * storey)), ...lo.map((_, k) => gp(lo, lo.length - 1 - k, lo.length, -0.04 * storey))]
  return { top, bot, clip: `polygon(${pts.join(',')})`, glass: `polygon(${glass.join(',')})` }
}

export function renderElevation(m, tm, selectedId) {
  const tw = m.p.hero.tower
  const edges = tw.edges
  const e0 = edges[0]
  const eN = edges.at(-1)
  const span = eN - e0
  const levels = [...m.ix.floors].sort((a, b) => b.level - a.level)
  const n = levels.length
  const ar = (((tw.x[1] - tw.x[0]) * m.p.hero.size[0]) / (span * m.p.hero.size[1])).toFixed(4)
  const pct = (v) => (v * 100).toFixed(3)
  const rows = levels
    .map((fl, i) => {
      const style = `top:${pct((edges[i] - e0) / span)}%;height:${pct((edges[i + 1] - edges[i]) / span)}%`
      const u = fl.resolved?.[0]
      if (!u) return `<div class="t-fl amen" style="${style}" aria-hidden="true"><span class="lv num">${esc(pad2(fl.level))}</span></div>`
      const on = String(u.id) === String(selectedId)
      const label = `${m.c.floor} ${u.level}, ${u.name}, ${m.f.beds(u.beds)}, ${m.f.area(u.area)}, ${statusText(m, u)}`
      // the link is the floor's band between its two photographed slabs (its hit area and highlight); its level and
      // tip sit beside it in a sibling, which the band's clip would otherwise cut off
      const b = band(tw, i)
      const box = `top:${pct((b.top - e0) / span)}%;height:${pct((b.bot - b.top) / span)}%;clip-path:${b.clip}`
      return `<a class="t-fl" href="${esc(enterHref(m, u.id))}" data-s="${esc(u.status)}" data-unit="${esc(u.id)}" style="${box}"${on ? ' aria-current="true"' : ''} aria-label="${esc(label)}" tabindex="${on ? 0 : -1}"></a><span class="t-fl-meta" data-s="${esc(u.status)}" style="${style}" aria-hidden="true"><span class="lv num">${esc(pad2(fl.level))}</span><span class="tip num">${esc(`${m.c.floor} ${u.level} · ${statusText(m, u)}`)}</span></span>`
    })
    .join('')
  const crop = `--x0:${tw.x[0]};--xw:${(tw.x[1] - tw.x[0]).toFixed(4)};--e0:${e0};--sp:${span.toFixed(4)}`
  return `<div class="t-elev" role="group" aria-label="${esc(tm.c.floorsLabel)}" aria-describedby="t-elev-hint" style="--ar:${ar};--n:${n};${crop}"><img class="t-elev-photo" src="${esc(m.asset(m.p.hero.image))}" alt="" aria-hidden="true" loading="lazy" decoding="async"><div class="t-elev-lines" aria-hidden="true"></div>${rows}</div><p class="sr" id="t-elev-hint">${esc(tm.c.floorsHint)}</p>`
}

/** The selected residence: what it is, its plan, and the three things to do next. */
/** The explorer at this residence, marked as opened from the tour so its Close and Back return to the residences. */
export const enterHref = (m, unitId) => {
  const [path, hash = ''] = m.links.explorer(unitId).split('#')
  const room = entryRoom(m, unitId)
  return `${path}${path.includes('?') ? '&' : '?'}from=tour${hash ? `#${hash}${room ? `/${room}` : ''}` : ''}`
}
/** The room a floor opens on from the tour: floors[].enter.room, else the residence's first photographed room. */
export const entryRoom = (m, unitId) => {
  const u = m.ix.units.get(String(unitId))
  if (!u) return null
  const want = m.raw?.floors?.find((f) => f.level === u.level)?.enter?.room
  const rooms = (u.rooms ?? []).filter((r) => r.image)
  return (rooms.find((r) => r.id === want) ?? rooms[0])?.id ?? null
}

// ------------------------------------------------------------------------------- the floors on the opening façade
// The opening photograph is the tower the visitor chooses from: each residence floor is a link clipped to its photographed band
// (hero.tower, measured on hero.image), placed on the opening image by its heroBox ([x, y, w, h], the hero image's place in it as
// fractions; the phone crop has its own). The links live in the camera's world, so they follow the photograph at any crop.
export function renderHeroPicker(m, tm, key) {
  const im = tm.t.images?.[key]
  const tw = m.p.hero?.tower
  const hb = im?.heroBox
  if (!hb || !tw?.edges) return ''
  const pb = im.phone?.heroBox ?? hb
  const levels = [...m.ix.floors].sort((a, b) => b.level - a.level)
  const pct = (v) => (v * 100).toFixed(3)
  const x0 = tw.x[0]
  const xw = tw.x[1] - tw.x[0]
  const rows = levels
    .map((fl, i) => {
      const u = fl.resolved?.[0]
      if (!u) return ''
      const b = band(tw, i)
      const on = String(u.id) === String(tm.selected?.id)
      const label = `${m.c.floor} ${u.level}, ${u.name}, ${m.f.beds(u.beds)}, ${m.f.area(u.area)}, ${statusText(m, u)}`
      const box = `left:${pct(x0)}%;width:${pct(xw)}%;top:${pct(b.top)}%;height:${pct(b.bot - b.top)}%`
      const row = `left:${pct(x0)}%;width:${pct(xw)}%;top:${pct(tw.edges[i])}%;height:${pct(tw.edges[i + 1] - tw.edges[i])}%`
      return `<a class="t-hfl" href="${esc(enterHref(m, u.id))}" data-unit="${esc(u.id)}" data-s="${esc(u.status)}" style="${box};clip-path:${b.clip}"${on ? ' aria-current="true"' : ''} aria-label="${esc(label)}" tabindex="-1"></a><span class="t-hfl-meta" data-unit="${esc(u.id)}" data-s="${esc(u.status)}" style="${row}" aria-hidden="true"><span class="lv num">${esc(pad2(fl.level))}</span></span><span class="t-hglint" style="${box};clip-path:${b.glass}" aria-hidden="true"></span>`
    })
    .join('')
  const v = (n, a) => `--${n}x:${pct(a[0])}%;--${n}y:${pct(a[1])}%;--${n}w:${pct(a[2])}%;--${n}h:${pct(a[3])}%`
  return `<div class="t-hpick" role="group" aria-label="${esc(tm.c.floorsLabel)}" style="${v('d', hb)};${v('m', pb)}">${rows}</div>`
}

/** The floor caption over the opening: which floor, its price, beds and interior area, and the way in. */
export function renderHeroCap(m, tm, unitId) {
  const u = m.ix.units.get(String(unitId))
  if (!u) return ''
  const c = tm.c
  const open = u.status === 'available'
  const price = open ? (u.price != null ? m.f.price(u.price) : m.c.priceOnRequest) : m.f.status(u.status)
  return `<p class="t-hsel-floor num">${esc(`${m.c.floor} ${u.level}`)}</p><p class="t-hsel-name">${esc(u.name)}</p>
<p class="t-hsel-facts num"><b>${esc(price)}</b><span>${esc(m.f.beds(u.beds))}</span><span>${esc(m.f.area(u.area))}</span></p>
<div class="t-hsel-cta"><a class="btn primary small" href="${esc(enterHref(m, u.id))}" data-unit="${esc(u.id)}">${esc(c.enterRes)}</a><button type="button" class="btn ghost small" data-act="t-floors" aria-haspopup="dialog" aria-controls="t-flist">${esc(c.allFloors)}</button></div>`
}

/** Every residence floor as a list, for anyone who would rather not aim at a balcony: one row, one tap, straight in. */
export function renderFloorList(m, tm, selectedId) {
  const c = tm.c
  const units = [...m.ix.units.values()].sort((a, b) => b.level - a.level)
  const rows = units
    .map((u) => {
      const open = u.status === 'available'
      const price = open ? (u.price != null ? m.f.priceShort(u.price) : m.c.priceOnRequest) : m.f.status(u.status)
      const on = String(u.id) === String(selectedId)
      return `<li><a href="${esc(enterHref(m, u.id))}" class="t-flist-row" data-unit="${esc(u.id)}" data-s="${esc(u.status)}"${on ? ' aria-current="true"' : ''}><b class="num">${esc(pad2(u.level))}</b><span class="nm">${esc(u.name)}</span><span class="fx num">${esc(`${m.f.beds(u.beds)} · ${m.f.area(u.area)}`)}</span><span class="pr num">${esc(price)}</span></a></li>`
    })
    .join('')
  return `<dialog class="t-flist" id="t-flist" aria-labelledby="t-flist-title"><div class="t-flist-head"><h2 id="t-flist-title">${esc(c.floorList)}</h2><button type="button" class="btn ghost small" data-act="t-floors-close">${esc(c.closeList)}</button></div><ul>${rows}</ul></dialog>`
}

export function renderSelection(m, tm, unitId) {
  const u = m.ix.units.get(String(unitId))
  if (!u) return ''
  const c = tm.c
  const open = u.status === 'available'
  // the preview keeps to price, beds and interior area; a price not yet released says so, and a residence that is not
  // available says so where the price would be (it changes what an inquiry can be about)
  const priceText = open ? (u.price != null ? m.f.price(u.price) : m.c.priceOnRequest) : m.f.status(u.status)
  const order = [...m.ix.units.values()].sort((a, b) => a.level - b.level)
  const at = order.findIndex((x) => String(x.id) === String(u.id))
  const lo = order[at - 1]
  const hi = order[at + 1]
  const stepBtn = (x, d, label, icon) => `<button type="button" class="t-step-btn" data-act="t-pick" data-d="${d}"${x ? ` data-unit="${esc(x.id)}" aria-label="${esc(`${label}: ${m.c.floor} ${x.level}`)}"` : ` disabled aria-label="${esc(label)}"`}>${icon}</button>`
  const step = `<div class="t-step" role="group" aria-label="${esc(c.floorsLabel)}">${stepBtn(lo, -1, c.lowerFloor, '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg>')}<p class="t-step-now"><b class="num">${esc(`${m.c.floor} ${u.level}`)}</b><span class="chip" data-s="${esc(u.status)}">${esc(m.f.status(u.status))}</span></p>${stepBtn(hi, 1, c.higherFloor, '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 12l5-5 5 5"/></svg>')}</div>`
  return `${step}<p class="eyebrow plain">${esc(c.selected)}</p>
<p class="t-sel-floor num">${esc(`${m.c.floor} ${u.level}`)}${m.full ? ` · ${esc(m.c.wholeFloor)}` : ''}${u.elevation != null ? ` · ${esc(m.c.elevation)} ${esc(m.f.elev(u.elevation))}` : ''}</p>
<h3 class="t-sel-name">${esc(u.name)}</h3>
<dl class="t-spec t-spec3 num"><div><dt>${esc(c.colPrice)}</dt><dd>${open ? esc(priceText) : `<span class="chip" data-s="${esc(u.status)}">${esc(priceText)}</span>`}</dd></div><div><dt>${esc(c.colBeds)}</dt><dd>${esc(m.f.beds(u.beds))}</dd></div><div><dt>${esc(c.interior)}</dt><dd>${esc(m.f.area(u.area))}</dd></div></dl>
${open && u.price == null ? `<p class="t-note">${esc(m.c.pendingNote)}</p>` : ''}
<div class="cta"><a class="btn primary small" href="${esc(enterHref(m, u.id))}">${esc(c.openResidence)}</a>${u.status !== 'sold' ? `<a class="btn ghost small" href="#inquiry" data-act="inquire" data-unit="${esc(u.id)}">${esc(c.inquire)}</a>` : ''}</div>`
}

export const SORTS = ['level', 'beds', 'area', 'outdoor', 'price']

/** Every available residence side by side, sortable; on a phone it reads as a simple list. */
export function renderCompare(m, tm, sortKey = 'level', selectedId) {
  const c = tm.c
  const val = {
    level: (u) => u.level,
    beds: (u) => u.beds,
    area: (u) => u.area,
    outdoor: (u) => tm.outdoorOf(u)?.area ?? 0,
    price: (u) => u.price ?? Infinity,
  }
  const key = SORTS.includes(sortKey) ? sortKey : 'level'
  const rows = [...tm.available].sort((a, b) => (key === 'level' || key === 'price' ? val[key](a) - val[key](b) : val[key](b) - val[key](a) || a.level - b.level))
  if (!rows.length) return `<p class="t-empty">${esc(c.none)}</p>`
  const th = (k, label) => `<th scope="col"${k === key ? ' aria-sort="' + (k === 'level' || k === 'price' ? 'ascending' : 'descending') + '"' : ''}><button type="button" data-act="t-sort" data-k="${k}" aria-pressed="${k === key}">${esc(label)}<i aria-hidden="true"></i></button></th>`
  return `<table class="t-cmp num"><caption class="sr">${esc(c.compareTitle)}</caption>
<thead><tr>${th('level', c.colFloor)}<th scope="col">${esc(c.colResidence)}</th>${th('beds', c.colBeds)}${th('area', c.colArea)}${th('outdoor', c.colOutdoor)}${th('price', c.colPrice)}<th scope="col"><span class="sr">${esc(m.c.details)}</span></th></tr></thead>
<tbody>${rows
    .map((u) => {
      const on = String(u.id) === String(selectedId)
      return `<tr data-unit="${esc(u.id)}"${on ? ' class="on"' : ''}><th scope="row"><button type="button" class="t-row-pick" data-act="t-pick" data-unit="${esc(u.id)}" data-scroll="1" aria-pressed="${on}"><span class="num">${esc(`${m.c.floor} ${u.level}`)}</span><span class="t-row-mark">${esc(on ? c.selectedMark : c.select)}</span></button></th><td class="nm">${esc(u.name)}</td><td data-l="${esc(c.colBeds)}">${esc(m.f.beds(u.beds))}</td><td data-l="${esc(c.colArea)}">${esc(m.f.area(u.area))}</td><td data-l="${esc(c.colOutdoor)}">${esc(outdoorText(m, tm.outdoorOf(u)))}</td><td data-l="${esc(c.colPrice)}" class="pr">${esc(u.price != null ? m.f.priceShort(u.price) : m.c.priceOnRequest)}</td><td class="go"><a href="${esc(m.links.explorer(u.id))}" data-act="res" data-unit="${esc(u.id)}" aria-haspopup="dialog" aria-label="${esc(`${m.c.details}: ${m.c.floor} ${u.level}`)}">${esc(m.c.details)}</a><a href="#inquiry" data-act="inquire" data-unit="${esc(u.id)}" aria-label="${esc(`${c.inquire}: ${m.c.floor} ${u.level}`)}">${esc(c.inquire)}</a></td></tr>`
    })
    .join('')}</tbody></table>`
}

export function renderResidencesTour(m, tm) {
  const r = tm.t.residences ?? {}
  const c = tm.c
  const hero = { src: m.asset(m.p.hero.image), small: null, alt: m.p.hero.alt, w: m.p.hero.size[0], h: m.p.hero.size[1] }
  const tw = m.p.hero.tower
  const mid = (tw.edges[0] + tw.edges.at(-1)) / 2
  const keys = r.keys ?? [
    { at: [0.5, 0.56], z: 1.3 },
    { at: [0.5, mid], z: 0.94 },
    { at: [0.5, mid], z: 0.98, s: [0.26, 0.565], free: true, fit: [+(tw.edges.at(-1) - tw.edges[0]).toFixed(4), 0.84] },
  ]
  const sel = tm.selected?.id
  return `<section class="t-ch t-res" data-sec="t-residences" aria-labelledby="t-res-title" data-tower="${esc(JSON.stringify({ x: tw.x, e0: tw.edges[0], eN: tw.edges.at(-1) }))}">
  ${anchor('residences', 0.84)}
  <div class="t-scene" data-len="380" data-len-m="0">
    <div class="t-stage">
      ${frame(hero, keys, { from: '0', to: '0.74', key: true })}
      <div class="t-shade" aria-hidden="true"></div>
      ${cap('0.06', '0.36', r.eyebrow ?? c.navResidences, fillPath(r.caption ?? '', m.textCtx))}
      <div class="t-res-ui">
        <div class="t-res-head">${chHead(3, r.eyebrow ?? c.navResidences, fillPath(r.title ?? c.navResidences, m.textCtx), 't-res-title')}${r.body ? `<p class="lede">${esc(fillPath(r.body, m.textCtx))}</p>` : ''}</div>
        <div class="t-elev-wrap">${renderElevation(m, tm, sel)}</div>
        <div class="t-sel" id="t-sel" aria-live="polite">${sel != null ? renderSelection(m, tm, sel) : ''}</div>
      </div>
    </div>
  </div>
  <div class="t-panel t-compare" id="compare">
    <div class="t-panel-head"><p class="eyebrow plain">${esc(c.navResidences)}</p><h3>${esc(c.compareTitle)}</h3><p class="lede">${esc(c.compareLede)}</p></div>
    <div class="t-cmp-wrap" id="t-cmp">${renderCompare(m, tm, 'level', sel)}</div>
  </div>
</section>`
}

// ------------------------------------------------------------------------------- 4. inside
/** The chosen residence's rooms as camera frames, and the panel under them. Re-rendered when the choice changes. */
export function renderInsideStage(m, tm, unitId) {
  const u = m.ix.units.get(String(unitId))
  const rooms = (u?.rooms ?? []).filter((x) => x.image)
  const n = Math.max(1, rooms.length)
  const end = 0.9
  const seg = end / n
  const frames = rooms
    .map((x, i) => frame({ src: m.asset(x.image), small: null, alt: x.alt ?? x.name, w: 1600, h: 1000 }, [{ at: [0.5, 0.5], z: 1.12 }, { at: [0.5, 0.5], z: 1 }], { from: (i * seg).toFixed(3), to: ((i + 1) * seg).toFixed(3), key: i === 0 }))
    .join('')
  const caps = rooms.map((x, i) => cap((i * seg + seg * 0.15).toFixed(3), ((i + 1) * seg - 0.03).toFixed(3), `${m.c.floor} ${u.level} · ${x.name}`, x.blurb ?? '')).join('')
  return `${frames}<div class="t-shade" aria-hidden="true"></div>${caps}<p class="t-corner">${esc(tm.c.illustrative)}</p>`
}

export function renderInsidePanel(m, tm, unitId) {
  const u = m.ix.units.get(String(unitId))
  if (!u) return ''
  const c = tm.c
  const i = tm.t.inside ?? {}
  const rooms = (u.rooms ?? []).map((r) => `<li><span>${esc(r.name)}</span>${r.size ? `<span class="num">${esc(m.f.dims(r.size))}</span>` : ''}</li>`).join('')
  return `<div class="t-panel-head">${chHead(4, i.eyebrow ?? c.navInside, fillPath(c.insideFor, { residence: `${m.c.floor} ${u.level}, ${u.name}` }), 't-inside-title')}${i.body ? `<p class="lede">${esc(fillPath(i.body, m.textCtx))}</p>` : ''}
  <div class="cta">${u.status !== 'sold' ? `<a class="btn primary" href="#inquiry" data-act="inquire" data-unit="${esc(u.id)}">${esc(m.c.inquireUnit)}</a>` : ''}${m.full ? `<a class="btn ghost" href="${esc(m.links.walk(u.id))}">${esc(c.walk)}</a>` : ''}<a class="btn ghost" href="#residences">${esc(c.change)}</a></div></div>
  <div class="t-panel-side">${rooms ? `<p class="eyebrow plain">${esc(c.insideRooms)}</p><ul class="t-rooms num">${rooms}</ul>` : ''}</div>`
}

export function renderInside(m, tm) {
  const sel = tm.selected?.id
  return `<section class="t-ch t-inside" data-sec="t-inside" aria-labelledby="t-inside-title">
  ${anchor('inside', 0)}
  <div class="t-scene" data-len="280" data-len-m="180"><div class="t-stage" id="t-inside-stage">${sel != null ? renderInsideStage(m, tm, sel) : ''}</div></div>
  <div class="t-panel t-inside-panel" id="t-inside-panel">${sel != null ? renderInsidePanel(m, tm, sel) : ''}</div>
</section>`
}

// ------------------------------------------------------------------------------- 5. visit
export function renderVisitTour(m, tm) {
  const v = { ...(m.neighbourhood ?? {}), ...(tm.t.visit ?? {}) }
  const c = tm.c
  const x = tm.img(v.image ?? 'window')
  const places = (v.places ?? []).map((p) => `<li><b>${esc(p.name)}</b>${p.note ? `<span>${esc(p.note)}</span>` : ''}</li>`).join('')
  const brochure = m.site.brochure?.href ? `<a class="btn ghost" href="${esc(m.site.brochure.href)}" download>${esc(c.brochure)}</a>` : ''
  return `<section class="t-ch t-visit" data-sec="t-visit" aria-labelledby="t-visit-title">
  ${anchor('visit', 0.86)}
  <div class="t-scene" data-len="260" data-len-m="170">
    <div class="t-stage">
      ${frame(x, v.keys ?? [{ at: [0.5, 0.4], z: 1.5 }, { at: [0.5, 0.5], z: 1 }], { from: '0', to: '0.7', key: true })}
      <div class="t-shade" aria-hidden="true"></div>
      ${v.caption ? cap('0.08', '0.5', v.captionEyebrow ?? c.navVisit, fillPath(v.caption, m.textCtx)) : ''}
      <div class="t-visit-card" data-in="0.66" data-out="1">
        ${chHead(5, v.eyebrow ?? c.navVisit, fillPath(v.title ?? '', m.textCtx), 't-visit-title')}
        ${v.body ? `<p class="lede">${esc(fillPath(v.body, m.textCtx))}</p>` : ''}
        ${places ? `<ul class="t-places">${places}</ul>` : ''}
        <div class="cta"><a class="btn primary" href="#inquiry" data-act="viewing">${esc(c.viewing)}</a>${brochure}</div>
      </div>
    </div>
  </div>
</section>`
}

const TOUR_RENDER = { arrival: renderArrival, architecture: renderArchitectureTour, residences: renderResidencesTour, inside: renderInside, visit: renderVisitTour }

export function renderTourHeader(m, tm) {
  const c = tm.c
  const nav = [
    ['architecture', c.navArchitecture],
    ['residences', c.navResidences],
    ['inside', c.navInside],
    ['visit', c.navVisit],
  ].filter(([id]) => tm.sections.includes(id))
  return `<header class="lp-top" id="lp-top">
  <a class="brand" href="#top" aria-label="${esc(m.P.name)}"><b>${esc(m.P.name)}</b><span>${esc(m.P.location ?? '')}</span></a>
  <nav id="lp-nav" data-nav aria-label="${esc(m.c.menu)}">${nav.map(([id, label]) => `<a href="#${id}">${esc(label)}</a>`).join('')}</nav>
  <a class="btn primary small" href="#inquiry">${esc(m.c.navInquire)}</a>
  <button type="button" class="lp-menu" data-nav-toggle="(max-width: 1000px)" aria-controls="lp-nav" aria-expanded="false"><span class="sr">${esc(m.c.menuOpen)}</span><i></i><i></i></button>
</header>`
}

/** The whole tour page body (what goes inside #app). */
export function renderTourPage(m, { header, footer }) {
  const tm = tourModel(m)
  tm.sections = (tm.t.sections ?? TOUR).filter((s) => TOUR.includes(s))
  const c = tm.c
  const body = tm.sections.map((s) => TOUR_RENDER[s](m, tm)).join('\n')
  return `<a class="skip" href="#main">${esc(m.c.skip)}</a>
${renderTourHeader(m, tm)}
<main id="main" class="t-tour" data-selected="${esc(tm.selected?.id ?? '')}">
${body}
${renderInquirySection(m)}
</main>
${footer(m)}
<nav class="lp-dock" aria-label="${esc(m.c.quickActions)}"><a class="btn primary small" href="#residences" data-dock="top"${tm.t.images?.opening?.heroBox ? ' data-act="t-explore"' : ''}>${esc(c.explore)}</a><a class="btn primary small" href="#inquiry" data-dock="page">${esc(m.c.navInquire)}</a></nav>
<dialog class="lp-res" id="lp-res" aria-labelledby="lp-res-title"><button type="button" class="lp-res-x" data-act="res-close" aria-label="${esc(m.c.close)}">×</button><div class="lp-res-body"></div></dialog>`
}

// ------------------------------------------------------------------------------- checks
export function validateTour(raw, m) {
  const errors = []
  const warnings = []
  const t = raw.site?.tour ?? {}
  for (const s of t.sections ?? []) if (!TOUR.includes(s)) errors.push(`site.tour.sections: "${s}" is not a chapter (${TOUR.join(', ')})`)
  const imgs = t.images ?? {}
  const need = (k, where) => k && !imgs[k] && errors.push(`${where}: image "${k}" is not in site.tour.images`)
  ;(t.arrival?.frames ?? []).forEach((f, i) => need(f.image, `site.tour.arrival.frames[${i}]`))
  ;(t.architecture?.frames ?? []).forEach((f, i) => need(f.image, `site.tour.architecture.frames[${i}]`))
  need(t.visit?.image ?? 'window', 'site.tour.visit.image')
  if (!(t.arrival?.frames ?? []).length) warnings.push('site.tour.arrival has no frames: the arrival opens on a blank stage')
  for (const [k, i] of Object.entries(imgs)) if (!i.alt) warnings.push(`site.tour.images.${k} has no alt text`)
  const tw = raw.hero?.tower
  if (!tw?.edges || tw.edges.length !== (raw.floors ?? []).length + 1) errors.push('hero.tower.edges must have one more entry than there are floors: the elevation is drawn from them')
  if (m) for (const u of m.ix.units.values()) if (u.status === 'available' && !m.p.types?.[u.typeKey]?.outdoor) warnings.push(`types.${u.typeKey} has no outdoor block: the compare table shows a dash`)
  if (!raw.site?.brochure) warnings.push('no site.brochure: Download brochure is left out until an approved PDF exists')
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
}
