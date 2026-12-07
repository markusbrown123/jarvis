#!/usr/bin/env node
// Look-at-it step for the premium (cinematic) sites: serves a built site with its own CSP, renders it at 1440 / 768 / 390,
// and fails on blank reveal gaps, horizontal overflow, faint text (measured from pixels, text hidden), placeholder
// circles, console / CSP errors, missing fonts, orphan holes and pinned stages that go blank mid-scroll.
//   node playbook/fx-check.mjs <site-dir> <out-dir> [--page /services/]
// Needs playwright (from premium-client-redesigns or automaton-premium/qa) and Chromium in ~/Library/Caches/ms-playwright.
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, join, normalize } from 'node:path'

const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium } = require('playwright')

const args = process.argv.slice(2)
const [siteDir, outDir] = args
const pageArg = args.includes('--page') ? args[args.indexOf('--page') + 1] : '/'
if (!siteDir || !outDir) { console.error('usage: fx-check.mjs <site-dir> <out-dir> [--page /path/]'); process.exit(2) }
mkdirSync(outDir, { recursive: true })

const csp = (readFileSync(join(siteDir, '_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/) ?? [])[1]
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.xml': 'application/xml' }
const server = createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  let f = normalize(join(siteDir, p))
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
  if (!existsSync(f)) { res.writeHead(404); res.end('nope'); return }
  const h = { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }
  if (csp && f.endsWith('.html')) h['content-security-policy'] = csp.replace('upgrade-insecure-requests', '')
  res.writeHead(200, h)
  res.end(readFileSync(f))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'tablet', width: 768, height: 1024, mobile: true },
  { name: 'phone', width: 390, height: 844, mobile: true },
]
const browser = await chromium.launch()
const report = { site: siteDir, page: pageArg, viewports: {} }
let failed = false

// ---- in-page helpers, injected as a string so they run in the page
const HELPERS = `
window.__rgb = (css) => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }); x.clearRect(0,0,1,1); x.fillStyle = '#000'; x.fillStyle = css; x.fillRect(0,0,1,1); const d = x.getImageData(0,0,1,1).data; return [d[0], d[1], d[2], d[3] / 255] };
window.__lum = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) };
window.__textBoxes = () => {
  const vh = innerHeight, out = [];
  const cb = document.querySelector('.callbar'); const cbTop = cb && getComputedStyle(cb).display !== 'none' ? cb.getBoundingClientRect().top : 1e9;
  const hdr = document.querySelector('.top'); const hb = hdr ? hdr.getBoundingClientRect().bottom : 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const n = walker.currentNode; if (!n.textContent.trim()) continue;
    const el = n.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    if (el.closest('.sr, script, style, noscript, [aria-hidden=true], .foot-mark')) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    let op = 1, a = el; while (a && a !== document.documentElement) { op *= parseFloat(getComputedStyle(a).opacity); a = a.parentElement }
    if (op < 0.9) continue;
    const range = document.createRange(); range.selectNodeContents(n); const r = range.getBoundingClientRect();
    if (r.width < 4 || r.height < 6 || r.top < 0 || r.bottom > vh) continue;
    if (!el.closest('.top') && r.top < hb) continue;
    if (!el.closest('.callbar') && r.bottom > cbTop) continue;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && !el.contains(hit) && !hit.contains(el)) continue;
    // skip text that is clipped by an ancestor (mask lines mid-reveal, hidden menus)
    let clipped = false; a = el; while (a && a !== document.body) { const s = getComputedStyle(a); if (s.overflow !== 'visible' || s.clipPath !== 'none') { const ar = a.getBoundingClientRect(); if (r.top < ar.top - 2 || r.bottom > ar.bottom + 2 || r.left < ar.left - 2 || r.right > ar.right + 2) { clipped = true; break } } a = a.parentElement }
    if (clipped) continue;
    const col = window.__rgb(cs.color); if (col[3] < 0.5) continue;
    out.push({ x: r.left, y: r.top, w: r.width, h: r.height, rgb: col.slice(0,3), size: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight) || 400, text: n.textContent.trim().slice(0, 40), tag: el.tagName.toLowerCase() + '.' + String(el.className).slice(0, 30) });
  }
  return out;
};
window.__measure = async (b64, boxes) => {
  const bmp = new Image(); bmp.src = 'data:image/png;base64,' + b64; await bmp.decode();
  const c = document.createElement('canvas'); c.width = bmp.naturalWidth; c.height = bmp.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
  const bad = [];
  for (const b of boxes) {
    const w = Math.max(1, Math.floor(b.w)), h = Math.max(1, Math.floor(b.h));
    const d = x.getImageData(Math.max(0, Math.floor(b.x)), Math.max(0, Math.floor(b.y)), w, h).data;
    const lt = window.__lum(...b.rgb); const cr = [];
    for (let i = 0; i < d.length; i += 16) { const lb = window.__lum(d[i], d[i+1], d[i+2]); const hi = Math.max(lt, lb), lo = Math.min(lt, lb); cr.push((hi + 0.05) / (lo + 0.05)) }
    cr.sort((p, q) => p - q);
    const p15 = cr[Math.floor(cr.length * 0.15)] ?? 21;
    const large = b.size >= 24 || (b.size >= 18.66 && b.weight >= 700);
    const need = large ? 3 : 4.5;
    if (p15 < need) bad.push({ text: b.text, tag: b.tag, ratio: +p15.toFixed(2), need, size: b.size });
  }
  return bad;
};
`

async function sweep(page, vp, report) {
  const vh = vp.height
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  const faint = new Map()
  let samples = 0
  const step = Math.round(vh * 0.7)
  for (let y = 0; y < total + step; y += step) {
    await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: 'instant' }), y)
    await page.waitForTimeout(140)
    const boxes = await page.evaluate(() => window.__textBoxes())
    if (!boxes.length) continue
    samples++
    await page.evaluate(() => { const sh = new CSSStyleSheet(); sh.replaceSync('*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}'); window.__ttSheet = sh; document.adoptedStyleSheets = [...document.adoptedStyleSheets, sh] })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await page.waitForTimeout(180)
    const buf = await page.screenshot()
    await page.evaluate(() => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== window.__ttSheet) })
    const bad = await page.evaluate(([b64, bx]) => window.__measure(b64, bx), [buf.toString('base64'), boxes])
    for (const b of bad) { const k = b.text + '|' + b.tag; if (!faint.has(k) || faint.get(k).ratio > b.ratio) faint.set(k, { ...b, scrollY: y }) }
  }
  report.textSamples = samples
  report.faintText = [...faint.values()].slice(0, 12)
}

