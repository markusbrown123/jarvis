/**
 * The luxury real estate lead engine, run by JARVIS (bases/realestate/engine), beside the
 * trade-business one (leadengine.mjs) and built the same way.
 *
 * Every 20 minutes: read new agents' sites, score, keep 25 on the shortlist, build their preview
 * pages, and open the next batch of 2–3 when the last is finished. Once a week (or when Markus
 * asks) it searches Google Places for more, inside the request cap, and only once he has set it
 * up with leads_setup (engine "realestate"): nothing is searched or spent before that.
 *
 * Each business in the open batch is a Needs item with its call sheet and preview: signed links
 * (/api/relead/<sig>/<lead>/…), so they open on the phone without the dashboard token. The
 * sheet's outcome buttons post back here. Do not call is recorded at once, in both engines.
 *
 * JARVIS never calls, texts or emails a business: Markus makes every call himself.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { callWindow, FINAL, OUTCOMES } from '../../bases/sites/engine/lib/batch.mjs'
import { open, openBatch, recordOutcome, run } from '../../bases/realestate/engine/engine.mjs'
import { sheet } from '../../bases/realestate/engine/lib/brief.mjs'
import { QUERIES, STARTING_TOWNS } from '../../bases/realestate/engine/lib/score.mjs'
import { rebase } from '../../bases/sites/sitegen/sitegen.mjs'
import { engineStore as tradeStore, placesKey, zonedToUtc } from './leadengine.mjs'
import * as hub from './store.mjs'
import { SECRET_CMD } from './streams.mjs'

const EVERY = 20 * 60000
const WEEK = 7 * 24 * 3600_000
const PROJECT = 'realestate'
export { STARTING_TOWNS }

let store = null
const S = () => (store ??= open(join(hub.DATA_DIR, 'leads-realestate')))
export const engineStore = () => S()
const cfgFile = () => join(S().dir, 'engine.config.json')
const DEFAULTS = { areas: STARTING_TOWNS, queries: QUERIES, armed: false, maxRequests: 30, shortlistSize: 25, batchSize: 3 }
export function config() {
  try {
    return { ...DEFAULTS, ...JSON.parse(readFileSync(cfgFile(), 'utf8')) }
  } catch {
    return { ...DEFAULTS }
  }
}
export function setConfig(patch) {
  const next = { ...config(), ...patch }
  writeFileSync(cfgFile(), JSON.stringify(next, null, 2), { mode: 0o600 })
  return next
}

// The Keychain lookup behind the key is slow when the key is absent, so look at most once a minute.
let keyCache = { at: 0, v: null }
const key = () => {
  if (Date.now() - keyCache.at > 60_000) keyCache = { at: Date.now(), v: placesKey() }
  return keyCache.v
}

/** The approved sample walkthrough (the AI-made demo house, labelled). Until it is dropped here, previews say it is on its way. */
export const sampleFiles = () => {
  const dir = process.env.RE_SAMPLE_DIR ?? join(homedir(), 'RealEstate', 'Sample')
  return { video: join(dir, 'walkthrough-16x9.mp4'), poster: join(dir, 'poster.jpg'), dir }
}
const hasSample = () => existsSync(sampleFiles().video)

// ---- signed links
const sign = (leadId) => createHmac('sha256', hub.apiToken()).update(`relead:${leadId}`).digest('hex').slice(0, 32)
export const sheetUrl = (id) => `/api/relead/${sign(id)}/${encodeURIComponent(id)}/sheet`
export const previewUrl = (id) => `/api/relead/${sign(id)}/${encodeURIComponent(id)}/preview/`

