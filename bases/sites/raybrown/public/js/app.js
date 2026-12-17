import * as M from './motion.js';
import { esc, img, src, loop, loops, justify, openLightbox, closeLightbox, media } from './media.js';

const app = document.getElementById('app');
const veil = document.querySelector('.veil');
const DIVISIONS = { stylists: 'Stylists', hair: 'Hair', makeup: 'Makeup', 'hair-makeup': 'Hair & Makeup', 'set-designers-props': 'Set Designers / Props', manicurists: 'Manicurists' };
const SECTION_LINE = {
  'film-photography': 'Photographers and directors, stills and motion.',
  'ai-cgi': 'Computer-generated and AI-built imagery.',
  dps: 'Directors of photography.',
  'styling-beauty': 'Stylists, hair, makeup, set design and nails.',
};

let site;
const cache = new Map();
const json = (u) => { if (!cache.has(u)) cache.set(u, fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); })); return cache.get(u); };
const pad = (n) => String(n).padStart(2, '0');
const lines = (s) => s.split('\n').map((l, i) => `<span class="ln" style="--d:${(i * 0.08).toFixed(2)}s"><span>${l}</span></span>`).join('');
const setTitle = (t) => { document.title = t ? `${t} — Ray Brown Represents` : 'Ray Brown Represents'; };

// ---------- shared pieces ----------
function footer() {
  const c = site.company;
  return `<footer class="ftr">
    <a class="ftr-big" href="/company" data-link>Let's make <em>something</em>.</a>
    <div class="ftr-cols">
      ${c.offices.map((o) => `<div><span class="eyebrow">${esc(o.city)}</span><p>${o.lines.map(esc).join('<br>')}<br><a href="tel:${o.tel}">${esc(o.phone)}</a></p></div>`).join('')}
      <div><span class="eyebrow">Talk to us</span><p><a href="mailto:ray@raybrownpro.com">ray@raybrownpro.com</a><br><a href="mailto:shannon@raybrownpro.com">shannon@raybrownpro.com</a></p></div>
      <div><span class="eyebrow">Follow</span><p><a href="${c.instagram}" target="_blank" rel="noopener">Instagram</a><br><a href="${c.freshfilm}" target="_blank" rel="noopener">Fresh Film, London</a></p></div>
    </div>
    <div class="ftr-base"><span>© ${new Date().getFullYear()} Ray Brown Productions</span><span>New York · London · Est. 1994</span></div>
  </footer>`;
}
function card(sec, a, i) {
  return `<a class="card fade" style="--d:${(Math.min(i, 5) * 0.06).toFixed(2)}s" href="/${sec.slug}/${a.path}" data-link>
    <div class="frame">${a.cover.v ? loop(a.cover) : img(a.cover, { sizes: '400px', alt: a.name })}</div>
    <div class="card-name"><span class="h3">${esc(a.name)}</span><span class="eyebrow">${pad(i + 1)}</span></div>
  </a>`;
}
function newsCard(n, i) {
  const m = n.media[0] || {};
  const pic = m.img ? `<img src="${esc(media(m.img))}" alt="${esc(n.title)}" loading="lazy" decoding="async">` : '';
  return `<a class="post-card fade" style="--d:${((i % 4) * 0.07).toFixed(2)}s" href="/news/${n.slug}" data-link>
    <div class="frame">${pic}${m.video ? '<span class="play-badge"></span>' : ''}</div>
    <div class="who eyebrow">${esc(n.artist)} · ${esc(n.date)}</div>
    <div class="h3">${esc(n.title)}</div>
  </a>`;
}
function after(root) {
  M.reveal(root); M.parallax(root); loops(root);
  root.querySelectorAll('[data-words]').forEach(M.wordLight);
  root.querySelectorAll('[data-count]').forEach(M.countUp);
}

