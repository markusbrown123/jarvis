#!/usr/bin/env node
// The tower landing page's tools. Sends nothing, needs no key.
//   node tools/tower-site.mjs check [--data public/explorer/aurelle/property.json]
//   node tools/tower-site.mjs build [--data …] [--out out/tower/<id>] [--prefix /explorer]
// `build` writes a complete static index.html (what a search engine and a visitor without scripts get); the page's
// script then adopts it and adds the scroll climb and floor cards.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validate } from '../public/explorer/model.mjs'
import { buildModel, makeLinks, renderDocument, validateSite } from '../public/explorer/tower/landing.mjs'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const argv = process.argv.slice(2)
const cmd = argv.find((a) => !a.startsWith('--'))
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d)
const dataPath = resolve(opt('data', join(KIT, 'public/explorer/aurelle/property.json')))
const explorerRoot = join(KIT, 'public/explorer')
const raw = JSON.parse(readFileSync(dataPath, 'utf8'))

const themeVars = (t) => {
  const p = t.palette
  return `--bg:${p.bg};--surface:${p.surface};--ink:${p.ink};--muted:${p.muted};--line:${p.line};--accent:${p.accent};--accent-ink:${p.accentInk};--display:${t.fonts.display};--body:${t.fonts.body}`
}

export function buildStatic(rawProperty, { prefix = '/explorer', key } = {}) {
  const dir = key ? `${prefix}/${key}/` : `${prefix}/`
  const links = makeLinks({ base: `${prefix}/`, p: key, propertyId: rawProperty.property.id })
  const m = buildModel(rawProperty, { links, asset: (x) => `${dir}${x}` })
  return renderDocument(m, { cssHref: `${prefix}/tower/tower.css`, scriptSrc: `${prefix}/tower/tower.mjs`, dataHref: `${dir}property.json`, iconHref: '/favicon.svg', themeVars: themeVars(m.p.theme) })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (cmd === 'check') {
    const a = validate(raw)
    const b = validateSite(raw)
    const errors = [...a.errors, ...b.errors]
    const warnings = [...a.warnings, ...b.warnings]
    for (const e of errors) console.log(`ERROR   ${e}`)
    for (const w of warnings) console.log(`warning ${w}`)
    console.log(`${errors.length} error(s), ${warnings.length} warning(s)`)
    process.exit(errors.length ? 1 : 0)
  } else if (cmd === 'build') {
    const key = relative(explorerRoot, dirname(dataPath)).split('/')[0]
    const html = buildStatic(raw, { prefix: opt('prefix', '/explorer'), key: key && !key.startsWith('..') ? key : undefined })
    const out = resolve(opt('out', join(KIT, '../out/tower', raw.property.id)))
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, 'index.html'), html)
    console.log(`wrote ${join(out, 'index.html')} (${html.length} bytes)`)
  } else {
    console.error('usage: node tools/tower-site.mjs check | build  [--data file] [--out dir] [--prefix /explorer]')
    process.exit(2)
  }
}
