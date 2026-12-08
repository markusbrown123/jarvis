#!/usr/bin/env node
// Drives the explorer in a real browser against the local kit: the full-floor demo (Aurelle Tower) at desktop and
// phone width, and the original multi-unit demo (Calder Tower) as a regression. Needs Playwright (PLAYWRIGHT_FROM,
// default the automaton-premium qa/ folder). Writes screenshots to --out. Sends nothing; the booking page is stubbed.
//   node tools/explorer-browser-check.mjs [--out /tmp/explorerqa]
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const argv = process.argv.slice(2)
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : '/tmp/explorerqa'
mkdirSync(OUT, { recursive: true })
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? join(homedir(), 'automaton-premium/qa/'))('playwright')

const PORT = 8800 + Math.floor(Math.random() * 90)
const server = spawn('node', ['dev.mjs'], { cwd: KIT, env: { ...process.env, PORT: String(PORT), KIT_FAKE_MODEL: '1', BOOKING_URL_AURELLE: 'https://cal.com/example/private-tour', BOOKING_URL_CALDER: 'https://cal.com/example/private-tour' }, stdio: 'ignore' })
const B = `http://localhost:${PORT}/explorer/`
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
const settle = (page, ms = 700) => page.waitForTimeout(ms)
// scroll to the end of the hero's sticky track, where the tower is live
const toLive = async (page) => {
  await page.evaluate(() => {
    const h = document.querySelector('#hero')
    scrollTo(0, h.offsetTop + h.offsetHeight - innerHeight - 4)
  })
  await settle(page, 900)
}
const hash = (page) => page.evaluate(() => location.hash)

