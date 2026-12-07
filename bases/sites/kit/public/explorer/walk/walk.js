// Walk mode: pick a floor, then move room to room with the arrow keys or WASD. All content is in tours.json.
import { DIRS, DIR_LABEL, buildGraph, move, clipFor, keyToDir } from './nav.mjs'
import { indexProperty, fill } from '../model.mjs'
import { indexGraph, describe, levelPlan, bestView, KIND_LABEL, EVIDENCE_LABEL } from './rooms.mjs'
import { unitTour, defaultUnit } from './tower.mjs'

const $ = (sel, el = document) => el.querySelector(sel)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const ARROW = {
  forward: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  back: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
}
const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`

const MOVES = {
  forward: { out: [{ transform: 'scale(1)', opacity: 1, filter: 'blur(0px)' }, { transform: 'scale(1.3)', opacity: 0, filter: 'blur(5px)' }], in: [{ transform: 'scale(.82)', opacity: 0, filter: 'blur(4px)' }, { transform: 'scale(1)', opacity: 1, filter: 'blur(0px)' }] },
  back: { out: [{ transform: 'scale(1)', opacity: 1, filter: 'blur(0px)' }, { transform: 'scale(.8)', opacity: 0, filter: 'blur(5px)' }], in: [{ transform: 'scale(1.28)', opacity: 0, filter: 'blur(4px)' }, { transform: 'scale(1)', opacity: 1, filter: 'blur(0px)' }] },
  left: { out: [{ transform: 'translateX(0) scale(1)', opacity: 1 }, { transform: 'translateX(9%) scale(1.06)', opacity: 0 }], in: [{ transform: 'translateX(-9%) scale(1.06)', opacity: 0 }, { transform: 'translateX(0) scale(1)', opacity: 1 }] },
  right: { out: [{ transform: 'translateX(0) scale(1)', opacity: 1 }, { transform: 'translateX(-9%) scale(1.06)', opacity: 0 }], in: [{ transform: 'translateX(9%) scale(1.06)', opacity: 0 }, { transform: 'translateX(0) scale(1)', opacity: 1 }] },
}
const FADE = { out: [{ opacity: 1 }, { opacity: 0 }], in: [{ opacity: 0 }, { opacity: 1 }] }
const MS = 850

const state = { tours: [], towers: [], made: new Map(), graphs: new Map(), gx: null, booking: null, plan: false, tour: null, graph: null, at: null, busy: false, queued: null, video: false, map: true, skip: null, layer: 0, idle: [] }
const root = $('#app')
let el = {}

const base = new URL('./', import.meta.url)
const url = (p) => new URL(p, base).href

async function boot() {
  const data = await (await fetch(url('tours.json'))).json()
  const showInternal = new URLSearchParams(location.search).has('internal')
  state.tours = data.tours.filter((t) => showInternal || !t.internal)
  state.booking = data.booking ?? null
  for (const t of state.tours) {
    if (!t.layout) continue
    try {
      t.graph = await (await fetch(url(t.layout))).json()
    } catch {}
  }
  for (const t of data.towers ?? []) {
    try {
      const raw = await (await fetch(url(t.property))).json()
      state.towers.push({ ...t, ix: indexProperty(raw), back: t.back ?? '../index.html' })
    } catch {}
  }
  root.classList.remove('loading')
  root.innerHTML = `
  <a class="skip" href="#stage">Skip to the room view</a>
  <header class="top">
    <a class="brand" href="../index.html" aria-label="Calder Tower explorer">Automaton <span>Property walk</span></a>
    <div class="seg tabs" role="group" aria-label="Property"></div>
    <div class="topr"><button type="button" class="planbtn" data-act="plan" aria-pressed="false">Plan</button><button type="button" class="book" data-act="book">Book a Call</button><a class="backlink" href="../index.html" hidden></a></div>
  </header>
  <main id="stage" class="stage" aria-label="Room view" tabindex="-1">
    <div class="rig">
      <div class="layer" data-i="0"><img alt="" decoding="async"></div>
      <div class="layer" data-i="1"><img alt="" decoding="async"></div>
      <video class="clip" muted playsinline preload="none" aria-hidden="true"></video>
    </div>
    <div class="missing" hidden></div>
    <div class="badge" hidden>Placeholder drawing</div>
  </main>
  <nav class="levels" aria-label="Floors"><div class="card" hidden></div><p class="eyebrow lv-h">Floors</p><div class="lv"></div><p class="eyebrow rooms-h">Rooms</p><ul class="rooms"></ul></nav>
  <aside class="plan" role="dialog" aria-label="Floor plan" hidden><div class="plan-head"><b class="plan-title"></b><button type="button" class="mini" data-act="plan-close">Close</button></div><div class="plan-body"></div><ul class="plan-legend"></ul><p class="plan-note"></p></aside>
  <section class="hud" aria-label="Where you are">
    <div class="here"><p class="eyebrow tourline"></p><h1 class="display room"></h1><p class="chips"></p><p class="blurb"></p><div class="info" hidden><p class="facing"></p><div class="conn" hidden><p class="eyebrow">Connects to</p><ul></ul></div></div></div>
    <div class="pad" role="group" aria-label="Move"></div>
  </section>
  <aside class="map" aria-label="Map of the route"><svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Route map"></svg><p class="eyebrow">Indicative route</p></aside>
  <div class="foot">
    <details class="disc"><summary></summary><p class="note"></p></details>
    <p class="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrow keys to walk · <kbd>V</kbd> video transitions <button class="mini vtog" aria-pressed="false">off</button> · <kbd>M</kbd> map · <kbd>P</kbd> floor plan</p>
  </div>
  <p class="sr" aria-live="polite" id="announce"></p>`
  el = {
    tabs: $('.tabs'), back: $('.backlink'), lvh: $('.lv-h'), stage: $('.stage'), rig: $('.rig'), layers: [...root.querySelectorAll('.layer')], clip: $('.clip'), missing: $('.missing'), badge: $('.badge'),
    levels: $('.lv'), rooms: $('.rooms'), tourline: $('.tourline'), room: $('.room'), blurb: $('.blurb'), pad: $('.pad'), map: $('.map'), mapsvg: $('.map svg'),
    disc: $('.disc'), vtog: $('.vtog'), say: $('#announce'), bookBtn: $('.book'), chips: $('.chips'), info: $('.info'), facing: $('.facing'), conn: $('.conn'), connList: $('.conn ul'), planBtn: $('.planbtn'), plan: $('.plan'), planTitle: $('.plan-title'), planBody: $('.plan-body'), planLegend: $('.plan-legend'), planNote: $('.plan-note'),
  }
  el.tabs.innerHTML =
    state.towers.map((t) => `<button type="button" data-tower="${esc(t.id)}" aria-pressed="false" title="${esc(t.ix.p.property.name)}: floor, residence, rooms">${esc(t.ix.p.property.name)}</button>`).join('') +
    state.tours.map((t) => `<button type="button" data-tour="${esc(t.id)}" aria-pressed="false" title="${esc(t.name)}">${esc(t.short ?? t.name)}</button>`).join('')
  el.pad.innerHTML = DIRS.map((d) => `<button type="button" class="pb pb-${d}" data-dir="${d}" aria-label="${DIR_LABEL[d]}">${icon(ARROW[d])}<span></span></button>`).join('')
  bind()
  const [tid, nid] = location.hash.replace(/^#\/?/, '').split('/')
  await openTour(resolveTour(tid) ? tid : (state.tours[0]?.id ?? defaultTower()), nid)
}

// A tower tour is made on demand from the property file: "<tower id>-<unit id>", e.g. calder-21A.
function resolveTour(id) {
  const own = state.tours.find((t) => t.id === id)
  if (own) return own
  if (state.made.has(id)) return state.made.get(id)
  for (const tw of state.towers) {
    const prefix = `${tw.ix.p.property.id}-`
    if (!id?.startsWith(prefix)) continue
    const t = unitTour(tw.ix, id.slice(prefix.length), { backHref: tw.back, assetBase: tw.assets ?? '..' })
    if (t) {
      state.made.set(id, t)
      return t
    }
  }
  return null
}
const towerDefault = (tw) => `${tw.ix.p.property.id}-${defaultUnit(tw.ix)}`
const defaultTower = () => towerDefault(state.towers[0])

function bind() {
  el.tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tour], [data-tower]')
    if (b?.dataset.tower) openTour(towerDefault(state.towers.find((t) => t.id === b.dataset.tower)))
    else if (b) openTour(b.dataset.tour)
  })
  el.pad.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dir]')
    if (b && !b.disabled) step(b.dataset.dir)
  })
  el.levels.addEventListener('click', (e) => {
    const lv = e.target.closest('[data-level]')
    if (lv) return goTo(state.tour.levels.find((l) => l.id === lv.dataset.level).entry)
    const r = e.target.closest('[data-node]')
    if (r) goTo(r.dataset.node)
  })
  el.mapsvg.addEventListener('click', (e) => {
    const n = e.target.closest('[data-node]')
    if (n) goTo(n.dataset.node)
  })
  el.mapsvg.addEventListener('keydown', (e) => {
    const n = e.target.closest?.('[data-node]')
    if (n && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      e.stopPropagation()
      goTo(n.dataset.node)
    }
  })
  el.vtog.addEventListener('click', toggleVideo)
  el.bookBtn.addEventListener('click', book)
  el.planBtn.addEventListener('click', () => setPlan(!state.plan))
  el.plan.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="plan-close"]')) return setPlan(false)
    const n = e.target.closest('[data-node]')
    if (n) goTo(n.dataset.node)
  })
  el.conn.addEventListener('click', (e) => {
    const n = e.target.closest('[data-node]')
    if (n) goTo(n.dataset.node)
  })
  el.facing.addEventListener('click', (e) => {
    const n = e.target.closest('[data-node]')
    if (n) goTo(n.dataset.node)
  })
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(input|textarea|select)$/i.test(e.target.tagName)) return
    const dir = keyToDir(e.key)
    if (dir) {
      e.preventDefault()
      if (!e.repeat) step(dir)
    } else if (e.key === 'v' || e.key === 'V') toggleVideo()
    else if (e.key === 'p' || e.key === 'P') setPlan(!state.plan)
    else if (e.key === 'Escape' && state.plan) setPlan(false)
    else if (e.key === 'm' || e.key === 'M') {
      state.map = !state.map
      root.classList.toggle('nomap', !state.map)
    }
  })
  addEventListener('hashchange', () => {
    const [tid, nid] = location.hash.replace(/^#\/?/, '').split('/')
    if (tid === state.tour?.id) nid && nid !== state.at && state.graph.byId.has(nid) && goTo(nid)
    else if (resolveTour(tid)) openTour(tid, nid)
  })
  // a little parallax so the still feels like a place you look around in
  if (!reduced) {
    let tx = 0, ty = 0, cx = 0, cy = 0
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return
      tx = (e.clientX / innerWidth - 0.5) * -22
      ty = (e.clientY / innerHeight - 0.5) * -12
    })
    const tick = () => {
      cx += (tx - cx) * 0.06
      cy += (ty - cy) * 0.06
      el.rig.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0) scale(1.05)`
      requestAnimationFrame(tick)
    }
    tick()
  }
}

