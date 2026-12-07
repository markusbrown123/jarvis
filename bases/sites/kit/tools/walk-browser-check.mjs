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
const server = spawn('node', ['dev.mjs'], { cwd: KIT, env: { ...process.env, PORT: String(PORT), KIT_FAKE_MODEL: '1' }, stdio: 'ignore' })
const B = `http://localhost:${PORT}/explorer/walk/`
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

// the tower: floor, residence, room, then walk, and back
const ROOT = B.replace('walk/', '')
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
ok(errs.length === 0, 'no console errors or failed requests' + (errs.length ? ': ' + errs.join(' | ') : ''))
await browser.close()
server.kill()
console.log(failed ? `\n${failed} FAILED` : '\nall passed')
process.exit(failed ? 1 : 0)
