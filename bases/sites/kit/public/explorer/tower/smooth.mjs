// Inertial wheel scrolling in the Lenis style, with no library and no network. It only steers the mouse wheel;
// keyboard, scrollbar, touch, anchors, find-in-page and any inner scroller (the chat panel, a wide table) stay native.
// Not started for touch screens or for visitors who ask for reduced motion, and without JS the page just scrolls.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export function startSmooth({ ease = 0.1, offset = 72 } = {}) {
  const root = document.documentElement
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover) and (pointer: fine)').matches) return null
  let target = scrollY
  let cur = scrollY
  let raf = 0
  let last = 0
  const max = () => Math.max(0, root.scrollHeight - innerHeight)

  const step = (t) => {
    raf = 0
    const dt = Math.min(50, last ? t - last : 16.7)
    last = t
    cur += (target - cur) * (1 - Math.pow(1 - ease, dt / 16.7))
    if (Math.abs(target - cur) < 0.35) cur = target
    scrollTo(0, cur)
    if (cur !== target) raf = requestAnimationFrame(step)
    else last = 0
  }
  const go = (y) => {
    target = clamp(y, 0, max())
    if (!raf) raf = requestAnimationFrame(step)
  }
  const innerScrolls = (path, dy) => {
    for (const el of path) {
      if (!(el instanceof Element) || el === root || el === document.body) continue
      const o = getComputedStyle(el).overflowY
      if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
        if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true
      }
    }
    return false
  }

  const onWheel = (e) => {
    if (e.ctrlKey || e.metaKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    if (innerScrolls(e.composedPath(), e.deltaY)) return
    e.preventDefault()
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY
    go((raf ? target : scrollY) + dy)
  }
  const onScroll = () => {
    if (Math.abs(scrollY - cur) < 1.5) return
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    last = 0
    target = cur = scrollY
  }
  const onClick = (e) => {
    const a = e.target.closest?.('a[href^="#"]')
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return
    const id = decodeURIComponent(a.getAttribute('href').slice(1))
    if (!id || id === 'top') return id === 'top' ? (e.preventDefault(), go(0)) : undefined
    const el = document.getElementById(id)
    if (!el) return
    e.preventDefault()
    go(el.getBoundingClientRect().top + scrollY - (id === 'main' ? 0 : offset))
    history.pushState(null, '', `#${id}`)
  }

  root.classList.add('lenis')
  addEventListener('wheel', onWheel, { passive: false })
  addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('click', onClick)
  return {
    go,
    stop() {
      root.classList.remove('lenis')
      removeEventListener('wheel', onWheel)
      removeEventListener('scroll', onScroll)
      document.removeEventListener('click', onClick)
      if (raf) cancelAnimationFrame(raf)
    },
  }
}
