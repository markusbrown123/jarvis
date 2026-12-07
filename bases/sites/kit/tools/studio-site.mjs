#!/usr/bin/env node
// The premium client template's tools. Sends nothing, needs no key.
//   node tools/studio-site.mjs check [--data studio/sample/site.json]
//   node tools/studio-site.mjs build [--data studio/sample/site.json] [--out public/studio]
// `build` writes every page as static HTML into --out (home, services/, work/, work/<slug>/, contact/). The CSS, the
// browser script, the fonts and the images live in that folder already; a new client gets its own folder and base.
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildPages, validateStudio } from '../studio/render.mjs'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const argv = process.argv.slice(2)
const cmd = argv.find((a) => !a.startsWith('--'))
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d)
const dataPath = resolve(opt('data', join(KIT, 'studio/sample/site.json')))
const out = resolve(opt('out', join(KIT, 'public/studio')))
const raw = JSON.parse(readFileSync(dataPath, 'utf8'))

const report = () => {
  const { errors, warnings } = validateStudio(raw)
  // images named in the file must exist in the output folder
  for (const [k, i] of Object.entries(raw.images ?? {})) for (const f of [i.src, i.small].filter(Boolean)) if (!/^(https?:)?\//.test(f) && !existsSync(join(out, f))) errors.push(`images.${k}: ${f} is not in ${out}`)
  for (const e of errors) console.log(`ERROR   ${e}`)
  for (const w of warnings) console.log(`warning ${w}`)
  console.log(`${errors.length} error(s), ${warnings.length} warning(s)`)
  return errors.length
}

if (cmd === 'check') process.exit(report() ? 1 : 0)
else if (cmd === 'build') {
  if (report()) process.exit(1)
  for (const p of buildPages(raw)) {
    const file = join(out, p.path, 'index.html')
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, p.html)
    console.log(`wrote ${file}`)
  }
} else {
  console.error('usage: node tools/studio-site.mjs check | build  [--data site.json] [--out dir]')
  process.exit(2)
}
