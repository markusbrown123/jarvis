#!/usr/bin/env node
// Read-only: public Google Maps results and reviews for a search, via a throwaway headless browser (no sign-in, no clicks other than
// opening a place and its Reviews tab, nothing posted). Raw output goes to out/research-raw/ (not in git) and is for analysis only:
// site copy is written from themes, never from these texts.
//   node sitegen/content/gmaps-read.mjs "hvac repair Trenton NJ" [--places 4] [--reviews 30] [--tag hvac]
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '/Users/markus/automaton-premium/qa/node_modules/playwright/index.mjs'

const a = process.argv.slice(2)
const query = a.find((x) => !x.startsWith('--'))
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d }
const sortBy = opt('sort', 'Lowest'), places = Number(opt('places', 4)), want = Number(opt('reviews', 30)), tag = opt('tag', 'misc')
const outDir = join(dirname(fileURLToPath(import.meta.url)), '../../out/research-raw', tag)
mkdirSync(outDir, { recursive: true })

// Signed-out Maps now serves a 'limited view' (no Reviews tab, ~3-5 inline reviews, flaky 'More reviews'); installed Chrome channel gets a bit further than bundled chromium.
const b = await chromium.launch({ channel: 'chrome', args: ['--disable-blink-features=AutomationControlled'] }).catch(() => chromium.launch())
const ctx = await b.newContext({ viewport: { width: 1400, height: 1000 }, locale: 'en-US', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' })
const p = await ctx.newPage()
await p.goto('https://www.google.com/maps/search/' + encodeURIComponent(query) + '?hl=en', { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(2500)
for (const t of ['Accept all', 'Reject all']) { const btn = p.getByRole('button', { name: t }).first(); if (await btn.count()) { await btn.click().catch(() => {}); break } }
await p.waitForSelector('a.hfpxzc', { timeout: 15000 }).catch(() => {})
const hrefs = await p.$$eval('a.hfpxzc', (as) => as.map((x) => ({ name: x.getAttribute('aria-label'), href: x.href })))
const out = []
for (const h of hrefs.slice(0, places)) {
  await p.goto(h.href + (h.href.includes('?') ? '&' : '?') + 'hl=en', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500)
  const head = await p.evaluate(() => ({ rating: document.querySelector('div.F7nice span[aria-hidden="true"]')?.textContent, count: document.querySelector('div.F7nice span[aria-label*="review"]')?.getAttribute('aria-label') }))
  const reviews = []
  for (let i = 0; i < 6; i++) { await p.mouse.move(280, 600); await p.mouse.wheel(0, 900); await p.waitForTimeout(500) }
  const readCards = async () => {
    for (const m of await p.$$('div.jftiEf')) { const more = await m.$('button.w8nwRe'); if (more) await more.click().catch(() => {}) }
    return p.$$eval('div.jftiEf', (els) => els.map((e) => ({ stars: e.querySelector('span.kvMYJc')?.getAttribute('aria-label'), text: e.querySelector('span.wiI7pd')?.textContent?.trim() ?? '', owner: e.querySelector('div.CDe7pd')?.textContent?.trim().slice(0, 300) })))
  }
  const seen = new Set()
  const add = async (sortLabel) => { for (const r of await readCards()) if (r.text && !seen.has(r.text)) { seen.add(r.text); reviews.push({ ...r, sort: sortLabel }) } }
  await add('inline')
  const moreBtn = p.getByText(/^More reviews/).first()
  if (await moreBtn.count()) {
    await moreBtn.click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(2000)
    for (const [label, rx] of [['lowest', /Lowest/], ['highest', /Highest/], ['newest', /Newest/]]) {
      const sort = p.getByRole('button', { name: /Sort/ }).first()
      if (!(await sort.count())) break
      await sort.click().catch(() => {}); await p.waitForTimeout(500)
      const it = p.getByRole('menuitemradio', { name: rx }).first()
      if (!(await it.count())) break
      await it.click().catch(() => {}); await p.waitForTimeout(1500)
      for (let i = 0; i < 10 && (await p.$$('div.jftiEf')).length < want; i++) {
        await p.evaluate(() => { let e = document.querySelector('div.jftiEf'); while (e && !(e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; if (e) e.scrollTop = e.scrollHeight })
        await p.waitForTimeout(800)
      }
      await add(label)
    }
  }
  out.push({ name: h.name, url: h.href.split('?')[0], ...head, reviews })
  console.log(h.name, head.rating, head.count, 'reviews read:', reviews.length)
}
writeFileSync(join(outDir, `gmaps-${query.replace(/\W+/g, '-').toLowerCase()}-${sortBy.toLowerCase()}.json`), JSON.stringify({ query, read: 'public, signed-out, read-only', when: 'run time', places: out }, null, 1))
await b.close()
