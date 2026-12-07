// node --test sitegen/fx/lightbox.test.mjs : builds a premium sample with real photos into a temp folder, serves it
// with its own CSP, and drives the lightbox in headless Chromium (Playwright from premium-client-redesigns). No network.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { build } from '../sitegen.mjs'

const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium } = require('playwright')
const here = (p) => new URL(p, import.meta.url)
const kit = { url: 'https://kit.example', site: 'sample', features: { assistant: false, booking: false, followup: false } }
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' }

const svgPhoto = (n, c) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="${c}"/><text x="60" y="140" font-size="96" fill="#fff" font-family="sans-serif">Test photo ${n}</text></svg>`

function site(photos, sample = 'brightwater-hvac') {
  const dir = mkdtempSync(join(tmpdir(), 'lb-'))
  const biz = JSON.parse(readFileSync(here(`../samples/${sample}.json`), 'utf8'))
  if (photos) {
    mkdirSync(join(dir, 'img'), { recursive: true })
    biz.photos = photos.map((p, i) => ({ src: `/img/p${i}.svg`, alt: p, width: 1200, height: 800 }))
    photos.forEach((_, i) => writeFileSync(join(dir, `img/p${i}.svg`), svgPhoto(i + 1, ['#7a3b2e', '#2e5d7a', '#3a7a4e', '#7a6b2e', '#5b2e7a'][i % 5])))
  }
  return { dir, result: build(biz, { mode: 'live', outDir: dir, kit }) }
}

let server, base, browser, withPhotos, without, diptych
const serve = (dir) => new Promise((resolve) => {
  const csp = (readFileSync(join(dir, '_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/) ?? [])[1]
  const s = createServer((req, res) => {
    let f = normalize(join(dir, decodeURIComponent(req.url.split('?')[0])))
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
    if (!existsSync(f)) { res.writeHead(404); res.end('nope'); return }
    const h = { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }
    if (csp && f.endsWith('.html')) h['content-security-policy'] = csp.replace('upgrade-insecure-requests', '')
    res.writeHead(200, h); res.end(readFileSync(f))
  })
  s.listen(0, '127.0.0.1', () => resolve({ s, base: `http://127.0.0.1:${s.address().port}` }))
})

before(async () => {
  withPhotos = site(['Roof after storm repair', 'New shingles, front slope', 'Flashing around the chimney', 'Gutter install', 'Finished ridge line'])
  without = site(null)
  diptych = site(['Before', 'After', 'Third'], 'tallpine-roofing')
  const a = await serve(withPhotos.dir); const b = await serve(without.dir); const c = await serve(diptych.dir)
  server = [a.s, b.s, c.s]; base = { a: a.base, b: b.base, c: c.base }
  browser = await chromium.launch()
})
after(async () => { await browser?.close(); server?.forEach((s) => s.close()) })

test('a site with real photos ships the lightbox, a site without does not', () => {
  assert.ok(withPhotos.result.files.includes('assets/lightbox.js'))
  assert.ok(!without.result.files.includes('assets/lightbox.js'))
  const home = readFileSync(join(withPhotos.dir, 'index.html'), 'utf8')
  assert.match(home, /<script src="\/assets\/lightbox\.js" defer>/)
  assert.doesNotMatch(readFileSync(join(without.dir, 'index.html'), 'utf8'), /lightbox\.js/)
  assert.match(readFileSync(join(withPhotos.dir, 'assets/site.css'), 'utf8'), /dialog\.lb/)
  assert.doesNotMatch(readFileSync(join(without.dir, 'assets/site.css'), 'utf8'), /dialog\.lb/)
  assert.ok(statSync(join(withPhotos.dir, 'assets/lightbox.js')).size < 4000, 'script stays tiny')
})

