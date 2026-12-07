import { createRequire } from 'module';
const require = createRequire('/Users/markus/automaton-premium/qa/');
const { chromium } = require('playwright');
const b = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
async function run(url, gate, fn) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(5000);
  if (gate) { try { await gate(p); } catch (e) { console.log('gate err', String(e).slice(0,80)); } await p.waitForTimeout(4000); }
  console.log(JSON.stringify(await fn(p)));
  await ctx.close();
}
// Venus: lenis config + intro + fixed layers
await run('https://venusaurelia.com/en', p => p.locator('.intro-helm').click({ timeout: 25000 }), p => p.evaluate(() => {
  const L = window.lenis; const o = L && L.options || {};
  return { lenisOpts: { duration: o.duration, lerp: o.lerp, smoothWheel: o.smoothWheel, syncTouch: o.syncTouch, wheelMultiplier: o.wheelMultiplier, touchMultiplier: o.touchMultiplier, easing: o.easing && o.easing.toString().slice(0,80), orientation: o.orientation, autoRaf: o.autoRaf, infinite: o.infinite },
    fixed: [...document.querySelectorAll('*')].filter(e => getComputedStyle(e).position === 'fixed').map(e => (e.tagName + '.' + (e.className||'').toString().slice(0,60)) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)),
    sections: [...document.querySelectorAll('section,main > div')].slice(0,30).map(e => ({ id: e.id, cls: (e.className||'').toString().slice(0,50), top: Math.round(e.getBoundingClientRect().top + scrollY), h: Math.round(e.getBoundingClientRect().height) })),
    h2s: [...document.querySelectorAll('h2,h3')].map(e => e.textContent.trim().slice(0,50)).slice(0,20) };
}));
// Contra: lenis opts, scroll-timeline css, video scrub, sections
await run('https://contralabs.com/creative-intelligence-report-2026', null, p => p.evaluate(async () => {
  const L = window.lenis; const o = L && L.options || {};
  let tl = []; for (const ss of document.styleSheets) { try { for (const r of ss.cssRules) if (/animation-timeline|view-timeline|scroll-timeline/.test(r.cssText)) tl.push(r.cssText.slice(0,260)); } catch {} }
  const v = [...document.querySelectorAll('video')].filter(x => x.src && x.src.startsWith('blob'));
  const t0 = v.map(x => x.currentTime);
  scrollBy(0, 1500); await new Promise(r => setTimeout(r, 1500));
  const t1 = v.map(x => x.currentTime);
  return { lenisOpts: { duration: o.duration, lerp: o.lerp, smoothWheel: o.smoothWheel, syncTouch: o.syncTouch, wheelMultiplier: o.wheelMultiplier, easing: o.easing && o.easing.toString().slice(0,80) }, tl, blobVideoT0: t0, blobVideoT1: t1,
    stickyHeights: [...document.querySelectorAll('*')].filter(e => getComputedStyle(e).position === 'sticky').map(e => (e.className||'').toString().slice(0,40) + ' parentH=' + Math.round(e.parentElement.getBoundingClientRect().height)),
    h2s: [...document.querySelectorAll('h2,h1')].map(e => e.textContent.trim().slice(0,60)).slice(0,25), metaGen: (document.querySelector('meta[name=generator]')||{}).content };
}));
await b.close();