function toggleVideo() {
  state.video = !state.video
  el.vtog.setAttribute('aria-pressed', String(state.video))
  el.vtog.textContent = state.video ? 'on' : 'off'
  warmClips()
}

async function openTour(id, nodeId) {
  state.queued = null
  if (state.busy) {
    state.skip?.()
    await new Promise((r) => state.idle.push(r))
  }
  state.tour = resolveTour(id)
  state.graph = buildGraph(state.tour)
  state.gx = state.tour.graph ? indexGraph(state.tour.graph) : null
  applyBooking(state.tour)
  state.at = null
  for (const b of el.tabs.children) b.setAttribute('aria-pressed', String(b.dataset.tour === id || (!!state.tour.towerId && b.dataset.tower === state.tour.towerId)))
  el.lvh.textContent = state.tour.levelsLabel ?? 'Floors'
  el.bookBtn.textContent = (state.tour.booking ?? state.booking)?.label ?? 'Book a Call'
  el.back.hidden = !state.tour.back
  if (state.tour.back) el.back.textContent = state.tour.back.label
  const d = state.tour.disclosure ?? {}
  $('summary', el.disc).textContent = d.label ?? ''
  $('.note', el.disc).textContent = [d.note, state.tour.facts].filter(Boolean).join('\n\n')
  el.tourline.textContent = `${state.tour.name} · ${state.tour.place}`
  const hasClips = Object.keys(state.tour.clips ?? {}).length > 0
  el.vtog.disabled = !hasClips
  if (!hasClips && state.video) toggleVideo()
  el.levels.innerHTML = [...state.tour.levels].reverse().map((l) => `<button type="button" class="lvl" data-level="${esc(l.id)}"><b>${esc(l.name)}</b><small>${esc(l.blurb ?? '')}</small></button>`).join('')
  drawCard()
  drawMap()
  await arrive(state.graph.byId.has(nodeId) ? nodeId : state.tour.start, null)
}

