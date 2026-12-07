// The premium template in the browser. The pages are complete static HTML; this only adds: the menu, a header that
// condenses on scroll, reveal-on-scroll that never leaves a section blank, the project filter, the project photo that
// follows the pointer in the index, the gallery lightbox and the inquiry form.
import { mountNav } from '../shared/nav.mjs'
import { mountGallery } from '../shared/gallery.mjs'
import { mountInquiry, setTopic } from '../shared/inquiry.mjs'

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches

mountNav(document)
mountGallery(document)

// header: solid once the page moves
const top = $('#st-top')
const onScroll = () => top?.classList.toggle('scrolled', scrollY > 24)
addEventListener('scroll', onScroll, { passive: true })
onScroll()

// reveal: only hide what is below the fold once this script runs; a sweep and print make sure nothing stays hidden
if (!reduced && 'IntersectionObserver' in window) {
  const items = $$('.rv').filter((el) => el.getBoundingClientRect().top > innerHeight * 0.95)
  document.documentElement.classList.add('st-anim')
  const show = (el) => el.classList.add('in')
  $$('.rv').forEach((el) => !items.includes(el) && show(el))
  const io = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting || e.boundingClientRect.top < 0) && (show(e.target), io.unobserve(e.target))), { rootMargin: '0px 0px -8% 0px' })
  items.forEach((el) => io.observe(el))
  const sweep = () => items.forEach((el) => !el.classList.contains('in') && el.getBoundingClientRect().top < innerHeight && show(el))
  addEventListener('scroll', sweep, { passive: true })
  addEventListener('beforeprint', () => $$('.rv').forEach(show))
  setTimeout(sweep, 1200)
}

// work page filter
const grid = $('[data-grid]')
if (grid) {
  const empty = $('[data-empty]')
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]')
    if (!b) return
    const v = b.dataset.filter
    $$('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
    let n = 0
    for (const li of grid.children) {
      const on = !v || li.dataset.cat === v
      li.hidden = !on
      if (on) n++
    }
    if (empty) empty.hidden = n > 0
  })
}

// the index's floating photo (desktop pointer only; the thumbnails are in the markup for everyone else)
const index = $('[data-index]')
if (index && fine && !reduced) {
  index.classList.add('float')
  const peek = document.createElement('div')
  peek.className = 'st-peek'
  peek.setAttribute('aria-hidden', 'true')
  document.body.append(peek)
  let x = 0, y = 0, tx = 0, ty = 0, raf = 0
  const loop = () => {
    x += (tx - x) * 0.18
    y += (ty - y) * 0.18
    peek.style.transform = `translate3d(${x}px, ${y}px, 0)`
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(loop) : 0
  }
  for (const a of $$('a', index)) {
    a.addEventListener('pointerenter', () => {
      const img = $('img', a)
      peek.innerHTML = `<img src="${img.currentSrc || img.src}" alt="">`
      peek.classList.add('on')
    })
    a.addEventListener('pointerleave', () => peek.classList.remove('on'))
  }
  index.addEventListener('pointermove', (e) => {
    tx = e.clientX + 28
    ty = e.clientY - 120
    if (!raf) raf = requestAnimationFrame(loop)
  })
}

// contact: ?topic=<service> preselects the project type
const form = $('#st-iq')
if (form) {
  const topic = new URLSearchParams(location.search).get('topic')
  if (topic) setTopic(form, topic)
  let copy = {}
  try {
    copy = JSON.parse($('#st-iq-copy')?.textContent || '{}')
  } catch {}
  mountInquiry(form, { copy })
}

// case study before and after: the range input moves the line (pointer, touch and arrow keys alike)
for (const fig of $$('[data-cmp]')) {
  const range = $('.st-cmp-range', fig)
  if (!range) continue
  const word = ($('.st-cmp-before .st-cmp-tag', fig)?.textContent || 'before').toLowerCase()
  const set = () => {
    fig.style.setProperty('--x', `${range.value}%`)
    range.setAttribute('aria-valuetext', `${range.value}% ${word}`)
  }
  range.hidden = false
  fig.classList.add('on')
  range.addEventListener('input', set)
  set()
}
