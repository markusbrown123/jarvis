// Responsive navigation shared by the tower site and the studio template. The markup is each site's own; this only
// needs a button `[data-nav-toggle]` with aria-controls pointing at the menu. Below the site's breakpoint the menu is
// a panel: the button opens and closes it, Escape or a link click closes it and focus goes back to the button.
// Without scripts the links are still there (the CSS shows them as a wrapped row when the html has no `.js` class).

export function mountNav(root = document) {
  const btn = root.querySelector('[data-nav-toggle]')
  const menu = btn && document.getElementById(btn.getAttribute('aria-controls'))
  document.documentElement.classList.add('js')
  if (!btn || !menu) return
  const set = (open, focusBack = false) => {
    btn.setAttribute('aria-expanded', String(open))
    menu.dataset.open = String(open)
    document.documentElement.classList.toggle('nav-open', open)
    if (open) menu.querySelector('a, button')?.focus()
    else if (focusBack) btn.focus()
  }
  set(false)
  btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'))
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a')) set(false)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') set(false, true)
  })
  // leaving the small-screen layout closes the panel so it never sticks open on a wide window
  const mq = matchMedia(btn.dataset.navToggle || '(max-width: 900px)')
  mq.addEventListener?.('change', () => set(false))
}

/** The current page's link gets aria-current, so the active item is announced and styled. */
export function markCurrent(root = document, path = location.pathname) {
  const norm = (p) => p.replace(/index\.html$/, '').replace(/\/+$/, '/') || '/'
  for (const a of root.querySelectorAll('[data-nav] a[href]')) {
    const href = new URL(a.getAttribute('href'), location.href).pathname
    if (norm(href) === norm(path)) a.setAttribute('aria-current', 'page')
  }
}