// ---------- home ----------
function home() {
  setTitle('');
  const all = site.sections.flatMap((s) => s.artists.map((a) => ({ s, a })));
  // the reel: wide stills from the agency's own front-page selection, one per artist
  const used = new Set(); const reelItems = [];
  for (const it of site.home) {
    const who = (it.c || '').split(' · ').pop();
    if (it.v || it.r < 1.2 || used.has(who)) continue;
    used.add(who); reelItems.push(it);
    if (reelItems.length === 7) break;
  }
  const word = 'ray brown'.split('').map((ch) => `<span>${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
  const t = site.totals;
  const feed = site.home.filter((it) => !reelItems.includes(it)).slice(0, 12);
  app.innerHTML = `<div class="page">
  <section class="reel" aria-label="Selected work">
    <div class="reel-stage">
      ${reelItems.map((it, i) => `<div class="reel-frame${i === 0 ? ' on' : ''}"><img src="${src(it, 'gxxl')}" alt="${esc(it.c || '')}" ${i < 2 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onerror="this.onerror=null;this.src='${src(it, 'lg')}'"></div>`).join('')}
      <div class="reel-shade"></div>
      <div class="reel-glow"></div>
      <div class="reel-title"><span class="eyebrow">Creative talent representation · New York · London</span><h1 class="display">${word}<br><em>represents</em></h1></div>
      <span class="scroll-cue">Scroll</span>
      <div class="reel-meta"><div class="reel-cap"></div><span class="reel-count num"></span></div>
      <div class="reel-bar"></div>
    </div>
  </section>

  <section class="statement">
    <span class="eyebrow fade">The agency · Since 1994</span>
    <p class="lede" data-words style="margin-top:34px">Ray Brown Represents is an international agency for photographers, directors, CGI artists, creative directors, stylists and hair &amp; makeup artists. Together with our artists we make inclusive, award-winning work for the world's leading brands.</p>
    <div class="stats">
      <div class="fade"><b class="num">1994</b><span class="eyebrow">Founded</span></div>
      <div class="fade" style="--d:.08s"><b class="num" data-count="${t.artists}">${t.artists}</b><span class="eyebrow">Artists</span></div>
      <div class="fade" style="--d:.16s"><b class="num" data-count="${t.images + t.videos}">${(t.images + t.videos).toLocaleString('en-US')}</b><span class="eyebrow">Pictures &amp; films</span></div>
      <div class="fade" style="--d:.24s"><b>NY · LDN</b><span class="eyebrow">Two offices</span></div>
    </div>
  </section>

  ${site.sections.filter((s) => s.artists.length).map((s, si) => `
  <section class="chapter" data-chapter>
    <div class="chapter-pin">
      <div class="chapter-head">
        <h2 class="h2"><span class="eyebrow" style="display:block;margin-bottom:16px">${pad(si + 1)} — ${s.artists.length} artist${s.artists.length > 1 ? 's' : ''}</span><a href="/${s.slug}" data-link>${esc(s.name)}</a></h2>
        <a class="link-arrow" href="/${s.slug}" data-link>All ${esc(s.name)}</a>
      </div>
      <div class="track">${s.artists.map((a, i) => card(s, a, i)).join('')}</div>
      <div class="track-progress"><i></i></div>
    </div>
  </section>`).join('')}

  <section class="section">
    <div class="section-head"><h2 class="h1">${lines('This just\n<em>in</em>')}</h2><a class="link-arrow" href="/news" data-link>All news</a></div>
    <div class="ed-grid">
      ${feed.map((it, i) => `<a class="ed" href="${esc(it.h || '/news')}" data-link style="--ar:${it.r >= 1 ? '3/2' : '4/5'}">
        <div class="frame rv" style="--d:${((i % 2) * 0.1).toFixed(2)}s">${it.v ? loop(it) : img(it, { sizes: '50vw', par: true })}</div>
        <div class="ed-cap fade"><span class="h3">${esc((it.c || '').split(' · ').pop())}</span><span class="eyebrow">${esc((it.c || '').split(' · ').slice(0, -1).join(' · '))}</span></div>
      </a>`).join('')}
    </div>
  </section>

  <section class="section" style="padding-top:0">
    <div class="section-head"><h2 class="h2">Latest</h2><a class="link-arrow" href="/news" data-link>${site.latest.length ? 'Everything since 2010' : ''}</a></div>
    <div class="news-list" style="padding:0">${site.latest.slice(0, 8).map(newsCard).join('')}</div>
  </section>
  ${footer()}
  </div>`;

  const stage = app.querySelector('.reel');
  const cap = app.querySelector('.reel-cap'), count = app.querySelector('.reel-count');
  M.reel(stage, {
    frames: [...app.querySelectorAll('.reel-frame')],
    glow: app.querySelector('.reel-glow'),
    bar: app.querySelector('.reel-bar'),
    title: app.querySelector('.reel-title .display'),
    onIndex: (i) => {
      const it = reelItems[i]; const parts = (it.c || '').split(' · ');
      cap.innerHTML = `<span class="eyebrow">${esc(parts.slice(0, -1).join(' · '))}</span><a href="${esc(it.h || '/')}" data-link>${esc(parts.pop() || '')}</a>`;
      cap.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' });
      count.textContent = `${pad(i + 1)} / ${pad(reelItems.length)}`;
    },
  });
  const flat = M.reduced || innerWidth < 760;
  app.querySelectorAll('[data-chapter]').forEach((ch) => {
    if (flat) ch.classList.add('flat');
    else M.hTrack(ch, ch.querySelector('.track'), ch.querySelector('.track-progress i'));
  });
  after(app);
}

// ---------- roster (one discipline) ----------
function roster(sec, division) {
  setTitle(sec.name);
  const divs = [...new Set(sec.artists.map((a) => a.division).filter(Boolean))];
  const list = sec.artists.filter((a) => !division || a.division === division);
  app.innerHTML = `<div class="page">
    <header class="hero-plain">
      <span class="eyebrow fade">${pad(site.sections.indexOf(sec) + 1)} — ${list.length} artist${list.length > 1 ? 's' : ''}</span>
      <h1 class="display">${lines(esc(sec.name).replace('&amp;', '<em>&amp;</em>'))}</h1>
      <p class="muted fade" style="margin-top:28px;max-width:44ch;--d:.2s">${esc(SECTION_LINE[sec.slug] || '')}</p>
      ${divs.length ? `<div class="filters fade" style="--d:.3s"><a class="chip${division ? '' : ' on'}" href="/${sec.slug}" data-link data-soft>All</a>${divs.map((d) => `<a class="chip${d === division ? ' on' : ''}" href="/${sec.slug}?d=${d}" data-link data-soft>${esc(DIVISIONS[d] || d)}</a>`).join('')}</div>` : ''}
    </header>
    <ul class="roster">${list.map((a, i) => `<li class="fade" style="--d:${(Math.min(i, 8) * 0.04).toFixed(2)}s"><a href="/${sec.slug}/${a.path}" data-link data-key="${a.key}">
      <span class="idx num">${pad(i + 1)}</span>
      <span class="thumb frame">${img(a.cover, { sizes: '64px', alt: '' })}</span>
      <span class="nm">${esc(a.name)}</span>
      <span class="meta">${esc([a.division && DIVISIONS[a.division], ...a.galleries.slice(0, 4).map((g) => g.name)].filter(Boolean).join(' · '))}</span>
    </a></li>`).join('')}</ul>
    ${footer()}
  </div>`;
  peek(app.querySelector('.roster'), sec);
  after(app);
}

// a picture that follows the cursor over the roster and cycles the artist's stills
function peek(ul, sec) {
  if (matchMedia('(hover: none)').matches) return;
  const box = document.createElement('div'); box.className = 'peek'; app.append(box);
  let tx = 0, ty = 0, x = 0, y = 0, timer, raf;
  const move = () => { x += (tx - x) * 0.14; y += (ty - y) * 0.14; box.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`; raf = requestAnimationFrame(move); };
  ul.addEventListener('mousemove', (e) => { tx = e.clientX; ty = e.clientY; });
  ul.addEventListener('mouseover', (e) => {
    const a = e.target.closest('a[data-key]'); if (!a || a === box._a) return;
    box._a = a; ul.classList.add('dim');
    const art = sec.artists.find((x) => x.key === a.dataset.key);
    const pics = [art.cover, ...art.stills].filter((p) => p && !p.v).slice(0, 6);
    box.innerHTML = pics.map((p, i) => `<img class="${i ? '' : 'on'}" src="${src(p, 'lg')}" alt="">`).join('');
    box.classList.add('on');
    clearInterval(timer); let k = 0;
    timer = setInterval(() => { const imgs = box.querySelectorAll('img'); if (imgs.length < 2) return; imgs[k].classList.remove('on'); k = (k + 1) % imgs.length; imgs[k].classList.add('on'); }, 900);
    if (!raf) { x = tx; y = ty; move(); }
  });
  ul.addEventListener('mouseleave', () => { box.classList.remove('on'); ul.classList.remove('dim'); clearInterval(timer); box._a = null; cancelAnimationFrame(raf); raf = null; });
}