test('opens, navigates, closes and returns focus; no console or CSP errors', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const errs = []
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  page.on('pageerror', (e) => errs.push(String(e)))
  await page.goto(base.a + '/', { waitUntil: 'load' })
  const trig = page.locator('.lb-t')
  assert.ok((await trig.count()) >= 3, 'photo triggers were upgraded')
  assert.equal(await page.locator('dialog.lb').evaluate((d) => d.open), false)
  await trig.first().scrollIntoViewIfNeeded()
  await trig.first().focus()
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('dialog.lb').evaluate((d) => d.open), true)
  const alt0 = await page.locator('.lb-i').getAttribute('alt')
  assert.equal(alt0, 'Roof after storm repair')
  assert.equal(await page.locator('.lb-k').textContent(), `1 / ${await trig.count()}`)
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('.lb-i').getAttribute('alt'), 'New shingles, front slope')
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft')
  assert.equal(await page.locator('.lb-i').getAttribute('alt'), await trig.last().locator('img').getAttribute('alt'), 'wraps to the last photo')
  const box = await page.locator('.lb-i').boundingBox()
  assert.ok(box.width > 300 && box.height > 150 && box.x >= 0 && box.x + box.width <= 1440, 'photo fits the viewport')
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden', 'page scroll locked while open')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog.lb').evaluate((d) => d.open), false)
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('lb-t')), true, 'focus returns to a photo')
  await trig.nth(1).click()
  assert.equal(await page.locator('.lb-i').getAttribute('alt'), 'New shingles, front slope')
  await page.mouse.click(5, 450)
  assert.equal(await page.locator('dialog.lb').evaluate((d) => d.open), false, 'backdrop click closes')
  assert.deepEqual(errs, [])
  await ctx.close()
})

test('swipe works on a phone and the viewer fits 390px', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await ctx.newPage()
  await page.goto(base.a + '/', { waitUntil: 'load' })
  await page.locator('.lb-t').first().scrollIntoViewIfNeeded()
  await page.locator('.lb-t').first().tap()
  assert.equal(await page.locator('dialog.lb').evaluate((d) => d.open), true)
  await page.evaluate(() => {
    const d = document.querySelector('dialog.lb')
    const ev = (t, x) => d.dispatchEvent(new PointerEvent(t, { pointerType: 'touch', clientX: x, bubbles: true }))
    ev('pointerdown', 300); ev('pointerup', 120)
  })
  assert.equal(await page.locator('.lb-i').getAttribute('alt'), 'New shingles, front slope')
  const box = await page.locator('.lb-i').boundingBox()
  assert.ok(box.x >= 0 && box.x + box.width <= 390 + 0.5)
  const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  assert.equal(over, false, 'no horizontal overflow')
  await ctx.close()
})

test('with JS off the photos stay visible and nothing is hidden', async () => {
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(base.a + '/', { waitUntil: 'load' })
  assert.equal(await page.locator('.work img').count() >= 3, true)
  assert.equal(await page.locator('.lb-t').count(), 0)
  assert.equal(await page.locator('dialog.lb').count(), 0)
  await ctx.close()
})

test('a site with only drawn stand-ins is untouched', async () => {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await page.goto(base.b + '/', { waitUntil: 'load' })
  assert.equal(await page.locator('.lb-t').count(), 0)
  assert.equal(await page.locator('dialog.lb').count(), 0)
  await ctx.close()
})

test('reduced motion: viewer opens with no animation', async () => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(base.a + '/', { waitUntil: 'load' })
  await page.locator('.lb-t').first().scrollIntoViewIfNeeded()
  await page.locator('.lb-t').first().click()
  assert.equal(await page.locator('dialog.lb').evaluate((d) => getComputedStyle(d).animationName), 'none')
  await ctx.close()
})

test('the before/after slider photos are never taken over', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(base.c + '/', { waitUntil: 'load' })
  assert.equal(await page.locator('.cmp').count(), 1, 'sample uses the before/after layout')
  assert.equal(await page.locator('.cmp .lb-t').count(), 0)
  assert.equal(await page.locator('dialog.lb').count(), 0, 'no viewer is built when every photo is in the slider')
  await ctx.close()
})
