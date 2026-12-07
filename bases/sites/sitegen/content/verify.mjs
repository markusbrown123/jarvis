#!/usr/bin/env node
// Renders a built site at 1440 / 768 / 390 and checks it. Read-only against the site; writes screenshots + report.json.
//   node sitegen/content/verify.mjs <siteDir> <outDir> [page ...]      (pages default: / /services/ /about/ /contact/ /quote/)
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { chromium } from '/Users/markus/automaton-premium/qa/node_modules/playwright/index.mjs'

const [siteDir, outDir, ...pagesArg] = process.argv.slice(2)
if (!siteDir || !outDir) { console.error('usage: verify.mjs <siteDir> <outDir> [pages]'); process.exit(2) }
mkdirSync(outDir, { recursive: true })
const PAGES = pagesArg.length ? pagesArg : ['/', '/services/', '/about/', '/contact/', '/quote/']
const SIZES = [[1440, 900], [768, 1024], [390, 844]]
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.xml': 'application/xml' }

const server = createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  let f = normalize(join(siteDir, p))
  if (!f.startsWith(siteDir)) { res.writeHead(403); return res.end() }
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
  if (!existsSync(f)) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end(existsSync(join(siteDir, '404.html')) ? readFileSync(join(siteDir, '404.html')) : 'not found') }
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' })
  res.end(readFileSync(f))
}).listen(0)
const base = `http://127.0.0.1:${server.address().port}`

const checker = () => {
  const out = { lowRes: [], stretched: [], blankGaps: [], contrast: [], avatars: [], lorem: false, overflowX: false, brokenImgs: [] }
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { c: p.slice(0, 3), a: p[3] ?? 1 } }
  const bgOf = (el) => {
    let layers = []
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e)
      if (cs.backgroundImage !== 'none') return { unknown: true }
      const b = parse(cs.backgroundColor)
      if (b && b.a > 0) { layers.push(b); if (b.a >= 0.99) break }
    }
    let base = [255, 255, 255]
    for (const l of layers.reverse()) base = base.map((v, i) => Math.round(l.c[i] * l.a + v * (1 - l.a)))
    return { c: base }
  }
  for (const img of document.images) {
    const r = img.getBoundingClientRect()
    if (!r.width || !r.height || getComputedStyle(img).visibility === 'hidden') continue
    if (!img.complete || !img.naturalWidth) { out.brokenImgs.push(img.currentSrc || img.src); continue }
    const dpr = 1
    if (img.naturalWidth < r.width * dpr * 0.95 && !/\.svg/i.test(img.src)) out.lowRes.push({ src: img.src.split('/').slice(-2).join('/'), natural: img.naturalWidth, shown: Math.round(r.width) })
    const fit = getComputedStyle(img).objectFit
    const nat = img.naturalWidth / img.naturalHeight, shown = r.width / r.height
    if ((fit === 'fill' || fit === '') && Math.abs(nat - shown) / nat > 0.08 && !/\.svg/i.test(img.src)) out.stretched.push({ src: img.src.split('/').slice(-2).join('/'), natural: nat.toFixed(2), shown: shown.toFixed(2) })
    if (/avatar|placeholder|user\.|person\./i.test(img.src + img.className)) out.avatars.push(img.src)
  }
  // blank gaps: sections taller than 260px whose visible content (text with opacity>.3, images) covers nothing
  for (const s of document.querySelectorAll('main section, main > div, section')) {
    const r = s.getBoundingClientRect()
    if (r.height < 260) continue
    let seen = 0
    const w = document.createTreeWalker(s, NodeFilter.SHOW_TEXT)
    for (let n; (n = w.nextNode()); ) {
      if (!n.textContent.trim()) continue
      const el = n.parentElement
      let op = 1
      for (let e = el; e && e !== s.parentElement; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity)
      const cs = getComputedStyle(el)
      if (op > 0.5 && cs.visibility !== 'hidden' && cs.display !== 'none') seen++
    }
    for (const i of s.querySelectorAll('img,canvas,svg,video')) { if (i.getBoundingClientRect().width > 80) seen++ }
    if (!seen) out.blankGaps.push({ cls: String(s.className).slice(0, 50), h: Math.round(r.height) })
  }
  // contrast on solid backgrounds
  const seenEl = new Set()
  const w2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n; (n = w2.nextNode()); ) {
    const t = n.textContent.trim(); const el = n.parentElement
    if (!t || seenEl.has(el) || /SCRIPT|STYLE|NOSCRIPT/.test(el.tagName)) continue
    seenEl.add(el)
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect()
    if (!r.width || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.2) continue
    const fg = parse(cs.color); const bg = bgOf(el)
    if (!fg || bg.unknown) continue
    const f = fg.c.map((v, i) => Math.round(v * fg.a + bg.c[i] * (1 - fg.a)))
    const [a, b] = [lum(f), lum(bg.c)]; const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    const px = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700
    const need = px >= 24 || (px >= 18.66 && bold) ? 3 : 4.5
    if (ratio < need) out.contrast.push({ t: t.slice(0, 40), ratio: +ratio.toFixed(2), need, size: px })
  }
  out.lorem = /lorem ipsum|dolor sit amet|placeholder text|your text here|TODO|TBD\b/i.test(document.body.innerText)
  out.overflowX = document.documentElement.scrollWidth > window.innerWidth + 2
  return out
}

const browser = await chromium.launch()
const report = []
for (const [w, h] of SIZES) {
  for (const page of PAGES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'no-preference' })
    const pg = await ctx.newPage()
    const errs = []
    pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message))
    pg.on('requestfailed', (r) => errs.push('failed: ' + r.url().replace(base, '')))
    const res = await pg.goto(base + page, { waitUntil: 'load' })
    if (!res || res.status() >= 400) { report.push({ w, page, status: res?.status() }); await ctx.close(); continue }
    await pg.waitForTimeout(600)
    const H = await pg.evaluate(() => document.documentElement.scrollHeight)
    for (let y = 0; y < H; y += Math.round(h * 0.6)) { await pg.evaluate((yy) => window.scrollTo(0, yy), y); await pg.waitForTimeout(140) }
    await pg.evaluate(() => window.scrollTo(0, 0)); await pg.waitForTimeout(500)
    await pg.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r })))))
    // scrub the page top to bottom so scroll-driven (pinned/progress) states are exercised, then shoot the full page
    const name = `${w}${page.replace(/\//g, '_')}index`
    const prob = await pg.evaluate(checker)
    await pg.screenshot({ path: join(outDir, `${name}.png`), fullPage: true })
    report.push({ w, page, status: res.status(), height: H, errs, ...prob, contrast: prob.contrast.slice(0, 8) })
    await ctx.close()
  }
}
await browser.close(); server.close()
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 1))
let bad = 0
for (const r of report) {
  const issues = ['lowRes', 'stretched', 'blankGaps', 'contrast', 'avatars', 'brokenImgs', 'errs'].filter((k) => r[k]?.length).map((k) => `${k}:${r[k].length}`)
  if (r.lorem) issues.push('lorem'); if (r.overflowX) issues.push('overflowX'); if (r.status >= 400) issues.push('status' + r.status)
  if (issues.length) bad++
  console.log(`${r.w} ${r.page}`.padEnd(18), issues.length ? issues.join(' ') : 'ok')
}
console.log(bad ? `${bad} page-size combos with issues; see ${outDir}/report.json` : 'all clean')