// ---------- artist ----------
async function artist(sec, a, rest) {
  const data = await json(`/data/artists/${a.key}.json`);
  setTitle(a.name);
  const all = [...data.galleries.map((g) => ({ ...g, kind: 'g' })), ...data.projects.map((p) => ({ ...p, kind: 'p' }))];
  const pick = () => {
    if (rest[0] === 'featured-work' && rest[1]) return all.find((g) => g.kind === 'p' && g.slug === rest[1]);
    if (rest[0]) return all.find((g) => g.kind === 'g' && g.slug === rest[0]);
    return null;
  };
  let cur = pick() || all[0];
  const hrefOf = (g) => `/${sec.slug}/${a.path}/${g.kind === 'p' ? 'featured-work/' : ''}${g.slug}`;
  const cover = a.cover.v ? (cur.items.find((x) => !x.v) || a.cover) : a.cover;
  const idx = sec.artists.indexOf(a);
  const nxt = sec.artists[(idx + 1) % sec.artists.length];
  app.innerHTML = `<div class="page">
    <section class="a-hero">
      <div class="a-hero-stage">
        <div class="frame"><img src="${src(cover, 'gxxl')}" alt="${esc(a.name)}" fetchpriority="high" decoding="async" onerror="this.onerror=null;this.src='${src(cover, 'lg')}'"></div>
        <div class="a-hero-shade"></div>
        <div class="a-hero-text">
          <a class="eyebrow" href="/${sec.slug}${a.division ? `?d=${a.division}` : ''}" data-link>${esc(sec.name)}${a.division ? ` · ${esc(DIVISIONS[a.division] || a.division)}` : ''}</a>
          <h1 class="display">${lines(esc(a.name))}</h1>
        </div>
      </div>
    </section>
    <nav class="subnav" aria-label="${esc(a.name)} portfolios"><div class="subnav-in">
      <span class="who">${esc(a.name)}</span>
      ${data.galleries.map((g) => `<a href="${hrefOf({ ...g, kind: 'g' })}" data-g="g:${g.slug}">${esc(g.name)}</a>`).join('')}
      ${data.projects.length ? `<a href="${hrefOf({ ...data.projects[0], kind: 'p' })}" data-g="featured">Featured Work</a>` : ''}
    </div></nav>
    <div class="g-head"><h2 class="h1 g-title"></h2><span class="eyebrow g-count num"></span></div>
    <div class="justified"></div>
    ${data.projects.length ? `<section class="chapter projects" data-chapter>
      <div class="chapter-pin">
        <div class="chapter-head"><h2 class="h2"><span class="eyebrow" style="display:block;margin-bottom:16px">${data.projects.length} project${data.projects.length > 1 ? 's' : ''}</span>Featured <em>work</em></h2></div>
        <div class="track">${data.projects.map((p, i) => `<a class="card fade" style="--d:${(Math.min(i, 5) * 0.06).toFixed(2)}s" href="${hrefOf({ ...p, kind: 'p' })}" data-p="${p.slug}">
          <div class="frame">${p.cover.v ? loop(p.cover) : img(p.cover, { sizes: '400px', alt: p.name })}</div>
          <div class="card-name"><span class="h3">${esc(p.name)}</span><span class="eyebrow num">${p.n}</span></div></a>`).join('')}</div>
        <div class="track-progress"><i></i></div>
      </div></section>` : ''}
    ${nxt && nxt !== a ? `<a class="next-artist" href="/${sec.slug}/${nxt.path}" data-link>
      <div class="frame">${img(nxt.cover, { sizes: '100vw', par: true, alt: '' })}</div>
      <div class="txt"><span class="eyebrow">Next · ${esc(sec.name)}</span><span class="display">${esc(nxt.name)}</span></div></a>` : ''}
    ${footer()}
  </div>`;

  const grid = app.querySelector('.justified');
  const title = app.querySelector('.g-title'), count = app.querySelector('.g-count');
  let lay;
  const render = (g, first) => {
    cur = g;
    title.innerHTML = lines(g.kind === 'p' ? `<em>${esc(g.name)}</em>` : esc(g.name));
    title.classList.remove('in'); requestAnimationFrame(() => title.classList.add('in'));
    count.textContent = `${g.n} ${g.items.some((x) => x.v) && g.items.every((x) => x.v) ? 'films' : 'pieces'}`;
    app.querySelectorAll('.subnav-in a').forEach((l) => l.classList.toggle('on', l.dataset.g === (g.kind === 'p' ? 'featured' : `g:${g.slug}`)));
    const onOpen = (n, tile) => openLightbox(g.items, n, { name: `${a.name} — ${g.name}`, from: tile });
    const go = () => {
      if (lay) lay.set(g.items, onOpen); else lay = justify(grid, g.items, { onOpen });
      grid.classList.remove('swap');
    };
    if (first) go(); else { grid.classList.add('swap'); setTimeout(go, 350); }
  };
  grid.addEventListener('laid', () => { M.reveal(grid); loops(grid); });
  render(cur, true);

  const choose = (e) => {
    const l = e.target.closest('a[data-g], a[data-p]'); if (!l) return;
    e.preventDefault();
    const g = l.dataset.p ? all.find((x) => x.kind === 'p' && x.slug === l.dataset.p)
      : l.dataset.g === 'featured' ? all.find((x) => x.kind === 'p') : all.find((x) => x.kind === 'g' && `g:${x.slug}` === l.dataset.g);
    if (!g) return;
    history.pushState({}, '', hrefOf(g));
    render(g);
    const top = app.querySelector('.g-head').getBoundingClientRect().top + scrollY - 56;
    scrollTo({ top, behavior: M.reduced ? 'auto' : 'smooth' });
  };
  app.querySelector('.subnav').addEventListener('click', choose);
  app.querySelector('.projects')?.addEventListener('click', choose);

  M.heroPush(app.querySelector('.a-hero'), app.querySelector('.a-hero-stage .frame img'), app.querySelector('.a-hero-text'));
  app.querySelectorAll('[data-chapter]').forEach((ch) => {
    if (M.reduced || innerWidth < 760) ch.classList.add('flat');
    else M.hTrack(ch, ch.querySelector('.track'), ch.querySelector('.track-progress i'));
  });
  after(app);
  // arriving on a gallery link: start at the gallery, not the hero
  if (rest[0]) requestAnimationFrame(() => scrollTo(0, app.querySelector('.g-head').getBoundingClientRect().top + scrollY - 56));
}

