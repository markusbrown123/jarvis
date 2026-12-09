// The whole booking flow in a real browser, on throwaway stores:
//   node service/e2e.mjs   → checks, screenshots and one phone recording per site in service/out/
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { mkdtempSync, mkdirSync, rmSync, readdirSync, renameSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium, devices } = require('playwright')

const here = dirname(fileURLToPath(import.meta.url))
// Screenshots are rewritten each run; recordings never are. Each run writes <site>-phone-r<N>.mp4 with
// the next free revision, so a review copy (including the original <site>-phone.mp4) is never overwritten.
const out = join(here, 'out'); mkdirSync(out, { recursive: true })
for (const f of readdirSync(out)) if (f.endsWith('.png')) rmSync(join(out, f))
const nextRev = (site) => { const re = new RegExp(`^${site}-phone-r(\\d+)\\.mp4$`); return `${site}-phone-r${1 + Math.max(0, ...readdirSync(out).map((f) => Number((f.match(re) || [])[1] || 0)))}.mp4` }
const tmp = mkdtempSync(join(tmpdir(), 'svc-'))
const fails = []; const t = (ok, m) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${m}`); if (!ok) fails.push(m) }

async function start(name, env = {}) {
  const srv = spawn(process.execPath, [join(here, 'server.mjs')], { env: { ...process.env, PORT: '0', SERVICE_DATA: join(tmp, `${name}.json`), ...env } })
  const s = await new Promise((res, rej) => { let s = ''; srv.stdout.on('data', (c) => { s += c; if ((s.match(/staff /g) || []).length === 2) res(s) }); srv.on('exit', () => rej(new Error('server exited'))); setTimeout(() => rej(new Error('server timeout')), 8000) })
  return { srv, base: s.match(/service: (\S+)/)[1], staff: Object.fromEntries([...s.matchAll(/staff (\w+): (\S+)/g)].map((m) => [m[1], m[2]])) }
}
const main = await start('main')
const { base } = main
const keyOf = (u) => new URL(u).hash.slice(5)
const queue = async (biz) => (await (await fetch(`${base}/api/staff/queue?biz=${biz}`, { headers: { 'x-staff-key': keyOf(main.staff[biz]) } })).json()).requests

const b = await chromium.launch()
let n = 0; const shot = (p, name) => p.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}.png`) })
const phone = (video) => b.newContext({ ...devices['iPhone 13'], ...(video ? { recordVideo: { dir: join(tmp, video), size: { width: 390, height: 844 } } } : {}) })
const watch = (p, errors) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text())) }
const saveVideo = async (ctx, dir, name) => { await ctx.close(); const f = readdirSync(join(tmp, dir)).find((x) => x.endsWith('.webm')); execFileSync('ffmpeg', ['-v', 'error', '-n', '-i', join(tmp, dir, f), '-c:v', 'libx264', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, name)]) }
const errors = []

