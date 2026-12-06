#!/usr/bin/env node
/**
 * Draft the reminders for booked calls, to read and send yourself. Sends nothing.
 *
 *   KIT_URL=https://<kit> KIT_ADMIN_KEY=… node tools/reminders.mjs          # from the live feed
 *   node tools/reminders.mjs --file events.json                              # from a saved feed page
 *   options: --all (also calls not yet due), --now 2026-12-09T15:00:00Z, --out out/reminders.md
 *
 * Leads' details stay out of git: write output to out/, never into a tracked file.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { getSite } from '../lib/sites.mjs'
import { ownerZone, reminderItem, reminderState } from '../lib/reminders.mjs'

const args = process.argv.slice(2)
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const now = opt('--now') ? Date.parse(opt('--now')) : Date.now()
const tz = ownerZone()

async function events() {
  if (opt('--file')) return JSON.parse(readFileSync(opt('--file'), 'utf8')).events ?? []
  const { KIT_URL, KIT_ADMIN_KEY } = process.env
  if (!KIT_URL || !KIT_ADMIN_KEY) throw new Error('Set KIT_URL and KIT_ADMIN_KEY (or use --file).')
  const all = []
  let since = 0
  for (let page = 0; page < 50; page++) {
    const res = await fetch(`${KIT_URL.replace(/\/+$/, '')}/api/feed?since=${since}`, { headers: { authorization: `Bearer ${KIT_ADMIN_KEY}` } })
    if (!res.ok) throw new Error(`the kit answered ${res.status}`)
    const { events: es = [], cursor, more } = await res.json()
    all.push(...es)
    since = cursor
    if (!more) break
  }
  return all
}

const latest = new Map()
for (const e of await events()) if (e.type?.startsWith('booking') && e.record?.uid) latest.set(e.record.uid, { ...e.record, site: e.site })

const lines = []
for (const b of [...latest.values()].sort((a, c) => Date.parse(a.start) - Date.parse(c.start))) {
  const { state, at } = reminderState(b, now, tz)
  if (state === 'none' || (state === 'later' && !args.includes('--all'))) continue
  const item = reminderItem(b, getSite(b.site), { tz })
  const label = state === 'due' ? 'DUE NOW' : state === 'later' ? `due ${new Date(at).toLocaleString('en-US', { timeZone: tz })}` : 'too late (under 2 hours away)'
  lines.push(`## ${item.title}  [${label}]\n\n${item.instructions}\n`)
}
const out = lines.length ? lines.join('\n---\n\n') : 'No reminders due.\n'
if (opt('--out')) {
  mkdirSync(dirname(opt('--out')), { recursive: true })
  writeFileSync(opt('--out'), out)
  console.log(`Wrote ${opt('--out')}`)
} else console.log(out)