function drawCard() {
  const c = state.tour.card
  const card = root.querySelector('.card')
  card.hidden = !c
  root.querySelector('.lv-h').hidden = !!c
  el.levels.hidden = !!c
  if (!c) return
  const row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '')
  card.innerHTML = `<p class="eyebrow">${esc(c.status)}</p>${c.price ? `<p class="display price">${esc(c.price)}</p>` : ''}<p class="csize">${esc(c.size)}</p>` +
    `<dl>${row('View', c.view)}${row('Exposure', c.exposure)}${row('Elevation', c.elevation)}${row('Per area', c.ppsf)}</dl>` +
    (c.amenities.length ? `<p class="eyebrow">Amenities</p><ul class="amen">${c.amenities.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '')
}

const goTo = (id) => {
  if (state.busy) {
    state.skip?.()
    state.queued = { id }
    return
  }
  if (id !== state.at) return arrive(id, null)
}

function step(dir) {
  if (state.busy) {
    if (state.skip) state.skip()
    state.queued = { dir }
    return
  }
  const to = move(state.graph, state.at, dir)
  if (to) arrive(to, dir)
  else {
    el.pad.querySelector(`[data-dir="${dir}"]`)?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 220 })
  }
}

function load(layer, node) {
  const img = $('img', layer)
  layer.classList.toggle('contain', node.fit === 'contain')
  layer.style.setProperty('--src', `url("${url(node.image)}")`)
  return new Promise((res) => {
    img.onload = () => res(true)
    img.onerror = () => res(false)
    img.alt = node.alt
    img.src = url(node.image)
    if (img.complete && img.naturalWidth) res(true)
  })
}

async function arrive(id, dir) {
  state.busy = true
  const node = state.graph.byId.get(id)
  const from = state.at
  const nextLayer = el.layers[state.layer ^ 1]
  const curLayer = el.layers[state.layer]
  const ok = await load(nextLayer, node)
  el.missing.hidden = ok
  if (!ok) el.missing.innerHTML = `<p class="eyebrow">Photos not on this machine</p><p>This sample's photos stay on Markus's Mac, outside git. To put them in place, run <code>node tools/walk.mjs stage</code> from the kit folder.</p>`
  nextLayer.style.zIndex = 2
  curLayer.style.zIndex = 1
  const clip = dir && state.video ? clipFor(state.tour, from, id) : null
  if (clip && (await playClip(clip, nextLayer, curLayer))) {
    curLayer.classList.remove('on')
  } else if (!dir) {
    nextLayer.classList.add('on')
    await nextLayer.animate(FADE.in, { duration: from == null ? 500 : 450, easing: 'ease-out' }).finished
    curLayer.classList.remove('on')
  } else {
    nextLayer.classList.add('on')
    const m = reduced ? FADE : MOVES[dir]
    const opt = { duration: reduced ? 300 : MS, easing: 'cubic-bezier(.45,.05,.2,1)' }
    const a = curLayer.animate(m.out, { ...opt, fill: 'forwards' })
    await nextLayer.animate(m.in, opt).finished
    curLayer.classList.remove('on')
    a.cancel()
  }
  state.layer ^= 1
  state.at = id
  render(node)
  state.busy = false
  state.skip = null
  const q = state.queued
  state.queued = null
  state.idle.splice(0).forEach((r) => r())
  if (q?.dir) step(q.dir)
  else if (q?.id) goTo(q.id)
}

async function playClip(path, nextLayer, curLayer) {
  const v = el.clip
  v.src = url(path)
  v.currentTime = 0
  const started = await Promise.race([v.play().then(() => true, () => false), new Promise((r) => setTimeout(() => r(false), 1500))])
  if (!started) {
    v.pause()
    v.removeAttribute('src')
    return false
  }
  v.classList.add('show')
  v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 })
  nextLayer.classList.add('on')
  await new Promise((res) => {
    state.skip = res
    v.onended = res
    v.onerror = res
  })
  v.pause()
  await v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished
  v.classList.remove('show')
  v.getAnimations().forEach((a) => a.cancel())
  v.removeAttribute('src')
  return true
}

function render(node) {
  const links = state.graph.links.get(node.id)
  history.replaceState(null, '', `#/${state.tour.id}/${node.id}`)
  el.room.textContent = node.name
  el.blurb.textContent = node.blurb ?? ''
  el.badge.hidden = !node.placeholder
  for (const b of el.pad.children) {
    const to = links[b.dataset.dir]
    b.disabled = !to
    $('span', b).textContent = to ? state.graph.byId.get(to).name : ''
    b.title = to ? `${DIR_LABEL[b.dataset.dir]}: ${state.graph.byId.get(to).name}` : ''
  }
  for (const b of el.levels.querySelectorAll('.lvl')) b.setAttribute('aria-current', String(b.dataset.level === node.level))
  const level = state.tour.levels.find((l) => l.id === node.level)
  el.rooms.innerHTML = state.tour.nodes.filter((n) => n.level === node.level).map((n) => `<li><button type="button" data-node="${esc(n.id)}" ${n.id === node.id ? 'aria-current="true"' : ''}>${esc(n.name)}</button></li>`).join('')
  for (const c of el.mapsvg.querySelectorAll('[data-node]')) c.classList.toggle('here', c.dataset.node === node.id)
  for (const c of el.mapsvg.querySelectorAll('[data-node]')) c.classList.toggle('far', state.graph.byId.get(c.dataset.node).level !== node.level)
  const can = DIRS.filter((d) => links[d]).map((d) => `${DIR_LABEL[d].toLowerCase()} to ${state.graph.byId.get(links[d]).name}`)
  if (state.tour.back) el.back.href = state.tour.back.href.replace('{node}', node.id)
  renderRoomInfo(node)
  if (state.plan) drawPlan(node)
  el.say.textContent = `${node.name}, ${level.name}. ${can.length ? 'You can go ' + can.join(', ') + '.' : 'End of the route: go back.'}`
  for (const l of Object.values(links)) {
    const n = state.graph.byId.get(l)
    const i = new Image()
    i.src = url(n.image)
  }
  warmClips()
}

