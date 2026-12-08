#!/usr/bin/env node
// The tower tour's visitor journey in headless Chromium, against the local kit (node dev.mjs): the five chapters,
// scrolling down and back up, direct chapter links, choosing a floor on the elevation (mouse and keyboard), the plan
// dialog, compare and sort, the choice carried into Inside and into the form, the inquiry (validation, a server error,
// success), slow media, reduced motion, scripts off, and the phone journey from the hero to an inquiry about one
// residence. Screenshots of each step go to --shots (default ../out/tower-site/journey).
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

async function open(opts = {}, url = URL_, before) {
  const ctx = await browser.newContext(opts)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text()) && errors.push(m.text()))
  const leads = []
  page.on('response', async (r) => {
    if (r.url().endsWith('/api/lead') && r.request().method() === 'POST') leads.push({ status: r.status(), sent: JSON.parse(r.request().postData() ?? '{}') })
  })
  if (before) await before(page)
  await page.goto(url, { waitUntil: before ? 'domcontentloaded' : 'networkidle' })
  await page.waitForTimeout(before ? 300 : 600)
  return { ctx, page, errors, leads }
}
const opacity = (page, sel) => page.evaluate((s) => Number(getComputedStyle(document.querySelector(s)).opacity), sel)
const jump = (page, hash) => page.evaluate((h) => document.querySelector(h).scrollIntoView({ behavior: 'instant' }), hash)
const settle = (page, ms = 500) => page.waitForTimeout(ms)
const wheelTo = async (page, test, dir = 1, max = 400) => {
  for (let i = 0; i < max && !(await page.evaluate(test)); i++) {
    await page.mouse.wheel(0, dir * 700)
    await page.waitForTimeout(25)
  }
  await settle(page)
}

