#!/usr/bin/env node
// Drives the tower tour (site.mode "tour") in a real browser at 1440, 768 and 390 wide: the five chapters, reveal-safe scrolling
// (nothing left hidden, no blank viewport), slow photos never leaving a frame blank (the last photo holds until the next one has
// loaded), choosing a floor and its way into the 3D floor, reduced motion, the prerendered page with scripts off and on, and two
// theme overlays (a dark one included, so the residences chapter is checked on both). The journey itself (inquiry, phone menu,
// action bar) is tower-journey-check.mjs. Needs Playwright
// (PLAYWRIGHT_FROM, default the automaton-premium qa/ folder). Sends nothing; the booking page is stubbed.
//   node tools/tower-browser-check.mjs [--out /tmp/towerqa]
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { buildStatic } from './tower-site.mjs'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const argv = process.argv.slice(2)
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : '/tmp/towerqa'
mkdirSync(OUT, { recursive: true })
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? join(homedir(), 'automaton-premium/qa/'))('playwright')

const PORT = 8800 + Math.floor(Math.random() * 90)
const server = spawn('node', ['dev.mjs'], { cwd: KIT, env: { ...process.env, PORT: String(PORT), KIT_FAKE_MODEL: '1', BOOKING_URL_AURELLE: 'https://cal.com/example/private-tour' }, stdio: 'ignore' })
const B = `http://localhost:${PORT}/explorer/tower/`
for (let i = 0; i < 40; i++) {
  if (await fetch(B).then((r) => r.ok, () => false)) break
  await new Promise((r) => setTimeout(r, 150))
}