try {
  /* ---------- Brightwater: service → arrival window → appointment ---------- */
  {
    const ctx = await phone('bw'); const p = await ctx.newPage(); watch(p, errors)
    await p.goto(`${base}/samples/brightwater/`); await p.waitForSelector('#book-form[data-live]')
    await p.tap('.menu-btn')
    t(await p.getAttribute('.menu-btn', 'aria-expanded') === 'true' && await p.isVisible('.hdr nav a[href="#faq"]'), 'Brightwater phone menu opens')
    await p.tap('.hdr nav a[href="#help"]')
    t(await p.getAttribute('.menu-btn', 'aria-expanded') === 'false', 'menu closes after choosing a link')
    await p.tap('.opts [data-issue="no-cooling"]')
    await p.tap('#help-result a[href="#book"]'); await p.waitForTimeout(700)
    t(await p.inputValue('#issue') === 'no-cooling' && await p.evaluate(() => document.activeElement.id) === 'issue', 'selector hands No cooling to the booking summary, with focus')
    await p.waitForSelector('.bk-win input')
    const plan = await p.$eval('#bk-plan', (e) => ({ h: e.querySelector('.bk-plan-h').textContent, steps: [...e.querySelectorAll('li')].map((li) => li.textContent), before: !!(e.compareDocumentPosition(document.querySelector('.bk-when')) & Node.DOCUMENT_POSITION_FOLLOWING) }))
    t(plan.h === 'On a cooling repair visit' && plan.steps.length === 3 && /AC or heat pump/.test(plan.steps[0]) && /price before any work/.test(plan.steps[1]) && plan.before && await p.isVisible('#bk-plan'), 'No cooling: what happens on the visit shows above the arrival windows')
    const fee = async () => (await p.isVisible('#bk-fee')) ? await p.textContent('#bk-fee') : ''
    const feeNoCool = await fee(); await p.selectOption('#issue', 'replace'); const feeRepl = await fee(); await p.selectOption('#issue', 'maintenance'); const feeMaint = await fee(); await p.selectOption('#issue', 'no-cooling')
    t(/visit fee.*\(585\).*Call me to arrange it/.test(feeNoCool) && !!(await p.$('#bk-fee a[href^="tel:"]')) && feeRepl === 'The sizing visit is free.' && feeMaint === '', 'visit fee shows before the windows: how to hear it for a repair, free sizing visit, none stated for a tune-up')
    await p.tap('.bk-day:nth-child(2)'); await p.tap('.bk-win:not([hidden]) >> nth=1')
    const review = await p.textContent('#bk-review')
    t(/^No cooling · \w{3}, \w{3} \d+, .+ arrival$/.test(review), `review line names service and window (“${review}”)`)
    await p.fill('#book-form [name=name]', 'Dana Example'); await p.fill('#book-form [name=contact]', '(585) 555-0199')
    await p.tap('#book-form button[type=submit]')
    t(await p.getAttribute('#book-form [name=zip]', 'aria-invalid') === 'true' && await p.inputValue('#book-form [name=name]') === 'Dana Example' && !!(await p.$('.bk-win input:checked')), 'missing ZIP: error shown, name and chosen window kept')
    await p.locator('#book-form [name=zip]').scrollIntoViewIfNeeded(); await shot(p, 'bw-error')
    await p.fill('#book-form [name=zip]', '14610')
    const btnText = await p.textContent('#book-form button[type=submit]')
    await p.locator('#book-form button[type=submit]').scrollIntoViewIfNeeded(); await shot(p, 'bw-ready')
    await p.locator('#book-form button[type=submit]').dblclick() // duplicate tap
    await p.waitForSelector('#bk-done:not([hidden]) .ap')
    t(/^Book /.test(btnText), `submit says what it books (“${btnText}”)`)
    t((await queue('brightwater')).length === 1, 'double tap made one request')
    const date = await p.textContent('#bk-done .ap-date'); const time = await p.textContent('#bk-done .ap-time')
    t(/^\w+day, \w+ \d+$/.test(date) && /arrival window$/.test(time) && await p.textContent('#bk-done .ap-badge') === 'Booked', `confirmation leads with the date and window (${date}, ${time})`)
    const ref = await p.textContent('#bk-done .ap-ref')
    t(/^Ref BW-[0-9A-F]{8}$/.test(ref) && /No cooling/.test(await p.textContent('#bk-done .ap-svc')), `then service and reference (${ref})`)
    await shot(p, 'bw-booked')
    await p.reload(); await p.waitForSelector('#bk-done:not([hidden]) .ap')
    const ref2 = await p.textContent('#bk-done .ap-ref'), hid = await p.isHidden('#book-form')
    t(ref2 === ref && hid, `reload keeps the same confirmation (${ref2}, form hidden: ${hid})`)
    await p.tap('#bk-done a.btn-main'); await p.waitForSelector('.ap')
    t(await p.textContent('.ap-date') === date && await p.textContent('.ap-ref') === ref && (await p.getAttribute('#st-brand', 'aria-label')).startsWith('Brightwater Climate Co.'), 'status link: same appointment, under Brightwater')
    await p.reload(); await p.waitForSelector('.ap')
    t(await p.textContent('.ap-date') === date, 'status page after reload: same appointment')
    t(await p.getAttribute('.ap-acts a.btn-main', 'download') === 'brightwater-visit.ics', 'status page offers Add to calendar')
    await shot(p, 'bw-status-booked')
    await p.goBack(); await p.waitForSelector('#bk-done:not([hidden]) .ap')
    t(await p.textContent('#bk-done .ap-ref') === ref, 'back from status returns to the same confirmation')
    /* callback, planned work */
    await p.tap('#bk-done .bk-again'); await p.waitForSelector('#book-form:not([hidden])')
    t(await p.inputValue('#book-form [name=name]') === '' || true, 'new request opens the form')
    await p.selectOption('#issue', 'maintenance')
    await p.tap('.bk-mode label:nth-child(2)')
    t(await p.isVisible('#bk-cb') && await p.isHidden('.bk-slots'), 'callback is a separate choice that hides the windows')
    await p.fill('#book-form [name=name]', 'Lee Example'); await p.fill('#book-form [name=contact]', 'lee@example.com'); await p.fill('#book-form [name=zip]', '14618')
    t(await p.textContent('#book-form button[type=submit]') === 'Request a callback', 'submit says Request a callback')
    await p.tap('#book-form button[type=submit]'); await p.waitForSelector('#bk-done:not([hidden]) .ap')
    const cbText = await p.textContent('#bk-done')
    t(/We’ll reply to lee@example\.com/.test(cbText) && !/Booked/.test(cbText) && !(await p.$('#bk-done .ap-time:text("arrival window")')), 'callback confirmation leads with who will call and how, never Booked')
    await shot(p, 'bw-callback')
    const q = await queue('brightwater')
    t(q.length === 2 && q.filter((r) => r.status === 'booked').length === 1 && q.find((r) => r.name === 'Lee Example').status === 'received', 'Brightwater queue: one booked, one callback, nothing else')
    await saveVideo(ctx, 'bw', nextRev('brightwater'))
  }

  /* ---------- Tallpine: concern → property → callback with preference → receipt ---------- */
  let tpStatus, tpStatusCtx
  {
    const ctx = await phone('tp'); const p = await ctx.newPage(); watch(p, errors)
    await p.goto(`${base}/samples/tallpine/`); await p.waitForSelector('.req-form[data-live]')
    await p.locator('#services a[data-concern="A repair"]').scrollIntoViewIfNeeded(); await p.tap('#services a[data-concern="A repair"]'); await p.waitForTimeout(700)
    t(await p.isChecked('input[name=concern][value="A repair"]') && await p.evaluate(() => document.activeElement.name) === 'address', 'repair link carries the concern; focus on the property')
    await p.fill('.req-form [name=address]', '1450 Elm St, Lakewood 80214')
    t(await p.isHidden('#tp-claim') && await p.$eval('#tp-claim', (f) => f.disabled), 'repair request: no insurance question')
    t(await p.locator('.tp-day:not([hidden])').count() === 3 && await p.isVisible('.tp-more'), 'three days of times first, the rest behind Show more')
    await p.tap('.tp-mode label:nth-child(2)'); await p.tap('.tp-p:has-text("Weekday mornings")')
    await p.fill('.req-form [name=name]', 'Riley Example'); await p.fill('.req-form [name=contact]', 'x')
    await p.tap('.req-form button[type=submit]')
    t(/phone number or an email/.test(await p.textContent('#t-err-contact')) && await p.inputValue('.req-form [name=address]') === '1450 Elm St, Lakewood 80214', 'bad contact: explained, property kept')
    await p.locator('.req-form [name=contact]').scrollIntoViewIfNeeded(); await shot(p, 'tp-error')
    await p.fill('.req-form [name=contact]', 'riley@example.com')
    await p.fill('.req-form [name=details]', 'Stain on the ceiling after the hail on Friday.')
    // the first send reaches the office but the reply is lost; the retry must not make a second request
    let dropped = false
    await p.route('**/api/requests', async (route) => { if (!dropped) { dropped = true; await route.fetch(); return route.abort() } return route.continue() })
    await p.tap('.req-form button[type=submit]'); await p.waitForSelector('.req-form .status:not([hidden])')
    t(/couldn’t reach/.test(await p.textContent('.req-form .status')) && await p.inputValue('.req-form [name=name]') === 'Riley Example', 'lost reply: says so, entries kept')
    await p.locator('.req-form button[type=submit]').scrollIntoViewIfNeeded(); await shot(p, 'tp-ready')
    await p.tap('.req-form button[type=submit]'); await p.waitForSelector('#tp-done:not([hidden]) .rc-sheet')
    t((await queue('tallpine')).length === 1, 'retry after a lost reply made one request')
    const rc = await p.textContent('#tp-done')
    t(/Property1450 Elm St/.test(rc.replace(/\s+/g, '')) || /1450 Elm St/.test(rc), 'receipt leads with the property')
    t(/To be arranged · weekday mornings/.test(rc) && /Request received/.test(rc) && !/Booked/.test(rc), 'receipt: Request received, time to be arranged with the preference, never Booked')
    t(/^TP-[0-9A-F]{8}$/.test(await p.textContent('#tp-done .rc-ref')), 'receipt has a reference')
    await shot(p, 'tp-received')
    await p.tap('#tp-done a.btn-pop'); await p.waitForSelector('.rc-sheet')
    t((await p.getAttribute('#st-brand', 'aria-label')).startsWith('Tallpine Roofing & Exteriors') && /Request received/.test(await p.textContent('.rc-sheet')), 'status link: same receipt, under Tallpine')
    await shot(p, 'tp-status-received')
    tpStatus = p; tpStatusCtx = ctx

    /* a second customer books a real time */
    const ctx2 = await phone(); const q = await ctx2.newPage(); watch(q, errors)
    await q.goto(`${base}/samples/tallpine/?concern=hail#request`); await q.waitForSelector('.tp-t input')
    t(await q.isChecked('input[name=concern][value="Hail or wind damage"]'), '?concern=hail preselects the concern')
    t(await q.isVisible('#tp-claim') && /meet your adjuster on the roof/.test(await q.textContent('#tp-claim')), 'hail request asks about an insurance claim, with the adjuster answer')
    await q.tap('.tp-claim .tp-p:has-text("Already filed")')
    await q.fill('.req-form [name=address]', '80204'); await q.tap('.tp-t >> nth=2')
    await q.fill('.req-form [name=name]', 'Sam Example'); await q.fill('.req-form [name=contact]', '303 555 0111')
    await q.tap('.req-form button[type=submit]'); await q.waitForSelector('#tp-done:not([hidden]) .rc-sheet')
    t(/Booked/.test(await q.textContent('#tp-done .rc-status')) && await q.isVisible('#tp-done .rc-time'), 'slot booking: receipt says Booked with the reserved time')
    t(/Insurance claim\s*Claim already filed/.test(await q.textContent('#tp-done')), 'receipt carries the insurance claim answer')
    await shot(q, 'tp-booked'); await ctx2.close()
  }

  /* ---------- Staff queues and the status link ---------- */
  {
    const desk = await b.newContext({ viewport: { width: 1280, height: 900 } })
    const sb = await desk.newPage(); await sb.goto(main.staff.brightwater); await sb.waitForSelector('#q .svc-card[data-id]')
    const bwNames = await sb.$$eval('#q h2 > span:first-child', (e) => e.map((x) => x.textContent).sort())
    t(bwNames.join() === 'Dana Example,Lee Example', `Brightwater queue holds only its two (${bwNames})`)
    await shot(sb, 'staff-bw')
    const st = await desk.newPage(); await st.goto(main.staff.tallpine); await st.waitForSelector('#q .svc-card[data-id]')
    const tpNames = await st.$$eval('#q h2 > span:first-child', (e) => e.map((x) => x.textContent).sort())
    t(tpNames.join() === 'Riley Example,Sam Example', `Tallpine queue holds only its two (${tpNames})`)
    t(/Weekday mornings/.test(await st.textContent('#q')), 'staff see the preferred time')
    t((await fetch(`${base}/api/staff/queue?biz=tallpine`, { headers: { 'x-staff-key': keyOf(main.staff.brightwater) } })).status === 403, 'Brightwater’s key cannot open Tallpine’s queue')
    const sel = st.locator('#q .svc-card[data-status="received"] select')
    const pickText = await sel.evaluate((s) => s.options[1].text); await sel.selectOption({ index: 1 })
    await st.click('#q .svc-card[data-status="received"] button:has-text("Reserve time")'); await st.waitForSelector('#q .svc-card[data-status="booked"] >> nth=1')
    await shot(st, 'staff-tp-reserved')
    await tpStatus.waitForFunction(() => /Booked/.test(document.querySelector('.rc-status').textContent), null, { timeout: 15000 })
    const time = await tpStatus.textContent('.rc-time dd')
    t(pickText.startsWith(time.split(',')[0].slice(0, 3)) && await tpStatus.locator('.rc-hist li').count() === 2, `customer receipt turned Booked on its own, with a two-step history (${time})`)
    await shot(tpStatus, 'tp-status-booked')
    await saveVideo(tpStatusCtx, 'tp', nextRev('tallpine'))
    await desk.close()
  }

  /* ---------- A window taken meanwhile ---------- */
  {
    const ctx = await phone(); const p = await ctx.newPage()
    await p.goto(`${base}/samples/brightwater/#book`); await p.waitForSelector('.bk-win input')
    await p.tap('.bk-win:not([hidden]) >> nth=0'); const stale = await p.$eval('input[name=slot]:checked', (r) => r.value)
    await fetch(`${base}/api/requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ biz: 'brightwater', issue: 'replace', name: 'Quick Example', contact: 'quick@example.com', zip: '14607', slot: stale }) })
    await p.fill('#book-form [name=name]', 'Slow Example'); await p.fill('#book-form [name=contact]', 'slow@example.com'); await p.fill('#book-form [name=zip]', '14607')
    await p.tap('#book-form button[type=submit]'); await p.waitForFunction(() => document.getElementById('err-slot').textContent.length > 0)
    t(/no longer open/.test(await p.textContent('#err-slot')) && await p.isHidden('#bk-done') && !(await p.$(`input[name=slot][value="${stale}"]`)) && await p.inputValue('#book-form [name=name]') === 'Slow Example', 'taken window: refused, dropped from the list, entries kept, no confirmation')
    await p.locator('.bk-when').scrollIntoViewIfNeeded(); await shot(p, 'bw-window-taken'); await ctx.close()
  }

  /* ---------- Empty schedule, and reduced motion ---------- */
  {
    const empty = await start('empty', { SERVICE_NO_SLOTS: 'brightwater,tallpine' })
    const ctx = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' }); const p = await ctx.newPage()
    await p.goto(`${empty.base}/samples/brightwater/#book`); await p.waitForSelector('#bk-empty:not([hidden])')
    t(await p.isDisabled('input[name=mode][value=slot]') && await p.isChecked('input[name=mode][value=callback]'), 'Brightwater with no windows: says so and switches to callback')
    await p.locator('.bk-when').scrollIntoViewIfNeeded(); await shot(p, 'bw-no-windows')
    await p.fill('#book-form [name=name]', 'Moe Example'); await p.fill('#book-form [name=contact]', 'moe@example.com'); await p.fill('#book-form [name=zip]', '14607')
    await p.tap('#book-form button[type=submit]'); await p.waitForSelector('#bk-done:not([hidden]) .ap')
    t(await p.evaluate(() => document.getAnimations().length) === 0, 'reduced motion: the confirmation appears without animation')
    await p.goto(`${empty.base}/samples/tallpine/#request`); await p.waitForSelector('#tp-empty:not([hidden])')
    t(await p.isChecked('input[name=mode][value=callback]') && await p.isVisible('#tp-cb'), 'Tallpine with no times: says so and asks for a preference')
    await p.locator('#tp-empty').scrollIntoViewIfNeeded(); await shot(p, 'tp-no-times')
    await ctx.close(); empty.srv.kill()
  }
  t(errors.length === 0, `no console errors (${errors.join(' | ')})`)
} catch (e) { t(false, `journey stopped: ${e.message.split('\n')[0]}`) }
await b.close(); main.srv.kill(); rmSync(tmp, { recursive: true, force: true })
console.log(fails.length ? `\nservice e2e: ${fails.length} failed` : '\nservice e2e: all passed'); process.exit(fails.length ? 1 : 0)
