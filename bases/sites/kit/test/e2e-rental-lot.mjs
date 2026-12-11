// The Miami lot (public/rental, 2026-12-10): the page opens on the deck; one tap on a car walks up to it;
// drag turns it, scroll or the zoom buttons look closer; the dates and times in the panel price the trip
// in place without moving the camera; Back to the lot returns to the same car; the dates carry to the next
// car. Also: reduced motion cuts to the car, and with 3D slow or missing the cars stay bookable.
//
//   node test/e2e-rental-lot.mjs [base=http://localhost:8920] [out dir]
//   SIZES=1440x900,390x844,320x568 CASES=main,reduced,slow,no3d,edge,delivery to choose
// Needs the dev server (KIT_FAKE_MODEL=1 node dev.mjs). Uses the QA checkout's Playwright.
import { chromium } from '/Users/markus/automaton-premium/qa/node_modules/playwright/index.mjs'
import { mkdirSync } from 'node:fs'

const BASE = process.argv[2] ?? 'http://localhost:8920'
const OUT = process.argv[3] ?? new URL('../../out/learning/meridian/miami-lot/e2e', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const SIZES = (process.env.SIZES ?? '1440x900,390x844,320x568').split(',').map((s) => s.split('x').map(Number))
const CASES = (process.env.CASES ?? 'main,reduced,slow,no3d,edge,delivery').split(',')
const CAR = process.env.CAR ?? 'amg-g63'
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`) }

const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
async function page(W, H, { reduced = false, noWebGL = false, slow = false, failModel = null, manifest = null } = {}) {
  const phone = W < 861
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(e.message))
  if (noWebGL) await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a) } })
  if (slow) await p.route(/three\.module/, async (r) => { await new Promise((ok) => setTimeout(ok, 12000)); r.continue() })
  // a car whose model fails to load; Blender's manifest marking a car orbit: false
  if (failModel) await p.route(new RegExp(`/rental/models/${failModel}\\.glb`), (r) => r.fulfill({ status: 404, body: 'not found' }))
  if (manifest) await p.route(/\/rental\/lot\/manifest\.json/, (r) => r.fulfill({ json: manifest }))
  // the reserve request is never sent from these runs (the live check is separate): answered here
  await p.route(/\/api\/rental$/, async (r) => {
    const body = r.request().postDataJSON?.() ?? {}
    if (r.request().method() === 'POST' && body.action === 'reserve') return r.fulfill({ json: { ok: true, ref: 'R-QA-TEST', status: 'requested', total: 0 } })
    return r.continue()
  })
  p.phone = phone
  return p
}
const tap = (p, sel) => (p.phone ? p.tap(sel) : p.click(sel))
const ready = (p, id) => p.waitForFunction((id) => window.__rental?.cars.find((c) => c.v.id === id)?.state === 'in', id, { timeout: 180000 })
const settled = (p) => p.waitForFunction(() => !__rental.walking && Math.abs(__rental.view.az - __rental.view.azT) < 0.003 && Math.abs(__rental.view.dist - __rental.view.distT) < 0.003 && __rental.gap < 0.005, null, { timeout: 15000 })
const camAt = (p) => p.evaluate(() => __rental.camera.position.toArray())
// where the car shows on screen: in the garage's opening the near row stands in front of the far one, so the
// point is the one nearest the middle of the car's outline that picks this car
const screenOf = (p, id) => p.evaluate((id) => {
  const c = __rental.cars.find((x) => x.v.id === id)
  const [l, t, r, b] = __rental.screenBox(c)
  const m = [(l + r) / 2, (t + b) / 2]
  let best = null
  let bd = Infinity
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
    const x = l + (r - l) * i / 12
    const y = t + (b - t) * j / 12
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight || __rental.pick(x, y) !== c) continue
    const d = Math.hypot(x - m[0], y - m[1])
    if (d < bd) [best, bd] = [[x, y], d]
  }
  return best ?? m
}, id)
const total = (p) => p.waitForFunction(() => { const a = document.querySelector('#p-total-amt'); return a && !a.classList.contains('pending') && /\$/.test(a.textContent) && a.textContent }, null, { timeout: 10000 }).then((h) => h.jsonValue())
const quote = (p, car, d) => p.evaluate(async ([car, d]) => {
  const r = await fetch('/api/rental', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ c: 'demo', action: 'quote', car, ...d, delivery: 'pickup', protection: 'standard', extras: [] }) })
  return (await r.json()).total
}, [car, d])
// Request reservation is on screen and nothing covers its middle
const reachable = (p) => p.evaluate(() => {
  const b = document.querySelector('#btn-reserve')
  const r = b.getBoundingClientRect()
  if (!r.width || r.bottom > innerHeight || r.top < 0) return false
  const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  return e === b || b.contains(e)
})
const current = (p) => p.evaluate(() => ({ mode: __rental.view.mode, id: __rental.cars[__rental.view.index].v.id, model: document.querySelector('#p-model').textContent, photo: !document.querySelector('#handoff').hidden, note: document.querySelector('#handoff-note').textContent }))
const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n)

for (const [W, H] of SIZES) {
  const tag = `${W}`
  if (CASES.includes('main')) {
    const p = await page(W, H)
    await p.goto(`${BASE}/rental/?live=1`)
    await p.waitForSelector('#lotbar:not([hidden])')
    check(`${tag} opens on the lot: no opening screen, the six cars' buttons`, await p.evaluate(() => !document.querySelector('.hero-cta') && document.querySelectorAll('#lotbar [data-car]').length === 6 && !document.body.classList.contains('car-mode')))
    await ready(p, CAR)
    await p.waitForFunction(() => __rental.cars.every((c) => c.state === 'in' || c.state === 'failed'), null, { timeout: 240000 })
    await p.waitForTimeout(1500)
    // the garage's opening: all six cars in the frame at once, three facing three across the aisle, each one
    // large enough to tap, and a tap where each shows picks that car
    const six = await p.evaluate(() => {
      const top = document.querySelector('#hero').getBoundingClientRect().bottom
      const bar = document.querySelector('#lotbar').getBoundingClientRect().top
      return __rental.cars.map((c) => {
        const [l, t, r, b] = __rental.screenBox(c)
        return { id: c.v.id, row: c.row, w: Math.round(r - l), h: Math.round(b - t), inFrame: l >= -2 && r <= innerWidth + 2 && t >= top - 4 && b <= bar + 4 }
      })
    })
    check(`${tag} the opening shows all six cars between the headline and the car buttons`, six.every((c) => c.inFrame), JSON.stringify(six.filter((c) => !c.inFrame)))
    check(`${tag} three cars in each row, facing across the aisle`, await p.evaluate(() => [0, 1].every((r) => __rental.cars.filter((c) => c.row === r).length === 3) && __rental.cars.every((c) => Math.abs(c.g.rotation.y - (c.row ? Math.PI : 0)) < 1e-6)))
    // the tap area is the car's outline grown by a thumb's margin (lot.mjs pick): at least 44 px each way, and
    // a tap 12 px outside the outline, beside the car's middle, still takes that car
    const margin = await p.evaluate(() => Math.max(22, Math.min(innerWidth, innerHeight) * 0.05))
    check(`${tag} every car's tap area is at least 44 px each way`, six.every((c) => c.w + 2 * margin >= 44 && c.h + 2 * margin >= 44), JSON.stringify(six.map((c) => [c.id, c.w, c.h, margin])))
    const beside = await p.evaluate(() => __rental.cars.map((c) => {
      const [l, t, r, b] = __rental.screenBox(c)
      const y = (t + b) / 2
      return [c.v.id, __rental.pick(l - 12, y)?.v.id, __rental.pick(r + 12, y)?.v.id]
    }))
    check(`${tag} a tap just beside a car takes that car`, beside.every(([id, a, b]) => a === id || b === id), JSON.stringify(beside))
    const picks = []
    for (const c of six) {
      const [px, py] = await screenOf(p, c.id)
      picks.push([c.id, await p.evaluate(([x, y]) => __rental.pick(x, y)?.v.id, [px, py])])
    }
    check(`${tag} a tap where each car shows picks that car`, picks.every(([a, b]) => a === b), JSON.stringify(picks))
    await p.screenshot({ path: `${OUT}/${tag}-1-lot.jpg`, type: 'jpeg', quality: 78 })
    // one tap on the car itself
    const [x, y] = await screenOf(p, CAR)
    if (p.phone) await p.touchscreen.tap(x, y)
    else await p.mouse.click(x, y)
    await p.waitForTimeout(500)
    const walking = await p.evaluate(() => __rental.walking)
    await p.screenshot({ path: `${OUT}/${tag}-2-walk.jpg`, type: 'jpeg', quality: 78 })
    await settled(p)
    const picked = await p.evaluate(() => ({ mode: __rental.view.mode, id: __rental.cars[__rental.view.index].v.id, model: document.querySelector('#p-model').textContent, panel: !document.querySelector('#panel').hidden }))
    check(`${tag} one tap on the ${CAR} walks up to it`, picked.mode === 'car' && picked.id === CAR && picked.panel && walking, JSON.stringify(picked) + ` walking=${walking}`)
    await p.screenshot({ path: `${OUT}/${tag}-3-car.jpg`, type: 'jpeg', quality: 78 })
    // drag horizontally turns it
    const az0 = await p.evaluate(() => __rental.view.azT)
    const cx = p.phone ? W / 2 : W * 0.35
    const cy = p.phone ? H * 0.32 : H * 0.5
    if (p.phone) {
      const cdp = await p.context().newCDPSession(p)
      const pt = (x) => [{ x, y: cy }]
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(cx) })
      for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(cx - i * 15) })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx - 120, cy, { steps: 8 }); await p.mouse.up()
    }
    const az1 = await p.evaluate(() => __rental.view.azT)
    check(`${tag} a horizontal drag turns the car`, Math.abs(az1 - az0) > 0.3, `az ${az0.toFixed(2)} → ${az1.toFixed(2)}`)
    // closer: the wheel on a desktop, the pinch's equivalent buttons and keys everywhere
    const d0 = await p.evaluate(() => __rental.view.distT)
    if (p.phone) {
      const cdp = await p.context().newCDPSession(p)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 40, y: cy, id: 1 }, { x: cx + 40, y: cy, id: 2 }] })
      for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 40 - i * 12, y: cy, id: 1 }, { x: cx + 40 + i * 12, y: cy, id: 2 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      await p.mouse.move(cx, cy)
      await p.mouse.wheel(0, -300)
    }
    const d1 = await p.evaluate(() => __rental.view.distT)
    check(`${tag} ${p.phone ? 'pinch' : 'scroll'} looks closer`, d1 < d0 - 0.05, `dist ${d0.toFixed(2)} → ${d1.toFixed(2)}`)
    if (!p.phone) {
      await p.focus('body')
      await p.keyboard.press('ArrowLeft')
      await p.keyboard.press('-')
      const k = await p.evaluate(() => [__rental.view.azT, __rental.view.distT])
      check(`${tag} keyboard: arrows turn, minus zooms out`, Math.abs(k[0] - az1) > 0.3 && k[1] > d1, k.map((n) => n.toFixed(2)).join(', '))
    }
    await settled(p)
    // the dates and times price the trip in place, from the server's quote, and the camera stays put
    const before = await total(p)
    // a phone's sheet opens to edit (the car re-frames once into the space left above it), then the edit itself must not move it
    if (p.phone) { await tap(p, '#p-when'); await p.waitForTimeout(400); await settled(p) }
    const cam0 = await camAt(p)
    const to = await p.$eval('#p-to', (e) => e.value)
    const next = new Date(`${to}T12:00:00Z`); next.setUTCDate(next.getUTCDate() + 1)
    const toNew = next.toISOString().slice(0, 10)
    await p.fill('#p-to', toNew)
    await p.$eval('#p-to', (e) => e.blur())
    await p.selectOption('#p-toT', '15:00')
    await p.waitForFunction((b) => { const a = document.querySelector('#p-total-amt'); return a && !a.classList.contains('pending') && a.textContent !== b }, before, { timeout: 10000 })
    const after = await total(p)
    const d = await p.evaluate(() => ({ from: document.querySelector('#p-from').value, to: document.querySelector('#p-to').value }))
    const tz = 'America/New_York'
    const iso = (date, time) => p.evaluate(([date, time, tz]) => {
      // the company's wall clock as an instant (as ui.mjs zonedISO)
      const [Y, M, D] = date.split('-').map(Number); const [h, m] = time.split(':').map(Number)
      const wall = Date.UTC(Y, M - 1, D, h, m); let t = wall
      for (let i = 0; i < 2; i++) {
        const x = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map((q) => [q.type, q.value]))
        t += wall - Date.UTC(+x.year, x.month - 1, +x.day, +x.hour, +x.minute)
      }
      return new Date(t).toISOString()
    }, [date, time, tz])
    const server = await quote(p, CAR, { from: await iso(d.from, '10:00'), to: await iso(d.to, '15:00') })
    const cam1 = await camAt(p)
    const moved = Math.hypot(...cam1.map((v, i) => v - cam0[i]))
    check(`${tag} changing the return prices the trip in place from the server's quote`, after === money(server) && after !== before, `${before} → ${after}, server ${money(server)}`)
    check(`${tag} editing the dates leaves the camera where it was`, moved < 0.05, `moved ${moved.toFixed(3)} m`)
    await p.screenshot({ path: `${OUT}/${tag}-4-dates.jpg`, type: 'jpeg', quality: 78 })
    // back to the lot: the same car, the same place along the row
    if (p.phone && await p.evaluate(() => document.querySelector('#panel').classList.contains('open'))) await tap(p, '#sheet-grip')
    await tap(p, '#btn-fleet')
    await p.waitForTimeout(300)
    await p.waitForFunction(() => !__rental.walking, null, { timeout: 8000 })
    const back = await p.evaluate(() => ({ mode: __rental.view.mode, focus: document.activeElement?.dataset?.car }))
    check(`${tag} Back to the lot returns to the same car`, back.mode === 'lot' && back.focus === CAR, JSON.stringify(back))
    await p.screenshot({ path: `${OUT}/${tag}-5-back.jpg`, type: 'jpeg', quality: 78 })
    // the next car keeps the dates
    await tap(p, '#lotbar [data-car="cadillac-escalade"]')
    await p.waitForFunction(() => document.querySelector('#p-model').textContent === 'Escalade', null, { timeout: 8000 })
    const carried = await p.evaluate(() => [document.querySelector('#p-to').value, document.querySelector('#p-toT').value])
    check(`${tag} the dates carry to the next car`, carried[0] === toNew && carried[1] === '15:00', carried.join(' '))
    check(`${tag} no script errors`, !p.errors.length, p.errors.slice(0, 3).join(' | '))
    await p.context().close()
  }
  if (CASES.includes('reduced')) {
    const p = await page(W, H, { reduced: true })
    await p.goto(`${BASE}/rental/?live=1`)
    await ready(p, CAR)
    await tap(p, `#lotbar [data-car="${CAR}"]`)
    const s = await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok({ walking: __rental.walking, mode: __rental.view.mode, off: Math.abs(__rental.view.az - __rental.view.azT) })))))
    check(`${tag} reduced motion cuts straight to the car`, s.mode === 'car' && !s.walking && s.off < 0.01, JSON.stringify(s))
    await p.screenshot({ path: `${OUT}/${tag}-reduced.jpg`, type: 'jpeg', quality: 78 })
    await p.context().close()
  }
  if (CASES.includes('edge')) {
    const FAIL = 'mercedes-s580'
    const DEFECT = 'rolls-cullinan'
    const p = await page(W, H, { failModel: FAIL, manifest: { cars: { [DEFECT]: { orbit: false } } } })
    await p.goto(`${BASE}/rental/?live=1`)
    await ready(p, CAR)
    await p.waitForFunction((id) => __rental.cars.find((c) => c.v.id === id)?.state === 'failed', FAIL, { timeout: 60000 })
    // rapid taps: three on the G 63's spot while the camera starts to walk
    const [x, y] = await screenOf(p, CAR)
    for (let k = 0; k < 3; k++) { if (p.phone) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await p.waitForTimeout(140) }
    await settled(p)
    let c = await current(p)
    check(`${tag} rapid taps on the G 63 land on the G 63`, c.mode === 'car' && c.id === CAR && c.model === 'G 63' && !c.photo, JSON.stringify(c))
    // (on a phone the later taps can land on the booking sheet and open it; the bar comes back as it closes)
    if (p.phone && await p.evaluate(() => document.querySelector('#panel').classList.contains('open'))) await tap(p, '#sheet-grip')
    // Back during an approach: the lot, at the same car, its button focused
    await tap(p, '#btn-fleet')
    await settled(p)
    const [x2, y2] = await screenOf(p, CAR)
    if (p.phone) await p.touchscreen.tap(x2, y2); else await p.mouse.click(x2, y2)
    await p.waitForTimeout(450)
    const mid = await p.evaluate(() => __rental.walking)
    await tap(p, '#btn-fleet')
    await settled(p)
    const back = await p.evaluate(() => ({ mode: __rental.view.mode, focus: document.activeElement?.dataset?.car, car: document.body.classList.contains('car-mode') }))
    check(`${tag} Back during the approach returns to the lot at the G 63`, mid && back.mode === 'lot' && !back.car && back.focus === CAR, JSON.stringify({ mid, ...back }))
    // a model that failed to load: its photo, its booking
    await tap(p, `#lotbar [data-car="${FAIL}"]`)
    await settled(p)
    await p.waitForTimeout(300)
    c = await current(p)
    check(`${tag} a failed model shows that car's photo with its booking`, c.mode === 'car' && c.id === FAIL && /S 580/.test(c.model) && c.photo && /isn’t available/.test(c.note) && await reachable(p), JSON.stringify(c))
    await p.screenshot({ path: `${OUT}/${tag}-edge-failed.jpg`, type: 'jpeg', quality: 78 })
    await tap(p, '#btn-reserve')
    await p.waitForSelector('#dlg-reserve[open]', { timeout: 5000 })
    check(`${tag} Reserve opens on the failed-model car`, await p.$eval('#dlg-reserve', (d) => /S 580/.test(d.querySelector('select[name=car], #r-car')?.selectedOptions?.[0]?.textContent ?? d.textContent)))
    await p.keyboard.press('Escape')
    await p.waitForTimeout(300)
    // to the G 63 in 3D (the photo goes), then the car marked orbit: false (its photo, booking live)
    await tap(p, '#prev')
    await settled(p)
    c = await current(p)
    check(`${tag} moving on to a car in 3D lets the photo go`, c.id === CAR && !c.photo, JSON.stringify(c))
    await tap(p, '#prev')
    await settled(p)
    await p.waitForTimeout(300)
    c = await current(p)
    check(`${tag} a car marked orbit: false opens on its photo with booking`, c.id === DEFECT && c.photo && /being reworked/.test(c.note) && /Cullinan/.test(c.model) && await reachable(p), JSON.stringify(c))
    await p.screenshot({ path: `${OUT}/${tag}-edge-photo.jpg`, type: 'jpeg', quality: 78 })
    await tap(p, '#btn-fleet')
    await settled(p)
    c = await current(p)
    check(`${tag} Back from a photo returns to the lot with the photo gone`, c.mode === 'lot' && !c.photo, JSON.stringify(c))
    check(`${tag} edge cases: no script errors`, !p.errors.length, p.errors.slice(0, 3).join(' | '))
    await p.context().close()
  }
  if (CASES.includes('delivery')) {
    const p = await page(W, H, { reduced: true })
    await p.goto(`${BASE}/rental/?live=1`)
    await ready(p, CAR)
    await tap(p, `#lotbar [data-car="${CAR}"]`)
    await settled(p)
    if (p.phone) { await tap(p, '#p-when'); await p.waitForTimeout(500) }
    const t0 = await total(p)
    const tot = async (v) => { await p.selectOption('#p-del', v); await p.waitForTimeout(250); return [await total(p), await p.$eval('#p-del-note', (n) => (n.hidden ? '' : n.textContent))] }
    const [th] = await tot('hotel')
    const [tf, warn] = await tot('further')
    const num = (m) => Number(m.replace(/[$,]/g, ''))
    check(`${tag} panel: hotel delivery adds its fee both ways, taxed`, Math.abs(num(th) - num(t0) - 214) < 0.01, `${t0} → ${th}`)
    check(`${tag} panel: delivery outside the area is priced on request, said before Reserve`, tf === t0 && /not in this total/.test(warn), `${tf}: ${warn}`)
    await tap(p, '#btn-reserve')
    await p.waitForSelector('#dlg-reserve[open]')
    await p.click('#dlg-reserve [data-next]')
    await p.waitForFunction(() => /Step 2 of 4/.test(document.querySelector('#dlg-reserve').textContent), null, { timeout: 8000 })
    const s2 = await p.$eval('#dlg-reserve', (d) => [d.querySelector('[name=delivery]:checked')?.value, d.querySelector('.p-warn')?.textContent ?? ''])
    check(`${tag} Reserve keeps the panel's delivery and says it is priced on request`, s2[0] === 'further' && /not in the estimated total/.test(s2[1]), JSON.stringify(s2))
    await p.fill('#r-address', 'TEST: Naples, FL')
    await p.click('#dlg-reserve [data-next]')
    await p.waitForSelector('#r-name')
    for (const [k, v] of Object.entries({ name: 'TEST Delivery Check', age: '30', email: 'test@example.com', phone: '305 555 0199' })) await p.fill(`#r-${k}`, v)
    await p.check('#dlg-reserve input[name=agree]')
    await p.click('#dlg-reserve [data-next]')
    await p.waitForFunction(() => /Step 4 of 4/.test(document.querySelector('#dlg-reserve').textContent), null, { timeout: 8000 })
    const rv = await p.$eval('#dlg-reserve', (d) => d.innerText)
    check(`${tag} the review says delivery is not in the total before Send`, /Delivery is not in this total/.test(rv) && /To be quoted/.test(rv) && rv.includes(tf), tf)
    await p.screenshot({ path: `${OUT}/${tag}-delivery-review.jpg`, type: 'jpeg', quality: 78 })
    check(`${tag} delivery: no script errors`, !p.errors.length, p.errors.slice(0, 3).join(' | '))
    await p.context().close()
  }
  for (const kind of ['slow', 'no3d']) {
    if (!CASES.includes(kind)) continue
    const p = await page(W, H, kind === 'slow' ? { slow: true } : { noWebGL: true })
    await p.goto(`${BASE}/rental/?live=1`)
    await p.waitForTimeout(1500)
    // slow: the lot's buttons are there before the 3D; no 3D: photo mode's cards
    const sel = kind === 'slow' ? `#lotbar [data-car="${CAR}"]` : `.lite-card [data-reserve="${CAR}"]`
    await p.waitForSelector(sel, { timeout: 8000 })
    const pre = await p.evaluate(() => Boolean(window.__rental))
    await tap(p, sel)
    if (kind === 'slow') await p.waitForFunction(() => document.querySelector('#p-model').textContent === 'G 63' && !document.querySelector('#panel').hidden, null, { timeout: 5000 })
    if (kind === 'slow') await tap(p, '#btn-reserve')
    await p.waitForSelector('#dlg-reserve[open]', { timeout: 5000 })
    const step = await p.$eval('#dlg-reserve', (d) => d.textContent.includes('Step 1 of 4'))
    check(`${tag} ${kind === 'slow' ? '3D still loading' : 'no WebGL'}: the ${CAR} opens Reserve`, step && !pre, `3D up: ${pre}`)
    await p.screenshot({ path: `${OUT}/${tag}-${kind}.jpg`, type: 'jpeg', quality: 78 })
    await p.context().close()
  }
}
await b.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
