#!/usr/bin/env node
// The ship-browser-check, pointed at a published client site: real HTTPS addresses, the real kit, the real model.
//   node tools/live-check.mjs --origin https://automaton-sample-hvac.netlify.app --kit https://automaton-kit-markus.netlify.app \
//        --client <id> --booking https://cal.com/<user>/<event> --name "Harbor Line" [--out /tmp/livecheck] [--no-lead]
// The admin key comes from KIT_ADMIN_KEY or the Keychain (`jarvis-secret get KIT_ADMIN_KEY`), only to read the feed back.
// Sends one test lead (named "Automated Check") unless --no-lead. Cal.com is stubbed in the browser, so nothing is booked.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const argv = process.argv.slice(2)
const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d)
const ORIGIN = opt('--origin')
const KIT = opt('--kit')
const CLIENT = opt('--client')
const BOOKING = opt('--booking')
const NAME = opt('--name', '')
const OUT = opt('--out', '/tmp/livecheck')
if (!ORIGIN || !KIT || !CLIENT) {
  console.error('--origin, --kit and --client are required (see the top of tools/live-check.mjs)')
  process.exit(2)
}
mkdirSync(OUT, { recursive: true })
const adminKey = process.env.KIT_ADMIN_KEY ?? execFileSync(join(homedir(), 'jarvis/bin/jarvis-secret'), ['get', 'KIT_ADMIN_KEY']).toString().trim()
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? join(homedir(), 'automaton-premium/qa/'))('playwright')

let failed = 0
const ok = (c, m) => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${m}`)
  if (!c) failed++
}

// Plain HTTP facts about the published site.
ok(ORIGIN.startsWith('https://'), `the address is https (${ORIGIN})`)
const home = await fetch(ORIGIN + '/')
ok(home.status === 200, `home answers 200 (${home.status})`)
const csp = home.headers.get('content-security-policy') ?? ''
ok(csp.includes(`script-src 'self' ${KIT}`) && /frame-ancestors 'none'/.test(csp), 'the strict Content-Security-Policy is served, with the kit as the one extra script origin')
ok(/noindex/.test(home.headers.get('x-robots-tag') ?? ''), 'sample is served noindex (X-Robots-Tag)')
ok(/Disallow: \//.test(await fetch(ORIGIN + '/robots.txt').then((r) => r.text())), 'robots.txt disallows everything')
ok(/Sample site by Automaton/.test(await home.text()), 'every page carries the sample label (home checked)')
for (const p of ['/services/', '/about/', '/contact/', '/privacy/', '/terms/', '/accessibility/']) {
  ok((await fetch(ORIGIN + p)).status === 200, `${p} answers 200`)
}
ok((await fetch(ORIGIN + '/no-such-page/')).status === 404, 'an unknown page answers 404')
const siteInfo = await fetch(`${KIT}/api/site?site=${CLIENT}`, { headers: { origin: ORIGIN } })
ok(siteInfo.status === 200, `the kit knows the client (/api/site ${siteInfo.status})`)
const info = await siteInfo.json().catch(() => ({}))
ok(!JSON.stringify(info).match(/instructions|system prompt/i), "the kit's public site info never carries the assistant's instructions")
const foreign = await fetch(`${KIT}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: JSON.stringify({ site: CLIENT, messages: [{ role: 'user', content: 'hi' }] }) })
ok(foreign.status >= 400 && foreign.status < 500, `chat from a foreign origin is refused (${foreign.status})`)
ok((await fetch(`${KIT}/api/feed?since=0`)).status === 401, 'the feed refuses a request with no key')

let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
} catch {
  browser = await chromium.launch()
}
const stub = (ctx) => ctx.route('https://cal.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Cal.com stand-in</title>booking page stand-in' }))
const W = '[data-ui="automaton-kit"]'
let sentLead = false