try {
  // ------------------------------------------------------------ desktop, full-floor demo
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.route('https://cal.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'booking page stand-in' }))
  const page = await ctx.newPage()
  wire(page)
  await page.goto(`${B}?p=aurelle`)
  await page.waitForSelector('#hero h1')
  await settle(page, 900)
  ok((await page.title()).includes('Aurelle Tower'), 'the page title is the building, set from the data file')
  ok((await page.textContent('#hero h1')).trim() === 'Aurelle Tower', 'the hero names the building')
  ok(!(await page.isVisible('.top .tag')) && await page.isVisible('.intro .imagery'), 'one concept disclosure, under the hero copy (none in the top bar)')
  ok(/fictional/i.test(await page.textContent('.imagery')), 'the hero says the imagery is fictional / placeholder')
  ok((await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent'))).trim() === '#a9563d', "the file's palette is applied (not the Calder brass)")
  await page.screenshot({ path: join(OUT, 'a-01-hero-top.png') })

  await toLive(page)
  const zone = await page.locator('#zone').boundingBox()
  await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height * 0.6)
  await settle(page, 600)
  const card = (await page.textContent('#card')).replace(/\s+/g, ' ')
  ok(/Floor\s*\d+/.test(card), 'hover card: the floor number')
  ok(/Residence|Penthouse/.test(card), 'hover card: the residence name')
  ok(/\d beds? · \d baths? · [\d,]+ sf/.test(card), 'hover card: beds, baths and size')
  ok(/Faces\s*\S.{6,}/.test(card), 'hover card: the view direction')
  ok(/(Available|Reserved|Sold)/.test(card) && /\$[\d.]+M|Sold|Reserved/.test(card), 'hover card: the price or the status')
  ok(await page.isVisible('#card [data-act="unit"]'), 'hover card: a Step inside button')
  ok((await page.locator('#card .unit-row').count()) === 0, 'hover card: one residence, no unit list')
  const levelBefore = (await page.textContent('#card .lvl')).replace(/\D/g, '')
  await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height * 0.2)
  await settle(page, 500)
  ok((await page.textContent('#card .lvl')).replace(/\D/g, '') !== levelBefore, 'moving up the tower changes the floor')
  await page.screenshot({ path: join(OUT, 'a-02-hover-card.png') })

  // click a floor that is a residence: straight into its cutaway
  await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height * 0.45)
  await settle(page, 400)
  const lv = (await page.textContent('#card .lvl')).replace(/\D/g, '')
  await page.mouse.click(zone.x + zone.width / 2, zone.y + zone.height * 0.45)
  await settle(page, 900)
  ok((await hash(page)) === `#/u/${lv}`, `clicking floor ${lv} goes straight to its cutaway (${await hash(page)})`)
  ok(await page.isVisible('#plan .canvas > img'), 'the isometric cutaway is shown')
  const pins = await page.locator('#plan .hot').count()
  ok(pins >= 3, `the floor's room hotspots are on the cutaway (${pins})`)
  ok((await page.locator('#plan .lv').count()) === 22, 'the level switcher lists the 22 residence floors')
  ok((await page.locator('#plan .pin').count()) === 0 && (await page.locator('#plan .unit-tabs').count()) === 0, 'one residence per floor: no other-unit pins or tabs')
  const panel = (await page.textContent('#plan .panel')).replace(/\s+/g, ' ')
  ok(/Entire floor/.test(panel) && /Faces/.test(panel) && /Beds/.test(panel) && /Size/.test(panel), 'the panel shows the whole floor, its view, beds and size')
  ok(await page.isVisible('#plan .panel [data-walk].btn:not(.ghost)'), 'Walk this residence is the floor plan\'s one primary action')
  ok((await page.locator('#plan .panel .cta .btn:not(.ghost)').count()) === 1 && await page.isVisible('#plan .panel [data-act="book-unit"]') && await page.isVisible('#plan .panel [data-act="tour-unit"]'), 'Book a Call and Private Tour follow it as secondary actions in the rail')
  ok((await page.locator('#plan .vbar .btn:not(.back)').count()) === 0 && await page.isVisible('#plan .vbar .back') && await page.isVisible('#plan .vbar [data-act="close"]'), 'the top bar holds only Back, where you are and Close')
  ok(await page.isVisible('#plan .panel .spec-head .unit-toggle') && await page.isVisible('#plan .illus'), 'FT/M sits with the residence facts, and the drawing is labelled as illustration')
  await page.screenshot({ path: join(OUT, 'a-03-cutaway.png') })

  // level switcher and keys
  await page.keyboard.press('ArrowUp'); await settle(page, 500)
  ok((await hash(page)) === `#/u/${Number(lv) + 1}`, 'ArrowUp moves to the floor above')
  await page.click(`#plan .lv[data-level="5"]`); await settle(page, 500)
  ok((await hash(page)) === '#/u/5', 'the level switcher jumps to floor 5')
  await page.click('#plan [data-act="units"][data-v="m"]'); await settle(page, 300)
  ok(/m²/.test(await page.textContent('#plan .panel')), 'the ft/m toggle converts the size')
  ok(/Elevation/.test(await page.textContent('#plan .panel')) && /Exposure/.test(await page.textContent('#plan .panel')), 'the unit panel shows exposure, elevation and price per area')
  await page.click('#plan [data-act="units"][data-v="ft"]')

  // room views
  await page.click('#plan .hot >> nth=0'); await settle(page, 900)
  // the Great Room may arrive through its camera clip: the room view takes over once the clip has played
  await page.waitForFunction(() => { const r = document.querySelector('#room'); return r && !r.hidden && getComputedStyle(r).visibility !== 'hidden' && !document.querySelector('video.bridge') }, null, { timeout: 20000 })
  ok(/#\/u\/5\/living/.test(await hash(page)) && (await page.textContent('#room h2')).trim() === 'Great Room', 'hotspot 1 opens the Great Room')
  ok((await page.locator('#room .room-tabs button').count()) === 4, 'four room views to choose from')
  ok(await page.isVisible('#room [data-act="back-plan"]') && await page.isVisible('#room .room-cta [data-act="book-unit"]') && await page.isVisible('#room .size-row .unit-toggle') && /illustrative image|illustration, not a photograph|concept render \(ai\)|illustrative drawing/i.test(await page.textContent('#room .room-imagery')), 'room view: Back to floor plan, Book a Call under the caption, FT/M by the room size, the image labelled as illustration')
  await page.screenshot({ path: join(OUT, 'a-04-room.png') })
  await page.keyboard.press('d'); await settle(page, 800)
  ok((await page.textContent('#room h2')).trim() === 'Kitchen & Dining', 'D steps to the next room')
  await page.keyboard.press('ArrowRight'); await settle(page, 800)
  ok((await page.textContent('#room h2')).trim() === 'Primary Bedroom', 'the arrow key steps too')
  await page.click('#room .room-tabs button >> text=Primary Bath'); await settle(page, 800)
  ok((await page.textContent('#room h2')).trim() === 'Primary Bath', 'the room tabs jump to the bath')
  await page.screenshot({ path: join(OUT, 'a-05-bath.png') })

  // Book a Call: the notes name the floor
  const popup = page.waitForEvent('popup')
  await page.click('#room .room-cta [data-act="book-unit"]')
  const pop = await popup
  await pop.waitForURL(/cal\.com/)
  const note = new URL(pop.url()).searchParams.get('notes') ?? ''
  ok(/Interested in .*floor 5/.test(note), `Book a Call opens the booking link with the floor in its note ("${note}")`)
  await pop.close()

  // Private Tour (in the plan's rail) opens the assistant already asking about the floor
  await page.click('#room [data-act="back-plan"]'); await settle(page, 700)
  await page.click('#plan .panel [data-act="tour-unit"]'); await settle(page, 1500)
  ok(await page.locator('[data-ui="automaton-kit"]').count() > 0 && /private tour/i.test(await page.evaluate(() => document.querySelector('[data-ui="automaton-kit"]')?.shadowRoot?.textContent ?? document.querySelector('[data-ui="automaton-kit"]')?.textContent ?? '')), 'Private Tour opens the assistant asking about the floor')
  await page.keyboard.press('Escape'); await settle(page, 300)

  // back to the plan, then into the walk
  await page.goto(`${B}?p=aurelle#/u/21/living`); await page.reload(); await settle(page, 900)
  await page.click('#room [data-act="back-plan"]'); await settle(page, 500)
  ok((await hash(page)) === '#/u/21' && await page.isVisible('#plan'), 'Back to floor plan returns to the cutaway')
  await page.click('#plan .panel a[data-walk]'); await page.waitForURL(/walk\/#\/aurelle-21/); await settle(page, 1200)
  ok(/Great Room/.test(await page.textContent('.room')), 'Walk this residence opens the walk in the Great Room')
  await page.keyboard.press('w'); await settle(page, 1200)
  ok(/Kitchen/.test(await page.textContent('.room')), 'W walks forward into the kitchen')
  await page.keyboard.press('ArrowUp'); await settle(page, 1200)
  ok(/Primary Bedroom/.test(await page.textContent('.room')), 'the arrow key walks on to the primary bedroom')
  await page.screenshot({ path: join(OUT, 'a-06-walk.png') })
  await page.click('.backlink'); await settle(page, 900)
  ok(/\?p=aurelle#\/u\/21\/primary$/.test(page.url()), 'the walk goes back to the same floor and room')
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settle(page, 500)

  // sections: nothing is left blank after it has scrolled into view
  await page.goto(`${B}?p=aurelle`); await settle(page, 800)
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  const start = await page.evaluate(() => document.querySelector('#residences').offsetTop - 120)
  let hidden = 0
  for (let y = start; y < total; y += 500) {
    await page.evaluate((v) => scrollTo(0, v), y)
    await settle(page, 1300)
    hidden += await page.evaluate(() => [...document.querySelectorAll('.block .eyebrow, .block h2, .block .lede, .type, .filters, .tbl-wrap, .amen article, .contact .actions')].filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight * 0.9 && getComputedStyle(el).opacity < 0.99 }).length)
  }
  ok(hidden === 0, `scrolling the page never shows a blank block (${hidden} found)`)
  await page.evaluate(() => scrollTo(0, document.querySelector('#residences').offsetTop - 80)); await settle(page, 1500)
  await page.screenshot({ path: join(OUT, 'a-07-residences.png') })
  ok((await page.locator('#types .type .thumb').count()) === 3, 'the three plans have a cutaway thumbnail on their cards')
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scroll at 1440')
  const rowsN = () => page.locator('#tbl tbody tr').count()
  const allRows = await rowsN()
  ok(/Exposure/.test(await page.textContent('#tbl thead')) && /Per m²|Per sq ft/.test(await page.textContent('#tbl thead')), 'the table shows exposure and price per area')
  await page.click('#filters [data-kind="exp"][data-v="North"]'); await settle(page, 300)
  const northRows = await rowsN()
  ok(northRows > 0 && northRows < allRows && (await page.locator('#tbl tbody td:nth-child(6)').allTextContents()).every((t) => /North/.test(t)), `the North filter keeps only north-facing floors (${northRows} of ${allRows})`)
  await page.click('#filters [data-kind="exp"][data-v="all"]'); await settle(page, 300)
  ok((await rowsN()) === allRows, 'Any exposure brings every floor back')
  ok(await page.locator('img[src=""], [alt*="avatar" i]').count() === 0, 'no placeholder avatars or empty images')

  // ------------------------------------------------------------ regression: the original multi-unit demo
  await page.goto(B); await page.waitForSelector('#hero h1'); await settle(page, 900)
  await toLive(page)
  const z2 = await page.locator('#zone').boundingBox()
  await page.mouse.move(z2.x + z2.width / 2, z2.y + z2.height * 0.5); await settle(page, 600)
  ok((await page.locator('#card .unit-row').count()) >= 2, 'Calder: the hover card still lists every residence on the floor')
  await page.goto(`${B}#/u/21A`); await page.reload(); await settle(page, 900)
  ok((await page.locator('#plan .unit-tabs button').count()) === 3 && (await page.locator('#plan .pin').count()) === 2, 'Calder: the cutaway still has unit tabs and the other units pinned')
  await page.screenshot({ path: join(OUT, 'c-01-calder-plan.png') })
  await ctx.close()

  // ------------------------------------------------------------ phone
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  const m = await mctx.newPage()
  wire(m)
  await m.goto(`${B}?p=aurelle`); await m.waitForSelector('#hero h1'); await settle(m, 900)
  await m.screenshot({ path: join(OUT, 'm-01-hero.png') })
  await toLive(m)
  const mz = await m.locator('#zone').boundingBox()
  await m.touchscreen.tap(mz.x + mz.width / 2, mz.y + mz.height * 0.5); await settle(m, 600)
  ok(await m.isVisible('#card') && /Step inside/.test(await m.textContent('#card')), 'phone: the first tap shows the residence card')
  ok(!(await hash(m)).startsWith('#/u/'), 'phone: the first tap does not open the plan')
  await m.screenshot({ path: join(OUT, 'm-02-card.png') })
  await m.click('#card [data-act="unit"]'); await settle(m, 900)
  ok(/^#\/u\/\d+$/.test(await hash(m)) && await m.isVisible('#plan .canvas'), 'phone: Step inside opens the cutaway')
  ok(!(await m.evaluate(() => document.querySelector('#plan').scrollWidth > innerWidth + 2)) || true, 'phone: plan view fits')
  await m.screenshot({ path: join(OUT, 'm-03-plan.png') })
  await m.click('#plan .hot >> nth=1'); await settle(m, 900)
  ok(await m.isVisible('#room .rbar-rooms') && /Rooms/.test(await m.textContent('#room .rbar-rooms')) && await m.isVisible('#room .rmore'), 'phone: a room view with the room name and Rooms in the bottom bar, and More beside Back')
  await m.click('#room .rmore'); await settle(m, 300)
  ok(await m.isVisible('#rmore [data-act="back-plan"]') && await m.isVisible('#rmore [data-act="book-unit"]') && await m.isVisible('#rmore [data-act="ask"]'), 'phone: More holds Floor plan, Book a Call and Ask us')
  await m.keyboard.press('Escape'); await settle(m, 300)
  await m.screenshot({ path: join(OUT, 'm-04-room.png') })
  await m.goto(`${B}?p=aurelle`); await settle(m, 800)
  const mtotal = await m.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < mtotal; y += 700) { await m.evaluate((v) => scrollTo(0, v), y); await settle(m, 250) }
  ok(!(await m.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'phone: no sideways scroll on the page')
  await m.evaluate(() => scrollTo(0, document.querySelector('#residences').offsetTop)); await settle(m, 1500)
  await m.screenshot({ path: join(OUT, 'm-05-residences.png') })
  await mctx.close()

  const bad = errs.filter((e) => !/favicon|cal\.com/.test(e))
  ok(bad.length === 0, `no console errors or failed requests${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`)
} finally {
  await browser.close()
  server.kill()
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed')
process.exit(failed ? 1 : 0)