function renderRoomInfo(node) {
  const d = state.gx ? describe(state.gx, node.id) : null
  el.planBtn.disabled = !(state.gx && levelPlan(state.gx, node.level))
  if (!d) {
    el.chips.textContent = ''
    el.facing.textContent = ''
    el.conn.hidden = true
    el.info.hidden = true
    return
  }
  const lvl = state.tour.levels.find((l) => l.id === d.room.level)?.name
  const chips = [KIND_LABEL[d.room.kind], lvl && state.tour.levels.length > 1 ? lvl : null, d.room.size ? `${d.room.size.label}${d.room.size.from === 'floor plan' ? ' · plan' : ''}` : null].filter(Boolean)
  el.chips.innerHTML = chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('')
  el.facing.innerHTML = d.facing
    ? `<span>Looking ${esc(d.facing)}.</span>${!d.isBest && d.bestNode ? ` <button type="button" class="linkbtn" data-node="${esc(d.bestNode)}">Best view of this room</button>` : ''}`
    : ''
  el.conn.hidden = !d.links.length
  el.info.hidden = !d.facing && !d.links.length
  el.connList.innerHTML = d.links
    .map((l) => {
      const how = `${l.via === 'adjacent' ? 'shares a wall' : l.via.replace('-', ' ')} · ${EVIDENCE_LABEL[l.evidence]}`
      return l.node
        ? `<li><button type="button" data-node="${esc(l.node)}">${esc(l.name)}<small>${esc(how)}</small></button></li>`
        : `<li><span class="nophoto">${esc(l.name)}<small>no photo · ${esc(how)}</small></span></li>`
    })
    .join('')
}

