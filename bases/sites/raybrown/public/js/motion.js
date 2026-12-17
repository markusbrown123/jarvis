// Scroll-driven motion, in the language of the Aurelle tower film:
//  - smoothstep easing everywhere (no linear moves)
//  - a slow push-in (+8%) on a held picture
//  - cuts hidden inside a warm light flash: quick rise, slower fade, a hard swap at the peak
//    (never a cross-dissolve: two sharp pictures on screen at once read as ghosting)
//  - no heavy blur to hide a cut, and no sudden jump in sharpness
// One rAF loop runs only while something is moving; everything is driven from scroll position.

export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
export const sm = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

let effects = [];
let running = false;
let vh = innerHeight, vw = innerWidth;
let io;

export function vp() { return { vw, vh }; }

function tick() {
  let busy = false;
  for (const e of effects) {
    if (!e.el.isConnected) continue;
    const r = e.el.getBoundingClientRect();
    if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) { if (!e.always) continue; }
    if (e.fn(r) === true) busy = true;
  }
  if (busy) requestAnimationFrame(tick); else running = false;
}
export function kick() { if (!running) { running = true; requestAnimationFrame(tick); } }
addEventListener('scroll', kick, { passive: true });
addEventListener('resize', () => { vh = innerHeight; vw = innerWidth; for (const e of effects) e.resize && e.resize(); kick(); });

export function reset() {
  effects = [];
  if (io) io.disconnect();
  io = new IntersectionObserver((ents) => {
    for (const en of ents) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); en.target.dispatchEvent(new Event('reveal')); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
}
reset();

export function add(el, fn, opts = {}) { const e = { el, fn, ...opts }; effects.push(e); kick(); return e; }

// reveal on entering the viewport (clip-path wipe, line rise, fade)
export function reveal(root) {
  root.querySelectorAll('.rv:not(.in), .fade:not(.in), .ln:not(.in), [data-reveal]:not(.in)').forEach((el) => {
    if (reduced) el.classList.add('in'); else io.observe(el);
  });
}

// progress of a pinned section: 0 when its top reaches the top of the screen, 1 when its end does
export function pinProgress(r) { return clamp(-r.top / Math.max(1, r.height - vh)); }

// a smoothed value that eases toward its target each frame; returns true while still moving
export function follower(k = 0.12) {
  const f = { v: null, step(target) { if (f.v === null) f.v = target; f.v = lerp(f.v, target, k); if (Math.abs(f.v - target) < 0.0004) { f.v = target; return false; } return true; } };
  return f;
}

// parallax: picture drifts inside its frame as the frame crosses the screen
export function parallax(root, amount = 0.08) {
  if (reduced) return;
  root.querySelectorAll('[data-par]').forEach((img) => {
    const frame = img.parentElement;
    add(frame, (r) => {
      const c = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2); // -1..1
      img.style.transform = `translate3d(0, ${(-c * amount * 100).toFixed(2)}%, 0)`;
    });
  });
}

// words of a statement light up as it scrolls through the middle of the screen
export function wordLight(el) {
  const words = el.textContent.trim().split(/\s+/);
  el.innerHTML = words.map((w) => `<span class="w">${w}</span> `).join('');
  const spans = [...el.querySelectorAll('.w')];
  if (reduced) { spans.forEach((s) => s.classList.add('lit')); return; }
  add(el, (r) => {
    const p = clamp((vh * 0.82 - r.top) / (r.height + vh * 0.35));
    const n = Math.round(p * spans.length * 1.04);
    spans.forEach((s, i) => s.classList.toggle('lit', i < n));
  });
}

