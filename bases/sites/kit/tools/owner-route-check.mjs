#!/usr/bin/env node
// The owner-email route, end to end, on the live kit with the sample client (Harbor Line, fictional) and a test owner address.
//
//   node tools/owner-route-check.mjs --owner you@example.com          phase 1 (needs RESEND_API_KEY + KIT_NOTIFY_FROM on the kit)
//   node tools/owner-route-check.mjs --link https://<kit>/d/<token>    phase 2, with the link from the email that arrived
//   node tools/owner-route-check.mjs --owner you@example.com --dry     show what phase 1 would do, change nothing
//
// Phase 1 turns the owner route on for the sample client with your test address, sends ONE test enquiry (named "Owner Route Check")
// and reads the feed to see that the kit picked the owner route, then puts the sample client back exactly as it was. The one email
// goes to the test owner address, never to a customer. Then open the inbox: the email "New enquiry: Owner Route Check, reply ready"
// carries a "Review and send" link; hand it to phase 2.
// The admin key comes from KIT_ADMIN_KEY or the Keychain (`jarvis-secret get KIT_ADMIN_KEY`). Remove the test enquiry afterwards with
// `node tools/sample-teardown.mjs --lead --go`.
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { approvePage, ownerRoute, report } from './owner-route-lib.mjs'

const argv = process.argv.slice(2)
const has = (n) => argv.includes(n)
const opt = (n, d) => (has(n) ? argv[argv.indexOf(n) + 1] : d)
const KIT = opt('--kit', 'https://automaton-kit-markus.netlify.app')
const CLIENT = opt('--client-id', 'harbor-line-heating-air-sample-b19fc3')
const OWNER = opt('--owner')
const LINK = opt('--link')
const SITE_NAME = opt('--site-name', 'Harbor Line')

if (!OWNER && !LINK) {
  console.error('give --owner <test address> (phase 1) or --link <approve link from the email> (phase 2); see the top of tools/owner-route-check.mjs')
  process.exit(2)
}
if (OWNER && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(OWNER)) {
  console.error(`"${OWNER}" is not an email address`)
  process.exit(2)
}
if (has('--dry')) {
  console.log(`dry run, nothing sent or changed.\nphase 1 would: read ${CLIENT} on ${KIT}; set notifyEmail=${OWNER}, followupTo=owner, features.followup=true; post one enquiry from its own site address; read the feed for the route; restore the record.`)
  process.exit(0)
}

let failed = 0
if (OWNER) {
  const adminKey = process.env.KIT_ADMIN_KEY ?? execFileSync(join(homedir(), 'jarvis/bin/jarvis-secret'), ['get', 'KIT_ADMIN_KEY']).toString().trim()
  const { checks, route } = await ownerRoute({ kit: KIT, adminKey, clientId: CLIENT, owner: OWNER })
  failed += report(checks)
  if (route === 'owner') console.log(`\nNow open ${OWNER}: expect "New enquiry: Owner Route Check, reply ready" from the sender you set. Copy its "Review and send" link and run:\n  node tools/owner-route-check.mjs --link <that link>`)
}
if (LINK) {
  const { checks } = await approvePage({ link: LINK, siteName: SITE_NAME })
  failed += report(checks)
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks pass')
process.exit(failed ? 1 : 0)