// ---- Needs items
const where = (l) => l.city ?? l.state ?? 'real estate'
function sync() {
  const st = S()
  const batch = openBatch(st)
  for (const l of Object.values(st.leads())) {
    const callId = `leads:call:${l.id}`
    if (batch && l.batchId === batch.id && !FINAL.has(l.outcome)) {
      const w = callWindow(l)
      const top = (l.score?.reasons ?? []).filter((r) => r.pts > 0).sort((a, b) => b.pts - a.pts)[0]
      const tries = (l.calls ?? []).length
      hub.upsertItem({
        id: callId,
        source: 'jarvis',
        project: PROJECT,
        title: `Call ${l.name} (luxury real estate, ${where(l)}): batch ${batch.n}`.slice(0, 140),
        why: `${top?.text ?? 'On the shortlist.'} ${w.open ? `Good time now (${w.theirTime} there).` : `Next good time: ${w.next}.`}${tries ? ` Tried ${tries} time${tries > 1 ? 's' : ''}.` : ''}`,
        instructions: `Open the call sheet first: the script, what we found, and the outcome buttons are there. Look through the preview (a sample walkthrough and the building explorer, demo material only) so you can describe it. Phone: ${l.phoneDisplay ?? l.phone}. Nothing is sent to them from here.`,
        priority: 'P2',
        state: 'open',
        actions: [
          { kind: 'open', label: 'Call sheet', url: sheetUrl(l.id) },
          { kind: 'open', label: 'Preview', url: previewUrl(l.id) },
          { kind: 'open', label: 'Call', url: `tel:${l.phone}` },
        ],
      })
    } else if (hub.getItem(callId) && hub.getItem(callId).state !== 'resolved') {
      hub.upsertItem({ id: callId, state: 'resolved' }, { fromSource: false })
    }
    const last = (l.calls ?? []).at(-1)
    for (const [prefix, stage] of [['leads:interested:', 'interested'], ['leads:callback:', 'callback']]) {
      const it = hub.getItem(prefix + l.id)
      if (it && l.stage !== stage && it.state !== 'resolved') hub.upsertItem({ id: it.id, state: 'resolved' }, { fromSource: false })
    }
    if (l.stage === 'interested')
      hub.upsertItem({
        id: `leads:interested:${l.id}`,
        source: 'jarvis',
        project: PROJECT,
        title: `${l.name} is interested: send the preview and set up a demo call`.slice(0, 140),
        why: `They said yes on the call${last?.note ? `: "${last.note}"` : ''}.`,
        instructions: 'Send the preview link yourself, only where they agreed (the call note says where). Nothing is sent for you.',
        priority: 'P1',
        state: 'open',
        actions: [
          { kind: 'open', label: 'Call sheet', url: sheetUrl(l.id) },
          { kind: 'open', label: 'Preview', url: previewUrl(l.id) },
          { kind: 'open', label: 'Call', url: `tel:${l.phone}` },
        ],
      })
    if (l.stage === 'callback' && last?.callbackAt) {
      const at = new Date(last.callbackAt).getTime()
      hub.upsertItem({
        id: `leads:callback:${l.id}`,
        source: 'jarvis',
        project: PROJECT,
        title: `Call ${l.name} back (${new Date(last.callbackAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })})`.slice(0, 140),
        why: last.note ? `They asked for a call back: "${last.note}"` : 'They asked for a call back.',
        instructions: 'Same sheet, same preview. Mark the outcome on the sheet afterwards.',
        priority: 'P2',
        state: at > Date.now() ? 'snoozed' : 'open',
        snoozedUntil: at > Date.now() ? at : undefined,
        actions: [
          { kind: 'open', label: 'Call sheet', url: sheetUrl(l.id) },
          { kind: 'open', label: 'Call', url: `tel:${l.phone}` },
        ],
      })
    }
  }
}

function setupNeeds(cfg) {
  if (!cfg.armed)
    hub.upsertItem({
      id: 'leads:re:setup',
      source: 'jarvis',
      project: PROJECT,
      title: 'Start the luxury real estate lead search?',
      why: 'The engine is ready but searches nothing, and spends nothing, until you say so.',
      instructions: `Say "Jarvis, set up the real estate leads" to start with ${cfg.areas.join('; ')}, or name other towns. Each weekly search is capped at ${cfg.maxRequests} Google requests (about $${(cfg.maxRequests * 0.035).toFixed(2)}).`,
      priority: 'P3',
      state: 'open',
    })
  else if (hub.getItem('leads:re:setup')?.state === 'open') hub.upsertItem({ id: 'leads:re:setup', state: 'resolved' }, { fromSource: false })
  if (cfg.armed && !key())
    hub.upsertItem({
      id: 'leads:re:key',
      source: 'jarvis',
      project: PROJECT,
      title: 'Add a Google Places key so I can search for real estate leads',
      why: "Finding agents uses Google Places (Text Search). Nothing is searched until there's a key.",
      instructions: `In Terminal:\n${SECRET_CMD} set GOOGLE_PLACES_API_KEY\nand paste the key (typing is hidden); JARVIS picks it up within a minute. It is the same key the trade-business lead engine uses.`,
      priority: 'P2',
      state: 'open',
    })
  else if (hub.getItem('leads:re:key')?.state === 'open') hub.upsertItem({ id: 'leads:re:key', state: 'resolved' }, { fromSource: false })
}

let busy = false
let status = { ok: false, detail: 'not run yet' }
export const engineStatus = () => status

