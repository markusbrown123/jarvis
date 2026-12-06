#!/usr/bin/env node
/**
 * Turn the lead engine's results (and, optionally, the older merged CSV) into a ranked
 * prospect list for Markus to contact himself. Reads files and fetches businesses' own
 * public home pages (only with --check); never calls Google, never contacts anyone.
 *
 *   node rank.mjs [--engine DIR] [--legacy FILE.csv] [--states NJ,PA,FL,TX] [--check N]
 *                 [--top N] [--out FILE] [--all-categories] [--ads FILE.csv]
 *
 * Method and the reasons behind each weight: PROSPECTS.md (same folder).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { open } from '../engine/lib/store.mjs'
import { CHAINS, TRADES } from '../engine/lib/score.mjs'
import { checkSite } from '../engine/lib/sitecheck.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const TOLL_FREE = new Set(['800', '833', '844', '855', '866', '877', '888'])
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// ---- CSV
export function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  const rows = []
  let row = [], f = '', q = false, start = true
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') (f += '"', i++)
        else q = false
      } else f += c
    } else if (c === '"' && start) (q = true, (start = false))
    else if (c === ',') (row.push(f), (f = ''), (start = true))
    else if (c === '\n') (row.push(f), rows.push(row), (row = []), (f = ''), (start = true))
    else if (c !== '\r') (f += c, (start = false))
  }
  if (f.length || row.length) (row.push(f), rows.push(row))
  const clean = rows.filter((r) => r.length > 1 || (r[0] ?? '').trim())
  const hdr = (clean[0] ?? []).map((h) => h.trim())
  return clean.slice(1).map((r) => Object.fromEntries(hdr.map((h, i) => [h, (r[i] ?? '').trim()])))
}
const esc = (v) => {
  v = v == null ? '' : String(v)
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

// ---- helpers
export const digits10 = (p) => {
  const d = String(p ?? '').replace(/\D/g, '')
  return d.length === 11 && d[0] === '1' ? d.slice(1) : d.length === 10 ? d : ''
}
const fmtPhone = (d) => `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`

const LEGACY_TRADES = [
  [/hvac|heating|air condition/i, 'hvac'],
  [/roof/i, 'roofing'],
  [/plumb/i, 'plumbing'],
  [/electric/i, 'electrical'],
  [/landscap|lawn/i, 'landscaping'],
  [/paving|asphalt|seal ?coat/i, 'paving'],
  [/remodel|general contractor|^contractors$/i, 'remodeling'],
  [/tree/i, 'tree'],
  [/concrete/i, 'concrete'],
  [/fenc/i, 'fencing'],
  [/garage door/i, 'garagedoor'],
  [/pest/i, 'pest'],
  [/painter|painting/i, 'painting'],
  [/pressure/i, 'pressure'],
  [/clean/i, 'cleaning'],
]
// The six trades Markus is selling to first (engine.config.json); the rest rank only with --all-categories.
export const TARGET = new Set(['hvac', 'roofing', 'plumbing', 'electrical', 'landscaping', 'paving'])

const GENERIC = /^(heating (&|and) (air conditioning|cooling)|heating|air conditioning|hvac( services)?|hvac services: heating & air conditioning|landscaping|landscaper|lawn care|plumbing|plumber|electrician|electric|electrical|roofing|roofer|paving|asphalt)$/i
const OWNER_RUN = /('s\b|’s\b|\b(and|&) sons?\b|\bbrothers?\b|\bfamily\b)/i

// ---- inputs → one shape
export function fromEngine(l) {
  const s = l.site?.status
  return {
    id: l.id,
    name: l.name,
    trade: l.trade,
    city: l.city,
    state: l.state,
    phone: digits10(l.phone),
    email: l.email ?? '',
    owner: l.owner ?? '',
    website: l.website ?? '',
    site: s ?? (l.website ? 'unchecked' : 'none'),
    siteNotes: l.site?.notes ?? [],
    reviews: l.reviews ?? 0,
    rating: l.rating ?? null,
    years: l.yearsInBusiness ?? null,
    ads: l.adsActive ?? null,
    mapsUrl: l.mapsUrl ?? '',
    closed: l.businessStatus && l.businessStatus !== 'OPERATIONAL',
    contacted: (l.calls ?? []).length > 0 || ['dnc', 'lost', 'won', 'interested', 'callback', 'closing'].includes(l.stage),
    source: 'engine (Google Places)',
    dataAge: l.foundAt?.slice(0, 10) ?? '',
    fakeRisk: 0,
  }
}

export function fromLegacy(o) {
  const cat = o.Category ?? ''
  const trade = LEGACY_TRADES.find(([re]) => re.test(cat))?.[1] ?? null
  const cityTok = (o.City ?? '').trim().split(/\s+/)
  const state = cityTok.length > 1 ? cityTok.at(-1).toUpperCase() : ''
  const website = o.Website ?? ''
  return {
    id: `legacy_${digits10(o.Phone)}`,
    name: o['Business Name'] ?? o.Name ?? '',
    trade,
    category: cat,
    city: cityTok.slice(0, -1).join(' ') || o.City,
    state,
    country: o.Country || 'US',
    phone: digits10(o['Normalized Phone'] || o.Phone),
    email: o.Email ?? '',
    owner: '',
    website,
    // Most legacy rows come from files with no website column at all: empty means "not checked", not "none".
    site: website ? 'unchecked' : 'unknown',
    siteNotes: [],
    reviews: Number(o.Reviews) || 0,
    rating: Number(o.Rating) || null,
    years: null,
    ads: null,
    mapsUrl: o['Google Maps'] ?? '',
    closed: false,
    contacted: false,
    source: `legacy CSV (${(o.Source ?? '').trim() || 'unknown'})`,
    dataAge: 'legacy, about Apr 2026',
    fakeRisk: Number(o['Fake Risk']) || 0,
  }
}

// ---- the formula (weights explained in PROSPECTS.md). Total 100.
export function scoreProspect(c, { dnc = new Set(), contacted = new Set(), states = null, allCategories = false } = {}) {
  const reasons = []
  const add = (pts, text) => (pts !== 0 && reasons.push({ pts, text }), pts)
  const out = (why) => ({ total: 0, excluded: why, reasons })

  if (c.closed) return out('listed as closed')
  if (!c.phone) return out('no usable phone number')
  if (TOLL_FREE.has(c.phone.slice(0, 3))) return out('toll-free number (no owner on it)')
  if (dnc.has(`+1${c.phone}`) || dnc.has(c.phone)) return out('on the Do-Not-Call list')
  if (c.contacted || contacted.has(`+1${c.phone}`) || contacted.has(c.phone)) return out('already contacted')
  if (CHAINS.test(c.name ?? '')) return out('a chain or franchise')
  if (c.fakeRisk >= 40) return out(`old scanner flagged fake risk ${c.fakeRisk}`)
  if (c.country && c.country !== 'US') return out('outside the US (state rules not checked)')
  if (states && !states.has(c.state)) return out(`outside ${[...states].join('/')}`)
  if (GENERIC.test((c.name ?? '').trim())) return out('generic listing name, not a brand')
  if (!c.trade) return out(`not a trade we sell to (${c.category ?? 'no category'})`)
  if (!allCategories && !TARGET.has(c.trade)) return out(`${c.trade} is not in the first six trades`)

  // 1. Need: how much a better site would change their phone (0-35)
  const n = c.siteNotes.length
  const need = { none: 35, social: 32, parked: 30, broken: 14, unknown: 14, unchecked: 8, ok: 3 }[c.site] ?? 8
  const weak = c.site === 'weak' ? Math.min(28, 12 + 5 * n) : null
  add(weak ?? need, {
    none: 'Google lists no website.',
    social: 'Only a Facebook/directory page, no site of their own.',
    parked: 'Their domain is parked or "coming soon".',
    broken: "Our check couldn't load their site (often just bot-blocking): open it yourself.",
    unknown: 'Website not checked yet (old data has no website field).',
    unchecked: 'Has a website; not checked yet.',
    ok: 'Already has a reasonable site.',
    weak: `Weak site: ${n} problems a customer would notice.`,
  }[c.site])

  // 2. Value: a real, established business that can pay (0-25)
  const r = c.reviews
  const rv = r >= 400 ? 8 : r >= 150 ? 15 : r >= 40 ? 19 : r >= 15 ? 15 : r >= 5 ? 9 : r >= 1 ? 4 : 0
  add(rv, r ? `${r} Google reviews${c.rating ? ` at ${c.rating}★` : ''}${r >= 400 ? ' (large: likely has marketing help already)' : ''}.` : 'No Google reviews: new or tiny.')
  if (c.rating != null && r >= 5) add(c.rating >= 4.5 ? 6 : c.rating >= 4 ? 3 : c.rating < 3.8 ? -8 : 0, c.rating >= 4 ? 'Well rated.' : 'Rated below 3.8★: a reputation problem a site will not fix.')

  // 3. Trade ticket (0-10)
  const t = TRADES[c.trade]
  add(t.ticket === 3 ? 10 : t.ticket === 2 ? 6 : 3, `${cap(t.label)} ${t.ticket === 3 ? 'jobs are high-ticket' : 'is steady work'}.`)

  // 4. Years in business (0-8); unknown is neutral, not a guess
  const y = c.years
  add(y == null ? 4 : y >= 3 ? 8 : y >= 1 ? 4 : 1, y == null ? '' : `${y} year${y === 1 ? '' : 's'} in business.`)

  // 5. Reachability (0-17)
  add(8, '')
  if (OWNER_RUN.test(c.name)) add(3, 'Name suggests an owner-run business.')
  if (c.owner) add(4, `Owner on record: ${c.owner}.`)
  if (c.email) add(2, 'Has an email address.')

  // Same name in 3+ places = a franchise, lead-gen brand or duplicate listing, not one owner to call
  if ((c.nameCount ?? 1) >= 3) add(-12, `Same name appears on ${c.nameCount} listings: maybe a network, not one owner.`)

  // 6. Ads (0-5): paying for clicks to a weak page
  if (c.ads === true && ['none', 'social', 'weak', 'broken', 'parked'].includes(c.site)) add(5, 'Runs ads but the page they land on is weak.')

  const total = Math.max(0, Math.min(100, Math.round(reasons.reduce((a, x) => a + x.pts, 0))))
  return { total, excluded: null, reasons }
}

const tier = (s) => (s >= 70 ? 'A' : s >= 55 ? 'B' : 'C')

function verifyFirst(c) {
  const v = []
  if (c.site === 'unknown') v.push('search "<name> <city>" to see if they have a site')
  if (c.site === 'none') v.push('confirm no site and not just Facebook')
  if (c.site === 'unchecked') v.push('open their site')
  if (c.site === 'broken') v.push('our checker could not load the site: open it (7 of 12 sampled sites it called broken were up)')
  if (/legacy/.test(c.dataAge)) v.push('listing is months old: confirm still open')
  if (!c.owner) v.push('ask for the owner by name')
  return v.join('; ')
}

const COLS = ['rank', 'score', 'tier', 'name', 'trade', 'city', 'state', 'phone', 'email', 'owner', 'website', 'site_status', 'reviews', 'rating', 'years', 'ads', 'why', 'verify_first', 'maps_url', 'source', 'data_age']

export function rankAll(cands, opts) {
  const seen = new Set()
  const nameCount = new Map()
  const norm = (n) => String(n ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  for (const c of cands) nameCount.set(norm(c.name), (nameCount.get(norm(c.name)) ?? 0) + 1)
  for (const c of cands) c.nameCount = nameCount.get(norm(c.name))
  const scored = []
  const excluded = {}
  for (const c of cands) {
    if (c.phone && seen.has(c.phone)) continue
    if (c.phone) seen.add(c.phone)
    const s = scoreProspect(c, opts)
    if (s.excluded) {
      excluded[s.excluded.replace(/\d+/g, 'N')] = (excluded[s.excluded.replace(/\d+/g, 'N')] ?? 0) + 1
      continue
    }
    scored.push({ c, s })
  }
  const sorter = (a, b) => b.s.total - a.s.total || b.c.reviews - a.c.reviews
  scored.sort(sorter)
  return { scored, excluded, sorter }
}

export const rowOf = ({ c, s }, rank) =>
  [
    rank, s.total, tier(s.total), c.name, c.trade, c.city, c.state, c.phone ? fmtPhone(c.phone) : '', c.email, c.owner, c.website, c.site,
    c.reviews, c.rating ?? '', c.years ?? '', c.ads ?? '',
    s.reasons.filter((x) => x.pts > 0 && x.text).sort((a, b) => b.pts - a.pts).slice(0, 3).map((x) => x.text).join(' '),
    verifyFirst(c), c.mapsUrl, c.source, c.dataAge,
  ].map(esc).join(',')

// ---- CLI
function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  return i < 0 ? fallback : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] == null ? true : process.argv[i + 1]
}

async function main() {
  const engineDir = arg('engine', process.env.ENGINE_DIR ?? join(homedir(), '.jarvis', 'leads'))
  const legacy = arg('legacy', null)
  const out = arg('out', join(HERE, 'ranked.csv'))
  const states = arg('states', null) ? new Set(String(arg('states')).toUpperCase().split(',')) : null
  const checkN = Number(arg('check', 0)) || 0
  const topN = Number(arg('top', 500))
  const allCategories = arg('all-categories', false) === true

  const store = open(engineDir)
  const cands = Object.values(store.leads()).map(fromEngine)
  const engineCount = cands.length
  if (legacy) {
    if (!existsSync(legacy)) throw new Error(`no such file: ${legacy}`)
    cands.push(...parseCSV(readFileSync(legacy, 'utf8')).map(fromLegacy))
  }
  const adsFile = arg('ads', null)
  if (adsFile) {
    // CSV of phone,ads_active (yes/no), filled in by hand from the Meta Ad Library / Google Ads Transparency Center.
    const m = new Map(parseCSV(readFileSync(adsFile, 'utf8')).map((r) => [digits10(r.phone), /^(y|true|1)/i.test(r.ads_active)]))
    for (const c of cands) if (m.has(c.phone)) c.ads = m.get(c.phone)
  }
  const opts = { dnc: store.dnc, contacted: store.contacted, states, allCategories }

  let { scored, excluded, sorter } = rankAll(cands, opts)

  if (checkN) {
    // Free: one public home-page fetch per business, only for the best candidates that have a website.
    const todo = scored.filter(({ c }) => c.site === 'unchecked').slice(0, checkN)
    let i = 0
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (i < todo.length) {
        const { c } = todo[i++]
        const r = await checkSite(c.website)
        c.site = r.status
        c.siteNotes = r.notes ?? []
      }
    }))
    for (const x of scored) x.s = scoreProspect(x.c, opts)
    scored.sort(sorter)
  }

  const top = scored.slice(0, topN)
  writeFileSync(out, `${COLS.join(',')}\n${top.map((x, i) => rowOf(x, i + 1)).join('\n')}\n`)
  const tiers = { A: 0, B: 0, C: 0 }
  for (const x of scored) tiers[tier(x.s.total)]++
  console.log(`Read ${engineCount} engine leads${legacy ? ` + ${cands.length - engineCount} legacy rows` : ''}. Ranked ${scored.length}; wrote top ${top.length} to ${out}`)
  console.log(`Tiers: A ${tiers.A}, B ${tiers.B}, C ${tiers.C}`)
  console.log('Left out:', Object.entries(excluded).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join('; ') || 'none')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => (console.error(e.message), process.exit(1)))
