// Effects core: the one script every effect module leans on. No libraries.
// Rules (docs/web-design/EFFECTS_STANDARD.md):
//   ?fx=off, Save-Data or a failed script  → html.fx-off: every decorative layer hides
//   prefers-reduced-motion                → html.fx-still: each effect shows its static version
//   [data-fx-in]                          → gets .is-in once it is on screen (brush draws, glint runs)
//   [data-fx-scroll]                      → gets --p, 0 as it enters the viewport bottom, 1 as it leaves the top
// Effects only read --p; with JS off or motion reduced they rest at --p: .5 (set in core.css).
(() => {
  const root = document.documentElement
  const q = new URLSearchParams(location.search).get('fx')
  const saveData = navigator.connection && navigator.connection.saveData
  if (q === 'off' || (saveData && q !== 'on')) { root.classList.add('fx-off'); return }
  root.classList.add('fx-on')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const setStill = () => root.classList.toggle('fx-still', still.matches)
  setStill(); still.addEventListener('change', () => { setStill(); tick() })
  try {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -12% 0px' })
    document.querySelectorAll('[data-fx-in]').forEach((el) => io.observe(el))
  } catch { document.querySelectorAll('[data-fx-in]').forEach((el) => el.classList.add('is-in')) }

  const els = [...document.querySelectorAll('[data-fx-scroll]')]
  let raf = 0
  function tick() {
    raf = 0
    const vh = innerHeight
    for (const el of els) {
      if (still.matches) { el.style.removeProperty('--p'); continue }
      const r = el.getBoundingClientRect()
      if (r.bottom < -vh * 0.25 || r.top > vh * 1.25) continue // off screen: leave it alone
      el.style.setProperty('--p', Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height))).toFixed(4))
    }
  }
  if (els.length) {
    const ask = () => { if (!raf) raf = requestAnimationFrame(tick) }
    addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); tick()
  }
})()
