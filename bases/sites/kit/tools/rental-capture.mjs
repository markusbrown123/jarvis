#!/usr/bin/env node
// Stills and clips of the rental lot, rendered in Chromium from the live page's ?shot= mode (no UI).
//
//   PORT=8899 KIT_FAKE_MODEL=1 node dev.mjs &      then
//   node tools/rental-capture.mjs posters                          the photo-mode posters, public/rental/posters/<car>.jpg
//   node tools/rental-capture.mjs stills [car ...]                 each car's exterior angles (front34, profile, rear34, detail),
//                                                                  public/rental/media/<car>/<view>.jpg (1600 px) and -800.jpg,
//                                                                  masters at 2400 px in out/rental/media/
//   node tools/rental-capture.mjs turntable <car> [--night] [--out file.mp4] [--seconds 6]
//                                                                  a 4K (3840x2160) 360° turn round one car, 25 fps
//   options: --c <company> (default demo)  --base http://localhost:8899  --pw <playwright index.mjs>
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d }
const BASE = opt('base', 'http://localhost:8899')
const C = opt('c', 'demo')
const PW = opt('pw', process.env.PLAYWRIGHT ?? '/Users/markus/automaton-premium/qa/node_modules/playwright/index.mjs')
const { chromium } = await import(PW)
const KIT = fileURLToPath(new URL('..', import.meta.url))
const launch = () => chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ready = (p) => p.waitForFunction(() => window.__shot === true, null, { timeout: 120000 })

async function posters() {
  const out = join(KIT, 'public/rental/posters')
  mkdirSync(out, { recursive: true })
  const { fleet } = await (await fetch(`${BASE}/api/rental?action=company&c=${C}`)).json()
  const b = await launch()
  const p = await b.newPage({ viewport: { width: 1200, height: 750 } })
  for (const v of fleet) {
    await p.goto(`${BASE}/rental/?c=${C}&shot=${v.id}&view=three`)
    await ready(p)
    await p.waitForTimeout(3500)
    await p.screenshot({ path: join(out, `${v.id}.jpg`), quality: 78 })
    console.log('poster', v.id)
  }
  await b.close()
}

async function stills(only) {
  const { fleet } = await (await fetch(`${BASE}/api/rental?action=company&c=${C}`)).json()
  const b = await launch()
  const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 })
  for (const v of fleet.filter((x) => x.model3d && (!only.length || only.includes(x.id)))) {
    const site = join(KIT, 'public/rental/media', v.id)
    const masters = join(KIT, 'out/rental/media', v.id)
    mkdirSync(site, { recursive: true })
    mkdirSync(masters, { recursive: true })
    for (const view of ['front34', 'profile', 'rear34', 'detail']) {
      await p.goto(`${BASE}/rental/?c=${C}&shot=${v.id}&view=${view}`)
      await ready(p)
      await p.waitForTimeout(3000)
      const master = join(masters, `${view}.jpg`)
      await p.screenshot({ path: master, quality: 95 })
      for (const [w, name] of [[1600, `${view}.jpg`], [800, `${view}-800.jpg`]]) {
        execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', master, '-vf', `scale=${w}:-2:flags=lanczos`, '-q:v', '4', join(site, name)])
      }
      console.log('still', v.id, view)
    }
  }
  await b.close()
}

async function turntable(car) {
  if (!car) throw new Error('which car? e.g. turntable ram-trx')
  const night = args.includes('--night')
  const frames = Math.round(+opt('seconds', 6) * 25)
  const dir = mkdtempSync(join(tmpdir(), 'turntable-'))
  const b = await launch()
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 })
  await p.goto(`${BASE}/rental/?c=${C}&shot=${car}&view=three${night ? '&night=1' : ''}`)
  await ready(p)
  await p.waitForTimeout(2000)
  for (let k = 0; k < frames; k++) {
    await p.evaluate((a) => {
      const r = window.__rental
      Object.assign(r.view, { az: a, azT: a, polar: 1.4, polarT: 1.4, dist: 1, distT: 1 })
      r.snap()
    }, 0.6 + (k / frames) * Math.PI * 2)
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await p.screenshot({ path: join(dir, `${String(k).padStart(4, '0')}.jpg`), quality: 94 })
  }
  await b.close()
  const out = opt('out', join(KIT, `out/rental/turntable-${car}${night ? '-dusk' : ''}-4k.mp4`))
  mkdirSync(join(out, '..'), { recursive: true })
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '25', '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', out])
  rmSync(dir, { recursive: true, force: true })
  console.log(out)
}

const cmd = args[0]
if (cmd === 'posters') await posters()
else if (cmd === 'stills') await stills(args.slice(1).filter((a) => !a.startsWith('--')))
else if (cmd === 'turntable') await turntable(args[1])
else console.log('usage: rental-capture.mjs posters | stills [car ...] | turntable <car> [--night]')
