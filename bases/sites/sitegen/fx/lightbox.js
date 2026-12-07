/* Photo lightbox for the premium sites: upgrades real <img> photos in .work sections and .photos lists to a native
   <dialog> viewer (Esc, arrows, swipe, backdrop click, focus returns). No dependencies. With no JS, or no <dialog>,
   the photos simply stay where they are. Drawn stand-ins (svg plates) and the before/after slider (.cmp) are never touched. */
(function () {
  var D = document
  if (typeof HTMLDialogElement !== 'function') return
  var groups = Array.prototype.slice.call(D.querySelectorAll('.work, .photos')).map(function (g) {
    return Array.prototype.slice.call(g.querySelectorAll('img')).filter(function (i) { return i.getAttribute('src') && !i.closest('[aria-hidden="true"], .cmp') })
  }).filter(function (g) { return g.length })
  if (!groups.length) return

  var dlg = D.createElement('dialog')
  dlg.className = 'lb'
  dlg.setAttribute('aria-label', 'Photo viewer')
  dlg.innerHTML = '<figure class="lb-f"><img class="lb-i" alt=""><figcaption class="lb-c"></figcaption></figure>' +
    '<button type="button" class="lb-b lb-x" aria-label="Close photo viewer">&times;</button>' +
    '<button type="button" class="lb-b lb-p" aria-label="Previous photo">&#8249;</button>' +
    '<button type="button" class="lb-b lb-n" aria-label="Next photo">&#8250;</button>' +
    '<p class="lb-k" aria-live="polite"></p>'
  D.body.appendChild(dlg)
  var big = dlg.querySelector('.lb-i'), cap = dlg.querySelector('.lb-c'), count = dlg.querySelector('.lb-k')
  var set = [], at = 0

  function show(i) {
    at = (i + set.length) % set.length
    var s = set[at]
    big.src = s.getAttribute('data-full') || s.currentSrc || s.src
    big.alt = s.alt || ''
    cap.textContent = s.alt || ''
    count.textContent = set.length > 1 ? (at + 1) + ' / ' + set.length : ''
    dlg.classList.toggle('one', set.length < 2)
    var nx = set[(at + 1) % set.length]; if (nx) new Image().src = nx.getAttribute('data-full') || nx.src
  }
  function open(g, i) { set = g; show(i); if (!dlg.open) dlg.showModal() }

  groups.forEach(function (g) {
    g.forEach(function (img, i) {
      var t = img.closest('figure') || img
      t.classList.add('lb-t')
      t.setAttribute('role', 'button')
      t.setAttribute('tabindex', '0')
      t.setAttribute('aria-haspopup', 'dialog')
      t.setAttribute('aria-label', 'Open photo' + (img.alt ? ': ' + img.alt : ''))
      t.addEventListener('click', function (e) { e.preventDefault(); open(g, i) })
      t.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(g, i) } })
    })
  })

  dlg.querySelector('.lb-x').addEventListener('click', function () { dlg.close() })
  dlg.querySelector('.lb-p').addEventListener('click', function () { show(at - 1) })
  dlg.querySelector('.lb-n').addEventListener('click', function () { show(at + 1) })
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.className === 'lb-f') dlg.close() })
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1) }
  })
  var x0 = null
  dlg.addEventListener('pointerdown', function (e) { x0 = e.pointerType === 'touch' ? e.clientX : null })
  dlg.addEventListener('pointerup', function (e) {
    if (x0 === null) return
    var dx = e.clientX - x0; x0 = null
    if (Math.abs(dx) > 48) show(at + (dx < 0 ? 1 : -1))
  })
})()
