/**
 * The luxury real estate lead engine, step by step, beside the trade-business one
 * (../../sites/engine). It reuses that engine's store, capped Places search, shortlist, batches
 * and outcomes; what is its own is the query, the score, the site read and the preview.
 *
 *   discover   search Google Places for each town (capped requests, logged cost)
 *   check      read each new business's home page: prices, listing links, video
 *   rescore    score everyone (price tier + active listings + weak marketing, with reasons)
 *   shortlist  keep the best 25 callable businesses
 *   previews   build a preview pitch page for each (demo material only)
 *   batch      open the next batch of 2–3 when the last one is finished
 *
 * Nothing here contacts anyone: no calls, texts or emails. Previews are written to the engine's
 * private folder under an unguessable name; sending one is Markus's own step.
 */
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { nextBatch, openBatch, recordOutcome, shortlist } from '../../sites/engine/lib/batch.mjs'
import { budget as makeBudget, searchText, toLead } from '../../sites/engine/lib/places.mjs'
import { open } from '../../sites/engine/lib/store.mjs'
import { build } from './lib/preview.mjs'
import { probe } from './lib/probe.mjs'
import { QUERIES, score } from './lib/score.mjs'
export { open, openBatch, recordOutcome }

const KEEP = ['stage', 'calls', 'outcome', 'batchId', 'site', 'score', 'preview', 'shortlistedAt', 'foundAt']

export async function discover(store, { key, areas, queries = QUERIES, maxRequests = 30, pages = 3, fetchImpl } = {}) {
  const budget = makeBudget({ maxRequests })
  let found = 0
  let added = 0
  const errors = []
  outer: for (const area of areas)
    for (const q of queries) {
      const query = `${q} in ${area}`
      try {
        const places = await searchText({ key, query, pages, budget, fetchImpl })
        for (const p of places) {
          const lead = { ...toLead(p, { trade: 'realestate', query, area }), id: `re_${p.id}`, kind: 'realestate' }
          if (!lead.state || !lead.name) continue
          found++
          const old = store.lead(lead.id)
          if (!old) added++
          store.putLead(old ? { ...lead, ...Object.fromEntries(KEEP.filter((k) => k in old).map((k) => [k, old[k]])) } : { ...lead, stage: 'found' })
        }
      } catch (e) {
        errors.push(`${query}: ${e.message}`)
        if (/request cap/.test(e.message)) break outer
      }
    }
  store.log({ type: 'discover', kind: 'realestate', areas, queries, found, added, requests: budget.used, usd: budget.usd, errors })
  store.save()
  return { found, added, requests: budget.used, usd: budget.usd, errors }
}

export async function check(store, { limit = 40, concurrency = 4, siteOpts = {} } = {}) {
  const todo = Object.values(store.leads()).filter((l) => !l.site).slice(0, limit)
  let i = 0
  const worker = async () => {
    while (i < todo.length) {
      const l = todo[i++]
      store.putLead({ id: l.id, site: await probe(l.website, siteOpts) })
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  store.save()
  return { checked: todo.length }
}

export function rescore(store, { area = '', dnc = [] } = {}) {
  const blocked = new Set([...store.dnc, ...dnc])
  let n = 0
  for (const l of Object.values(store.leads())) {
    if (['interested', 'callback', 'lost', 'dnc'].includes(l.stage)) continue
    store.putLead({ id: l.id, score: score(l, { area: area || l.area || '', dnc: blocked, contacted: store.contacted }) })
    n++
  }
  store.save()
  return { scored: n }
}

export function previews(store, { limit = 25, now = new Date(), sample = null } = {}) {
  const todo = Object.values(store.leads()).filter((l) => l.stage === 'shortlisted' && !l.preview).slice(0, limit)
  for (const l of todo) {
    const token = randomBytes(16).toString('hex')
    const outDir = join(store.dir, 'previews', token)
    const { hasSample } = build(l, { outDir, sample, now })
    store.putLead({ id: l.id, stage: 'preview_ready', preview: { token, dir: outDir, builtAt: now.toISOString(), hasSample } })
  }
  // Once the approved sample walkthrough exists, previews built without it get it.
  let upgraded = 0
  if (sample?.video && existsSync(sample.video))
    for (const l of Object.values(store.leads()).filter((x) => x.preview?.dir && !x.preview.hasSample && ['preview_ready', 'in_batch'].includes(x.stage))) {
      build(l, { outDir: l.preview.dir, sample, now })
      store.putLead({ id: l.id, preview: { ...l.preview, hasSample: true, builtAt: now.toISOString() } })
      upgraded++
    }
  store.save()
  return { built: todo.length, upgraded }
}

/** Every step in order. `discoverToo` runs the (paid) Places search; the rest is free. */
export async function run(store, cfg = {}) {
  const out = {}
  if (cfg.discoverToo) out.discover = await discover(store, cfg)
  out.check = await check(store, cfg)
  out.rescore = rescore(store, { area: (cfg.areas ?? []).join(' '), dnc: cfg.extraDnc })
  out.shortlist = shortlist(store, { size: cfg.shortlistSize ?? 25 }).length
  store.save()
  out.previews = previews(store, cfg)
  const spent = !Object.values(store.leads()).some((l) => ['found', 'shortlisted'].includes(l.stage) && l.score && !l.score.excluded)
  out.batch = nextBatch(store, { size: cfg.batchSize ?? 3, last: spent }) ?? openBatch(store)
  store.save()
  return out
}
