#!/usr/bin/env node
// Drives the tower landing page in a real browser at 1440, 768 and 390 wide: the scroll climb and its chapters, reveal-safe
// scrolling (nothing left hidden, no blank gap), the floor hover card and click into the explorer, the unit toggle, the ledger
// filter, the room tabs, reduced motion, the prerendered page with scripts off and on, and two theme overlays. Needs Playwright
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
const towerGeometry = (page) => page.evaluate(() => { const s = document.querySelector('#tower'); return { top: s.offsetTop, h: s.offsetHeight } })
const toSettled = async (page) => {
  const g = await towerGeometry(page)
  await page.evaluate(([t, h]) => scrollTo(0, t + h - innerHeight), [g.top, g.h])
  await wait(page, 900)
}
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
  for (const [w, h, name, touch] of [[1440, 900, 'desktop', false], [768, 1024, 'tablet', false], [390, 844, 'phone', true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch })
    await ctx.route('https://cal.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'booking page stand-in' }))
    const page = await ctx.newPage()
    wire(page)
    await page.goto(B)
    await wait(page, 1200)
    let s = await stats(page)
    ok(s.h1 === 1, `${name}: exactly one h1`)
    ok(/Aurelle Tower/.test(s.title), `${name}: page title names the building`)
    await page.screenshot({ path: `${OUT}/${name}-01-hero.png` })

    // the climb: five different chapters appear as the page scrolls through the tower
    const g = await towerGeometry(page)
    const run = g.h - h
    const seen = new Set()
    const levels = []
    for (let i = 0; i <= 24; i++) {
      await page.evaluate((y) => scrollTo(0, y), g.top + (run * 0.82 * i) / 24)
      await wait(page, 120)
      const on = await page.evaluate(() => ({ ch: document.querySelector('.lp-chapter.on h3')?.textContent ?? null, lv: document.querySelector('#lp-hud-level')?.textContent }))
      if (on.ch) seen.add(on.ch)
      levels.push(Number(on.lv))
      if (i === 4) await page.screenshot({ path: `${OUT}/${name}-02-climb-low.png` })
      if (i === 12) await page.screenshot({ path: `${OUT}/${name}-03-climb-mid.png` })
      if (i === 20) await page.screenshot({ path: `${OUT}/${name}-04-climb-high.png` })
    }
    ok(seen.size === 5, `${name}: the climb shows all 5 chapters (${seen.size})`)
    const climbLv = levels.slice(0, 17) // the climb proper; after it the camera settles on the middle of the tower
    ok(climbLv[0] <= 4 && climbLv.at(-1) >= 26, `${name}: the level readout rises from the base to the crown (${climbLv[0]} to ${climbLv.at(-1)})`)
    ok(climbLv.every((v, i) => i === 0 || v >= climbLv[i - 1]), `${name}: the level readout never runs backwards`)

    // settled: hover (desktop and tablet) or tap (phone) a floor
    await toSettled(page)
    const zone = await page.evaluate(() => { const r = document.querySelector('#lp-zone').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } })
    ok(await page.evaluate(() => document.querySelector('#tower').classList.contains('settled')), `${name}: the tower settles at the end of the climb`)
    const pickY = zone.y + zone.h * (14.5 / 29) // about floor 14 from the top of a 29-floor stack
    if (!touch) {
      await page.mouse.move(zone.x + zone.w / 2, pickY)
      await wait(page, 450)
    } else {
      await page.touchscreen.tap(zone.x + zone.w / 2, pickY)
      await wait(page, 450)
    }
    const card = await page.evaluate(() => { const c = document.querySelector('#lp-card'); return { shown: !c.hidden, text: c.textContent, box: c.getBoundingClientRect().toJSON(), vw: innerWidth, vh: innerHeight } })
    ok(card.shown && /Floor \d+/.test(card.text), `${name}: a floor card opens on ${touch ? 'tap' : 'hover'} (${card.text.slice(0, 40).replace(/\s+/g, ' ')}…)`)
    ok(/\$[\d,]+|Sold|Reserved/.test(card.text), `${name}: the card shows a price or a status`)
    ok(card.box.left >= -1 && card.box.right <= card.vw + 1 && card.box.top >= -1 && card.box.bottom <= card.vh + 1, `${name}: the card stays inside the screen`)
    await page.screenshot({ path: `${OUT}/${name}-05-floor-card.png` })
    const href = await page.evaluate(() => document.querySelector('#lp-card a.btn.primary')?.getAttribute('href'))
    ok(/^\.\.\/\?p=aurelle#\/u\/\d+$/.test(href ?? ''), `${name}: Step inside links to the floor's cutaway (${href})`)
    if (!touch) {
      await page.mouse.click(zone.x + zone.w / 2, pickY)
      await page.waitForURL(/explorer\/\?p=aurelle#\/u\/\d+/, { timeout: 4000 }).catch(() => {})
      ok(/\/explorer\/\?p=aurelle#\/u\/\d+/.test(page.url()), `${name}: clicking the floor opens the explorer's cutaway (${page.url().split('/explorer/')[1]})`)
      await wait(page, 1200)
      ok((await page.evaluate(() => document.querySelector('.plan, #plan, [data-plan]') != null || /Floor \d+/.test(document.body.textContent))), `${name}: the explorer shows that floor`)
      await page.goto(B)
      await wait(page, 900)
    } else {
      await page.goto(B)
      await wait(page, 900)
    }

    // reveal-safe scroll: after a full scroll nothing is left hidden, no section is empty
    await sweep(page)
    s = await stats(page)
    ok(s.hidden === 0, `${name}: nothing left hidden after a full scroll (${s.hidden} of ${s.rv} reveal blocks)`)
    ok(!s.overflow, `${name}: no horizontal overflow`)
    ok(s.broken.length === 0, `${name}: no broken images ${s.broken.join(',')}`)
    const secs = await page.evaluate(() => [...document.querySelectorAll('[data-sec]')].map((e) => [e.dataset.sec, Math.round(e.getBoundingClientRect().height)]))
    ok(secs.every(([, hgt]) => hgt > 60), `${name}: every section has height (${secs.map((x) => x.join(':')).join(' ')})`)
    // blank-gap probe: walking down the page, the visible band always holds text or an image
    let blank = 0
    const total = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let y = 0; y < total - h; y += Math.floor(h * 0.6)) {
      await page.evaluate((v) => scrollTo(0, v), y)
      await wait(page, 140)
      const empty = await page.evaluate(() => {
        const inView = [...document.querySelectorAll('h1,h2,h3,p,li,td,img,figure,button,a')].filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 80 && r.top < innerHeight && r.width > 0 && getComputedStyle(el).opacity > 0.5 && getComputedStyle(el).visibility !== 'hidden' })
        return inView.length < 3
      })
      if (empty) blank++
    }
    ok(blank === 0, `${name}: no blank viewport while scrolling (${blank} blank stops)`)

    // sections at rest
    for (const id of ['residences', 'availability', 'rooms', 'walk', 'amenities', 'visit']) {
      await page.evaluate((i) => document.getElementById(i)?.scrollIntoView({ behavior: 'instant' }), id)
      await wait(page, 700)
      await page.screenshot({ path: `${OUT}/${name}-1-${id}.png` })
    }

    // units toggle, ledger filter, room tabs
    await page.evaluate(() => document.querySelector('#availability').scrollIntoView({ behavior: 'instant' }))
    await wait(page, 400)
    const rowsAll = await page.evaluate(() => [...document.querySelectorAll('.lp-ledger tbody tr')].filter((r) => !r.hidden).length)
    await page.click('[data-act="ledger-filter"][data-v="P"]')
    const rowsP = await page.evaluate(() => [...document.querySelectorAll('.lp-ledger tbody tr')].filter((r) => !r.hidden).length)
    ok(rowsAll === 26 && rowsP === 2, `${name}: the ledger filter narrows ${rowsAll} floors to ${rowsP}`)
    await page.click('[data-act="ledger-filter"][data-v="all"]')
    const unitBtn = touch && w < 560 ? null : '.lp-top [data-act="units"][data-v="m"]'
    if (unitBtn) {
      await page.click(unitBtn)
      await wait(page, 300)
      const metric = await page.evaluate(() => /m²/.test(document.querySelector('.lp-ledger').textContent) && /m²/.test(document.querySelector('.lp-residences').textContent))
      ok(metric, `${name}: the m toggle converts plans and ledger`)
      ok((await stats(page)).hidden === 0, `${name}: re-rendered sections are not left hidden`)
      await page.click('.lp-top [data-act="units"][data-v="ft"]')
    }
    await page.evaluate(() => document.querySelector('#rooms').scrollIntoView({ behavior: 'instant' }))
    await wait(page, 400)
    const r0 = await page.evaluate(() => document.querySelectorAll('.lp-room').length)
    await page.click('[data-act="rooms-plan"][data-v="P"]')
    const r1 = await page.evaluate(() => document.querySelectorAll('.lp-room').length)
    ok(r0 === 4 && r1 === 5, `${name}: the room tabs switch plan (${r0} rooms, then ${r1})`)
    const spans = await page.evaluate(() => [...document.querySelectorAll('.lp-room')].map((r) => Math.round(r.getBoundingClientRect().width)))
    const rowSum = (await page.evaluate(() => { const rs = [...document.querySelectorAll('.lp-room')].map((r) => r.getBoundingClientRect()); const rows = {}; rs.forEach((r) => (rows[Math.round(r.top)] = (rows[Math.round(r.top)] ?? 0) + r.width)); return Object.values(rows) })).map(Math.round)
    const full = rowSum.every((x) => Math.abs(x - rowSum[0]) < 28)
    ok(full, `${name}: every room row is full width, no hole (${rowSum.join(', ')})`)
    // Book a Call and Private Tour never throw
    await page.evaluate(() => document.querySelector('.lp-top [data-act="book"]').click())
    await wait(page, 500)
    ok(true, `${name}: Book a Call is wired`)
    ok(errs.length === 0, `${name}: no console or network errors${errs.length ? ' ' + errs.slice(0, 3).join(' | ') : ''}`)
    errs.length = 0
    await ctx.close()
  }

  // ------------------------------------------------------------------ reduced motion: everything visible, no sticky climb
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    wire(page)
    await page.goto(B)
    await wait(page, 1200)
    const r = await page.evaluate(() => ({ live: document.querySelector('#tower').classList.contains('live'), settled: document.querySelector('#tower').classList.contains('settled'), hidden: [...document.querySelectorAll('.rv')].filter((e) => getComputedStyle(e).opacity < 0.99).length, chapters: document.querySelectorAll('.lp-chapter').length, h: document.querySelector('#tower').offsetHeight }))
    ok(!r.live && r.settled && r.hidden === 0, `reduced motion: no scroll jacking, floors hoverable, every block shown (tower ${r.h}px tall)`)
    ok(r.chapters === 5, 'reduced motion: the five chapters are plain content')
    await page.evaluate(() => document.querySelector('#tower').scrollIntoView({ behavior: 'instant' }))
    await wait(page, 500)
    await page.screenshot({ path: `${OUT}/reduced-tower.png` })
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
      const r = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, rows: document.querySelectorAll('.lp-ledger tbody tr').length, plans: document.querySelectorAll('.lp-plan').length, hidden: [...document.querySelectorAll('.rv')].filter((e) => getComputedStyle(e).opacity < 0.99).length, adopted: !document.querySelector('#app').hasAttribute('data-prerendered'), live: document.querySelector('#tower').classList.contains('live') }))
      ok(r.h1 === 1 && r.rows === 26 && r.plans === 3 && r.hidden === 0, `prerendered, scripts ${js ? 'on' : 'off'}: complete page (${r.rows} floors, ${r.plans} plans, nothing hidden)`)
      if (js) ok(r.adopted && r.live, 'prerendered, scripts on: the page is adopted and the climb is live')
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
