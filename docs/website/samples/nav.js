// Menu below 960 px: the header's own nav, behind one button. Escape, a link
// or a tap outside closes it, and focus returns to the button.
(() => {
  const hdr = document.querySelector('.hdr'); const nav = hdr && hdr.querySelector('nav')
  if (!nav) return
  nav.id = nav.id || 'site-nav'
  const btn = document.createElement('button')
  btn.type = 'button'; btn.className = 'menu-btn'; btn.setAttribute('aria-controls', nav.id); btn.setAttribute('aria-expanded', 'false')
  btn.innerHTML = '<span class="bars" aria-hidden="true"></span><span>Menu</span>'
  nav.before(btn)
  const set = (open, focusBtn) => { hdr.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); if (!open && focusBtn) btn.focus() }
  btn.addEventListener('click', () => { const open = !hdr.classList.contains('open'); set(open); if (open) nav.querySelector('a').focus() })
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) set(false) })
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && hdr.classList.contains('open')) set(false, true) })
  document.addEventListener('click', (e) => { if (hdr.classList.contains('open') && !hdr.contains(e.target)) set(false) })
  hdr.addEventListener('focusout', (e) => { if (hdr.classList.contains('open') && e.relatedTarget && !hdr.contains(e.relatedTarget)) set(false) })
  matchMedia('(min-width: 961px)').addEventListener('change', (m) => { if (m.matches) set(false) })
})()
