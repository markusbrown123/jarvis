// The whole service flow in a real browser, on a throwaway store:
//   node service/e2e.mjs        → screenshots and a phone video in service/out/
// A phone customer books Brightwater with a time and sends Tallpine a request
// without one; each staff queue holds only its own; Tallpine staff reserve a
// time and the customer's open status page turns to Booked.
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { mkdtempSync, mkdirSync, rmSync, readdirSync, renameSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium, devices } = require('playwright')

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, 'out'); rmSync(out, { recursive: true, force: true }); mkdirSync(out)
const tmp = mkdtempSync(join(tmpdir(), 'svc-'))
const fails = []; const t = (ok, m) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${m}`); if (!ok) fails.push(m) }

const srv = spawn(process.execPath, [join(here, 'server.mjs')], { env: { ...process.env, PORT: '0', SERVICE_DATA: join(tmp, 'service.json') } })
const lines = await new Promise((res, rej) => { let s = ''; srv.stdout.on('data', (c) => { s += c; if ((s.match(/staff /g) || []).length === 2) res(s) }); srv.on('exit', () => rej(new Error('server exited'))); setTimeout(() => rej(new Error('server timeout')), 8000) })
const base = lines.match(/service: (\S+)/)[1]
const staffUrl = Object.fromEntries([...lines.matchAll(/staff (\w+): (\S+)/g)].map((m) => [m[1], m[2]]))
const keyOf = (u) => new URL(u).hash.slice(5)

const b = await chromium.launch()
let n = 0; const shot = (p, name) => p.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}.png`), fullPage: false })
try {
  /* 1. Customer on a phone: Brightwater, picks an open time */
  const phone = await b.newContext({ ...devices['iPhone 13'], recordVideo: { dir: tmp, size: { width: 390, height: 844 } } })
  const p = await phone.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await p.goto(`${base}/samples/brightwater/`)
  await p.waitForSelector('#book-form[data-live]')
  await p.tap('.opts [data-issue="no-heat"]')
  await p.tap('#help-result a[href="#book"]')
  await p.waitForFunction(() => document.querySelectorAll('#book-form [name=slot] option').length > 1)
  await p.fill('#book-form [name=name]', 'Dana Example'); await p.fill('#book-form [name=contact]', '(585) 555-0199'); await p.fill('#book-form [name=zip]', '14610')
  const slotVal = await p.$eval('#book-form [name=slot] option:nth-child(1) ~ optgroup option', (o) => o.value)
  await p.selectOption('#book-form [name=slot]', slotVal)
  const slotText = await p.$eval('#book-form [name=slot]', (s) => s.options[s.selectedIndex].text)
  await p.locator('#book-form').scrollIntoViewIfNeeded(); await shot(p, 'customer-bw-form-filled')
  await p.tap('#book-form button[type=submit]')
  await p.waitForSelector('#book-form .status:not([hidden]) a')
  const bwMsg = await p.textContent('#book-form .status')
  t(/^Booked: /.test(bwMsg) && bwMsg.includes('Brightwater'), `Brightwater confirmation says Booked with the business (“${bwMsg.slice(0, 70)}…”)`)
  await shot(p, 'customer-bw-confirmation')
  await p.tap('#book-form .status a')
  await p.waitForSelector('#card:not([hidden])')
  t(await p.textContent('#title') === 'Booked' && (await p.textContent('#biz-name')) === 'Brightwater Climate Co.', 'Brightwater status page: Booked, under Brightwater’s name')
  t((await p.textContent('#slot')).includes(slotText.split(' ').slice(1).join(' ')), `status shows the reserved time (${await p.textContent('#slot')})`)
  await shot(p, 'customer-bw-status-booked')

  /* 2. Same phone: Tallpine, no time picked */
  await p.goto(`${base}/samples/tallpine/#request`)
  await p.waitForSelector('.req-form[data-live]')
  await p.fill('.req-form [name=name]', 'Riley Example'); await p.fill('.req-form [name=contact]', 'riley@example.com'); await p.fill('.req-form [name=address]', '1450 Elm St, Lakewood 80214')
  await p.selectOption('.req-form [name=concern]', 'A leak')
  await p.fill('.req-form [name=details]', 'Stain on the ceiling after the hail on Friday.')
  await p.locator('.req-form').scrollIntoViewIfNeeded(); await shot(p, 'customer-tp-form-filled')
  await p.tap('.req-form button[type=submit]')
  await p.waitForSelector('.req-form .status:not([hidden]) a')
  const tpMsg = await p.textContent('.req-form .status')
  t(/^Request received/.test(tpMsg) && !/Booked/.test(tpMsg), 'Tallpine confirmation says received, not Booked')
  await p.tap('.req-form .status a'); await p.waitForSelector('#card:not([hidden])')
  t(await p.textContent('#title') === 'Request received' && !/Booked/.test(await p.textContent('main')), 'Tallpine status page: received, the word Booked nowhere')
  t(await p.textContent('#biz-name') === 'Tallpine Roofing & Exteriors', 'Tallpine status page carries Tallpine’s name')
  await shot(p, 'customer-tp-status-received')

  /* 3. Staff queues: each business sees only its own */
  const desk = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const sb = await desk.newPage(); await sb.goto(staffUrl.brightwater); await sb.waitForSelector('#q .svc-card[data-id]')
  const bwNames = await sb.$$eval('#q h2 > span:first-child', (e) => e.map((x) => x.textContent))
  t(bwNames.join() === 'Dana Example' && /No heat/.test(await sb.textContent('#q')), `Brightwater queue holds only Dana (${bwNames})`)
  t(!sb.url().includes('key='), 'staff key is removed from the address bar')
  await shot(sb, 'staff-bw-queue')
  const st = await desk.newPage(); await st.goto(staffUrl.tallpine); await st.waitForSelector('#q .svc-card[data-id]')
  const tpNames = await st.$$eval('#q h2 > span:first-child', (e) => e.map((x) => x.textContent))
  t(tpNames.join() === 'Riley Example', `Tallpine queue holds only Riley (${tpNames})`)
  await shot(st, 'staff-tp-queue-before')
  const cross = await fetch(`${base}/api/staff/queue?biz=tallpine`, { headers: { 'x-staff-key': keyOf(staffUrl.brightwater) } })
  t(cross.status === 403, 'Brightwater’s staff key cannot open Tallpine’s queue')

  /* 4. A taken time cannot be booked again */
  const again = await fetch(`${base}/api/requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ biz: 'brightwater', issue: 'maintenance', name: 'Late Example', contact: 'late@example.com', zip: '14607', slot: slotVal }) })
  t(again.status === 409, 'the same Brightwater time is refused for a second customer (409)')
  const open = (await (await fetch(`${base}/api/slots?biz=brightwater`)).json()).slots
  t(!open.some((s) => String(s.start) === slotVal), 'the reserved time is gone from Brightwater’s open times')

  /* 4b. In the form: a time taken by someone else after the page loaded is refused, not shown as Booked */
  const p2 = await b.newPage({ viewport: { width: 390, height: 844 } })
  await p2.goto(`${base}/samples/brightwater/#book`); await p2.waitForFunction(() => document.querySelectorAll('#book-form [name=slot] option').length > 1)
  const stale = await p2.$eval('#book-form [name=slot] optgroup option', (o) => o.value)
  await p2.selectOption('#book-form [name=slot]', stale)
  await fetch(`${base}/api/requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ biz: 'brightwater', issue: 'replace', name: 'Quick Example', contact: 'quick@example.com', zip: '14607', slot: stale }) })
  await p2.fill('#book-form [name=name]', 'Slow Example'); await p2.fill('#book-form [name=contact]', 'slow@example.com'); await p2.fill('#book-form [name=zip]', '14607')
  await p2.click('#book-form button[type=submit]')
  await p2.waitForFunction(() => document.getElementById('err-slot').textContent.length > 0)
  t(/no longer open/.test(await p2.textContent('#err-slot')) && await p2.isHidden('#book-form .status') && await p2.evaluate(() => document.activeElement.name) === 'slot', 'a time taken meanwhile: the form says so, focuses the picker, and does not say Booked')
  t(!(await p2.$$eval('#book-form [name=slot] option', (o) => o.map((x) => x.value))).includes(stale), 'the picker drops the taken time')
  await p2.screenshot({ path: join(out, 'race-slot-taken.png') }); await p2.close()

  /* 5. Tallpine staff reserve a time; the customer's open status page turns Booked */
  const reserveSel = st.locator('#q .svc-card[data-status="received"] select')
  const pick = await reserveSel.evaluate((s) => s.options[2].value); const pickText = await reserveSel.evaluate((s) => s.options[2].text)
  await reserveSel.selectOption(pick)
  await st.click('#q .svc-card[data-status="received"] button:has-text("Reserve time")')
  await st.waitForSelector('#q .svc-card[data-status="booked"]')
  await shot(st, 'staff-tp-reserved')
  await p.waitForFunction(() => document.getElementById('title').textContent === 'Booked', null, { timeout: 15000 })
  t((await p.textContent('#slot')) === pickText, `customer page turned Booked on its own, with the staff's time (${pickText})`)
  await shot(p, 'customer-tp-status-booked')
  t(errors.length === 0, `no console errors on the phone (${errors.join(' | ')})`)
  await phone.close(); await desk.close()
  const vid = readdirSync(tmp).find((f) => f.endsWith('.webm')); if (vid) renameSync(join(tmp, vid), join(out, 'customer-phone.webm'))
} catch (e) { t(false, `journey stopped: ${e.message.split('\n')[0]}`) }
await b.close(); srv.kill(); rmSync(tmp, { recursive: true, force: true })
console.log(fails.length ? `\nservice e2e: ${fails.length} failed` : '\nservice e2e: all passed'); process.exit(fails.length ? 1 : 0)
