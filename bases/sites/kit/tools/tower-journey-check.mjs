#!/usr/bin/env node
// The tower website's visitor journey in headless Chromium, against the local kit (node dev.mjs): residence details,
// the inquiry (success, a server error, a missing contact), keyboard and menu, reduced motion, scripts off, scrolling
// down and back up, and that every image loaded. Screenshots of each step go to --shots (default ../out/tower-site/journey).
//   PORT=8899 KIT_FAKE_MODEL=1 node dev.mjs &   then   node tools/tower-journey-check.mjs [--base http://localhost:8899] [--pw <playwright index.mjs>]
// Submits test inquiries to the local dev server only (leads kept in memory); sends nothing anywhere else.
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d)
const BASE = opt('base', 'http://localhost:8899')
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error('this check only runs against a local dev server')
const PW = opt('pw', process.env.PLAYWRIGHT ?? '/Users/markus/automaton-premium/qa/node_modules/playwright/index.mjs')
const SHOTS = opt('shots', fileURLToPath(new URL('../../out/tower-site/journey/', import.meta.url)))
const URL_ = `${BASE}/explorer/tower/`
mkdirSync(SHOTS, { recursive: true })
const { chromium } = await import(PW)

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}
const shot = (page, name) => page.screenshot({ path: `${SHOTS}${name}.jpg`, type: 'jpeg', quality: 72 })
const browser = await chromium.launch()

async function open(opts = {}, url = URL_) {
  const ctx = await browser.newContext(opts)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text()) && errors.push(m.text()))
  const leads = []
  page.on('response', async (r) => {
    if (r.url().endsWith('/api/lead') && r.request().method() === 'POST') leads.push({ status: r.status(), body: await r.json().catch(() => null), sent: JSON.parse(r.request().postData() ?? '{}') })
  })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  return { ctx, page, errors, leads }
}

async function scrollThrough(page, step = 0.7) {
  const H = await page.evaluate(() => document.documentElement.scrollHeight)
  const vh = await page.evaluate(() => innerHeight)
  for (let y = 0; y < H; y += vh * step) {
    await page.mouse.wheel(0, vh * step)
    await page.waitForTimeout(60)
  }
  await page.waitForTimeout(500)
}

