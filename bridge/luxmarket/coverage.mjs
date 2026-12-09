/** Coverage by category, from the pages and listings actually stored. Unknowns stay explicit. */
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { readCheckpoint } from './store.mjs'
import { VIEWS } from './views.mjs'

export const CATEGORIES = [
  ['real_estate', 'Real estate', 'Real Estate'], ['vacation_rentals', 'Vacation rentals (stays)', 'Vacation rental'],
  ['cars', 'Cars', 'Car'], ['motorcycles', 'Motorcycles', 'Motorcycle'], ['yachts', 'Yachts for sale', 'Yacht'],
  ['yacht_rentals', 'Yacht rentals / charters', 'Yacht'], ['jets', 'Jets', 'Jet'], ['helicopters', 'Helicopters', 'Helicopter'],
  ['watches', 'Watches', 'Watch'], ['jewelry', 'Jewelry', 'Jewelry'], ['collectibles', 'Collectibles (Extraordinaire)', 'Extraordinaire'],
]

export function coverage(db) {
  const cp = readCheckpoint()
  const rows = []
  for (const [key, label] of CATEGORIES) {
    const views = VIEWS.filter((v) => v.category === key).map((v) => v.key)
    const ph = views.map(() => '?').join(',')
    const global = VIEWS.find((v) => v.category === key && !v.region)
    const gpages = db.prepare('SELECT * FROM pages WHERE view=? ORDER BY page').all(global?.key ?? '')
    const pub = gpages.filter((p) => p.published_total != null).at(-1)
    const published = pub?.published_total ?? null
    const lowerBound = !!pub?.status?.startsWith('heading')
    const pages = views.length ? db.prepare(`SELECT * FROM pages WHERE view IN (${ph})`).all(...views) : []
    const okPages = pages.filter((p) => p.status === 'ok' || p.status.startsWith('partial'))
    const ids = new Set()
    const sellers = new Set()
    for (const l of db.prepare('SELECT listing_id, office_id, views FROM listings').all()) {
      const vs = JSON.parse(l.views ?? '[]')
      if (vs.some((x) => views.includes(x))) { ids.add(l.listing_id); if (l.office_id) sellers.add(l.office_id) }
    }
    const last = okPages.sort((a, b) => (a.checked_at < b.checked_at ? 1 : -1))[0]
    const blocked = pages.filter((p) => p.status === 'bot-challenge' || /^http-/.test(p.status)).length
    const unknown = []
    const regionTotals = VIEWS.filter((v) => v.category === key && v.region).map((v) => ({ view: v.label, total: db.prepare('SELECT published_total FROM pages WHERE view=? AND published_total IS NOT NULL ORDER BY page LIMIT 1').get(v.key)?.published_total ?? null })).filter((r) => r.total != null)
    if (published == null) unknown.push('global published total not shown on the pages read')
    else if (lowerBound) unknown.push(`global total is only stated as “${published.toLocaleString('en-US')}+” in the page heading`)
    else if (ids.size < published) unknown.push(`${(published - ids.size).toLocaleString('en-US')} published listings not read (needs more pages or a feed)`)
    if (!okPages.length) unknown.push('no page read yet')
    unknown.push('seller phone and website: only from the seller’s own site, not the marketplace')
    rows.push({
      key, label, published_total: published, published_lower_bound: lowerBound, region_totals: regionTotals, unique_listings: ids.size, pages_checked: okPages.length, pages_partial: okPages.filter((p) => p.status.startsWith('partial')).length, pages_blocked: blocked,
      sellers: sellers.size, last_page: last ? `${last.view} p${last.page} · ${last.checked_at.slice(0, 16).replace('T', ' ')} UTC (${last.via})` : null,
      unknown,
    })
  }
  return { rows, source: cp.sources ?? {}, checked_at: new Date().toISOString() }
}

/** The existing Miami research workbook (outreach pilot), counted separately and read-only. */
export function miamiWorkbook() {
  const f = join(process.env.JARVIS_DATA_DIR ?? join(homedir(), '.jarvis'), 'outreach', 'pilot', 'outreach.sqlite3')
  if (!existsSync(f)) return { available: false }
  const db = new DatabaseSync(f, { readOnly: true })
  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((t) => t.name)
    const t = tables.includes('leads') ? 'leads' : tables.includes('prospects') ? 'prospects' : null
    const cols = t ? db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name) : []
    const nameCol = ['business', 'name', 'company'].find((c) => cols.includes(c))
    const segCol = ['segment', 'category'].find((c) => cols.includes(c))
    const rows = t ? db.prepare(`SELECT ${nameCol ?? 'rowid'} AS name${segCol ? `, ${segCol} AS segment` : ''} FROM ${t}`).all() : []
    const bySeg = {}
    for (const r of rows) bySeg[r.segment ?? 'unknown'] = (bySeg[r.segment ?? 'unknown'] ?? 0) + 1
    return { available: true, file: f, table: t, total: rows.length, by_segment: bySeg, names: rows.map((r) => r.name) }
  } finally { db.close() }
}
