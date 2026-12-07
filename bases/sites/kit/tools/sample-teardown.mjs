#!/usr/bin/env node
// Takes the sample client (Harbor Line, fictional) back out of the live kit. Dry run unless --go.
//   node tools/sample-teardown.mjs                 show what is there (read-only)
//   node tools/sample-teardown.mjs --lead --go     delete the test lead(s) and their feed events
//   node tools/sample-teardown.mjs --client --go   delete the sample's client record on the kit
//   node tools/sample-teardown.mjs --site --go     delete the Netlify site automaton-sample-hvac (the address stops working)
// Flags combine. Only records for the sample client id are touched; nothing else in the stores is read for deletion.
// The admin key comes from KIT_ADMIN_KEY or the Keychain. Run from kit/ (its .netlify/state.json names the kit's Netlify site).
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'

const argv = process.argv.slice(2)
const has = (n) => argv.includes(n)
const opt = (n, d) => (has(n) ? argv[argv.indexOf(n) + 1] : d)
const KIT = opt('--kit', 'https://automaton-kit-markus.netlify.app')
const CLIENT = opt('--client-id', 'harbor-line-heating-air-sample-b19fc3')
const SAMPLE_SITE_ID = opt('--site-id', 'ca583bac-d044-49c2-9a14-e71b76bc65a0')
const GO = has('--go')
const env = { ...process.env, npm_config_cache: process.env.npm_config_cache ?? '/tmp/jarvis-npmcache' }
const netlify = (...a) => execFileSync('npx', ['netlify-cli', ...a], { env, cwd: new URL('..', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'pipe'] }).toString()
const adminKey = process.env.KIT_ADMIN_KEY ?? execFileSync(join(homedir(), 'jarvis/bin/jarvis-secret'), ['get', 'KIT_ADMIN_KEY']).toString().trim()

const res = await fetch(`${KIT}/api/feed?since=0`, { headers: { authorization: `Bearer ${adminKey}` } })
if (!res.ok) {
  console.error(`feed refused (${res.status})`)
  process.exit(1)
}
const { events } = await res.json()
const mine = events.filter((e) => e.site === CLIENT)
const others = events.length - mine.length
console.log(`feed: ${events.length} events, ${mine.length} for the sample, ${others} for others (left alone)`)
for (const e of mine) console.log(`  ${e.type} ${e.key} ${e.ref} name=${JSON.stringify(e.record?.name ?? '')}`)

const wants = { lead: has('--lead'), client: has('--client'), site: has('--site') }
if (!GO || !Object.values(wants).some(Boolean)) {
  console.log(GO ? 'nothing chosen: add --lead, --client or --site' : 'dry run: nothing deleted. Add --go with --lead, --client and/or --site.')
  process.exit(0)
}

if (wants.lead) {
  for (const e of mine.filter((x) => x.type === 'lead')) {
    if (!e.ref.startsWith(`${CLIENT}/`)) continue
    netlify('blobs:delete', 'leads', e.ref, '--force')
    netlify('blobs:delete', 'events', e.key, '--force')
    console.log(`deleted lead ${e.ref} and its event`)
  }
}
if (wants.client) {
  const rec = await fetch(`${KIT}/api/admin/clients?id=${CLIENT}`, { headers: { authorization: `Bearer ${adminKey}` } }).then((r) => (r.ok ? r.json() : null))
  if (rec?.token) netlify('blobs:delete', 'clients', `t/${rec.token}`, '--force')
  netlify('blobs:delete', 'clients', `c/${CLIENT}`, '--force')
  console.log(`deleted client record c/${CLIENT}${rec?.token ? ' and its token link' : ''}`)
}
if (wants.site) {
  netlify('sites:delete', SAMPLE_SITE_ID, '--force')
  console.log('deleted Netlify site automaton-sample-hvac')
}
