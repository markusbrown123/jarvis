/**
 * The garage film (app.mjs loads it before the live 3D garage when the company has one): the page opens on the
 * approved overhead picture of the garage, every car a button where it stands in it. A tap plays that car's
 * approach, rendered in Blender from the overhead (its first frame is the picture, its last the landing), and
 * lands on a low front three-quarter with the booking panel beside it. From there a deliberate scroll or swipe
 * walks along the car to its driver's door and on into the cabin, frame by frame, either way.
 *
 * Media: /rental/film/<company>/manifest.json (written by rental/blender/film_media.py). A car without film
 * media lands on its photo, with booking, at once; so does any car whose clip fails or doesn't start in time.
 *
 *   ?live=1   the live 3D garage instead (lot.mjs)
 */
import * as UI from '/rental/ui.mjs'

const $ = UI.$
const company = UI.S.company
const FLEET = company.fleet
const BASE = `/rental/film/${UI.S.cid}/`
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const touch = matchMedia('(hover: none)').matches

const res = await fetch(BASE + 'manifest.json')
if (!res.ok) throw new Error(`no film for ${UI.S.cid}`)
const M = await res.json()

/* ------------------------------------------------------------------ the page */

const root = document.createElement('div')
root.className = 'film'
root.id = 'film'
root.innerHTML = `<div class="film-frame" aria-hidden="true">
    <img class="film-poster" alt="" fetchpriority="high" decoding="async">
    <video class="film-clip" muted playsinline preload="none" disablepictureinpicture hidden></video>
    <img class="film-still" alt="" hidden>
    <canvas class="film-walk" hidden></canvas>
  </div>
  <nav class="film-cars" aria-label="Cars in the garage"></nav>
  <p class="film-status" role="status" aria-live="polite"></p>`
document.body.insertBefore(root, $('#stage'))
$('#stage').hidden = true
const frame = root.querySelector('.film-frame')
const poster = root.querySelector('.film-poster')
const video = root.querySelector('.film-clip')
const still = root.querySelector('.film-still')
const canvas = root.querySelector('.film-walk')
const carsNav = root.querySelector('.film-cars')
const status = root.querySelector('.film-status')
// the footnote under the view buttons says what the picture is: the 3D model outside, the illustrative cabin inside
const vbNote = $('#vb-note span')
const MODEL_NOTE = vbNote.textContent
// a car without film lands on its fleet photo: the demo's photos are samples; a real company's are its own
// a car with a published operator walkthrough (fleet[i].walkthrough, the pipeline's record) lands on its still A
// (the front three-quarter that opens the door-to-cabin move), else its cover: the real car instead of the scan;
// no walk, no 3D note; a test record shows its TEST label
const cover = (car) => car?.walkthrough?.stills?.a ?? car?.walkthrough?.cover ?? null
const baseNote = (car) => cover(car) ? (car.walkthrough.test ? (car.walkthrough.label ?? 'TEST') : '') : (media(car.id)?.land ? MODEL_NOTE : company.demo ? 'Sample photo, made for the demonstration' : '')
document.body.classList.add('film-mode')
if (company.brand?.filmSub) $('#hero-sub').textContent = company.brand.filmSub
$('#lotbar').hidden = true

// the view the media were composed for: a tall screen gets the portrait cut (a separate composition, not a crop)
const viewOf = () => (innerWidth / innerHeight < 0.8 ? 'portrait' : 'desktop')
let view = viewOf()
const media = (id) => M.cars?.[id]?.[view] ?? null

// the state everything below shares (declared first: layout() and the test hook read it from the start)
let token = 0           // every choice and every Back takes a new one: callbacks from an older one do nothing
let cur = null          // the car chosen (its id is the media, the rate and the reservation)
let phase = 'poster'    // poster | approach | land
let focusPanel = false  // a keyboard (or screen reader) choice: the panel's car name takes focus once it is in
const walkState = { car: null, n: 0, dir: '', cabinFrom: null, target: 0, pos: 0, shown: -1, want: -1, dirty: false,
  cache: new Map(), loading: new Map(), heading: 1, raf: 0 }
const CAP = touch ? 10 : 20
const AHEAD = touch ? 6 : 10
const BEHIND = touch ? 2 : 4

