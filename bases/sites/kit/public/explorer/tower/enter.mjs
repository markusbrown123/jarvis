// "Enter the 3D floor" as one camera move. A floor may name a pre-rendered clip (floors[].enter in property.json) whose first
// frame is the façade photo centred on that floor's band, the band spanning `band` of the frame's width, and whose last frame
// is the floor's cutaway as the explorer first paints it (full-screen framing on the plan's ground). On a click the panel
// steps away on its own while the camera pushes in on the band in the photo itself; the clip takes over from the identical
// frame, carries the camera into the cutaway and holds there; the explorer then paints that same frame first (index.html,
// explorer.css) and settles it into the plan. Without a clip, with reduced motion or if the clip is slow, the link just opens.

const COVER_W = () => Math.max(innerWidth, (innerHeight * 16) / 9)
const SLOW = 6000

export function mountEnter({ m, reduced, live }) {
  const html = document.documentElement
  const returning = html.classList.contains('return-bridge')
  try {
    sessionStorage.removeItem('tour-return')
  } catch {}
  const shown = () => html.classList.remove('return-bridge')
  if (reduced || !live) return void shown()
  const clips = new Map()
  const floorOf = (id) => {
    const u = m.ix.units.get(id)
    const f = u && m.raw.floors?.find((x) => x.level === u.level)
    if (!f?.enter?.clip) return null
    // a floor may enter straight into one of its rooms (enter.room): the clip then ends on that room's photograph
    const room = f.enter.room ? u.rooms?.find((r) => r.id === f.enter.room && r.image) : null
    return { u, enter: f.enter, room, still: m.asset(room ? room.image : u.image) }
  }
  // where the click lands: the room's view when the floor enters a room, else the floor's plan
  const target = (a, fl) => {
    const url = new URL(a.href, location.href)
    if (fl?.room && !url.hash.endsWith(`/${fl.room.id}`)) url.hash = `${url.hash}/${fl.room.id}`
    return url
  }
  // the clip is fetched whole, so playing it never waits on the network
  function load(id) {
    const fl = floorOf(id)
    if (!fl) return null
    const src = m.asset(fl.enter.clip)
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
      // the explorer's first paint is the clip's last frame (the room's photograph or the plate): have it in the cache
      new Image().src = fl.still
    }
    return { ...fl, v: clips.get(src) }
  }

  let busy = false
  const anims = []
  const track = (a) => (anims.push(a), a)
  function reset() {
    busy = false
    window.AutomatonKit?.launcher?.(true)
    anims.splice(0).forEach((a) => a.cancel())
    for (const v of clips.values()) {
      v.pause()
      v.remove()
    }
  }
  // back from the explorer through the browser's history: the page comes back from its cache as it was left
  addEventListener('pageshow', (e) => e.persisted && reset())

  // where the camera ends up when it has pushed in on a floor's band: the band's centre in the middle of the screen, its width
  // the clip's first framing; the scene's grade lifts too, as the clip is ungraded
  function framing(id, fl) {
    const res = document.querySelector('.t-res')
    const band = res?.querySelector(`.t-fl[data-unit="${CSS.escape(id)}"]`)
    const b = band?.getBoundingClientRect()
    if (!fl || !b || b.width <= 4 || b.bottom <= 0 || b.top >= innerHeight) return null
    // wide screens move the scene's frame; phones, where that frame is not shown, move the stacked façade the band sits on
    const scene = res.querySelector('.t-stage .t-frame')
    const wide = scene && scene.getBoundingClientRect().width > 0
    const frame = wide ? scene : band.closest('.t-elev-wrap')
    if (!frame) return null
    const s = (fl.enter.band * COVER_W()) / b.width
    const fr = frame.getBoundingClientRect()
    const ox = b.left + b.width / 2 - fr.left
    const oy = b.top + b.height / 2 - fr.top
    const world = wide ? frame.querySelector('.t-world') : null
    const sat = (world && parseFloat(/saturate\(([\d.]+)\)/.exec(getComputedStyle(world).filter)?.[1] ?? '1')) || 1
    const ui = wide ? res.querySelectorAll('.t-stage > :not(.t-frame)') : [...frame.parentElement.children, ...res.querySelectorAll('.t-stage > :not(.t-frame)')].filter((el) => el !== frame && !el.contains(frame))
    return {
      frame,
      img: (world ?? frame).querySelector('img'),
      ui: [...ui, document.querySelector('#lp-top')].filter(Boolean),
      origin: `${ox}px ${oy}px`,
      pushed: { transform: `translate(${innerWidth / 2 - (fr.left + ox)}px, ${innerHeight / 2 - (fr.top + oy)}px) scale(${s.toFixed(4)})`, filter: `saturate(${(1 / sat).toFixed(3)})` },
      rest: { transform: 'none', filter: 'none' },
    }
  }
  const PUSH_MS = 1100
  const PUSH_EASE = 'cubic-bezier(.55, 0, .45, 1)'

  async function go(a, id) {
    const fl = load(id)
    const f = framing(id, fl)
    if (!f) return false
    busy = true
    // the panel, shade and header step away while the camera moves
    window.AutomatonKit?.launcher?.(false)
    for (const el of f.ui) track(el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' }))
    f.frame.style.transformOrigin = f.origin
    track(f.frame.animate([f.rest, f.pushed], { duration: PUSH_MS, easing: PUSH_EASE, fill: 'forwards' }))
    try {
      await Promise.race([Promise.all([fl.v.ready, sleep(PUSH_MS)]), sleep(SLOW).then(() => Promise.reject(new Error('slow')))])
    } catch {
      location.href = target(a, fl).href
      return true
    }
    if (!busy) return true
    const v = fl.v
    const w = COVER_W()
    const h = (w * 9) / 16
    Object.assign(v.style, { width: `${w}px`, height: `${h}px`, left: `${(innerWidth - w) / 2}px`, top: `${(innerHeight - h) / 2}px` })
    v.currentTime = 0
    document.body.append(v)
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    await new Promise((ok) => {
      v.addEventListener('ended', ok, { once: true })
      v.play().catch(ok)
    })
    if (!busy) return true
    // the clip holds its last frame, which is the explorer's first paint
    const url = target(a, fl)
    try {
      sessionStorage.setItem('explorer-enter', JSON.stringify({ t: Date.now(), hash: url.hash, plate: fl.still, room: !!fl.room }))
    } catch {}
    location.href = url.href
    return true
  }

  const unitOf = (a) => /#\/u\/([\w-]+)/.exec(a?.getAttribute('href') ?? '')?.[1]
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('#t-sel a[href*="from=tour"], .t-elev a.t-fl[href*="from=tour"]')
    if (!a || busy || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const unit = unitOf(a)
    const fl = unit && floorOf(unit)
    if (!fl) return
    e.preventDefault()
    go(a, unit).then((handled) => {
      if (!handled) location.href = target(a, fl).href
    })
  })
  // fetch the clip for whichever floor is chosen, before anyone asks for it
  const sel = document.querySelector('#t-sel')
  const prime = () => {
    const unit = unitOf(sel?.querySelector('a[href*="from=tour"]'))
    if (unit) load(unit)
  }
  if (sel) new MutationObserver(prime).observe(sel, { childList: true })
  prime()

  // back from the explorer's reverse move: the page first painted the clip's last frame (the band, full screen); the live façade,
  // pushed to that framing, takes its place once the page has laid out and the photo is decoded, then the camera pulls back
  async function arrive() {
    const id = new URLSearchParams(location.search).get('sel')
    const fl = id && floorOf(id)
    await document.fonts?.ready
    await sleep(300)
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    const f = fl && framing(id, fl)
    if (!f) return shown()
    f.frame.style.transformOrigin = f.origin
    const hold = [f.frame.animate([f.pushed, f.pushed], { duration: 1, fill: 'forwards' }), ...f.ui.map((el) => el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' }))]
    window.AutomatonKit?.launcher?.(false)
    await f.img?.decode?.().catch(() => {})
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
    shown()
    const pull = f.frame.animate([f.pushed, f.rest], { duration: PUSH_MS, easing: PUSH_EASE })
    hold.forEach((a) => a.cancel())
    const ins = f.ui.map((el) => el.animate([{ opacity: 0 }, { opacity: getComputedStyle(el).opacity }], { duration: 420, delay: PUSH_MS * 0.6, easing: 'ease-out', fill: 'backwards' }))
    await Promise.all([pull.finished, ...ins.map((a) => a.finished)]).catch(() => {})
    window.AutomatonKit?.launcher?.(true)
  }
  if (returning) arrive()

  return { load }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
