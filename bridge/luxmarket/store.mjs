/**
 * Luxury-market station: the local record. One SQLite file under ~/.jarvis/luxmarket (LUXMARKET_DIR),
 * never in git. Listings are keyed by (source, listing_id), so a page read twice updates the same row
 * instead of adding one. Each broker's offer stays its own row; offers that look like the same asset
 * share an asset fingerprint so the station can show them side by side without merging them.
 * A changed price or location is kept as history and flagged as a conflict for confirmation.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const dir = () => process.env.LUXMARKET_DIR ?? join(process.env.JARVIS_DATA_DIR ?? join(homedir(), '.jarvis'), 'luxmarket')
export const STALE_DAYS = 30

const SCHEMA = `
CREATE TABLE IF NOT EXISTS listings (
  source TEXT NOT NULL, listing_id TEXT NOT NULL, url TEXT, title TEXT,
  category TEXT, txn TEXT, txn_evidence TEXT, brand TEXT, model TEXT, year INTEGER,
  city TEXT, subdivision TEXT, country TEXT, country_code TEXT, lat REAL, lng REAL,
  price REAL, currency TEXT, price_usd REAL, price_on_request INTEGER DEFAULT 0, rate_unit TEXT,
  office_id TEXT, agent_id TEXT, seller_name TEXT, seller_website TEXT,
  photos INTEGER, has_video INTEGER DEFAULT 0, gallery TEXT, media_coverage TEXT,
  rights_status TEXT DEFAULT 'not granted', fingerprint TEXT, views TEXT,
  first_seen TEXT, last_checked TEXT, conflicts TEXT, detail TEXT,
  PRIMARY KEY (source, listing_id));
CREATE TABLE IF NOT EXISTS history (source TEXT, listing_id TEXT, at TEXT, field TEXT, old TEXT, new TEXT);
CREATE TABLE IF NOT EXISTS sellers (
  source TEXT NOT NULL, office_id TEXT NOT NULL, name TEXT, website TEXT, contact_page TEXT, phone_public TEXT,
  phone_source TEXT, kind TEXT, city TEXT, country TEXT, last_checked TEXT, note TEXT,
  PRIMARY KEY (source, office_id));
CREATE TABLE IF NOT EXISTS pages (
  view TEXT NOT NULL, page INTEGER NOT NULL, url TEXT, status TEXT, cards INTEGER, new_cards INTEGER,
  published_total INTEGER, via TEXT, checked_at TEXT, PRIMARY KEY (view, page));
CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, created_at TEXT, listing TEXT, payload TEXT,
  consent INTEGER DEFAULT 0, status TEXT, test INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS introductions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT, listing TEXT, seller TEXT, buyer_consent INTEGER DEFAULT 0,
  qualified INTEGER DEFAULT 0, referral_arrangement TEXT, responsible_broker TEXT, fee_quotable INTEGER DEFAULT 0, note TEXT);
`

export function open(file = join(dir(), 'station.sqlite3')) {
  mkdirSync(dir(), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode=WAL;')
  db.exec(SCHEMA)
  return db
}

const now = () => new Date().toISOString()

/** Same asset across brokers: category + brand + model + year + rounded position (about 1 km). */
export function fingerprint(r) {
  const pos = r.lat != null && r.lng != null ? `${(+r.lat).toFixed(2)},${(+r.lng).toFixed(2)}` : (r.city ?? '').toLowerCase()
  const name = (r.category === 'Yacht' ? (r.vessel ?? r.title ?? '') : `${r.brand ?? ''} ${r.model ?? ''}`).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  return [r.category, name, r.year ?? '', pos].join('|')
}

const WATCHED = ['price', 'currency', 'price_on_request', 'city', 'rate_unit', 'office_id']