// a log the tests read: every hand-off, with its time
const log = []
const note = (what, extra = {}) => { log.push({ what, t: Math.round(performance.now()), view, ...extra }) }
window.__film = { log, state: () => ({ car: cur?.id ?? null, phase, frame: walkState.shown, target: walkState.target, n: walkState.n, cabinFrom: walkState.cabinFrom, cached: walkState.cache.size, loading: walkState.loading.size, view }) }

/* ------------------------------------------------------------------ the frame: cover the screen, buttons on the cars */

let box = { x: 0, y: 0, w: innerWidth, h: innerHeight }
function layout() {
  const P = M.poster[view]
  const s = Math.max(innerWidth / P.width, innerHeight / P.height)
  const w = P.width * s
  const h = P.height * s
  box = { x: (innerWidth - w) / 2, y: (innerHeight - h) / 2, w, h }
  for (const el of [frame, carsNav]) Object.assign(el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${w}px`, height: `${h}px` })
  // the buttons: each car's outline on the picture, grown to a comfortable target
  const pad = Math.max(10, Math.min(w, h) * 0.012)
  for (const b of carsNav.children) {
    const r = P.boxes[b.dataset.car]
    if (!r) { b.hidden = true; continue }
    b.hidden = false
    b.classList.toggle('below', r[1] < 0.3)       // near the top: its tag goes under it, clear of the header
    // grown by pad, at least 44 px, and kept on screen (a car at the picture's edge): screen coordinates, then back
    let x0 = box.x + r[0] * w - pad
    let y0 = box.y + r[1] * h - pad
    let x1 = box.x + r[2] * w + pad
    let y1 = box.y + r[3] * h + pad
    ;[x0, x1] = [Math.max(2, x0), Math.min(innerWidth - 2, x1)]
    ;[y0, y1] = [Math.max(2, y0), Math.min(innerHeight - 2, y1)]
    Object.assign(b.style, {
      left: `${x0 - box.x}px`, top: `${y0 - box.y}px`, width: `${Math.max(44, x1 - x0)}px`, height: `${Math.max(44, y1 - y0)}px`,
    })
  }
  sizeCanvas()
  if (walkState.shown >= 0) walkState.dirty = true
}
function setPoster() {
  const P = M.poster[view]
  // the smaller picture where it is enough (it comes sooner on a slow line); the full one on large or dense screens
  const need = Math.max(innerWidth, innerHeight * P.width / P.height) * Math.min(devicePixelRatio || 1, 2)
  const src = BASE + (need <= P.smallWidth * 1.1 ? P.small : P.src)
  if (poster.dataset.src !== src) {
    poster.dataset.src = poster.src = src
    poster.decode?.().then(() => note('poster-shown')).catch(() => {})
  }
}
carsNav.innerHTML = FLEET.map((v) => `<button type="button" class="film-car" data-car="${v.id}"
    aria-label="${UI.carName(v)}, ${UI.money(v.daily)} a day. Walk up to it">
    <span class="film-tag" aria-hidden="true"><b>${v.make} ${v.model}</b><span>${UI.money(v.daily)} / day</span></span></button>`).join('')
setPoster()
layout()
addEventListener('resize', () => {
  const was = view
  view = viewOf()
  if (view !== was) {
    setPoster()
    // mid-car: the other cut's still and frames for the same place
    if (cur) {
      const at = walkState.shown
      land(cur, token, { cut: true, keepFrame: at })
    }
  }
  layout()
})
// arrow keys move between the cars' buttons, as on the live lot
carsNav.addEventListener('keydown', (e) => {
  if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return
  const bs = [...carsNav.querySelectorAll('button:not([hidden])')]
  const i = bs.indexOf(document.activeElement)
  if (i < 0) return
  e.preventDefault()
  bs[(i + (/Right|Down/.test(e.key) ? 1 : -1) + bs.length) % bs.length].focus()
})

/* ------------------------------------------------------------------ choosing a car: one movement, one car id */

UI.S.onSelect = (id, o = {}) => select(id, o)

function select(id, { quiet, cut } = {}) {
  const car = FLEET.find((v) => v.id === id)
  if (!car) return
  if (quiet && !cur) return
  endFade()
  const my = ++token
  cur = car
  note('select', { car: id })
  const ae = document.activeElement
  if (history.state?.film !== id) history.pushState({ film: id }, '', `${location.pathname}?${qs(id)}`)
  document.body.classList.add('car-mode', 'film-car')
  $('#hero').classList.add('gone')
  $('#carnav').hidden = false
  $('#count').textContent = `${FLEET.indexOf(car) + 1} of ${FLEET.length}`
  // the button chosen is about to hide with the garage: focus waits on Back while the clip plays, then goes to
  // the car's name in the panel (as on the live lot); a dialog open, or focus the visitor moved, is left alone
  if (!quiet && (carsNav.contains(ae) || ae === document.body)) {
    $('#btn-fleet').focus({ preventScroll: true })
    focusPanel = true
  }
  UI.showCar(null)
  stopWalk()
  const m = media(id)
  // from a landing (the next car, Back and forward) it cuts; from the garage, or mid-approach, it walks up
  // (a car without film, or reduced motion, from the garage picture: its still fades in rather than cutting)
  if (!m?.approach || reduce.matches || cut || phase === 'land') return land(car, my, { cut: true, fadeIn: phase !== 'land' && !cut })
  approach(car, m, my)
}
const qs = (id) => {
  const p = new URLSearchParams(location.search)
  if (id) p.set('car', id)
  else p.delete('car')
  return p.toString()
}

// The approach: the picture stays until the clip's first frame is ready (the clip starts on the same frame,
// so the hand-off doesn't show); the panel comes in near the end; the last frame stays as a still.
function panelIn(car) {
  UI.showCar(car)
  if (focusPanel && document.activeElement === $('#btn-fleet') && !document.querySelector('dialog[open]')) $('#p-model').focus({ preventScroll: true })
  focusPanel = false
}

function approach(car, m, my) {
  phase = 'approach'
  video.hidden = true
  still.hidden = true
  const fail = (why) => {
    if (my !== token) return
    note('approach-failed', { why })
    land(car, my, { cut: true, failed: why })
  }
  clearTimeout(approach.slow)
  clearTimeout(approach.give)
  approach.slow = setTimeout(() => { if (my === token && phase === 'approach' && video.hidden) status.textContent = `Opening the ${car.model}…` }, 600)
  // on a line too slow to start the clip soon, the landing still and booking come instead
  approach.give = setTimeout(() => { if (my === token && phase === 'approach' && video.hidden) fail('slow') }, 6000)
  preload(BASE + m.land)
  video.onerror = () => fail('error')
  // once playing, stalls (the line can't keep up) cut to the landing rather than stuttering through the descent:
  // 600 ms of waiting in all, however it is broken up
  clearTimeout(approach.stall)
  let stalled = 0
  let waitFrom = 0
  const STALL = 600
  video.onwaiting = () => {
    if (my !== token || video.hidden || waitFrom) return
    waitFrom = performance.now()
    clearTimeout(approach.stall)
    approach.stall = setTimeout(() => { if (my === token && phase === 'approach') fail('stall') }, STALL - stalled)
  }
  video.onplaying = () => {
    clearTimeout(approach.stall)
    if (waitFrom) stalled += performance.now() - waitFrom
    waitFrom = 0
    if (stalled >= STALL && my === token && phase === 'approach') fail('stall')
  }
  video.onended = () => { if (my === token) land(car, my, { fromClip: true }) }   // (a cover fades in over the last frame)
  let revealed = false
  const tick = () => {
    if (my !== token) return
    if (!revealed && video.duration && video.currentTime >= video.duration - 0.45) {
      revealed = true
      panelIn(car)
      note('panel-in')
    }
    if (!video.ended) video.requestVideoFrameCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick)
  }
  const first = () => {
    if (my !== token) return
    video.hidden = false
    status.textContent = ''
    note('clip-first-frame')
    tick()
  }
  video.src = BASE + m.approach.src
  video.currentTime = 0
  const p = video.play()
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(first)
  else video.addEventListener('playing', () => requestAnimationFrame(first), { once: true })
  p?.catch((e) => fail(e?.name === 'NotAllowedError' ? 'autoplay' : 'play'))
}
const preload = (src) => { const i = new Image(); i.src = src; return i }

// The landing: the still (the clip's last frame) holds, booking beside it; the walk is ready behind it.
// Without film media, or when the clip failed, the car's photo stands in its place, with booking, at once.
function land(car, my, { cut, failed, keepFrame, fadeIn, fromClip } = {}) {
  if (my !== token) return
  clearTimeout(approach.slow)
  clearTimeout(approach.give)
  clearTimeout(approach.stall)
  phase = 'land'
  const m = media(car.id)
  const cv = cover(car)
  const src = cv ? cv.jpg : m?.land ? BASE + m.land : (car.photos?.[0] ?? `/rental/posters/${car.id}.jpg`)
  const srcset = cv ? [cv.webp && `${cv.webp} ${cv.width}w`, cv.small?.webp && `${cv.small.webp} ${cv.small.width}w`].filter(Boolean).join(', ') : ''
  still.classList.toggle('photo', !m?.land || !!cv)
  if (cv) fadeIn = fadeIn || fromClip || !cut
  const show = () => {
    if (my !== token) return
    still.hidden = false
    still.classList.remove('enter')
    if (fadeIn) {
      void still.offsetWidth
      still.classList.add('enter')
    }
    if (!video.hidden) {
      // the clip's last frame stays under a cover while it fades in
      if (fadeIn) setTimeout(() => { if (my === token) video.hidden = true }, 320)
      else video.hidden = true
      note('clip-to-still')
    }
    video.pause()
    status.textContent = failed && !m?.land ? 'Sample photo.' : ''
    panelIn(car)
    note('landed', { car: car.id, failed: failed ?? null, src })
    // the car has settled: the vehicle page (detail session) takes the id from here
    dispatchEvent(new CustomEvent('rental:settled', { detail: { vehicleId: car.walkthrough?.vehicleId ?? car.id, walkthroughRevision: car.walkthrough?.revision ?? null } }))
    setupWalk(car, keepFrame)
    viewbar(car)
  }
  if (still.dataset.src === src && still.complete && still.naturalWidth) return show()
  if (failed) {
    // a clip that failed or stalled: its download stops (the still needs the line), the picture behind stays,
    // and booking comes now; the still replaces the picture when it arrives
    video.pause()
    video.removeAttribute('src')
    video.load()
    video.hidden = true
    panelIn(car)
    note('panel-in', { failed })
  }
  if (srcset) still.setAttribute('srcset', srcset)
  else still.removeAttribute('srcset')
  still.sizes = '100vw'
  still.dataset.src = still.src = src
  still.alt = cv?.alt ?? ''
  still.decode().then(show, () => {
    // even the still didn't come: the poster stays behind the panel, and booking works
    if (my !== token) return
    note('still-failed', { src })
    status.textContent = `The ${car.model}’s pictures didn’t load. You can still book it here.`
    panelIn(car)
  })
  if (cut) {
    // a cut: the poster goes at once (the still replaces it as soon as it is decoded)
    video.hidden = true
    video.pause()
  }
}

let fadeOut = null
function endFade() {
  if (!fadeOut) return
  clearTimeout(fadeOut.timer)
  for (const el of fadeOut.shown) {
    el.classList.remove('fading')
    el.hidden = true
  }
  fadeOut = null
  video.removeAttribute('src')
  video.load()
}

function back() {
  token++
  focusPanel = false
  const was = cur
  cur = null
  phase = 'poster'
  note('back')
  clearTimeout(approach.slow)
  clearTimeout(approach.give)
  clearTimeout(approach.stall)
  // the car's picture cross-fades out over the garage picture; a tap before it ends finishes it at once
  video.pause()
  const shown = [video, still, canvas].filter((el) => !el.hidden)
  for (const el of shown) el.classList.add('fading')
  fadeOut = { shown, timer: setTimeout(endFade, reduce.matches ? 0 : 300) }
  stopWalk()
  vbNote.textContent = MODEL_NOTE
  status.textContent = ''
  UI.showCar(null)
  UI.cabin(null)
  document.body.classList.remove('car-mode', 'film-car', 'film-cabin')
  $('#hero').classList.remove('gone')
  $('#carnav').hidden = true
  $('#viewbar').hidden = true
  if (was) carsNav.querySelector(`[data-car="${was.id}"]`)?.focus({ preventScroll: true })
}
$('#btn-fleet').textContent = '← Back to the garage'
$('#btn-fleet').onclick = () => (history.state?.film ? history.back() : back())
addEventListener('popstate', (e) => {
  const id = e.state?.film
  if (id) select(id, { cut: true })
  else if (cur) back()
})
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !cur || document.querySelector('dialog[open]')) return
  if (e.target.closest?.('input, select, textarea')) return
  $('#btn-fleet').click()
})
const step = (d) => {
  const i = FLEET.indexOf(cur)
  select(FLEET[(i + d + FLEET.length) % FLEET.length].id, { cut: true })
}
$('#prev').onclick = () => step(-1)
$('#next').onclick = () => step(1)

/* ------------------------------------------------------------------ the walk: scroll or swipe, frame by frame */

// Frames come as JPEGs and are decoded off the main thread into a small cache around where the visitor is,
// more of them ahead in the direction they are going; the newest wanted frame that is ready is drawn once per
// animation frame, and the last one drawn stays up while another loads. Never the whole sequence in memory.

function setupWalk(car, keepFrame) {
  const m = media(car.id)
  stopWalk()
  if (!m?.walk || cover(car)) { canvas.hidden = true; return }
  Object.assign(walkState, { car: car.id, n: m.walk.count, dir: BASE + m.walk.dir, cabinFrom: m.walk.cabinFrom, w: m.walk.width, h: m.walk.height })
  const at = keepFrame >= 0 ? Math.min(keepFrame, walkState.n - 1) : 0
  walkState.everMoved = at > 0
  walkState.target = walkState.pos = at
  walkState.shown = -1
  walkState.want = at
  sizeCanvas()
  fetchAround(at)
  loop()
}
function stopWalk() {
  cancelAnimationFrame(walkState.raf)
  walkState.raf = 0
  for (const [, c] of walkState.loading) c.abort()
  walkState.loading.clear()
  for (const [, b] of walkState.cache) b.close?.()
  walkState.cache.clear()
  walkState.car = null
  walkState.shown = -1
}
function sizeCanvas() {
  const k = Math.min(devicePixelRatio || 1, 2)
  const w = Math.round(box.w * k)
  const h = Math.round(box.h * k)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
}
const url = (i) => `${walkState.dir}${String(i).padStart(2, '0')}.jpg`
function fetchAround(i) {
  const lo = Math.max(0, i - (walkState.heading > 0 ? BEHIND : AHEAD))
  const hi = Math.min(walkState.n - 1, i + (walkState.heading > 0 ? AHEAD : BEHIND))
  // what is now out of the window: requests stopped, decoded frames freed (but never the frame on screen)
  for (const [j, c] of walkState.loading) if (j < lo || j > hi) { c.abort(); walkState.loading.delete(j) }
  for (const [j, b] of walkState.cache) if ((j < lo || j > hi) && j !== walkState.shown) { b.close?.(); walkState.cache.delete(j) }
  // nearest first, in the direction of travel first
  const order = []
  for (let d = 0; d <= Math.max(AHEAD, BEHIND); d++) {
    for (const j of walkState.heading > 0 ? [i + d, i - d] : [i - d, i + d]) if (j >= lo && j <= hi && !order.includes(j)) order.push(j)
  }
  const car = walkState.car
  for (const j of order) {
    if (walkState.cache.has(j) || walkState.loading.has(j)) continue
    if (walkState.cache.size + walkState.loading.size >= CAP) break
    const c = new AbortController()
    walkState.loading.set(j, c)
    fetch(url(j), { signal: c.signal })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.blob() })
      .then((b) => createImageBitmap(b))
      .then((bmp) => {
        walkState.loading.delete(j)
        // a decode that comes back for another car, or outside the window by now, is dropped
        const stale = walkState.car !== car || Math.abs(j - walkState.want) > Math.max(AHEAD, BEHIND) + 1
        if (stale) { bmp.close?.(); return }
        walkState.cache.set(j, bmp)
        if (j === walkState.want) walkState.dirty = true
      })
      .catch(() => { walkState.loading.delete(j) })
  }
}
function draw(i) {
  const b = walkState.cache.get(i)
  if (!b) return false
  const ctx = canvas.getContext('2d')
  ctx.drawImage(b, 0, 0, canvas.width, canvas.height)
  walkState.shown = i
  canvas.hidden = i === 0 && !walkState.everMoved   // frame 0 is the landing still: the still shows it sharper
  return true
}
function loop() {
  walkState.raf = requestAnimationFrame(loop)
  const s = walkState
  if (!s.car) return
  // ease toward the target (a cut with reduced motion)
  s.pos += reduce.matches ? s.target - s.pos : (s.target - s.pos) * 0.32
  if (Math.abs(s.target - s.pos) < 0.02) s.pos = s.target
  const want = Math.round(s.pos)
  if (want !== s.want) {
    s.heading = want > s.want ? 1 : -1
    s.want = want
    fetchAround(want)
  }
  if (want !== s.shown || s.dirty) {
    s.dirty = false
    if (!draw(want)) {
      // not decoded yet: the last good frame stays; the nearest ready one on the way is shown if it is closer
      let best = -1
      for (const j of s.cache.keys()) if ((s.shown < 0 || Math.abs(j - want) < Math.abs(s.shown - want)) && (best < 0 || Math.abs(j - want) < Math.abs(best - want))) best = j
      if (best >= 0) draw(best)
    }
    cabinState()
  }
}
function cabinState() {
  const inCabin = walkState.cabinFrom != null && walkState.shown >= walkState.cabinFrom + 4
  document.body.classList.toggle('film-cabin', inCabin)
  vbNote.textContent = inCabin ? (M.cars[cur.id]?.cabin?.label ?? 'Illustrative cabin, not this exact car') : baseNote(cur)
  $('#vb-note').hidden = !vbNote.textContent
  for (const b of document.querySelectorAll('#viewbar [data-side]')) {
    b.setAttribute('aria-pressed', String((b.dataset.side === 'interior') === (walkState.target >= (walkState.cabinFrom ?? walkState.n) )))
  }
}
function moveTo(t) {
  const s = walkState
  if (!s.car || phase !== 'land') return
  s.target = Math.max(0, Math.min(s.n - 1, t))
  if (s.target !== 0) s.everMoved = true
  if (s.target > 0) { canvas.hidden = false }
}
// a deliberate scroll: the wheel (or trackpad) over the car, not over the panel or a dialog
addEventListener('wheel', (e) => {
  if (!cur || phase !== 'land' || !walkState.car || reduce.matches) return
  if (e.target.closest?.('.panel, dialog, .viewbar, .carnav, .top')) return
  e.preventDefault()
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
  moveTo(walkState.target + dy / (touch ? 10 : 16))
}, { passive: false })
// a swipe on the picture: up walks on, down walks back; a tap is not a swipe
let swipe = null
root.addEventListener('touchstart', (e) => {
  if (!cur || phase !== 'land' || !walkState.car || reduce.matches || e.touches.length !== 1) return
  swipe = { y: e.touches[0].clientY, x: e.touches[0].clientX, from: walkState.target, on: false }
}, { passive: true })
root.addEventListener('touchmove', (e) => {
  if (!swipe) return
  const dy = swipe.y - e.touches[0].clientY
  const dx = swipe.x - e.touches[0].clientX
  if (!swipe.on && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) swipe.on = true
  if (!swipe.on) return
  e.preventDefault()
  moveTo(swipe.from + dy / 7)
}, { passive: false })
root.addEventListener('touchend', () => { swipe = null })

// Exterior and Cabin: the way for keyboards and reduced motion (a cut), and a shortcut for everyone
function viewbar(car) {
  const vb = $('#viewbar')
  const m = media(car.id)
  vb.hidden = false
  vb.classList.add('film-vb')
  const sides = vb.querySelector('.sides')
  sides.hidden = !m?.walk || !!cover(car)
  const [ext, cab] = sides.querySelectorAll('[data-side]')
  ext.textContent = 'Exterior'
  cab.textContent = m?.walk?.cabinFrom != null ? 'Cabin' : 'Driver’s door'
  ext.onclick = () => moveTo(0)
  cab.onclick = () => moveTo(walkState.n - 1)
  cabinState()
}

/* ------------------------------------------------------------------ opening */

$('#loader').classList.add('done')
note('ready')
// a link to a car (?car=) opens on it, landed
const start = new URLSearchParams(location.search).get('car')
if (start && FLEET.some((v) => v.id === start)) {
  history.replaceState({ film: start }, '', location.href)
  select(start, { cut: true })
}
