#!/usr/bin/env node
// Builds the three premium sample sites (fictional, labelled) to out/premium-samples/<name>/ (git-ignored).
//   node sitegen/samples/build-samples.mjs [outRoot]
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from '../sitegen.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = process.argv[2] ?? join(here, '../../out/premium-samples')
const kit = { url: 'https://kit.example', site: 'sample', features: { assistant: false, booking: false, followup: false } }
for (const f of ['palmetto-pine', 'brightwater-hvac', 'tallpine-roofing']) {
  const biz = JSON.parse(readFileSync(join(here, `${f}.json`), 'utf8'))
  const r = build(biz, { mode: 'live', outDir: join(root, f), kit })
  console.log(f, JSON.stringify(r.fx))
}
