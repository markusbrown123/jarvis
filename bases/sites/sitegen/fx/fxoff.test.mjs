// node --test sitegen/fx/fxoff.test.mjs : builds the Palmetto & Pine sample into a temp folder, serves it with its own
// CSP, and checks the effects switch in headless Chromium (Playwright from premium-client-redesigns). No network.
// ?fx=off, or Save-Data without ?fx=on, hides every decorative layer and takes the reduced-motion path, while the
// page still reads in full (the marquee becomes a still list). See docs/web-design/EFFECTS_STANDARD.md.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, existsSync, statSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { build } from '../sitegen.mjs'

const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium } = require('playwright')
const kit = { url: 'https://kit.example', site: 'sample', features: { assistant: false, booking: false, followup: false } }
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' }
const DECOR = ['canvas.aur', 'canvas.prt', '.fl-grain', '.fl-glow', '.fl-sun', '.ft-sun-bg', '.foot-mark']

let server, base, browser
before(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fxoff-'))
  build(JSON.parse(readFileSync(new URL('../samples/palmetto-pine.json', import.meta.url), 'utf8')), { mode: 'live', outDir: dir, kit })
  const csp = (readFileSync(join(dir, '_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/) ?? [])[1]
  server = createServer((req, res) => {
    let f = normalize(join(dir, decodeURIComponent(req.url.split('?')[0])))
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
    if (!existsSync(f)) { res.writeHead(404); res.end('nope'); return }
    const h = { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }
    if (csp && f.endsWith('.html')) h['content-security-policy'] = csp.replace('upgrade-insecure-requests', '')
    res.writeHead(200, h); res.end(readFileSync(f))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch()
})
after(async () => { await browser?.close(); server?.close() })

async function open(query, { saveData = false, reducedMotion = 'no-preference' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion })
  if (saveData) await ctx.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(base + '/' + query); await page.waitForTimeout(400)
  const state = await page.evaluate((decor) => ({
    cls: [...document.documentElement.classList],
    shown: decor.filter((s) => [...document.querySelectorAll(s)].some((e) => getComputedStyle(e).display !== 'none')),
    present: decor.filter((s) => document.querySelector(s)),
    filmText: getComputedStyle(document.querySelector('.film-text')).display,
  }), DECOR)
  return { ctx, page, errors, ...state }
}

test('?fx=off hides every decorative layer and shows the still film', async () => {
  const r = await open('?fx=off')
  assert.ok(r.cls.includes('fx-off') && r.cls.includes('still'), r.cls.join(' '))
  assert.deepEqual(r.shown, [])
  assert.ok(r.present.includes('.fl-sun') && r.present.includes('.foot-mark'), 'the layers exist, they are only hidden')
  assert.notEqual(r.filmText, 'none')
  assert.deepEqual(r.errors, [])
  await r.ctx.close()
})

test('with no switch the effects run and the signature layer shows', async () => {
  const r = await open('')
  assert.ok(!r.cls.includes('fx-off'))
  assert.ok(r.shown.includes('.fl-sun') && r.shown.includes('.foot-mark'), r.shown.join(' '))
  assert.deepEqual(r.errors, [])
  await r.ctx.close()
})

test('Save-Data turns effects off unless the page asks for ?fx=on', async () => {
  const off = await open('', { saveData: true })
  assert.ok(off.cls.includes('fx-off')); assert.deepEqual(off.shown, [])
  await off.ctx.close()
  const on = await open('?fx=on', { saveData: true })
  assert.ok(!on.cls.includes('fx-off')); assert.ok(on.shown.includes('.fl-sun'))
  await on.ctx.close()
})

test('with ?fx=off the marquee stands still as one readable list, so it needs no pause button', async () => {
  const r = await open('?fx=off')
  const m = await r.page.evaluate(() => {
    const inner = document.querySelector('.marq-in'), pause = document.querySelector('.marq-pause')
    return { anim: getComputedStyle(inner).animationName, wrap: getComputedStyle(inner).flexWrap, pause: pause ? getComputedStyle(pause).display : 'none' }
  })
  assert.deepEqual(m, { anim: 'none', wrap: 'wrap', pause: 'none' })
  const over = await r.page.evaluate(() => [...document.querySelectorAll('.marq-in *')].filter((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().right > innerWidth + 0.5).map((e) => e.textContent.trim().slice(0, 40)))
  assert.deepEqual(over, [], 'nothing in the still marquee runs past the screen at 390')
  await r.ctx.close()
})

test('under reduced motion the still marquee also stays inside the screen at 390', async () => {
  const r = await open('', { reducedMotion: 'reduce' })
  const over = await r.page.evaluate(() => [...document.querySelectorAll('.marq-in *')].filter((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().right > innerWidth + 0.5).map((e) => e.textContent.trim().slice(0, 40)))
  assert.deepEqual(over, [])
  await r.ctx.close()
})
