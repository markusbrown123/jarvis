#!/usr/bin/env node
// Builds the researched sample sites: sitegen base site + stock photos + the niche content pack (enrich.mjs).
//   node sitegen/content/build-researched.mjs [harbor-line tallpine palmetto-pine] [--out out/samples-researched]
// Inputs per site, in sitegen/content/sites/<slug>/: business.json, cfg.json, credits.json (from imagery.mjs fetch). Pack: research/<niche>.json.
// Photos are read from out/imagery/<slug>/assets/photos (imagery.mjs fetch <slug> picks.json out/imagery/<slug>).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../sitegen.mjs'
import { enrich } from './enrich.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const BASE = join(HERE, '../..')
const args = process.argv.slice(2)
const oi = args.indexOf('--out')
const outRoot = oi >= 0 ? join(BASE, args[oi + 1]) : join(BASE, 'out/samples-researched')
const slugs = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out')
const todo = slugs.length ? slugs : ['harbor-line', 'tallpine', 'palmetto-pine']
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const kit = { url: 'https://kit.example', site: 'sample', features: { assistant: false, booking: false, followup: false } }

for (const slug of todo) {
  const dir = join(HERE, 'sites', slug)
  const biz = JSON.parse(readFileSync(join(dir, 'business.json'), 'utf8'))
  const cfg = JSON.parse(readFileSync(join(dir, 'cfg.json'), 'utf8'))
  const pack = JSON.parse(readFileSync(join(BASE, 'research', `${cfg.niche}.json`), 'utf8'))
  const credits = JSON.parse(readFileSync(join(dir, 'credits.json'), 'utf8'))
  const outDir = join(outRoot, slug)
  rmSync(outDir, { recursive: true, force: true })

  // service blurbs come from the pack so the home and generator pages carry real detail too
  biz.services = biz.services.map((s) => {
    const p = pack.services.find((x) => x.slug === slugify(s.name))
    return p ? { ...s, description: p.summary } : s
  })
  // the generator's own gallery/hero plates use biz.photos, in cfg.gallery order
  const byRole = Object.fromEntries(credits.photos.map((p) => [p.role, p]))
  biz.photos = (cfg.gallery ?? []).filter((r) => byRole[r]).map((r) => ({ src: `/${byRole[r].file}`, alt: byRole[r].alt, width: byRole[r].width, height: byRole[r].height }))

  const r = build(biz, { mode: 'live', outDir, kit })
  const photos = join(BASE, 'out/imagery', slug, 'assets/photos')
  if (existsSync(photos)) cpSync(photos, join(outDir, 'assets/photos'), { recursive: true })
  const e = enrich(outDir, { biz, pack, cfg, credits })
  console.log(slug, JSON.stringify(r.fx), `+ ${e.pages} content pages`, e.services.join(','))
}
