// The garage film (public/rental/film.mjs, 2026-12-10): the page opens on the overhead garage picture, every
// car a button where it stands; a tap on the G 63 plays its approach and lands beside the booking panel; a
// scroll (a swipe on a phone) walks to the driver's door and into the labelled cabin and back; the dates
// price the trip; Back returns to the garage; the opposite corner's S 580 (no film yet) lands on its photo.
// Also: a slow line, rapid reselection, reduced motion, and a clip that fails.
//
//   node test/e2e-rental-film.mjs [base=http://localhost:8920] [out dir]
//   SIZES=1440x900,390x844  CASES=main,slow,rapid,reduced,keys,fail,cover (keys: desktop only)
// Needs the dev server (KIT_FAKE_MODEL=1 node dev.mjs). Uses the QA checkout's Playwright. The main case
// records one uninterrupted video per size (out dir, film-main-<size>.webm) and stills of both hand-offs.
import { chromium } from '/Users/markus/automaton-premium/qa/node_modules/playwright/index.mjs'
import { mkdirSync, renameSync } from 'node:fs'

const BASE = process.argv[2] ?? 'http://localhost:8920'
const OUT = process.argv[3] ?? new URL('../../out/learning/meridian/film/e2e', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const SIZES = (process.env.SIZES ?? '1440x900,390x844').split(',').map((s) => s.split('x').map(Number))
const CASES = (process.env.CASES ?? 'main,slow,rapid,reduced,keys,fail,cover').split(',')
const p_isPhone = (W) => W < 861
const CAR = 'amg-g63'
// PACE=1: the main case holds each state as a visitor would (for a recording to watch), same checks
const rest = (p, ms) => (process.env.PACE ? p.waitForTimeout(ms) : null)
const OTHER = 'mercedes-s580'          // the opposite corner on the desktop picture
let dates = ['2030-02-04', '2030-02-08']   // set by the dates step to the first open Monday-to-Friday week
const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`) }

const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
async function page(W, H, { reduced = false, record = null, slow = false, failClip = false } = {}) {
  const phone = W < 861
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1,
    reducedMotion: reduced ? 'reduce' : 'no-preference', ...(record ? { recordVideo: { dir: OUT, size: { width: W, height: H } } } : {}) })
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') p.errors.push(m.text()) })
  if (slow) {
    const cdp = await ctx.newCDPSession(p)
    await cdp.send('Network.enable')
    // a weak 4G / busy 3G line: 1.6 Mb/s down, 150 ms
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200 * 1024, uploadThroughput: 90 * 1024 })
    p.cdp = cdp
  }
  if (failClip) await p.route(/approach-(desktop|portrait)\.mp4/, (r) => r.fulfill({ status: 404, body: 'not found' }))
  // the reserve request is never sent from these runs (the live check is separate): answered here
  await p.route(/\/api\/rental$/, async (r) => {
    const body = r.request().postDataJSON?.() ?? {}
    if (r.request().method() === 'POST' && body.action === 'reserve') return r.fulfill({ json: { ok: true, ref: 'R-QA-TEST', status: 'requested', total: 0 } })
    return r.continue()
  })
  p.phone = phone
  p.ctx = ctx
  return p
}
const log = (p) => p.evaluate(() => window.__film.log.map((e) => e.what))
const state = (p) => p.evaluate(() => window.__film.state())
const until = (p, what, timeout = 20000) => p.waitForFunction((w) => window.__film?.log.some((e) => e.what === w), what, { timeout })
const carButton = (p, id) => p.locator(`.film-car[data-car="${id}"]`)
async function pick(p, id) {
  const bx = await carButton(p, id).boundingBox()
  const at = [bx.x + bx.width / 2, bx.y + bx.height / 2]
  if (p.phone) await p.touchscreen.tap(...at)
  else await p.mouse.click(...at)
}
async function shot(p, name) { await p.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 80 }) }
// a scroll over the car (desktop) or a swipe on the picture (phone), in steps like a hand's
async function walk(p, frames) {
  if (!p.phone) {
    await p.mouse.move(p.viewportSize().width * 0.3, p.viewportSize().height * 0.5)
    const steps = Math.ceil(Math.abs(frames) / 2)
    for (let i = 0; i < steps; i++) {
      await p.mouse.wheel(0, Math.sign(frames) * 32)
      await p.waitForTimeout(40)
    }
    return
  }
  // strokes a thumb makes on the picture (between the top bars and the booking sheet): up walks on, down walks back
  const cdp = p.cdp ?? (p.cdp = await p.ctx.newCDPSession(p))
  const { width: W, height: H } = p.viewportSize()
  let left = frames
  while (Math.abs(left) > 0.5) {
    const f = Math.sign(left) * Math.min(Math.abs(left), 34)
    left -= f
    const dy = -f * 7
    const y0 = dy < 0 ? H * 0.52 : H * 0.16
    const pts = 12
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: W * 0.5, y: y0 }] })
    for (let i = 1; i <= pts; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: W * 0.5, y: y0 + dy * i / pts }] })
      await p.waitForTimeout(30)
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await p.waitForTimeout(120)
  }
}
const settledFrame = async (p) => {
  await p.waitForFunction(() => { const s = window.__film.state(); return s.frame === Math.round(s.target) }, null, { timeout: 15000 }).catch(() => {})
  return state(p)
}

for (const [W, H] of SIZES) {
  const tag = `${W}`
  if (CASES.includes('main')) {
    const p = await page(W, H, { record: true })
    const t0 = Date.now()
    await p.goto(`${BASE}/rental/`)
    await until(p, 'poster-shown')
    check(`${tag} the garage picture shows (${Date.now() - t0} ms)`, true)
    await p.waitForTimeout(700)
    await shot(p, `film-${tag}-1-garage`)
    await rest(p, 2500)
    // the buttons stand on the cars: the middle of each car's outline on the picture hits that car's button
    const aligned = await p.evaluate(() => [...document.querySelectorAll('.film-car')].map((b) => {
      const r = b.getBoundingClientRect()
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { id: b.dataset.car, hit: el?.closest('.film-car')?.dataset.car ?? null, w: Math.round(r.width), h: Math.round(r.height), on: r.left >= -2 && r.top >= -2 && r.right <= innerWidth + 2 && r.bottom <= innerHeight + 2 }
    }))
    check(`${tag} six car buttons, each on its car, on screen and ≥44 px`, aligned.length === 6 && aligned.every((a) => a.hit === a.id && a.on && a.w >= 44 && a.h >= 44), JSON.stringify(aligned.filter((a) => a.hit !== a.id || !a.on)))
    const names = await p.$$eval('.film-car', (bs) => bs.map((b) => b.getAttribute('aria-label')))
    check(`${tag} each button names its car and rate`, names.every((n) => /\$[\d,]+ a day/.test(n)), names[0])
    // tap the G 63: poster -> clip -> landing, one movement
    await pick(p, CAR)
    await until(p, 'clip-first-frame', 15000)
    await shot(p, `film-${tag}-2-handoff-poster-to-clip`)
    await until(p, 'panel-in', 15000)
    await until(p, 'landed', 15000)
    await shot(p, `film-${tag}-3-landed`)
    await rest(p, 2500)
    const L = await p.evaluate(() => window.__film.log)
    const sel = L.find((e) => e.what === 'select')
    const first = L.find((e) => e.what === 'clip-first-frame')
    const pin = L.find((e) => e.what === 'panel-in')
    const landed = L.find((e) => e.what === 'landed')
    check(`${tag} the clip starts on the poster's frame, plays, and lands`, first && landed && L.some((e) => e.what === 'clip-to-still'), `first frame ${first.t - sel.t} ms after the tap, landed ${landed.t - sel.t} ms`)
    check(`${tag} the panel comes in near the end`, pin.t > first.t + 800 && pin.t <= landed.t + 50, `${pin.t - first.t} ms into the clip`)
    const sc = await p.evaluate(() => ({ car: window.UI_CAR ?? null, model: document.querySelector('#p-model').textContent, panel: !document.querySelector('#panel').hidden }))
    check(`${tag} one car: the G 63's panel`, sc.panel && /G 63/.test(sc.model), sc.model)
    // the walk: halfway into the cabin, stop, back
    let maxCache = 0
    const watch = setInterval(async () => { try { const s = await state(p); maxCache = Math.max(maxCache, s.cached + s.loading) } catch {} }, 60)
    const n = (await state(p)).n
    await walk(p, Math.round(n * 0.55))
    let s = await settledFrame(p)
    await shot(p, `film-${tag}-4-walk-half`)
    await rest(p, 1800)
    check(`${tag} a scroll walks on (frame ${s.frame} of ${n})`, s.frame >= n * 0.35, JSON.stringify(s))
    await walk(p, Math.round(n * 0.4))
    s = await settledFrame(p)
    await shot(p, `film-${tag}-5-cabin`)
    await rest(p, 2200)
    const cab = await p.evaluate(() => ({ note: document.querySelector('#vb-note')?.textContent ?? '', shown: !document.querySelector('#viewbar').hidden && !document.querySelector('#vb-note').hidden }))
    check(`${tag} the cabin is labelled illustrative`, s.cabinFrom == null || (s.frame >= s.cabinFrom + 4 ? cab.shown && /Illustrative/.test(cab.note) : true), JSON.stringify({ frame: s.frame, ...cab }))
    const before = s.frame
    await walk(p, -Math.round(n * 0.6))
    s = await settledFrame(p)
    check(`${tag} and back (frame ${before} → ${s.frame})`, s.frame < before - n * 0.3, JSON.stringify(s))
    clearInterval(watch)
    check(`${tag} the frame cache stays small (max ${maxCache})`, maxCache <= (p.phone ? 10 : 20), `of ${n} frames`)
    // the dates
    if (p.phone) { await p.tap('#p-when'); await p.waitForTimeout(400) }
    // an open four-day trip (Monday to Friday): earlier test requests hold some weeks, so step a week at a time
    const was = await p.evaluate(() => document.querySelector('#p-total-amt').textContent)
    let tot = null
    for (let w = 0; w < 26 && !/Available/.test(tot?.avail ?? ''); w++) {
      const d = new Date(Date.UTC(2030, 1, 4 + 7 * w)), iso = (x) => x.toISOString().slice(0, 10)
      dates = [iso(d), iso(new Date(+d + 4 * 864e5))]
      for (const [sel2, v] of [['#p-from', dates[0]], ['#p-to', dates[1]]]) {
        await p.fill(sel2, v)
        await p.$eval(sel2, (e) => e.blur())
      }
      await p.waitForFunction(() => !document.querySelector('#p-total-amt').classList.contains('pending') && /\S/.test(document.querySelector('#p-avail').textContent), null, { timeout: 10000 })
      await p.waitForTimeout(300)
      tot = await p.evaluate(() => ({ avail: document.querySelector('#p-avail').textContent, total: document.querySelector('#p-total-amt').textContent, days: document.querySelector('#p-days').textContent }))
    }
    check(`${tag} open dates price the trip, the total changes`, /Available/.test(tot.avail) && /4 days/.test(tot.days) && /\$/.test(tot.total) && tot.total !== was, JSON.stringify({ was, ...tot, dates }))
    await shot(p, `film-${tag}-6-dates`)
    await rest(p, 2000)
    if (p.phone && await p.evaluate(() => document.querySelector('#panel').classList.contains('open'))) { await p.tap('#sheet-grip'); await p.waitForTimeout(400) }
    // back to the garage, then the opposite corner
    await p.click('#btn-fleet')
    await until(p, 'back')
    await p.waitForTimeout(500)
    const back = await p.evaluate(() => ({ cars: getComputedStyle(document.querySelector('.film-cars')).display !== 'none', panel: document.querySelector('#panel').hidden, focus: document.activeElement?.dataset?.car ?? null }))
    check(`${tag} Back returns to the garage, focus on the G 63`, back.cars && back.panel && back.focus === CAR, JSON.stringify(back))
    await shot(p, `film-${tag}-7-back`)
    await rest(p, 1500)
    await pick(p, OTHER)
    await p.waitForFunction((id) => window.__film.log.some((e) => e.what === 'landed' && e.car === id), OTHER, { timeout: 15000 })
    await p.waitForTimeout(600)
    const o = await p.evaluate(() => ({ model: document.querySelector('#p-model').textContent, from: document.querySelector('#p-from').value, to: document.querySelector('#p-to').value }))
    check(`${tag} the S 580 opens beside its panel, the dates kept`, /S 580/.test(o.model) && o.from === dates[0] && o.to === dates[1], JSON.stringify(o))
    await shot(p, `film-${tag}-8-s580`)
    await rest(p, 2500)
    check(`${tag} no page errors`, p.errors.length === 0, p.errors.join(' | ').slice(0, 300))
    const vid = await p.video()?.path()
    await p.ctx.close()
    if (vid) renameSync(vid, `${OUT}/film-main-${tag}${process.env.PACE ? '-paced' : ''}.webm`)
  }
  if (CASES.includes('slow')) {
    const p = await page(W, H, { slow: true })
    const t0 = Date.now()
    await p.goto(`${BASE}/rental/`)
    await until(p, 'poster-shown', 60000)
    const shown = Date.now() - t0
    check(`${tag} slow line: the garage picture shows (${shown} ms)`, shown < 15000)
    await p.waitForTimeout(400)
    await pick(p, CAR)
    await until(p, 'landed', 30000)
    const L = await p.evaluate(() => window.__film.log)
    const sel = L.find((e) => e.what === 'select')
    const landed = L.find((e) => e.what === 'landed')
    const fl = L.find((e) => e.what === 'approach-failed')
    const ff = L.find((e) => e.what === 'clip-first-frame')
    const booked = L.find((e) => e.what === 'panel-in') ?? landed
    const how = fl ? `cut to the still (${fl.why}${ff ? `, first frame at ${ff.t - sel.t} ms` : ''})` : `played the clip (first frame at ${ff.t - sel.t} ms)`
    check(`${tag} slow line: tapped, ${how}, booking ready ${booked.t - sel.t} ms after the tap, still ${landed.t - sel.t} ms`, booked.t - sel.t < 8000 && !(await p.evaluate(() => document.querySelector('#panel').hidden)))
    // the picture of the end state, once the total is in and the panel has finished arriving
    await p.waitForFunction(() => !document.querySelector('#p-total-amt')?.classList.contains('pending'), null, { timeout: 10000 }).catch(() => {})
    await p.waitForTimeout(900)
    await shot(p, `film-${tag}-slow-landed`)
    check(`${tag} slow line: no page errors`, p.errors.length === 0, p.errors.join(' | ').slice(0, 300))
    await p.ctx.close()
  }
  if (CASES.includes('rapid')) {
    const p = await page(W, H)
    await p.goto(`${BASE}/rental/`)
    await until(p, 'poster-shown')
    await p.waitForTimeout(400)
    // the G 63, then at once the Cullinan (from the fleet list's handler: the same select) and Back, then the G 63 again
    await pick(p, CAR)
    await p.waitForTimeout(120)
    await p.evaluate(() => history.back())
    await p.waitForTimeout(120)
    await pick(p, 'rolls-cullinan')
    await p.waitForTimeout(90)
    await p.evaluate(() => history.back())
    await p.waitForTimeout(90)
    await pick(p, CAR)
    // the G 63's own landing, after the last choice
    await p.waitForFunction((id) => { const L = window.__film.log; const i = L.findLastIndex((e) => e.what === 'select'); return L.slice(i).some((e) => e.what === 'landed' && e.car === id) }, CAR, { timeout: 20000 })
    await p.waitForTimeout(1000)
    const L = await p.evaluate(() => window.__film.log)
    // every landing belongs to the car chosen most recently at that moment (no callback from an older choice
    // lands), and the last choice is the one on screen with its own panel
    let chosen = null
    const stray = []
    for (const e of L) {
      if (e.what === 'select') chosen = e.car
      else if (e.what === 'back') chosen = null
      else if (e.what === 'landed' && e.car !== chosen) stray.push(`${e.car} while ${chosen}`)
    }
    const panel = await p.evaluate(() => document.querySelector('#p-model').textContent)
    const s = await state(p)
    const last = L.filter((e) => e.what === 'landed').at(-1)
    check(`${tag} rapid reselection: no stale landing, the last choice on screen`, !stray.length && last?.car === CAR && s.car === CAR && /G 63/.test(panel), JSON.stringify({ stray, seq: L.map((e) => e.what + (e.car ? ':' + e.car.split('-')[0] : '')) }))
    check(`${tag} rapid reselection: no page errors`, p.errors.length === 0, p.errors.join(' | ').slice(0, 300))
    await p.ctx.close()
  }
  if (CASES.includes('reduced')) {
    const p = await page(W, H, { reduced: true })
    await p.goto(`${BASE}/rental/`)
    await until(p, 'poster-shown')
    await p.waitForTimeout(300)
    await pick(p, CAR)
    await until(p, 'landed', 10000)
    const L = await log(p)
    check(`${tag} reduced motion: a cut to the landing, no clip`, !L.includes('clip-first-frame'), L.join(','))
    const n = (await state(p)).n
    await p.click('#viewbar [data-side="interior"]')
    let s = await settledFrame(p)
    // the picture of the end state, once the total is in and the panel has finished arriving
    await p.waitForFunction(() => !document.querySelector('#p-total-amt')?.classList.contains('pending'), null, { timeout: 10000 }).catch(() => {})
    await p.waitForTimeout(900)
    await shot(p, `film-${tag}-reduced-cabin`)
    check(`${tag} reduced motion: Cabin cuts to the last frame`, s.frame === n - 1, JSON.stringify(s))
    await p.click('#viewbar [data-side="exterior"]')
    s = await settledFrame(p)
    check(`${tag} reduced motion: Exterior cuts back`, s.frame === 0, JSON.stringify(s))
    if (!p.phone) {
      await p.mouse.move(W * 0.3, H * 0.5)
      await p.mouse.wheel(0, 400)
      await p.waitForTimeout(300)
      check(`${tag} reduced motion: the wheel doesn't scrub`, (await state(p)).frame === 0)
    }
    await p.ctx.close()
  }
  if (CASES.includes('keys') && !p_isPhone(W)) {
    // the keyboard: Tab to the G 63's button, Enter; focus waits on Back during the clip, then the car's name
    const p = await page(W, H)
    await p.goto(`${BASE}/rental/`)
    await until(p, 'poster-shown')
    await p.focus(`.film-car[data-car="${CAR}"]`)
    const ring = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle)
    await p.keyboard.press('Enter')
    await until(p, 'clip-first-frame', 15000)
    const during = await p.evaluate(() => document.activeElement?.id)
    await until(p, 'landed', 15000)
    await p.waitForTimeout(300)
    const after = await p.evaluate(() => document.activeElement?.id)
    check(`${tag} keyboard: Enter on the G 63, focus on Back during the clip, then on its name`, ring !== 'none' && during === 'btn-fleet' && after === 'p-model', JSON.stringify({ ring, during, after }))
    await p.keyboard.press('Escape')
    await until(p, 'back')
    await p.waitForTimeout(200)
    check(`${tag} keyboard: Escape returns to the garage, focus on the G 63`, await p.evaluate((id) => document.activeElement?.dataset?.car === id, CAR))
    await p.ctx.close()
  }
  if (CASES.includes('fail')) {
    const p = await page(W, H, { failClip: true })
    await p.goto(`${BASE}/rental/`)
    await until(p, 'poster-shown')
    await p.waitForTimeout(300)
    await pick(p, CAR)
    await until(p, 'landed', 10000)
    const L = await p.evaluate(() => window.__film.log)
    const sel = L.find((e) => e.what === 'select')
    const landed = L.find((e) => e.what === 'landed')
    check(`${tag} failed clip: the still and booking, ${landed.t - sel.t} ms after the tap`, L.some((e) => e.what === 'approach-failed') && landed.t - sel.t < 2500 && !(await p.evaluate(() => document.querySelector('#panel').hidden)))
    // the picture of the end state, once the total is in and the panel has finished arriving
    await p.waitForFunction(() => !document.querySelector('#p-total-amt')?.classList.contains('pending'), null, { timeout: 10000 }).catch(() => {})
    await p.waitForTimeout(900)
    await shot(p, `film-${tag}-fail-landed`)
    await p.ctx.close()
  }
  // a car with a published operator walkthrough (the pipeline's record, injected here as a TEST record): the
  // approach still plays, then the car lands on its still A where the record has one, else on its cover
  for (const variant of CASES.includes('cover') ? ['cover', 'still A'] : []) {
    const p = await page(W, H)
    await p.route(/\/api\/rental\?action=company/, async (r) => {
      const res = await r.fetch()
      const j = await res.json()
      const v = (j.fleet ?? j.company?.fleet ?? []).find((q) => q.id === CAR)
      const img = `/rental/posters/${CAR}.jpg`
      const still = (src, alt) => ({ t: 2, width: 1600, height: 900, jpg: src, webp: src, avif: src, small: { width: 800, height: 450, jpg: src, webp: src, avif: src }, alt })
      const a = `/rental/film/demo/${CAR}/land-desktop.jpg`   // a picture other than the cover
      if (v) v.walkthrough = { vehicleId: CAR, revision: 'qa-r1', orientation: 'landscape', test: true, label: 'TEST walkthrough (QA)', cover: still(img, 'The G 63 from the operator walkthrough'), stills: variant === 'still A' ? { a: still(a, 'The G 63, still A of the walkthrough'), b: null } : { a: null, b: null }, transition: null }
      return r.fulfill({ response: res, json: j })
    })
    await p.goto(`${BASE}/rental/`)
    await until(p, 'poster-shown')
    await p.evaluate(() => addEventListener('rental:settled', (e) => (window.__settled = e.detail)))
    await p.waitForTimeout(300)
    await pick(p, CAR)
    await until(p, 'landed', 15000)
    await p.waitForTimeout(700)
    const o = await p.evaluate(() => ({ clip: window.__film.log.some((e) => e.what === 'clip-first-frame'), src: document.querySelector('.film-still').currentSrc, alt: document.querySelector('.film-still').alt, walk: !document.querySelector('.film-walk').hidden, tabs: !document.querySelector('#viewbar .sides').hidden, note: document.querySelector('#vb-note').hidden ? '' : document.querySelector('#vb-note').textContent, settled: window.__settled ?? null, panel: !document.querySelector('#panel').hidden }))
    const want = variant === 'still A' ? /demo\/amg-g63\/land-desktop\.jpg/ : /posters\/amg-g63\.jpg/
    check(`${tag} walkthrough ${variant}: the clip plays, then the car lands on its ${variant} with booking`, o.clip && want.test(o.src) && (variant === 'still A' ? /still A/ : /operator walkthrough/).test(o.alt) && o.panel, JSON.stringify(o))
    check(`${tag} walkthrough ${variant}: no walk or tabs, its TEST label shown, vehicleId handed over`, !o.walk && !o.tabs && o.note === 'TEST walkthrough (QA)' && o.settled?.vehicleId === CAR && o.settled?.walkthroughRevision === 'qa-r1', JSON.stringify(o))
    await shot(p, `film-${tag}-${variant === 'still A' ? 'stilla' : 'cover'}-landed`)
    await p.ctx.close()
  }
}
await b.close()
const bad = results.filter((r) => !r.ok)
console.log(`\n${results.length - bad.length}/${results.length} passed`)
process.exit(bad.length ? 1 : 0)