/** Insert or update one listing. Returns 'new' | 'updated' | 'same'. */
// history row and listing row are written together, so a crash cannot leave a history entry to repeat on resume
export function upsertListing(db, r, view) {
  db.exec('BEGIN')
  try { const out = upsertListingTx(db, r, view); db.exec('COMMIT'); return out } catch (e) { db.exec('ROLLBACK'); throw e }
}
function upsertListingTx(db, r, view) {
  const at = r.checked_at ?? now()
  const old = db.prepare('SELECT * FROM listings WHERE source=? AND listing_id=?').get(r.source, String(r.listing_id))
  const views = new Set(old?.views ? JSON.parse(old.views) : [])
  if (view) views.add(view)
  const row = {
    ...r, listing_id: String(r.listing_id), views: JSON.stringify([...views]),
    fingerprint: fingerprint({ ...old, ...Object.fromEntries(Object.entries(r).filter(([, x]) => x != null)) }),
    gallery: r.gallery ? JSON.stringify(r.gallery) : old?.gallery ?? null,
    detail: r.detail ? JSON.stringify(r.detail) : old?.detail ?? null,
    // a capture that does not mention these keeps what was stored
    price_on_request: r.price_on_request == null ? old?.price_on_request ?? 0 : r.price_on_request ? 1 : 0,
    has_video: r.has_video == null ? old?.has_video ?? 0 : r.has_video ? 1 : 0,
    last_checked: at, first_seen: old?.first_seen ?? at,
  }
  if (!old) {
    const cols = ['source', 'listing_id', 'url', 'title', 'category', 'txn', 'txn_evidence', 'brand', 'model', 'year', 'city', 'subdivision', 'country', 'country_code', 'lat', 'lng', 'price', 'currency', 'price_usd', 'price_on_request', 'rate_unit', 'office_id', 'agent_id', 'seller_name', 'seller_website', 'photos', 'has_video', 'gallery', 'media_coverage', 'rights_status', 'fingerprint', 'views', 'first_seen', 'last_checked', 'conflicts', 'detail']
    db.prepare(`INSERT INTO listings (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => row[c] ?? (c === 'rights_status' ? 'not granted' : null)))
    return 'new'
  }
  const conflicts = old.conflicts ? JSON.parse(old.conflicts) : []
  let changed = false
  for (const f of WATCHED) {
    const a = old[f] == null ? null : String(old[f])
    const b = row[f] == null ? null : String(row[f])
    if (b != null && a !== b) {
      db.prepare('INSERT INTO history VALUES (?,?,?,?,?,?)').run(r.source, row.listing_id, at, f, a, b)
      if (a != null) conflicts.push({ field: f, was: a, now: b, at, confirm: true })
      changed = true
    }
  }
  const keep = (f) => row[f] ?? old[f] ?? null
  db.prepare(`UPDATE listings SET url=?, title=?, category=?, txn=?, txn_evidence=?, brand=?, model=?, year=?, city=?, subdivision=?, country=?, country_code=?, lat=?, lng=?,
      price=?, currency=?, price_usd=?, price_on_request=?, rate_unit=?, office_id=?, agent_id=?, seller_name=?, seller_website=?, photos=?, has_video=?, gallery=?,
      media_coverage=?, fingerprint=?, views=?, last_checked=?, conflicts=?, detail=? WHERE source=? AND listing_id=?`)
    .run(keep('url'), keep('title'), keep('category'), keep('txn'), keep('txn_evidence'), keep('brand'), keep('model'), keep('year'), keep('city'), keep('subdivision'), keep('country'), keep('country_code'), keep('lat'), keep('lng'),
      row.price ?? (row.price_on_request ? null : old.price), keep('currency'), row.price_usd ?? (row.price_on_request ? null : old.price_usd), row.price_on_request, keep('rate_unit'), keep('office_id'), keep('agent_id'), keep('seller_name'), keep('seller_website'), keep('photos'), row.has_video || old.has_video ? 1 : 0, row.gallery,
      keep('media_coverage'), row.fingerprint, row.views, at, conflicts.length ? JSON.stringify(conflicts) : null, row.detail, r.source, row.listing_id)
  return changed ? 'updated' : 'same'
}

export function upsertSeller(db, s) {
  const old = db.prepare('SELECT * FROM sellers WHERE source=? AND office_id=?').get(s.source, String(s.office_id))
  const m = { ...old, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v != null && v !== '')), office_id: String(s.office_id), last_checked: s.last_checked ?? now() }
  db.prepare(`INSERT OR REPLACE INTO sellers (source, office_id, name, website, contact_page, phone_public, phone_source, kind, city, country, last_checked, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(m.source, m.office_id, m.name ?? null, m.website ?? null, m.contact_page ?? null, m.phone_public ?? null, m.phone_source ?? null, m.kind ?? null, m.city ?? null, m.country ?? null, m.last_checked, m.note ?? null)
}

export function recordPage(db, p) {
  // a re-read of the same page keeps the count of listings it first added
  const prev = db.prepare('SELECT new_cards FROM pages WHERE view=? AND page=?').get(p.view, p.page)
  p = { ...p, new_cards: Math.max(p.new_cards ?? 0, prev?.new_cards ?? 0) }
  db.prepare(`INSERT OR REPLACE INTO pages (view, page, url, status, cards, new_cards, published_total, via, checked_at) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(p.view, p.page, p.url ?? null, p.status, p.cards ?? 0, p.new_cards ?? 0, p.published_total ?? null, p.via ?? null, p.checked_at ?? now())
}

/** Listings not checked for STALE_DAYS, or with an open conflict, need confirmation. */
export function flags(db, today = new Date()) {
  const cut = new Date(today.getTime() - STALE_DAYS * 864e5).toISOString()
  return {
    stale: db.prepare('SELECT source, listing_id, title, last_checked FROM listings WHERE last_checked < ?').all(cut),
    conflicts: db.prepare('SELECT source, listing_id, title, conflicts FROM listings WHERE conflicts IS NOT NULL').all().map((r) => ({ ...r, conflicts: JSON.parse(r.conflicts) })),
  }
}

// ---- checkpoint: one small JSON file, written atomically
export const checkpointFile = () => join(dir(), 'checkpoint.json')
// pause is its own file, so a collector saving the checkpoint can never overwrite a pause written meanwhile
const pauseFile = () => join(dir(), 'PAUSED')
export function setPaused(p) {
  mkdirSync(dir(), { recursive: true })
  if (p) writeFileSync(pauseFile(), new Date().toISOString())
  else rmSync(pauseFile(), { force: true })
}
export function readCheckpoint() {
  let cp
  try { cp = JSON.parse(readFileSync(checkpointFile(), 'utf8')) } catch { cp = { views: {}, sources: {} } }
  return { ...cp, paused: existsSync(pauseFile()) }
}
export function writeCheckpoint(cp) {
  mkdirSync(dir(), { recursive: true })
  const tmp = checkpointFile() + '.tmp'
  const { paused, ...rest } = cp
  writeFileSync(tmp, JSON.stringify({ ...rest, saved_at: now() }, null, 2))
  renameSync(tmp, checkpointFile())
}
export const exists = () => existsSync(join(dir(), 'station.sqlite3'))