// ---------- news ----------
async function news() {
  setTitle('News');
  const idx = await json('/data/news/index.json');
  app.innerHTML = `<div class="page">
    <header class="hero-plain"><span class="eyebrow fade">${idx.count} stories · 2010 – today</span><h1 class="display">${lines('This just\n<em>in</em>')}</h1></header>
    <div class="news-list"></div><div class="sentinel"></div>
    ${footer()}</div>`;
  const list = app.querySelector('.news-list');
  let page = 0, year = null, busy = false, i = 0;
  const more = async () => {
    if (busy || page >= idx.pages) return; busy = true;
    const items = await json(`/data/news/${page++}.json`);
    let html = '';
    for (const n of items) {
      const y = (n.date.match(/\d{4}$/) || [''])[0];
      if (y !== year) { year = y; html += `<div class="year fade"><span class="h2">${y}</span></div>`; }
      html += newsCard(n, i++);
    }
    list.insertAdjacentHTML('beforeend', html);
    M.reveal(list);
    busy = false;
  };
  await more();
  new IntersectionObserver((e) => { if (e[0].isIntersecting) more(); }, { rootMargin: '900px' }).observe(app.querySelector('.sentinel'));
  after(app.querySelector('.hero-plain'));
}

async function post(slug) {
  const idx = await json('/data/news/index.json');
  const p = idx.slugs[slug];
  if (p === undefined) return notFound();
  const items = await json(`/data/news/${p}.json`);
  const k = items.findIndex((n) => n.slug === slug);
  const n = items[k];
  setTitle(n.title);
  // neighbours may sit on the next or previous page
  const prevN = k > 0 ? items[k - 1] : p > 0 ? (await json(`/data/news/${p - 1}.json`)).at(-1) : null;
  const nextN = k < items.length - 1 ? items[k + 1] : p < idx.pages - 1 ? (await json(`/data/news/${p + 1}.json`))[0] : null;
  const big = (u) => media(u).replace('/lg_', '/gxxl_');
  app.innerHTML = `<div class="page"><article class="post">
    <div class="post-head">
      <div><a class="eyebrow fade" href="${esc(n.href || '/news')}" data-link>${esc(n.artist)}</a><h1 class="h1" style="margin-top:18px">${lines(esc(n.title))}</h1></div>
      <span class="eyebrow fade">${esc(n.date)}</span>
    </div>
    <div class="post-media">${n.media.map((m) => m.video
      ? `<div class="frame fade"><video controls playsinline preload="metadata" poster="${esc(media(m.img) || '')}"><source src="${esc(media(m.video))}" type="video/mp4"></video></div>`
      : `<div class="frame rv"><img src="${esc(big(m.img))}" alt="${esc(n.title)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${esc(media(m.img))}'"></div>`).join('')}</div>
    ${n.body ? `<div class="post-body">${esc(n.body)}</div>` : ''}
    <nav class="post-nav">
      ${prevN ? `<a href="/news/${prevN.slug}" data-link><span class="eyebrow">← Newer</span><div class="h3">${esc(prevN.title)}</div></a>` : '<span></span>'}
      ${nextN ? `<a href="/news/${nextN.slug}" data-link style="text-align:right"><span class="eyebrow">Older →</span><div class="h3">${esc(nextN.title)}</div></a>` : ''}
    </nav>
  </article>${footer()}</div>`;
  app.querySelectorAll('.post-media img').forEach((im, i, arr) => im.parentElement.addEventListener('click', () => openLightbox(n.media.filter((m) => !m.video).map((m) => ({ img: big(m.img), c: n.title })), i, { name: n.artist, from: im.parentElement })));
  after(app);
}

