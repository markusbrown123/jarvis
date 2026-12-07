#!/usr/bin/env node
// The client template's visitor journey in headless Chromium, against the local kit (node dev.mjs): menu and keyboard,
// every page and case study answering, scrolling down and back up, images, the work filter, the gallery lightbox,
// reduced motion, scripts off, and the inquiry (validation, a server error, success) from a project to the contact form.
// Screenshots of each step go to --shots (default ../out/studio/journey).
//   PORT=8899 KIT_FAKE_MODEL=1 node dev.mjs &   then   node tools/studio-journey-check.mjs [--base http://localhost:8899] [--pw <playwright index.mjs>]
// Submits test inquiries to the local dev server only (leads kept in memory); sends nothing anywhere else.
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d)
const BASE = opt('base', 'http://localhost:8899')
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error('this check only runs against a local dev server')
const PW = opt('pw', process.env.PLAYWRIGHT ?? '/Users/markus/automaton-premium/qa/node_modules/playwright/index.mjs')
const SHOTS = opt('shots', fileURLToPath(new URL('../../out/studio/journey/', import.meta.url)))
const SITE = JSON.parse(readFileSync(new URL('../studio/sample/site.json', import.meta.url), 'utf8'))
const ROOT = `${BASE}${SITE.base ?? '/studio/'}`
mkdirSync(SHOTS, { recursive: true })
const { chromium } = await import(PW)

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}
const shot = (page, name) => page.screenshot({ path: `${SHOTS}${name}.jpg`, type: 'jpeg', quality: 72 })
const browser = await chromium.launch()

async function open(opts = {}, path = '') {
  const ctx = await browser.newContext(opts)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text()) && errors.push(m.text()))
  const leads = []
  page.on('response', async (r) => {
    if (r.url().endsWith('/api/lead') && r.request().method() === 'POST') leads.push({ status: r.status(), sent: JSON.parse(r.request().postData() ?? '{}') })
  })
  await page.goto(ROOT + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  return { ctx, page, errors, leads }
}

async function scrollDownAndBack(page) {
  const vh = await page.evaluate(() => innerHeight)
  for (let i = 0; i < 200 && (await page.evaluate(() => scrollY + innerHeight < document.documentElement.scrollHeight - 2)); i++) {
    await page.mouse.wheel(0, vh * 0.7)
    await page.waitForTimeout(50)
  }
  await page.waitForTimeout(500)
  const hidden = await page.evaluate(() => (document.documentElement.classList.contains('st-anim') ? [...document.querySelectorAll('.rv')].filter((e) => !e.classList.contains('in')).length : 0))
  const broken = await page.evaluate(() => [...document.images].filter((i) => !i.closest('dialog') && i.getClientRects().length && !(i.complete && i.naturalWidth > 0)).map((i) => i.currentSrc || i.src))
  for (let i = 0; i < 300 && (await page.evaluate(() => scrollY)) > 0; i++) {
    await page.mouse.wheel(0, -900)
    await page.waitForTimeout(30)
  }
  await page.waitForTimeout(400)
  return { hidden, broken, top: await page.evaluate(() => scrollY) }
}

const pages = ['', 'services/', 'work/', 'contact/', ...SITE.projects.map((p) => `work/${p.slug}/`)]

