#!/usr/bin/env node
// Walk mode's tool. Sends nothing, needs no key, makes no paid call.
//
//   node tools/walk.mjs check [--data public/explorer/walk/tours.json]   validate every tour and report which images and clips are on disk
//   node tools/walk.mjs stage [--inbox ~/RealEstate/Inbox]               copy each tour's photos and transition clips into walk/media/ (Kling clips win over the free drafts)
//   node tools/walk.mjs status                                           free: photos and Kling clips on disk per tour, and the exact paid command (never run)
//   node tools/walk.mjs plan <tour id> [--inbox ...]                     free: write the Kling pair list for a tour (each room's forward link, chained), set the tour's clip keys, print the free quote and the paid command
//   node tools/walk.mjs scaffold <tour id> [--inbox ...]                 rebuild a placeholder tour from the photos that arrived in its inbox folder (rooms still to be named)
//
// The photos and clips of a real listing stay out of git: walk/media/ is ignored, so a clone shows a "photos not on this machine" card.
import { existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateTour } from '../public/explorer/walk/nav.mjs'
import { indexProperty } from '../public/explorer/model.mjs'
import { unitTour, walkable } from '../public/explorer/walk/tower.mjs'
import { chainPlan, clipSource, draftNote, klingNote, scaffoldTour } from './walk-lib.mjs'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const argv = process.argv.slice(2)
const cmd = argv.find((a) => !a.startsWith('--'))
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d)
const dataPath = resolve(opt('data', join(KIT, 'public/explorer/walk/tours.json')))
const walkDir = dirname(dataPath)
const inbox = resolve(opt('inbox', join(homedir(), 'RealEstate/Inbox')))
const file = JSON.parse(readFileSync(dataPath, 'utf8'))
const tours = file.tours
const REALESTATE = resolve(KIT, '../../realestate')

function check() {
  let bad = 0
  for (const t of tours) {
    const { errors, warnings } = validateTour(t)
    const imgs = t.nodes.map((n) => n.image)
    const clips = Object.values(t.clips ?? {})
    const have = (list) => list.filter((p) => existsSync(join(walkDir, p))).length
    console.log(`${t.id}: ${t.nodes.length} rooms (${have(imgs)} images on disk), ${clips.length} clips (${have(clips)} on disk), ${t.levels.length} level(s)`)
    for (const e of errors) console.log(`  ERROR ${e}`)
    for (const w of warnings) console.log(`  warn  ${w}`)
    bad += errors.length
  }
  for (const tw of file.towers ?? []) {
    const ix = indexProperty(JSON.parse(readFileSync(resolve(walkDir, tw.property), 'utf8')))
    const units = [...ix.units.values()].filter(walkable)
    let ok = 0
    for (const u of units) {
      const { errors } = validateTour(unitTour(ix, u.id))
      for (const e of errors) console.log(`  ERROR ${e}`)
      bad += errors.length
      if (!errors.length) ok++
    }
    console.log(`${tw.id}: ${ok} of ${units.length} walkable residences make a valid tour (of ${ix.units.size} residences)`)
  }
  process.exit(bad ? 1 : 0)
}

function stage() {
  let changed = false
  for (const t of tours) {
    const src = t.source?.inbox && join(inbox, t.source.inbox)
    if (!src || !existsSync(src)) {
      console.log(`${t.id}: nothing staged, no folder at ${src ?? '(no source)'}`)
      continue
    }
    let n = 0
    const copy = (from, rel) => {
      if (!existsSync(from)) return console.log(`  missing ${from}`)
      mkdirSync(dirname(join(walkDir, rel)), { recursive: true })
      copyFileSync(from, join(walkDir, rel))
      n++
    }
    for (const node of t.nodes) {
      if (!node.image.startsWith('media/')) continue
      copy(join(src, node.image.split('/').pop()), node.image)
    }
    const work = join(src, 'walkthrough/work')
    const kling = resolve(opt('kling', join(REALESTATE, 'out', t.source.listing ?? t.id, 'transitions/kling_o3_flf')))
    const used = { kling: 0, draft: 0 }
    for (const rel of Object.values(t.clips ?? {})) {
      const num = rel.match(/t-(\d+)\.mp4$/)?.[1]
      const control = join(REALESTATE, 'out', t.source.listing ?? t.id, 'transitions/crossfade-control')
      const c = clipSource(num, { kling, work, control }, existsSync)
      if (!c) console.log(`  no clip for ${rel}`)
      else {
        copy(c.from, rel)
        used[c.kind]++
      }
    }
    const total = Object.keys(t.clips ?? {}).length
    if (t.disclosure && used.kling) {
      const note = klingNote(t.disclosure.note ?? '', used.kling, total)
      if (note !== t.disclosure.note) {
        t.disclosure.note = note
        changed = true
      }
    }
    if (t.disclosure && !used.kling) {
      const note = draftNote(t.disclosure.note ?? '', used.draft)
      if (note !== t.disclosure.note) {
        t.disclosure.note = note
        changed = true
      }
    }
    console.log(`${t.id}: staged ${n} files from ${src}; clips: ${used.kling} Kling, ${used.draft} free draft${used.kling ? ' (disclosure note updated)' : ''}`)
  }
  if (changed) writeFileSync(dataPath, JSON.stringify(file, null, 2) + '\n')
}

