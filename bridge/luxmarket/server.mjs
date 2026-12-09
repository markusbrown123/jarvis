#!/usr/bin/env node
/**
 * Local station server: node bridge/luxmarket/server.mjs  →  http://127.0.0.1:8796/
 * Binds to 127.0.0.1 only. Serves the station page and walkthrough, reads the local store, and takes:
 * - /capture and /capture/detail from a JamesEdition page open in the browser (CORS allows only that
 *   origin), so a human-paced browser read lands in the same resumable store as the HTTP collector;
 * - /api/match for a buyer brief, and /api/inquiry for a LOCAL TEST inquiry, which is stored here and
 *   never transmitted. Nothing in this server sends email, calls, posts or pays.
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ingest } from './collect.mjs'
import { coverage, miamiWorkbook } from './coverage.mjs'
import { introDraft, match } from './match.mjs'
import * as S from './store.mjs'
import { inSaved, SAVED, SOURCE } from './views.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const STATIC = join(HERE, 'station')
const ALLOWED_ORIGIN = 'https://www.jamesedition.com'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }

const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return d } }
const body = (req) => new Promise((res, rej) => {
  let b = ''
  req.on('data', (c) => { b += c; if (b.length > 4e6) { rej(new Error('too large')); req.destroy() } })
  req.on('end', () => { try { res(b ? JSON.parse(b) : {}) } catch (e) { rej(e) } })
})
// without the buyer's consent, contact details typed into free text are not kept either
const redact = (t) => (t == null ? null : String(t).replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email withheld]').replace(/\+?\d[\d\s().-]{7,}\d/g, '[phone withheld]'))

export function listings(db, { view = 'global', q = '', cat = '', txn = '', limit = 400 } = {}) {
  const rows = db.prepare('SELECT * FROM listings').all()
  const qq = q.toLowerCase()
  return rows
    .filter((r) => inSaved(view, r))
    .filter((r) => !cat || r.category === cat)
    .filter((r) => !txn || r.txn === txn)
    .filter((r) => !qq || `${r.title} ${r.city} ${r.country} ${r.brand} ${r.model} ${r.seller_name}`.toLowerCase().includes(qq))
    .slice(0, limit)
    .map((r) => ({ ...r, gallery: r.gallery ? JSON.parse(r.gallery) : null, detail: r.detail ? JSON.parse(r.detail) : null, conflicts: r.conflicts ? JSON.parse(r.conflicts) : null }))
}

export function addInquiry(db, p) {
  // operator status is only what the seller says about itself until someone verifies it
  const kinds = { showing: 'selling broker', stay: 'host / rental manager', charter: 'charter operator (self-described, not verified)', purchase: 'selling broker' }
  if (!kinds[p.kind]) return { error: 'kind must be showing, stay, charter or purchase' }
  const l = db.prepare('SELECT title, seller_name, txn, category FROM listings WHERE source=? AND listing_id=?').get(SOURCE, String(p.listing_id ?? ''))
  if (!l) return { error: 'unknown listing' }
  if (p.kind === 'charter' && l.txn !== 'charter') return { error: l.txn === 'sale' ? 'this listing is for sale; a charter inquiry needs an operator, not the selling broker' : `this listing is marked ${l.txn}, with no charter-operator evidence recorded` }
  const consent = p.consent === true
  const personal = consent ? { name: p.name ?? null, email: p.email ?? null, phone: p.phone ?? null } : {}
  const payload = { listing_title: l.title, route_to: `${kinds[p.kind]}: ${l.seller_name ?? 'seller'}`, unit: p.unit ?? null, dates: p.dates ?? null, duration: p.duration ?? null, party: p.party ?? null, note: consent ? p.note ?? null : redact(p.note), ...personal }
  const r = db.prepare('INSERT INTO inquiries (kind, created_at, listing, payload, consent, status, test) VALUES (?,?,?,?,?,?,1)')
    .run(p.kind, new Date().toISOString(), String(p.listing_id), JSON.stringify(payload), consent ? 1 : 0, 'held locally — test, not sent')
  return { id: Number(r.lastInsertRowid), status: 'held locally — test, not sent', payload }
}

export function makeServer() {
  const db = S.open()
  return createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1')
    // DNS rebinding: only answer requests addressed to this machine by name
    const host = String(req.headers.host ?? '').replace(/:\d+$/, '')
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) { res.writeHead(403); return res.end('host') }
    const send = (code, data, type = 'application/json', extra = {}) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', ...extra }); res.end(type === 'application/json' ? JSON.stringify(data) : data) }
    try {
      // writes to the local API come only from this station's own pages, as JSON
      if (req.method === 'POST' && u.pathname.startsWith('/api/')) {
        const o = req.headers.origin
        if (o && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o)) return send(403, { error: 'origin' })
        if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return send(415, { error: 'JSON only' })
      }
      if (u.pathname.startsWith('/capture')) {
        const cors = { 'access-control-allow-origin': ALLOWED_ORIGIN, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-allow-private-network': 'true' }
        if (req.headers.origin && req.headers.origin !== ALLOWED_ORIGIN) return send(403, { error: 'origin' })
        if (req.method === 'OPTIONS') return send(204, '', 'text/plain', cors)
        if (req.method !== 'POST') return send(405, { error: 'POST only' })
        const b = await body(req)
        if (u.pathname === '/capture') return send(200, ingest(b), 'application/json', cors)
        if (u.pathname === '/capture/detail') {
          const r = { source: SOURCE, listing_id: String(b.listing_id), url: b.url, title: b.title ?? null, gallery: b.gallery ?? null, detail: b.detail ?? null, seller_name: b.seller?.name ?? null, photos: b.gallery?.length ?? null, checked_at: new Date().toISOString() }
          const st = S.upsertListing(db, r)
          if (b.seller?.office_id) S.upsertSeller(db, { source: SOURCE, ...b.seller })
          return send(200, { stored: st }, 'application/json', cors)
        }
      }
      if (u.pathname === '/api/state') {
        const counts = Object.fromEntries(Object.keys(SAVED).map((k) => [k, listings(db, { view: k, limit: 1e6 }).length]))
        return send(200, { coverage: coverage(db), miami: miamiWorkbook(), checkpoint: S.readCheckpoint(), flags: S.flags(db), saved: Object.fromEntries(Object.entries(SAVED).map(([k, s]) => [k, { label: s.label, count: counts[k] }])) })
      }
      if (u.pathname === '/api/listings') return send(200, listings(db, Object.fromEntries(u.searchParams)))
      if (u.pathname === '/api/queues') return send(200, readJson(join(S.dir(), 'queues.json'), { generated: null, sellers: [], watchlist: [] }))
      if (u.pathname === '/api/briefs') {
        const d = join(S.dir(), 'briefs')
        return send(200, existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => readJson(join(d, f), null)).filter(Boolean) : [])
      }
      if (u.pathname === '/api/drafts') {
        const d = join(S.dir(), 'drafts')
        return send(200, existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.md')).map((f) => ({ name: f, text: readFileSync(join(d, f), 'utf8') })) : [])
      }
      if (u.pathname === '/api/introductions') {
        const rows = db.prepare('SELECT * FROM introductions ORDER BY id DESC').all()
        // a fee is quotable only with a written referral arrangement and a confirmed responsible broker
        return send(200, rows.map((r) => ({ ...r, fee_quotable: !!(r.referral_arrangement && r.responsible_broker) })))
      }
      if (u.pathname === '/api/offer') return send(200, readJson(join(S.dir(), 'offer.json'), null))
      if (u.pathname === '/api/match' && req.method === 'POST') {
        const b = await body(req)
        const m = match(listings(db, { limit: 1e6 }), String(b.text ?? ''))
        if (m.matches[0]) m.intro = introDraft(m.matches[0], m.req, b.buyer ?? {})
        return send(200, m)
      }
      if (u.pathname === '/api/inquiry' && req.method === 'POST') { const r = addInquiry(db, await body(req)); return send(r.error ? 400 : 200, r) }
      if (u.pathname === '/api/inquiries') return send(200, db.prepare('SELECT * FROM inquiries ORDER BY id DESC').all())
      // static: station page and walkthrough
      const p = normalize(decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)).replace(/^(\.\.[/\\])+/, '')
      // walkthroughs are built from collected listings, so they live with the data in ~/.jarvis, not in git
      const wt = p.startsWith('/walkthrough/')
      const root = wt ? join(S.dir(), 'walkthrough') : STATIC
      const f = join(root, (wt ? p.slice('/walkthrough'.length) : p) + (p.endsWith('/') ? 'index.html' : ''))
      if (!f.startsWith(root + '/') || !existsSync(f) || !realpathSync(f).startsWith(realpathSync(root) + '/')) return send(404, 'not found', 'text/plain')
      return send(200, readFileSync(f), TYPES[extname(f)] ?? 'application/octet-stream')
    } catch (e) {
      return send(500, { error: String(e.message ?? e) })
    }
  })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = +(process.env.LUXMARKET_PORT ?? 8796)
  makeServer().listen(port, '127.0.0.1', () => console.log(`luxury-market station: http://127.0.0.1:${port}/`))
}
