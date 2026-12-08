// Full-size phone captures of both booking journeys, for design review:
//   node service/captures.mjs  → service/out/captures/<site>-<width>-<step>.png
// Widths 320, 390 and 430 at 2x. Also: the keyboard-open view (viewport cut by
// a typical soft keyboard), and "-mono" copies with logos hidden and colour
// removed, to compare the two layouts on structure alone.
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium } = require('playwright')

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, 'out/captures'); rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true })
const tmp = mkdtempSync(join(tmpdir(), 'cap-'))
const srv = spawn(process.execPath, [join(here, 'server.mjs')], { env: { ...process.env, PORT: '0', SERVICE_DATA: join(tmp, 's.json') } })
const base = await new Promise((r, j) => { srv.stdout.on('data', (c) => { const m = String(c).match(/service: (\S+)/); if (m) r(m[1]) }); setTimeout(() => j(new Error('timeout')), 8000) })
const MONO = 'html { filter: grayscale(1) } .brand, .st-brand, .hdr svg, .sample-bar { visibility: hidden }'

const SITES = {
  brightwater: { url: '/samples/brightwater/?issue=no-cooling#book', form: '#book-form', done: '#bk-done', fill: async (p) => { await p.fill('#book-form [name=contact]', '(585) 555-0199'); await p.fill('#book-form [name=zip]', '14610') }, pickTime: async (p) => { await p.click('.bk-day >> nth=1'); await p.click('.bk-win:not([hidden]) >> nth=1') }, callback: async (p) => { await p.click('.bk-mode label:nth-child(2)') }, statusLink: '#bk-done a.btn-main', again: '#bk-done .bk-again' },
  tallpine: { url: '/samples/tallpine/?concern=hail#request', form: '.req-form', done: '#tp-done', fill: async (p) => { await p.fill('.req-form [name=address]', '1450 Elm St, Lakewood 80214'); await p.fill('.req-form [name=contact]', 'riley@example.com') }, pickTime: async (p) => { await p.click('.tp-t >> nth=5') }, callback: async (p) => { await p.click('.tp-mode label:nth-child(2)'); await p.click('.tp-p:has-text("Weekday mornings")') }, statusLink: '#tp-done a.btn-pop', again: '#tp-done .tp-again' },
}
const b = await chromium.launch()
let i = 0
const over = []
for (const [site, S] of Object.entries(SITES)) {
  for (const w of [320, 390, 430]) {
    const h = Math.round(w * 2.16)
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }) // no smooth scroll under the taps
    const p = await ctx.newPage()
    const name = (step) => join(out, `${site}-${w}-${step}.png`)
    await p.goto(base + S.url); await p.waitForSelector(`${S.form}[data-live] input[name=slot]`)
    await p.addStyleTag({ content: '.hdr { position: static !important }' })
    const wide = async (step) => { const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > w) { over.push(`${site} ${w} ${step}: page is ${sw}px wide`) } }
    await S.pickTime(p); await S.fill(p)
    await wide('booking'); await p.locator(S.form).screenshot({ path: name('1-booking') })
    if (w === 390) { await p.addStyleTag({ content: MONO }); await p.locator(S.form).screenshot({ path: name('1-booking-mono') }); await p.evaluate(() => document.querySelector('style:last-of-type').remove()) }
    await p.click(`${S.form} button[type=submit]`) // name is empty: error state
    await p.locator(S.form).screenshot({ path: name('2-error') })
    // soft keyboard: the visible area shrinks to about 55%; the focused field must stay in view
    await p.setViewportSize({ width: w, height: Math.round(h * 0.55) })
    await p.focus(`${S.form} [name=name]`); await p.evaluate(() => document.activeElement.scrollIntoView({ block: 'center' }))
    await p.screenshot({ path: name('3-keyboard') })
    await p.fill(`${S.form} [name=name]`, 'Dana Example')
    await p.setViewportSize({ width: w, height: h })
    await p.click(`${S.form} button[type=submit]`); await p.waitForSelector(`${S.done}:not([hidden]) > *`)
    await wide('booked'); await p.locator(S.done).screenshot({ path: name('4-booked') })
    await p.click(S.statusLink); await p.waitForSelector('#st-view > *')
    await p.screenshot({ path: name('5-booked-status'), fullPage: true })
    if (w === 390) { await p.addStyleTag({ content: MONO }); await p.screenshot({ path: name('5-booked-status-mono'), fullPage: true }) }
    await p.goBack(); await p.waitForSelector(`${S.done}:not([hidden]) > *`)
    await p.click(S.again); await p.waitForSelector(`${S.form}:not([hidden])`)
    await S.callback(p); await S.fill(p); await p.fill(`${S.form} [name=name]`, 'Lee Example')
    await p.click(`${S.form} button[type=submit]`); await p.waitForSelector(`${S.done}:not([hidden]) > *`)
    await p.locator(S.done).screenshot({ path: name('6-callback') })
    await p.click(S.statusLink); await p.waitForSelector('#st-view > *')
    await wide('callback status'); await p.screenshot({ path: name('7-callback-status'), fullPage: true })
    await ctx.close(); i++
  }
}
await b.close(); srv.kill(); rmSync(tmp, { recursive: true, force: true })
console.log(`captures: ${i} runs written to ${out}`)
if (over.length) { console.log('SIDEWAYS OVERFLOW:\n' + over.join('\n')); process.exit(1) }
console.log('no sideways overflow at 320, 390, 430')
