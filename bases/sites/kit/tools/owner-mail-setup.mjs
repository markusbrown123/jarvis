#!/usr/bin/env node
// Puts the owner-email settings on the kit's Netlify site from the Keychain, so the key never sits in a file or a command Markus types.
//   /Users/markus/jarvis/bin/jarvis-secret set RESEND_API_KEY     (Markus types the key, hidden)
//   node tools/owner-mail-setup.mjs --from "Automaton <leads@mail.automaton.llc>" [--copy-to markusbrown.automaton@gmail.com]        dry run
//   node tools/owner-mail-setup.mjs --from "..." [--copy-to ...] --go                                                              sets them
// The sender's domain must already be verified in Resend. Functions read the new values from the next deploy, so redeploy after --go
// (from kit/: netlify deploy --prod --no-build --dir=public --functions=netlify/functions), then run tools/owner-route-check.mjs.
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'

const argv = process.argv.slice(2)
const has = (n) => argv.includes(n)
const opt = (n) => (has(n) ? argv[argv.indexOf(n) + 1] : undefined)
const FROM = opt('--from')
const COPY = opt('--copy-to')
if (!FROM || !/^(?:[^<>@]+<)?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/.test(FROM)) {
  console.error('--from "Name <address@your-verified-domain>" is required')
  process.exit(2)
}
if (COPY && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(COPY)) {
  console.error('--copy-to must be one email address')
  process.exit(2)
}
let key
try {
  key = execFileSync(join(homedir(), 'jarvis/bin/jarvis-secret'), ['get', 'RESEND_API_KEY'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
} catch {}
if (!key?.startsWith('re_')) {
  console.error('no RESEND_API_KEY in the Keychain (or it does not start with re_): run  /Users/markus/jarvis/bin/jarvis-secret set RESEND_API_KEY')
  process.exit(1)
}
const vars = [['RESEND_API_KEY', key, true], ['KIT_NOTIFY_FROM', FROM, false], ...(COPY ? [['KIT_COPY_TO', COPY, false]] : [])]
console.log(`${has('--go') ? 'setting' : 'dry run, would set'} on the kit's Netlify site: ${vars.map(([k]) => k).join(', ')}`)
if (!has('--go')) process.exit(0)
const env = { ...process.env, npm_config_cache: process.env.npm_config_cache ?? '/tmp/jarvis-npmcache' }
const cwd = new URL('..', import.meta.url).pathname
for (const [k, v, secret] of vars) {
  execFileSync('npx', ['--yes', 'netlify-cli', 'env:set', k, v, '--scope', 'functions', ...(secret ? ['--secret'] : []), '--force'], { env, cwd, stdio: ['ignore', 'ignore', 'pipe'] })
  console.log(`set ${k}`)
}
console.log('now redeploy the kit, then: node tools/owner-route-check.mjs --owner <test address>')
