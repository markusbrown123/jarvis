#!/usr/bin/env node
// The launch standard for a published premium site (sitegen/launch.mjs): reads a LIVE build and the business record it was built
// from, and prints exactly what is missing, section by section, then the owner's handoff. Exit 1 when anything is missing.
//   node playbook/launch-check.mjs <built-site-dir> <business.json> [--dummy] [--tour-concept]
// A tour/ folder (ship.mjs --tour) is checked for photo names and alt text only; --tour-concept skips it (the labelled concept demo).
// --dummy accepts obviously placeholder GA4 / Search Console IDs for a labelled test run, and says so; never use it for a real launch.
// Previews and samples are noindex and exempt: build them live (mode 'live', not sample) before checking.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { formatReport, launchCheck } from '../sitegen/launch.mjs'

const args = process.argv.slice(2)
const [dir, json] = args.filter((a) => !a.startsWith('--'))
if (!dir || !json) {
  console.error('usage: node playbook/launch-check.mjs <built-site-dir> <business.json> [--dummy]')
  process.exit(2)
}
const r = launchCheck(resolve(dir), JSON.parse(readFileSync(json, 'utf8')), { dummy: args.includes('--dummy'), tourConcept: args.includes('--tour-concept') })
console.log(formatReport(r))
process.exit(r.ok ? 0 : 1)
