import { createRequire } from 'module';
const require = createRequire('/Users/markus/automaton-premium/qa/');
const { chromium } = require('playwright');
import http from 'http'; import fs from 'fs'; import path from 'path';
const dir = new URL('.', import.meta.url).pathname;
const srv = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/^\//, '') || 'recipes-demo.html');
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  const ext = path.extname(f); r.setHeader('content-type', { '.html': 'text/html', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' }[ext] || 'application/octet-stream');
  const buf = fs.readFileSync(f); const range = q.headers.range;
  if (range && ext === '.mp4') { const [s, e] = range.replace('bytes=', '').split('-'); const a = +s, b = e ? +e : buf.length - 1; r.statusCode = 206; r.setHeader('content-range', `bytes ${a}-${b}/${buf.length}`); r.setHeader('accept-ranges', 'bytes'); return r.end(buf.slice(a, b + 1)); }
  r.end(buf); }).listen(0);
const url = `http://localhost:${srv.address().port}/recipes-demo.html`;
const b = await chromium.launch({ channel: 'chrome' });
const res = {};
async function visible(p) { return p.evaluate(() => { const bad = []; for (const sel of ['h1', 'h2', '.pin-ch li', '.seq-poster', 'video', '.scene', '.rail a']) document.querySelectorAll(sel).forEach(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0 || r.width === 0 || r.height === 0) bad.push(sel + ':' + (e.textContent || '').trim().slice(0, 24)); });
  const gate = document.querySelector('.gate'); return { bad, gateDisplay: gate && getComputedStyle(gate).display, fx: document.documentElement.classList.contains('fx'), docH: document.documentElement.scrollHeight }; }); }
// 1) full motion
{ const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url); await p.waitForTimeout(3500);
  res.full = { fx: await p.evaluate(() => document.documentElement.classList.contains('fx')), go: await p.evaluate(() => document.documentElement.classList.contains('go')), gateGone: await p.evaluate(() => !document.querySelector('.gate')), heroIn: await p.evaluate(() => document.querySelector('h1').classList.contains('in')), lenis: await p.evaluate(() => !!SB.lenis), low: await p.evaluate(() => SB.low) };
  const H = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const snaps = [];
  for (const sel of ['#s-seq', '#s-pin', '#s-vs', '#s-portal']) {
    const top = await p.evaluate(s => { const e = document.querySelector(s); return e.getBoundingClientRect().top + scrollY; }, sel);
    const h = await p.evaluate(s => document.querySelector(s).getBoundingClientRect().height, sel);
    for (const f of [0.1, 0.5, 0.9]) { await p.evaluate(y => SB.lenis.scrollTo(y, { immediate: true }), top + (h - 800) * f); await p.waitForTimeout(900);
      snaps.push(await p.evaluate(s => { const e = document.querySelector(s); return { s, pp: e.querySelector('[data-pin]')?.style.getPropertyValue('--pp') || null, on: [...document.querySelectorAll('.pin-ch li.on')].map(l => l.querySelector('h3').textContent), ready: !!document.querySelector('.seq.ready'), r: e.querySelector('.portal')?.style.getPropertyValue('--r') || null, vt: +(document.querySelector('video').currentTime.toFixed(2)), vdur: +(document.querySelector('video').duration || 0).toFixed(2), hud: document.querySelector('.hud-n').textContent, hudOn: document.querySelector('.hud').classList.contains('on'), rail: [...document.querySelectorAll('.rail a.on')].map(a => a.getAttribute('href')), sp: document.documentElement.style.getPropertyValue('--sp') }; }, sel));
      if (f === 0.5) await p.screenshot({ path: `demo-${sel.slice(1)}.png` }); } }
  res.snaps = snaps; res.errs = errs; await ctx.close(); }
// 2) no-JS
{ const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, javaScriptEnabled: false }); const p = await ctx.newPage(); await p.goto(url); await p.waitForTimeout(800); res.nojs = await visible(p); await p.screenshot({ path: 'demo-nojs.png', fullPage: true }); await ctx.close(); }
// 3) reduced motion
{ const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }); const p = await ctx.newPage(); await p.goto(url); await p.waitForTimeout(1500); res.reduced = await visible(p); await ctx.close(); }
// 4) CDN failure (libs blocked) = still readable
{ const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); await ctx.route(/cdn\.jsdelivr\.net/, r => r.abort()); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); await p.goto(url); await p.waitForTimeout(1500); res.nolib = { ...(await visible(p)), errs }; await ctx.close(); }
// 5) phone (low) mode
{ const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); await p.goto(url); await p.waitForTimeout(3500);
  res.phone = { low: await p.evaluate(() => SB.low), fx: await p.evaluate(() => document.documentElement.classList.contains('fx')), lite: await p.evaluate(() => [...document.querySelectorAll('.vs,.portal')].map(e => e.classList.contains('lite'))), errs };
  await p.evaluate(() => { const e = document.querySelector('#s-portal'); scrollTo(0, e.getBoundingClientRect().top + scrollY + 700); }); await p.waitForTimeout(900); res.phone.o = await p.evaluate(() => document.querySelector('.portal').style.getPropertyValue('--o')); await p.screenshot({ path: 'demo-phone-portal.png' }); await ctx.close(); }
console.log(JSON.stringify(res, null, 1)); await b.close(); srv.close();