/** One pass. `discover` forces a (capped, paid) Places search now, if the engine has been set up. */
export async function tick({ discover = false } = {}) {
  if (busy) return status
  busy = true
  try {
    const st = S()
    st.reload()
    const cfg = config()
    setupNeeds(cfg)
    const placeKey = key()
    const lastSearch = st.readLog().filter((e) => e.type === 'discover').at(-1)
    const due = cfg.armed && placeKey && cfg.areas.length && (discover || !lastSearch || Date.now() - new Date(lastSearch.at).getTime() > WEEK)
    const sample = sampleFiles()
    const out = await run(st, { ...cfg, key: placeKey, discoverToo: !!due, sample, extraDnc: [...tradeStore().dnc] })
    sync()
    const leads = Object.values(st.leads())
    status = {
      ok: true,
      at: Date.now(),
      detail: `${leads.length} found, ${leads.filter((l) => ['shortlisted', 'preview_ready', 'in_batch'].includes(l.stage)).length} on the shortlist${out.batch?.status === 'open' ? `, batch ${out.batch.n} open` : ''}${out.discover ? `; searched (${out.discover.requests} requests, $${out.discover.usd})` : ''}${discover && !due ? `; not searched (${!cfg.armed ? 'not set up yet: use leads_setup' : !placeKey ? 'no Google Places key' : 'no towns'})` : ''}`,
    }
    if (out.discover?.added) hub.activity({ source: 'jarvis', project: PROJECT, title: `Real estate leads: ${out.discover.added} new agents found ($${out.discover.usd})`, level: 'info' })
    return status
  } catch (e) {
    status = { ok: false, at: Date.now(), detail: e.message }
    console.warn('[hub] real estate lead engine:', e.message)
    return status
  } finally {
    busy = false
  }
}

/** Record an outcome (from the sheet, or from Markus by voice). Do not call goes on both engines' lists at once. */
export function outcome(leadId, what, { note = '', callbackAt = null } = {}) {
  const st = S()
  const l = recordOutcome(st, leadId, what, { note, callbackAt: callbackAt || null, dnc: st.dnc })
  st.save()
  if (what === 'do_not_call' && l.phone) {
    const t = tradeStore()
    t.reload()
    t.dnc.add(l.phone)
    t.save()
  }
  sync()
  hub.activity({ source: 'jarvis', project: PROJECT, title: `Call: ${l.name}, ${what.replace(/_/g, ' ')}`, level: what === 'interested' ? 'success' : 'info' })
  void tick()
  return l
}

/** A business by name or id, among the batch first, then everyone. */
export function findLead(text) {
  const st = S()
  const all = Object.values(st.leads())
  if (st.lead(text)) return st.lead(text)
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '')
  const n = norm(text)
  if (!n) return null
  const batch = openBatch(st)
  const pool = [...all.filter((l) => batch?.leadIds.includes(l.id)), ...all.filter((l) => ['interested', 'callback'].includes(l.stage)), ...all]
  return pool.find((l) => norm(l.name) === n) ?? pool.find((l) => norm(l.name).includes(n)) ?? null
}

export function summary() {
  const st = S()
  const cfg = config()
  const all = Object.values(st.leads())
  const by = {}
  for (const l of all) by[l.stage] = (by[l.stage] ?? 0) + 1
  const b = openBatch(st)
  const spent = st.readLog().filter((e) => e.type === 'discover').reduce((a, e) => a + (e.usd ?? 0), 0)
  return [
    `Luxury real estate lead engine: ${cfg.armed ? engineStatus().detail : 'not set up yet (nothing searched or spent); leads_setup with engine "realestate" starts it'}.`,
    `Stages: ${Object.entries(by).map(([k, v]) => `${v} ${k}`).join(', ') || 'none yet'}. Google spend so far: $${spent.toFixed(2)}.`,
    `Searching: ${cfg.areas.join('; ') || '(no towns set)'}, at most ${cfg.maxRequests} requests a week. Sample walkthrough in previews: ${hasSample() ? 'attached' : `not yet (previews say it is on its way until the approved demo cut is in ${sampleFiles().dir})`}.`,
    b
      ? `Open batch ${b.n}: ${b.leadIds.map((id) => st.lead(id)).map((l) => `${l.name} (${where(l)}, score ${l.score?.total ?? '?'}; ${l.outcome ?? (l.calls?.length ? `tried ${l.calls.length}×` : 'not called yet')}; ${callWindow(l).open ? 'good time now' : 'next: ' + callWindow(l).next})`).join('; ')}.`
      : 'No batch open.',
    ...all.filter((l) => l.stage === 'interested').map((l) => `Interested: ${l.name}.`),
  ].join('\n')
}

// ---- serving: GET …/sheet, POST …/outcome, GET …/preview/<path>
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
}
const SAFE = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow',
  'x-frame-options': 'SAMEORIGIN',
  'cache-control': 'private, no-store',
}
const CSP_SHEET = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'self'; base-uri 'none'"
const CSP_PREVIEW = "default-src 'self'; img-src 'self' data:; media-src 'self'; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src 'self'; form-action 'none'; frame-ancestors 'self'; base-uri 'self'"

