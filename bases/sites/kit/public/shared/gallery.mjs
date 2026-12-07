// A gallery lightbox shared by the tower site and the studio template. Markup: links `a[data-gallery="<set>"]` whose
// href is the large image and whose inner <img alt> is the caption. Without scripts each link simply opens the image.
// With scripts a <dialog> opens: arrows or buttons step through the set, Escape closes, focus returns to the link.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export function mountGallery(root = document, { close = 'Close', prev = 'Previous image', next = 'Next image' } = {}) {
  const links = [...root.querySelectorAll('a[data-gallery]')]
  if (!links.length || typeof HTMLDialogElement === 'undefined') return
  const dlg = document.createElement('dialog')
  dlg.className = 'gx'
  dlg.innerHTML = `<figure class="gx-fig"><img alt=""><figcaption></figcaption></figure>
<button type="button" class="gx-btn gx-prev" aria-label="${esc(prev)}">‹</button>
<button type="button" class="gx-btn gx-next" aria-label="${esc(next)}">›</button>
<button type="button" class="gx-btn gx-close" aria-label="${esc(close)}">×</button>
<p class="gx-count" aria-live="polite"></p>`
  document.body.append(dlg)
  const img = dlg.querySelector('img')
  const cap = dlg.querySelector('figcaption')
  const count = dlg.querySelector('.gx-count')
  let set = []
  let i = 0
  let opener = null
  const show = (k) => {
    i = (k + set.length) % set.length
    const a = set[i]
    const alt = a.querySelector('img')?.alt ?? ''
    img.src = a.href
    img.alt = alt
    cap.textContent = a.dataset.caption ?? alt
    count.textContent = `${i + 1} / ${set.length}`
    dlg.querySelectorAll('.gx-prev, .gx-next').forEach((b) => (b.hidden = set.length < 2))
  }
  for (const a of links) {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return
      e.preventDefault()
      opener = a
      set = links.filter((x) => x.dataset.gallery === a.dataset.gallery)
      show(set.indexOf(a))
      dlg.showModal()
    })
  }
  dlg.querySelector('.gx-prev').addEventListener('click', () => show(i - 1))
  dlg.querySelector('.gx-next').addEventListener('click', () => show(i + 1))
  dlg.querySelector('.gx-close').addEventListener('click', () => dlg.close())
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close()
  })
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(i - 1)
    if (e.key === 'ArrowRight') show(i + 1)
  })
  dlg.addEventListener('close', () => opener?.focus())
}
