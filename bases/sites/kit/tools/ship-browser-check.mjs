#!/usr/bin/env node
// A client site shipped end to end and driven in a real browser, with no deploy: the kit's real handlers and
// public/ on one local port (standing in for Netlify), the built client site on another, the way it is live
// (its own address, the kit at a different one, the generated _headers applied, widget script from the kit).
//   create the client (admin) -> ship.mjs -> post admin.json -> publish -> browse at 1440 and 390 wide.
// Stand-in model (no key, no cost); Cal.com is stubbed in the browser. Needs Playwright (PLAYWRIGHT_FROM, default the
// automaton-premium qa/ folder). Shots go to --out (default /tmp/shipqa).
//   node tools/ship-browser-check.mjs [--out /tmp/shipqa]
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const argv = process.argv.slice(2)
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : '/tmp/shipqa'
mkdirSync(OUT, { recursive: true })
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? join(homedir(), 'automaton-premium/qa/'))('playwright')

const ADMIN = 'a'.repeat(32)
Object.assign(process.env, { CONTEXT: 'dev', KIT_ADMIN_KEY: ADMIN, ANTHROPIC_API_KEY: 'fake', CAL_WEBHOOK_SECRET: 'whsec-check' })
globalThis.__kitMemory = {}
const { deps } = await import('../lib/bot.mjs')
deps.client = {
  beta: { messages: { create: async ({ messages }) => {
    const q = messages.at(-1).content.toLowerCase()
    const out = /book|call|estimate|time/.test(q) ? { reply: 'Happy to set that up. Pick a time and the team will see it.', action: 'booking' } : { reply: 'We repair furnaces and install air conditioners in Trenton and Hamilton.', action: 'none' }
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(out) }] }
  } } },
}
const handlers = {}
for (const n of ['chat', 'lead', 'booking', 'feed', 'site', 'admin']) {
  const m = await import(`../netlify/functions/${n}.mjs`)
  handlers[m.config.path] = m.default
}
const { putClient, getClient } = await import('../lib/clients.mjs')

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain', '.xml': 'application/xml', '.woff2': 'font/woff2' }
const serve = (root, { api = false, headersFile = null } = {}) => {
  // Netlify's _headers: path patterns with indented "Name: value" lines.
  const rules = []
  if (headersFile) {
    let cur = null
    for (const line of readFileSync(headersFile, 'utf8').split('\n')) {
      if (/^\S/.test(line)) rules.push((cur = { pat: line.trim(), h: {} }))
      else if (cur && line.includes(':')) cur.h[line.slice(0, line.indexOf(':')).trim()] = line.slice(line.indexOf(':') + 1).trim()
    }
  }
  const match = (pat, path) => (pat.endsWith('/*') ? path.startsWith(pat.slice(0, -1)) || path === pat.slice(0, -2) : pat === path || (pat === '/*' && true))
  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x')
    const h = handlers[url.pathname]
    if (api && h) {
      const chunks = []
      for await (const c of req) chunks.push(c)
      const request = new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks) })
      const out = await h(request, { ip: '203.0.113.7' })
      res.writeHead(out.status, Object.fromEntries(out.headers))
      return res.end(Buffer.from(await out.arrayBuffer()))
    }
    let p = normalize(join(root, decodeURIComponent(url.pathname)))
    if (!p.startsWith(root)) return res.writeHead(403).end()
    try {
      if (statSync(p).isDirectory()) p = join(p, 'index.html')
      const extra = {}
      for (const r of rules) if (match(r.pat, url.pathname)) Object.assign(extra, r.h)
      delete extra['Strict-Transport-Security'] // http on localhost
      res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', ...extra })
      res.end(readFileSync(p))
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found')
    }
  })
}
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)))
const kitSrv = serve(join(KIT, 'public'), { api: true })
const kitPort = await listen(kitSrv)
const KITURL = `http://localhost:${kitPort}`
const admin = (body) => fetch(`${KITURL}/api/admin/clients`, { method: 'POST', headers: { authorization: `Bearer ${ADMIN}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())

let failed = 0
const ok = (c, m) => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${m}`)
  if (!c) failed++
}
const BOOKING = 'https://cal.com/example/hvac-estimate'
const business = join(KIT, 'tools/example-business.json')

// One shipped client per package: create the record, build the site against it, post what ship wrote, publish.
async function shipClient(pkg, businessFile = business, tag = pkg) {
  const c = await admin({ name: `Example Heating ${tag}`, plan: 'launch', oneTimeCents: 120000, monthlyCents: 7900 })
  const out = join(OUT, `ship-${tag}`)
  rmSync(out, { recursive: true, force: true })
  // The example business is not a real client, so the launch standard (Google profile, review link) cannot pass here.
  const args = ['tools/ship.mjs', '--business', businessFile, '--package', pkg, '--kit', KITURL, '--client', c.id, '--out', out, '--skip-launch-check']
  if (pkg !== 'site') args.push('--booking', BOOKING)
  execFileSync('node', args, { cwd: KIT, stdio: 'pipe' })
  const body = JSON.parse(readFileSync(join(out, 'admin.json'), 'utf8'))
  const posted = await admin(body)
  const srv = serve(join(out, 'site'), { headersFile: join(out, 'site/_headers') })
  const port = await listen(srv)
  const origin = `http://localhost:${port}`
  // Live this is an https origin set through the admin call; the admin call takes https only, so the local origin is written to the record.
  await putClient({ ...(await getClient(c.id)), origins: [origin] })
  return { id: c.id, out, origin, posted, srv }
}

let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
} catch {
  browser = await chromium.launch()
}
const stub = (ctx) => ctx.route('https://cal.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Cal.com stand-in</title>booking page stand-in' }))

