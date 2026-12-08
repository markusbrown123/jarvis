// The property explorer: tower to floor to unit to room, all from property.json.
import { indexProperty, floorSummary, totals, makeFormat, fill, imageryLabel, merge, isFullFloor } from './model.mjs'

// `?p=aurelle` opens aurelle/property.json beside this file; a client's own page just ships its property.json.
const WHICH = new URLSearchParams(location.search).get('p')
const DATA = new URL(WHICH && /^[\w-]+$/.test(WHICH) ? `${WHICH}/property.json` : 'property.json', import.meta.url)
const ROOT = new URL('.', import.meta.url)
const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const touchy = matchMedia('(hover: none)').matches

const ICON = {
  up: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 12l5-5 5 5"/></svg>',
  down: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg>',
  close: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>',
  back: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 5l-5 5 5 5"/></svg>',
}

async function loadProperty() {
  const res = await fetch(DATA)
  if (!res.ok) throw new Error(`property.json: ${res.status}`)
  let raw = await res.json()
  const name = new URLSearchParams(location.search).get('theme')
  if (name && /^[\w-]+$/.test(name)) {
    try {
      const t = await (await fetch(new URL(`themes/${name}.json`, DATA))).json()
      raw = { ...raw, theme: merge(raw.theme ?? {}, t.theme ?? {}), copy: { ...(raw.copy ?? {}), ...(t.copy ?? {}) } }
    } catch {}
  }
  return raw
}

function applyTheme(theme) {
  const root = document.documentElement
  const pal = theme.palette
  const set = (k, v) => root.style.setProperty(k, v)
  set('--bg', pal.bg)
  set('--surface', pal.surface)
  set('--ink', pal.ink)
  set('--muted', pal.muted)
  set('--line', pal.line)
  set('--accent', pal.accent)
  set('--accent-ink', pal.accentInk)
  set('--scrim', `color-mix(in srgb, ${pal.bg} 72%, transparent)`)
  set('--display', theme.fonts.display)
  set('--body', theme.fonts.body)
  root.dataset.shape = theme.shape
  root.dataset.caps = theme.caps
  const m = /^#([0-9a-f]{6})$/i.exec(pal.bg)
  if (m) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16))
    root.style.colorScheme = root.dataset.scheme = 0.299 * r + 0.587 * g + 0.114 * b > 150 ? 'light' : 'dark'
  }
  const faces = (theme.fonts.files ?? []).map((f) => `@font-face{font-family:${JSON.stringify(f.family)};src:url(${JSON.stringify(new URL(f.src, DATA).href)}) format("woff2");font-weight:${f.weight ?? '400'};font-style:${f.style ?? 'normal'};font-display:swap}`)
  if (faces.length) document.head.insertAdjacentHTML('beforeend', `<style>${faces.join('')}</style>`)
  $('meta[name="theme-color"]')?.setAttribute('content', pal.bg)
}