let failed = 0
const ok = (c, m) => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${m}`)
  if (!c) failed++
}
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
} catch {
  browser = await chromium.launch()
}
const errs = []
const wire = (page) => {
  page.on('pageerror', (e) => errs.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  page.on('requestfailed', (r) => !/ABORTED/.test(r.failure()?.errorText ?? '') && errs.push('request failed ' + r.url()))
}
const wait = (page, ms = 700) => page.waitForTimeout(ms)
const sweep = async (page, step = 380) => {
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < total; y += step) {
    await page.evaluate((v) => scrollTo(0, v), y)
    await wait(page, 90)
  }
  await page.evaluate((v) => scrollTo(0, v), total)
  await wait(page, 700)
}
const stats = (page) =>
  page.evaluate(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
    const rv = [...document.querySelectorAll('.rv')]
    const broken = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && vis(i)).map((i) => i.getAttribute('src'))
    return {
      h1: document.querySelectorAll('h1').length,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      hidden: rv.filter((el) => !el.classList.contains('in') && getComputedStyle(el).opacity < 0.99).length,
      rv: rv.length,
      broken,
      title: document.title,
    }
  })

try {
  // ------------------------------------------------------------------ 1440, 768, 390
  for (const [name, w, h, touch] of [['desktop', 1440, 900, false], ['tablet', 768, 1024, true], ['phone', 390, 844, true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: w < 500 })
    const page = await ctx.newPage()
    wire(page)
    await page.goto(B)
    await wait(page, 1200)
    let s = await stats(page)
    ok(s.h1 === 1, `${name}: exactly one h1`)
    ok(/Aurelle Tower/.test(s.title), `${name}: page title names the building`)
    ok((await page.locator('.t-ch').count()) === 5, `${name}: the five chapters are on the page`)
    await page.screenshot({ path: `${OUT}/${name}-01-arrival.png` })

    // a floor on the façade: focusing it previews it, and both it and the preview's primary action open that floor
    // from the tour (a click or one tap on the façade is the normal route)
    await page.evaluate(() => document.querySelector('#residences').scrollIntoView({ behavior: 'instant' }))
    await wait(page, 700)
    const fl = page.locator('.t-elev a.t-fl[data-unit][data-s="available"]').nth(1)
    const unit = await fl.getAttribute('data-unit')
    await fl.focus()
    await wait(page, 400)
    // compare where they lead (the two are written relative to different places)
    const own = await fl.evaluate((a) => a.href)
    const href = await page.locator('#t-sel a.btn.primary', { hasText: /Open this residence/i }).first().evaluate((a) => a.href)
    ok(own === href && new RegExp(`\\?p=aurelle&from=tour#/u/${unit}/\\w+$`).test(href ?? '') && (await fl.getAttribute('aria-current')) === 'true', `${name}: a façade floor previews on focus and opens that floor from the tour (${href})`)
    await page.screenshot({ path: `${OUT}/${name}-02-residences.png` })

    // reveal-safe scroll: after a full scroll nothing is left hidden
    await page.evaluate(() => scrollTo(0, 0))
    await sweep(page)
    s = await stats(page)
    ok(s.hidden === 0, `${name}: nothing left hidden after a full scroll (${s.hidden} of ${s.rv} reveal blocks)`)
    ok(!s.overflow, `${name}: no horizontal overflow`)
    ok(s.broken.length === 0, `${name}: no broken images ${s.broken.join(',')}`)
    // blank-gap probe: walking down the page, the visible band always holds text or an image
    let blank = 0
    const total = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let y = 0; y < total - h; y += Math.floor(h * 0.6)) {
      await page.evaluate((v) => scrollTo(0, v), y)
      await wait(page, 140)
      const empty = await page.evaluate(() => {
        const inView = [...document.querySelectorAll('h1,h2,h3,p,li,td,img,figure,button,a')].filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 80 && r.top < innerHeight && r.width > 0 && getComputedStyle(el).opacity > 0.5 && getComputedStyle(el).visibility !== 'hidden' })
        // a pinned photo scene is content too: a loaded photo covering much of the view
        const photo = inView.some((el) => { if (el.tagName !== 'IMG' || !el.complete || !el.naturalWidth) return false; const r = el.getBoundingClientRect(); const a = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); return a > innerWidth * innerHeight * 0.4 })
        return inView.length < 3 && !photo
      })
      if (empty) blank++
    }
    ok(blank === 0, `${name}: no blank viewport while scrolling (${blank} blank stops)`)
    ok(errs.length === 0, `${name}: no console or network errors${errs.length ? ' ' + errs.slice(0, 3).join(' | ') : ''}`)
    errs.length = 0
    await ctx.close()
  }

  // ------------------------------------------------------------------ slow photos: a frame never shows before its photo has loaded
  for (const dir of ['down', 'up']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await ctx.route(/\/explorer\/aurelle\/img\/(?!hero)[^?]+\.(jpe?g|webp)/, async (r) => { await new Promise((k) => setTimeout(k, 900)); await r.continue() })
    const page = await ctx.newPage()
    wire(page)
    await page.goto(B)
    await page.waitForFunction(() => { const i = document.querySelector('.t-frame img'); return i && i.complete && i.naturalWidth > 0 }, null, { timeout: 15000 })
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    let bad = 0
    const stops = []
    for (let k = 0; k <= 60; k++) stops.push(Math.round((total * k) / 60))
    if (dir === 'up') { await page.evaluate((v) => scrollTo(0, v), total); await wait(page, 300); stops.reverse() }
    for (const y of stops) {
      await page.evaluate((v) => scrollTo(0, v), y)
      await wait(page, 60)
      bad += await page.evaluate(() => [...document.querySelectorAll('.t-ch.live .t-frame')].filter((f) => {
        const r = f.getBoundingClientRect(); const i = f.querySelector('img')
        return r.bottom > 0 && r.top < innerHeight && getComputedStyle(f).visibility !== 'hidden' && Number(getComputedStyle(f).opacity) > 0.05 && i && !(i.complete && i.naturalWidth > 0)
      }).length)
    }
    ok(bad === 0, `slow photos, scrolling ${dir}: no frame shows before its photo has loaded (${bad} blank frames)`)
    ok(errs.length === 0, `slow photos, scrolling ${dir}: no errors${errs.length ? ' ' + errs.slice(0, 3).join(' | ') : ''}`)
    errs.length = 0
    await ctx.close()
  }

  // ------------------------------------------------------------------ reduced motion: every chapter is plain content, nothing pinned
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    wire(page)
    await page.goto(B)
    await wait(page, 900)
    await sweep(page)
    const r = await page.evaluate(() => ({ live: document.querySelectorAll('.t-ch.live:not(.t-res)').length, hidden: [...document.querySelectorAll('.rv')].filter((e) => getComputedStyle(e).opacity < 0.99).length, chapters: document.querySelectorAll('.t-ch').length }))
    ok(r.live === 0 && r.hidden === 0 && r.chapters === 5, `reduced motion: five plain chapters, nothing pinned or hidden (${JSON.stringify(r)})`)
    ok(errs.length === 0, 'reduced motion: no errors')
    errs.length = 0
    await ctx.close()
  }

  // ------------------------------------------------------------------ the prerendered page: complete with scripts off, adopted with them on
  {
    const html = buildStatic(JSON.parse(readFileSync(join(KIT, 'public/explorer/aurelle/property.json'), 'utf8')), { prefix: '/explorer', key: 'aurelle' })
    const PRE = `http://localhost:${PORT}/explorer/tower/prebuilt.html`
    for (const js of [false, true]) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: js })
      await ctx.route(PRE, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: html }))
      const page = await ctx.newPage()
      wire(page)
      await page.goto(PRE)
      await wait(page, 1200)
      if (js) await sweep(page)
      const r = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, floors: document.querySelectorAll('.t-fl[data-unit]').length, chapters: document.querySelectorAll('.t-ch').length, hidden: [...document.querySelectorAll('.rv')].filter((e) => getComputedStyle(e).opacity < 0.99).length, adopted: !document.querySelector('#app').hasAttribute('data-prerendered'), live: document.querySelectorAll('.t-ch.live').length }))
      ok(r.h1 === 1 && r.floors === 22 && r.chapters === 5 && r.hidden === 0, `prerendered, scripts ${js ? 'on' : 'off'}: complete page (${r.floors} floors, ${r.chapters} chapters, nothing hidden)`)
      if (js) ok(r.adopted && r.live > 0, 'prerendered, scripts on: the page is adopted and the chapters are live')
      else await page.screenshot({ path: `${OUT}/prerendered-no-js.png`, fullPage: true })
      if (js) ok(errs.length === 0, `prerendered, scripts on: no errors${errs.length ? ' ' + errs.slice(0, 3).join(' | ') : ''}`)
      errs.length = 0
      await ctx.close()
    }
  }

  // ------------------------------------------------------------------ two theme overlays: a different look and voice from data alone
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    wire(page)
    const looks = []
    for (const t of ['slate', 'linen']) {
      await page.goto(`${B}?theme=${t}`)
      await wait(page, 1200)
      looks.push(await page.evaluate(() => ({ bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), shape: document.documentElement.dataset.shape, caps: document.documentElement.dataset.caps })))
      await page.screenshot({ path: `${OUT}/theme-${t}-hero.png` })
      await sweep(page, 500)
      ok((await stats(page)).hidden === 0, `theme ${t}: nothing left hidden`)
      await page.evaluate(() => document.querySelector('#residences').scrollIntoView({ behavior: 'instant' }))
      await wait(page, 700)
      await page.screenshot({ path: `${OUT}/theme-${t}-residences.png` })
      // the residence name reads against its chapter: ink and background differ in lightness
      const c = await page.evaluate(() => {
        const lum = (s) => { const m = s.match(/\d+(\.\d+)?/g).map(Number); return 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2] }
        const name = document.querySelector('.t-sel-name'); const stage = document.querySelector('.t-res .t-stage') ?? document.querySelector('.t-res')
        return Math.abs(lum(getComputedStyle(name).color) - lum(getComputedStyle(stage).backgroundColor))
      })
      ok(c > 90, `theme ${t}: the residences chapter reads (lightness gap ${c.toFixed(0)})`)
    }
    ok(looks[0].bg !== looks[1].bg && looks[0].shape !== looks[1].shape, `themes differ: ${JSON.stringify(looks)}`)
    ok(errs.length === 0, `themes: no errors${errs.length ? ' ' + errs.slice(0, 3).join(' | ') : ''}`)
    errs.length = 0
    await ctx.close()
  }
} catch (e) {
  console.log('FAIL the check crashed:', e.stack ?? e)
  failed++
} finally {
  await browser?.close()
  server.kill()
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed')
console.log(`screenshots in ${OUT}`)
process.exit(failed ? 1 : 0)
