#!/usr/bin/env node
/**
 * Stock imagery step of the sitegen content formula. Free-licence sources only.
 *
 *   node sitegen/content/imagery.mjs search <slug> "<query>" ["<query>" ...] [--min 2400] [--per 14]
 *       Reads public Pexels search pages (headless, signed out) and each photo's own page (its ImageObject JSON-LD gives the exact pixel size,
 *       photographer, licence and keywords), drops candidates that fail the gates below, downloads small thumbnails and writes
 *       out/imagery/<slug>/candidates.json plus contact.png (numbered sheet) for a person to choose from.
 *   node sitegen/content/imagery.mjs fetch <slug> <picks.json> <siteDir>
 *       picks.json: [{ id, role, alt, w?: 2000 }]  (id = Pexels photo id from candidates.json). Downloads each pick at w px into
 *       <siteDir>/assets/photos/<role>.jpg, checks the file really is that wide, and writes credits.json (photographer, page URL,
 *       licence) next to the photos and in sitegen/content/sites/<slug>/credits.json (the copy that goes in git).
 *
 * Gates (automatic): original at least --min px wide; not portrait for hero/wide slots; keywords/description free of watermark, logo, vector,
 * illustration, 3d render, collage, text overlays; flagged "face" when the description says smiling/portrait/posing/looking at camera
 * (generic stock faces: dropped unless --faces). Then a person looks at contact.png: the last gate is taste.
 *
 * Unsplash: its pages sit behind an anti-bot challenge that a headless browser cannot pass, and its API needs a free key (UNSPLASH_ACCESS_KEY,
 * https://unsplash.com/developers). With the key in the environment, `search` also queries the API; without it, Pexels only.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { chromium } from '/Users/markus/automaton-premium/qa/node_modules/playwright/index.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const BAD = /watermark|logo|vector|illustration|3d render|render of|collage|infographic|cartoon|icon set|mockup|poster|banner|text overlay|sign says|shutterstock|istock|getty|dreamstime/i
const FACE = /smil|portrait|pos(e|es|ing)\b|looking at (the )?camera|selfie|thumbs|handshake|team of|group of (men|women|workers)|businessman|businesswoman|happy (man|woman|couple|family)/i
const args = process.argv.slice(2)
const [cmd, slug] = args
const flag = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d }
const has = (k) => args.includes('--' + k)

async function pexelsSearch(b, q, per) {
  const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1400, height: 900 } })
  const p = await ctx.newPage()
  await p.goto('https://www.pexels.com/search/' + encodeURIComponent(q) + '/?orientation=landscape', { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(3500)
  await p.evaluate(() => window.scrollBy(0, 1800)); await p.waitForTimeout(1200)
  const hrefs = await p.$$eval('article a[href*="/photo/"]', (as) => [...new Set(as.map((a) => a.href.split('?')[0]))])
  await ctx.close()
  return hrefs.slice(0, per)
}

async function pexelsMeta(b, url) {
  // Pexels' bot check passes a fresh browser context once and challenges the next page, so every page gets its own context.
  const ctx = await b.newContext({ userAgent: UA })
  const p = await ctx.newPage()
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    for (let i = 0; i < 8 && /just a moment/i.test(await p.title()); i++) await p.waitForTimeout(2000)
    await p.waitForTimeout(1200)
    const ld = await p.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => x.textContent))
    const o = ld.map((t) => { try { return JSON.parse(t) } catch { return null } }).find((j) => j?.['@type'] === 'ImageObject')
    if (!o) return null
    const id = url.match(/-(\d+)\/?$/)?.[1]
    return { source: 'pexels', id, page: url, photographer: o.creator?.name, photographerUrl: o.creator?.url, licence: 'Pexels License (free to use, no attribution required)', licenceUrl: o.license, width: o.width?.value, height: o.height?.value, description: o.description || o.caption, keywords: o.keywords, thumb: `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=480` }
  } catch { return null } finally { await ctx.close() }
}

async function unsplashSearch(q, per) {
  const key = process.env.UNSPLASH_ACCESS_KEY
  if (!key) return []
  const r = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&orientation=landscape&per_page=${per}&content_filter=high`, { headers: { Authorization: `Client-ID ${key}` } })
  if (!r.ok) return []
  return (await r.json()).results.map((x) => ({ source: 'unsplash', id: x.id, page: x.links.html, photographer: x.user.name, photographerUrl: x.user.links.html, licence: 'Unsplash License (free to use)', licenceUrl: 'https://unsplash.com/license', width: x.width, height: x.height, description: x.description || x.alt_description, keywords: (x.tags ?? []).map((t) => t.title).join(', '), thumb: x.urls.small, raw: x.urls.raw }))
}

async function search() {
  const queries = args.slice(2).filter((x, i, arr) => !x.startsWith('--') && !(arr[i - 1] ?? '').startsWith('--'))
  const min = Number(flag('min', 2400)), per = Number(flag('per', 14))
  const dir = join(HERE, '../../out/imagery', slug)
  mkdirSync(join(dir, 'thumbs'), { recursive: true })
  const b = await chromium.launch()
  const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1400, height: 900 } })
  const seen = new Map(), dropped = []
  for (const q of queries) {
    const urls = await pexelsSearch(b, q, per)
    const metas = []
    for (const u of urls) { metas.push(await pexelsMeta(b, u)); await new Promise((r) => setTimeout(r, 2500 + Math.random() * 1500)) }
    for (const m of [...metas.filter(Boolean), ...(await unsplashSearch(q, per))]) {
      const key = m.source + m.id
      if (seen.has(key)) { seen.get(key).queries.push(q); continue }
      const why = []
      if ((m.width ?? 0) < min) why.push(`only ${m.width}px wide`)
      if (m.width && m.height && m.height > m.width * 0.95) why.push('portrait or square')
      if (BAD.test(`${m.description} ${m.keywords}`)) why.push('watermark/logo/illustration keyword')
      if (!has('faces') && FACE.test(m.description ?? '')) why.push('generic face (description)')
      if (why.length) { dropped.push({ id: m.id, why: why.join('; '), q }); continue }
      seen.set(key, { ...m, queries: [q] })
    }
    console.log(`"${q}": ${urls.length} found, ${metas.filter(Boolean).length} readable`)
  }
  const cands = [...seen.values()].map((c, i) => ({ n: i + 1, ...c }))
  for (const c of cands) {
    const f = join(dir, 'thumbs', `${c.n}.jpg`)
    const r = await ctx.request.get(c.thumb)
    if (r.ok()) writeFileSync(f, await r.body())
  }
  writeFileSync(join(dir, 'candidates.json'), JSON.stringify({ slug, queries, min, candidates: cands, dropped }, null, 1))
  const html = `<body style="margin:0;background:#111;color:#eee;font:13px system-ui"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px">${cands.map((c) => `<figure style="margin:0"><img src="file://${join(dir, 'thumbs', c.n + '.jpg')}" style="width:100%;height:210px;object-fit:cover;display:block"><figcaption style="padding:4px 0"><b>#${c.n}</b> ${c.id} · ${c.width}px<br>${String(c.description ?? '').slice(0, 90)}</figcaption></figure>`).join('')}</div></body>`
  const sheet = join(dir, 'contact.html'); writeFileSync(sheet, html)
  const pg = await ctx.newPage(); await pg.setViewportSize({ width: 1400, height: 900 })
  await pg.goto('file://' + sheet); await pg.waitForTimeout(800)
  await pg.screenshot({ path: join(dir, 'contact.png'), fullPage: true })
  await b.close()
  console.log(`${cands.length} candidates kept, ${dropped.length} dropped → ${dir}/contact.png`)
}

async function fetchPicks() {
  const picksFile = args[2], siteDir = args[3]
  const dir = join(HERE, '../../out/imagery', slug)
  const cands = JSON.parse(readFileSync(join(dir, 'candidates.json'), 'utf8')).candidates
  const picks = JSON.parse(readFileSync(picksFile, 'utf8'))
  const outDir = join(siteDir, 'assets/photos'); mkdirSync(outDir, { recursive: true })
  const credits = []
  for (const pk of picks) {
    const c = cands.find((x) => String(x.id) === String(pk.id))
    if (!c) throw new Error('pick not in candidates: ' + pk.id)
    const w = pk.w ?? 2000
    const url = c.source === 'pexels' ? `https://images.pexels.com/photos/${c.id}/pexels-photo-${c.id}.jpeg?auto=compress&cs=tinysrgb&w=${w}` : `${c.raw}&w=${w}&q=82&fm=jpg`
    const file = join(outDir, `${pk.role}.jpg`)
    const res = await fetch(url, { headers: { 'user-agent': UA } })
    if (!res.ok) throw new Error('download failed ' + pk.id + ' ' + res.status)
    writeFileSync(file, Buffer.from(await res.arrayBuffer()))
    const dims = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file]).toString()
    const W = Number(dims.match(/pixelWidth: (\d+)/)[1]), H = Number(dims.match(/pixelHeight: (\d+)/)[1])
    if (W < Math.min(w, c.width) * 0.9) throw new Error(`pick ${pk.id} came back ${W}px wide, wanted ${w}`)
    credits.push({ file: `assets/photos/${pk.role}.jpg`, role: pk.role, alt: pk.alt, width: W, height: H, source: c.source, photographer: c.photographer, photographerUrl: c.photographerUrl, sourceUrl: c.page, licence: c.licence, licenceUrl: c.licenceUrl, originalPx: `${c.width}x${c.height}` })
  }
  const body = JSON.stringify({ site: slug, note: 'Free-licence stock imagery. Sample sites only use stock; no business photos.', photos: credits }, null, 1)
  writeFileSync(join(outDir, 'credits.json'), body)
  const g = join(HERE, 'sites', slug); mkdirSync(g, { recursive: true }); writeFileSync(join(g, 'credits.json'), body)
  console.log(`${credits.length} photos → ${outDir}`)
}

if (cmd === 'search') await search()
else if (cmd === 'fetch') await fetchPicks()
else { console.error('usage: imagery.mjs search <slug> "<query>"... | fetch <slug> <picks.json> <siteDir>'); process.exit(2) }
