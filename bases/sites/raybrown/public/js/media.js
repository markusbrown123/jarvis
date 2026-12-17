// Pictures and films come straight from the agency's Lookbooks library by asset id.
// Sizes there: sm_ (~80px, placeholder), md_ (~300px), lg_ (~500–700px), gxxl_ (1440px tall).
// Films: lgclip_ (short silent loop), fullhd_ and hd_ (the full piece; older ones only have hd_).

const LOOKBOOKS = 'https://assets.lookbookspro.com/ray-brown-productions/';
// Where the pictures are served from. Lookbooks by default; after tools/mirror.py has copied
// everything, set <meta name="rb-media" content="/media/"> (or a CDN address) in index.html.
export const CDN = document.querySelector('meta[name="rb-media"]')?.content || LOOKBOOKS;
export const media = (u) => (u ? String(u).replace(LOOKBOOKS, CDN) : u);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function src(it, size = 'lg') {
  if (it.u) return size === 'lg' ? it.u : it.u.replace('/lg_', `/${size}_`);
  return `${CDN}${size}_${it.i}.${it.x || 'jpg'}`;
}
export function srcset(it) {
  const r = it.r || 1;
  const lgW = Math.round(r >= 1 ? 686 : 514 * r);
  return `${src(it, 'lg')} ${lgW}w, ${src(it, 'gxxl')} ${Math.round(1440 * r)}w`;
}
export function img(it, { sizes = '50vw', cls = '', par = false, eager = false, alt = '' } = {}) {
  return `<img class="${cls}" ${par ? 'data-par' : ''} src="${src(it, 'lg')}" srcset="${srcset(it)}" sizes="${sizes}" alt="${esc(alt || it.c || '')}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onerror="this.onerror=null;this.removeAttribute('srcset');this.src='${src(it, 'lg')}'">`;
}
export const clip = (it) => `${CDN}lgclip_${it.i}.mp4`;
export const films = (it) => [`${CDN}fullhd_${it.i}.mp4`, `${CDN}hd_${it.i}.mp4`, clip(it)];

// silent preview loops play only while on screen
const vio = new IntersectionObserver((ents) => {
  for (const en of ents) {
    const v = en.target;
    if (en.isIntersecting) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause();
  }
}, { rootMargin: '120px' });
export function loops(root) { root.querySelectorAll('video[data-src]').forEach((v) => vio.observe(v)); }
export const loop = (it) => `<video muted loop playsinline preload="none" data-src="${clip(it)}" poster="${src(it, 'lg')}"></video>`;

// ---------- justified rows: every row fills the width, pictures keep their shape ----------
export function justify(el, items, opts = {}) {
  let lastW = 0;
  const gap = innerWidth < 700 ? 6 : 10;
  el.style.setProperty('--gap', gap + 'px');
  const lay = () => {
    const W = el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) * 2;
    if (Math.abs(W - lastW) < 2) return; lastW = W;
    const target = innerWidth < 700 ? 210 : innerWidth < 1200 ? 320 : 400;
    let html = '', row = [], sum = 0;
    const flush = (last) => {
      let h = (W - gap * (row.length - 1)) / sum;
      if (last && h > target * 1.25) h = target;
      html += `<div class="j-row">` + row.map(({ it, n }, k) => {
        const w = Math.floor(h * it.r);
        const inner = it.v ? loop(it) + '<span class="play-badge" aria-hidden="true"></span>' : img(it, { sizes: `${Math.ceil(w)}px` });
        return `<a class="tile rv" href="#" data-n="${n}" style="width:${w}px;height:${Math.round(h)}px;--d:${(k * 0.07).toFixed(2)}s">${inner}${it.c ? `<span class="cap">${esc(it.c)}</span>` : ''}</a>`;
      }).join('') + `</div>`;
      row = []; sum = 0;
    };
    items.forEach((it, n) => {
      it.r = it.r || 1;
      row.push({ it, n }); sum += it.r;
      if ((W - gap * (row.length - 1)) / sum <= target) flush(false);
    });
    if (row.length) flush(true);
    el.innerHTML = html;
    el.dispatchEvent(new Event('laid'));
  };
  lay();
  new ResizeObserver(() => lay()).observe(el);
  el.addEventListener('click', (e) => {
    const a = e.target.closest('.tile'); if (!a) return;
    e.preventDefault(); opts.onOpen && opts.onOpen(+a.dataset.n, a);
  });
  // swap in another gallery without a new grid
  return { set(next, onOpen) { items = next; opts.onOpen = onOpen; lastW = 0; lay(); } };
}