// ---------------------------------------------------------------- desktop: every page
{
  const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 } })
  for (const p of pages) {
    const res = await page.goto(ROOT + p, { waitUntil: 'networkidle' })
    const h1 = await page.locator('h1').count()
    const { hidden, broken, top } = await scrollDownAndBack(page)
    check(`desktop /${p}: 200, one h1, every block shown, displayed images loaded, back at the top`, res.status() === 200 && h1 === 1 && hidden === 0 && broken.length === 0 && top === 0, `status ${res.status()}, h1 ${h1}, hidden ${hidden}, broken ${broken.join(' ') || 0}`)
  }
  // every internal link answers
  await page.goto(ROOT, { waitUntil: 'networkidle' })
  const hrefs = new Set()
  for (const p of pages) {
    await page.goto(ROOT + p, { waitUntil: 'domcontentloaded' })
    for (const h of await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href))) if (h.startsWith(ROOT)) hrefs.add(h.split('#')[0])
  }
  const bad = []
  for (const h of hrefs) {
    const r = await page.request.get(h)
    if (r.status() !== 200) bad.push(`${h} ${r.status()}`)
  }
  check('desktop: every link inside the site answers 200', bad.length === 0, bad.join(', ') || `${hrefs.size} links`)

  // keyboard: the skip link comes first and moves to main
  await page.goto(ROOT, { waitUntil: 'networkidle' })
  await page.keyboard.press('Tab')
  check('desktop: first Tab focuses the skip link', await page.evaluate(() => document.activeElement?.classList.contains('st-skip')))
  await shot(page, 'd-01-home')

  // the work filter
  await page.goto(ROOT + 'work/', { waitUntil: 'networkidle' })
  const chip = page.locator('[data-filter]:not([data-filter=""])').first()
  const cat = await chip.getAttribute('data-filter')
  await chip.click()
  const shown = await page.evaluate(() => [...document.querySelectorAll('[data-grid] > li')].filter((l) => !l.hidden).map((l) => l.dataset.cat))
  check('desktop: a filter shows only its projects and marks itself pressed', shown.length > 0 && shown.every((c) => c === cat) && (await chip.getAttribute('aria-pressed')) === 'true', `${cat}: ${shown.length}`)
  await shot(page, 'd-02-work-filtered')
  await page.locator('[data-filter=""]').click()
  check('desktop: All brings every project back', (await page.locator('[data-grid] > li:not([hidden])').count()) === SITE.projects.length)

  // the gallery on the case study with several photos
  const many = SITE.projects.find((p) => (p.gallery ?? []).length > 1) ?? SITE.projects[0]
  await page.goto(`${ROOT}work/${many.slug}/`, { waitUntil: 'networkidle' })
  const first = page.locator('a[data-gallery]').nth(1)
  await first.scrollIntoViewIfNeeded()
  await first.click()
  await page.waitForTimeout(400)
  check('desktop: a gallery photo opens the lightbox', await page.locator('dialog.gx[open]').isVisible())
  const before = await page.locator('dialog.gx .gx-count').innerText()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(200)
  check('desktop: the arrow key moves to the next photo', (await page.locator('dialog.gx .gx-count').innerText()) !== before, before)
  await shot(page, 'd-03-lightbox')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  check('desktop: Escape closes the lightbox', (await page.locator('dialog.gx[open]').count()) === 0)

  // the case study's call to action carries the project type to the contact form
  const cta = page.locator('a[href*="contact/?topic="]').first()
  const want = new URL(await cta.getAttribute('href'), ROOT).searchParams.get('topic')
  await Promise.all([page.waitForURL(/contact\/\?topic=/, { timeout: 5000 }).catch(() => {}), cta.click()])
  await page.waitForLoadState('networkidle')
  check('desktop: the case study CTA preselects its project type', (await page.locator('#st-iq-topic').inputValue()) === want, want)
  check('desktop: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

// ---------------------------------------------------------------- desktop: the case study's before and after
const cmp = SITE.projects.find((p) => p.compare)
if (cmp) {
  const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 } }, `work/${cmp.slug}/`)
  const order = await page.evaluate(() => [...document.querySelectorAll('.st-case-cover, [data-cmp], .st-band, .st-next')].map((e) => e.className.split(' ')[0]))
  check('case study: project image, then the before and after, then the inquiry action, then the next project', order.join(',') === 'st-case-cover,st-cmp,st-band,st-next', order.join(','))
  const fig = page.locator('[data-cmp]')
  await fig.scrollIntoViewIfNeeded()
  check('before and after: the slider is on and starts at the middle', (await fig.evaluate((f) => f.classList.contains('on') && f.style.getPropertyValue('--x'))) === '50%')
  await page.locator('.st-cmp-range').focus()
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowLeft')
  const kx = await fig.evaluate((f) => f.style.getPropertyValue('--x'))
  check('before and after: the arrow keys move the line', kx === '30%', kx)
  await page.keyboard.press('End')
  check('before and after: End shows the whole before photo, with a spoken value', (await page.locator('.st-cmp-range').getAttribute('aria-valuetext')) === '100% before')
  const box = await fig.boundingBox()
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2, { steps: 6 })
  await page.mouse.up()
  const mx = parseFloat(await fig.evaluate((f) => f.style.getPropertyValue('--x')))
  check('before and after: dragging moves the line', Math.abs(mx - 25) <= 2, `${mx}%`)
  check('before and after: both photos load', await page.evaluate(() => [...document.querySelectorAll('[data-cmp] img')].every((i) => i.complete && i.naturalWidth > 0)))
  await shot(page, 'd-03b-before-after')
  check('before and after: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

// ---------------------------------------------------------------- desktop: the inquiry
{
  const { ctx, page, errors, leads } = await open({ viewport: { width: 1440, height: 900 } }, 'contact/?topic=extensions')
  await page.fill('#st-iq-name', 'Test Visitor')
  await page.click('#st-iq button[type="submit"]')
  check('inquiry: no email or phone shows a field message and sends nothing', (await page.locator('#st-iq-email-err').isVisible()) && leads.length === 0)
  const errorsBefore = errors.length
  await page.route('**/api/lead', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' }))
  await page.fill('#st-iq-email', 'test.visitor@example.com')
  await page.fill('#st-iq-message', 'Automated local check, please ignore.')
  await page.click('#st-iq button[type="submit"]')
  await page.waitForTimeout(500)
  check('inquiry: a server error says so and keeps the typed details', (await page.locator('#st-iq-err').isVisible()) && (await page.inputValue('#st-iq-email')) === 'test.visitor@example.com')
  await shot(page, 'd-04-inquiry-error')
  await page.unroute('**/api/lead')
  errors.splice(errorsBefore) // the simulated 500 logs a resource error on purpose
  await page.click('#st-iq button[type="submit"]')
  await page.waitForTimeout(900)
  const lead = leads.at(-1)
  check('inquiry: the real backend accepts it (200)', lead?.status === 200, lead ? `status ${lead.status}` : 'no request')
  check('inquiry: the lead names the site and the project type', lead?.sent.site === SITE.inquiry.site && /About: Extensions/.test(lead?.sent.message ?? ''), lead?.sent.message?.split('\n')[0])
  check('inquiry: a success panel replaces the form and takes focus', (await page.locator('.iq-done').isVisible()) && (await page.evaluate(() => document.activeElement?.classList.contains('iq-done'))))
  await shot(page, 'd-05-inquiry-sent')
  check('inquiry: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

// ---------------------------------------------------------------- reduced motion and scripts off
{
  const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  check('reduced motion: nothing waits for a reveal', await page.evaluate(() => [...document.querySelectorAll('.rv')].every((e) => getComputedStyle(e).opacity === '1')))
  check('reduced motion: the hero photo does not animate', await page.evaluate(() => getComputedStyle(document.querySelector('.st-hero-media img')).animationName === 'none'))
  check('reduced motion: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}
{
  const { ctx, page } = await open({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false })
  const vis = await page.evaluate(() => [...document.querySelectorAll('.rv')].every((e) => getComputedStyle(e).opacity === '1'))
  check('scripts off: the home page is fully readable', vis && (await page.locator('h1').isVisible()))
  await page.goto(ROOT + 'contact/', { waitUntil: 'networkidle' })
  check('scripts off: the contact page still shows the form', await page.locator('#st-iq').isVisible())
  if (cmp) {
    await page.goto(`${ROOT}work/${cmp.slug}/`, { waitUntil: 'networkidle' })
    const panes = await page.locator('[data-cmp] .st-cmp-pane').evaluateAll((ps) => ps.map((p) => p.getBoundingClientRect().width))
    check('scripts off: before and after sit side by side, both whole', panes.length === 2 && panes.every((w) => w > 400), panes.map(Math.round).join(','))
  }
  await ctx.close()
}

// ---------------------------------------------------------------- phone: home to an inquiry about a project
{
  const { ctx, page, errors, leads } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await shot(page, 'm-01-hero')
  check('phone: the menu button and the call to action are visible', (await page.locator('.st-menu').isVisible()) && (await page.locator('.st-hero .st-btn').first().isVisible()))
  await page.tap('.st-menu')
  await page.waitForTimeout(250)
  check('phone: the menu opens with the page links', (await page.locator('#st-nav[data-open="true"] a').count()) >= 4)
  await shot(page, 'm-02-menu')
  await page.keyboard.press('Escape')
  check('phone: Escape closes the menu and returns focus', (await page.locator('.st-menu').getAttribute('aria-expanded')) === 'false' && (await page.evaluate(() => document.activeElement?.classList.contains('st-menu'))))

  await Promise.all([page.waitForURL(/\/work\/[^/]+\/$/, { timeout: 5000 }).catch(() => {}), page.tap('.st-hero-feat')])
  await page.waitForLoadState('networkidle')
  check('phone: the featured project opens its case study', /\/work\/[^/]+\/$/.test(page.url()), page.url())
  await shot(page, 'm-03-case')
  const cta = page.locator('a[href*="contact/?topic="]').first()
  await cta.scrollIntoViewIfNeeded()
  const want = new URL(await cta.getAttribute('href'), ROOT).searchParams.get('topic')
  await Promise.all([page.waitForURL(/contact\/\?topic=/, { timeout: 5000 }).catch(() => {}), cta.tap()])
  await page.waitForLoadState('networkidle')
  check('phone: the contact form has that project type selected', (await page.locator('#st-iq-topic').inputValue()) === want, want)
  await page.fill('#st-iq-name', 'Phone Test')
  await page.fill('#st-iq-phone', '555 010 0199')
  await page.fill('#st-iq-message', 'Automated local check from a phone, please ignore.')
  await page.locator('#st-iq button[type="submit"]').scrollIntoViewIfNeeded()
  await shot(page, 'm-04-form')
  await page.tap('#st-iq button[type="submit"]')
  await page.waitForTimeout(900)
  const lead = leads.at(-1)
  check('phone: the inquiry is sent and confirmed', lead?.status === 200 && (await page.locator('.iq-done').isVisible()), lead ? `status ${lead.status}` : 'no request')
  await shot(page, 'm-05-sent')
  let overflow = 0
  for (const p of pages) {
    await page.goto(ROOT + p, { waitUntil: 'networkidle' })
    overflow = Math.max(overflow, await page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
  }
  check('phone: no sideways scroll on any page', overflow <= 0, `${overflow}px`)
  if (cmp) {
    await page.goto(`${ROOT}work/${cmp.slug}/`, { waitUntil: 'networkidle' })
    const fig = page.locator('[data-cmp]')
    await fig.scrollIntoViewIfNeeded()
    const box = await fig.boundingBox()
    await page.touchscreen.tap(box.x + box.width * 0.2, box.y + box.height / 2)
    await page.waitForTimeout(150)
    const tx = parseFloat(await fig.evaluate((f) => f.style.getPropertyValue('--x')))
    check('phone: a tap on the before and after moves the line there', Math.abs(tx - 20) <= 4, `${tx}%`)
    await shot(page, 'm-06-before-after')
  }
  check('phone: no script errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed; screenshots in ${SHOTS}`)
process.exit(failed.length ? 1 : 0)