const bot = await shipClient('bot')
const followup = await shipClient('followup')
const plain = await shipClient('site')
ok(bot.posted.features?.assistant && bot.posted.features?.booking && !bot.posted.features?.followup, 'bot package: admin.json switched on assistant and booking, not follow-up')
ok(followup.posted.features?.followup === true, 'followup package: follow-up on')
ok(!plain.posted.features?.assistant && !plain.posted.features?.booking, 'site package: assistant and booking off')

for (const [label, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
  for (const s of [bot, plain]) {
    const kind = s === bot ? 'bot' : 'site'
    const ctx = await browser.newContext({ viewport: vp })
    await stub(ctx)
    const page = await ctx.newPage()
    const errs = []
    page.on('pageerror', (e) => errs.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
    page.on('requestfailed', (r) => errs.push('request failed ' + r.url()))
    await page.goto(s.origin + '/')
    await page.waitForTimeout(900)
    const tag = `${kind} ${label}`
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    ok(overflow <= 0, `${tag}: no sideways scroll (${overflow}px over)`)
    await page.screenshot({ path: join(OUT, `${kind}-${label}-home.png`) })
    const launch = page.locator('[data-ui="automaton-kit"] .launch')
    if (kind === 'site') {
      ok((await launch.count()) === 0, `${tag}: no assistant widget on the form-only package`)
      ok((await page.locator('a[href*="cal.com"]').count()) === 0, `${tag}: no booking link on the form-only package`)
      const r = await fetch(`${KITURL}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json', origin: s.origin }, body: JSON.stringify({ site: s.id, messages: [{ role: 'user', content: 'hi' }] }) })
      ok(r.status === 404, `${tag}: /api/chat says 404 for it (${r.status})`)
    } else {
      ok((await launch.count()) === 1, `${tag}: widget launcher is on the page`)
      const box = await launch.boundingBox()
      ok(box && box.x + box.width <= vp.width && box.y + box.height <= vp.height && box.width >= 44 && box.height >= 44, `${tag}: launcher sits inside the viewport, at least 44px (${box && Math.round(box.width)}x${box && Math.round(box.height)})`)
      const callBar = await page.evaluate(() => { const els = [...document.querySelectorAll('a,div,nav')].filter((e) => { const s = getComputedStyle(e); return s.position === 'fixed' && e.getBoundingClientRect().bottom >= innerHeight - 2 && !e.closest('[data-ui]') }); return els.map((e) => { const r = e.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right } }) })
      if (label === 'phone' && callBar.length) ok(callBar.every((b) => box.y + box.height <= b.top + 1 || box.x >= b.right || box.x + box.width <= b.left), `${tag}: launcher clear of the site's fixed call bar`)
      await launch.click()
      await page.waitForSelector('[data-ui="automaton-kit"] .panel:not([hidden])')
      await page.waitForSelector('[data-ui="automaton-kit"] .msg.bot')
      await page.waitForTimeout(600)
      const panel = await page.locator('[data-ui="automaton-kit"] .panel').boundingBox()
      ok(panel && panel.x >= 0 && panel.y >= 0 && panel.x + panel.width <= vp.width + 1 && panel.y + panel.height <= vp.height + 1, `${tag}: opened panel fits the viewport`)
      ok((await page.locator('[data-ui="automaton-kit"] .name').textContent()).includes('Example Heating'), `${tag}: panel carries the business name`)
      ok((await page.locator('[data-ui="automaton-kit"] .chip').count()) >= 2, `${tag}: suggestion chips shown`)
      await page.screenshot({ path: join(OUT, `${kind}-${label}-widget-open.png`) })
      await page.fill('[data-ui="automaton-kit"] input[name=q]', 'Do you work in Trenton?')
      await page.press('[data-ui="automaton-kit"] input[name=q]', 'Enter')
      await page.waitForSelector('[data-ui="automaton-kit"] .msg.me')
      await page.waitForFunction(() => [...document.querySelector('[data-ui="automaton-kit"]').shadowRoot.querySelectorAll('.msg.bot')].some((e) => /Trenton and Hamilton/.test(e.textContent)))
      ok(true, `${tag}: question answered through the kit's /api/chat`)
      await page.fill('[data-ui="automaton-kit"] input[name=q]', 'I want to book an estimate')
      await page.press('[data-ui="automaton-kit"] input[name=q]', 'Enter')
      const act = page.locator('[data-ui="automaton-kit"] a.act').first()
      await act.waitFor()
      ok((await act.getAttribute('href')) === BOOKING && (await act.getAttribute('target')) === '_blank', `${tag}: the widget's booking button points at the client's Cal.com link, new tab`)
      await page.screenshot({ path: join(OUT, `${kind}-${label}-widget-booking.png`) })
      const [popup] = await Promise.all([ctx.waitForEvent('page'), act.click()])
      await popup.waitForLoadState()
      ok(popup.url().startsWith(BOOKING), `${tag}: booking button opens the Cal.com link`)
      await popup.close()
      await page.click('[data-ui="automaton-kit"] [data-form]')
      await page.fill('[data-ui="automaton-kit"] form.lead input[name=name]', 'Pat Caller')
      await page.fill('[data-ui="automaton-kit"] form.lead input[name=phone]', '609-555-0142')
      await page.click('[data-ui="automaton-kit"] form.lead button[type=submit]')
      await page.waitForFunction(() => /get back|in touch|got your/i.test(document.querySelector('[data-ui="automaton-kit"]').shadowRoot.querySelector('.log').textContent))
      ok(true, `${tag}: lead form submitted from the widget`)
      await page.screenshot({ path: join(OUT, `${kind}-${label}-widget-lead.png`) })
      const feed = await fetch(`${KITURL}/api/feed?since=0`, { headers: { authorization: `Bearer ${ADMIN}` } }).then((r) => r.json())
      const mine = (feed.events ?? []).filter((l) => l.type === "lead" && l.site === s.id)
      ok(mine.length >= 1, `${tag}: the lead reached the kit's feed tagged with the client (${mine.length})`)
      await page.keyboard.press('Escape')
    }
    // The page's own booking link, in the page itself.
    const links = page.locator('a[href^="https://cal.com/"]')
    if (kind === 'bot') {
      ok((await links.count()) >= 1, `${tag}: the page carries the booking link (${await links.count()})`)
      const l = links.first()
      ok((await l.getAttribute('target')) === '_blank' && /noopener/.test((await l.getAttribute('rel')) ?? ''), `${tag}: booking link opens in a new tab with noopener`)
      await l.scrollIntoViewIfNeeded()
      await page.screenshot({ path: join(OUT, `${kind}-${label}-booking-link.png`) })
    }
    const csp = errs.filter((e) => /Content Security Policy|Refused to/i.test(e))
    ok(csp.length === 0, `${tag}: no Content-Security-Policy refusals${csp.length ? ': ' + csp[0] : ''}`)
    const other = errs.filter((e) => !/Content Security Policy|Refused to/i.test(e))
    ok(other.length === 0, `${tag}: no console errors or failed requests${other.length ? ': ' + other.slice(0, 2).join(' | ') : ''}`)
    await ctx.close()
  }
}

// Sub-pages of the bot site: one widget each, no overflow at phone width.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844, isMobile: true, hasTouch: true } })
  await stub(ctx)
  const page = await ctx.newPage()
  for (const path of ['/services/', '/contact/', '/privacy/']) {
    await page.goto(bot.origin + path)
    await page.waitForTimeout(600)
    ok((await page.locator('[data-ui="automaton-kit"]').count()) === 1, `bot phone ${path}: exactly one widget`)
    ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, `bot phone ${path}: no sideways scroll`)
  }
  const priv = await page.textContent('body')
  ok(/assistant/i.test(priv) && /Cal\.com/i.test(priv), 'bot privacy page says what the assistant and Cal.com do')
  await page.screenshot({ path: join(OUT, 'bot-phone-privacy.png') })
  await ctx.close()
}

// The instant quote page and the missed-call switch, on three businesses that should not look alike.
{
  const base = JSON.parse(readFileSync(business, 'utf8'))
  const VARIANTS = [
    { id: 'pl_q4', trade: 'roofing', name: 'Ridgeline Roofing Co.', layout: 'q-steps', ranges: { 'Roof repair': '$350 to $1,800' } },
    { id: 'pl_q1', trade: 'plumbing', name: 'Cedar Street Plumbing', layout: 'q-panel' },
    { id: 'pl_q3', trade: 'electrical', name: 'Brightwire Electric', layout: 'q-ladder' },
  ]
  const seen = new Set()
  for (const v of VARIANTS) {
    const file = join(OUT, `${v.id}.json`)
    const { services, ...rest } = base
    const svc = v.trade === 'plumbing' ? ['Drain cleaning', 'Water heater replacement'] : v.trade === 'electrical' ? ['Panel upgrades', 'EV charger installs'] : ['Roof repair', 'Roof replacement']
    writeFileSync(file, JSON.stringify({ ...rest, id: v.id, trade: v.trade, name: v.name, services: svc.map((name) => ({ name, description: `${name}, done properly.` })), ...(v.ranges ? { quote: { ranges: v.ranges } } : {}) }))
    const sh = await shipClient('followup', file, v.id)
    ok(sh.posted.features?.textback === true, `${v.name}: the text-back switch is on in what ship wrote`)
    for (const [label, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
      const ctx = await browser.newContext({ viewport: vp })
      await stub(ctx)
      const page = await ctx.newPage()
      const errs = []
      page.on('pageerror', (e) => errs.push(e.message))
      page.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
      page.on('requestfailed', (r) => errs.push('request failed ' + r.url()))
      const tag = `${v.id} ${label}`
      await page.goto(sh.origin + '/')
      ok((await page.locator('a[href="/quote/"]').count()) >= 2, `${tag}: home links to the quote page (header and buttons)`)
      ok((await page.locator('a[href^="https://cal.com/"]').count()) >= 1, `${tag}: home carries the booking link`)
      await page.goto(sh.origin + '/quote/')
      await page.waitForTimeout(500)
      ok(await page.locator(`.quote.${v.layout}`).count() === 1, `${tag}: quote page uses the ${v.layout} layout`)
      seen.add(v.layout)
      ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, `${tag}: quote page has no sideways scroll`)
      await page.screenshot({ path: join(OUT, `quote-${v.id}-${label}-1.png`) })
      const stepped = v.layout === 'q-steps'
      const next = async () => {
        if (stepped) await page.click('.q-next')
      }
      await page.locator('input[name=job]').first().check()
      if (v.ranges) ok(/\$350 to \$1,800/.test(await page.textContent('.q-opts')), `${tag}: the owner's own range shows on its job`)
      await next()
      if (stepped) ok(await page.locator('.q-step:visible').count() === 1, `${tag}: one question at a time`)
      await page.locator('input[name=timing]').nth(1).check()
      await next()
      await page.fill('input[name=where]', '08610')
      await page.fill('textarea[name=details]', 'Water stain on the ceiling')
      await next()
      if (v.layout === 'q-panel') ok(/08610/.test(await page.textContent('.q-sum')), `${tag}: the summary follows the answers`)
      // Nothing is sent until the form is complete.
      await page.fill('input[name=name]', 'Quinn Tester')
      await page.click('.q-send')
      ok(/phone/i.test(await page.textContent('.form-status')), `${tag}: a missing phone is asked for, nothing sent`)
      await page.fill('input[name=phone]', '609-555-0177')
      await page.screenshot({ path: join(OUT, `quote-${v.id}-${label}-2.png`) })
      await page.click('.q-send')
      await page.locator('.q-done:visible').waitFor()
      ok(/call you back|got your/i.test(await page.textContent('.q-done-msg')), `${tag}: the done message shows`)
      if (v.ranges) ok(/Typical range for this job: \$350 to \$1,800/.test(await page.textContent('.q-done-range')), `${tag}: the done message repeats the owner's range, "confirmed once we've seen it"`)
      ok((await page.locator('.q-done a[href^="https://cal.com/"]').count()) === 1, `${tag}: the done message offers the booking link`)
      await page.screenshot({ path: join(OUT, `quote-${v.id}-${label}-3.png`) })
      const feed = await fetch(`${KITURL}/api/feed?since=0`, { headers: { authorization: `Bearer ${ADMIN}` } }).then((r) => r.json())
      const lead = (feed.events ?? []).find((e) => e.type === 'lead' && e.site === sh.id && /QUOTE REQUEST/.test(JSON.stringify(e)))
      ok(Boolean(lead), `${tag}: the quote request reached the feed as a lead for the client`)
      const csp = errs.filter((e) => /Content Security Policy|Refused to/i.test(e))
      ok(csp.length === 0 && errs.length === 0, `${tag}: no CSP refusals or console errors${errs.length ? ': ' + errs[0] : ''}`)
      await ctx.close()
    }
    await page_contact(sh, v)
    sh.srv.close()
  }
  ok(seen.size === 3, 'three businesses, three different quote layouts')
}
async function page_contact(sh, v) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } })
  const page = await ctx.newPage()
  await page.goto(sh.origin + '/contact/')
  ok(/Missed us\?/.test(await page.textContent('main')), `${v.id}: contact page tells people about the text-back`)
  await page.goto(sh.origin + '/privacy/')
  ok(/one text message/.test(await page.textContent('main')), `${v.id}: privacy page says what the text-back uses the number for`)
  await ctx.close()
}

await browser.close()
for (const s of [kitSrv, bot.srv, followup.srv, plain.srv]) s.close()
console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed. Shots in ' + OUT)
process.exit(failed ? 1 : 0)
