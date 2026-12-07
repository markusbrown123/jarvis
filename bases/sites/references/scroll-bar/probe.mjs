import { createRequire } from 'module';
const require = createRequire('/Users/markus/automaton-premium/qa/');
const { chromium } = require('playwright');
import fs from 'fs';
const SITES = {
  venus: 'https://venusaurelia.com/en',
  mohit: 'https://mohitsharma.net/',
  patricia: 'https://lab.patricia-zart.de/switched-on/demo/',
  contra: 'https://contralabs.com/creative-intelligence-report-2026',
};
const only = process.argv[2];
const mode = process.argv[3] || 'desk';
const browser = await chromium.launch({ channel: process.env.CH || undefined, args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
for (const [key, url] of Object.entries(SITES)) {
  if (only && only !== 'all' && only !== key) continue;
  const mobile = mode === 'mob';
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile,
  });
  const page = await ctx.newPage();
  const reqs = [];
  page.on('response', async r => {
    try {
      const h = r.headers();
      const len = parseInt(h['content-length'] || '0') || 0;
      reqs.push({ url: r.url(), type: r.request().resourceType(), status: r.status(), len, ct: h['content-type'] || '' });
    } catch {}
  });
  const out = { key, url, mode, steps: [] };
  const t0 = Date.now();
  try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }); } catch (e) { out.gotoErr = String(e).slice(0,200); }
  await page.waitForTimeout(1500);
  out.firstPaintShot = `${key}-${mode}-00-load.png`;
  await page.screenshot({ path: out.firstPaintShot });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${key}-${mode}-01-settled.png` });
  const gate = async () => {
    if (key === 'venus') { try { await page.locator('.intro-helm').click({ timeout: 8000 }); } catch (e) { out.gateErr = String(e).slice(0,120); } }
    if (key === 'mohit') { try { await page.getByText(/start muted/i).first().click({ timeout: 8000 }); } catch (e) { out.gateErr = String(e).slice(0,120); } }
  };
  await gate();
  for (const t of [1000, 2500, 5000]) { await page.waitForTimeout(t); await page.screenshot({ path: `${key}-${mode}-02-after-gate-${t}.png` }); }
  const info = await page.evaluate(() => {
    const w = window;
    const g = {};
    for (const k of ['Lenis','lenis','gsap','ScrollTrigger','ScrollSmoother','THREE','LocomotiveScroll','locomotiveScroll','lottie','bodymovin','Swiper','barba','Webflow','jQuery','$','PIXI','Splitting','SplitType','SplitText','__NEXT_DATA__','__NUXT__','Alpine','React','anime','Draggable','Observer','Flip','CustomEase','Matter','OGL','regl','Rellax','AOS','ScrollMagic','popmotion','framer','Motion']) {
      try { if (w[k] !== undefined) g[k] = (typeof w[k] === 'function' ? 'fn' : typeof w[k]) + (w[k] && w[k].version ? ' v'+w[k].version : w[k] && w[k].REVISION ? ' r'+w[k].REVISION : ''); } catch {}
    }
    const cls = [...document.documentElement.classList].join(' ');
    const css = [];
    let scrollTimeline = 0, viewTimeline = 0, snap = 0, stick = 0, willChange = 0;
    for (const ss of document.styleSheets) {
      try { for (const r of ss.cssRules) { const t = r.cssText; if (/animation-timeline|scroll-timeline|view-timeline/.test(t)) scrollTimeline++; if (/scroll-snap-type/.test(t)) snap++; if (/position:\s*sticky/.test(t)) stick++; } } catch {}
    }
    const all = [...document.querySelectorAll('*')];
    const fixed = all.filter(e => getComputedStyle(e).position === 'fixed').length;
    const sticky = all.filter(e => getComputedStyle(e).position === 'sticky').length;
    const wc = all.filter(e => /transform|opacity|clip/.test(getComputedStyle(e).willChange)).length;
    const gs = all.filter(e => e.style && e.style.transform && /matrix|translate/.test(e.style.transform)).length;
    const pinSpacer = document.querySelectorAll('.pin-spacer,[data-scroll-section],[data-scroll],[data-lenis-prevent],[data-scroll-container]').length;
    const canv = [...document.querySelectorAll('canvas')].map(c => ({ w: c.width, h: c.height, cls: c.className && c.className.toString().slice(0,40), gl: (() => { try { return !!(c.getContext('webgl2')||c.getContext('webgl')) } catch { return false } })() }));
    const vids = [...document.querySelectorAll('video')].map(v => ({ src: (v.currentSrc||v.src||'').slice(0,100), loop: v.loop, muted: v.muted, auto: v.autoplay }));
    const h = (s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return { text: (e.textContent||'').trim().slice(0,80), font: c.fontFamily.slice(0,80), size: c.fontSize, weight: c.fontWeight, ls: c.letterSpacing, lh: c.lineHeight, color: c.color, tt: c.textTransform }; };
    const b = getComputedStyle(document.body);
    const cursorEls = all.filter(e => /cursor|pointer-follow|mouse-follow/i.test(e.className && e.className.toString())).slice(0,5).map(e => e.className.toString().slice(0,50));
    const preloader = all.filter(e => /preload|loader|loading|intro/i.test(e.className && e.className.toString())).slice(0,5).map(e => e.className.toString().slice(0,50));
    const scripts = [...document.scripts].map(s => s.src).filter(Boolean).map(s => s.slice(0,120));
    return { g, cls, scrollTimeline, snap, fixed, sticky, wc, gs, pinSpacer, canv, vids, h1: h('h1'), h2: h('h2'), p: h('p'), bodyBg: b.backgroundColor, bodyColor: b.color, bodyFont: b.fontFamily.slice(0,80), scrollH: document.documentElement.scrollHeight, cursorEls, preloader, scripts, bodyCursor: b.cursor, title: document.title, imgs: document.images.length, svgs: document.querySelectorAll('svg').length,
      bodyOverflow: getComputedStyle(document.documentElement).overflow + '/' + b.overflow, htmlClsLenis: /lenis/.test(cls) };
  });
  out.info = info;
  const H = info.scrollH, vh = mobile ? 844 : 900;
  const step = Math.round(vh * 0.75);
  const maxSteps = Math.min(Math.ceil(H / step) + 2, 90);
  const shotEvery = Math.max(1, Math.floor(maxSteps / (mobile ? 5 : 11)));
  let lastY = -1, stuck = 0;
  for (let i = 1; i <= maxSteps; i++) {
    if (mobile) await page.evaluate(s => window.scrollBy(0, s), step); else await page.mouse.wheel(0, step);
    await page.waitForTimeout(700);
    const s = await page.evaluate(() => ({ y: Math.round(scrollY), h: document.documentElement.scrollHeight, gl: document.querySelectorAll('canvas').length, vid: [...document.querySelectorAll('video')].filter(v=>!v.paused).length }));
    out.steps.push({ i, ...s });
    if (i % shotEvery === 0) await page.screenshot({ path: `${key}-${mode}-s${String(i).padStart(2,'0')}-y${s.y}.png` });
    if (s.y === lastY) { stuck++; if (stuck >= 3) break; } else stuck = 0;
    lastY = s.y;
  }
  await page.screenshot({ path: `${key}-${mode}-99-end.png` });
  out.reqs = reqs;
  const by = {};
  for (const r of reqs) { const k = r.type; by[k] = by[k] || { n: 0, bytes: 0 }; by[k].n++; by[k].bytes += r.len; }
  out.byType = by; out.totalBytes = reqs.reduce((a, r) => a + r.len, 0); out.nReq = reqs.length;
  out.libs = [...new Set(reqs.map(r => r.url).filter(u => /lenis|gsap|scrolltrigger|locomotive|three|lottie|swiper|splitting|webgl|\.glb|\.gltf|\.mp4|\.webm|\.riv|\.json|\.hdr|\.ktx|\.basis|\.draco|\.wasm/i.test(u)).map(u => u.slice(0, 140)))];
  out.elapsedMs = Date.now() - t0;
  fs.writeFileSync(`${key}-${mode}.json`, JSON.stringify(out, null, 1));
  console.log(key, mode, 'H', H, 'reqs', out.nReq, 'MB', (out.totalBytes/1e6).toFixed(2), JSON.stringify(info.g));
  await ctx.close();
}
await browser.close();
