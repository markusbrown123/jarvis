#!/usr/bin/env node
// Drives the walk page in a real browser against the local kit: floors, arrow keys and WASD, the video
// transition, deep links, the Furman tab, a phone width. Needs Playwright (PLAYWRIGHT_FROM, default the
// automaton-premium qa/ folder) and the Ridge Rd media staged (node tools/walk.mjs stage). Writes shots to --out.
//   node tools/walk-browser-check.mjs [--out /tmp/walkqa]
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const argv = process.argv.slice(2)
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : '/tmp/walkqa'
mkdirSync(OUT, { recursive: true })
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? join(homedir(), 'automaton-premium/qa/'))('playwright')

const PORT = 8800 + Math.floor(Math.random() * 90)
const server = spawn('node', ['dev.mjs'], { cwd: KIT, env: { ...process.env, PORT: String(PORT), KIT_FAKE_MODEL: '1', BOOKING_URL_WALKTHROUGHS: 'https://cal.com/example/walkthrough-demo', BOOKING_URL_CALDER: 'https://cal.com/example/private-tour' }, stdio: 'ignore' })
const B = `http://localhost:${PORT}/explorer/walk/?internal`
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
  console.log('note: system Chrome not found; the bundled Chromium may not play the H.264 draft clips')
}
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errs = []
page.on('pageerror', (e) => errs.push(e.message))
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
page.on('requestfailed', (r) => errs.push('request failed ' + r.url()))
await page.context().route('https://cal.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'booking page stand-in' }))
const room = () => page.textContent('.room')
const settle = () => page.waitForTimeout(1100)
const open = async (hash) => {
  await page.goto(B + hash)
  await page.waitForSelector('.room:not(:empty)')
  await page.waitForTimeout(900)
}

await open('')
ok((await room()) === 'Front of the house', 'starts at the front of the house')
await page.screenshot({ path: join(OUT, '01-start.png') })
await page.click('.lvl[data-level="main"]'); await settle()
ok((await room()) === 'Entry', 'clicking the Inside floor goes to the Entry')
await page.click('.lvl[data-level="grounds"]'); await settle()
ok((await room()) === 'Front of the house', 'clicking the Grounds floor goes back outside')
const route = [['ArrowUp', 'Entry'], ['w', 'Stair hall'], ['ArrowUp', 'Hall toward the living space'], ['a', 'Study'], ['d', 'Hall toward the living space'], ['d', 'Powder room'], ['s', 'Hall toward the living space'], ['ArrowUp', 'Family room'], ['ArrowDown', 'Hall toward the living space'], ['ArrowUp', 'Family room'], ['w', 'Fireplace wall'], ['w', 'Sitting room'], ['w', 'Billiard room']]
for (const [k, want] of route) {
  await page.keyboard.press(k); await settle()
  ok((await room()) === want, `${k} -> ${want}`)
}
await page.screenshot({ path: join(OUT, '02-billiard.png') })
await page.keyboard.press('w'); await settle()
ok((await room()) === 'Billiard room' && (await page.isDisabled('.pb-forward')), 'forward at the end of the route stays put, button disabled')
ok((await page.evaluate(() => location.hash)) === '#/ridge-rd/billiard', 'the address tracks the room')
await page.keyboard.press('s'); await page.keyboard.press('s'); await page.keyboard.press('s'); await page.waitForTimeout(3500)
ok((await room()) === 'Fireplace wall', 'quick presses never lock the walk (one is held while a move plays)')
await open('#/ridge-rd/powder')
ok((await room()) === 'Powder room', 'a deep link opens its room')
await page.screenshot({ path: join(OUT, '03-powder-portrait.png') })

await open('#/ridge-rd/exterior')
await page.keyboard.press('v')
ok((await page.getAttribute('.vtog', 'aria-pressed')) === 'true', 'V turns video transitions on')
await page.keyboard.press('w'); await page.waitForTimeout(900)
const clip = await page.evaluate(() => ({ show: document.querySelector('.clip').classList.contains('show'), t: document.querySelector('.clip').currentTime }))
ok(clip.show && clip.t > 0.3, 'the draft clip plays on the forward move')
await page.screenshot({ path: join(OUT, '04-clip.png') })
await page.keyboard.press('v')

await page.click('[data-tour="furman-st"]'); await page.waitForTimeout(1500)
ok((await room()) === 'Building entrance', 'the Furman tab opens at the building entrance')
ok(!(await page.isVisible('.badge')), 'real Furman photos carry no placeholder badge')
await page.screenshot({ path: join(OUT, '05-furman.png') })
await page.keyboard.press('v'); await page.keyboard.press('w'); await page.waitForTimeout(700)
const fclip = await page.evaluate(() => ({ show: document.querySelector('.clip').classList.contains('show'), t: document.querySelector('.clip').currentTime, src: document.querySelector('.clip').currentSrc }))
ok(fclip.show && fclip.t > 0.3 && fclip.src.includes('furman-st/t-01.mp4'), 'Furman: the entrance-to-dining transition clip plays')
await page.waitForTimeout(5200)
await page.keyboard.press('v'); await settle()
ok((await room()) === 'Dining area and stair', 'Furman: the clip lands on the dining area')
const fur = [['w', 'Kitchen'], ['w', 'Kitchen and living area'], ['w', 'Terrace'], ['s', 'Kitchen and living area'], ['s', 'Kitchen'], ['s', 'Dining area and stair'], ['a', 'Living room'], ['w', 'Primary bedroom'], ['w', 'Primary bathroom'], ['w', 'Soaking tub and shower'], ['s', 'Primary bathroom'], ['s', 'Primary bedroom'], ['s', 'Living room'], ['d', 'Sitting room'], ['a', 'Living room'], ['a', 'Bedroom'], ['w', 'Bathroom']]
for (const [k, want] of fur) {
  await page.keyboard.press(k); await settle()
  ok((await room()) === want, `Furman: ${k} -> ${want}`)
}
await page.screenshot({ path: join(OUT, '05b-furman-bath.png') })
const gap = await page.evaluate(() => {
  const l = document.querySelector('.levels').getBoundingClientRect(), h = document.querySelector('.room').getBoundingClientRect()
  const eye = document.querySelector('.hud .eyebrow')?.getBoundingClientRect() ?? h
  return Math.round(eye.top - l.bottom)
})
ok(gap >= 0, 'Furman: the floors and rooms panel stops above the room title (' + gap + 'px clear)')
for (const [lv, want] of [['roof', 'Roof terrace'], ['amenities', 'Fitness center'], ['lower', 'Living room'], ['entry', 'Dining area and stair'], ['grounds', 'Building entrance']]) {
  await page.click(`.lvl[data-level="${lv}"]`); await settle()
  ok((await room()) === want, `Furman: the ${lv} floor opens ${want}`)
}
await page.click('.lvl[data-level="amenities"]'); await settle()
await page.keyboard.press('w'); await settle(); await page.keyboard.press('w'); await settle()
ok((await room()) === "Children's playroom", 'Furman: the amenities run ends at the playroom')
await page.click('.disc summary')
ok((await page.textContent('.disc')).includes('Internal practice sample') && (await page.isVisible('.disc .note')), 'the Furman disclosure says internal practice sample')
await page.screenshot({ path: join(OUT, '05c-furman-disclosure.png') })
const broken = await page.evaluate(async () => {
  const bad = []
  for (const im of document.querySelectorAll('img')) if (im.complete && im.naturalWidth === 0 && im.src) bad.push(im.src)
  return bad
})
ok(broken.length === 0, 'Furman: no broken images on the page' + (broken.length ? ': ' + broken.join(', ') : ''))
await page.goto(B + '#/furman-st/gym'); await page.waitForSelector('.room:not(:empty)'); await page.waitForTimeout(900)
ok((await room()) === 'Fitness center', 'a Furman deep link opens its room')

// the public walk shows only the concept towers: the real-listing tours stay behind ?internal
await page.goto(B.replace('?internal', '') + '#/ridge-rd/entry'); await page.waitForSelector('.room:not(:empty)'); await page.waitForTimeout(900)
const pubTabs = (await page.locator('.tabs button').allTextContents()).join('|')
ok(!/ridge|furman/i.test(pubTabs + (await page.textContent('body'))), 'the public walk shows no real-listing tabs or names, even from an old deep link')
await page.goto(B.replace('?internal', '')); await page.waitForSelector('.room:not(:empty)'); await page.waitForTimeout(900)
ok((await page.locator('.tabs button').count()) === 2, 'the public walk opens on the concept towers only')

// the tower: floor, residence, room, then walk, and back
const ROOT = B.replace('walk/?internal', '')
await page.goto(ROOT + '#/u/21A'); await page.waitForSelector('#plan:not([hidden]) [data-walk]')
ok((await page.textContent('#plan [data-walk]')).includes('Walk this residence'), 'the floor plan of unit 21A offers Walk this residence')
await page.screenshot({ path: join(OUT, '07-explorer-plan.png') })
await page.click('#plan .hot[data-room="primary"]'); await page.waitForSelector('#room:not([hidden]) .room-img'); await page.waitForTimeout(600)
ok((await page.getAttribute('#room [data-walk]', 'href')).endsWith('walk/#/calder-21A/primary'), 'the room view links the walk to this very room')
await page.screenshot({ path: join(OUT, '08-explorer-room.png') })
await page.click('#room [data-walk]'); await page.waitForSelector('.room:not(:empty)'); await page.waitForTimeout(1200)
ok((await room()) === 'Primary Bedroom', 'the walk opens in the room you were looking at')
ok(await page.isVisible('.badge'), 'the placeholder badge shows on the tower walk')
ok((await page.getAttribute('.tabs [data-tower="calder"]', 'aria-pressed')) === 'true', 'the Calder tab is the selected one')
await page.screenshot({ path: join(OUT, '09-tower-walk.png') })
await page.keyboard.press('d'); await settle()
ok((await room()) === 'Primary Bath', 'D from the primary bedroom turns right into the bath')
await page.keyboard.press('s'); await settle(); await page.keyboard.press('s'); await settle()
ok((await room()) === 'Living & Kitchen', 'S S walks back to the living room')
ok((await page.getAttribute('.backlink', 'href')).endsWith('#/u/21A/living'), 'the back link returns to this residence and room')
await page.click('.backlink'); await page.waitForSelector('#room:not([hidden]) .room-img'); await page.waitForTimeout(500)
ok((await page.textContent('#room h2')) === 'Living & Kitchen', 'back in the explorer, in the same room')
await page.goto(B + '#/ridge-rd/entry'); await page.waitForSelector('.room:not(:empty)'); await page.waitForTimeout(900)
await page.click('.tabs [data-tower="calder"]'); await page.waitForTimeout(1500)
ok(/^#\/calder-\d+[A-Z]\//.test(await page.evaluate(() => location.hash)) && (await room()).length > 0, 'the Calder tab opens a residence that is on sale')
await page.goto(B + '#/calder-99Z/living'); await page.waitForSelector('.room:not(:empty)'); await page.waitForTimeout(900)
ok((await page.evaluate(() => location.hash)).includes('ridge-rd') || (await room()).length > 0, 'an unknown residence falls back instead of breaking')


// ---- the room graph: what each room is, the doors out, the plan with pins, and Book a Call on every view
await open('#/ridge-rd/exterior')
ok((await page.textContent('.chips')).includes('Outdoors'), 'graph: the exterior is tagged Outdoors')
ok((await page.textContent('.facing')).includes('front door'), 'graph: the view says which way it looks')
ok((await page.textContent('.conn')).includes('Entry hall'), 'graph: the exterior lists the entry hall as connected')
await page.click('.conn button:has-text("Entry hall")'); await settle()
ok((await room()) === 'Stair hall', 'graph: a connection jumps to that room\'s best view (the stair hall)')
await page.goto(B + '#/ridge-rd/entry'); await page.waitForSelector('.room:not(:empty)'); await page.waitForTimeout(900)
ok(await page.isVisible('.facing .linkbtn'), 'graph: a room viewed from a side angle offers its best view')
await page.click('.facing .linkbtn'); await settle()
ok((await room()) === 'Stair hall', 'graph: the best-view link goes there')
ok((await page.textContent('.conn')).includes('Dining room') && (await page.textContent('.conn')).includes('no photo'), 'graph: a room nobody photographed is listed as no photo, not a link')
await page.keyboard.press('p'); await page.waitForTimeout(400)
ok(await page.isVisible('.plan') && (await page.locator('.plan-svg .cell.go').count()) === 6, 'plan: Ridge Rd draws a labelled schematic with 6 photographed rooms')
ok((await page.textContent('.plan-note')).includes('not to scale'), 'plan: the schematic says it is not to scale')
await page.screenshot({ path: join(OUT, '11-ridge-plan.png') })
await page.click('.plan-svg .cell.go:has-text("Study")'); await settle()
ok((await room()) === 'Study', 'plan: clicking a room on the schematic walks there')
await page.keyboard.press('Escape')
ok(!(await page.isVisible('.plan')), 'plan: Escape closes it')

await page.click('[data-tour="furman-st"]'); await page.waitForTimeout(1200)
await page.click('.lvl[data-level="lower"]'); await settle()
await page.click('.planbtn'); await page.waitForTimeout(500)
const pins = await page.locator('.plan .pin').count()
ok(pins === 6, 'plan: Furman lower level has 6 pins on its own floor plan (' + pins + ')')
const planImg = await page.evaluate(() => { const i = document.querySelector('.plan-img img'); return { w: i?.naturalWidth, ok: i?.complete } })
ok(planImg.ok && planImg.w === 1536, 'plan: the listing\'s floor plan image loads')
ok((await page.textContent('.plan-note')).includes("floor plan"), 'plan: labelled as the listing\'s floor plan')
await page.screenshot({ path: join(OUT, '12-furman-plan.png') })
await page.click('.plan .pin[aria-label="Master bedroom"]'); await settle()
ok((await room()) === 'Primary bedroom', 'plan: tapping the Master bedroom pin walks to the primary bedroom')
ok((await page.getAttribute('.plan .pin[aria-label="Master bedroom"]', 'aria-current')) === 'true', 'plan: the pin for the room you are in is marked')
await page.click('.plan [data-act="plan-close"]')
ok((await page.textContent('.chips')).includes('16\' 0" x 13\' 11"'), 'graph: the master bedroom shows the plan\'s own size')
await page.click('.lvl[data-level="amenities"]'); await settle()
ok(await page.isDisabled('.planbtn'), 'plan: a level with no plan disables the button')

const popupNote = async (sel) => {
  const [pop] = await Promise.all([page.waitForEvent('popup', { timeout: 4000 }), page.click(sel)])
  await pop.waitForURL(/cal\.com/, { timeout: 4000 })
  const u = new URL(pop.url())
  await pop.close()
  return u
}
await open('#/ridge-rd/study')
const bk1 = await popupNote('.book')
ok(bk1.hostname === 'cal.com' && bk1.searchParams.get('notes')?.includes('Study'), 'book: Ridge Rd view opens the booking link noting the room (' + bk1.searchParams.get('notes') + ')')
await page.click('[data-tour="furman-st"]'); await page.waitForTimeout(1500)
await page.keyboard.press('w'); await settle()
const bk2 = await popupNote('.book')
ok(bk2.searchParams.get('notes')?.includes('Dining area and stair'), 'book: Furman view notes its room (' + bk2.searchParams.get('notes') + ')')
await page.goto(B + '#/calder-21A/primary'); await page.waitForSelector('.room:not(:empty)'); await page.waitForTimeout(1100)
const bk3 = await popupNote('.book')
ok(/Interested in Residence A.*Primary Bedroom/.test(bk3.searchParams.get('notes') ?? ''), 'book: the tower walk notes the residence and the room (' + bk3.searchParams.get('notes') + ')')
ok((await page.textContent('.chips')).includes('Bedroom') && (await page.textContent('.conn')).includes('shares a wall'), 'graph: a tower residence gets kinds and shared-wall connections from its plan')
await page.keyboard.press('p'); await page.waitForTimeout(400)
ok((await page.locator('.plan-svg .cell').count()) >= 5, 'plan: the tower residence draws its rooms from the plan')
await page.screenshot({ path: join(OUT, '13-tower-walk-plan.png') })
await page.keyboard.press('Escape')

// no Cal.com link yet: the same button hands the question to the assistant
const bare = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await bare.route('**/api/site*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ site: 'walkthroughs', name: 'x', greeting: 'hi', suggestions: [], booking: { label: 'Book' } }) }))
await bare.goto(B + '#/ridge-rd/powder'); await bare.waitForSelector('.room:not(:empty)'); await bare.waitForTimeout(1500)
await bare.click('.book'); await bare.waitForTimeout(600)
const opened = await bare.evaluate(() => !document.querySelector('[data-ui="automaton-kit"]').shadowRoot.querySelector('.panel').hidden)
ok(opened, 'book: with no Cal.com link the button opens the assistant')
await bare.close()

// the tower explorer's room view: Book a Call, and A / D change room
await page.goto(ROOT + '#/u/21A/living'); await page.waitForSelector('#room:not([hidden]) .room-img'); await page.waitForTimeout(700)
ok(await page.isVisible('#room .book-top'), 'tower: the room view has Book a Call')
await page.keyboard.press('d'); await page.waitForTimeout(600)
ok((await page.textContent('#room h2')) === 'Primary Bedroom', 'tower: D steps to the next room (A back)')
await page.keyboard.press('a'); await page.waitForTimeout(600)
ok((await page.textContent('#room h2')) === 'Living & Kitchen', 'tower: A steps back')
const bk4 = await popupNote('#room .book-top')
ok(/Interested in Residence A/.test(bk4.searchParams.get('notes') ?? ''), 'tower: Book a Call in the room view carries the unit')
await page.screenshot({ path: join(OUT, '14-tower-room-book.png') })

const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
await phone.goto(B); await phone.waitForSelector('.room:not(:empty)'); await phone.waitForTimeout(900)
await phone.tap('.pb-forward'); await phone.waitForTimeout(1200)
ok((await phone.textContent('.room')) === 'Entry', 'phone: tapping forward walks to the Entry')
await phone.screenshot({ path: join(OUT, '06-phone.png') })
await phone.goto(B + '#/furman-st/living'); await phone.waitForSelector('.room:not(:empty)'); await phone.waitForTimeout(1000)
ok((await phone.textContent('.room')) === 'Living room', 'phone: a Furman deep link opens')
ok(!(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'phone: the Furman walk does not scroll sideways')
await phone.screenshot({ path: join(OUT, '06b-phone-furman.png') })
await phone.goto(B + '#/calder-21A/primary'); await phone.waitForSelector('.room:not(:empty)'); await phone.waitForTimeout(1000)
await phone.screenshot({ path: join(OUT, '10-phone-tower.png') })
const over = await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth)
ok(!over, 'phone: the tower walk does not scroll sideways')

await phone.goto(B + '#/furman-st/living'); await phone.waitForSelector('.room:not(:empty)'); await phone.waitForTimeout(1000)
const vis = async (sel) => phone.evaluate((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return !!r && r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }, sel)
ok(await vis('.book'), 'phone: Book a Call is on screen in the walk')
ok(await vis('.planbtn'), 'phone: the Plan button is on screen')
await phone.screenshot({ path: join(OUT, '15-phone-graph.png') })
await phone.tap('.planbtn'); await phone.waitForTimeout(600)
ok((await phone.locator('.plan .pin').count()) === 6 && (await vis('.plan')), 'phone: the plan opens with its pins inside the screen')
await phone.screenshot({ path: join(OUT, '16-phone-plan.png') })
await phone.tap('.plan .pin[aria-label="Master bedroom"]'); await phone.waitForTimeout(1200)
ok((await phone.textContent('.room')) === 'Primary bedroom', 'phone: tapping a pin walks there')
await phone.tap('.plan [data-act="plan-close"]')
const [ppop] = await Promise.all([phone.waitForEvent('popup', { timeout: 4000 }), phone.tap('.book')])
await ppop.waitForURL(/cal\.com/, { timeout: 4000 })
ok(new URL(ppop.url()).searchParams.get('notes')?.includes('Primary bedroom'), 'phone: Book a Call carries the room')
await ppop.close()
await phone.goto(ROOT + '#/u/21A/living'); await phone.waitForSelector('#room:not([hidden]) .room-img'); await phone.waitForTimeout(800)
ok(await vis('#room .book-top'), 'phone: Book a Call is on screen in the tower room view')
ok((await vis('#room [data-act="close"]')) && (await vis('#room [data-act="back-plan"]')) && (await vis('#room .unit-toggle')), 'phone: the room view keeps Back, Close and the ft/m toggle on screen beside Book a Call')
ok(!(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'phone: the tower room view does not scroll sideways')
await phone.screenshot({ path: join(OUT, '17-phone-tower-room.png') })
ok(errs.length === 0, 'no console errors or failed requests' + (errs.length ? ': ' + errs.join(' | ') : ''))
await browser.close()
server.kill()
console.log(failed ? `\n${failed} FAILED` : '\nall passed')
process.exit(failed ? 1 : 0)
