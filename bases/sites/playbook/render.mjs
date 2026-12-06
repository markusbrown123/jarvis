#!/usr/bin/env node
// Look-at-it step of the playbook: render a URL at phone, tablet and desktop,
// scroll the whole page so reveals fire, then report the checks that matter.
//   node playbook/render.mjs <url> <out-dir> [--label name]
// Needs playwright (resolved from premium-client-redesigns/node_modules) and a Chromium in ~/Library/Caches/ms-playwright.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium } = require('playwright')

const [url, outDir] = process.argv.slice(2)
if (!url || !outDir) {
  console.error('usage: render.mjs <url> <out-dir>')
  process.exit(2)
}
mkdirSync(outDir, { recursive: true })

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844, mobile: true },
  { name: 'tablet', width: 768, height: 1024, mobile: true },
  { name: 'desktop', width: 1440, height: 900, mobile: false },
]

const browser = await chromium.launch()
const report = { url, viewports: {} }
let failed = false

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    isMobile: vp.mobile,
    hasTouch: vp.mobile,
  })
  const page = await ctx.newPage()
  const problems = []
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()) })
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message))
  page.on('requestfailed', (r) => problems.push('request failed: ' + r.url()))
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await page.screenshot({ path: join(outDir, `${vp.name}-fold.png`) })

  // Scroll through in viewport steps so scroll reveals and lazy images fire.
  const total = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < total; y += Math.round(vp.height * 0.6)) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y)
    await page.waitForTimeout(120)
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(600)

  const checks = await page.evaluate(() => {
    const de = document.documentElement
    const overflowX = de.scrollWidth - de.clientWidth
    // Reveal failures: elements still hidden after a full scroll-through.
    const hidden = [...document.querySelectorAll('[class*="reveal"]')].filter((el) => {
      const cs = getComputedStyle(el)
      return Number(cs.opacity) < 0.95 && el.offsetHeight > 20
    }).map((el) => el.className.toString().slice(0, 60))
    const noAlt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length
    const broken = [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc.slice(-60))
    const empties = [...document.querySelectorAll('img, [class*="avatar"], [class*="portrait"]')].filter((el) => {
      const r = el.getBoundingClientRect()
      return el.tagName !== 'IMG' && r.width > 30 && el.children.length === 0 && !el.textContent.trim() && getComputedStyle(el).backgroundImage === 'none'
    }).map((el) => el.className.toString().slice(0, 60))
    const smallTap = [...document.querySelectorAll('a, button')].filter((el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && (r.height < 32 || r.width < 32) && el.textContent.trim().length < 3 && !el.getAttribute('aria-label')
    }).length
    const h1 = document.querySelectorAll('h1').length
    return { overflowX, hidden, noAlt, broken, empties, unnamedSmallControls: smallTap, h1, title: document.title, height: de.scrollHeight }
  })

  await page.screenshot({ path: join(outDir, `${vp.name}-full.png`), fullPage: true })
  const ok = checks.overflowX <= 0 && checks.hidden.length === 0 && checks.broken.length === 0 && checks.empties.length === 0 && problems.length === 0 && checks.h1 === 1
  if (!ok) failed = true
  report.viewports[vp.name] = { ...checks, problems, pass: ok }
  await ctx.close()
}

await browser.close()
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
process.exit(failed ? 1 : 0)
