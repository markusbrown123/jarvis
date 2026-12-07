// node shoot.mjs <outDir> [url]  — scroll beat screenshots of the tower page at 1440 / 768 / 390, plus metrics.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
const require = createRequire('/Users/markus/automaton-premium/qa/package.json')
const { chromium } = require('playwright')
const out = process.argv[2]
const url = process.argv[3] ?? 'http://localhost:8899/explorer/tower/'
mkdirSync(out, { recursive: true })
const sizes = [['1440', 1440, 900], ['768', 768, 1024], ['390', 390, 844]]
const browser = await chromium.launch()
const report = {}
for (const [tag, w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 500, isMobile: w < 500 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  const step = Math.round(h * 0.8)
  let i = 0
  const beats = []
  for (let y = 0; y < total - h + step; y += step) {
    const yy = Math.min(y, total - h)
    await page.evaluate((v) => window.scrollTo(0, v), yy)
    await page.waitForTimeout(450)
    const name = `${tag}-${String(i).padStart(2, '0')}-y${yy}.png`
    await page.screenshot({ path: `${out}/${name}` })
    beats.push(name)
    i++
    if (yy >= total - h) break
  }
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
    hidden: [...document.querySelectorAll('.rv:not(.in)')].length,
    h1: document.querySelectorAll('h1').length,
    broken: [...document.images].filter((x) => x.complete && !x.naturalWidth).length,
    fonts: [...new Set([...document.querySelectorAll('h1,h2,p,button')].map((e) => getComputedStyle(e).fontFamily.split(',')[0]))],
  }))
  report[tag] = { total, beats: beats.length, errors, ...m }
  await ctx.close()
}
await browser.close()
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
