#!/usr/bin/env node
/**
 * Ship a client site with the layers its package includes. Writes, sends nothing:
 *   <out>/site/        the built live site (assistant script, booking link, strict headers as the package allows)
 *   <out>/admin.json   the body for the kit's /api/admin/clients: the package's switches and the assistant's facts
 *
 *   node tools/ship.mjs --business business.json --package site|bot|followup --kit https://<kit>.netlify.app \
 *        --client acme-heating-ab12 [--booking https://cal.com/<their-user>/<event>] [--label "Book a call"] [--out out/ship/acme]
 *
 * `bot` and `followup` need the client's own Cal.com event link (one Cal.com account per client, PACKAGES.md).
 * The business file is the sitegen record (see example-business.json); the facts the assistant answers
 * from are written out of that same record, so the site and the assistant cannot disagree.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, check, kitShip } from '../../sitegen/sitegen.mjs'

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
  build(business, { mode: 'live', outDir: join(out, 'site'), kit: s.build })
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'admin.json'), JSON.stringify(s.admin, null, 2))
  console.log(`site:  ${join(out, 'site')}`)
  console.log(`admin: ${join(out, 'admin.json')}  (POST it to ${kitUrl.replace(/\/$/, '')}/api/admin/clients with the kit admin key; nothing was sent)`)
  console.log(`on:    ${Object.entries(s.admin.features).filter(([, v]) => v).map(([k]) => k).join(', ') || 'form only'}`)
} catch (e) {
  console.error(e.message)
  process.exit(1)
}