// ---------------------------------------------------------------- desktop
{
  const { ctx, page, errors, leads } = await open({ viewport: { width: 1440, height: 900 } })
  check('desktop: page shows its content before scripts finish (prerendered)', await page.evaluate(() => !document.querySelector('#app.loading') && document.querySelectorAll('[data-sec]').length >= 10))
  check('desktop: one h1 with the project name', (await page.locator('h1').count()) === 1 && /Aurelle/.test(await page.locator('h1').innerText()))
  check('desktop: hero offers Explore residences', await page.locator('.lp-hero a[href="#residences"]').isVisible())
  await shot(page, 'd-01-hero')

  // keyboard: the first Tab reaches the skip link
  await page.keyboard.press('Tab')
  check('desktop: first Tab focuses the skip link', await page.evaluate(() => document.activeElement?.classList.contains('skip')))

  // scroll the whole page down, then back up
  await scrollThrough(page)
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.rv')].filter((e) => !e.classList.contains('in')).length)
  check('desktop: every reveal block is shown after a full scroll', hidden === 0, `${hidden} hidden`)
  const imgs = await page.evaluate(() => [...document.images].filter((i) => !i.closest('dialog')).map((i) => ({ src: i.currentSrc || i.src, ok: i.complete && i.naturalWidth > 0 })))
  const broken = imgs.filter((i) => !i.ok)
  check('desktop: every image loaded', broken.length === 0, broken.length ? broken.map((b) => b.src).join(', ') : `${imgs.length} images`)
  // back up with the wheel, the way a visitor scrolls back
  for (let i = 0; i < 400 && (await page.evaluate(() => scrollY)) > 0; i++) {
    await page.mouse.wheel(0, -900)
    await page.waitForTimeout(30)
  }
  await page.waitForTimeout(700)
  check('desktop: back at the top the hero copy is visible again', await page.locator('#lp-hero-copy h1').isVisible() && (await page.evaluate(() => scrollY)) === 0)

  // residence details from the ledger
  await page.locator('#availability').scrollIntoViewIfNeeded()
  const row = page.locator('.lp-ledger tr[data-s="available"] a[data-act="res"]').first()
  const unit = await row.getAttribute('data-unit')
  await row.click()
  await page.waitForTimeout(500)
  check('desktop: Details opens the residence dialog', await page.locator('#lp-res[open]').isVisible())
  check('desktop: the dialog shows plan, size and an inquire action', (await page.locator('#lp-res .lp-res-plan img').count()) === 1 && (await page.locator('#lp-res [data-act="inquire"]').count()) === 1)
  await shot(page, 'd-02-residence')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  check('desktop: Escape closes the dialog and returns focus to the row link', !(await page.locator('#lp-res[open]').count()) && (await page.evaluate(() => document.activeElement?.dataset.act === 'res')))

  // inquire about that residence: the topic is preselected and the name field focused
  await row.click()
  await page.waitForTimeout(300)
  await page.locator('#lp-res [data-act="inquire"]').click()
  await page.waitForTimeout(1200)
  check('desktop: Inquire preselects the residence in the form', (await page.locator('#lp-iq-topic').inputValue()) === unit, `unit ${unit}`)
  check('desktop: Inquire moves focus to the first field', await page.evaluate(() => document.activeElement?.id === 'lp-iq-name'))

  // validation: no email or phone
  await page.fill('#lp-iq-name', 'Test Visitor')
  await page.click('#lp-iq button[type="submit"]')
  check('desktop: no email or phone shows a field message and sends nothing', (await page.locator('#lp-iq-email-err').isVisible()) && leads.length === 0)
  // a server failure keeps what was typed
  const errorsBefore = errors.length
  await page.route('**/api/lead', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' }))
  await page.fill('#lp-iq-email', 'test.visitor@example.com')
  await page.fill('#lp-iq-message', 'Automated local check, please ignore.')
  await page.click('#lp-iq button[type="submit"]')
  await page.waitForTimeout(500)
  check('desktop: a server error says so and keeps the typed details', (await page.locator('#lp-iq-err').isVisible()) && (await page.inputValue('#lp-iq-email')) === 'test.visitor@example.com')
  await shot(page, 'd-03-inquiry-error')
  await page.unroute('**/api/lead')
  errors.splice(errorsBefore) // the simulated 500 above logs a resource error on purpose
  await page.click('#lp-iq button[type="submit"]')
  await page.waitForTimeout(900)
  const lead = leads.at(-1)
  check('desktop: the inquiry reaches /api/lead and succeeds', lead?.status === 200 && lead?.body?.ok === true, lead ? `status ${lead.status}` : 'no request')
  check('desktop: the lead names the residence', lead && /About: Floor \d+/.test(lead.sent.message) && lead.sent.site === 'aurelle')
  check('desktop: a success panel replaces the form and takes focus', (await page.locator('.iq-done').isVisible()) && (await page.evaluate(() => document.activeElement?.classList.contains('iq-done'))))
  await shot(page, 'd-04-inquiry-sent')

  // the floor card in the climb has Inquire too
  await page.locator('#tower').scrollIntoViewIfNeeded()
  const towerBox = await page.locator('#tower').boundingBox()
  await page.evaluate((y) => scrollTo(0, y), (await page.evaluate(() => scrollY)) + towerBox.y + towerBox.height - 900 - 20)
  await page.waitForTimeout(900)
  const zone = await page.locator('#lp-zone').boundingBox()
  await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height * 0.5)
  await page.waitForTimeout(400)
  check('desktop: hovering a floor shows its card with Inquire', (await page.locator('#lp-card:not([hidden])').count()) === 1 && (await page.locator('#lp-card [data-act="inquire"]').count()) === 1)
  await shot(page, 'd-05-floor-card')
  check('desktop: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

// ---------------------------------------------------------------- reduced motion
{
  const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  check('reduced motion: the hero and climb are not pinned', await page.evaluate(() => !document.querySelector('.lp-hero.live') && !document.querySelector('.lp-tower.live')))
  check('reduced motion: nothing waits for a reveal', await page.evaluate(() => [...document.querySelectorAll('.rv')].every((e) => getComputedStyle(e).opacity === '1')))
  await page.locator('#architecture').scrollIntoViewIfNeeded()
  await shot(page, 'rm-01-architecture')
  check('reduced motion: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

// ---------------------------------------------------------------- scripts off
{
  const { ctx, page } = await open({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false })
  const text = await page.evaluate(() => document.body.innerText)
  check('scripts off: every section is readable', ['A stone base', 'Every floor', 'Amenities', 'On the water', 'Ask about a residence'].every((t) => text.includes(t)))
  await ctx.close()
}

// ---------------------------------------------------------------- phone: hero to an inquiry about one residence
{
  const { ctx, page, errors, leads } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await shot(page, 'm-01-hero')
  check('phone: header Inquire and the menu button are visible', (await page.locator('.lp-top .btn[href="#inquiry"]').isVisible()) && (await page.locator('.lp-menu').isVisible()))
  await page.tap('.lp-menu')
  await page.waitForTimeout(200)
  check('phone: the menu opens with the section links', (await page.locator('#lp-nav[data-open="true"] a').count()) >= 4)
  await shot(page, 'm-02-menu')
  await page.keyboard.press('Escape')
  check('phone: Escape closes the menu', (await page.locator('.lp-menu').getAttribute('aria-expanded')) === 'false')

  await page.tap('.lp-hero a[href="#residences"]')
  await page.waitForTimeout(1500)
  const top = await page.evaluate(() => document.querySelector('#residences').getBoundingClientRect().top)
  check('phone: Explore residences lands on the residences', Math.abs(top) < 120, `top ${Math.round(top)}`)
  check('phone: the action bar is on screen', await page.locator('.lp-dock:not(.off)').isVisible())
  await shot(page, 'm-03-residences')

  await page.locator('#availability').scrollIntoViewIfNeeded()
  const row = page.locator('.lp-ledger tr[data-s="available"] a[data-act="res"]').nth(3)
  await row.scrollIntoViewIfNeeded()
  const unit = await row.getAttribute('data-unit')
  await row.tap()
  await page.waitForTimeout(600)
  check('phone: Details opens the residence sheet', await page.locator('#lp-res[open]').isVisible())
  await shot(page, 'm-04-residence')
  await page.locator('#lp-res [data-act="inquire"]').scrollIntoViewIfNeeded()
  await page.locator('#lp-res [data-act="inquire"]').tap()
  await page.waitForTimeout(1300)
  check('phone: the form has that residence selected', (await page.locator('#lp-iq-topic').inputValue()) === unit, `unit ${unit}`)
  check('phone: the action bar steps aside at the form', (await page.locator('.lp-dock.off').count()) === 1)
  await page.fill('#lp-iq-name', 'Phone Test')
  await page.fill('#lp-iq-phone', '555 010 0199')
  await page.fill('#lp-iq-message', 'Automated local check from a phone, please ignore.')
  await shot(page, 'm-05-form')
  await page.tap('#lp-iq button[type="submit"]')
  await page.waitForTimeout(900)
  const lead = leads.at(-1)
  check('phone: the inquiry is sent and confirmed', lead?.status === 200 && (await page.locator('.iq-done').isVisible()), lead ? `status ${lead.status}` : 'no request')
  await shot(page, 'm-06-sent')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  check('phone: no sideways scroll', overflow <= 0, `${overflow}px`)
  check('phone: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed; screenshots in ${SHOTS}`)
process.exit(failed.length ? 1 : 0)
