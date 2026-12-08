// The tower landing page in the browser: reads the property file, mounts (or adopts the prerendered) markup and
// adds the scroll climb, the floor hover cards, reveal-on-scroll and the booking buttons.
// `?p=aurelle` opens ../aurelle/property.json; `?theme=slate` previews a theme overlay from ../themes/.
import { merge, fill } from '../model.mjs'
import { buildModel, makeLinks, renderPage, renderFacts, renderChapters, renderPlans, renderLedger, renderRooms, renderRoomGrid, renderResidence, esc } from './landing.mjs'
import { mountInquiry, setTopic } from '../../shared/inquiry.mjs'
import { mountNav } from '../../shared/nav.mjs'
import { mountGallery } from '../../shared/gallery.mjs'
import { mountTour } from './tourplay.mjs'

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const touchy = matchMedia('(hover: none)').matches
const pad2 = (n) => String(n).padStart(2, '0')

const script = $('script[src$="tower.mjs"]')
const params = new URLSearchParams(location.search)
const WHICH = (() => {
  const q = params.get('p')
  if (q && /^[\w-]+$/.test(q)) return q
  const d = script?.dataset.default
  if (d && /^[\w-]+$/.test(d)) return d
  // a prerendered page names its file (/explorer/<key>/property.json): links out keep that key
  return script?.dataset.property?.match(/\/explorer\/([\w-]+)\/property\.json$/)?.[1] ?? null
})()
// a prerendered page names its own file; ?p= for another tower overrides it (and then the page is rendered fresh)
const ASKED = params.get('p') && WHICH === params.get('p') ? `../${WHICH}/property.json` : null
const DATA = new URL(ASKED ?? script?.dataset.property ?? (WHICH ? `../${WHICH}/property.json` : '../property.json'), script ? new URL(script.src) : import.meta.url)
const EXPLORER = new URL('../', import.meta.url)

async function load() {
  const res = await fetch(DATA)
  if (!res.ok) throw new Error(`property.json: ${res.status}`)
  let raw = await res.json()
  const name = params.get('theme')
  if (name && /^[\w-]+$/.test(name)) {
    try {
      const t = await (await fetch(new URL(`themes/${name}.json`, EXPLORER))).json()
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
  set('--display', theme.fonts.display)
  set('--body', theme.fonts.body)
  root.dataset.shape = theme.shape
  root.dataset.caps = theme.caps
  const m = /^#([0-9a-f]{6})$/i.exec(pal.bg)
  if (m) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16))
    root.style.colorScheme = 0.299 * r + 0.587 * g + 0.114 * b > 150 ? 'light' : 'dark'
  }
  const faces = (theme.fonts.files ?? []).map((f) => `@font-face{font-family:${JSON.stringify(f.family)};src:url(${JSON.stringify(new URL(f.src, DATA).href)}) format("woff2");font-weight:${f.weight ?? '400'};font-style:${f.style ?? 'normal'};font-display:swap}`)
  if (faces.length) document.head.insertAdjacentHTML('beforeend', `<style>${faces.join('')}</style>`)
  $('meta[name="theme-color"]')?.setAttribute('content', pal.bg)
}

