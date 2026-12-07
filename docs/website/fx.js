// Automaton site effects. No libraries. Every effect reads one scroll number;
// if anything throws, the page drops back to its plain (fully visible) layout.
(() => {
  const root = document.documentElement
  if (!root.classList.contains('fx')) return
  const still = root.classList.contains('still')
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
  const $$ = (s, el = document) => [...el.querySelectorAll(s)]
  const desktop = () => matchMedia('(min-width: 961px)').matches

  try {
    /* ---- Preloader: once per visit, at most ~1.6 s ---- */
    const loader = document.querySelector('.loader')
    const finish = () => {
      root.classList.add('ready')
      if (!loader || !root.classList.contains('loading')) return
      loader.classList.add('out')
      setTimeout(() => root.classList.remove('loading'), 900)
    }
    if (loader && root.classList.contains('loading')) {
      const count = loader.querySelector('.count')
      const t0 = performance.now()
      const tick = (t) => {
        const k = clamp((t - t0) / 1300)
        count.textContent = String(Math.round(k * 100)).padStart(3, '0')
        if (k < 1) requestAnimationFrame(tick); else { sessionStorage.setItem('am-seen', '1'); finish() }
      }
      requestAnimationFrame(tick)
    } else requestAnimationFrame(() => requestAnimationFrame(finish))

    /* ---- Split helpers ---- */
    $$('[data-chars]').forEach((el) => {
      const txt = el.textContent.trim()
      el.setAttribute('aria-label', txt)
      el.innerHTML = [...txt].map((c, i) => `<span class="ch" aria-hidden="true" style="--i:${i}"><span>${c}</span></span>`).join('')
    })
    $$('[data-words]').forEach((el) => {
      const walk = (node) => {
        ;[...node.childNodes].forEach((n) => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment()
            n.textContent.split(/(\s+)/).forEach((w) => {
              if (!w) return
              if (/^\s+$/.test(w)) frag.append(w)
              else { const s = document.createElement('span'); s.className = 'w'; s.textContent = w; frag.append(s) }
            })
            n.replaceWith(frag)
          } else if (n.nodeType === 1) walk(n)
        })
      }
      walk(el)
    })
    $$('.lines .ln > span').forEach((s, i, all) => {
      const parent = s.closest('.lines'); const idx = $$('.ln > span', parent).indexOf(s)
      s.style.setProperty('--i', idx)
    })

    /* ---- Reveal on view ---- */
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -8% 0px' })
    $$('[data-rv], .lines').forEach((el) => io.observe(el))

    /* ---- Header: solid after the hero, hides going down ---- */
    const hdr = document.querySelector('.hdr')
    const bar = document.querySelector('.progress')
    let lastY = scrollY

    /* ---- Scroll-driven parts ---- */
    const hero = document.querySelector('.hero-run')
    const words = $$('[data-words]')
    const pk = document.querySelector('.pk-run')
    const pkPanes = pk ? $$('.pk-pane', pk) : []
    const pkImgs = pk ? $$('.pk-img', pk) : []
    const pkBtns = pk ? $$('.pk-rail button', pk) : []
    const hz = document.querySelector('.hz-run')
    const hzTrack = hz && hz.querySelector('.hz-track')
    const film = document.querySelector('.cs-film')
    const pars = $$('.par img')
    const cta = document.querySelector('.cta-big > video, .cta-big > img')

    const sizeHz = () => {
      if (!hz) return
      if (!desktop() || still) { hz.style.height = ''; return }
      const extra = hzTrack.scrollWidth - innerWidth
      hz.style.height = `${innerHeight + Math.max(0, extra)}px`
    }
    sizeHz(); addEventListener('resize', sizeHz)

    const prog = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / (el.offsetHeight - innerHeight || 1)) }
    let step = -1
    const setStep = (i) => {
      if (i === step) return
      step = i
      pkPanes.forEach((p, k) => p.classList.toggle('on', k === i))
      pkImgs.forEach((p, k) => { p.classList.toggle('on', k === i); p.classList.toggle('past', k < i) })
      pkBtns.forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-current', k === i ? 'step' : 'false') })
      pkImgs.forEach((p, k) => { const v = p.querySelector('video'); if (v) k === i ? v.play().catch(() => {}) : v.pause() })
    }
    pkBtns.forEach((b, k) => b.addEventListener('click', () => {
      const top = pk.getBoundingClientRect().top + scrollY + (pk.offsetHeight - innerHeight) * ((k + .5) / pkPanes.length)
      scrollTo({ top, behavior: still ? 'auto' : 'smooth' })
    }))

    const frame = () => {
      const y = scrollY
      const max = document.documentElement.scrollHeight - innerHeight
      bar && bar.style.setProperty('--sp', clamp(y / (max || 1)).toFixed(4))
      if (hdr) {
        hdr.classList.toggle('solid', y > (hero ? innerHeight * .6 : 30))
        hdr.classList.toggle('hide', y > lastY && y > innerHeight * 1.2)
        lastY = y
      }
      if (still) return
      if (hero) hero.style.setProperty('--hp', prog(hero).toFixed(4))
      words.forEach((el) => {
        const r = el.getBoundingClientRect()
        const k = clamp((innerHeight * .85 - r.top) / (r.height + innerHeight * .35))
        const ws = el.querySelectorAll('.w'); const n = Math.round(k * ws.length)
        ws.forEach((w, i) => w.classList.toggle('on', i < n))
      })
      if (pk && desktop()) {
        const p = prog(pk)
        pk.style.setProperty('--pp', p.toFixed(4))
        setStep(Math.min(pkPanes.length - 1, Math.floor(p * pkPanes.length * .999)))
      }
      if (hz && desktop()) {
        const p = prog(hz)
        hz.style.setProperty('--hx', `${-p * Math.max(0, hzTrack.scrollWidth - innerWidth)}px`)
      }
      if (film && desktop()) film.style.setProperty('--fp', clamp(prog(film) * 1.6).toFixed(4))
      pars.forEach((img) => {
        const r = img.parentElement.getBoundingClientRect()
        const k = (r.top + r.height / 2 - innerHeight / 2) / innerHeight
        img.style.setProperty('--py', `${(k * -50).toFixed(1)}px`)
      })
      if (cta) { const r = cta.parentElement.getBoundingClientRect(); cta.style.setProperty('--cy2', `${(r.top / innerHeight * 50).toFixed(1)}px`) }
    }
    let queued = false
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; frame() }) } }, { passive: true })
    addEventListener('resize', frame)
    frame()
    if (pk && (!desktop() || still)) setStep(0)

    /* ---- Cursor label over work and the film ---- */
    const cur = document.querySelector('.cursor')
    if (cur && matchMedia('(hover: hover)').matches) {
      addEventListener('pointermove', (e) => { cur.style.setProperty('--cx', `${e.clientX}px`); cur.style.setProperty('--cy', `${e.clientY}px`) }, { passive: true })
      $$('[data-cursor]').forEach((el) => {
        el.addEventListener('pointerenter', () => { cur.textContent = el.dataset.cursor; cur.classList.add('on') })
        el.addEventListener('pointerleave', () => cur.classList.remove('on'))
      })
    }

    /* ---- Work cards: video previews play on hover ---- */
    $$('.wk video[data-hover]').forEach((v) => {
      const card = v.closest('.wk')
      card.addEventListener('pointerenter', () => v.play().catch(() => {}))
      card.addEventListener('pointerleave', () => v.pause())
    })

    /* ---- Project index: image follows the pointer ---- */
    const follow = document.querySelector('.follow')
    if (follow) {
      const imgs = $$('img', follow)
      let fx = 0, fy = 0, tx = 0, ty = 0
      addEventListener('pointermove', (e) => { tx = e.clientX + 24; ty = e.clientY - 120 }, { passive: true })
      const loop = () => { fx += (tx - fx) * .14; fy += (ty - fy) * .14; follow.style.setProperty('--fx', `${fx}px`); follow.style.setProperty('--fy', `${fy}px`); requestAnimationFrame(loop) }
      loop()
      $$('.plist a').forEach((a) => {
        a.addEventListener('pointerenter', () => { imgs.forEach((im) => im.classList.toggle('on', im.dataset.k === a.dataset.k)); follow.classList.add('on') })
        a.addEventListener('pointerleave', () => follow.classList.remove('on'))
      })
    }

    /* ---- Project index filters ---- */
    $$('.filters .chip').forEach((c) => c.addEventListener('click', () => {
      $$('.filters .chip').forEach((o) => o.setAttribute('aria-pressed', String(o === c)))
      $$('.plist li').forEach((li) => { li.hidden = c.dataset.f !== 'all' && !li.dataset.f.includes(c.dataset.f) })
    }))

    /* ---- Case-study film: play with sound off, controls on ---- */
    const playBtn = document.querySelector('.cs-film .play')
    if (playBtn) playBtn.addEventListener('click', () => {
      const v = film.querySelector('video'); v.controls = true; v.loop = false; v.currentTime = 0; v.play(); film.classList.add('playing')
    })

    /* ---- Magnetic buttons ---- */
    if (matchMedia('(hover: hover)').matches && !still) $$('.mag').forEach((b) => {
      b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .25}px, ${(e.clientY - r.top - r.height / 2) * .35}px)` })
      b.addEventListener('pointerleave', () => { b.style.transform = '' })
    })
  } catch (err) {
    console.error(err)
    root.classList.remove('fx', 'loading')
  }
})()
