// Entering a residence from the tour as one camera move. A click (or tap, or Enter) on a floor freezes that floor and its band,
// then the camera pushes in on the band in the photograph the visitor is looking at (the opening façade, or the residences
// scene), keeping the band's centre in the middle of the screen and gathering speed as it goes; near the glass the room the
// floor opens on (floors[].enter.room) comes up under it and the camera carries on into the room and settles on the room view's
// own framing. The explorer then paints that same frame first (index.html, explorer.css) and its controls arrive over it, so
// nothing moves when the visitor gains control.
//
// A floor may instead name a pre-rendered clip (floors[].enter.clip, its first frame the band at `band` of the frame's width,
// its last frame the room photograph laid over the screen as the room view lays it): the push hands over to the clip in place.
// Floors without an `enter` block, reduced motion, missing media or a slow connection: the link just opens the residence.

const SLOW = 6000
// the assistant's floating button comes back after a move only where the page has no bottom bar of its own (not on a phone)
const bubble = () => !matchMedia('(max-width: 760px)').matches && window.AutomatonKit?.launcher?.(true)

export function mountEnter({ m, reduced, live, arrivalP = () => 0 }) {
  const html = document.documentElement
  const returning = html.classList.contains('return-bridge')
  let back = null
  try {
    back = JSON.parse(sessionStorage.getItem('tour-return') || 'null')
    sessionStorage.removeItem('tour-return')
  } catch {}
  const shown = () => html.classList.remove('return-bridge')
  // ?fx=off leaves out the signature glint (for comparing the move with and without it)
  const fx = new URLSearchParams(location.search).get('fx') !== 'off'
  html.classList.toggle('fx-off', !fx)
  // on a phone a floor opens its residence directly (the push into the room is for larger screens), as under reduced motion
  // a floor whose entry is the 3D walkthrough (floors[].enter.walk3d) opens it instead, on phones and under reduced motion too: the
  // walkthrough's own camera carries the visitor through the bay (directly under reduced motion). Without WebGL the link keeps
  // its photo room view
  const walk3d = (id) => {
    const u = m.ix.units.get(String(id))
    const f = u && m.raw.floors?.find((x) => x.level === u.level)
    if (!f?.enter?.walk3d) return null
    try {
      const c = document.createElement('canvas')
      // the walkthrough's renderer (three.js r185) needs WebGL 2; without it the photo room view stays the way in
      if (!c.getContext('webgl2')) return null
    } catch {
      return null
    }
    return `${f.enter.walk3d}?unit=${encodeURIComponent(u.id)}&enter=1`
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('.t-hpick a.t-hfl, #t-hsel a[data-unit], .t-flist a[data-unit], #t-sel a[href*="from=tour"], .t-elev a.t-fl[href*="from=tour"]')
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const id = a.dataset.unit ?? /#\/u\/([\w-]+)/.exec(a.getAttribute('href') ?? '')?.[1]
    const href = id && /#\/u\/[\w-]+(\/living)?$/.test(new URL(a.href, location.href).hash) && walk3d(id)
    if (!href) return
    e.preventDefault()
    // the floor stays chosen on the tour's own entry, so the browser's Back finds it chosen
    try {
      const here = new URL(location.href)
      here.searchParams.set('sel', id)
      history.replaceState(history.state, '', here.href)
    } catch {}
    a.closest('dialog')?.close()
    // the hand-over: the photograph on screen, where it sits and where this floor's band sits in it, so the walkthrough opens on
    // the same picture and dissolves it into the model with the camera already on that band
    try {
      const img = document.querySelector('.t-arrival .t-world img'), band = document.querySelector(`.t-hfl[data-unit="${CSS.escape(id)}"]`)
      const r = img?.getBoundingClientRect(), b = band?.getBoundingClientRect()
      if (r && b && b.width > 0 && b.top >= 0 && b.bottom <= innerHeight && r.width > 0) {
        const cs = getComputedStyle(img)
        sessionStorage.setItem('walk-enter', JSON.stringify({ t: Date.now(), unit: id, src: img.currentSrc || img.src, fit: cs.objectFit, pos: cs.objectPosition, vw: innerWidth, vh: innerHeight, r: [r.left, r.top, r.width, r.height], b: [b.left, b.top, b.width, b.height] }))
      }
    } catch {}
    location.href = href
  })
  const phone = matchMedia('(max-width: 760px)').matches
  if (reduced || !live || phone) {
    // no move to make, but the floor chosen is still remembered on the tour's own entry, so Back finds it chosen
    document.addEventListener('click', (e) => {
      const a = e.target.closest?.('.t-hpick a.t-hfl, #t-hsel a[data-unit], .t-flist a[data-unit], #t-sel a[href*="from=tour"], .t-elev a.t-fl[href*="from=tour"]')
      const id = a?.dataset?.unit ?? /#\/u\/([\w-]+)/.exec(a?.getAttribute('href') ?? '')?.[1]
      if (!id) return
      try {
        const here = new URL(location.href)
        here.searchParams.set('sel', id)
        history.replaceState(history.state, '', here.href)
      } catch {}
    })
    return void shown()
  }
  const clips = new Map()
  const stills = new Map()
  // a small copy of the decoded room photograph, handed to the explorer with the plate: a large picture is not in the next
  // page's first frame (it is still loading there), so that frame would show the bare page colour, a dark blink. A small
  // data: image is ready at once, so the first frame is the room, softened for a moment until the full plate is in
  const thumb = (src) => {
    try {
      const im = stills.get(src)
      if (!im?.naturalWidth) return null
      // the part of the photograph this screen shows (centred cover, as the plate and the room view lay it), at screen size
      const W = innerWidth, H = innerHeight, k = Math.max(W / im.naturalWidth, H / im.naturalHeight)
      const sw = W / k, sh = H / k
      const c = document.createElement('canvas')
      c.width = Math.round(Math.min(W * (devicePixelRatio || 1), 720))
      c.height = Math.round((c.width * H) / W)
      c.getContext('2d').drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height)
      return c.toDataURL('image/jpeg', 0.8)
    } catch {
      return null
    }
  }
  const floorOf = (id) => {
    const u = m.ix.units.get(String(id))
    const f = u && m.raw.floors?.find((x) => x.level === u.level)
    if (!f?.enter) return null
    const rooms = (u.rooms ?? []).filter((r) => r.image)
    const room = rooms.find((r) => r.id === f.enter.room) ?? rooms[0]
    if (!room) return null
    return { u, enter: f.enter, room, still: m.asset(room.image) }
  }
  // where the click lands: the room's view
  const target = (a, fl) => {
    const url = new URL(a.href, location.href)
    const u = /^#\/u\/([\w-]+)/.exec(url.hash)
    if (u && fl?.room) url.hash = `#/u/${u[1]}/${fl.room.id}`
    return url
  }
  // the room photograph decoded ahead (the move ends on it), and the clip fetched whole when there is one
  function load(id) {
    const fl = floorOf(id)
    if (!fl) return null
    if (!stills.has(fl.still)) {
      const im = new Image()
      im.decoding = 'async'
      im.src = fl.still
      im.ready = im.decode().then(() => im)
      im.ready.catch(() => {})
      stills.set(fl.still, im)
    }
    const img = stills.get(fl.still)
    // a clip per screen shape: { wide, tall } (or one path for both)
    const c = fl.enter.clip
    const pick = typeof c === 'string' ? c : (innerWidth / innerHeight < 1 ? c?.tall : c?.wide) ?? c?.wide ?? c?.tall
    if (!pick) return { ...fl, img }
    const src = m.asset(pick)
    if (!clips.has(src)) {
      const v = document.createElement('video')
      v.className = 't-bridge'
      v.muted = true
      v.playsInline = true
      v.preload = 'auto'
      v.setAttribute('aria-hidden', 'true')
      v.ready = fetch(src)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
        .then((b) => new Promise((ok, no) => {
          v.addEventListener('loadeddata', ok, { once: true })
          v.addEventListener('error', no, { once: true })
          v.src = URL.createObjectURL(b)
        }))
      v.ready.catch(() => {})
      clips.set(src, v)
    }
    return { ...fl, img, v: clips.get(src) }
  }

  let busy = false
  let last = null
  const anims = []
  const track = (a) => (anims.push(a), a)
  let veil = null
  let glintEl = null
  function reset() {
    busy = false
    bubble()
    anims.splice(0).forEach((a) => a.cancel())
    for (const v of clips.values()) {
      v.pause()
      v.remove()
    }
    veil?.remove()
    veil = null
    glintEl?.remove()
    glintEl = null
    html.classList.remove('t-entering', 't-moving')
  }
  // back from the residence through the browser's history: the page comes back from its cache as it was left, mid-move. The
  // camera pulls back out of the room to the same floor, framed as it was when it was chosen.
  addEventListener('pageshow', (e) => {
    if (!e.persisted || !last) return
    try {
      sessionStorage.removeItem('tour-return')
    } catch {}
    const f = last
    last = null
    busy = false
    const g = glintEl
    glintEl = null
    const pushed = anims.filter((a) => a.effect?.target === f.frame)
    const away = anims.filter((a) => !pushed.includes(a) && !veil?.contains(a.effect?.target) && !g?.contains(a.effect?.target))
    g?.remove()
    if (!pushed.length) return reset()
    const v = veil
    veil = null
    for (const a of pushed) a.cancel()
    anims.length = 0
    html.classList.remove('t-entering')
    f.frame.style.transformOrigin = f.origin
    html.classList.add('t-moving')
    const pull = f.frame.animate(f.keys.slice().reverse(), { duration: 1500, easing: 'linear' })
    v?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in', fill: 'forwards' }).finished.then(() => v.remove(), () => v.remove())
    for (const a of away) a.reverse()
    pull.finished.then(() => (html.classList.remove('t-moving'), bubble()), () => html.classList.remove('t-moving'))
  })

  // The camera's path for a floor: the band's centre comes to the middle of the screen early, then the camera pushes in on it,
  // gathering speed (the log of the zoom grows with the square of time), until the band spans `reach` of the screen's width.
  function framing(id, from) {
    const inHero = from === 'hero'
    const band = inHero ? document.querySelector(`.t-hpick .t-hfl[data-unit="${CSS.escape(id)}"]`) : document.querySelector(`.t-res .t-fl[data-unit="${CSS.escape(id)}"]`)
    const b = band?.getBoundingClientRect()
    if (!b || b.width <= 4 || b.bottom <= 0 || b.top >= innerHeight) return null
    let frame = band.closest('.t-frame')
    let ui
    if (inHero) {
      const stage = frame?.closest('.t-stage')
      ui = stage ? [...stage.children].filter((el) => el !== frame && getComputedStyle(el).visibility !== 'hidden') : []
    } else {
      const res = band.closest('.t-res')
      const scene = res.querySelector('.t-stage .t-frame')
      const wide = scene && scene.getBoundingClientRect().width > 0
      frame = wide ? scene : band.closest('.t-elev-wrap')
      ui = wide ? [...res.querySelectorAll('.t-stage > :not(.t-frame)')] : [...frame.parentElement.children, ...res.querySelectorAll('.t-stage > :not(.t-frame)')].filter((el) => el !== frame && !el.contains(frame))
    }
    if (!frame) return null
    const fr = frame.getBoundingClientRect()
    const ox = b.left + b.width / 2 - fr.left
    const oy = b.top + b.height / 2 - fr.top
    const reach = innerWidth / innerHeight < 1 ? 2.2 : 1.15
    const S = Math.max(1.5, (reach * innerWidth) / b.width)
    const dx = innerWidth / 2 - (fr.left + ox)
    const dy = innerHeight / 2 - (fr.top + oy)
    const N = 28
    const keys = []
    for (let k = 0; k <= N; k++) {
      const u = k / N
      const c = 1 - Math.pow(1 - Math.min(u / 0.55, 1), 2)
      const s = Math.exp(Math.log(S) * u * u)
      keys.push({ transform: `translate(${(dx * c).toFixed(2)}px, ${(dy * c).toFixed(2)}px) scale(${s.toFixed(4)})` })
    }
    return {
      frame,
      ui: [...ui, document.querySelector('#lp-top'), document.querySelector('.lp-dock'), document.querySelector('#t-hsel')].filter(Boolean),
      origin: `${ox.toFixed(2)}px ${oy.toFixed(2)}px`,
      keys,
      S,
      band,
    }
  }
  const PUSH_MS = (S) => Math.round(clamp(620 * Math.log(S), 1000, 1500))

  // The signature (docs/web-design/EFFECTS_STANDARD.md, Prism): a narrow glint on the chosen floor's curved window band only. It
  // is laid in the band's own place inside the photograph's world, under the same clip, so the camera carries it frame for frame;
  // it travels along the band from the left edge to the bay the camera aims at and is gone as the camera passes the balcony door.
  // A device that cannot keep the move smooth (Save-Data, few cores, frames dropping as it starts) gets the band lit, not the travel.
  const lite = () => navigator.connection?.saveData === true || (navigator.hardwareConcurrency || 8) <= 2
  function glint(band, T) {
    if (!fx || !band?.parentElement) return
    const el = document.createElement('span')
    el.className = 't-glint'
    el.setAttribute('aria-hidden', 'true')
    // the band's own (fractional) placement, so the light cannot drift off it as the camera magnifies; on the opening's floors,
    // clipped to the glass below the slab (the band's .t-hglint sibling carries that outline)
    const cs = getComputedStyle(band)
    const at = (k) => band.style[k] || cs[k]
    const glass = band.parentElement.querySelector(`.t-hfl[data-unit="${CSS.escape(band.dataset.unit ?? '')}"] ~ .t-hglint`)
    el.style.cssText = `left:${at('left')};top:${at('top')};width:${at('width')};height:${at('height')};clip-path:${glass?.style.clipPath || cs.clipPath}`
    el.innerHTML = '<i></i>'
    band.after(el)
    glintEl = el
    const end = 0.8
    track(el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.46 }, { opacity: 0.55, offset: 0.68 }, { opacity: 0, offset: 1 }], { duration: T * end, easing: 'linear', fill: 'forwards' }))
    if (lite()) return el.classList.add('t-glint-still')
    // the streak is a tenth of the band wide: from just off the left edge to centred on the band, where the camera goes in
    const w = el.firstChild.offsetWidth / (el.offsetWidth || 1) || 0.1
    const stop = ((0.5 / w - 0.5) * 100).toFixed(1)
    const travel = track(el.firstChild.animate([{ transform: 'translateX(-110%) skewX(-16deg)' }, { transform: `translateX(${stop}%) skewX(-16deg)` }], { duration: T * 0.74, easing: 'cubic-bezier(.4, 0, .5, 1)', fill: 'forwards' }))
    // frames dropping in the first quarter second: keep the light where it is
    let n = 0
    let t0 = 0
    let worst = 0
    const watch = (t) => {
      if (!t0) t0 = t
      else worst = Math.max(worst, t - t0 - n * 16.7)
      n++
      if (t - t0 < 250 && glintEl === el) return requestAnimationFrame(watch)
      if (worst > 60 && glintEl === el) (travel.pause(), el.classList.add('t-glint-still'))
    }
    requestAnimationFrame(watch)
  }

  // the room under the glass: the photograph laid over the screen exactly as the room view lays it (cover, centred), over a soft
  // copy of itself so the frame is never empty while the camera is still short of the room's own framing
  function roomVeil(src) {
    const el = document.createElement('div')
    el.className = 't-into'
    el.setAttribute('aria-hidden', 'true')
    el.innerHTML = `<i style="background-image:url(&quot;${src}&quot;)"></i><img src="${src}" alt="" decoding="sync">`
    document.body.append(el)
    return el
  }

  async function go(a, id, from) {
    const fl = load(id)
    const f = fl && framing(id, from)
    if (!f) return false
    busy = true
    // the tour's own entry remembers the floor, so coming back to it (from the cache or not) finds the same floor chosen
    try {
      const here = new URL(location.href)
      here.searchParams.set('sel', id)
      history.replaceState(history.state, '', here.href)
    } catch {}
    last = f
    html.classList.add('t-entering', 't-moving')
    window.AutomatonKit?.launcher?.(false)
    // the page steps away while the camera moves: the copy, header and bar, at once
    for (const el of f.ui) track(el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' }))
    f.frame.style.transformOrigin = f.origin
    const T = PUSH_MS(f.S)
    // the photograph must be ready before the camera commits; a slow one opens the residence directly
    try {
      await Promise.race([fl.img.ready, sleep(1200).then(() => Promise.reject(new Error('slow')))])
    } catch {
      location.href = target(a, fl).href
      return true
    }
    if (!busy) return true
    // the floor's footage, when it is in hand by now, takes over from the push at the glass; otherwise the photograph does
    if (fl.v && (await Promise.race([fl.v.ready.then(() => true, () => false), sleep(400).then(() => false)]))) return goClip(a, fl, f, T)
    if (!busy) return true
    track(f.frame.animate(f.keys, { duration: T, easing: 'linear', fill: 'forwards' }))
    glint(f.band, T)
    // near the glass the room comes up and the camera carries on into it, settling on the room's own framing
    const at = T * 0.74
    await sleep(at)
    if (!busy) return true
    veil = roomVeil(fl.still)
    const SET = 1250
    const img = veil.querySelector('img')
    const soft = veil.querySelector('i')
    track(veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T - at + 260, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' }))
    const settle = track(img.animate([{ transform: 'scale(.86)' }, { transform: 'none' }], { duration: SET, easing: 'cubic-bezier(.22, .61, .36, 1)', fill: 'forwards' }))
    track(soft.animate([{ transform: 'scale(1.1)' }, { transform: 'scale(1.25)' }], { duration: SET, easing: 'cubic-bezier(.22, .61, .36, 1)', fill: 'forwards' }))
    await settle.finished.catch(() => {})
    if (!busy) return true
    const url = target(a, fl)
    try {
      sessionStorage.setItem('explorer-enter', JSON.stringify({ t: Date.now(), hash: url.hash, plate: fl.still, ph: thumb(fl.still), room: true }))
    } catch {}
    location.href = url.href
    return true
  }

  // with a clip: the same push, which hands over to the clip at the instant its first frame was taken from (0.74 of the push, the
  // band centred), laid over the screen at its own shape and cover, as the room view lays the photograph; the clip ends on the
  // room's own framing, which is the explorer's first paint
  async function goClip(a, fl, f, T) {
    track(f.frame.animate(f.keys, { duration: T, easing: 'linear', fill: 'forwards' }))
    glint(f.band, T)
    await sleep(T * 0.74)
    if (!busy) return true
    const v = fl.v
    const ar = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9
    const w = Math.max(innerWidth, innerHeight * ar)
    const h = w / ar
    Object.assign(v.style, { width: `${w}px`, height: `${h}px`, left: `${(innerWidth - w) / 2}px`, top: `${(innerHeight - h) / 2}px` })
    v.currentTime = 0
    v.playbackRate = fl.enter.rate ?? 1
    document.body.append(v)
    track(v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'linear', fill: 'forwards' }))
    await new Promise((ok) => {
      v.addEventListener('ended', ok, { once: true })
      v.play().then(() => (v.playbackRate = fl.enter.rate ?? 1), ok)
    })
    if (!busy) return true
    const url = target(a, fl)
    try {
      sessionStorage.setItem('explorer-enter', JSON.stringify({ t: Date.now(), hash: url.hash, plate: fl.still, ph: thumb(fl.still), room: true }))
    } catch {}
    location.href = url.href
    return true
  }

  const unitOf = (a) => a?.dataset?.unit ?? /#\/u\/([\w-]+)/.exec(a?.getAttribute('href') ?? '')?.[1]
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('.t-hpick a.t-hfl, #t-hsel a[data-unit], .t-flist a[data-unit], #t-sel a[href*="from=tour"], .t-elev a.t-fl[href*="from=tour"]')
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    // a second activation while the camera is moving is ignored
    if (busy) return void e.preventDefault()
    const unit = unitOf(a)
    const fl = unit && floorOf(unit)
    if (!fl) return
    // from the opening (its floors, its caption or the list over it) the move starts on the opening's façade
    const from = a.closest('.t-hpick, #t-hsel, .t-flist') ? 'hero' : 'res'
    if (from === 'hero' && arrivalP() > 0.08) return
    e.preventDefault()
    a.closest('dialog')?.close()
    go(a, unit, from).then((handled) => {
      if (!handled) location.href = target(a, fl).href
    })
  })
  // Back while the camera is moving (Escape) cancels the move and leaves the chosen floor where it was
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && busy) {
      e.preventDefault()
      last = null
      reset()
    }
  })
  // prepare the move for whichever floor is chosen, before anyone asks for it
  const sel = document.querySelector('#t-sel')
  const prime = () => {
    const unit = unitOf(document.querySelector('#t-hsel a[data-unit]')) ?? unitOf(sel?.querySelector('a[href*="from=tour"]'))
    if (unit) load(unit)
  }
  for (const el of [sel, document.querySelector('#t-hsel')]) if (el) new MutationObserver(prime).observe(el, { childList: true })
  prime()

  // back from a residence on a fresh load: the page first painted the room the visitor left (index.html); the façade, pushed in
  // on the same floor, takes its place under it, the room gives way and the camera pulls back to the opening's framing
  async function arrive() {
    html.classList.add('t-moving')
    const id = new URLSearchParams(location.search).get('sel')
    await document.fonts?.ready
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    const f = id && back?.frame && arrivalP() < 0.08 ? framing(id, 'hero') : null
    if (!f) return html.classList.remove('t-moving'), shown()
    f.frame.style.transformOrigin = f.origin
    const end = f.keys.at(-1)
    const hold = f.frame.animate([end, end], { duration: 1, fill: 'forwards' })
    const hide = f.ui.map((el) => el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' }))
    const v = roomVeil(back.frame)
    v.style.opacity = '1'
    await v.querySelector('img').decode?.().catch(() => {})
    await frameImg(f.frame)?.decode?.().catch(() => {})
    shown()
    window.AutomatonKit?.launcher?.(false)
    const out = v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' })
    v.querySelector('img').animate([{ transform: 'none' }, { transform: 'scale(.86)' }], { duration: 420, easing: 'ease-in', fill: 'forwards' })
    const pull = f.frame.animate(f.keys.slice().reverse(), { duration: 1500, delay: 80, easing: 'linear', fill: 'backwards' })
    hold.cancel()
    const ins = f.ui.map((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 1150, easing: 'ease-out', fill: 'backwards' }))
    hide.forEach((a) => a.cancel())
    out.finished.then(() => v.remove(), () => v.remove())
    await Promise.all([pull.finished, ...ins.map((a) => a.finished)]).catch(() => {})
    html.classList.remove('t-moving')
    bubble()
  }
  const frameImg = (el) => el.querySelector('img')
  if (returning) arrive()
  return { load }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