async function boot() {
  const raw = await load()
  const links = makeLinks({ base: '../', p: WHICH, propertyId: raw.property.id })
  const asset = (path) => new URL(path, DATA).href
  const stored = (() => {
    try {
      return localStorage.getItem(`explorer:units:${raw.property.id}`)
    } catch {
      return null
    }
  })()
  let system = stored === 'm' || stored === 'ft' ? stored : (raw.property.units ?? 'ft')
  let m = buildModel(raw, { system, links, asset })
  applyTheme(m.p.theme)
  const app = $('#app')
  const prerenderedFor = script?.dataset.property ? new URL(script.dataset.property, script.src).href : null
  const adopt = app.hasAttribute('data-prerendered') && app.children.length > 0 && !params.has('theme') && (!prerenderedFor || prerenderedFor === DATA.href)
  if (!adopt) {
    app.innerHTML = renderPage(m)
    document.title = m.seo.title
    $('meta[name="description"]')?.setAttribute('content', m.seo.description)
  }
  app.removeAttribute('data-prerendered')
  app.classList.remove('loading')
  const hasForm = !!$('#lp-iq')
  let ledgerFilter = 'all'
  let roomsPlan = null

  // ------------------------------------------------------------------ residence details and inquiring about one
  const resDlg = typeof HTMLDialogElement !== 'undefined' ? $('#lp-res') : null
  let resOpener = null
  let resUnit = null
  function openResidence(id, opener) {
    resOpener = opener
    resUnit = id
    $('.lp-res-body', resDlg).innerHTML = renderResidence(m, id)
    if (!resDlg.open) resDlg.showModal()
    $('.lp-res-body', resDlg).scrollTop = 0
  }
  resDlg?.addEventListener('close', () => {
    resUnit = null
    if (resOpener?.isConnected) resOpener.focus()
  })
  resDlg?.addEventListener('click', (e) => {
    if (e.target === resDlg) resDlg.close()
  })
  function inquireAbout(id) {
    const f = $('#lp-iq')
    if (!f) return
    resOpener = null
    if (resDlg?.open) resDlg.close()
    if ($('#lp-card')) $('#lp-card').hidden = true
    if (f.hidden) f.nextElementSibling?.querySelector('button')?.click()
    setTopic(f, id)
    $('#inquiry').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    // focus once the scroll has landed, without a second jump
    setTimeout(() => f.elements.name?.focus({ preventScroll: true }), reduced ? 0 : 700)
  }

  // ------------------------------------------------------------------ booking and assistant (the kit)
  const kit = { base: (raw.booking?.kit ?? '').replace(/\/$/, ''), cfg: null }
  const siteId = raw.booking?.site
  if (siteId) {
    fetch(`${kit.base}/api/site?site=${encodeURIComponent(siteId)}`).then((r) => (r.ok ? r.json() : null)).then((cfg) => (kit.cfg = cfg)).catch(() => {})
    const widget = document.createElement('script')
    widget.src = `${kit.base}/kit/widget.js`
    widget.dataset.site = siteId
    // on a phone the page has its own action bar along the bottom: the assistant moves into it as an Ask button, so no floating
    // bubble ever sits over a card's Inquire or over the bar itself
    const dock = $('.lp-dock')
    if (dock && matchMedia('(max-width: 760px)').matches) {
      widget.dataset.launcher = 'none'
      const ask = document.createElement('button')
      ask.type = 'button'
      ask.className = 'btn ghost small ask'
      ask.textContent = raw.site?.copy?.askUs ?? 'Ask us'
      ask.addEventListener('click', () => window.AutomatonKit?.open())
      dock.prepend(ask)
    }
    widget.defer = true
    document.body.append(widget)
  }
  const ctx = (u) => (u ? { ...m.vars, residence: u.name, level: u.level, unit: u.id } : m.vars)
  const tour = (u) => {
    const q = fill(u ? m.c.tourQuestion : m.c.tourQuestionGeneral, ctx(u))
    if (window.AutomatonKit) return window.AutomatonKit.open(q)
    const mail = m.P.contact?.email
    if (mail) location.href = `mailto:${mail}?subject=${encodeURIComponent(`${m.c.tour}: ${m.P.name}`)}&body=${encodeURIComponent(q)}`
  }
  const book = (u) => {
    const url = kit.cfg?.booking?.url
    if (!url) return tour(u)
    const target = new URL(url)
    target.searchParams.set('notes', fill(u ? m.c.bookNote : m.c.bookNoteGeneral, ctx(u)))
    window.open(target, '_blank', 'noopener')
  }

  // ------------------------------------------------------------------ reveal on scroll (never leaves a gap)
  // Nothing is hidden until this has run; a block already in or above the view is shown at once, the rest as it
  // arrives, a scroll sweep backs the observer up, and print shows everything.
  const reveal = (() => {
    const items = new Set()
    const show = (el) => el.classList.add('in')
    const sweep = () => {
      const edge = innerHeight * 0.98
      for (const el of items) if (!el.classList.contains('in') && el.getBoundingClientRect().top < edge) show(el)
    }
    let io = null
    if (!reduced && 'IntersectionObserver' in window) {
      io = new IntersectionObserver(
        (es) =>
          es.forEach((e) => {
            if (e.isIntersecting || e.boundingClientRect.top < 0) {
              show(e.target)
              io.unobserve(e.target)
            }
          }),
        { rootMargin: '0px 0px -6% 0px' },
      )
      addEventListener('scroll', sweep, { passive: true })
      addEventListener('resize', sweep)
      setTimeout(sweep, 900)
    }
    addEventListener('beforeprint', () => $$('.rv').forEach(show))
    return (root, now = false) => {
      for (const el of $$('.rv', root)) {
        if (now || !io) {
          show(el)
          continue
        }
        items.add(el)
        if (el.getBoundingClientRect().top < innerHeight * 0.98) show(el)
        else io.observe(el)
      }
      if (io) document.documentElement.classList.add('tw-js')
    }
  })()
  reveal(app)
  // the tour (site.mode "tour") runs its own scenes; everything else on this page (dialog, kit, form, menu) is shared
  const tourApi = m.tour ? mountTour({ m, openResidence, inquireAbout, reduced }) : null

  // ------------------------------------------------------------------ header and hero
  // The hero is the first beat of the same scene as the climb: with scripts on it is pinned, and as the page scrolls the
  // camera dollies from the whole tower to the lobby, exactly where the climb starts, so there is no cut between them.
  const top = $('#lp-top')
  const heroSec = $('.lp-hero')
  const heroWorld = $('#lp-hero-world')
  const heroImg = heroSec ? $('img', heroWorld ?? heroSec) : null
  const cue = $('#lp-cue')
  let heroCam = null
  const onScroll = () => {
    top.classList.toggle('solid', scrollY > 40)
    if (heroCam) heroCam()
    else if (heroImg && !reduced && scrollY < innerHeight * 1.2) heroImg.style.transform = `translate3d(0,${(scrollY * 0.16).toFixed(1)}px,0) scale(${(1.04 + scrollY * 0.00012).toFixed(4)})`
  }

  // ------------------------------------------------------------------ the tower climb and the floor cards
  const sec = $('#tower')
  let tower = null
  if (sec) {
    const view = $('.lp-view', sec)
    const world = $('#lp-world')
    const zone = $('#lp-zone')
    const band = $('#lp-band')
    const card = $('#lp-card')
    const hint = $('#lp-hint')
    const hudL = $('#lp-hud-level')
    const hudE = $('#lp-hud-elev')
    const chapters = $$('.lp-chapter', sec)
    const tw = m.p.hero.tower
    const n = m.stack.length
    const edges = zone.dataset.edges.split(',').map(Number)
    const zTop = edges[0]
    const zBot = edges[n]
    const fx = (tw.x[0] + tw.x[1]) / 2
    const live = !reduced
    sec.classList.toggle('live', live)
    hint.lastChild.textContent = touchy ? m.c.tapHint : m.c.hoverHint
    let vw = 0
    let vh = 0
    let H = 0
    let Wd = 0
    let zEnd = 1
    let settled = false
    const floorIdxAtFrac = (y) => {
      for (let i = 0; i < n; i++) if (y >= edges[i] && y < edges[i + 1]) return i
      return y < edges[0] ? 0 : n - 1
    }
    const measure = () => {
      vw = view.clientWidth
      vh = view.clientHeight
      H = Math.max(vh, (vw * 9) / 16)
      Wd = (H * 16) / 9
      world.style.width = `${Wd}px`
      world.style.height = `${H}px`
      zEnd = clamp((0.74 * vh) / ((tw.y[1] - tw.y[0]) * H), 1, 1.5)
      if (live) sec.style.height = `${vh + vh * (1.5 + 0.55 * Math.max(2, chapters.length))}px`
      if (heroWorld && live) {
        heroWorld.style.width = `${Wd}px`
        heroWorld.style.height = `${H}px`
      }
    }
    const headroom = Number(sec.dataset.headroom) || 0
    // where the camera puts the world for zoom z, a world height fy that should sit at fyScreen of the viewport, and the tower at fxScreen
    const aim = (z, fy, fyScreen, fxScreen = 0.5) => ({
      tx: clamp(vw * fxScreen - fx * Wd * z, vw - Wd * z, 0),
      ty: clamp(vh * fyScreen - fy * H * z, vh - H * z, headroom * H * z),
    })
    const put = (el, { tx, ty }, z) => (el.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${z.toFixed(4)})`)
    const place = (z, fy, fyScreen) => {
      put(world, aim(z, fy, fyScreen), z)
      sec.style.setProperty('--fy', `${(fyScreen * 100).toFixed(2)}%`)
    }
    const asc = 0.72
    const stageStart = () => {
      const z = clamp((0.62 * vw) / ((tw.x[1] - tw.x[0]) * Wd), zEnd + 0.12, 1.9)
      return { z, ...aim(z, tw.y[1] - 0.025, 0.62) }
    }
    const mid = (zTop + zBot) / 2
    const frame = () => {
      if (!vh) measure()
      if (!live) {
        place(zEnd, mid, 0.54)
        setSettled(true)
        return
      }
      const r = sec.getBoundingClientRect()
      const run = r.height - innerHeight
      const raw = run > 0 ? clamp(-r.top / run, 0, 1) : 1
      const p = clamp(raw / 0.82, 0, 1)
      const zA = stageStart().z
      const climb = ease(clamp(p / asc, 0, 1))
      const fy = p < asc ? lerp(tw.y[1] - 0.025, tw.y[0] + 0.02, climb) : lerp(tw.y[0] + 0.02, mid, smooth(asc, 1, p))
      const z = lerp(zA, zEnd, smooth(asc, 1, p))
      place(z, fy, lerp(0.62, 0.54, smooth(asc, 1, p)))
      const idx = floorIdxAtFrac(clamp(fy, zTop, zBot - 0.0001))
      const fl = m.stack[idx]
      hudL.textContent = pad2(fl.level)
      const elev = fl.unit?.elevation ?? (m.P.baseElevationFt != null && m.P.floorHeightFt != null ? Math.round(m.P.baseElevationFt + (fl.level - 1) * m.P.floorHeightFt) : null)
      hudE.textContent = elev != null ? m.f.elev(elev) : ''
      sec.style.setProperty('--hud', String(1 - smooth(0.78, 0.96, p)))
      let on = -1
      chapters.forEach((ch, i) => {
        const a = Number(ch.dataset.from)
        const b = Number(ch.dataset.to)
        if (fl.level >= a && fl.level <= b) on = i
      })
      if (p >= asc && on < 0) on = chapters.length - 1
      chapters.forEach((ch, i) => ch.classList.toggle('on', i === on))
      sec.style.setProperty('--ch', String(1 - smooth(0.9, 1, p)))
      setSettled(p > 0.985)
      sec.dataset.p = p.toFixed(3)
    }
    function setSettled(v) {
      if (v === settled) return
      settled = v
      sec.classList.toggle('settled', v)
      if (!v) hideCard(true)
    }

    // --- floors
    let shown = -1
    let sticky = false
    let lastType = 'mouse'
    let hideT
    const unitLine = (fl) => {
      const u = fl.unit
      const open = u.status === 'available' && u.price != null
      const price = open ? `<p class="price num"><span>${esc(m.c.priceFrom)}</span><b>${esc(m.f.price(u.price))}</b></p>` : `<p class="price"><span class="chip" data-s="${esc(u.status)}">${esc(m.f.status(u.status))}</span></p>`
      const alt = !open ? m.plans.find((pl) => pl.key === u.typeKey) : null
      const other = alt && alt.from != null && alt.rep ? `<p class="alt">${esc(fill(m.c.otherFloors, { plan: alt.name, price: m.f.price(alt.from), level: alt.rep.level }))}</p>` : ''
      const elev = u.elevation != null ? ` · ${esc(m.c.elevation)} ${esc(m.f.elev(u.elevation))}` : ''
      const thumb = u.image ? `<img class="thumb" src="${esc(m.asset(u.image))}" alt="" width="96" height="60" decoding="async">` : ''
      return `<div class="head"><div><p class="eyebrow plain num">${esc(`${m.c.floor} ${fl.level}`)}${m.full ? ` · ${esc(m.c.wholeFloor)}` : ''}${elev}</p>
<h3>${esc(u.name)}</h3></div>${thumb}</div>
${price}${other}
<ul class="spec num"><li>${esc(m.f.beds(u.beds))}</li><li>${esc(m.f.baths(u.baths))}</li><li>${esc(m.f.area(u.area))}</li></ul>
${u.view ? `<p class="view"><span>${esc(m.c.facing)}</span> ${esc(u.view)}</p>` : ''}
<div class="cta"><a class="btn primary small" href="${esc(fl.href)}">${esc(m.c.stepInside)}</a>${hasForm && u.status !== 'sold' ? `<a class="btn ghost small" href="#inquiry" data-act="inquire" data-unit="${esc(u.id)}">${esc(m.c.inquire)}</a>` : touchy ? '' : `<button type="button" class="btn ghost small" data-act="tour-unit" data-unit="${esc(u.id)}">${esc(m.c.tour)}</button>`}${touchy ? `<button type="button" class="btn ghost small lp-card-x" data-act="card-close" aria-label="${esc(m.c.close)}">×</button>` : ''}</div>`
    }
    const cardHtml = (fl) => {
      if (fl.kind === 'amenity') return `<p class="eyebrow plain num">${esc(`${m.c.amenityFloor} · ${m.c.floor} ${fl.level}`)}</p><h3>${esc(fl.name)}</h3><p class="blurb">${esc(fl.blurb)}</p>`
      if (fl.single) return unitLine(fl)
      return `<p class="eyebrow plain num">${esc(`${m.c.floor} ${fl.level}`)}</p><h3>${esc(fill(m.c.planCount, { n: fl.count }))}</h3><p class="price num">${esc(fl.available ? fill(m.c.planAvailable, { n: fl.available }) : m.c.planNone)}${fl.from != null ? ` · ${esc(m.c.from)} ${esc(m.f.price(fl.from))}` : ''}</p><div class="cta"><a class="btn primary small" href="${esc(fl.href)}">${esc(m.c.exploreFloor)}</a></div>`
    }
    function showFloor(i, stickyNow = false) {
      clearTimeout(hideT)
      shown = i
      sticky = stickyNow
      const fl = m.stack[i]
      const t0 = ((edges[i] - zTop) / (zBot - zTop)) * 100
      const t1 = ((edges[i + 1] - zTop) / (zBot - zTop)) * 100
      band.style.cssText = `top:${t0}%;height:${t1 - t0}%;opacity:1`
      band.dataset.kind = fl.kind
      hudL.textContent = pad2(fl.level)
      card.innerHTML = cardHtml(fl)
      card.hidden = false
      card.dataset.kind = fl.kind
      hint.classList.add('off')
      positionCard()
      hudE.textContent = ''
    }
    function positionCard() {
      const lead = $('#lp-lead')
      if (shown < 0 || matchMedia('(max-width: 760px)').matches) {
        card.style.left = card.style.top = ''
        if (lead) lead.hidden = true
        return
      }
      const v = view.getBoundingClientRect()
      const z = zone.getBoundingClientRect()
      const b = band.getBoundingClientRect()
      const cw = card.offsetWidth
      const ch = card.offsetHeight
      const gap = 64
      const room = Math.max(v.right - z.right, z.left - v.left) - gap - 16
      card.classList.toggle('dock', room < cw)
      if (room < cw) {
        card.style.left = card.style.top = ''
        if (lead) lead.hidden = true
        return
      }
      let left = z.right + gap - v.left
      let flip = false
      if (left + cw > v.width - 16) {
        left = z.left - gap - cw - v.left
        flip = true
      }
      left = clamp(left, 16, v.width - cw - 16)
      const mid = b.top + b.height / 2 - v.top
      const cardTop = clamp(mid - ch / 2, 84, v.height - ch - 24)
      card.style.left = `${left}px`
      card.style.top = `${cardTop}px`
      if (lead) {
        const x1 = (flip ? b.left : b.right) - v.left
        const x2 = flip ? left + cw : left
        const y2 = clamp(mid, cardTop + 28, cardTop + ch - 28)
        const len = Math.hypot(x2 - x1, y2 - mid)
        lead.style.cssText = `left:${x1}px;top:${mid}px;width:${len}px;transform:rotate(${Math.atan2(y2 - mid, x2 - x1)}rad)`
        lead.hidden = false
      }
    }
    function hideCard(now = false) {
      clearTimeout(hideT)
      const go = () => {
        shown = -1
        sticky = false
        card.hidden = true
        band.style.opacity = '0'
        const lead = $('#lp-lead')
        if (lead) lead.hidden = true
        hint.classList.remove('off')
      }
      if (now) go()
      else hideT = setTimeout(go, 220)
    }
    const idxFromPointer = (e) => {
      const r = zone.getBoundingClientRect()
      const y = zTop + ((e.clientY - r.top) / r.height) * (zBot - zTop)
      return floorIdxAtFrac(y)
    }
    zone.addEventListener('pointerdown', (e) => (lastType = e.pointerType))
    zone.addEventListener('pointermove', (e) => {
      if (!settled || e.pointerType === 'touch') return
      const i = idxFromPointer(e)
      if (i !== shown) showFloor(i)
      else clearTimeout(hideT)
    })
    zone.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch' && !sticky) hideCard()
    })
    card.addEventListener('pointerenter', () => clearTimeout(hideT))
    card.addEventListener('pointerleave', () => {
      if (!sticky) hideCard()
    })
    zone.addEventListener('click', (e) => {
      if (!settled) return
      const i = idxFromPointer(e)
      const fl = m.stack[i]
      if (lastType === 'touch' || lastType === 'pen') {
        if (shown === i && fl.href) return void (location.href = fl.href)
        showFloor(i, true)
      } else if (fl.href) location.href = fl.href
    })
    zone.addEventListener('keydown', (e) => {
      if (!settled) return
      const first = m.stack.findIndex((f) => f.kind === 'residence')
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const i = shown < 0 ? Math.max(first, 0) : clamp(shown + (e.key === 'ArrowDown' ? 1 : -1), 0, n - 1)
        showFloor(i, true)
      } else if (e.key === 'Enter' && shown >= 0 && m.stack[shown].href) location.href = m.stack[shown].href
      else if (e.key === 'Escape') hideCard(true)
    })
    document.addEventListener('pointerdown', (e) => {
      if (shown >= 0 && sticky && !e.target.closest('.lp-zone, .lp-card')) hideCard(true)
    })
    if (live && heroSec && heroWorld) {
      heroSec.classList.add('live')
      let lastHp = -1
      heroCam = () => {
        if (!vh) measure()
        const r = heroSec.getBoundingClientRect()
        const run = r.height - innerHeight
        const hp = run > 0 ? clamp(-r.top / run, 0, 1) : 1
        heroSec.classList.toggle('done', hp > 0.995)
        if (hp === lastHp) return
        lastHp = hp
        heroSec.style.setProperty('--hp', hp.toFixed(3))
        if (cue) cue.style.opacity = String(1 - smooth(0, 0.08, hp))
        const z0 = 1
        const end = stageStart()
        const wide = vw >= 900
        const start = {
          tx: clamp(vw * (wide ? 0.6 : 0.5) - fx * Wd * z0, vw - Wd * z0, 0),
          ty: clamp((wide ? 100 : 92) - zTop * H * z0, vh - H * z0, headroom * H * z0),
        }
        const k = end.z / z0
        const e = ease(hp)
        const z = z0 * Math.pow(k, e)
        const slide = (a, b) => {
          if (Math.abs(k - 1) < 1e-3) return lerp(a, b, e)
          const c = (b - a * k) / (1 - k)
          return c - (c - a) * (z / z0)
        }
        put(heroWorld, { tx: clamp(slide(start.tx, end.tx), vw - Wd * z, 0), ty: clamp(slide(start.ty, end.ty), vh - H * z, headroom * H * z) }, z)
      }
      lastHp = -1
    }
    tower = { frame, measure, rerenderCard: () => shown >= 0 && showFloor(shown, sticky), chapters }
    measure()
    frame()
  }

  // ------------------------------------------------------------------ scrolling
  let ticking = false
  const tick = () => {
    ticking = false
    onScroll()
    tower?.frame()
  }
  const queue = () => {
    if (!ticking) {
      ticking = true
      requestAnimationFrame(tick)
    }
  }
  addEventListener('scroll', queue, { passive: true })
  addEventListener('resize', () => {
    tower?.measure()
    queue()
  })
  onScroll()
  document.fonts?.ready.then(() => {
    tower?.measure()
    queue()
  })

  // ------------------------------------------------------------------ clicks and re-rendering when units change
  const swap = (name, html) => {
    const old = $(`[data-sec="${name}"]`)
    if (!old) return
    const tpl = document.createElement('template')
    tpl.innerHTML = html.trim()
    const next = tpl.content.firstElementChild
    old.replaceWith(next)
    reveal(next, true)
    return next
  }
  const applyLedgerFilter = () => {
    $$('.lp-ledger tbody tr').forEach((tr) => (tr.hidden = ledgerFilter !== 'all' && tr.dataset.plan !== ledgerFilter))
    $$('[data-act="ledger-filter"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === ledgerFilter)))
  }
  const setSystem = (v) => {
    system = v
    try {
      localStorage.setItem(`explorer:units:${raw.property.id}`, v)
    } catch {}
    m = buildModel(raw, { system, links, asset })
    $$('.unit-toggle button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)))
    const ol = $('#lp-chapters')
    if (ol) ol.innerHTML = renderChapters(m)
    swap('residences', renderPlans(m))
    swap('ledger', renderLedger(m, ledgerFilter))
    applyLedgerFilter()
    if (m.hasRooms) {
      swap('rooms', renderRooms(m, roomsPlan))
    }
    if (tower) {
      tower.chapters.splice(0, tower.chapters.length, ...$$('.lp-chapter', sec))
      tower.rerenderCard()
      tower.frame()
    }
    if ($('.lp-facts')) swap('facts', renderFacts(m))
    if (resDlg?.open && resUnit) $('.lp-res-body', resDlg).innerHTML = renderResidence(m, resUnit)
    tourApi?.setModel(m)
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]')
    if (!t) return
    const act = t.dataset.act
    if (act === 'units') setSystem(t.dataset.v)
    else if (act === 'tour') tour(null)
    else if (act === 'book') book(null)
    else if (act === 'tour-unit') tour(m.ix.units.get(t.dataset.unit))
    else if (act === 'card-close') ($('#lp-card').hidden = true)
    else if (act === 'res') {
      if (!resDlg) return
      e.preventDefault()
      openResidence(t.dataset.unit, t)
    } else if (act === 'res-close') resDlg?.close()
    else if (act === 'inquire') {
      e.preventDefault()
      inquireAbout(t.dataset.unit)
    }
    else if (act === 'ledger-filter') {
      ledgerFilter = t.dataset.v
      applyLedgerFilter()
    } else if (act === 'rooms-plan') {
      roomsPlan = t.dataset.v
      $('#lp-rooms-grid').innerHTML = renderRoomGrid(m, roomsPlan)
      $$('[data-act="rooms-plan"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === roomsPlan)))
    }
  })
  $$('.unit-toggle button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === system)))
  if (system !== 'ft') setSystem(system)
  queue()
  // scrolling stays native in both directions (no wheel hijack): the pinned scenes are driven by the scroll position

  // ------------------------------------------------------------------ menu, gallery, inquiry, the phone action bar
  mountNav(document)
  mountGallery(app)
  const form = $('#lp-iq')
  if (form) mountInquiry(form, { copy: raw.site?.inquiryCopy ?? {} })
  const dock = $('.lp-dock')
  const inq = $('#inquiry')
  if (dock && inq && 'IntersectionObserver' in window) {
    // the bar steps aside only while the inquiry form itself is on screen
    new IntersectionObserver(([e]) => dock.classList.toggle('off', e.isIntersecting)).observe(inq)
  }
  // a deep link such as #residences lands after the layout is final
  // the walkthrough's Inquire (?inquire=<unit>#inquiry) lands on the form with that residence chosen
  const ask = new URLSearchParams(location.search).get('inquire')
  if (ask && location.hash === '#inquiry' && /^[\w-]+$/.test(ask)) setTimeout(() => inquireAbout(ask), 80)
  else if (/^#[\w-]+$/.test(location.hash)) setTimeout(() => $(location.hash)?.scrollIntoView(), 80)
}

boot().catch((err) => {
  console.error(err)
  const app = $('#app')
  app.classList.remove('loading')
  app.innerHTML = `<p style="padding:2rem;font:16px/1.5 system-ui">This page could not load its property file (${esc(err.message)}).</p>`
})