// ---------- company ----------
function company() {
  setTitle('Company');
  const c = site.company;
  const teams = c.contacts;
  app.innerHTML = `<div class="page">
    <header class="hero-plain"><span class="eyebrow fade">Company · Est. 1994</span><h1 class="display">${lines('Ray Brown\n<em>Represents</em>')}</h1></header>
    <section class="statement" style="padding-top:20px">
      <p class="lede" data-words>${esc(c.about[0])}</p>
      <p class="muted fade" style="max-width:62ch;margin-top:60px;font-size:18px">${esc(c.about[1])}</p>
      <p class="muted fade" style="max-width:62ch;font-size:18px">${esc(c.about[2]).replace('Fresh Film', `<a href="${c.freshfilm}" target="_blank" rel="noopener" style="color:var(--paper)">Fresh Film</a>`)}</p>
    </section>
    <div class="offices">${c.offices.map((o) => `<div class="fade"><h2 class="h1">${esc(o.city)}</h2>${o.lines.map((l) => `<p>${esc(l)}</p>`).join('')}<a class="tel" href="tel:${o.tel}">${esc(o.phone)}</a>${o.city === 'London' ? `<p style="margin-top:10px">F. ${esc(c.london_fax)}</p>` : ''}</div>`).join('')}</div>
    <section class="team">${teams.map((t, i) => `<div class="fade" style="--d:${(i * 0.06).toFixed(2)}s"><h3 class="eyebrow">${esc(t.office)} · ${esc(t.team)}</h3>${t.people.map((p) => `<p><b>${esc(p.name)}</b><a href="mailto:${esc(p.email)}">${esc(p.email)}</a>${p.phone ? `<br><a href="tel:+1${p.phone.replace(/\D/g, '')}">${esc(p.phone)}</a>` : ''}</p>`).join('')}</div>`).join('')}</section>
    ${footer()}</div>`;
  after(app);
}

