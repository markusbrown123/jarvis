#!/usr/bin/env node
/**
 * Ship a client site with the layers its package includes. Writes, sends nothing:
 *   <out>/site/        the built live site (assistant script, booking link, strict headers as the package allows)
 *   <out>/admin.json   the body for the kit's /api/admin/clients: the package's switches and the assistant's facts
 *
 *   node tools/ship.mjs --business business.json --package site|bot|followup --kit https://<kit>.netlify.app \
 *        --client acme-heating-ab12 [--booking https://cal.com/<their-user>/<event>] [--label "Book a call"] [--out out/ship/acme]
 *        [--tour <folder with property.json and img/> | calder] [--skip-launch-check]
 *
 * Last, the launch standard (sitegen/launch.mjs): a published site must pass it, so ship exits 1 with the list of what is
 * missing when it fails (the files are still written, to look at). A sample (sample: true) is noindex and exempt.
 * --skip-launch-check is only for test harnesses and labelled demos, and says so in the output.
 *
 * --tour adds the property explorer and walk mode to the site under /tour/, in the client's palette and type, with their
 * booking link and assistant on every view. `calder` is the labelled concept demo; a client's own folder replaces it.
 *
 * `bot` and `followup` need the client's own Cal.com event link (one Cal.com account per client, PACKAGES.md).
 * The business file is the sitegen record (see example-business.json); the facts the assistant answers
 * from are written out of that same record, so the site and the assistant cannot disagree.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, check, kitShip } from '../../sitegen/sitegen.mjs'
import { formatReport, launchCheck } from '../../sitegen/launch.mjs'
import { EXPLORER_DIR, packTour } from './tourpack.mjs'

const args = process.argv.slice(2)
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined)
const here = fileURLToPath(new URL('.', import.meta.url))

try {
  const need = (n) => opt(n) ?? Promise.reject(new Error(`${n} is required (see the top of tools/ship.mjs)`))
  const business = JSON.parse(readFileSync(await need('--business'), 'utf8'))
  const pkg = await need('--package')
  const clientId = await need('--client')
  const kitUrl = await need('--kit')
  const missing = check(business)
  if (missing.length) throw new Error(`the business record is missing: ${missing.join(', ')}`)
  const out = resolve(opt('--out') ?? join(here, '../../out/ship', clientId))
  const s = kitShip(business, { package: pkg, kitUrl, clientId, bookingUrl: opt('--booking'), bookingLabel: opt('--label') })
  const tour = opt('--tour')
  build(business, { mode: 'live', outDir: join(out, 'site'), kit: s.build, tour: tour ? { href: '/tour/', label: opt('--tour-label') ?? 'Tour' } : null })
  const packed = tour ? packTour({ business, tourDir: tour === 'calder' ? EXPLORER_DIR : resolve(tour), siteDir: join(out, 'site'), kit: s.build }) : null
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'admin.json'), JSON.stringify(s.admin, null, 2))
  console.log(`site:  ${join(out, 'site')}`)
  console.log(`admin: ${join(out, 'admin.json')}  (POST it to ${kitUrl.replace(/\/$/, '')}/api/admin/clients with the kit admin key; nothing was sent)`)
  if (packed) console.log(`tour:  ${packed.dir}  (${packed.property}${packed.concept ? ', concept demo' : ''}) at /tour/ and /tour/walk/`)
  console.log(`on:    ${Object.entries(s.admin.features).filter(([, v]) => v).map(([k]) => k).join(', ') || 'form only'}`)
  if (business.sample === true) console.log('launch check: not run, this is a labelled sample (noindex, exempt from the launch standard)')
  else if (args.includes('--skip-launch-check')) console.log('launch check: SKIPPED (--skip-launch-check); this site is not cleared to publish')
  else {
    const r = launchCheck(join(out, 'site'), business, { tour: packed ? 'tour/' : undefined, tourConcept: !!packed?.concept })
    console.log(`\n${formatReport(r)}`)
    if (r.notes.some((n) => n.startsWith('UNVERIFIED'))) console.log('\nREQUIRED owner confirmation before publishing: confirm the name, phone and address match your live Google listing.')
    if (!r.ok) {
      console.error('\nNot ready to publish: fix what the launch check lists, then ship again.')
      process.exit(1)
    }
  }
} catch (e) {
  console.error(e.message)
  process.exit(1)
}