function setPlan(on) {
  state.plan = on
  el.planBtn.setAttribute('aria-pressed', String(on))
  el.plan.hidden = !on
  if (on && state.at) drawPlan(state.graph.byId.get(state.at))
}

// The listing's own plan with a pin on each room that has a photo, or a schematic of the room shapes when there is no plan.
function drawPlan(node) {
  const d = state.gx ? describe(state.gx, node.id) : null
  const p = state.gx ? levelPlan(state.gx, node.level) : null
  el.planBtn.disabled = !p
  if (!p) {
    el.planBody.innerHTML = '<p class="plan-none">No plan for this level.</p>'
    el.planLegend.innerHTML = ''
    el.planNote.textContent = ''
    return
  }
  const here = d?.room.id
  const level = state.tour.levels.find((l) => l.id === node.level)
  el.planTitle.textContent = level?.name ?? 'Plan'
  if (p.kind === 'image') {
    const pins = p.pins.map((q, i) => `<button type="button" class="pin" data-node="${esc(q.node)}" style="left:${q.x.toFixed(2)}%;top:${q.y.toFixed(2)}%" aria-label="${esc(q.name)}" ${q.room === here ? 'aria-current="true"' : ''}><span>${i + 1}</span><i>${esc(q.name)}</i></button>`).join('')
    el.planBody.innerHTML = `<div class="plan-img" style="--ar:${p.aspect.toFixed(4)}"><img src="${esc(url(p.image))}" alt="${esc(p.label)}" style="width:${p.img.w.toFixed(2)}%;left:${p.img.x.toFixed(2)}%;top:${p.img.y.toFixed(2)}%">${pins}</div>`
  } else {
    const [vx, vy, vw, vh] = p.viewBox
    const fs = Math.max(vw, vh) / 26
    const Y = (y, h) => (p.flipY ? vy * 2 + vh - y - h : y)
    const cells = p.rooms
      .map((r) => {
        const [x, y, w, h] = r.rect
        const yy = Y(y, h)
        const size = Math.min(fs, (w * 0.9) / (r.name.length * 0.56))
        const label = `<text x="${x + w / 2}" y="${yy + h / 2}" font-size="${size.toFixed(2)}" text-anchor="middle" dominant-baseline="middle">${esc(r.name)}</text>`
        const attrs = r.node ? `class="cell go${r.room === here ? ' here' : ''}" data-node="${esc(r.node)}" tabindex="0" role="button" aria-label="${esc(r.name)}"` : 'class="cell nophoto"'
        return `<g ${attrs}><rect x="${x}" y="${yy}" width="${w}" height="${h}"/>${label}</g>`
      })
      .join('')
    el.planBody.innerHTML = `<svg class="plan-svg" viewBox="${vx} ${vy} ${vw} ${vh}" role="group" aria-label="Plan of the rooms">${cells}</svg>`
  }
  el.planLegend.innerHTML = p.kind === 'image' ? p.pins.map((q, i) => `<li><button type="button" data-node="${esc(q.node)}" ${q.room === here ? 'aria-current="true"' : ''}><b>${i + 1}</b>${esc(q.name)}</button></li>`).join('') : ''
  el.planNote.textContent = p.label + (p.kind === 'image' && p.noPhoto?.length ? `. No photo of: ${p.noPhoto.join(', ')}.` : '')
}

