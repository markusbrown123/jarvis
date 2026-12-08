// The tour in the browser (see tour.mjs for the markup). Scrolling stays native: every scene is a tall block with a
// sticky stage, and the camera is a pure function of how far the block has scrolled, so going back up replays it in
// reverse. Reduced motion, a page without this script and the residences chapter on narrow screens show each scene as
// a still with its panel beside or below it, with every action still there.
import { renderSelection, renderCompare, renderInsideStage, renderInsidePanel, renderElevation, renderHeroCap, tourModel } from './tour.mjs'
import { setTopic } from '../../shared/inquiry.mjs'
import { mountEnter } from './enter.mjs'

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

export function mountTour({ m: model, openResidence, inquireAbout, reduced }) {
  let m = model
  let tm = tourModel(m)
  const root = document.documentElement
  const live = !reduced
  root.classList.toggle('t-live', live)
  const wideQ = matchMedia('(min-width: 1000px)')
  const narrowQ = matchMedia('(max-width: 759px)')
  const form = $('#lp-iq')
  const topicSel = form?.querySelector('select[name="topic"]')
  let topicTouched = false
  topicSel?.addEventListener('change', (e) => {
    if (e.isTrusted) topicTouched = true
  })
  // back from the explorer (?sel=<unit>): the residence the visitor was looking at stays chosen
  const back = new URLSearchParams(location.search).get('sel')
  let selected = (back && m.ix.units.has(back) ? back : null) || $('main.t-tour')?.dataset.selected || tm.selected?.id || null
  let sortKey = 'level'
  // how far the opening has scrolled (0 at rest): its floors answer only near the start
  let arrivalP = 0

  // ------------------------------------------------------------------ scenes
  let scenes = []
  const collect = () => {
    scenes = $$('.t-scene').map((el) => {
      const ch = el.closest('.t-ch')
      return {
        el,
        ch,
        res: ch.classList.contains('t-res'),
        stage: $('.t-stage', el),
        frames: $$('.t-frame', el).map((f) => ({ el: f, world: $('.t-world', f), img: $('img', f), ready: false, a: Number(f.dataset.in), b: Number(f.dataset.out), w: Number(f.dataset.w), h: Number(f.dataset.h), wm: Number(f.dataset.wm) || 0, hm: Number(f.dataset.hm) || 0, keys: JSON.parse(f.dataset.keys || '[]'), box: null })),
        timed: $$('[data-in]:not(.t-frame)', el).map((t) => ({ el: t, a: Number(t.dataset.in), b: Number(t.dataset.out) })),
        shade: $('.t-shade', el),
        anchors: $$('.t-anchor', ch).map((a) => ({ el: a, at: Number(a.dataset.at) || 0 })),
        p: -1,
      }
    })
    // media readiness: a frame whose photo has not arrived yet stays transparent, and the photo before it stays on screen until it
    // has, so a slow image never shows as a blank band between chapters (in either direction)
    const isReady = (img) => !img || (img.complete && img.naturalWidth > 0)
    for (const s of scenes)
      for (const f of s.frames) {
        f.ready = isReady(f.img)
        if (f.ready) continue
        f.img.addEventListener('load', () => {
          f.ready = true
          s.p = -1
          if (f.el.style.visibility === 'visible' && !matchMedia('(prefers-reduced-motion: reduce)').matches) f.img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' })
          queue()
        }, { once: true })
      }
    // fetch a chapter's photos a screen and a half before it arrives
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => {
        for (const e of es)
          if (e.isIntersecting) {
            for (const img of $$('img[loading="lazy"]', e.target)) img.loading = 'eager'
            io.unobserve(e.target)
          }
      }, { rootMargin: '150% 0px' })
      for (const s of scenes) io.observe(s.el)
    }
  }
  collect()

  let vw = 0
  let vh = 0
  const isLive = (s) => live && (!s.res || wideQ.matches)
  const still = (f) => {
    const fw = f.el.clientWidth, fh = f.el.clientHeight
    if (!fw || !fh) return
    const A = narrowQ.matches && f.wm ? f.wm / f.hm : f.w / f.h
    const W = fw / fh > A ? fw : fh * A
    const H = W / A
    const cs = getComputedStyle(f.el)
    const fx = parseFloat(cs.getPropertyValue('--fx')) / 100 || 0.5, fy = parseFloat(cs.getPropertyValue('--fy')) / 100 || 0.5
    f.world.style.cssText = `inset:auto;left:${((fw - W) * fx).toFixed(1)}px;top:${((fh - H) * fy).toFixed(1)}px;width:${W.toFixed(1)}px;height:${H.toFixed(1)}px`
    f.world.classList.add('t-still')
  }
  const measure = () => {
    vw = innerWidth
    vh = innerHeight
    for (const s of scenes) {
      const on = isLive(s)
      s.ch.classList.toggle('live', on)
      const len = Number(narrowQ.matches ? s.el.dataset.lenM : s.el.dataset.len) || 0
      s.el.style.height = on && len ? `${Math.round((vh * len) / 100)}px` : ''
      for (const f of s.frames) {
        if (!on) {
          f.world.style.cssText = ''
          f.box = null
          // a still opening with floors to pick: size its photo as the cover crop does, so the floors sit on it
          if (s.ch.classList.contains('t-has-pick') && f === s.frames[0]) still(f)
          continue
        }
        // a frame with a phone crop of its own (a <picture> source) is sized by that crop on phones
        const A = narrowQ.matches && f.wm ? f.wm / f.hm : f.w / f.h
        const W = vw / vh > A ? vw : vh * A
        const H = W / A
        f.box = { W, H }
        f.world.style.width = `${W}px`
        f.world.style.height = `${H}px`
      }
      const run = Math.max(0, s.el.offsetHeight - vh)
      for (const a of s.anchors) a.el.style.top = on ? `${Math.round(run * a.at)}px` : ''
      s.p = -1
    }
  }

  // where a camera key puts the world: image point `at` lands on screen point `s`, zoomed by z
  const light = () => (narrowQ.matches ? 0.5 : 1)
  const place = (f, k) => {
    let z = 1 + (k.z - 1) * light()
    // fit: [span, share]: zoom out until `span` (a fraction of the image height, e.g. the tower's floors) takes at most
    // `share` of the screen height, so a wide screen (where cover framing enlarges the photo) still shows every floor
    if (k.fit) z = Math.min(z, (vh * k.fit[1]) / (f.box.H * k.fit[0]))
    const sx = (k.s?.[0] ?? 0.5) * vw
    const sy = (k.s?.[1] ?? 0.5) * vh
    let x = sx - k.at[0] * f.box.W * z
    let y = sy - k.at[1] * f.box.H * z
    if (!k.free) {
      x = clamp(x, vw - f.box.W * z, 0)
      y = clamp(y, vh - f.box.H * z, 0)
    }
    return { x, y, z }
  }
  const camAt = (f, t) => {
    const ks = f.keys
    if (ks.length === 1) return place(f, ks[0])
    const seg = clamp(t, 0, 1) * (ks.length - 1)
    const i = Math.min(ks.length - 2, Math.floor(seg))
    const a = place(f, ks[i])
    const b = place(f, ks[i + 1])
    const e = ease(seg - i)
    return { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), z: lerp(a.z, b.z, e) }
  }

  const FADE = 0.06
  const drawScene = (s) => {
    if (!isLive(s)) return
    const r = s.el.getBoundingClientRect()
    if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) return
    const run = r.height - vh
    const p = run > 0 ? clamp(-r.top / run, 0, 1) : 0
    if (Math.abs(p - s.p) < 0.0004) return
    s.p = p
    s.ch.style.setProperty('--p', p.toFixed(4))
    s.frames.forEach((f, i) => {
      const op = i === 0 ? 1 : f.ready ? smooth(f.a - FADE, f.a + FADE, p) : 0
      const next = s.frames[i + 1]
      const covered = next && next.ready && p > next.a + FADE
      f.el.style.opacity = String(op)
      f.el.style.visibility = op <= 0.001 || covered ? 'hidden' : 'visible'
      if (op <= 0.001 || covered || !f.box) return
      const c = camAt(f, (p - f.a) / Math.max(0.001, f.b - f.a))
      f.world.style.transform = `translate3d(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px,0) scale(${c.z.toFixed(4)})`
      f.cam = c
    })
    for (const t of s.timed) {
      const o = (t.a <= 0 ? 1 : smooth(t.a - FADE / 2, t.a + FADE / 2, p)) * (t.b >= 1 ? 1 : 1 - smooth(t.b - FADE / 2, t.b + FADE / 2, p))
      t.el.style.opacity = String(o)
      t.el.style.visibility = o < 0.01 ? 'hidden' : 'visible'
    }
    if (s.ch.classList.contains('t-has-pick')) heroScroll(s, p)
    if (s.res) drawResidences(s, p)
    else if (s.shade) s.shade.style.opacity = String(s.ch.classList.contains('t-visit') ? 0.15 + 0.6 * smooth(0.55, 0.72, p) : 0.25 * smooth(0.6, 1, p))
  }

  // the signature beat: the photographed tower turns into the drawing, which then settles beside the selected residence
  const drawResidences = (s, p) => {
    const f = s.frames[0]
    if (!f?.cam) return
    const tw = JSON.parse(s.ch.dataset.tower)
    const { x, y, z } = f.cam
    const el = $('.t-elev', s.el)
    // the drawing lives in the details column's box: place it in stage coordinates, less that box's offset
    const o = el.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 }
    const st = s.el.querySelector('.t-stage').getBoundingClientRect()
    el.style.left = `${(x + tw.x[0] * f.box.W * z - (o.left - st.left)).toFixed(1)}px`
    el.style.top = `${(y + tw.e0 * f.box.H * z - (o.top - st.top)).toFixed(1)}px`
    el.style.width = `${((tw.x[1] - tw.x[0]) * f.box.W * z).toFixed(1)}px`
    el.style.height = `${((tw.eN - tw.e0) * f.box.H * z).toFixed(1)}px`
    s.ch.style.setProperty('--draw', smooth(0.3, 0.58, p).toFixed(3))
    s.ch.style.setProperty('--ui', smooth(0.62, 0.8, p).toFixed(3))
    // the tower stays photographed: the page settles in from the right and leaves the façade to choose from
    s.shade.style.opacity = smooth(0.3, 0.62, p).toFixed(3)
    f.world.style.filter = `saturate(${(1 - 0.2 * smooth(0.3, 0.62, p)).toFixed(3)})`
    s.ch.classList.toggle('settled', p > 0.7)
  }

  let ticking = false
  const frame = () => {
    ticking = false
    for (const s of scenes) drawScene(s)
  }
  const queue = () => {
    if (!ticking) {
      ticking = true
      requestAnimationFrame(frame)
    }
  }
  addEventListener('scroll', queue, { passive: true })

  addEventListener('resize', () => {
    measure()
    queue()
  })
  for (const q of [wideQ, narrowQ]) q.addEventListener?.('change', () => {
    measure()
    queue()
  })
  measure()
  frame()
  document.fonts?.ready.then(() => {
    measure()
    queue()
  })

  // keyboard users who tab into the floors before the drawing has settled are taken to where it has
  const resSec = $('.t-res')
  resSec?.addEventListener('focusin', (e) => {
    const s = scenes.find((x) => x.res)
    if (!s || !isLive(s) || s.p >= 0.7 || !e.target.closest('.t-res-ui')) return
    const a = $('#residences')
    if (a) scrollTo({ top: a.getBoundingClientRect().top + scrollY, behavior: 'auto' })
  })

  // ------------------------------------------------------------------ the floors on the opening façade
  // The opening photograph is also where a floor is chosen: hovering a floor traces its band and shows its caption at once,
  // Explore residences reveals the floors on the same view (no scrolling), and a click or tap on a floor goes straight in.
  const arrival = $('.t-arrival.t-has-pick')
  const hsel = $('#t-hsel')
  const flist = $('#t-flist')
  const picking = () => root.classList.contains('t-picking')
  function heroShow(id) {
    if (!hsel || id == null) return
    if (hsel.dataset.unit !== String(id)) {
      hsel.innerHTML = renderHeroCap(m, tm, id)
      hsel.dataset.unit = String(id)
    }
    $$('.t-hfl, .t-hfl-meta').forEach((b) => {
      const on = b.dataset.unit === String(id)
      if (on) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
      if (b.tagName === 'A') b.tabIndex = on ? 0 : -1
    })
    $$('.t-flist-row').forEach((r) => (r.dataset.unit === String(id) ? r.setAttribute('aria-current', 'true') : r.removeAttribute('aria-current')))
  }
  function pickOn({ focus = false } = {}) {
    if (!arrival || arrivalP > 0.08) return false
    heroShow(selected)
    hsel.hidden = false
    root.classList.add('t-picking')
    if (focus) $(`.t-hfl[data-unit="${CSS.escape(String(selected))}"]`)?.focus({ preventScroll: true })
    return true
  }
  function pickOff() {
    if (!picking()) return
    root.classList.remove('t-picking')
    if (hsel) hsel.hidden = true
  }
  // the floors answer only while the opening is at rest; scrolling on leaves the caption with the copy
  function heroScroll(s, p) {
    arrivalP = p
    s.ch.classList.toggle('t-pickable', p < 0.08)
    root.classList.toggle('t-at-top', p < 0.08)
    if (p >= 0.08) pickOff()
  }
  // with reduced motion the opening is a still page: the floors answer whenever it is on screen
  if (arrival && !live) arrival.classList.add('t-pickable')
  if (arrival) {
    // a hover is the pointer moving onto a floor, not the façade moving under a resting pointer (a camera move, a scroll)
    let moved = 0
    document.addEventListener('pointermove', (e) => (e.movementX || e.movementY) && (moved = performance.now()), { passive: true })
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch' || root.classList.contains('t-moving') || performance.now() - moved > 150) return
      const b = e.target.closest?.('.t-hpick .t-hfl[data-unit]')
      if (!b || arrivalP > 0.08) return
      selected = b.dataset.unit
      pickOn()
      heroShow(selected)
      clearTimeout(restT)
      restT = setTimeout(() => select(selected), 350)
    })
    arrival.addEventListener('focusin', (e) => {
      const b = e.target.closest?.('.t-hfl[data-unit]')
      if (!b) return
      selected = b.dataset.unit
      pickOn()
      heroShow(selected)
    })
    arrival.addEventListener('keydown', (e) => {
      const b = e.target.closest?.('.t-hfl[data-unit]')
      if (!b) return
      if (e.key === ' ') {
        e.preventDefault()
        b.click()
        return
      }
      if (e.key === 'Escape') {
        pickOff()
        $('.t-hero-copy [data-act="t-explore"]')?.focus({ preventScroll: true })
        return
      }
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
      const all = $$('.t-hfl[data-unit]', arrival)
      const i = all.indexOf(b)
      const j = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : e.key === 'Home' ? 0 : all.length - 1
      const t = all[clamp(j, 0, all.length - 1)]
      if (!t || t === b) return
      e.preventDefault()
      selected = t.dataset.unit
      heroShow(selected)
      t.focus({ preventScroll: true })
      clearTimeout(restT)
      restT = setTimeout(() => select(selected), 350)
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && picking() && !flist?.open && !e.target.closest?.('.t-hpick')) pickOff()
    })
  }
  // the list of floors: a sheet over the lower screen, the chosen floor still in view above it
  function floorsOpen() {
    if (!flist) return
    heroShow(selected)
    flist.showModal()
    const on = $('.t-flist-row[aria-current="true"]', flist)
    on?.scrollIntoView({ block: 'center' })
    on?.focus({ preventScroll: true })
  }
  flist?.addEventListener('click', (e) => {
    if (e.target === flist) flist.close()
  })

  // ------------------------------------------------------------------ the selection
  const insideStage = $('#t-inside-stage')
  const insidePanel = $('#t-inside-panel')
  // the preview: the panel and the façade show a floor at once (hover, focus, arrows); the rest of the tour follows it
  // in select() below, which re-renders more and so waits until the pointer rests
  const preview = (id, { focus = false, force = false } = {}) => {
    if (id == null) return
    const same = !force && String(id) === selected && $('#t-sel').childElementCount
    selected = String(id)
    if (!same) $('#t-sel').innerHTML = renderSelection(m, tm, selected)
    $$('.t-fl[data-unit]').forEach((b) => {
      const on = b.dataset.unit === selected
      if (on) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
      b.tabIndex = on ? 0 : -1
      if (on && focus) b.focus({ preventScroll: true })
    })
  }
  let committed = null
  const select = (id, { focus = false } = {}) => {
    if (id == null) return
    clearTimeout(restT)
    preview(id, { focus, force: true })
    committed = selected
    $('#t-cmp').innerHTML = renderCompare(m, tm, sortKey, selected)
    if (insideStage) {
      insideStage.innerHTML = renderInsideStage(m, tm, selected)
      insidePanel.innerHTML = renderInsidePanel(m, tm, selected)
      collect()
      measure()
    }
    const u = m.ix.units.get(selected)
    if (form && u && u.status !== 'sold' && !topicTouched) setTopic(form, selected)
    queue()
  }
  // hovering a floor previews it straight away and stays on screen (no scrolling); leaving keeps the last preview, so
  // the pointer can go on to the details. A click opens the floor (a link); a touch is one deliberate tap, the same.
  let restT = 0
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return
    const b = e.target.closest?.('.t-elev .t-fl[data-unit]')
    if (!b || b.dataset.unit === selected) return
    preview(b.dataset.unit)
    clearTimeout(restT)
    restT = setTimeout(() => select(b.dataset.unit), 350)
  })
  // a focused floor previews its facts; Enter opens it (a link), and Space does too
  document.addEventListener('focusin', (e) => {
    const b = e.target.closest?.('.t-elev .t-fl[data-unit]')
    if (b && b.dataset.unit !== committed) select(b.dataset.unit)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key !== ' ' || !e.target.closest?.('.t-elev a.t-fl')) return
    e.preventDefault()
    e.target.click()
  })
  const elevKeys = (e) => {
    const b = e.target.closest('.t-fl[data-unit]')
    if (!b || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
    const all = $$('.t-fl[data-unit]')
    const i = all.indexOf(b)
    const j = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : e.key === 'Home' ? 0 : all.length - 1
    const t = all[clamp(j, 0, all.length - 1)]
    if (!t || t === b) return
    e.preventDefault()
    select(t.dataset.unit, { focus: true })
  }
  document.addEventListener('keydown', elevKeys)
  // Space opens a row's Details or Inquire link, as Enter does
  document.addEventListener('keydown', (e) => {
    if (e.key !== ' ') return
    const a = e.target.closest?.('.t-cmp .go a')
    if (!a) return
    e.preventDefault()
    a.click()
  })
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]')
    if (!t) return
    const act = t.dataset.act
    if (act === 't-explore') {
      if (pickOn({ focus: true })) e.preventDefault()
      return
    } else if (act === 't-floors') {
      e.preventDefault()
      floorsOpen()
      return
    } else if (act === 't-floors-close') {
      flist?.close()
      return
    } else if (act === 't-pick') {
      // the table re-renders on select: hand focus to the chosen floor on the elevation the page scrolls to
      select(t.dataset.unit, { focus: !!t.dataset.scroll })
      // the stepper re-renders too: keep focus on the same arrow, or on the other one at the top or bottom floor
      if (t.dataset.d) ($(`#t-sel .t-step-btn[data-d="${t.dataset.d}"]:not([disabled])`) ?? $('#t-sel .t-step-btn:not([disabled])'))?.focus()
      if (t.dataset.scroll) $('#residences')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
    } else if (act === 't-sort') {
      sortKey = t.dataset.k
      $('#t-cmp').innerHTML = renderCompare(m, tm, sortKey, selected)
      $(`#t-cmp [data-k="${sortKey}"]`)?.focus()
    } else if (act === 'viewing') {
      e.preventDefault()
      const u = selected ? m.ix.units.get(selected) : null
      inquireAbout(u && u.status !== 'sold' ? selected : '')
    }
  })
  if (back && m.ix.units.has(back)) {
    select(back)
    // back from a residence: the same floor, chosen on the opening
    if (arrival && !location.hash) requestAnimationFrame(() => pickOn())
  }
  else if (form && selected && !topicTouched) setTopic(form, selected)
  mountEnter({ m, reduced, live, arrivalP: () => arrivalP })

  return {
    setModel(next) {
      m = next
      tm = tourModel(m)
      const wrap = $('.t-elev-wrap')
      if (wrap) wrap.innerHTML = renderElevation(m, tm, selected)
      collect()
      measure()
      select(selected)
    },
    get selected() {
      return selected
    },
    measure,
    queue,
  }
}
