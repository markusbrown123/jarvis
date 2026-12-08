#!/usr/bin/env node
// Local service for the two sample sites: serves docs/website and the API the
// forms, the customer status page and each business's staff queue use.
// Listens on 127.0.0.1 only. Sends nothing anywhere.
//
//   node service/server.mjs            # http://127.0.0.1:8787
//   PORT=0 SERVICE_DATA=/tmp/x.json node service/server.mjs   # a throwaway store (tests)
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { extname, join, normalize, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUSINESSES } from './businesses.mjs'
import { openSlots, createRequest, staffAction, customerView, queue } from './core.mjs'
import { openStore } from './store.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DATA = process.env.SERVICE_DATA || join(ROOT, '.data/service.json')
const { state, save } = openStore(DATA)
const now = () => Number(process.env.SERVICE_NOW) || Date.now()
// Test hook: SERVICE_NO_SLOTS=tallpine shows that business with no open times (the empty-schedule screen)
const noSlots = (biz) => (process.env.SERVICE_NO_SLOTS || '').split(',').includes(biz)

// Staff keys: one per business, from STAFF_KEY_<BIZ> or made once and kept next to the data.
const keyFile = join(dirname(DATA), 'staff-keys.json')
const keys = existsSync(keyFile) ? JSON.parse(readFileSync(keyFile, 'utf8')) : {}
for (const id of Object.keys(BUSINESSES)) keys[id] = process.env[`STAFF_KEY_${id.toUpperCase()}`] || keys[id] || randomBytes(18).toString('base64url')
writeFileSync(keyFile, JSON.stringify(keys, null, 1), { mode: 0o600 })
const same = (a, b) => typeof a === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.avif': 'image/avif' }
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)) }
// Reads the whole body even when it is too big, so the client always gets an answer
const readBody = (req) => new Promise((ok, bad) => {
  let s = '', big = false
  req.on('data', (c) => { if (big) return; s += c; if (s.length > 10_000) { big = true; s = '' } })
  req.on('end', () => { if (big) return bad(new Error('too large')); try { ok(JSON.parse(s || '{}')) } catch { bad(new Error('bad json')) } })
  req.on('error', bad)
})

async function api(req, res, url) {
  const biz = url.searchParams.get('biz')
  if (url.pathname === '/api/health') return json(res, 200, { ok: true })
  if (url.pathname === '/api/slots' && req.method === 'GET') {
    if (!BUSINESSES[biz]) return json(res, 404, { error: 'Unknown business.' })
    return json(res, 200, { slots: noSlots(biz) ? [] : openSlots(state, biz, now()) })
  }
  if (url.pathname === '/api/requests' && req.method === 'POST') {
    const body = await readBody(req)
    if (!BUSINESSES[body.biz]) return json(res, 404, { error: 'Unknown business.' })
    const out = createRequest(state, body.biz, body, now())
    if (out.status === 201) save()
    return json(res, out.status, out.body)
  }
  if (url.pathname === '/api/status' && req.method === 'GET') {
    const t = req.headers['x-request-token']
    const r = t && state.requests.find((x) => same(t, x.token))
    return r ? json(res, 200, customerView(r)) : json(res, 404, { error: 'We could not find that request.' })
  }
  if (url.pathname.startsWith('/api/staff/')) {
    if (!BUSINESSES[biz] || !same(req.headers['x-staff-key'], keys[biz])) return json(res, 403, { error: 'Staff key not valid for this business.' })
    if (url.pathname === '/api/staff/queue' && req.method === 'GET') return json(res, 200, { business: BUSINESSES[biz].name, requests: queue(state, biz), slots: openSlots(state, biz, now()) })
    if (url.pathname === '/api/staff/action' && req.method === 'POST') {
      const { id, action, slot } = await readBody(req)
      const out = staffAction(state, biz, id, action, slot, now())
      if (out.status === 200) save()
      return json(res, out.status, out.body)
    }
  }
  return json(res, 404, { error: 'Not found.' })
}

async function file(req, res, url) {
  let f = normalize(join(ROOT, decodeURIComponent(url.pathname)))
  if (!f.startsWith(ROOT) || /\/(\.|service\/|node_modules)/.test(f.slice(ROOT.length))) { res.writeHead(403); return res.end() }
  try { if ((await stat(f)).isDirectory()) f = join(f, 'index.html') } catch {}
  try { const body = await readFile(f); res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }); res.end(body) }
  catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found') }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local')
  try { return url.pathname.startsWith('/api/') ? await api(req, res, url) : await file(req, res, url) }
  catch (e) { e.message === 'too large' ? json(res, 413, { error: 'That’s more text than the form takes. Please shorten the note and send again.' }) : json(res, 400, { error: 'Bad request.' }) }
})
server.listen(Number(process.env.PORT ?? 8787), '127.0.0.1', () => {
  const base = `http://127.0.0.1:${server.address().port}`
  console.log(`service: ${base}`)
  for (const id of Object.keys(BUSINESSES)) console.log(`staff ${id}: ${base}/samples/staff.html?biz=${id}#key=${keys[id]}`)
})
