#!/usr/bin/env node
// The good/better/best options page, built onto the Harbor Line sample (live mode) and driven in real Chrome at 1440 and 390 wide,
// under the site's own generated Content-Security-Policy. A stand-in kit (local port) records the posted lead; nothing is sent anywhere else.
//   node tools/options-browser-check.mjs [--out /tmp/optqa]
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, kitShip } from '../../sitegen/sitegen.mjs'
import { addOptionsPage } from '../../sitegen/options.mjs'

const argv = process.argv.slice(2)
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : '/tmp/optqa'
mkdirSync(OUT, { recursive: true })
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? join(homedir(), 'automaton-premium/qa/'))('playwright')
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const biz = JSON.parse(readFileSync(here('sample-business.json'), 'utf8'))
const menu = JSON.parse(readFileSync(here('hvac-options-sample.json'), 'utf8'))

const leads = []
const kit = createServer((req, res) => {
  const cors = { 'access-control-allow-origin': req.headers.origin ?? '*', 'access-control-allow-headers': 'content-type', 'content-type': 'application/json' }
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
  let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { try { leads.push(JSON.parse(b)) } catch {} res.writeHead(200, cors); res.end(JSON.stringify({ ok: true, message: 'Thanks, we have your choice and will call you back today.' })) })
})
await new Promise((r) => kit.listen(0, '127.0.0.1', r))
const kitUrl = `http://127.0.0.1:${kit.address().port}`

const dir = mkdtempSync(join(tmpdir(), 'optsite-'))
const s = kitShip(biz, { package: 'bot', kitUrl, clientId: 'harbor-check' })
build(biz, { mode: 'live', outDir: dir, kit: s.build })
addOptionsPage(dir, menu)
const csp = readFileSync(join(dir, '_headers'), 'utf8').match(/Content-Security-Policy: (.*)/)[1]
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'application/xml' }
const web = createServer((req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  if (p.endsWith('/')) p += 'index.html'
  const f = join(dir, p)
  if (!existsSync(f)) { res.writeHead(404); return res.end('nf') }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'content-security-policy': csp })
  res.end(readFileSync(f))
})
await new Promise((r) => web.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${web.address().port}`

let pass = 0
const fails = []
const ok = (c, msg) => { if (c) pass++; else { fails.push(msg); console.log('FAIL', msg) } }

const browser = await chromium.launch({ channel: 'chrome', headless: true })
for (const [label, width, height] of [['desktop', 1440, 900], ['phone', 390, 844]]) {
  leads.length = 0
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const problems = []
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/favicon|fonts?\//.test(m.text())) problems.push(m.text()) })
  page.on('pageerror', (e) => problems.push(String(e)))
  await page.goto(`${origin}/options/`, { waitUntil: 'networkidle' })

  ok(await page.locator('.o-card').count() === 9, `${label}: nine option cards`)
  ok(await page.locator('.o-tab').count() === 3, `${label}: three job tabs`)
  ok(await page.locator('.o-job:visible').count() === 1, `${label}: only the first job shows once the script runs`)
  ok((await page.locator('.o-card:visible').count()) === 3, `${label}: three cards visible`)
  const sw = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  ok(sw <= 0, `${label}: no sideways scroll (${sw})`)
  const h = await page.locator('.o-card-in').first().boundingBox()
  ok(h.height >= 44, `${label}: card tap target is at least 44px`)
  await page.screenshot({ path: join(OUT, `${label}-options-top.png`) })

  await page.locator('.o-tab', { hasText: 'Tune-up' }).click()
  ok(await page.locator('.o-job:visible legend').textContent() === 'Tune-up and maintenance plan', `${label}: tab switches the job`)
  await page.locator('.o-tab', { hasText: 'Replace my furnace' }).click()

  await page.locator('.o-send').click()
  ok(/choose one of the options/i.test(await page.locator('.form-status').innerText()), `${label}: sending with nothing chosen is stopped with a plain message`)
  ok(leads.length === 0, `${label}: nothing posted yet`)

  await page.locator('label[for="o-0-1"]').click()
  ok(await page.locator('#o-0-1').isChecked(), `${label}: a real click on the Better card selects it`)
  await page.screenshot({ path: join(OUT, `${label}-options-picked.png`) })
  await page.locator('.o-send').click()
  ok(/name, phone and town/i.test(await page.locator('.form-status').innerText()), `${label}: missing contact details are asked for`)

  await page.fill('#o-name', 'Sam Tester'); await page.fill('#o-phone', '609-555-0100'); await page.fill('#o-where', '08611'); await page.fill('#o-details', 'Furnace is 22 years old.')
  await page.locator('.o-send').click()
  await page.locator('.o-done:not([hidden])').waitFor({ timeout: 5000 })
  ok(leads.length === 1, `${label}: exactly one lead posted`)
  const L = leads[0] ?? {}
  ok(/^OPTION REQUEST/.test(L.message ?? ''), `${label}: lead message starts OPTION REQUEST`)
  ok(/Job: Replace my furnace/.test(L.message ?? '') && /Option: Better: High-efficiency furnace \(\$6,400\)/.test(L.message ?? '') && /Where: 08611/.test(L.message ?? ''), `${label}: lead carries the job, the option and its price, and the place (${JSON.stringify(L.message)})`)
  ok(L.site === 'harbor-check' && L.name === 'Sam Tester' && L.phone === '609-555-0100', `${label}: lead is tagged with the client and the person`)
  ok(/Better: High-efficiency furnace/.test(await page.locator('.o-done-pick').innerText()), `${label}: confirmation repeats the choice`)
  ok(await page.locator('.o-job:visible').count() === 0, `${label}: the form is replaced by the confirmation`)
  await page.screenshot({ path: join(OUT, `${label}-options-done.png`) })
  ok(problems.length === 0, `${label}: no console errors or CSP refusals (${problems.join(' | ')})`)
  await ctx.close()
}
await browser.close(); kit.close(); web.close()
console.log(`${pass} checks passed${fails.length ? `, ${fails.length} failed` : ''}; shots in ${OUT}`)
process.exit(fails.length ? 1 : 0)