// ---------- lightbox ----------
const lb = document.getElementById('lb');
let list = [], at = 0, who = '';
function show(i, from) {
  at = (i + list.length) % list.length;
  const it = list[at];
  const stage = lb.querySelector('.lb-stage');
  const old = stage.querySelector('.lb-media');
  let el;
  if (it.v || it.video) {
    el = document.createElement('video');
    el.controls = true; el.autoplay = true; el.playsInline = true;
    el.poster = media(it.img) || src(it, 'gxxl');
    const urls = it.video ? [media(it.video)] : films(it);
    el.innerHTML = urls.map((u) => `<source src="${u}" type="video/mp4">`).join('');
  } else {
    el = new Image();
    el.alt = it.c || who;
    el.src = media(it.img) || src(it, 'gxxl');
    el.onerror = () => { el.onerror = null; el.src = src(it, 'lg'); };
  }
  el.className = 'lb-media';
  if (old) old.replaceWith(el); else stage.append(el);
  lb.querySelector('.lb-count').textContent = `${String(at + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}`;
  lb.querySelector('.lb-cap').textContent = it.c || '';
  // fly the picture in from the tile it was opened from
  if (from && el.tagName === 'IMG' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const r = from.getBoundingClientRect();
    const go = () => {
      const t = el.getBoundingClientRect();
      if (!t.width) return;
      el.animate([
        { transform: `translate(${r.left - t.left}px, ${r.top - t.top}px) scale(${r.width / t.width}, ${r.height / t.height})`, transformOrigin: '0 0' },
        { transform: 'none', transformOrigin: '0 0' }], { duration: 750, easing: 'cubic-bezier(.16,1,.3,1)' });
    };
    // show the tile's already-loaded picture first so the flight never starts from a blank
    const tileImg = from.querySelector('img');
    if (tileImg && tileImg.complete) { const hi = el.src; el.src = tileImg.currentSrc || tileImg.src; requestAnimationFrame(go); const pre = new Image(); pre.onload = () => { el.src = hi; }; pre.src = hi; }
    else el.addEventListener('load', go, { once: true });
  }
  // warm the next picture
  const nx = list[(at + 1) % list.length]; if (nx && !nx.v && !nx.video) { const p = new Image(); p.src = media(nx.img) || src(nx, 'gxxl'); }
}
function close() {
  lb.classList.remove('open'); document.documentElement.style.overflow = '';
  const v = lb.querySelector('video'); if (v) v.pause();
  lb.querySelector('.lb-stage').innerHTML = '';
}
export function openLightbox(items, i, { name = '', from } = {}) {
  list = items; who = name;
  lb.querySelector('.lb-who').textContent = name;
  lb.classList.add('open'); document.documentElement.style.overflow = 'hidden';
  show(i, from);
  lb.querySelector('.lb-close').focus({ preventScroll: true });
}
lb.querySelector('.lb-close').onclick = close;
lb.querySelector('.prev').onclick = () => show(at - 1);
lb.querySelector('.next').onclick = () => show(at + 1);
lb.querySelector('.lb-prev').onclick = () => show(at - 1);
lb.querySelector('.lb-next').onclick = () => show(at + 1);
addEventListener('keydown', (e) => {
  if (!lb.classList.contains('open')) return;
  if (e.key === 'Escape') close();
  if (e.key === 'ArrowRight') show(at + 1);
  if (e.key === 'ArrowLeft') show(at - 1);
});
let sx = null;
lb.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
lb.addEventListener('touchend', (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1)); sx = null; });
export { close as closeLightbox };