for (const [label, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  const ctx = await browser.newContext({ viewport: vp })
  await stub(ctx)
  const page = await ctx.newPage()
  const errs = []
  page.on('pageerror', (e) => errs.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  page.on('requestfailed', (r) => errs.push('request failed ' + r.url()))
  await page.goto(ORIGIN + '/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  const tag = `live ${label}`
  ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, `${tag}: no sideways scroll`)
  await page.screenshot({ path: join(OUT, `${label}-home.png`) })
  const launch = page.locator(`${W} .launch`)
  ok((await launch.count()) === 1, `${tag}: widget launcher is on the page`)
  const box = await launch.boundingBox()
  ok(box && box.x + box.width <= vp.width && box.y + box.height <= vp.height && box.width >= 44 && box.height >= 44, `${tag}: launcher sits inside the viewport, at least 44px (${box && Math.round(box.width)}x${box && Math.round(box.height)})`)
  const callBar = await page.evaluate(() => [...document.querySelectorAll('a,div,nav')].filter((e) => getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().bottom >= innerHeight - 2 && !e.closest('[data-ui]')).map((e) => { const r = e.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right } }))
  if (label === 'phone' && callBar.length) ok(callBar.every((b) => box.y + box.height <= b.top + 1 || box.x >= b.right || box.x + box.width <= b.left), `${tag}: launcher clear of the site's fixed call bar`)
  await launch.click()
  await page.waitForSelector(`${W} .panel:not([hidden])`)
  await page.waitForSelector(`${W} .msg.bot`)
  await page.waitForTimeout(600)
  const panel = await page.locator(`${W} .panel`).boundingBox()
  ok(panel && panel.x >= 0 && panel.y >= 0 && panel.x + panel.width <= vp.width + 1 && panel.y + panel.height <= vp.height + 1, `${tag}: opened panel fits the viewport`)
  ok((await page.locator(`${W} .name`).textContent()).includes(NAME), `${tag}: panel carries the business name`)
  ok((await page.locator(`${W} .chip`).count()) >= 2, `${tag}: suggestion chips shown`)
  await page.screenshot({ path: join(OUT, `${label}-widget-open.png`) })
  const before = await page.locator(`${W} .msg.bot:not(.typing)`).count()
  await page.fill(`${W} input[name=q]`, 'Do you work in Trenton, and do you repair furnaces?')
  await page.press(`${W} input[name=q]`, 'Enter')
  await page.waitForFunction(([sel, n]) => document.querySelector(sel).shadowRoot.querySelectorAll('.msg.bot:not(.typing)').length > n, [W, before], { timeout: 45000 })
  await page.waitForTimeout(500)
  const answer = await page.evaluate((sel) => [...document.querySelector(sel).shadowRoot.querySelectorAll('.msg.bot:not(.typing)')].at(-1).textContent, W)
  ok(/trenton/i.test(answer) && /furnace/i.test(answer), `${tag}: the live assistant answers from the client's facts ("${answer.slice(0, 90).replace(/\s+/g, ' ')}...")`)
  await page.screenshot({ path: join(OUT, `${label}-widget-answer.png`) })
  await page.fill(`${W} input[name=q]`, 'I would like to book an estimate for a new furnace')
  await page.press(`${W} input[name=q]`, 'Enter')
  const act = page.locator(`${W} a.act`).first()
  await act.waitFor({ timeout: 45000 })
  ok((await act.getAttribute('href')) === BOOKING && (await act.getAttribute('target')) === '_blank', `${tag}: the widget's booking button points at the client's Cal.com link, new tab`)
  await page.screenshot({ path: join(OUT, `${label}-widget-booking.png`) })
  const [popup] = await Promise.all([ctx.waitForEvent('page'), act.click()])
  await popup.waitForLoadState()
  ok(popup.url().startsWith(BOOKING), `${tag}: booking button opens the Cal.com link`)
  await popup.close()
  if (label === 'desktop' && !argv.includes('--no-lead')) {
    await page.click(`${W} [data-form]`)
    await page.fill(`${W} form.lead input[name=name]`, 'Automated Check')
    await page.fill(`${W} form.lead input[name=phone]`, '609-555-0100')
    await page.click(`${W} form.lead button[type=submit]`)
    await page.waitForFunction((sel) => /get back|in touch|got your/i.test(document.querySelector(sel).shadowRoot.querySelector('.log').textContent), W, { timeout: 30000 })
    ok(true, `${tag}: lead form submitted from the widget`)
    sentLead = true
    await page.screenshot({ path: join(OUT, `${label}-widget-lead.png`) })
  }
  await page.keyboard.press('Escape')
  const links = page.locator('a[href^="https://cal.com/"]')
  ok((await links.count()) >= 1, `${tag}: the page carries the booking link (${await links.count()})`)
  const l = links.first()
  ok((await l.getAttribute('target')) === '_blank' && /noopener/.test((await l.getAttribute('rel')) ?? ''), `${tag}: booking link opens in a new tab with noopener`)
  await l.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, `${label}-booking-link.png`) })
  const bad = errs.filter((e) => /Content Security Policy|Refused to/i.test(e))
  ok(bad.length === 0, `${tag}: no Content-Security-Policy refusals${bad.length ? ': ' + bad[0] : ''}`)
  const other = errs.filter((e) => !/Content Security Policy|Refused to/i.test(e))
  ok(other.length === 0, `${tag}: no console errors or failed requests${other.length ? ': ' + other.slice(0, 2).join(' | ') : ''}`)
  await ctx.close()
}

{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844, isMobile: true, hasTouch: true } })
  await stub(ctx)
  const page = await ctx.newPage()
  for (const path of ['/services/', '/contact/', '/privacy/']) {
    await page.goto(ORIGIN + path, { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    ok((await page.locator(W).count()) === 1, `live phone ${path}: exactly one widget`)
    ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, `live phone ${path}: no sideways scroll`)
  }
  const priv = await page.textContent('body')
  ok(/assistant/i.test(priv) && /Cal\.com/i.test(priv), 'privacy page says what the assistant and Cal.com do')
  await ctx.close()
}
await browser.close()

if (sentLead) {
  const feed = await fetch(`${KIT}/api/feed?since=0`, { headers: { authorization: `Bearer ${adminKey}` } }).then((r) => r.json())
  const mine = (feed.events ?? []).filter((e) => e.type === 'lead' && e.site === CLIENT)
  ok(mine.length >= 1, `the test lead reached the live kit's feed, tagged with the client (${mine.length})`)
}
console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll live checks passed. Shots in ' + OUT)
process.exit(failed ? 1 : 0)
