// Records short scroll-through films of our own fictional demo and sample builds.
// No server: requests to http://local.test/ are answered from bases/sites on disk.
import { createRequire } from 'node:module'
import { readFileSync, existsSync, statSync, mkdirSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, extname, normalize, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium } = require('playwright')
const base = join(here, '../../bases/sites')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp' }
// [name, folder served as the site root (relative to bases/sites, or absolute), path to open, scroll ms, still image name]
const jobs = [
  ['rec-palmetto', 'out/premium-samples/palmetto-pine', '/', 9000],
  ['rec-brightwater', here, '/samples/brightwater/', 9000, 'sample-brightwater-hvac'],
  ['rec-tallpine', here, '/samples/tallpine/', 9000, 'sample-tallpine-roofing'],
  ['rec-explorer', 'kit/public', '/explorer/?p=aurelle', 9000],
]
const tmp = join(here, 'media/.rec')
mkdirSync(tmp, { recursive: true })
const b = await chromium.launch()
for (const [name, dir, path, ms, still] of jobs) {
  const site = dir.startsWith('/') ? dir : join(base, dir)
  const missing = []
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: tmp, size: { width: 1440, height: 900 } } })
  await ctx.route('http://local.test/**', (route) => {
    const u = new URL(route.request().url())
    let f = join(site, normalize(decodeURIComponent(u.pathname)))
    if (!f.startsWith(site)) return route.fulfill({ status: 403 })
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
    if (!existsSync(f)) { if (!u.pathname.startsWith('/api/')) missing.push(u.pathname); return route.fulfill({ status: 404 }) } // /api is the kit's server function, absent offline
    route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) })
  })
  await ctx.route(/^https?:\/\/(?!local\.test)/, (route) => route.abort())
  const p = await ctx.newPage()
  await p.goto(`http://local.test${path}`, { waitUntil: 'load' })
  await p.waitForTimeout(1800)
  const styled = await p.evaluate(() => document.styleSheets.length > 0 && [...document.styleSheets].every((s) => { try { return s.cssRules.length > 0 } catch { return true } }))
  if (missing.length || !styled) { console.error(`${name}: page did not load properly (missing: ${missing.join(', ') || 'none'}, styled: ${styled})`); process.exit(1) }
  if (still) { // the opening screen as a still, 1600x1000, for cards and the package scene
    const png = join(tmp, `${still}.png`)
    await p.screenshot({ path: png })
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', '1600', png, '--out', join(here, `media/${still}.jpg`)], { stdio: 'ignore' })
  }
  await p.evaluate(async (ms) => {
    const H = document.documentElement.scrollHeight - innerHeight, t0 = performance.now()
    await new Promise((res) => { const f = (t) => { const k = Math.min(1, (t - t0) / ms); scrollTo(0, H * .55 * (k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)); k < 1 ? requestAnimationFrame(f) : res() }; requestAnimationFrame(f) })
  }, ms)
  await p.waitForTimeout(400)
  const v = p.video()
  await ctx.close()
  const raw = await v.path()
  const out = join(here, `media/${name}.mp4`)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1.8', '-i', raw, '-an', '-vf', 'scale=1280:-2,fps=30', '-c:v', 'libx264', '-crf', '27', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '2.5', '-i', out, '-frames:v', '1', '-q:v', '4', join(here, `media/${name}.jpg`)])
  console.log('recorded', name)
}
await b.close()
rmSync(tmp, { recursive: true, force: true })
