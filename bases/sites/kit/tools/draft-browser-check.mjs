#!/usr/bin/env node
// The owner's approve page driven in real Chrome at 1440 and 390 wide: a lead comes in through the real handlers,
// the owner's email (stand-in for Resend, nothing sent) carries the link, the page opens, the mail and text links
// follow edits, the CSP allows only the page's own script, "I sent it" sticks. Shots go to --out (default /tmp/draftqa).
//   node tools/draft-browser-check.mjs [--out /tmp/draftqa]
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const argv = process.argv.slice(2)
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : '/tmp/draftqa'
mkdirSync(OUT, { recursive: true })
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? join(homedir(), 'automaton-premium/qa/'))('playwright')

const ADMIN = 'a'.repeat(32)
Object.assign(process.env, { CONTEXT: 'dev', KIT_ADMIN_KEY: ADMIN, CAL_WEBHOOK_SECRET: 'whsec-check', RESEND_API_KEY: 're_stand_in', KIT_NOTIFY_FROM: 'Automaton <leads@example.test>' })
globalThis.__kitMemory = {}
const mail = await import('../lib/mail.mjs')
const sent = []
mail.deps.fetch = async (_u, init) => (sent.push(JSON.parse(init.body)), { ok: true, status: 200 })
const handlers = {}
for (const n of ['lead', 'admin', 'draft']) {
  const m = await import(`../netlify/functions/${n}.mjs`)
  handlers[m.config.path] = m.default
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const h = url.pathname.startsWith('/d/') ? handlers['/d/*'] : handlers[url.pathname]
  if (!h) return res.writeHead(404).end()
  const chunks = []
  for await (const c of req) chunks.push(c)
  const out = await h(new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), { ip: '127.0.0.1' })
  res.writeHead(out.status, Object.fromEntries(out.headers))
  res.end(Buffer.from(await out.arrayBuffer()))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const BASE = `http://127.0.0.1:${server.address().port}`
process.env.URL = BASE

let pass = 0
const fails = []
const check = (name, ok, detail = '') => (ok ? pass++ : fails.push(`${name} ${detail}`), console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` ${detail}`}`))

const post = (path, body, headers = {}) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const created = await (await post('/api/admin/clients', { name: 'Harbor Line Heating', plan: 'premium', oneTimeCents: 100 }, { authorization: `Bearer ${ADMIN}` })).json()
await post('/api/admin/clients', { id: created.id, origins: ['https://harbor.example'], notifyEmail: 'owner@harbor.example', features: { assistant: true, booking: true, followup: true }, site: { facts: 'Harbor Line, HVAC in Trenton.', reminder: { signoff: 'Dana at Harbor Line' } } }, { authorization: `Bearer ${ADMIN}` })
const r = await post('/api/lead', { site: created.id, name: 'Sam Rivera', email: 'sam@home.example', phone: '609 555 0100', message: 'Furnace is banging' }, { origin: 'https://harbor.example' })
check('lead accepted', r.status === 200)
check('one email, to the owner only', sent.length === 1 && sent[0].to.join() === 'owner@harbor.example')
let link = /https?:\/\/[^\s"<]+\/d\/[0-9a-f]{32}/.exec(sent[0]?.text ?? '')?.[0]
check('the email carries the approve link', Boolean(link), JSON.stringify(sent[0]?.text))

const browser = await chromium.launch({ channel: 'chrome', headless: true })
for (const [label, width, height] of [['desktop', 1440, 900], ['phone', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await ctx.newPage()
  const bad = []
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && bad.push(m.text()))
  page.on('pageerror', (e) => bad.push(String(e)))
  await page.goto(link)
  check(`${label}: says nothing has been sent`, (await page.textContent('main')).includes('Nothing has been sent'))
  check(`${label}: reply is written and signed`, (await page.inputValue('#body')).includes('Hi ') && (await page.inputValue('#body')).includes('Dana at Harbor Line'))
  check(`${label}: no sideways scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const box = await page.locator('#mail').boundingBox()
  check(`${label}: main button is 44px+ tall and inside the screen`, box.height >= 44 && box.x >= 0 && box.x + box.width <= width)
  await page.fill('#body', 'Hi there, Dana here - I can come tomorrow morning.')
  const href = await page.getAttribute('#mail', 'href')
  check(`${label}: mail link follows the edit`, decodeURIComponent(href).includes('Dana here - I can come tomorrow morning.') && /^mailto:[a-z]+@home\.example\?subject=/.test(href))
  check(`${label}: text link follows the edit`, decodeURIComponent(await page.getAttribute('#text', 'href')).includes('tomorrow morning'))
  await page.click('#copy')
  check(`${label}: copy puts the edited text on the clipboard`, (await page.evaluate(() => navigator.clipboard.readText())).includes('tomorrow morning'))
  check(`${label}: no console errors or CSP refusals`, bad.length === 0, bad.join(' | '))
  await page.screenshot({ path: join(OUT, `${label}-pending.png`), fullPage: true })
  if (label === 'desktop') {
    await page.click('button[value=sent]')
    await page.waitForURL(link)
    check('desktop: marked sent and shows the edited message', (await page.textContent('main')).includes('Marked as sent') && (await page.textContent('main')).includes('tomorrow morning'))
    await page.reload()
    check('desktop: still sent after reload', (await page.textContent('main')).includes('Marked as sent'))
    await page.screenshot({ path: join(OUT, 'desktop-sent.png'), fullPage: true })
    await post('/api/lead', { site: created.id, name: 'Lee Park', email: 'lee@home.example', phone: '609 555 0111', message: 'AC out' }, { origin: 'https://harbor.example' })
    link = /https?:\/\/[^\s"<]+\/d\/[0-9a-f]{32}/.exec(sent[1].text)[0]
  }
  await ctx.close()
}
await browser.close()
server.close()
console.log(`\n${pass} checks passed${fails.length ? `, ${fails.length} FAILED:\n${fails.join('\n')}` : ''} (shots in ${OUT})`)
process.exit(fails.length ? 1 : 0)
