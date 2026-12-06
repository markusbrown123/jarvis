#!/usr/bin/env node
// The property explorer's tools. Sends nothing, needs no key.
//
//   node tools/explorer.mjs check        [--data public/explorer/property.json] [--strict]
//   node tools/explorer.mjs slots        [--data …]   what images the file asks for, and Higgsfield prompts for each
//   node tools/explorer.mjs placeholders [--data …] [--force]   draw a placeholder for every missing .svg slot
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validate, slotList, withDefaults, indexProperty, totals, imageryLabel } from '../public/explorer/model.mjs'
import { generate, slotState } from './explorer-placeholders.mjs'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const argv = process.argv.slice(2)
const cmd = argv.find((a) => !a.startsWith('--'))
const flag = (n) => argv.includes(`--${n}`)
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d)
const dataPath = resolve(opt('data', join(KIT, 'public/explorer/property.json')))
const root = dirname(dataPath)

const load = () => JSON.parse(readFileSync(dataPath, 'utf8'))

function titleCheck(p) {
  const html = join(root, 'index.html')
  if (!existsSync(html)) return []
  const t = readFileSync(html, 'utf8').match(/<title>([^<]*)<\/title>/)?.[1] ?? ''
  return t.includes(p.property.name) ? [] : [`index.html <title> ("${t}") does not mention "${p.property.name}": update the page's title and meta description`]
}

export function promptsFor(raw) {
  const p = withDefaults(raw)
  const ix = indexProperty(raw)
  const t = totals(ix)
  const pal = p.theme.palette
  const style = `Palette cues: deep ${pal.bg} shadows, ${pal.accent} accents, warm natural materials. No text, no logos, no signage, no people. A fictional building: do not copy a real tower.`
  const tw = p.hero.tower
  const pct = (a) => `${Math.round(a[0] * 1000) / 10}% to ${Math.round(a[1] * 1000) / 10}%`
  return Object.fromEntries(
    slotList(raw).map((s) => {
      let prompt
      if (s.kind === 'hero') {
        prompt = `Cinematic photorealistic exterior of ${p.property.name}, a ${t.floors}-storey luxury residential tower in ${p.property.location ?? 'a waterfront district'}, at dusk. A single slender glass tower, centred, rising from the water's edge with clear sky above its crown, warm light in roughly a third of the windows, a lit lobby at its foot, calm water reflecting it. Eye-level camera at the waterfront, slight upward angle, 35mm lens look. 16:9. The tower must sit between ${pct(tw.x)} of the image width and ${pct(tw.y)} of the image height (crown to base): the page's hover zones are placed from those numbers, so adjust hero.tower in the file to the image you keep. ${style}`
      } else if (s.kind === 'cutaway') {
        const plate = p.plates[s.plate]
        const units = Object.entries(plate.slots)
          .map(([k, sl]) => `${p.types[sl.type].name} (${p.types[sl.type].beds} bed, ${p.types[sl.type].baths} bath, ${p.types[sl.type].area} sf) at x ${sl.origin[0]} to ${sl.origin[0] + p.types[sl.type].footprint[0]} ft`)
          .join('; ')
        prompt = `Isometric architectural cutaway of one floor of ${p.property.name}: the floor plate ${plate.footprint[0]} by ${plate.footprint[1]} ft, furnished and lit like a luxury model home. Camera at 30 degrees isometric from the near corner; the two far walls full height with floor-to-ceiling glazing, the near walls cut at knee height so every room is visible from above. Residences, left to right: ${units}; a central core between them. Use the supplied placeholder (exported to PNG) as the structure reference so the rooms keep their positions: the hotspots on the page are placed from that layout. 16:10, ${style}`
      } else {
        const t2 = p.types[s.type]
        prompt = `Interior photograph of the ${s.room.name.toLowerCase()} of ${t2.name} in ${p.property.name}, a luxury ${t2.beds}-bedroom residence${t2.view ? ` with ${t2.view.toLowerCase()} views` : ''}. ${s.room.blurb ?? ''} Room size about ${s.room.size?.[0] ?? s.room.rect[2]} by ${s.room.size?.[1] ?? s.room.rect[3]} ft. Wide lens at eye height, golden-hour light, calm and uncluttered, natural materials. 16:10. ${style}`
      }
      return [s.id, prompt]
    }),
  )
}

const rows = (list) => list.map((r) => `${r.state.padEnd(11)} ${r.kind.padEnd(8)} ${r.id.padEnd(20)} ${r.path}`).join('\n')

if (cmd === 'check') {
  const p = load()
  const { errors, warnings, stats } = validate(p, { exists: flag('strict') ? (f) => existsSync(join(root, f)) : undefined })
  const extra = titleCheck(p)
  extra.forEach((w) => warnings.push(w))
  const label = imageryLabel(p)
  const placeholders = slotList(p).filter((s) => slotState(root, s) === 'placeholder')
  if (p.disclosure?.imagery !== 'placeholder' && placeholders.length) errors.push(`disclosure.imagery is "${p.disclosure.imagery}" but ${placeholders.length} image(s) are still placeholders (${placeholders.map((s) => s.id).join(', ')}): the page would say something untrue`)
  if (p.disclosure?.imagery === 'placeholder' && !placeholders.length) warnings.push('disclosure.imagery is "placeholder" but no image is a placeholder any more: set it to ai-generated, renders or photographs')
  errors.forEach((e) => console.error(`error   ${e}`))
  warnings.forEach((w) => console.warn(`warning ${w}`))
  console.log(`${p.property?.name}: ${errors.length} error(s), ${warnings.length} warning(s), ${stats?.images ?? 0} image(s). Page says: "${label}"`)
  process.exit(errors.length ? 1 : 0)
} else if (cmd === 'slots') {
  const p = load()
  const list = slotList(p).map((s) => ({ ...s, state: slotState(root, s) }))
  const prompts = promptsFor(p)
  console.log(rows(list))
  const out = resolve(opt('out', join(KIT, '../out/explorer')))
  mkdirSync(out, { recursive: true })
  const md = [`# Image slots for ${p.property.name}`, '', `Save each render at its path under \`${root}\`. 16:10 slots at 2400×1500, the hero at ${p.hero.size.join('×')}. JPEG or WebP, under 500 KB each.`, '']
  for (const s of list) md.push(`## ${s.id} (${s.kind}, ${s.state})`, '', `Path: \`${s.path}\``, `Size: ${s.size.join('×')} (${s.aspect})`, `Used by: ${s.usedBy.join(', ')}`, '', prompts[s.id], '')
  writeFileSync(join(out, 'slots.md'), md.join('\n'))
  writeFileSync(join(out, 'slots.json'), JSON.stringify(list.map((s) => ({ id: s.id, kind: s.kind, path: s.path, size: s.size, aspect: s.aspect, state: s.state, usedBy: s.usedBy, prompt: prompts[s.id] })), null, 2))
  console.log(`\nwrote ${join(out, 'slots.md')} and slots.json`)
} else if (cmd === 'placeholders') {
  const out = generate(load(), root, { force: flag('force') })
  console.log(rows(out.map((o) => ({ ...o, state: `${o.action}`.slice(0, 11) }))))
  console.log(`\n${out.filter((o) => o.action === 'written').length} written, ${out.filter((o) => o.action === 'kept').length} kept`)
} else {
  console.error('usage: node tools/explorer.mjs check | slots | placeholders  [--data file] [--force] [--strict]')
  process.exit(2)
}