// count up a number the first time it's seen
export function countUp(el) {
  const to = +el.dataset.count; const fmt = (v) => Math.round(v).toLocaleString('en-US');
  if (reduced) { el.textContent = fmt(to); return; }
  el.textContent = '0';
  el.addEventListener('reveal', () => {
    const t0 = performance.now(), dur = 1800;
    const step = (t) => { const p = sm((t - t0) / dur); el.textContent = fmt(to * p); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }, { once: true });
  io.observe(el);
}

// The reel: a pinned stage of N stills scrubbed by scroll.
// Each still is held for one segment with a slow push-in; between stills a warm flash
// rises fast, the picture is swapped at its peak, and the light falls away more slowly.
export function reel(section, { frames, glow, bar, onIndex, title }) {
  const N = frames.length;
  const f = follower(0.11);
  let last = -1;
  const letters = title ? [...title.querySelectorAll('span')] : [];
  const titleBox = title && title.parentElement;
  add(section, (r) => {
    const moving = f.step(pinProgress(r));
    const x = f.v * N;                      // 0..N
    const idx = Math.min(N - 1, Math.floor(x));
    const local = x - idx;
    // nearest cut (k = 1..N-1) and the flash around it
    const k = Math.round(x);
    let b = 0;
    if (k >= 1 && k <= N - 1) { const d = x - k; b = Math.exp(-((d / (d < 0 ? 0.055 : 0.11)) ** 2)); }
    frames.forEach((fr, i) => {
      if (i !== idx) { if (fr._on) { fr.classList.remove('on'); fr._on = false; } return; }
      if (!fr._on) { fr.classList.add('on'); fr._on = true; }
      const push = 1 + 0.08 * sm(local);       // the tower's slow push-in
      fr.style.transform = `scale(${push.toFixed(4)})`;
      fr.style.filter = b > 0.02 ? `brightness(${(1 + 0.18 * b).toFixed(3)})` : '';
    });
    glow.style.opacity = Math.min(0.85, b ** 1.4).toFixed(3);
    if (bar) bar.style.transform = `scaleX(${f.v.toFixed(4)})`;
    if (idx !== last) { last = idx; onIndex && onIndex(idx); }
    // the wordmark leaves letter by letter over the first stretch of the reel
    if (letters.length) {
      const q = sm(clamp(f.v * N / 0.9));
      letters.forEach((s, i) => {
        const o = clamp(q * 1.6 - i / letters.length * 0.6);
        s.style.transform = `translate3d(0, ${(-o * 60).toFixed(1)}px, 0)`;
        s.style.opacity = (1 - o).toFixed(3);
      });
      // the rest of the wordmark leaves as the first cut arrives, so the work stands alone after it
      titleBox.style.opacity = (1 - sm((x - 0.55) / 0.4)).toFixed(3);
    }
    return moving;
  }, { always: false });
}

// vertical scroll drives a horizontal track while the chapter is pinned
export function hTrack(chapter, track, bar) {
  const f = follower(0.13);
  let dist = 0;
  const size = () => {
    dist = Math.max(0, track.scrollWidth - vw);
    chapter.style.height = dist > 0 ? `${vh + dist}px` : '';
  };
  size();
  const e = add(chapter, (r) => {
    const moving = f.step(pinProgress(r));
    track.style.transform = `translate3d(${(-f.v * dist).toFixed(1)}px, 0, 0)`;
    if (bar) bar.style.transform = `scaleX(${f.v.toFixed(4)})`;
    return moving;
  });
  e.resize = size;
  // images arriving late change the width
  track.querySelectorAll('img').forEach((i) => i.addEventListener('load', size, { once: true }));
}

// pinned artist hero: push in and darken as you scroll past
export function heroPush(section, img, text) {
  const f = follower(0.12);
  add(section, (r) => {
    const moving = f.step(pinProgress(r));
    const p = sm(f.v);
    img.style.transform = `scale(${(1 + 0.08 * p).toFixed(4)})`;
    img.style.opacity = (1 - 0.55 * p).toFixed(3);
    if (text) text.style.transform = `translate3d(0, ${(-p * 22).toFixed(2)}vh, 0)`;
    return moving;
  });
}

// the warm cut between pages: rise fast, swap at the peak, fade slowly
export async function warmCut(veil, swap) {
  if (reduced) { await swap(); return; }
  veil.classList.remove('fade'); void veil.offsetWidth;
  veil.classList.add('rise');
  await new Promise((res) => setTimeout(res, 330));
  await swap();
  veil.classList.remove('rise'); veil.classList.add('fade');
  setTimeout(() => veil.classList.remove('fade'), 1000);
}