// Free: what is ready for each tour and the exact paid command, which this tool never runs.
function status() {
  for (const t of tours) {
    const src = t.source?.inbox && join(inbox, t.source.inbox)
    const photos = src && existsSync(src) ? readdirSync(src).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).length : 0
    const listing = src && join(src, 'walkthrough/listing.json')
    const kling = join(REALESTATE, 'out', t.id, 'transitions/kling_o3_flf')
    const num = (rel) => rel.match(/t-(\d+)\.mp4$/)?.[1]
    const clips = Object.values(t.clips ?? {})
    const have = clips.filter((c) => existsSync(join(kling, `t-${num(c)}.mp4`))).length
    const needs = t.nodes.some((n) => n.needsNaming) || t.needsNaming
    console.log(`${t.id}: ${photos} photos in ${src ?? '(no inbox)'}; ${have} of ${clips.length} Kling clips in ${kling}${needs ? '; rooms still need naming' : ''}`)
    if (!photos) console.log('  next: photos needed (Furman: Zillow blocks the download, so his signed-in Chrome or the files by hand)')
    else if (have < clips.length && listing && existsSync(listing))
      console.log(`  paid, needs Markus's yes and a cap (never run from here): cd ../../realestate && python3 transitions.py run --listing ${listing} --photos ${src} --max-credits <cap> --go   (free quote: replace run with plan)`)
    else if (have < clips.length) console.log(`  no listing.json yet in ${listing}; the inbox makes one when it renders the free draft`)
  }
}

function scaffold() {
  const id = argv.filter((a) => !a.startsWith('--'))[1]
  const i = tours.findIndex((t) => t.id === id)
  if (i < 0) return console.log(`no tour "${id}" in ${dataPath}`) || process.exit(2)
  const src = join(inbox, tours[i].source?.inbox ?? id)
  const files = existsSync(src) ? readdirSync(src) : []
  const next = scaffoldTour(tours[i], files)
  if (!next) return console.log(`${id}: no photos in ${src} yet, so nothing changed`)
  tours[i] = next
  writeFileSync(dataPath, JSON.stringify(file, null, 2) + '\n')
  console.log(`${id}: ${next.nodes.length} rooms from ${src}. Now: node tools/walk.mjs stage, then look at each photo and fill in each room's name, alt text and blurb (the check warns until needsNaming is removed).`)
}

// Free: pairs for transitions.py from the tour's own forward links, so the clip names match the tour's clip keys.
function plan() {
  const id = argv.filter((a) => !a.startsWith('--'))[1]
  const t = tours.find((x) => x.id === id)
  if (!t) return console.log(`no tour "${id}" in ${dataPath}`) || process.exit(2)
  const src = join(inbox, t.source?.inbox ?? id)
  if (!existsSync(src)) return console.log(`${id}: no folder at ${src}`) || process.exit(2)
  const { shots, clips } = chainPlan(t)
  const listing = join(src, 'walkthrough/kling-listing.json')
  mkdirSync(dirname(listing), { recursive: true })
  writeFileSync(listing, JSON.stringify({ listing_id: t.source?.listing ?? t.id, address_line: t.id, target_duration_s: 5 * Object.keys(clips).length, shots }, null, 2) + '\n')
  t.clips = clips
  writeFileSync(dataPath, JSON.stringify(file, null, 2) + '\n')
  console.log(`${id}: ${shots.length} stills, ${Object.keys(clips).length} transitions -> ${listing}`)
  console.log(`  free quote:   cd ${REALESTATE} && python3 transitions.py plan --listing ${listing} --photos ${src}`)
  console.log(`  free drafts:  cd ${REALESTATE} && python3 transitions.py control --listing ${listing} --photos ${src}   (then: node tools/walk.mjs stage)`)
  console.log(`  paid, needs Markus's yes and a cap (never run from here): cd ${REALESTATE} && python3 transitions.py run --listing ${listing} --photos ${src} --max-credits <cap> --go`)
}

if (cmd === 'check') check()
else if (cmd === 'plan') plan()
else if (cmd === 'scaffold') scaffold()
else if (cmd === 'stage') stage()
else if (cmd === 'status') status()
else {
  console.log('usage: node tools/walk.mjs check|stage|status|plan|scaffold <tour id>')
  process.exit(2)
}
