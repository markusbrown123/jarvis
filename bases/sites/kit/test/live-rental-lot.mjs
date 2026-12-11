// One marked test reservation from the Miami lot to a LOCAL server, nothing intercepted: open the lot, tap the
// G 63, set the first open Monday-to-Thursday from 4 Feb 2030 in the panel (earlier runs hold some weeks), Request reservation, the four steps, Send; then match the receipt's
// reference, car, dates and amount against the server's record (admin overview) and the public status endpoint.
//
//   ADMIN_KEY_FILE=<file holding the local KIT_ADMIN_KEY> node test/live-rental-lot.mjs [base] [out dir]
//   ROUTE=film   the same request from the garage film (/rental/, film.mjs) instead of the live lot (?live=1)
// Run it only against a local dev server started with env -i (no mail, payment or AI keys). The key is read
// from the file and never printed.
import { chromium } from '/Users/markus/automaton-premium/qa/node_modules/playwright/index.mjs'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const BASE = process.argv[2] ?? 'http://localhost:8920'
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error('local servers only')
const OUT = process.argv[3] ?? new URL('../../out/demo-ready/meridian', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const KEY = readFileSync(process.env.ADMIN_KEY_FILE, 'utf8').trim()
const CAR = 'amg-g63'
const FILM = process.env.ROUTE === 'film'
const TAG = FILM ? 'film' : 'lot'
const RENTER = { name: 'TEST RESERVATION Lot Check', age: '30', email: 'test@example.com', phone: '305 555 0199', notes: `TEST RESERVATION: local demo check of the Miami ${process.env.ROUTE === 'film' ? 'garage film' : 'lot'} on 2026-12-10, not a real customer` }
const checks = []
const check = (name, ok, detail = '') => { checks.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`) }
const admin = async () => {
  const r = await fetch(`${BASE}/api/rental-admin?c=demo&action=overview`, { headers: { authorization: `Bearer ${KEY}` } })
  if (!r.ok) throw new Error(`overview ${r.status}`)
  return r.json()
}

const before = (await admin()).reservations?.length ?? 0
check('server reachable with the local admin key; reservations counted before', true, `${before} before`)

const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const posts = []
p.on('response', async (res) => {                              // watched, never changed
  const req = res.request()
  if (req.method() === 'POST' && /\/api\/rental$/.test(req.url())) {
    const body = req.postDataJSON?.() ?? {}
    if (body.action === 'reserve') posts.push({ status: res.status(), body: await res.json().catch(() => null) })
  }
})
if (FILM) {
  await p.goto(`${BASE}/rental/`)
  await p.waitForFunction(() => window.__film?.log.some((e) => e.what === 'poster-shown'), null, { timeout: 30000 })
  check('the page opens on the garage picture', await p.evaluate(() => document.body.classList.contains('film-mode')))
  const bx = await p.locator(`.film-car[data-car="${CAR}"]`).boundingBox()
  await p.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2)
  await p.waitForFunction((id) => window.__film.log.some((e) => e.what === 'landed' && e.car === id), CAR, { timeout: 15000 })
  check('one tap on the G 63 walks up to it', await p.evaluate((id) => window.__film.state().car === id, CAR))
} else {
  await p.goto(`${BASE}/rental/?live=1`)
  await p.waitForFunction((id) => window.__rental?.cars.find((c) => c.v.id === id)?.state === 'in', CAR, { timeout: 180000 })
  await p.waitForTimeout(600)
  check('the page opens on the lot', await p.evaluate(() => __rental.view.mode === 'lot' && !document.querySelector('.hero-cta')))
  // tap the car in the scene
  const [x, y] = await p.evaluate((id) => {
    const c = __rental.cars.find((q) => q.v.id === id)
    const v = c.g.position.clone(); v.y = c.size.y * 0.5; v.project(__rental.camera)
    return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]
  }, CAR)
  await p.mouse.click(x, y)
  await p.waitForFunction(() => __rental.view.mode === 'car' && !__rental.walking, null, { timeout: 10000 })
  check('one tap on the G 63 walks up to it', await p.evaluate((id) => __rental.cars[__rental.view.index].v.id === id, CAR))
}
// the dates in the panel
let dates, panel = null
for (let w = 0; w < 26 && !/Available/.test(panel?.avail ?? ''); w++) {
  const d = new Date(Date.UTC(2030, 1, 4 + 7 * w)), iso = (x) => x.toISOString().slice(0, 10)
  dates = [iso(d), iso(new Date(+d + 3 * 864e5))]
  for (const [sel, v] of [['#p-from', dates[0]], ['#p-to', dates[1]]]) {
    await p.fill(sel, v)
    await p.$eval(sel, (e) => e.blur())
  }
  await p.waitForFunction(() => /\S/.test(document.querySelector('#p-avail').textContent) && !document.querySelector('#p-total-amt').classList.contains('pending'), null, { timeout: 10000 })
  await p.waitForTimeout(300)
  panel = await p.evaluate(() => ({ avail: document.querySelector('#p-avail').textContent, total: document.querySelector('#p-total-amt').textContent, days: document.querySelector('#p-days').textContent }))
}
check(`the panel prices ${dates[0]} to ${dates[1]} (Mon-Thu, open)`, /Available/.test(panel.avail) && panel.total === '$3,034.25' && /3 days/.test(panel.days), JSON.stringify(panel))
await p.screenshot({ path: `${OUT}/${TAG}-live-1440-1-dates.jpg`, type: 'jpeg', quality: 78 })
await p.click('#btn-reserve')
await p.waitForSelector('#dlg-reserve[open]')
check('Reserve opens with the panel\'s dates', await p.evaluate(([a, b]) => document.querySelector('#r-fromD').value === a && document.querySelector('#r-toD').value === b, dates))
const step = () => p.$eval('#dlg-reserve', (d) => (d.textContent.match(/Step (\d) of 4/) ?? [])[1])
for (let i = 0; i < 2; i++) { await p.click('#dlg-reserve [data-next]'); await p.waitForTimeout(500) }
check('steps 1 and 2 pass with pickup and standard protection', (await step()) === '3')
for (const [k, v] of Object.entries(RENTER)) await p.fill(`#r-${k}`, v)
await p.check('#dlg-reserve input[name=agree]')
await p.click('#dlg-reserve [data-next]')
await p.waitForFunction(() => /Step 4 of 4/.test(document.querySelector('#dlg-reserve').textContent), null, { timeout: 5000 })
await p.screenshot({ path: `${OUT}/${TAG}-live-1440-2-review.jpg`, type: 'jpeg', quality: 78 })
await p.click('#dlg-reserve [data-next]')
await p.waitForFunction(() => document.querySelector('#r-title')?.textContent === 'Request received', null, { timeout: 15000 })
await p.screenshot({ path: `${OUT}/${TAG}-live-1440-3-receipt.jpg`, type: 'jpeg', quality: 78 })
const receipt = await p.$eval('#dlg-reserve', (d) => d.innerText)
const ref = (receipt.match(/R-\d{6}-[A-Z0-9]+/) ?? [])[0]
check('exactly one reserve request went out, answered 200', posts.length === 1 && posts[0].status === 200, `${posts.length} sent`)
check('the receipt shows a reference', Boolean(ref), ref)
await b.close()

const ov = await admin()
const rec = (ov.reservations ?? []).find((r) => r.ref === ref)
const status = await (await fetch(`${BASE}/api/rental?action=status&c=demo&ref=${encodeURIComponent(ref)}&email=${encodeURIComponent(RENTER.email)}`)).json()
check('the server holds one more reservation', (ov.reservations?.length ?? 0) === before + 1, `${before} → ${ov.reservations?.length}`)
check('server record: same reference and car', rec?.ref === ref && rec?.car === CAR, `${rec?.ref} ${rec?.car}`)
check('server record: the panel\'s dates, 10:00 to 10:00 Eastern', rec?.from === `${dates[0]}T15:00:00.000Z` && rec?.to === `${dates[1]}T15:00:00.000Z`, `${rec?.from} → ${rec?.to}`)
const amount = rec?.quote?.total ?? rec?.total
check('server record: total 3034.25, as the panel and receipt said', amount === 3034.25 && /3,034\.25/.test(receipt), String(amount))
check('server record: requested, marked as a test', rec?.status === 'requested' && /TEST RESERVATION/.test(JSON.stringify(rec)), rec?.status)
check('public status endpoint agrees', status?.ref === ref && /requested/i.test(JSON.stringify(status)), JSON.stringify(status).slice(0, 160))
writeFileSync(`${OUT}/${TAG}-live-booking-result.json`, JSON.stringify({ at: new Date().toISOString(), base: BASE, checks, post: posts[0], receipt, record: rec, status }, null, 2))
const failed = checks.filter((c) => !c.ok)
console.log(`\n${checks.length - failed.length}/${checks.length} passed`)
process.exit(failed.length ? 1 : 0)