const only = args.includes('--vp') ? args[args.indexOf('--vp') + 1] : null
for (const vp of VIEWPORTS.filter((v) => !only || v.name === only)) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: vp.mobile, hasTouch: vp.mobile })
  const page = await ctx.newPage()
  const problems = []
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text().slice(0, 200)) })
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message))
  page.on('requestfailed', (r) => problems.push('request failed: ' + r.url()))
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`) })
  await page.addInitScript(HELPERS.replace(/window\./g, 'self.') )
  await page.goto(base + pageArg, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)
  await page.screenshot({ path: join(outDir, `${vp.name}-fold.png`) })
  const rep = { pass: true }

  // 1. pinned stages: viewport shots at several progress points, and a check that something readable is on screen each time
  const stages = await page.evaluate(() => [...document.querySelectorAll('[data-film],[data-iris]')].map((el) => ({ top: el.getBoundingClientRect().top + scrollY, h: el.offsetHeight, kind: el.hasAttribute('data-film') ? 'film' : 'iris' })))
  rep.stages = []
  for (const st of stages) {
    const span = st.h - vp.height
    for (const p of [0, 0.12, 0.3, 0.5, 0.7, 0.85, 0.98]) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), st.top + span * p)
      await page.waitForTimeout(260)
      const info = await page.evaluate(() => {
        const visibleText = [...document.querySelectorAll('.fl-beat.on h1,.fl-beat.on h2,.ir-copy h1,.ir-copy h2')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.top < innerHeight && r.bottom > 0 }).length
        return { visibleText, hud: !!document.querySelector('.hud-ch b'), ch: document.querySelector('.hud-ch b')?.textContent ?? null }
      })
      await page.screenshot({ path: join(outDir, `${vp.name}-${st.kind}-p${String(Math.round(p * 100)).padStart(2, '0')}.png`) })
      rep.stages.push({ kind: st.kind, p, ...info })
      if (st.kind === 'film' && p !== 0.7 && info.visibleText < 1) { rep.pass = false; (rep.blankStages ??= []).push(p) }
    }
  }

  // 1b. one viewport shot per section (what a visitor actually sees; full-page captures misrepresent sticky and pinned parts)
  const secs = await page.evaluate(() => [...document.querySelectorAll('main > section, main > ol, main > div')].filter((e) => !e.matches('[data-film],[data-iris],.film-fade,.film-text')).map((e) => { const r = e.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height, cls: String(e.className).split(' ')[0] } }))
  let si = 0
  for (const sc of secs) {
    si++
    const shots = sc.h > vp.height * 1.6 ? [0, Math.min(sc.h - vp.height, vp.height * 1.1)] : [Math.max(0, (sc.h - vp.height) / 2)]
    for (const [k, off] of shots.entries()) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), sc.top + off)
      await page.waitForTimeout(450)
      await page.screenshot({ path: join(outDir, `${vp.name}-sec${String(si).padStart(2, '0')}-${sc.cls}${shots.length > 1 ? '-' + k : ''}.png`) })
    }
  }

  // 2. faint text across a full scroll
  await sweep(page, vp, rep)
  if (rep.faintText.length) rep.pass = false

  // 3. reveal gaps: after the sweep nothing may still be hidden; and a straight jump to the bottom must not leave holes either
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  rep.hiddenAfterSweep = await page.evaluate(() => [...document.querySelectorAll('[data-rv]:not(.in)')].map((e) => e.className.toString().slice(0, 40) || e.tagName))
  await page.goto(base + pageArg, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await page.waitForTimeout(900)
  rep.hiddenAfterJump = await page.evaluate(() => [...document.querySelectorAll('[data-rv]:not(.in)')].filter((e) => e.getBoundingClientRect().top < innerHeight).map((e) => e.className.toString().slice(0, 40) || e.tagName))
  if (rep.hiddenAfterSweep.length || rep.hiddenAfterJump.length) rep.pass = false

  // 4. static facts about the page
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await page.waitForTimeout(300)
  const facts = await page.evaluate(() => {
    const de = document.documentElement
    const overflowX = de.scrollWidth - de.clientWidth
    const broken = [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc.slice(-60))
    const avatars = [...document.querySelectorAll('[class*="avatar"], img[src*="placeholder"], img[src*="avatar"]')].map((e) => String(e.className).slice(0, 40))
    const circles = [...document.querySelectorAll('body *')].filter((e) => {
      const r = e.getBoundingClientRect(); const cs = getComputedStyle(e)
      return r.width > 28 && r.width < 400 && Math.abs(r.width - r.height) < 3 && parseFloat(cs.borderTopLeftRadius) >= r.width / 2 - 1 && !e.children.length && !e.textContent.trim() && cs.backgroundImage === 'none' && cs.backgroundColor === 'rgba(0, 0, 0, 0)' && !e.closest('svg,canvas')
    }).map((e) => e.className.toString().slice(0, 40))
    const h1 = document.querySelectorAll('h1').length
    const display = getComputedStyle(document.querySelector('h1,h2')).fontFamily
    const fam = display.split(',')[0].replace(/"/g, '').trim(); const fontOk = [...document.fonts].some((f) => f.family.replace(/"/g, '') === fam && f.status === 'loaded')
    // holes: any normal-flow section with a vertical stretch > 440px that contains no text, media, control or canvas
    const holes = []
    document.querySelectorAll('main > section, main > ol, main > div').forEach((sec) => {
      if (sec.matches('[data-film],[data-iris],.film-fade,.film-text') || getComputedStyle(sec).position === 'sticky') return
      const sr = sec.getBoundingClientRect(); if (sr.height < 500) return
      const spans = []
      sec.querySelectorAll('h1,h2,h3,h4,p,li,a,button,img,svg,canvas,figure,input,span,dt,dd,b').forEach((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); if (r.height > 2 && r.width > 2 && cs.visibility !== 'hidden' && !e.closest('[aria-hidden=true]') ) spans.push([r.top, r.bottom]) })
      spans.sort((a, b) => a[0] - b[0])
      let cur = sr.top, worst = 0
      for (const [t, b] of spans) { if (t > cur) worst = Math.max(worst, t - cur); cur = Math.max(cur, b) }
      worst = Math.max(worst, sr.bottom - cur)
      if (worst > 440) holes.push({ section: sec.className.toString().slice(0, 40), gap: Math.round(worst) })
    })
    // orphans: a grid whose last row is clearly emptier than the rows above it (a card standing alone, or a hole at the end)
    const orphans = []
    document.querySelectorAll('.miss, .bento, .stats, .stage-card, .r2, .foot-links').forEach((g) => {
      const kids = [...g.children].filter((k) => k.getBoundingClientRect().height > 4)
      if (kids.length < 3) return
      const rows = new Map()
      kids.forEach((k) => { const r = k.getBoundingClientRect(); const key = Math.round(r.top / 8); rows.set(key, (rows.get(key) ?? 0) + r.width) })
      const widths = [...rows.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1])
      if (widths.length < 2) return
      const full = Math.max(...widths), last = widths.at(-1)
      if (last < full * 0.7 && !g.matches('.foot-links')) orphans.push({ grid: String(g.className).slice(0, 20), rows: widths.map(Math.round) })
    })
    return { overflowX, broken, avatars, circles, h1, display: display.slice(0, 40), fontOk, holes, orphans, height: de.scrollHeight, title: document.title }
  })
  Object.assign(rep, facts)
  if (facts.overflowX > 0 || facts.broken.length || facts.avatars.length || facts.circles.length || facts.h1 !== 1 || !facts.fontOk || facts.holes.length || facts.orphans.length) rep.pass = false
  rep.problems = problems
  if (problems.length) rep.pass = false

  await page.screenshot({ path: join(outDir, `${vp.name}-full.png`), fullPage: true }).catch(() => {})
  report.viewports[vp.name] = rep
  if (!rep.pass) failed = true
  await ctx.close()
}
await browser.close()
server.close()
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2))
for (const [k, v] of Object.entries(report.viewports)) console.log(k, v.pass ? 'PASS' : 'FAIL', JSON.stringify({ overflowX: v.overflowX, faint: v.faintText?.length, hiddenSweep: v.hiddenAfterSweep?.length, hiddenJump: v.hiddenAfterJump?.length, holes: v.holes, orphans: v.orphans, blank: v.blankStages, circles: v.circles, avatars: v.avatars, problems: v.problems?.length, h1: v.h1, fontOk: v.fontOk }))
process.exit(failed ? 1 : 0)