function notFound() {
  setTitle('Not found');
  app.innerHTML = `<div class="page"><header class="hero-plain"><span class="eyebrow">404</span><h1 class="display">${lines('Nothing\n<em>here</em>')}</h1><p style="margin-top:40px"><a class="link-arrow" href="/" data-link>Back to the work</a></p></header>${footer()}</div>`;
  after(app);
}

// ---------- router ----------
async function route() {
  const url = new URL(location.href);
  const parts = url.pathname.split('/').filter(Boolean);
  M.reset(); closeLightbox(); document.querySelector('.peek')?.remove();
  document.querySelectorAll('.nav a').forEach((l) => l.classList.toggle('on', !!parts[0] && l.getAttribute('href') === '/' + parts[0]));
  if (!parts.length) return home();
  if (parts[0] === 'company') return company();
  if (parts[0] === 'news') return parts[1] ? post(parts[1]) : news();
  const sec = site.sections.find((s) => s.slug === parts[0]);
  if (!sec) return notFound();
  if (parts.length === 1) return roster(sec, url.searchParams.get('d'));
  // the artist whose path is the longest match (styling has a division in front)
  const rest = parts.slice(1).join('/');
  const a = sec.artists.filter((x) => rest === x.path || rest.startsWith(x.path + '/')).sort((p, q) => q.path.length - p.path.length)[0];
  if (!a) {
    // a division page on the old site (/styling-beauty/hair) lands on the filtered roster
    if (parts.length === 2 && sec.artists.some((x) => x.division === parts[1])) return roster(sec, parts[1]);
    return notFound();
  }
  return artist(sec, a, rest.slice(a.path.length).split('/').filter(Boolean));
}

async function go(href, push = true) {
  const soft = new URL(href, location.href);
  if (push) history.pushState({}, '', soft.pathname + soft.search);
  await M.warmCut(veil, async () => { await route(); scrollTo(0, 0); app.focus({ preventScroll: true }); });
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin) return;
  e.preventDefault();
  document.getElementById('menu').classList.remove('open');
  const btn = document.querySelector('.menu-btn'); btn.setAttribute('aria-expanded', 'false'); btn.textContent = 'Menu';
  if (u.pathname + u.search === location.pathname + location.search) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
  go(u.href);
});
addEventListener('popstate', () => go(location.href, false));
const hdr = document.querySelector('.hdr');
const solid = () => hdr.classList.toggle('solid', scrollY > 40);
addEventListener('scroll', solid, { passive: true }); solid();
const mb = document.querySelector('.menu-btn');
mb.addEventListener('click', () => { const m = document.getElementById('menu'); const o = m.classList.toggle('open'); mb.setAttribute('aria-expanded', o); mb.textContent = o ? 'Close' : 'Menu'; });

site = await json('/data/site.json');
await route();