// Book a Call: on every view. The kit's Cal.com link when it has one (the note says where you were), else the assistant already asking.
const kit = { site: null, cfg: null }
function applyBooking(tour) {
  const b = tour.booking ?? state.booking
  if (!b?.site || kit.site === b.site) return
  kit.site = b.site
  kit.cfg = null
  document.querySelector('[data-ui="automaton-kit"]')?.remove()
  delete window.AutomatonKit
  document.querySelectorAll('script[data-kit-widget]').forEach((s) => s.remove())
  const base = (b.kit ?? '').replace(/\/$/, '')
  const w = document.createElement('script')
  w.src = `${base}/kit/widget.js`
  w.dataset.site = b.site
  w.dataset.kitWidget = ''
  w.defer = true
  document.body.append(w)
  fetch(`${base}/api/site?site=${encodeURIComponent(b.site)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((cfg) => {
      if (kit.site === b.site) kit.cfg = cfg
    })
    .catch(() => {})
}
function book() {
  const b = state.tour?.booking ?? state.booking
  const node = state.graph?.byId.get(state.at)
  const vars = { name: state.tour?.name ?? '', room: node?.name ?? '' }
  const link = kit.cfg?.booking?.url
  if (link) {
    const target = new URL(link)
    target.searchParams.set('notes', fill(b.note, vars))
    return window.open(target, '_blank', 'noopener')
  }
  if (window.AutomatonKit) return window.AutomatonKit.open(fill(b.question, vars))
  el.say.textContent = 'Booking is not connected on this copy yet.'
}

function warmClips() {
  if (!state.video || !state.at) return
  for (const [key, p] of Object.entries(state.tour.clips ?? {})) if (key.startsWith(state.at + '>')) fetch(url(p)).catch(() => {})
}

function drawMap() {
  const t = state.tour
  const seen = new Set()
  let s = ''
  for (const [from, links] of state.graph.links) {
    for (const to of Object.values(links)) {
      const k = [from, to].sort().join('|')
      if (seen.has(k)) continue
      seen.add(k)
      const a = state.graph.byId.get(from).at
      const b = state.graph.byId.get(to).at
      if (a && b) s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`
    }
  }
  for (const n of t.nodes) if (n.at) s += `<g class="dot" data-node="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.name)}"><circle cx="${n.at[0]}" cy="${n.at[1]}" r="9" class="hit"/><circle cx="${n.at[0]}" cy="${n.at[1]}" r="3.4" class="pt"/></g>`
  el.mapsvg.innerHTML = s
}

boot()