async function boot() {
  const raw = await loadProperty()
  const ix = indexProperty(raw)
  const { p } = ix
  const c = p.copy
  const P = p.property
  applyTheme(p.theme)
  if (new URLSearchParams(location.search).has('debug')) document.documentElement.classList.add('debug')

  const asset = (path) => new URL(path, DATA).href
  const stored = (() => {
    try {
      return localStorage.getItem(`explorer:units:${P.id}`)
    } catch {
      return null
    }
  })()
  let system = stored === 'm' || stored === 'ft' ? stored : (P.units ?? 'ft')
  let f = makeFormat(p, system)
  const tot = totals(ix)
  const label = imageryLabel(p)
  const vars = { name: P.name, tagline: P.tagline ?? '', location: P.location ?? '', ...tot, residences: tot.residences }
  const concept = !!p.disclosure?.concept
  const full = isFullFloor(p)
  if (full) document.documentElement.dataset.full = ''
  document.title = concept ? `${P.name}: concept demo of the Automaton property explorer` : `${P.name}${P.location ? `, ${P.location}` : ''}`

  const floorsAsc = ix.floors
  const n = floorsAsc.length
  const tower = p.hero.tower
  const edges = tower.edges ?? Array.from({ length: n + 1 }, (_, i) => tower.y[0] + ((tower.y[1] - tower.y[0]) * i) / n)
  const zTop = edges[0]
  const zBot = edges[n]
  const floorAt = (i) => floorsAsc[n - 1 - i]

  const unitToggle = () => `<div class="seg unit-toggle" role="group" aria-label="Units"><button type="button" data-act="units" data-v="ft" aria-pressed="${system === 'ft'}">${esc(c.ft)}</button><button type="button" data-act="units" data-v="m" aria-pressed="${system === 'm'}">${esc(c.m)}</button></div>`

  const app = $('#app')
  app.classList.remove('loading')
  app.innerHTML = `
<div id="shell">
<a class="skip" href="#main">Skip to content</a>
<header class="top" id="top">
  <a class="brand" href="${esc(location.pathname + location.search)}" aria-label="${esc(P.name)}"><b>${esc(P.name)}</b><span>${esc(P.location ?? '')}</span></a>
  <nav aria-label="Sections"><a href="#residences">${esc(c.navResidences)}</a>${p.amenities?.length ? `<a href="#amenities">${esc(c.navAmenities)}</a>` : ''}<a href="#contact">${esc(c.navContact)}</a></nav>
  <button type="button" class="btn small" data-act="tour">${esc(c.tour)}</button>
</header>
<main id="main">
  <section class="hero" id="hero" aria-label="${esc(P.name)}">
    <div class="stage" id="stage">
      <div class="world" id="world">
        <img src="${esc(asset(p.hero.image))}" alt="${esc(p.hero.alt)}" width="${p.hero.size[0]}" height="${p.hero.size[1]}" fetchpriority="high" decoding="async" draggable="false">
        <div class="zone" id="zone" tabindex="-1" role="group" aria-label="${esc(`${P.name}: ${c.exploreHint}`)}" style="left:${tower.x[0] * 100}%;top:${zTop * 100}%;width:${(tower.x[1] - tower.x[0]) * 100}%;height:${(zBot - zTop) * 100}%"><div class="band" id="band"></div></div>
      </div>
      <div class="shade"></div>
      <div class="intro"><p class="eyebrow">${esc(fill(c.heroEyebrow, vars))}</p><h1>${esc(fill(c.heroTitle, vars))}</h1><p>${esc(fill(c.heroSub, vars))}</p><p class="imagery">${esc(label)}</p></div>
      <div class="facts" aria-hidden="true"><p class="eyebrow">${esc(P.location ?? '')}</p><b>${esc(fill(c.facts, vars))}</b></div>
      <div class="cue" aria-hidden="true"><i></i><span class="eyebrow">${esc(c.scrollHint)}</span></div>
      <div class="hint" id="hint">${esc(touchy ? c.exploreHintTouch : c.exploreHint)}</div>
      <div class="rail" id="rail"><button type="button" class="icon-btn" data-act="up" aria-label="${esc(c.nextFloor)}">${ICON.up}</button><output id="railout" aria-live="off"><small>${esc(c.floor)}</small><span>–</span></output><button type="button" class="icon-btn" data-act="down" aria-label="${esc(c.prevFloor)}">${ICON.down}</button></div>
      <aside class="card" id="card" hidden aria-live="polite" aria-label="${esc(c.residencesTitle)}"></aside>
      <div class="leader" id="leader" hidden></div>
    </div>
  </section>
  <section class="block" id="residences" aria-labelledby="res-h">
    <p class="eyebrow">${esc(P.name)}</p>
    <h2 id="res-h">${esc(c.residencesTitle)}</h2>
    <p class="lede">${esc(c.residencesLede)}</p>
    <div class="types" id="types"></div>
    <div class="filters" id="filters" role="group" aria-label="${esc(c.tableBeds)}"></div>
    <div class="tbl-wrap" tabindex="0" role="region" aria-label="${esc(c.residencesTitle)}"><table id="tbl"></table></div>
  </section>
  ${p.amenities?.length ? `<section class="block" id="amenities" aria-labelledby="am-h"><p class="eyebrow">${esc(P.name)}</p><h2 id="am-h">${esc(c.amenitiesTitle)}</h2>${c.amenitiesLede ? `<p class="lede">${esc(c.amenitiesLede)}</p>` : ''}<div class="amen">${p.amenities.map((a) => `<article><p class="eyebrow">${a.level ? esc(`${c.level} ${a.level}`) : ''}</p><h3>${esc(a.name)}</h3><p>${esc(a.blurb ?? '')}</p></article>`).join('')}</div></section>` : ''}
  <section class="block contact" id="contact" aria-labelledby="ct-h">
    <h2 id="ct-h">${esc(c.contactTitle)}</h2>
    <p class="lede">${esc(c.contactLede)}</p>
    <div class="actions"><button type="button" class="btn" data-act="tour">${esc(c.tour)}</button><button type="button" class="btn ghost" data-act="book">${esc(c.book)}</button></div>
  </section>
</main>
<footer class="foot"><p><b>${esc(label)}</b></p>${p.disclosure?.note ? `<p>${esc(p.disclosure.note)}</p>` : ''}<p>${esc(c.builtBy)}</p></footer>
</div>
<div class="view view-plan" id="plan" role="dialog" aria-modal="true" aria-label="${esc(c.rooms)}" hidden></div>
<div class="view view-room" id="room" role="dialog" aria-modal="true" aria-label="${esc(c.rooms)}" hidden></div>`

  const shell = $('#shell')
  const top = $('#top')
  const hero = $('#hero')
  const stage = $('#stage')
  const world = $('#world')
  const zone = $('#zone')
  const band = $('#band')
  const card = $('#card')
  const leader = $('#leader')
  const railout = $('#railout span')
  const planEl = $('#plan')
  const roomEl = $('#room')

  // ---------------------------------------------------------------- the scroll camera
  const cam = { vw: 0, vh: 0, Ww: 0, Wh: 0 }
  function layout() {
    cam.vw = stage.clientWidth
    cam.vh = stage.clientHeight
    const ar = p.hero.size[0] / p.hero.size[1]
    cam.Ww = Math.max(cam.vw, cam.vh * ar)
    cam.Wh = cam.Ww / ar
    world.style.width = `${cam.Ww}px`
    world.style.height = `${cam.Wh}px`
    const th = (zBot - zTop) * cam.Wh
    const small = cam.vw < 760
    cam.small = small
    cam.s1 = clamp(((small ? 0.7 : 0.78) * cam.vh) / th, 1, 3)
    cam.s0 = cam.s1 * (small ? 1.3 : 1.7)
    cam.cx = ((tower.x[0] + tower.x[1]) / 2) * cam.Ww
    cam.cy = ((zTop + zBot) / 2) * cam.Wh
    cam.base = zBot * cam.Wh
    cam.endX = cam.vw > 1000 ? cam.vw * 0.42 : cam.vw * 0.5
  }

  let prog = 0
  let live = false
  function frame() {
    raf = 0
    const r = hero.getBoundingClientRect()
    const track = Math.max(1, r.height - cam.vh)
    prog = reduced ? 1 : clamp(-r.top / track, 0, 1)
    const e = ease(clamp(prog / 0.8, 0, 1))
    const s = lerp(cam.s0, cam.s1, e)
    const fx = cam.cx
    const fy = lerp(cam.base, cam.cy, e)
    const tx = clamp(lerp(cam.vw / 2, cam.endX, e) - fx * s, cam.vw - cam.Ww * s, 0)
    const ty = clamp(lerp(cam.vh * 0.74, cam.vh * (cam.small ? 0.55 : 0.52), e) - fy * s, cam.vh - cam.Wh * s, 0)
    world.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${s.toFixed(4)})`
    const set = (k, v) => stage.style.setProperty(k, v.toFixed(3))
    set('--i1', reduced ? 0 : 1 - smooth(0.03, 0.24, prog))
    set('--i2', reduced ? 0 : smooth(0.3, 0.42, prog) * (1 - smooth(0.62, 0.76, prog)))
    const nowLive = prog > 0.88
    if (nowLive !== live) {
      live = nowLive
      stage.classList.toggle('is-live', live)
      zone.tabIndex = live ? 0 : -1
      if (!live) hideCard(true)
    }
    set('--hint', live && shown == null ? 1 : 0)
    top.classList.toggle('solid', r.bottom < cam.vh * 0.6)
    if (live && r.bottom < 140) hideCard(true)
    else if (shown != null && live) placeCard()
  }
  let raf = 0
  const queue = () => raf || (raf = requestAnimationFrame(frame))
  addEventListener('scroll', queue, { passive: true })
  new ResizeObserver(() => {
    layout()
    queue()
  }).observe(stage)

  // ---------------------------------------------------------------- floors: hover, tap, keys
  const defaultLevel = ix.levelsWithUnits[Math.floor(ix.levelsWithUnits.length * 0.55)]
  let shown = null
  let pinned = null
  let hideTimer = 0
  const indexOfLevel = (level) => n - 1 - floorsAsc.findIndex((fl) => fl.level === level)

  function levelAtPoint(clientY) {
    const r = zone.getBoundingClientRect()
    const y = zTop + ((clientY - r.top) / r.height) * (zBot - zTop)
    for (let i = 0; i < n; i++) if (y >= edges[i] && y < edges[i + 1]) return floorAt(i).level
    return y < edges[0] ? floorAt(0).level : floorAt(n - 1).level
  }

  function setShown(level) {
    shown = level
    if (level == null) {
      band.classList.remove('on')
      card.hidden = true
      leader.hidden = true
      railout.textContent = pinned ?? '–'
      queue()
      return
    }
    const i = indexOfLevel(level)
    band.style.top = `${((edges[i] - zTop) / (zBot - zTop)) * 100}%`
    band.style.height = `${((edges[i + 1] - edges[i]) / (zBot - zTop)) * 100}%`
    band.classList.add('on')
    railout.textContent = level
    renderCard()
    card.hidden = false
    placeCard()
    queue()
  }
  function hideCard(force) {
    clearTimeout(hideTimer)
    if (force) pinned = null
    setShown(pinned)
  }
  function placeCard() {
    if (card.hidden || shown == null) return
    const br = band.getBoundingClientRect()
    const zr = zone.getBoundingClientRect()
    const cw = card.offsetWidth
    const ch = card.offsetHeight
    let left = zr.right + 40
    let side = 'right'
    if (left + cw > innerWidth - 90) {
      left = zr.left - 40 - cw
      side = 'left'
    }
    const small = innerWidth <= 900 || left < 16
    card.classList.toggle('sheet', small)
    leader.hidden = small
    if (small) {
      card.style.left = ''
      card.style.top = ''
      return
    }
    const y = br.top + br.height / 2
    const topPx = clamp(y - 56, 76, innerHeight - ch - 16)
    card.style.left = `${left}px`
    card.style.top = `${topPx}px`
    const from = side === 'right' ? zr.right - zr.width * 0.04 : zr.left + zr.width * 0.04
    const to = side === 'right' ? left : left + cw
    leader.style.left = `${Math.min(from, to)}px`
    leader.style.top = `${y}px`
    leader.style.width = `${Math.abs(to - from)}px`
  }

  function unitRow(u) {
    const gone = u.status !== 'available'
    return `<li><button type="button" class="unit-row${gone ? ' gone' : ''}" data-act="unit" data-id="${esc(u.id)}"><span class="n">${esc(u.name)}</span><span class="s">${esc(f.beds(u.beds))} · ${esc(f.baths(u.baths))} · ${esc(f.area(u.area))}</span><span class="p"><small>${esc(gone ? '' : `${f.status(u.status)} · ${c.from}`)}</small>${gone ? esc(f.status(u.status)) : esc(f.priceShort(u.price))}</span></button></li>`
  }
  function renderFullCard(fl, u) {
    const gone = u.status !== 'available'
    card.innerHTML = `<div class="card-head"><span class="lvl"><small>${esc(c.floor)}</small>${esc(fl.level)}</span><span class="chip${gone ? '' : ' ok'}">${esc(f.status(u.status))}</span></div>
<p class="res display">${esc(u.name)}</p>
<p class="s">${esc(f.beds(u.beds))} · ${esc(f.baths(u.baths))} · ${esc(f.area(u.area))}</p>
<p class="faces"><small>${esc(c.facing)}</small>${esc(u.view ?? '')}</p>
<div class="card-foot"><span class="p"><small>${esc(gone ? c.wholeFloor : `${c.wholeFloor} · ${c.from}`)}</small>${gone ? esc(f.status(u.status)) : esc(f.priceShort(u.price))}</span><button type="button" class="btn small" data-act="unit" data-id="${esc(u.id)}">${esc(c.exploreResidence)}</button></div>`
  }
  function renderCard() {
    const fl = ix.byLevel.get(shown)
    if (!fl) return
    const us = fl.resolved ?? []
    if (full && us.length) return renderFullCard(fl, us[0])
    const s = floorSummary(fl)
    let html = `<div class="card-head"><span class="lvl"><small>${esc(c.floor)}</small>${esc(fl.level)}</span>`
    html += us.length ? `<span class="chip${s.available ? ' ok' : ''}">${esc(s.available ? fill(c.availableCount, { n: s.available }) : c.noneAvailable)}</span>` : `<span class="chip">${esc(c.amenityFloor)}</span>`
    html += '</div>'
    if (us.length) html += `<ul>${us.map(unitRow).join('')}</ul>`
    else html += `<p class="n display" style="font-size:24px">${esc(fl.name ?? '')}</p><p class="blurb">${esc(fl.blurb ?? '')}</p>`
    card.innerHTML = html
  }

  zone.addEventListener('pointermove', (e) => {
    if (!live || e.pointerType === 'touch') return
    clearTimeout(hideTimer)
    const level = levelAtPoint(e.clientY)
    if (level !== shown) setShown(level)
  })
  zone.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return
    hideTimer = setTimeout(() => setShown(pinned), 320)
  })
  card.addEventListener('pointerenter', () => clearTimeout(hideTimer))
  card.addEventListener('pointerleave', () => {
    hideTimer = setTimeout(() => setShown(pinned), 320)
  })
  let lastPointer = 'mouse'
  zone.addEventListener('pointerdown', (e) => (lastPointer = e.pointerType))
  zone.addEventListener('click', (e) => {
    if (!live) return
    const level = levelAtPoint(e.clientY)
    const u = full ? ix.byLevel.get(level)?.resolved?.[0] : null
    if (u && (lastPointer !== 'touch' || pinned === level)) return openUnit(u.id, zone)
    pinned = level
    setShown(pinned)
  })
  stage.addEventListener('click', (e) => {
    if (!live || e.target.closest('#zone, #card, #rail')) return
    hideCard(true)
  })
  const stepFloor = (d) => {
    const lv = floorsAsc.map((fl) => fl.level)
    const cur = pinned ?? shown ?? defaultLevel
    const i = clamp(lv.indexOf(cur) + (pinned == null && shown == null ? 0 : d), 0, lv.length - 1)
    pinned = lv[i]
    setShown(pinned)
  }
  zone.addEventListener('keydown', (e) => {
    const lv = floorsAsc.map((fl) => fl.level)
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      stepFloor(e.key === 'ArrowUp' ? 1 : -1)
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      pinned = e.key === 'Home' ? lv[lv.length - 1] : lv[0]
      setShown(pinned)
    } else if ((e.key === 'Enter' || e.key === ' ') && shown != null) {
      e.preventDefault()
      const us = ix.byLevel.get(shown).resolved ?? []
      const u = us.find((x) => x.status === 'available') ?? us[0]
      if (u) openUnit(u.id, e.currentTarget)
    }
  })

  // ---------------------------------------------------------------- the sections under the hero
  let bedFilter = 'all'
  let expFilter = 'all'
  const allUnits = [...ix.units.values()]
  function renderTypes() {
    $('#types').innerHTML = Object.entries(p.types)
      .map(([key, ty]) => {
        const us = allUnits.filter((u) => u.typeKey === key)
        const open = us.filter((u) => u.status === 'available')
        const lv = us.map((u) => u.level)
        const from = open.length ? Math.min(...open.map((u) => u.price)) : null
        return `<button type="button" class="type" data-act="type" data-key="${esc(key)}">${ty.image ? `<img class="thumb" src="${esc(asset(ty.image))}" alt="" loading="lazy" decoding="async">` : ''}<p class="eyebrow">${lv.length ? esc(`${c.floor} ${Math.min(...lv)}${Math.max(...lv) !== Math.min(...lv) ? `–${Math.max(...lv)}` : ''}`) : ''}</p><h3>${esc(ty.name)}</h3><p class="spec">${esc(f.beds(ty.beds))} · ${esc(f.baths(ty.baths))} · ${esc(f.area(ty.area))}</p><p class="spec">${esc(ty.view ?? '')}</p><p class="price"><small>${esc(open.length ? `${fill(c.availableCount, { n: open.length })} · ${c.from}` : c.noneAvailable)}</small>${from ? esc(f.priceShort(from)) : '–'}</p></button>`
      })
      .join('')
  }
  function renderTable() {
    const beds = [...new Set(allUnits.filter((u) => u.status === 'available').map((u) => u.beds))].sort((a, b) => a - b)
    const exps = [...new Set(allUnits.filter((u) => u.status === 'available').flatMap((u) => u.exposure))].sort()
    const btn = (kind, v, label, on) => `<button type="button" data-act="filter" data-kind="${kind}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`
    $('#filters').innerHTML = [btn('bed', 'all', c.allBeds, bedFilter === 'all'), ...beds.map((b) => btn('bed', b, f.beds(b), bedFilter === String(b))), ...(exps.length ? [`<span class="filter-sep" aria-hidden="true"></span>`, btn('exp', 'all', c.allExposures, expFilter === 'all'), ...exps.map((x) => btn('exp', x, x, expFilter === x))] : [])].join('')
    const rows = allUnits
      .filter((u) => u.status === 'available' && (bedFilter === 'all' || String(u.beds) === bedFilter) && (expFilter === 'all' || u.exposure.includes(expFilter)))
      .sort((a, b) => b.level - a.level || a.id.localeCompare(b.id))
    const hasPpsf = rows.some((u) => u.ppsf != null)
    const hasExp = exps.length > 0
    $('#tbl').innerHTML = `<thead><tr><th>${esc(c.tableLevel)}</th><th>${esc(c.tableUnit)}</th><th>${esc(c.tableBeds)}</th><th class="hide-sm">${esc(c.tableBaths)}</th><th class="num">${esc(c.tableSize)}</th><th class="hide-sm">${esc(hasExp ? c.exposure : c.tableView)}</th>${hasPpsf ? `<th class="num hide-sm">${esc(system === 'm' ? c.tablePpsfM : c.tablePpsf)}</th>` : ''}<th class="num">${esc(c.tablePrice)}</th><th></th></tr></thead><tbody>${rows
      .map((u) => `<tr><td>${esc(u.level)}</td><td>${esc(u.name)}</td><td>${esc(u.beds)}</td><td class="hide-sm">${esc(u.baths)}</td><td class="num">${esc(f.area(u.area))}</td><td class="hide-sm">${esc(hasExp ? u.exposure.join(' · ') : u.view ?? '')}</td>${hasPpsf ? `<td class="num hide-sm">${u.ppsf != null ? esc(f.ppsf(u.ppsf)) : ''}</td>` : ''}<td class="num">${esc(f.price(u.price))}</td><td><button type="button" class="btn small ghost" data-act="unit" data-id="${esc(u.id)}" aria-label="${esc(`${c.exploreResidence}: ${u.name}, ${c.floor} ${u.level}`)}">${esc(c.exploreResidence)}</button></td></tr>`)
      .join('')}</tbody>`
  }

  // ---------------------------------------------------------------- views: floor plan and room, with deep links
  let current = { id: null, room: null }
  let opener = null
  let depth = history.state?.depth ?? 0
  let deepLinked = false
  let roomFromPlan = false
  const planOpen = () => !planEl.hidden
  const roomOpen = () => !roomEl.hidden

  // ---------------------------------------------------------------- the zoom: tower floor -> floor plan -> room, and back
  // One continuous move: the tower leans in on the chosen floor while the plan grows out of that floor's band, and a
  // room opens by flying the plan in on its pin. Back plays the same move in reverse. Reduced motion: a plain fade.
  const fromTour = new URLSearchParams(location.search).get('from') === 'tour'
  const EASE = 'cubic-bezier(.65, 0, .2, 1)'
  const DUR = 1050
  let zoomFrom = null
  let heroZoom = null
  let roomZoom = null
  let planToken = 0
  let roomHideToken = 0
  const onScreen = (r) => r && r.width > 2 && r.height > 0.5 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
  function floorRect(level) {
    const i = indexOfLevel(level)
    if (i < 0 || i >= n) return null
    const zr = zone.getBoundingClientRect()
    const k = zr.height / (zBot - zTop)
    return new DOMRect(zr.left, zr.top + (edges[i] - zTop) * k, zr.width, (edges[i + 1] - edges[i]) * k)
  }
  function sourceRect(from, u) {
    if (!from || from === zone || card.contains(from)) return floorRect(u.level)
    const el = from.closest?.('.type')?.querySelector('.thumb') ?? from
    return el.getBoundingClientRect?.() ?? null
  }
  const flip = (a, b) =>
    `translate(${(a.left + a.width / 2 - (b.left + b.width / 2)).toFixed(1)}px, ${(a.top + a.height / 2 - (b.top + b.height / 2)).toFixed(1)}px) scale(${(a.width / b.width).toFixed(4)})`
  const chrome = () => $$('.vbar, .panel, .levels', planEl)
  function zoomIn(rect) {
    const cv = $('.canvas', planEl)
    if (reduced || !cv) return
    planEl.style.animation = 'none'
    planEl.classList.add('zooming')
    const to = cv.getBoundingClientRect()
    const bg = getComputedStyle(planEl).backgroundColor
    const tower = onScreen(rect)
    if (tower && rect.height < rect.width) {
      // the tower leans in toward the floor
      const sr = stage.getBoundingClientRect()
      const cx = rect.left + rect.width / 2 - sr.left
      const cy = rect.top + rect.height / 2 - sr.top
      stage.style.transformOrigin = `${cx}px ${cy}px`
      heroZoom?.cancel()
      stage.classList.add('zoomed')
      heroZoom = stage.animate([{ transform: 'none', filter: 'none' }, { transform: `translate(${sr.width / 2 - cx}px, ${sr.height / 2 - cy}px) scale(2.4)`, filter: 'brightness(.55) blur(3px)' }], { duration: DUR, easing: EASE, fill: 'forwards' })
    }
    planEl.animate([{ backgroundColor: 'rgba(0,0,0,0)' }, { backgroundColor: bg }], { duration: DUR * 0.55, delay: tower ? DUR * 0.2 : 0, easing: 'ease-out', fill: 'backwards' })
    const grow = tower || onScreen(rect)
    const a = cv.animate(
      grow
        ? [{ transform: flip(rect, to), opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }]
        : [{ transform: 'scale(.86)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: grow ? DUR : DUR * 0.7, easing: EASE },
    )
    for (const el of chrome()) el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: DUR * 0.6, easing: 'ease-out', fill: 'backwards' })
    a.finished.then(() => planEl.classList.remove('zooming'), () => {})
  }
  // arriving from the tour's camera move: the page first painted the clip's last frame (index.html, explorer.css); the live cutaway
  // takes its place pixel for pixel once its image is decoded, then the camera settles it into the plan's layout as the chrome arrives
  async function enterFromTour() {
    const html = document.documentElement
    sessionStorage.removeItem('explorer-enter')
    const cv = $('.canvas', planEl)
    const img = $('.canvas > img', planEl)
    const done = () => html.classList.remove('enter-bridge')
    if (!cv || !img || reduced) return done()
    planEl.style.animation = 'none'
    img.classList.remove('enter')
    const c = cv.getBoundingClientRect()
    const W = Math.max(innerWidth, (innerHeight * 16) / 9) * 0.9
    const at = new DOMRect((innerWidth - W) / 2, (innerHeight - (W * 10) / 16) / 2, W, (W * 10) / 16)
    const from = flip(at, c)
    const hide = [...chrome(), ...$$('.hot, .illus, .mbar', planEl)]
    for (const el of hide) el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' })
    const hold = cv.animate([{ transform: from }, { transform: from }], { duration: 1, fill: 'forwards' })
    await img.decode().catch(() => {})
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    done()
    const settle = cv.animate([{ transform: from }, { transform: 'none' }], { duration: 1200, easing: EASE })
    hold.cancel()
    hide.forEach((el, k) => el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 440, delay: 700 + Math.min(k, 6) * 40, easing: 'ease-out', fill: 'backwards' }).finished.then(() => el.getAnimations().forEach((a) => a.cancel()), () => {}))
    await settle.finished.catch(() => {})
  }
  function zoomOut(done) {
    const u = current.id ? ix.units.get(current.id) : null
    const cv = $('.canvas', planEl)
    const rect = u && heroZoom ? floorRect(u.level) : null
    if (reduced || !cv) return done()
    planEl.classList.add('zooming')
    for (const el of chrome()) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' })
    const bg = getComputedStyle(planEl).backgroundColor
    planEl.animate([{ backgroundColor: bg }, { backgroundColor: 'rgba(0,0,0,0)' }], { duration: DUR * 0.6, delay: DUR * 0.15, easing: 'ease-in', fill: 'forwards' })
    if (heroZoom) {
      heroZoom.reverse()
      const h = heroZoom
      heroZoom = null
      h.finished.then(() => {
        h.cancel()
        stage.classList.remove('zoomed')
      }, () => {})
    }
    const to = cv.getBoundingClientRect()
    const a = cv.animate(
      onScreen(rect)
        ? [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: flip(rect, to), opacity: 0 }]
        : [{ transform: 'none', opacity: 1 }, { transform: 'scale(.9)', opacity: 0 }],
      { duration: onScreen(rect) ? DUR * 0.9 : 380, easing: EASE, fill: 'forwards' },
    )
    a.finished.then(done, done)
  }
  // where a room's dot sits on screen with the cutaway at rest (the canvas may still carry the push-in)
  function dotAt(roomId) {
    const cv = $('.canvas', planEl)
    const hot = cv && $(`.hot[data-room="${roomId}"]`, cv)
    if (!hot) return null
    const was = roomZoom
    if (was) was.cancel()
    const cr = cv.getBoundingClientRect()
    const hr = hot.getBoundingClientRect()
    return { cv, ox: hr.left + hr.width / 2 - cr.left, oy: hr.top + hr.height / 2 - cr.top, x: hr.left + hr.width / 2, y: hr.top + hr.height / 2 }
  }
  const planChrome = () => $$('.vbar, .panel, .levels, .hot, .illus, .mbar', planEl)
  // every opacity animation on the plan chrome is kept here so clearing really clears it:
  // el.getAnimations() stops listing a fill-forwards animation once a newer one replaces it, yet it still applies
  const chromeFx = []
  const fadePlan = (kf, o) => planChrome().map((el) => { const a = el.animate(kf, o); chromeFx.push(a); return a })
  const clearPlanFx = () => chromeFx.splice(0).forEach((a) => a.cancel())
  // fade the chrome in, then drop every held animation unless a newer fade started meanwhile
  const planChromeIn = (o) => {
    const set = fadePlan([{ opacity: 0 }, { opacity: 1 }], { easing: 'ease-out', fill: 'both', ...o })
    Promise.all(set.map((a) => a.finished)).then(() => { if (chromeFx.at(-1) === set.at(-1)) clearPlanFx() }, () => {})
  }
  const roomChrome = () => $$('.vbar, .room-meta, .mbar, .rbar, .doors', roomEl)
  const PUSH = 'cubic-bezier(.62, 0, .22, 1)'
  const pushTo = (d) => `translate(${innerWidth / 2 - d.x}px, ${innerHeight / 2 - d.y}px) scale(3.4)`
  const RT = 1150
  // the room's chrome and shade arrive on their own, after the picture has settled
  function roomChromeIn(delay = 0) {
    $('.shade2', roomEl)?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay, easing: 'ease-out', fill: 'backwards' })
    roomChrome().forEach((el, k) => el.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 440, delay: delay + 80 + k * 60, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards' }))
  }

  // ---------------------------------------------------------------- camera bridges: a pre-rendered move from the cutaway into a room
  // A room may name a clip (room.bridge) whose first frame is the plate on the plan's own ground, framed as BRIDGE.plate, and whose
  // last frame is the room's photograph. The clip sits exactly over the cutaway, grows to fill the screen as the camera goes in, holds
  // its last frame until the room view is ready, and its reverse plays on the way back. Clips are fetched whole before they're used.
  const BRIDGE = { w: 1920, h: 1080, plate: [96, 0, 1728, 1080] }
  const bridges = new Map()
  // a clip fetched whole, so playing it never waits on the network; .ready settles once its first frame can be shown
  function blobVideo(src) {
    const v = document.createElement('video')
    v.className = 'bridge'
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.setAttribute('aria-hidden', 'true')
    v.ready = fetch(asset(src))
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
      .then((b) => new Promise((ok, no) => {
        v.addEventListener('loadeddata', ok, { once: true })
        v.addEventListener('error', no, { once: true })
        v.src = URL.createObjectURL(b)
      }))
    v.ready.catch(() => {})
    return v
  }
  function loadBridge(room) {
    if (reduced || !room?.bridge) return null
    const key = room.bridge.forward
    if (!bridges.has(key)) bridges.set(key, { fwd: blobVideo(room.bridge.forward), rev: blobVideo(room.bridge.reverse) })
    return bridges.get(key)
  }
  // The move has two legs. The camera first pushes in on the real plate, over the room (room.bridge.focus, a point on the plate),
  // bringing that point to the middle of the screen; the clip's first frame is exactly the view it arrives at (the plate around the
  // focus at room.bridge.zoom times the plan's scale, laid over the screen as the room photo is), so the clip takes over in place
  // and carries the camera down to eye level, ending on the room photo's own framing. Nothing changes size between the two.
  function bridgeBoxes(room) {
    const cv = $('.canvas', planEl)
    if (!cv) return null
    roomZoom?.cancel()
    roomZoom = null
    const c = cv.getBoundingClientRect()
    const [fx, fy] = room.bridge.focus ?? [0.5, 0.5]
    const k = c.height / BRIDGE.plate[3]
    const s = Math.max(innerWidth / BRIDGE.w, innerHeight / BRIDGE.h)
    const z = ((room.bridge.zoom ?? 1) * s) / k
    const qx = c.left + fx * c.width
    const qy = c.top + fy * c.height
    return {
      cv,
      origin: `${(fx * c.width).toFixed(2)}px ${(fy * c.height).toFixed(2)}px`,
      push: `translate(${(innerWidth / 2 - qx).toFixed(2)}px, ${(innerHeight / 2 - qy).toFixed(2)}px) scale(${z.toFixed(4)})`,
      box: `translate(${((innerWidth - BRIDGE.w * s) / 2).toFixed(2)}px, ${((innerHeight - BRIDGE.h * s) / 2).toFixed(2)}px) scale(${s.toFixed(5)})`,
    }
  }
  const LEG = 1100
  let bridgeToken = 0
  function dropBridge(v) {
    if (!v) return
    v.pause()
    v.getAnimations().forEach((a) => a.cancel())
    v.remove()
  }
  // shows one clip at its first frame, in its box, before it moves
  async function placeBridge(v, box) {
    v.style.width = `${BRIDGE.w}px`
    v.style.height = `${BRIDGE.h}px`
    v.style.transform = box
    v.getAnimations().forEach((a) => a.cancel())
    if (v.currentTime !== 0) {
      v.currentTime = 0
      await new Promise((ok) => v.addEventListener('seeked', ok, { once: true }))
    }
    document.body.append(v)
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
  }
  // plays it to its last frame; resolves with the clip still on screen, holding that frame
  function runBridge(v) {
    return new Promise((ok) => {
      const end = () => ok(v)
      v.addEventListener('ended', end, { once: true })
      v.play().catch(end)
    })
  }

  // forward: the plan's chrome steps away while the camera pushes in on the room, the clip takes the camera down into it, and the
  // room view takes over from the clip's last frame once its photograph is decoded
  async function bridgeToRoom(room, roomReady) {
    const b = loadBridge(room)
    const box = b && bridgeBoxes(room)
    if (!box) return false
    const token = ++bridgeToken
    roomEl.style.animation = 'none'
    roomEl.getAnimations().forEach((a) => a.cancel())
    roomEl.style.visibility = 'hidden'
    fadePlan([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' })
    box.cv.style.transformOrigin = box.origin
    roomZoom = box.cv.animate([{ transform: 'none' }, { transform: box.push }], { duration: LEG, easing: 'cubic-bezier(.55, 0, .35, 1)', fill: 'forwards' })
    try {
      await Promise.all([b.fwd.ready, roomZoom.finished])
    } catch {
      roomEl.style.visibility = ''
      return false
    }
    if (token !== bridgeToken || !roomOpen()) return true
    await placeBridge(b.fwd, box.box)
    const v = await runBridge(b.fwd)
    await roomReady
    await $('.room-img', roomEl)?.decode?.().catch(() => {})
    if (token !== bridgeToken || !roomOpen()) return dropBridge(v), true
    roomEl.style.visibility = ''
    roomChromeIn()
    requestAnimationFrame(() => requestAnimationFrame(() => dropBridge(v)))
    return true
  }
  // back: the room's chrome steps away, the reverse clip rises out of the room to the view above it, and the camera pulls back
  // off the plate; the plan's chrome returns once it's at rest
  async function bridgeToPlan(room, finish) {
    const b = loadBridge(room)
    if (!b) return false
    try {
      await Promise.race([b.rev.ready, sleep(1500).then(() => Promise.reject(new Error('slow')))])
    } catch {
      return false
    }
    const box = bridgeBoxes(room)
    if (!box) return false
    const token = ++bridgeToken
    box.cv.style.transformOrigin = box.origin
    roomZoom = box.cv.animate([{ transform: box.push }, { transform: box.push }], { duration: 1, fill: 'forwards' })
    for (const el of roomChrome()) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in', fill: 'forwards' })
    $('.shade2', roomEl)?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' })
    await sleep(240)
    if (token !== bridgeToken) return true
    const v = b.rev
    await placeBridge(v, box.box)
    fadePlan([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' })
    finish()
    await runBridge(v)
    if (token !== bridgeToken) return dropBridge(v), true
    const z = box.cv.animate([{ transform: box.push }, { transform: 'none' }], { duration: LEG, easing: 'cubic-bezier(.55, 0, .35, 1)', fill: 'forwards' })
    roomZoom?.cancel()
    roomZoom = null
    requestAnimationFrame(() => dropBridge(v))
    await z.finished.catch(() => {})
    z.cancel()
    if (token === bridgeToken) {
      planChromeIn({ duration: 360 })
    }
    return true
  }

  // rooms without a clip: the camera pushes in on the room's dot and the photograph comes up as it arrives (no mask, no ivory)
  function zoomToRoom(room) {
    const d = !reduced && dotAt(room.id)
    if (!d) return false
    d.cv.style.transformOrigin = `${d.ox}px ${d.oy}px`
    fadePlan([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' })
    roomZoom = d.cv.animate([{ transform: 'none' }, { transform: pushTo(d) }], { duration: RT * 0.9, easing: PUSH, fill: 'forwards' })
    roomEl.style.animation = 'none'
    roomEl.getAnimations().forEach((a) => a.cancel())
    roomEl.animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], { duration: RT, easing: 'ease-out', fill: 'backwards' })
    const img = $('.room-img', roomEl)
    if (img) {
      img.style.transformOrigin = `${(d.x / innerWidth) * 100}% ${(d.y / innerHeight) * 100}%`
      img.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1.18)', offset: 0.45 }, { transform: 'none' }], { duration: RT * 1.2, easing: 'cubic-bezier(.3, 0, .15, 1)' })
    }
    roomChromeIn(RT * 0.8)
    return true
  }


  const walkable = (u) => u.rooms.filter((r) => r.image).length >= 2
  const walkHref = (u, roomId) => new URL(`walk/#/${P.id}-${u.id}${roomId ? `/${roomId}` : ''}`, ROOT).href
  const walkLink = (u, roomId, cls) => (walkable(u) ? `<a class="${cls}" data-walk href="${esc(walkHref(u, roomId))}">${esc(c.walk)}</a>` : '')

  // phones: one bar along the bottom for the view, Ask us beside its one primary action
  const mbar = (primary) => `<div class="mbar"><button type="button" class="btn ghost" data-act="ask">${esc(c.askUs)}</button>${primary}</div>`
  const crumb = (u, extra = '') => `<span class="crumbs">${esc(P.name)} · ${esc(c.floor)} <b>${esc(u.level)}</b> · <b>${esc(u.name)}</b>${extra}</span>`

  // ---------------------------------------------------------------- walks: a pre-rendered move from one room's view to another's
  // A room may name clips to its neighbours (room.walks: { <room id>: clip }) whose first frame is this room's photograph and whose
  // last frame is the other's, both laid over the screen as .room-img is (16:9, cover). The chrome steps away, the clip carries the
  // camera through the residence's own doorway, the next photograph takes over under its last frame and the chrome comes back.
  const walks = new Map()
  function loadWalk(from, toId) {
    const src = !reduced && from?.walks?.[toId]
    if (!src) return null
    if (!walks.has(src)) walks.set(src, blobVideo(src))
    return walks.get(src)
  }
  // the clip laid over the photograph's own box (the whole screen, or the band at the top on an upright phone), cover as the photo is
  const coverBox = () => {
    const r = $('.room-img', roomEl)?.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight)
    const s = Math.max(r.width / BRIDGE.w, r.height / BRIDGE.h)
    return `translate(${(r.left + (r.width - BRIDGE.w * s) / 2).toFixed(2)}px, ${(r.top + (r.height - BRIDGE.h * s) / 2).toFixed(2)}px) scale(${s.toFixed(5)})`
  }
  async function walkTo(v, render) {
    try {
      await Promise.race([v.ready, sleep(1500).then(() => Promise.reject(new Error('slow')))])
    } catch {
      return false
    }
    const token = ++bridgeToken
    const away = [...roomChrome(), $('.shade2', roomEl)].filter(Boolean).map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-in', fill: 'forwards' }))
    await sleep(240)
    await placeBridge(v, coverBox())
    const played = runBridge(v)
    await render()
    await played
    await $('.room-img', roomEl)?.decode?.().catch(() => {})
    if (token !== bridgeToken || !roomOpen()) return dropBridge(v), true
    away.forEach((a) => a.cancel())
    roomChromeIn()
    requestAnimationFrame(() => requestAnimationFrame(() => dropBridge(v)))
    return true
  }
  // arriving straight in a room from the tour (enter.room): the page first painted the clip's last frame, the room's photograph
  // (index.html, explorer.css); the room view takes its place once its picture is decoded, holds a beat, then its chrome arrives
  async function enterRoomFromTour(roomReady) {
    const html = document.documentElement
    sessionStorage.removeItem('explorer-enter')
    roomEl.style.animation = 'none'
    roomEl.getAnimations().forEach((a) => a.cancel())
    const hold = [...roomChrome(), $('.shade2', roomEl)].filter(Boolean).map((el) => el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' }))
    await roomReady
    await $('.room-img', roomEl)?.decode?.().catch(() => {})
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    // the room view lays the photograph exactly as the first paint did (cover, centred): swap them and hold a beat
    stageFit()
    html.classList.remove('enter-bridge', 'enter-room')
    await sleep(reduced ? 0 : 320)
    hold.forEach((a) => a.cancel())
    roomChromeIn()
  }

  function pickOnLevel(level, fromUnit) {
    const us = ix.byLevel.get(level)?.resolved ?? []
    return us.find((x) => x.slot === fromUnit?.slot) ?? us.find((x) => x.status === 'available') ?? us[0]
  }

  let lastPlanImage = ''
  function renderPlan(u) {
    const fl = ix.byLevel.get(u.level)
    const us = fl.resolved
    const src = asset(u.image)
    const imgChanged = src !== lastPlanImage
    const keepScroll = $('.plan-scroll', planEl)?.scrollLeft
    lastPlanImage = src
    const polys = us.map((x) => (x.outline ? `<polygon points="${x.outline}" fill="${x.id === u.id ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'color-mix(in srgb, var(--bg) 42%, transparent)'}" stroke="${x.id === u.id ? 'var(--accent)' : 'none'}" stroke-width="3" stroke-linejoin="round"/>` : '')).join('')
    const pins = us.filter((x) => x.id !== u.id).map((x) => `<button type="button" class="pin${x.status !== 'available' ? ' gone' : ''}" data-act="unit" data-id="${esc(x.id)}" style="left:${x.pin.x}%;top:${x.pin.y}%" aria-label="${esc(`${x.name}, ${f.status(x.status)}`)}"><b>${esc(x.slot)}</b></button>`).join('')
    const hots = u.rooms.filter((r) => r.hotspot).map((r) => `<button type="button" class="hot" data-act="room" data-room="${esc(r.id)}" style="left:${r.hotspot.x}%;top:${r.hotspot.y}%" aria-label="${esc(`${r.number}. ${r.name}`)}"><b>${r.number}</b><span>${esc(r.label)}</span></button>`).join('')
    const levels = [...ix.levelsWithUnits].reverse().map((lv) => `<button type="button" class="lv${floorSummary(ix.byLevel.get(lv)).available ? ' open' : ''}" data-act="level" data-level="${lv}" ${lv === u.level ? 'aria-current="true"' : ''} aria-label="${esc(`${c.floor} ${lv}`)}">${lv}</button>`).join('')
    planEl.innerHTML = `
<div class="vbar"><button type="button" class="btn ghost small back" data-act="close">${ICON.back}${esc(fromTour && deepLinked ? c.backToTour : c.backToTower)}</button>${crumb(u)}<button type="button" class="icon-btn" data-act="close" aria-label="${esc(c.close)}">${ICON.close}</button></div>
${mbar(walkLink(u, null, 'btn') || `<button type="button" class="btn" data-act="book-unit">${esc(c.book)}</button>`)}
<div class="vbody">
  <div class="plan-col">
    <div class="plan-scroll"><div class="canvas">
      <img class="${/\.svg($|\?)/.test(src) ? '' : 'photo'}${imgChanged ? ' enter' : ''}" src="${esc(src)}" alt="${esc(u.alt ?? '')}" decoding="async">
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="none" aria-hidden="true">${polys}</svg>
      ${pins}${hots}
    </div></div>
    <p class="illus">${esc(c.illustrativePlan)}</p>
    <nav class="levels" aria-label="${esc(c.levels)}"><span class="cap">${esc(c.levels)}</span>${levels}</nav>
  </div>
  <aside class="panel" aria-label="${esc(u.name)}">
    <div class="top-row"><p class="eyebrow">${esc(c.floor)} ${esc(u.level)} · ${esc(full ? c.wholeFloor : u.id)}</p><span class="chip${u.status === 'available' ? ' ok' : ''}">${esc(f.status(u.status))}</span></div>
    <h2>${esc(u.name)}</h2>
    ${us.length > 1 ? `<div class="unit-tabs" role="group" aria-label="${esc(c.tableUnit)}">${us.map((x) => `<button type="button" data-act="unit" data-id="${esc(x.id)}" aria-pressed="${x.id === u.id}">${esc(x.name)}</button>`).join('')}</div>` : ''}
    <div class="spec-head"><span class="eyebrow">${esc(c.residenceFacts)}</span>${unitToggle()}</div>
    <dl class="specs"><div><dt>${esc(c.tableBeds)}</dt><dd>${esc(u.beds)}</dd></div><div><dt>${esc(c.tableBaths)}</dt><dd>${esc(u.baths)}</dd></div><div><dt>${esc(c.tableSize)}</dt><dd>${esc(f.area(u.area))}</dd></div></dl>
    ${u.elevation != null || u.ppsf != null || u.exposure.length ? `<dl class="specs more">${u.exposure.length ? `<div><dt>${esc(c.exposure)}</dt><dd>${esc(u.exposure.join(' · '))}</dd></div>` : ''}${u.elevation != null ? `<div><dt>${esc(c.elevation)}</dt><dd>${esc(f.elev(u.elevation))}</dd></div>` : ''}${u.ppsf != null && u.status === 'available' ? `<div><dt>${esc(system === 'm' ? c.tablePpsfM : c.tablePpsf)}</dt><dd>${esc(f.ppsf(u.ppsf))}</dd></div>` : ''}</dl>` : ''}
    <div class="price-row"><span class="eyebrow">${esc(u.status === 'available' ? c.from : f.status(u.status))}</span>${u.status === 'available' ? `<b>${esc(f.price(u.price))}</b>` : ''}</div>
    <div class="cta">${walkLink(u, null, 'btn')}<button type="button" class="btn${walkable(u) ? ' ghost' : ''}" data-act="book-unit">${esc(c.book)}</button><button type="button" class="btn ghost" data-act="tour-unit">${esc(c.tour)}</button></div>
    <h3>${esc(c.rooms)}</h3>
    <ol class="rooms" style="list-style:none;padding:0;margin:0">${u.rooms
      .filter((r) => r.hotspot)
      .map((r) => `<li><button type="button" data-act="room" data-room="${esc(r.id)}"><b>${r.number}</b><span>${esc(r.name)}</span><span class="dim">${esc(f.dims(r.size))}</span></button></li>`)
      .join('')}</ol>
    <p class="blurb">${esc(u.blurb ?? '')}</p>
    ${u.view ? `<p class="kv"><span>${esc(full ? c.facing : c.view)}</span>${esc(u.view)}</p>` : ''}
    <p class="imagery-note">${esc(label)}</p>
  </aside>
</div>`
    if (keepScroll != null) {
      const sc = $('.plan-scroll', planEl)
      if (sc) sc.scrollLeft = keepScroll
    }
    spreadDots()
    const sc = $('.plan-scroll', planEl)
    if (sc && sc.scrollWidth > sc.clientWidth && (keepScroll == null || imgChanged)) sc.scrollLeft = (u.rooms.find((r) => r.hotspot)?.hotspot.x ?? 50) / 100 * sc.scrollWidth - sc.clientWidth / 2
  }
  // on a small plan two rooms' dots can land on each other (the Great Room and the Kitchen on a phone): nudge them apart along the
  // line between them until each can be tapped, starting from where the property file puts them
  function spreadDots() {
    const cv = $('.canvas', planEl)
    const dots = cv ? [...cv.querySelectorAll('.hot')] : []
    if (dots.length < 2) return
    const W = cv.offsetWidth
    const H = cv.offsetHeight
    if (!W || !H) return
    const d = (dots[0].querySelector('b')?.offsetWidth ?? 34) + 14
    const pts = dots.map((el) => {
      el.dataset.x ??= parseFloat(el.style.left)
      el.dataset.y ??= parseFloat(el.style.top)
      return { el, x: (el.dataset.x / 100) * W, y: (el.dataset.y / 100) * H }
    })
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const a = pts[i]
          const b = pts[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const gap = Math.hypot(dx, dy)
          if (gap >= d) continue
          const ux = gap ? dx / gap : 1
          const uy = gap ? dy / gap : 0
          const push = (d - gap) / 2
          a.x -= ux * push
          a.y -= uy * push
          b.x += ux * push
          b.y += uy * push
        }
      }
    }
    for (const p of pts) {
      p.el.style.left = `${((p.x / W) * 100).toFixed(2)}%`
      p.el.style.top = `${((p.y / H) * 100).toFixed(2)}%`
    }
  }
  addEventListener('resize', () => planOpen() && spreadDots())

  function centerLevel() {
    const lv = $('.lv[aria-current="true"]', planEl)
    const box = lv?.parentElement
    if (!box) return
    box.scrollLeft = lv.offsetLeft - box.clientWidth / 2 + lv.offsetWidth / 2
    box.scrollTop = lv.offsetTop - box.clientHeight / 2 + lv.offsetHeight / 2
  }

  // the room photograph is laid over the screen at cover, centred, in a stage at its own aspect (doorways sit on it in its own
  // fractions); where it is wider than the screen (an upright phone) the stage pans sideways under a finger
  const ROOM_SIZES = 'max(100vw, 178svh)'
  function stageFit() {
    const img = $('.room-img', roomEl)
    const stage = $('.room-stage', roomEl)
    const pan = $('.room-pan', roomEl)
    if (!img || !stage || !pan) return
    const set = () => {
      const ar = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 16 / 9
      stage.style.setProperty('--ar', ar.toFixed(5))
      pan.scrollLeft = (pan.scrollWidth - pan.clientWidth) / 2
    }
    set()
    if (!img.complete) img.addEventListener('load', set, { once: true })
  }
  addEventListener('resize', () => roomOpen() && stageFit())

  // between rooms without a clip: the camera pushes on through the doorway (or straight ahead) and the next room comes up and
  // settles under it, in place; nothing else on screen moves
  async function pushThrough(at, render) {
    const img = $('.room-img', roomEl)
    const stage = $('.room-stage', roomEl)
    if (!img || !stage) return false
    const token = ++bridgeToken
    const r = img.getBoundingClientRect()
    const ghost = img.cloneNode()
    ghost.removeAttribute('srcset')
    ghost.src = img.currentSrc || img.src
    ghost.className = 'room-ghost'
    Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, transformOrigin: `${(at[0] * 100).toFixed(2)}% ${(at[1] * 100).toFixed(2)}%` })
    roomEl.append(ghost)
    await ghost.decode?.().catch(() => {})
    const go = ghost.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.7)', opacity: 1, offset: 0.62 }, { transform: 'scale(2.3)', opacity: 0 }], { duration: 820, easing: 'cubic-bezier(.45, 0, .8, .4)', fill: 'forwards' })
    await render()
    if (token !== bridgeToken) return ghost.remove(), true
    stageFit()
    stage.animate([{ transform: 'scale(.9)' }, { transform: 'none' }], { duration: 1050, delay: 380, easing: 'cubic-bezier(.22, .61, .36, 1)', fill: 'backwards' })
    await go.finished.catch(() => {})
    ghost.remove()
    return true
  }

  let roomToken = 0
  async function renderRoom(u, room, first, instant = false) {
    const token = ++roomToken
    const tabs = u.rooms.filter((r) => r.image)
    const src = asset(room.image)
    // a photograph may come with a 1200 px copy (room.small) for phones; drawings and single files serve as they are
    const set = room.small ? `${asset(room.small)} 1200w, ${src} 2400w` : ''
    if (first || !$('.room-img', roomEl)) {
      roomEl.innerHTML = `
<div class="room-pan"><div class="room-stage"><img class="room-img"${set ? ` srcset="${esc(set)}" sizes="${ROOM_SIZES}"` : ''} src="${esc(src)}" alt="${esc(room.alt ?? room.name)}" decoding="async"><div class="doors"></div></div></div>
<div class="shade2"></div>
<div class="vbar"><button type="button" class="btn ghost small back" data-act="close">${ICON.back}${esc(c.backToTower)}</button>${crumb(u, ` · ${esc(room.name)}`)}<button type="button" class="btn ghost small rplan" data-act="back-plan">${esc(c.floorPlan)}</button><button type="button" class="btn ghost small rmore" data-act="room-more" aria-haspopup="true" aria-expanded="false" aria-controls="rmore">${esc(c.more)}</button></div>
<div class="rbar"><button type="button" class="rbar-rooms" data-act="rooms-menu" aria-haspopup="true" aria-expanded="false" aria-controls="rmenu"><span class="rbar-where" data-r="where"></span><span class="rbar-cta">${esc(c.rooms)}${ICON.up}</span></button></div>
<div class="rpop" id="rmenu" hidden><p class="rpop-head">${esc(c.rooms)}</p><ul class="rpop-list" data-r="menu"></ul></div>
<div class="rpop rpop-more" id="rmore" hidden><ul class="rpop-list"><li><button type="button" data-act="back-plan">${esc(c.floorPlan)}</button></li><li><button type="button" data-act="book-unit">${esc(c.book)}</button></li><li><button type="button" data-act="ask">${esc(c.askUs)}</button></li>${walkable(u) ? `<li><a data-walk href="${esc(walkHref(u, room.id))}">${esc(c.walk)}</a></li>` : ''}</ul></div>
<div class="room-meta"><div class="rcap"><p class="eyebrow" data-r="eyebrow"></p><h2 data-r="title"></h2><p class="rpending" data-r="pending" hidden>${esc(c.photoPending)}</p><p class="rblurb" data-r="blurb"></p><div class="size-row"><p class="size" data-r="size"></p>${unitToggle()}</div></div><div class="rside"><div class="room-tabs" role="group" aria-label="${esc(c.rooms)}" aria-keyshortcuts="ArrowLeft ArrowRight"></div><div class="room-cta"><button type="button" class="btn small" data-act="book-unit">${esc(c.book)}</button>${walkLink(u, room.id, 'btn ghost small')}</div></div><p class="room-imagery" data-r="imagery"></p></div>`
    } else {
      const img = $('.room-img', roomEl)
      if (!instant) img.classList.add('swap')
      const next = new Image()
      if (set) (next.sizes = ROOM_SIZES), (next.srcset = set)
      next.src = src
      await Promise.all([next.decode().catch(() => {}), sleep(reduced || instant ? 0 : 200)])
      if (token !== roomToken) return
      img.sizes = ROOM_SIZES
      img.srcset = set
      img.src = src
      img.alt = room.alt ?? room.name
      img.classList.remove('swap')
    }
    $('[data-r="eyebrow"]', roomEl).textContent = `${c.floor} ${u.level} · ${u.name}`
    $('[data-r="where"]', roomEl).textContent = `${c.floor} ${u.level} · ${room.name}`
    $('[data-r="menu"]', roomEl).innerHTML = tabs.map((r) => `<li><button type="button" data-act="room" data-room="${esc(r.id)}"${r.id === room.id ? ' aria-current="true"' : ''}>${esc(r.name)}</button></li>`).join('')
    // doorways: a room may name the openings in its photograph that lead to its neighbours (room.doors: [{ to, at: [x, y] }])
    $('.doors', roomEl).innerHTML = (room.doors ?? [])
      .map((d) => [d, tabs.find((r) => r.id === d.to)])
      .filter(([, r]) => r)
      .map(([d, r]) => `<button type="button" class="door" data-act="room" data-room="${esc(r.id)}" data-door style="left:${(d.at[0] * 100).toFixed(2)}%;top:${(d.at[1] * 100).toFixed(2)}%" aria-label="${esc(`${c.goTo} ${r.name}`)}"><i aria-hidden="true"></i><span>${esc(r.name)}</span></button>`)
      .join('')
    stageFit()
    $('[data-r="title"]', roomEl).textContent = room.name
    $('[data-r="blurb"]', roomEl).textContent = room.blurb ?? ''
    // an illustrated stand-in (SVG) is not a photograph of the room: say so where the visitor reads the room
    const drawn = /\.svg($|\?)/i.test(room.image)
    $('[data-r="pending"]', roomEl).hidden = !drawn
    $('[data-r="imagery"]', roomEl).textContent = `${drawn ? c.illustration : c.illustrativeImage} · ${label}`
    $('[data-r="size"]', roomEl).textContent = f.dims(room.size)
    $('.room-tabs', roomEl).innerHTML = tabs.map((r) => `<button type="button" data-act="room" data-room="${esc(r.id)}" aria-pressed="${r.id === room.id}">${esc(r.label)}</button>`).join('')
    $('.crumbs', roomEl).outerHTML = crumb(u, ` · ${esc(room.name)}`)
    const wl = $('[data-walk]', roomEl)
    if (wl) wl.href = walkHref(u, room.id)
  }

  const focusables = (root) => $$('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])', root).filter((el) => el.offsetParent !== null || el === document.activeElement)

  const phoneQ = matchMedia('(max-width: 760px)')
  function lock(on) {
    document.documentElement.classList.toggle('locked', on)
    shell.inert = on
    window.AutomatonKit?.launcher?.(!(on && phoneQ.matches))
  }

  function showPlan(u) {
    const was = planOpen() && !planEl.classList.contains('leaving')
    planToken++
    planEl.classList.remove('leaving')
    current.id = u.id
    renderPlan(u)
    planEl.hidden = false
    spreadDots()
    centerLevel()
    lock(true)
    for (const r of u.rooms) if (r.image) new Image().src = asset(r.image)
    for (const r of u.rooms) loadBridge(r)
    exitClip(u)
    if (!was) {
      opener ??= document.activeElement
      if (document.documentElement.classList.contains('enter-room') || /^#\/u\/[\w-]+\/[\w-]+$/.test(location.hash)) planEl.style.animation = 'none'
      else if (document.documentElement.classList.contains('enter-bridge')) enterFromTour()
      else zoomIn(zoomFrom ?? (deepLinked ? null : floorRect(u.level)))
      if (navigator.userActivation?.hasBeenActive !== false) requestAnimationFrame(() => $('.back', planEl)?.focus({ preventScroll: true }))
    }
    zoomFrom = null
  }
  function hidePlan() {
    if (!planOpen() || planEl.classList.contains('leaving')) return
    const token = ++planToken
    planEl.classList.add('leaving')
    zoomOut(() => {
      if (token !== planToken) return
      planEl.hidden = true
      planEl.innerHTML = ''
      planEl.classList.remove('leaving', 'zooming')
      planEl.style.animation = ''
      planEl.getAnimations().forEach((a) => a.cancel())
      lastPlanImage = ''
      lock(false)
      ;(opener && document.contains(opener) ? opener : null)?.focus?.({ preventScroll: true })
      opener = null
    })
  }
  async function showRoom(u, room) {
    const first = !roomOpen()
    const from = first ? null : u.rooms.find((r) => r.id === current.room)
    current.room = room.id
    planEl.inert = true
    roomHideToken++
    roomEl.hidden = false
    for (const id of Object.keys(room.walks ?? {})) loadWalk(room, id)
    closePops()
    const walk = loadWalk(from, room.id)
    if (walk) {
      let ready
      if (await walkTo(walk, () => (ready = renderRoom(u, room, false, true)))) return void (await ready)
    }
    if (from && !reduced) {
      const door = (from.doors ?? []).find((d) => d.to === room.id)
      let ready
      if (await pushThrough(door?.at ?? [0.5, 0.5], () => (ready = renderRoom(u, room, false, true)))) return void (await ready)
    }
    const ready = renderRoom(u, room, first)
    if (first && document.documentElement.classList.contains('enter-room')) enterRoomFromTour(ready)
    else if (first && deepLinked && !roomFromPlan) {
      // straight into a room from a link (or a floor of the tour without a move of its own): the room comes up in place
      roomEl.style.animation = 'none'
      roomEl.getAnimations().forEach((a) => a.cancel())
      if (!reduced) roomEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' })
    } else if (first && !(loadBridge(room) && (await bridgeToRoom(room, ready)))) zoomToRoom(room)
    await ready
    // a page that loaded straight into this room keeps focus at the top of the document (no ring on a mouse or tap entry)
    if (first && !deepLinked && navigator.userActivation?.hasBeenActive !== false) requestAnimationFrame(() => $('.back', roomEl)?.focus({ preventScroll: true }))
  }
  function hideRoom() {
    if (!roomOpen()) return
    const id = current.room
    current.room = null
    planEl.inert = false
    const token = ++roomHideToken
    const finish = () => {
      if (token !== roomHideToken) return
      roomEl.hidden = true
      roomEl.innerHTML = ''
      roomEl.style.animation = ''
      roomEl.getAnimations().forEach((a) => a.cancel())
      requestAnimationFrame(() => (planOpen() ? $(`.hot[data-room="${id}"]`, planEl) ?? $('.hot, .back', planEl) : null)?.focus?.({ preventScroll: true }))
    }
    const showPlanChrome = () => (clearPlanFx(), planChrome().forEach((el) => el.getAnimations().forEach((a) => a.cancel())))
    const u = planOpen() && current.id ? ix.units.get(current.id) : null
    const room = u?.rooms.find((r) => r.id === id)
    if (room && loadBridge(room)) {
      bridgeToken++
      bridgeToPlan(room, finish).then((done) => {
        if (done || token !== roomHideToken) return
        showPlanChrome()
        finish()
      })
      return
    }
    const d = !reduced && planOpen() && dotAt(id)
    if (!d) {
      roomZoom?.cancel()
      roomZoom = null
      showPlanChrome()
      return finish()
    }
    for (const el of roomChrome()) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in', fill: 'forwards' })
    $('.shade2', roomEl)?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' })
    const img = $('.room-img', roomEl)
    if (img) {
      img.style.transformOrigin = `${(d.x / innerWidth) * 100}% ${(d.y / innerHeight) * 100}%`
      img.animate([{ transform: 'none' }, { transform: 'scale(1.18)' }], { duration: RT * 0.6, delay: 120, easing: PUSH, fill: 'forwards' })
    }
    // the photograph gives way to the cutaway as the camera pulls back out over the floor
    roomEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: RT * 0.55, delay: 120, easing: 'ease-in', fill: 'forwards' }).finished.then(finish, finish)
    d.cv.style.transformOrigin = `${d.ox}px ${d.oy}px`
    const z = d.cv.animate([{ transform: pushTo(d) }, { transform: 'none' }], { duration: RT, delay: 120, easing: PUSH, fill: 'backwards' })
    roomZoom = null
    z.finished.then(() => z.cancel(), () => {})
    planChromeIn({ duration: 320, delay: RT * 0.82 })
  }

  function route() {
    const m = location.hash.match(/^#\/u\/([\w-]+)(?:\/([\w-]+))?$/)
    const u = m && ix.units.get(m[1])
    if (!u) {
      hideRoom()
      hidePlan()
      return
    }
    const room = m[2] ? u.rooms.find((r) => r.id === m[2] && r.image) : null
    showPlan(u)
    if (room) showRoom(u, room)
    else hideRoom()
  }
  function nav(hash, mode = 'push') {
    const url = hash ? `#${hash}` : location.pathname + location.search
    if (mode === 'push') {
      depth += 1
      history.pushState({ depth }, '', url)
    } else history.replaceState({ depth }, '', url)
    route()
  }
  addEventListener('popstate', (e) => {
    depth = e.state?.depth ?? 0
    route()
  })
  function openUnit(id, from) {
    if (from) opener = from
    const u = ix.units.get(id)
    if (!u) return
    if (!planOpen()) zoomFrom = sourceRect(from, u)
    if (planOpen() && !roomOpen()) nav(`/u/${id}`, 'replace')
    else nav(`/u/${id}`, 'push')
  }
  // back to the tour from a floor it opened: the entry move in reverse. The cutaway moves back to the clip's framing, the reversed
  // clip rises out of it to the floor's band on the façade, and the tour paints that frame first and pulls back to its scene
  const exitClips = new Map()
  function exitClip(u) {
    const fl = !reduced && fromTour && deepLinked && u ? raw.floors?.find((f) => f.level === u.level)?.enter : null
    if (!fl?.reverse || !fl.still) return null
    if (!exitClips.has(fl.reverse)) exitClips.set(fl.reverse, Object.assign(blobVideo(fl.reverse), { still: asset(fl.still) }))
    return exitClips.get(fl.reverse)
  }
  let leaving = false
  const planBits = () => [...chrome(), ...$$('.hot, .illus, .mbar', planEl)]
  async function exitToTour(href) {
    const u = current.id ? ix.units.get(current.id) : null
    const v = exitClip(u)
    const cv = $('.canvas', planEl)
    if (!v || !cv || leaving) return void (location.href = href)
    leaving = true
    try {
      await Promise.race([v.ready, sleep(1500).then(() => Promise.reject(new Error('slow')))])
    } catch {
      location.href = href
      return
    }
    for (const el of planBits()) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' })
    const c = cv.getBoundingClientRect()
    const W = Math.max(innerWidth, (innerHeight * 16) / 9) * 0.9
    const at = new DOMRect((innerWidth - W) / 2, (innerHeight - (W * 10) / 16) / 2, W, (W * 10) / 16)
    await cv.animate([{ transform: 'none' }, { transform: flip(at, c) }], { duration: 1100, easing: EASE, fill: 'forwards' }).finished.catch(() => {})
    const s = Math.max(innerWidth / BRIDGE.w, innerHeight / BRIDGE.h)
    Object.assign(v.style, { width: `${BRIDGE.w}px`, height: `${BRIDGE.h}px`, transform: `translate(${(innerWidth - BRIDGE.w * s) / 2}px, ${(innerHeight - BRIDGE.h * s) / 2}px) scale(${s})` })
    v.currentTime = 0
    document.body.append(v)
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    await new Promise((ok) => {
      v.addEventListener('ended', ok, { once: true })
      v.play().catch(ok)
    })
    try {
      sessionStorage.setItem('tour-return', JSON.stringify({ t: Date.now(), unit: u.id, frame: v.still }))
    } catch {}
    location.href = href
  }
  // the page may come back from the browser's cache after that: as it was before the move
  addEventListener('pageshow', (e) => {
    if (!e.persisted || !leaving) return
    leaving = false
    for (const v of exitClips.values()) v.parentNode?.removeChild(v)
    $('.canvas', planEl)?.getAnimations().forEach((a) => a.cancel())
    for (const el of planBits()) el.getAnimations().forEach((a) => a.cancel())
  })
  function closeAll() {
    closePops()
    if (fromTour && deepLinked) {
      const back = new URL('tower/', ROOT)
      if (WHICH) back.searchParams.set('p', WHICH)
      if (current.id) back.searchParams.set('sel', current.id)
      // the tour is the page before this one: go back to it, as it was left
      let came = false
      try {
        came = new URL(document.referrer).pathname === back.pathname && history.length > 1
      } catch {}
      // the tour paints this room first and pulls the camera back out of it to the same floor
      const room = roomOpen() && current.id ? ix.units.get(current.id)?.rooms.find((r) => r.id === current.room) : null
      // (not on a phone or under reduced motion, where the tour opened the room directly and its return is direct too)
      if (room?.image && !reduced && !matchMedia('(max-width: 760px)').matches) {
        try {
          sessionStorage.setItem('tour-return', JSON.stringify({ t: Date.now(), unit: String(current.id), frame: asset(room.image) }))
        } catch {}
      }
      if (came) return void history.go(-(depth + 1))
      if (roomOpen()) location.href = back.href
      else exitToTour(back.href)
      return
    }
    if (!deepLinked && depth > 0) history.go(-depth)
    else {
      depth = 0
      nav('', 'replace')
    }
  }
  function backToPlan() {
    if (roomFromPlan && depth > 0) history.back()
    else nav(`/u/${current.id}`, 'replace')
  }
  function openRoom(id) {
    const u = ix.units.get(current.id)
    const room = u?.rooms.find((r) => r.id === id)
    if (!room) return
    if (roomOpen()) nav(`/u/${u.id}/${id}`, 'replace')
    else {
      roomFromPlan = true
      nav(`/u/${u.id}/${id}`, 'push')
    }
  }

  document.addEventListener('keydown', (e) => {
    if (e.target.closest?.('[data-ui="automaton-kit"]')) return
    const open = roomOpen() ? roomEl : planOpen() ? planEl : null
    if (e.key === 'Escape') {
      if (roomOpen() && $$('.rpop:not([hidden])', roomEl).length) {
        closePops()
        $('.rbar-rooms', roomEl)?.focus({ preventScroll: true })
      } else if (roomOpen()) closeAll()
      else if (planOpen()) closeAll()
      else if (pinned != null) hideCard(true)
      return
    }
    if (open && e.key === 'Tab') {
      const els = focusables(open)
      if (!els.length) return
      const first = els[0]
      const last = els[els.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !open.contains(document.activeElement))) {
        e.preventDefault()
        first.focus()
      }
    }
    if (planOpen() && !roomOpen() && full && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.target.closest('input, textarea, select')) {
      const lv = ix.levelsWithUnits
      const at = lv.indexOf(ix.units.get(current.id).level)
      const next = lv[clamp(at + (e.key === 'ArrowUp' ? 1 : -1), 0, lv.length - 1)]
      if (next != null && next !== lv[at]) {
        e.preventDefault()
        nav(`/u/${ix.byLevel.get(next).resolved[0].id}`, 'replace')
      }
      return
    }
    const step = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 }[e.key]
    if (roomOpen() && step && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest('input, textarea, select')) {
      const u = ix.units.get(current.id)
      const tabs = u.rooms.filter((r) => r.image)
      const i = tabs.findIndex((r) => r.id === current.room)
      openRoom(tabs[(i + step + tabs.length) % tabs.length].id)
    }
  })

  // ---------------------------------------------------------------- the kit: booking and the lead assistant
  const kit = { base: (raw.booking.kit ?? '').replace(/\/$/, ''), cfg: null }
  const siteId = raw.booking.site
  fetch(`${kit.base}/api/site?site=${encodeURIComponent(siteId)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((cfg) => (kit.cfg = cfg))
    .catch(() => {})
  const widget = document.createElement('script')
  widget.src = `${kit.base}/kit/widget.js`
  widget.dataset.site = siteId
  widget.defer = true
  // a view opened before the widget arrived (a deep link) still hides the bubble on a phone
  widget.addEventListener('load', () => window.AutomatonKit?.launcher?.(!(document.documentElement.classList.contains('locked') && matchMedia('(max-width: 760px)').matches)))
  document.body.append(widget)

  const ctx = (u) => (u ? { ...vars, residence: u.name, level: u.level, unit: u.id } : vars)
  function tour(u) {
    const q = fill(u ? c.tourQuestion : c.tourQuestionGeneral, ctx(u))
    if (window.AutomatonKit) return window.AutomatonKit.open(q)
    const mail = P.contact?.email
    if (mail) location.href = `mailto:${mail}?subject=${encodeURIComponent(`${c.tour}: ${P.name}`)}&body=${encodeURIComponent(q)}`
  }
  function book(u) {
    const url = kit.cfg?.booking?.url
    if (!url) return tour(u)
    const target = new URL(url)
    target.searchParams.set('notes', fill(u ? c.bookNote : c.bookNoteGeneral, ctx(u)))
    window.open(target, '_blank', 'noopener')
  }

  // ---------------------------------------------------------------- clicks
  function setSystem(v) {
    system = v
    f = makeFormat(p, v)
    try {
      localStorage.setItem(`explorer:units:${P.id}`, v)
    } catch {}
    $$('.unit-toggle button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)))
    renderTypes()
    renderTable()
    if (shown != null) renderCard()
    if (planOpen()) renderPlan(ix.units.get(current.id))
    if (roomOpen()) renderRoom(ix.units.get(current.id), ix.units.get(current.id).rooms.find((r) => r.id === current.room), false)
  }
  // the room's menus (Rooms, More): open over the photograph, which stays where it is
  function closePops(except) {
    for (const pop of $$('.rpop', roomEl)) {
      if (pop === except) continue
      pop.hidden = true
      $(`[aria-controls="${pop.id}"]`, roomEl)?.setAttribute('aria-expanded', 'false')
    }
  }
  function togglePop(btn) {
    const pop = $(`#${btn.getAttribute('aria-controls')}`, roomEl)
    if (!pop) return
    closePops(pop)
    pop.hidden = !pop.hidden
    btn.setAttribute('aria-expanded', String(!pop.hidden))
    if (!pop.hidden) ($('[aria-current="true"]', pop) ?? $('button, a', pop))?.focus({ preventScroll: true })
  }
  document.addEventListener('pointerdown', (e) => {
    if (roomOpen() && !e.target.closest?.('.rpop, [aria-controls^="rm"]')) closePops()
  })
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]')
    if (!t) return
    const act = t.dataset.act
    const u = current.id ? ix.units.get(current.id) : null
    if (act === 'rooms-menu' || act === 'room-more') return togglePop(t)
    if (t.closest('.rpop')) closePops()
    if (act === 'units') {
      setSystem(t.dataset.v)
      // the plan re-renders: keep focus on the switch that was pressed
      if (planOpen()) $(`.unit-toggle [data-v="${t.dataset.v}"]`, roomOpen() ? roomEl : planEl)?.focus({ preventScroll: true })
    } else if (act === 'ask') window.AutomatonKit?.open()
    else if (act === 'tour') tour(null)
    else if (act === 'book') book(null)
    else if (act === 'tour-unit') tour(u)
    else if (act === 'book-unit') book(u)
    else if (act === 'unit') openUnit(t.dataset.id, t)
    else if (act === 'room') openRoom(t.dataset.room)
    else if (act === 'back-plan') backToPlan()
    else if (act === 'close') closeAll()
    else if (act === 'level') {
      const next = pickOnLevel(Number(t.dataset.level), u)
      if (next && next.id !== u.id) nav(`/u/${next.id}`, 'replace')
    } else if (act === 'up' || act === 'down') stepFloor(act === 'up' ? 1 : -1)
    else if (act === 'filter') {
      if (t.dataset.kind === 'exp') expFilter = t.dataset.v
      else bedFilter = t.dataset.v
      renderTable()
      $(`#filters [data-kind="${t.dataset.kind}"][data-v="${t.dataset.v}"]`)?.focus()
    } else if (act === 'type') {
      const us = allUnits.filter((x) => x.typeKey === t.dataset.key)
      const open = us.filter((x) => x.status === 'available').sort((a, b) => a.price - b.price)
      const pick = open[0] ?? us[us.length - 1]
      if (pick) openUnit(pick.id, t)
    }
  })

  // ---------------------------------------------------------------- reveal on scroll
  // Content is visible unless this runs: only blocks below the fold start hidden, each is revealed when it
  // arrives (or if it is already above the view), and the hiding class is dropped afterwards.
  if (!reduced && 'IntersectionObserver' in window) {
    const els = $$('.block .eyebrow, .block h2, .block .lede, .type, .filters, .tbl-wrap, .amen article, .contact .actions')
    els.forEach((el, i) => {
      el.classList.add('rv')
      el.style.setProperty('--rv-d', `${(i % 5) * 70}ms`)
    })
    document.documentElement.classList.add('rv-on')
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting && e.boundingClientRect.top >= 0) continue
          io.unobserve(e.target)
          e.target.classList.add('in')
          setTimeout(() => e.target.classList.remove('rv', 'in'), 1400)
        }
      },
      { rootMargin: '0px 0px -5% 0px' },
    )
    els.forEach((el) => io.observe(el))
  }

  // ---------------------------------------------------------------- go
  renderTypes()
  renderTable()
  layout()
  frame()
  deepLinked = /^#\/u\//.test(location.hash)
  route()
}

boot().catch((err) => {
  console.error(err)
  const app = $('#app')
  app.classList.remove('loading')
  app.innerHTML = '<p style="padding:2rem">This page could not load its property data.</p>'
})
