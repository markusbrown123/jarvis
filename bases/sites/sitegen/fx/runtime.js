/* Automaton cinematic runtime. One small file, no libraries, no network. Everything is opt-in by data attribute;
   content is visible without it (the hidden state only exists under html.fx, which this file sets after it has
   initialised) and under prefers-reduced-motion everything shows and nothing loops.
     data-rv="up|left|mask|scale"  reveal when scrolled near    data-count="n"        count up once in view
     data-film                     pinned zoom-through film      data-iris             pinned circle reveal
     data-words                    words brighten as the paragraph scrolls in
     data-story                    sticky text/plate swap        data-line             scroll-drawn timeline line
     data-par="0.1"                parallax                      data-spot             pointer spotlight
     canvas[data-bg=aurora]        living gradient               canvas[data-fx=dust|embers|frost|drops|sparks]
     [data-pause]                  pauses the marquee            input[data-compare]   before/after slider */
(function () {
  'use strict'
  var D = document, R = D.documentElement
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  var saveData = !!(navigator.connection && navigator.connection.saveData)
  // ?fx=off (or Save-Data, unless ?fx=on): decorative layers hide and every effect takes its reduced-motion path;
  // the marquee pause and the before/after slider keep working
  var fxq = /[?&]fx=(on|off)\b/.exec(location.search), fxOff = fxq ? fxq[1] === 'off' : saveData
  if (fxOff) { reduce = true; R.classList.add('fx-off') }
  var vh = innerHeight, vw = innerWidth
  var cl = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x }
  var sm = function (x) { x = cl(x); return x * x * (3 - 2 * x) }
  var $$ = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)) }

  try {
    if (reduce) R.classList.add('still')
    R.classList.add('fx', 'fx-init')

    var reveals = $$('[data-rv]')
    var counts = $$('[data-count]')
    var scrubs = $$('[data-film],[data-iris]')
    var stories = $$('[data-story]')
    var words = $$('[data-words]')
    var lines = $$('[data-line]')
    var pars = reduce ? [] : $$('[data-par]')
    var bar = D.querySelector('.sp-bar')
    var ticking = false

    function setCount(el, v) { el.textContent = el.getAttribute('data-fmt') === 'dec' ? v.toFixed(1) : String(Math.round(v)) }
    function runCount(el) {
      var to = parseFloat(el.getAttribute('data-count')); if (isNaN(to)) return
      if (reduce) { setCount(el, to); return }
      var t0 = performance.now(), dur = 1100
      var tick = function (now) { var k = cl((now - t0) / dur); setCount(el, to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    }

    /* ---- the film: one progress number drives every layer ---- */
    function film(el, p) {
      var n = +el.getAttribute('data-beats') || 4
      var q = function (s) { return el.querySelector(s) }
      var near = q('.fl-near'), mid = q('.fl-mid'), far = q('.fl-far'), stars = q('.fl-stars'), flood = q('.fl-flood')
      var zt = cl((p - 0.5) / 0.4), zs = Math.exp(Math.log(70) * zt), drift = 1 + 0.1 * Math.min(p, 0.5) / 0.5
      if (near) near.style.transform = 'translate3d(0,' + (-Math.min(p, 0.5) * 26).toFixed(1) + 'px,0) scale(' + (drift * zs).toFixed(4) + ')'
      if (mid) { mid.style.transform = 'scale(' + (1 + zt * 3.2 + p * 0.08).toFixed(4) + ')'; mid.style.opacity = (1 - sm((zt - 0.55) / 0.35)).toFixed(3) }
      if (far) { far.style.transform = 'scale(' + (1 + zt * 1.1 + p * 0.05).toFixed(4) + ')'; far.style.opacity = (1 - sm((zt - 0.45) / 0.4)).toFixed(3) }
      if (stars) stars.style.transform = 'translate3d(0,' + (p * -40).toFixed(1) + 'px,0)'
      var f = sm((p - 0.74) / 0.12)
      if (flood) flood.style.opacity = f.toFixed(3)
      el.style.setProperty('--f', f.toFixed(3)); el.style.setProperty('--tf', sm((f - 0.42) / 0.12).toFixed(3)); el.style.setProperty('--p', p.toFixed(4))
      var bars = el.hasAttribute('data-letterbox') ? (11 - 6 * sm(p / 0.1)) * (1 - f) : 0
      el.style.setProperty('--bar', bars.toFixed(2))
      var seg = (0.62 - 0.01) / (n - 1), active = 0
      $$('.fl-beat', el).forEach(function (b, i) {
        var w0 = i === n - 1 ? 0.8 : 0.01 + i * seg, w1 = i === n - 1 ? 0.99 : 0.01 + (i + 1) * seg - 0.02
        var v = i === 0 ? 1 : sm((p - w0) / 0.05)
        var x = i < n - 1 ? sm((p - (w1 - 0.05)) / 0.05) : 0
        var vis = v * (1 - x)
        b.style.setProperty('--v', v.toFixed(3)); b.style.setProperty('--x', x.toFixed(3)); b.style.setProperty('--vis', vis > 0.001 ? '1' : '0')
        b.classList.toggle('on', vis > 0.001)
        if (p >= w0 - 0.01) active = i
      })
      var ch = q('.hud-ch .bn'), lab = q('.hud-ch span:not(.bn)'), rail = q('.hud-rail')
      if (ch) { ch.textContent = ('0' + (active + 1)).slice(-2) }
      if (lab) { var labs = el.getAttribute('data-labels').split('|'); lab.textContent = labs[active] || '' }
      var pc = q('.hud-pc'); if (pc) pc.textContent = ('00' + Math.round(p * 100)).slice(-3) + '%'
      if (rail) { var sp = rail.children; for (var j = 0; j < sp.length; j++) sp[j].style.setProperty('--t', cl((p - j / n) * n).toFixed(3)) }
    }
    function iris(el, p) {
      var k = sm((p - 0.08) / 0.8)
      el.style.setProperty('--ir', (k * 140).toFixed(1) + 'vmax')
      el.style.setProperty('--p', p.toFixed(4))
      el.style.setProperty('--ca', cl(1 - k * 2.4).toFixed(3))
      el.style.setProperty('--cb', cl((k - 0.42) / 0.25).toFixed(3))
      var a = el.querySelector('.ir-a'), b = el.querySelector('.ir-b')
      if (a) { a.style.setProperty('--dim', (1 - k * 0.5).toFixed(3)); a.classList.toggle('off', k > 0.82) }
      if (b) b.classList.toggle('off', k < 0.004)
    }

    function update() {
      ticking = false
      vh = innerHeight
      var y = scrollY, max = R.scrollHeight - vh
      if (bar) bar.style.setProperty('--sp', (max > 0 ? cl(y / max) : 0).toFixed(4))
      // reveals: anything on screen, or already scrolled past (a jump must never leave a gap)
      for (var i = reveals.length - 1; i >= 0; i--) {
        var r = reveals[i].getBoundingClientRect()
        if (r.top < vh * 0.94 || reduce) { reveals[i].classList.add('in'); reveals.splice(i, 1) }
      }
      for (var c = counts.length - 1; c >= 0; c--) {
        var rc = counts[c].getBoundingClientRect()
        if (rc.top < vh * 0.94) { runCount(counts[c]); counts.splice(c, 1) }
      }
      if (!reduce) {
        scrubs.forEach(function (el) {
          var run = el.getBoundingClientRect()
          if (run.bottom < -vh || run.top > vh * 2) return
          var span = el.offsetHeight - vh
          var p = span > 0 ? cl(-run.top / span) : 0
          if (el.hasAttribute('data-film')) film(el, p); else iris(el, p)
        })
        pars.forEach(function (el) {
          var r = el.getBoundingClientRect()
          if (r.bottom < -100 || r.top > vh + 100) return
          var k = parseFloat(el.getAttribute('data-par')) || 0.1
          el.style.transform = 'translate3d(0,' + (((r.top + r.height / 2 - vh / 2) * -k)).toFixed(1) + 'px,0)'
        })
      }
      stories.forEach(function (st) {
        var items = $$('[data-i]', st), best = 0, bd = 1e9
        items.forEach(function (it, i) { var r = it.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - vh * 0.5); if (d < bd) { bd = d; best = i } })
        if (st.getAttribute('data-active') !== String(best)) {
          st.setAttribute('data-active', best)
          $$('[data-plate]', st).forEach(function (pl, i) { pl.classList.toggle('on', i === best) })
          items.forEach(function (it, i) { it.classList.toggle('on', i === best) })
        }
      })
      words.forEach(function (sec) {
        var ws = $$('.w', sec), r = sec.getBoundingClientRect()
        var p = cl((vh * 0.9 - r.top) / (r.height + vh * 0.35)) * 1.25
        ws.forEach(function (w, i) { w.classList.toggle('lit', i < p * ws.length || r.bottom < vh * 0.5 || r.top < 0) })
      })
      lines.forEach(function (ln) {
        var r = ln.getBoundingClientRect()
        ln.style.setProperty('--p', cl((vh * 0.62 - r.top) / r.height).toFixed(3))
      })
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update) } }
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', function () { onScroll() })
    update()
    // first paint: no transitions for what is already on screen, then switch them on
    requestAnimationFrame(function () { requestAnimationFrame(function () { R.classList.remove('fx-init') }) })
    // a safety net: if anything is somehow still hidden a little after load, show it
    setTimeout(function () { if (!reveals.length) return; update() }, 1500)

    /* ---- pointer spotlight ---- */
    $$('[data-spot]').forEach(function (el) {
      el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px'); el.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px') })
    })
    /* ---- marquee pause (WCAG 2.2.2) ---- */
    $$('[data-pause]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.closest('.marq'); var on = m.classList.toggle('paused')
        b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = on ? 'Play' : 'Pause'
      })
    })
    /* ---- before / after ---- */
    $$('input[data-compare]').forEach(function (inp) {
      var box = inp.closest('.cmp')
      var set = function () { box.style.setProperty('--c', inp.value + '%') }
      inp.addEventListener('input', set); set()
    })

    /* ---- living gradient: soft drifting colour fields, low resolution, 24 fps, pauses off-screen ---- */
    function aurora(cv) {
      var ctx = cv.getContext('2d'); if (!ctx) { cv.classList.add('no-canvas'); return }
      var cols = (cv.getAttribute('data-c') || '#1b3a6b,#7a5a1e,#134a5c').split(',')
      var W = 0, H = 0, t0 = performance.now(), last = 0, raf = 0, vis = true
      function size() { W = cv.width = Math.max(64, Math.round(cv.clientWidth / 5)); H = cv.height = Math.max(48, Math.round(cv.clientHeight / 5)) }
      function draw(now) {
        var t = (now - t0) / 1000 * (reduce ? 0 : 1)
        ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = cols[0]; ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'lighter'
        for (var i = 1; i < cols.length + 2; i++) {
          var col = cols[(i % (cols.length - 1)) + 1] || cols[1]
          var x = W * (0.5 + 0.42 * Math.sin(t * 0.07 * i + i * 2.1)), y = H * (0.5 + 0.38 * Math.cos(t * 0.05 * i + i * 1.3)), r = Math.max(W, H) * (0.5 + 0.12 * Math.sin(t * 0.09 + i))
          var g = ctx.createRadialGradient(x, y, 0, x, y, r)
          g.addColorStop(0, col + '66'); g.addColorStop(1, col + '00')
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
        }
      }
      function loop(now) { raf = requestAnimationFrame(loop); if (now - last < 42) return; last = now; draw(now) }
      function run() { if (!raf && vis && !D.hidden && !reduce && !saveData) raf = requestAnimationFrame(loop) }
      function stop() { cancelAnimationFrame(raf); raf = 0 }
      size(); draw(t0 + 6000)
      addEventListener('resize', function () { size(); draw(performance.now()) })
      if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { vis = e[0].isIntersecting; vis ? run() : stop() }).observe(cv)
      D.addEventListener('visibilitychange', function () { D.hidden ? stop() : run() })
      run()
    }

    /* ---- ambient particles per trade ---- */
    var KINDS = {
      dust: { col: '255,236,200', n: 46, sp: function (W, H, i) { return { x: Math.random() * W, y: Math.random() * H, r: 0.5 + Math.random() * 1.6, vx: 3 + Math.random() * 6, vy: -1 - Math.random() * 3, ph: Math.random() * 6.28 } }, st: function (p, d, t, W, H) { p.x += p.vx * d + Math.sin(t * 0.3 + p.ph) * 4 * d; p.y += p.vy * d + Math.cos(t * 0.25 + p.ph) * 3 * d; if (p.x > W + 5) p.x = -5; if (p.y < -5) p.y = H + 5 }, dr: function (ctx, p, t, c) { ctx.fillStyle = 'rgba(' + c + ',' + (0.12 + 0.34 * (0.5 + 0.5 * Math.sin(t * 0.8 + p.ph))) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill() } },
      embers: { col: '255,120,30', n: 38, sp: function (W, H, i) { return { x: Math.random() * W, y: i ? Math.random() * H : H + 10, r: 0.6 + Math.random() * 1.8, vy: -(14 + Math.random() * 34), ph: Math.random() * 6.28 } }, st: function (p, d, t) { p.x += Math.sin(t * 0.9 + p.ph) * 14 * d; p.y += p.vy * d; return p.y < -10 }, dr: function (ctx, p, t, c, W, H) { var a = Math.max(0, p.y / H) * (0.55 + 0.45 * Math.sin(t * 9 + p.ph * 7)), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 5); g.addColorStop(0, 'rgba(' + c + ',' + a + ')'); g.addColorStop(1, 'rgba(' + c + ',0)'); ctx.fillStyle = g; ctx.fillRect(p.x - p.r * 5, p.y - p.r * 5, p.r * 10, p.r * 10) } },
      frost: { col: '200,225,255', n: 54, sp: function (W, H, i) { return { x: Math.random() * W, y: i ? Math.random() * H : -8, r: 0.8 + Math.random() * 2, vy: 12 + Math.random() * 30, ph: Math.random() * 6.28 } }, st: function (p, d, t, W, H) { p.y += p.vy * d; p.x += Math.sin(t * 0.6 + p.ph) * 10 * d; return p.y > H + 8 }, dr: function (ctx, p, t, c) { ctx.fillStyle = 'rgba(' + c + ',' + (0.25 + p.r * 0.15) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill() } },
      drops: { col: '150,225,235', n: 26, sp: function (W, H, i) { return { x: Math.random() * W, y: i ? Math.random() * H : -20, l: 10 + Math.random() * 18, vy: 160 + Math.random() * 140, ph: 0 } }, st: function (p, d, t, W, H) { p.y += p.vy * d; return p.y > H + 30 }, dr: function (ctx, p, t, c) { ctx.strokeStyle = 'rgba(' + c + ',.22)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 1, p.y - p.l); ctx.stroke() } },
      sparks: { col: '215,255,31', n: 14, sp: function (W, H, i) { return { x: Math.random() * W, y: Math.random() * H, life: Math.random() * 3, dur: 0.5 + Math.random() * 0.8, a: Math.random() * 6.28, len: 12 + Math.random() * 26 } }, st: function (p, d) { p.life += d; return p.life > p.dur + 2.2 }, dr: function (ctx, p, t, c) { if (p.life > p.dur) return; var k = 1 - p.life / p.dur; ctx.strokeStyle = 'rgba(' + c + ',' + (0.7 * k) + ')'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(p.a) * p.len * (1 - k), p.y + Math.sin(p.a) * p.len * (1 - k)); ctx.stroke() } },
    }
    function particles(cv) {
      var kind = KINDS[cv.getAttribute('data-fx')]; if (!kind || reduce || saveData) return
      var ctx = cv.getContext('2d'), W = 0, H = 0, ps = [], raf = 0, vis = true, last = 0
      function size() { var d = Math.min(devicePixelRatio || 1, 1.5); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0) }
      function seed() { var n = vw < 700 ? Math.ceil(kind.n / 2) : kind.n; ps = []; for (var i = 0; i < n; i++) ps.push(kind.sp(W, H, 1)) }
      function frame(now) { raf = requestAnimationFrame(frame); var d = Math.min((now - last) / 1000, 0.05), t = now / 1000; last = now; ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter'; for (var i = 0; i < ps.length; i++) { if (kind.st(ps[i], d, t, W, H)) ps[i] = kind.sp(W, H, 0); kind.dr(ctx, ps[i], t, kind.col, W, H) } }
      function run() { if (!raf && vis && !D.hidden) { last = performance.now(); raf = requestAnimationFrame(frame) } }
      function stop() { cancelAnimationFrame(raf); raf = 0 }
      size(); seed(); addEventListener('resize', function () { size(); seed() })
      if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { vis = e[0].isIntersecting; vis ? run() : stop() }).observe(cv)
      D.addEventListener('visibilitychange', function () { D.hidden ? stop() : run() })
      run()
    }
    $$('canvas[data-bg=aurora]').forEach(aurora)
    $$('canvas[data-fx]').forEach(particles)
  } catch (err) {
    // Any failure leaves the page exactly as the no-JS page: fully visible, nothing pinned.
    R.classList.remove('fx', 'fx-init')
    if (window.console) console.warn('cinematic runtime off:', err)
  }
})()