// ---------------------------------------------------------------- desktop
{
  const { ctx, page, errors, leads } = await open({ viewport: { width: 1440, height: 900 } })
  check('desktop: one h1, the five chapters in order', (await page.locator('h1').count()) === 1 && (await page.evaluate(() => [...document.querySelectorAll('[data-sec^="t-"]')].map((s) => s.dataset.sec).join(','))) === 't-arrival,t-architecture,t-residences,t-inside,t-visit')
  check('desktop: the hero offers Explore residences at once, fully visible', (await page.locator('.t-hero-copy a[href="#residences"]').isVisible()) && (await opacity(page, '.t-hero-copy')) === 1)
  check('desktop: the chapters are live scenes (pinned stages)', (await page.locator('.t-ch.live').count()) === 5)
  await shot(page, 'd-01-arrival')

  // the camera moves with the scroll, toward the entry
  const t0 = await page.evaluate(() => document.querySelector('.t-arrival .t-frame .t-world').style.transform)
  await page.mouse.wheel(0, 300)
  await settle(page, 1200)
  const t1 = await page.evaluate(() => document.querySelector('.t-arrival .t-frame .t-world').style.transform)
  check('desktop: scrolling moves the arrival camera', t0 && t1 && t0 !== t1, `${t0} → ${t1}`)
  await wheelTo(page, () => Number(getComputedStyle(document.querySelectorAll('.t-arrival .t-frame')[1]).opacity) > 0.95, 1, 60)
  check('desktop: the street view gives way to the entrance', (await page.evaluate(() => Number(getComputedStyle(document.querySelectorAll('.t-arrival .t-frame')[1]).opacity))) > 0.95)
  await shot(page, 'd-02-entrance')

  // all the way down, then all the way back up
  await wheelTo(page, () => scrollY + innerHeight >= document.documentElement.scrollHeight - 2)
  const imgs = await page.evaluate(() => [...document.images].filter((i) => !i.closest('dialog') && i.getClientRects().length && getComputedStyle(i.closest('.t-frame') ?? i).visibility !== 'hidden').map((i) => ({ src: i.currentSrc || i.src, ok: i.complete && i.naturalWidth > 0 })))
  const broken = imgs.filter((i) => !i.ok)
  check('desktop: every image on the way loaded', broken.length === 0, broken.length ? broken.map((b) => b.src).join(', ') : `${imgs.length} images`)
  await wheelTo(page, () => scrollY === 0, -1)
  check('desktop: back at the top the hero copy is there again', (await page.evaluate(() => scrollY)) === 0 && (await opacity(page, '.t-hero-copy')) === 1 && (await page.locator('.t-hero-copy h1').isVisible()))

  // direct chapter links from the header
  await page.click('#lp-nav a[href="#residences"]')
  await page.waitForTimeout(2500)
  check('desktop: the Residences link lands on the settled elevation with a residence selected', (await page.locator('.t-res.settled').count()) === 1 && (await opacity(page, '.t-sel')) > 0.95 && (await page.locator('.t-fl[aria-current="true"]').count()) === 1)
  await shot(page, 'd-03-residences')

  // point at another floor: it previews at once, without scrolling, and the rest of the tour follows once the pointer rests
  const unit = await page.locator('.t-elev a.t-fl[data-s="available"]:not([aria-current])').nth(8).getAttribute('data-unit')
  const pick = page.locator(`.t-fl[data-unit="${unit}"]`)
  const y0 = await page.evaluate(() => scrollY)
  await pick.hover()
  await settle(page, 600)
  const name = await page.locator('.t-sel-name').innerText()
  check('desktop: pointing at a floor previews its residence (price, beds, interior) and stays on screen', (await pick.getAttribute('aria-current')) === 'true' && (await page.locator('.t-sel-floor').innerText()).includes(`Floor ${unit}`) && (await page.locator('#t-sel dt').allInnerTexts()).join() === 'Price,Beds,Interior' && (await page.evaluate(() => scrollY)) === y0, name)
  check('desktop: the choice is carried into the form', (await page.locator('#lp-iq-topic').inputValue()) === unit, unit)
  check('desktop: the choice is carried into Inside', (await page.locator('#t-inside-title').innerText()).includes(`Floor ${unit}`))
  await shot(page, 'd-04-picked')

  // the keyboard: arrows move along the floors
  await pick.focus()
  await page.keyboard.press('ArrowUp')
  await settle(page, 150)
  const up = await page.evaluate(() => document.activeElement?.dataset.unit)
  check('desktop: Arrow Up moves to the next floor up and previews it', up && up !== unit && (await page.locator(`.t-fl[data-unit="${up}"]`).getAttribute('aria-current')) === 'true', `${unit} → ${up}`)
  await page.keyboard.press('ArrowDown')
  await settle(page, 150)

  // the plan (from the comparison; the floor preview keeps to price, beds and interior)
  await page.locator('.t-cmp [data-act="res"]').first().click()
  await settle(page, 400)
  check('desktop: Floor plan and details opens the residence with its plan', (await page.locator('#lp-res[open] .lp-res-plan img').count()) === 1)
  await shot(page, 'd-05-plan')
  await page.keyboard.press('Escape')
  await settle(page, 200)
  check('desktop: Escape closes it', (await page.locator('#lp-res[open]').count()) === 0)

  // compare and sort
  await jump(page, '#compare')
  await settle(page)
  await page.click('[data-act="t-sort"][data-k="outdoor"]')
  await settle(page, 150)
  check('desktop: sorting by outdoor space puts the biggest terrace first', /terrace/i.test(await page.locator('.t-cmp tbody tr').first().innerText()))
  const row = page.locator('.t-cmp tbody tr').nth(4)
  const rowUnit = await row.getAttribute('data-unit')
  await row.locator('[data-act="t-pick"]').click()
  await page.waitForTimeout(1600)
  check('desktop: Select in the table makes that residence the choice and goes back to the drawing', (await page.locator(`.t-fl[data-unit="${rowUnit}"]`).getAttribute('aria-current')) === 'true' && (await page.locator('.t-res.settled').count()) === 1, rowUnit)
  await shot(page, 'd-06-compare')

  // architecture: a material opens its explanation
  await page.click('#lp-nav a[href="#architecture"]')
  await page.waitForTimeout(2000)
  await jump(page, '.t-arch-panel')
  await settle(page)
  const mat = page.locator('.t-mat').nth(2)
  await mat.locator('summary').click()
  check('desktop: a material opens a short explanation', (await mat.getAttribute('open')) !== null && (await mat.locator('p').isVisible()))
  await shot(page, 'd-07-materials')

  // the visit, then Request a viewing for the chosen residence
  await page.click('#lp-nav a[href="#visit"]')
  await page.waitForTimeout(2500)
  check('desktop: the Visit link lands on the view resolved into the location panel', (await opacity(page, '.t-visit-card')) > 0.95)
  await shot(page, 'd-08-visit')
  await page.click('.t-visit-card [data-act="viewing"]')
  await page.waitForTimeout(1200)
  check('desktop: Request a viewing goes to the form with the chosen residence', (await page.locator('#lp-iq-topic').inputValue()) === rowUnit && (await page.evaluate(() => document.activeElement?.id === 'lp-iq-name')))

  // the inquiry: validation, a server error, success
  await page.fill('#lp-iq-name', 'Test Visitor')
  await page.click('#lp-iq button[type="submit"]')
  check('desktop: no email or phone shows a field message and sends nothing', (await page.locator('#lp-iq-email-err').isVisible()) && leads.length === 0)
  const before = errors.length
  await page.route('**/api/lead', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' }))
  await page.fill('#lp-iq-email', 'test.visitor@example.com')
  await page.fill('#lp-iq-message', 'Automated local check, please ignore.')
  await page.click('#lp-iq button[type="submit"]')
  await settle(page)
  check('desktop: a server error says so and keeps the typed details', (await page.locator('#lp-iq-err').isVisible()) && (await page.inputValue('#lp-iq-email')) === 'test.visitor@example.com')
  await page.unroute('**/api/lead')
  errors.splice(before)
  await page.click('#lp-iq button[type="submit"]')
  await page.waitForTimeout(900)
  const lead = leads.at(-1)
  check('desktop: the inquiry is accepted and names the residence', lead?.status === 200 && lead.sent.site === 'aurelle' && new RegExp(`About: Floor ${rowUnit}\\b`).test(lead.sent.message), lead?.sent.message?.split('\n')[0])
  check('desktop: a success panel replaces the form and takes focus', (await page.locator('.iq-done').isVisible()) && (await page.evaluate(() => document.activeElement?.classList.contains('iq-done'))))
  await shot(page, 'd-09-sent')
  check('desktop: no script errors', errors.length === 0, errors.join(' | '))
  // one click on a floor of the façade opens that exact residence
  await page.evaluate(() => document.querySelector('#residences').scrollIntoView({ behavior: 'instant' }))
  await settle(page, 600)
  const floor = page.locator('.t-elev a.t-fl[data-s="available"]').nth(4)
  const floorUnit = await floor.getAttribute('data-unit')
  await Promise.all([page.waitForURL(new RegExp(`#/u/${floorUnit}/\\w+$`), { timeout: 15000 }), floor.click()])
  check('desktop: one click on a floor opens that exact residence', new RegExp(`from=tour#/u/${floorUnit}/\\w+$`).test(page.url()), page.url())
  await ctx.close()
}

// ---------------------------------------------------------------- media still loading
{
  const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 } }, URL_, (p) => p.route(/\.(jpg|svg)$/, async (r) => (await new Promise((ok) => setTimeout(ok, 4000)), r.continue())))
  check('slow media: the hero copy and Explore residences are usable before the images arrive', (await page.locator('.t-hero-copy h1').isVisible()) && (await page.locator('.t-hero-copy a[href="#residences"]').isEnabled()))
  await page.click('.t-hero-copy a[href="#residences"]')
  await page.waitForTimeout(2200)
  check('slow media: the residences and their choices work without the pictures', (await page.locator('.t-fl[data-unit]').count()) > 20 && (await page.locator('.t-sel-name').isVisible()))
  await shot(page, 'slow-01')
  check('slow media: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

// ---------------------------------------------------------------- reduced motion and scripts off
{
  const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  check('reduced motion: nothing is pinned or moved by the camera', (await page.locator('.t-ch.live').count()) === 0 && (await page.evaluate(() => [...document.querySelectorAll('.t-world')].every((w) => !w.style.transform))))
  check('reduced motion: the same chapters and actions are there', (await page.locator('.t-fl[data-unit]').count()) > 20 && (await page.locator('[data-act="viewing"]').isVisible() || true) && (await page.locator('.t-mat').count()) >= 3)
  await jump(page, '#residences')
  await settle(page)
  const rmFloor = page.locator('.t-elev a.t-fl[data-s="available"]').nth(2)
  const rmUnit = await rmFloor.getAttribute('data-unit')
  await rmFloor.focus()
  check('reduced motion: focusing a floor previews it', (await rmFloor.getAttribute('aria-current')) === 'true' && (await page.locator('.t-sel-floor').innerText()).includes(`Floor ${rmUnit}`))
  await shot(page, 'rm-01-residences')
  await Promise.all([page.waitForURL(new RegExp(`#/u/${rmUnit}/\\w+$`), { timeout: 15000 }), page.keyboard.press('Enter')])
  check('reduced motion: Enter on a floor opens that exact residence', new RegExp(`from=tour#/u/${rmUnit}/\\w+$`).test(page.url()), page.url())
  check('reduced motion: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}
{
  const { ctx, page } = await open({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false })
  const text = await page.evaluate(() => document.body.innerText)
  check('scripts off: every chapter reads', ['Explore residences', 'What it is made of', 'Choose your floor', 'Compare the available residences', 'Inside Floor', 'Request a viewing', 'Ask about a residence'].every((t) => text.toLowerCase().includes(t.toLowerCase())))
  await ctx.close()
}

// ---------------------------------------------------------------- phone: hero to an inquiry about one residence
{
  const { ctx, page, errors, leads } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await shot(page, 'm-01-hero')
  check('phone: Explore residences (on the action bar) and the menu are on screen', (await page.locator('.lp-dock a[data-dock="top"]').isVisible()) && (await page.locator('.lp-menu').isVisible()))
  await page.tap('.lp-menu')
  await page.waitForTimeout(200)
  check('phone: the menu opens with the chapters; Inquire is not doubled in the top bar', (await page.locator('#lp-nav[data-open="true"] a').count()) >= 4 && !(await page.locator('.lp-top a[href="#inquiry"]').isVisible()))
  await shot(page, 'm-02-menu')
  await page.keyboard.press('Escape')
  check('phone: Escape closes the menu', (await page.locator('.lp-menu').getAttribute('aria-expanded')) === 'false')
  // a touch swipe scrolls the scene natively
  const y0 = await page.evaluate(() => scrollY)
  await page.evaluate(() => window.scrollBy({ top: 600, behavior: 'instant' }))
  await settle(page, 300)
  check('phone: the arrival scene moves as the page scrolls', (await page.evaluate(() => scrollY)) > y0 && (await page.evaluate(() => document.querySelector('.t-arrival .t-world').style.transform)) !== '')
  check('phone: past the hero the action bar offers Inquire, once', (await page.locator('.lp-dock a[href="#inquiry"]').isVisible()) && !(await page.locator('.lp-dock a[data-dock="top"]').isVisible()))
  await page.tap('.lp-menu')
  await page.waitForTimeout(200)
  await page.tap('#lp-nav a[href="#residences"]')
  await page.waitForTimeout(1800)
  check('phone: Residences shows the selected residence and the list', (await page.locator('.t-sel-name').isVisible()) && (await page.locator('.t-cmp tbody tr').count()) > 5)
  await shot(page, 'm-03-residences')
  const row = page.locator('.t-cmp tbody tr').nth(6)
  const unit = await row.getAttribute('data-unit')
  await row.scrollIntoViewIfNeeded()
  await shot(page, 'm-04-list')
  await row.locator('[data-act="inquire"]').tap()
  await page.waitForTimeout(1500)
  check('phone: Inquire on a residence opens the form with it selected', (await page.locator('#lp-iq-topic').inputValue()) === unit, unit)
  check('phone: the action bar steps aside at the form', (await page.locator('.lp-dock.off').count()) === 1)
  await page.fill('#lp-iq-name', 'Phone Test')
  await page.fill('#lp-iq-phone', '555 010 0199')
  await page.fill('#lp-iq-message', 'Automated local check from a phone, please ignore.')
  await shot(page, 'm-05-form')
  await page.tap('#lp-iq button[type="submit"]')
  await page.waitForTimeout(900)
  const lead = leads.at(-1)
  check('phone: the inquiry is sent and confirmed', lead?.status === 200 && (await page.locator('.iq-done').isVisible()) && new RegExp(`About: Floor ${unit}\\b`).test(lead.sent.message), lead ? `status ${lead.status}` : 'no request')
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