const jsonOut = (res, code, obj) => (res.writeHead(code, { 'content-type': 'application/json', ...SAFE }), res.end(JSON.stringify(obj)), true)
const notFound = (res) => (res.writeHead(404, { 'content-type': 'text/plain', ...SAFE }), res.end('not found'), true)
async function readForm(req, limit = 8000) {
  let body = ''
  for await (const chunk of req) {
    body += chunk
    if (body.length > limit) throw new Error('too large')
  }
  return Object.fromEntries(new URLSearchParams(body))
}

/** True if it handled the request. */
export async function serve(req, res, path) {
  const m = path.match(/^\/api\/relead\/([0-9a-f]{32})\/([^/]+)\/(sheet|outcome|preview)(\/.*)?$/)
  if (!m) return false
  const [, sig, rawId, what, rest = '/'] = m
  let id = ''
  try {
    id = decodeURIComponent(rawId)
  } catch {}
  if (!id || !timingSafeEqual(Buffer.from(sig), Buffer.from(sign(id)))) return notFound(res)
  const st = S()
  st.reload()
  const lead = st.lead(id)
  if (!lead) return notFound(res)

  if (what === 'sheet' && req.method === 'GET') {
    const batch = st.batches().find((b) => b.id === lead.batchId)
    const html = sheet(lead, { batch, previewUrl: lead.preview ? previewUrl(id) : null, outcomeUrl: `/api/relead/${sig}/${encodeURIComponent(id)}/outcome` })
    const saved = new URL(req.url, 'http://x').searchParams.get('saved')
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP_SHEET, ...SAFE })
    res.end(saved ? html.replace('<main>', `<main><p style="padding:.6rem .9rem;border-radius:.4rem;background:#e7f6ec;color:#0f5a2c">Saved: ${String(saved).replace(/[^a-z_]/g, '').replace(/_/g, ' ')}.</p>`) : html)
    return true
  }
  if (what === 'outcome' && req.method === 'POST') {
    let form
    try {
      form = await readForm(req)
    } catch {
      res.writeHead(413, SAFE)
      res.end()
      return true
    }
    if (!OUTCOMES.includes(form.outcome)) {
      res.writeHead(400, { 'content-type': 'text/plain', ...SAFE })
      res.end('pick an outcome')
      return true
    }
    let callbackAt = null
    if (form.outcome === 'callback') {
      const t = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(form.callbackAt ?? '') ? zonedToUtc(form.callbackAt, callWindow(lead).tz) : null
      if (!t || Number.isNaN(t.getTime())) {
        res.writeHead(400, { 'content-type': 'text/plain', ...SAFE })
        res.end('a call back needs a time')
        return true
      }
      callbackAt = t.toISOString()
    }
    outcome(id, form.outcome, { note: form.note ?? '', callbackAt })
    if (String(req.headers.accept ?? '').includes('application/json')) return jsonOut(res, 200, { ok: true, outcome: form.outcome })
    res.writeHead(303, { location: `/api/relead/${sig}/${encodeURIComponent(id)}/sheet?saved=${form.outcome}`, ...SAFE })
    res.end()
    return true
  }
  if (what === 'preview' && req.method === 'GET' && lead.preview?.dir) {
    const root = resolve(lead.preview.dir)
    let rel = '/'
    try {
      rel = decodeURIComponent(rest)
    } catch {}
    let file = resolve(root, '.' + rel)
    if (file !== root && !file.startsWith(root + sep)) return notFound(res)
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!existsSync(file)) return notFound(res)
    const type = TYPES[extname(file)] ?? 'application/octet-stream'
    let body = readFileSync(file)
    if (type.startsWith('text/html')) body = rebase(body.toString('utf8'), previewUrl(id))
    const headers = { 'content-type': type, 'content-security-policy': CSP_PREVIEW, 'accept-ranges': 'bytes', ...SAFE }
    // Video needs byte ranges (Safari won't play without them).
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
    if (range && (range[1] || range[2])) {
      const size = body.length
      const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
      const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
      if (start > end || start >= size) {
        res.writeHead(416, { 'content-range': `bytes */${size}`, ...SAFE })
        res.end()
        return true
      }
      res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 })
      res.end(body.subarray(start, end + 1))
      return true
    }
    res.writeHead(200, headers)
    res.end(body)
    return true
  }
  return notFound(res)
}

export function start() {
  if (process.env.JARVIS_NO_LEADS) return
  setTimeout(() => void tick(), 150_000).unref()
  setInterval(() => void tick(), EVERY).unref()
}
