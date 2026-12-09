#!/usr/bin/env node
/**
 * Resumable collector for the luxury-market station.
 *
 *   node bridge/luxmarket/collect.mjs run [--views a,b] [--delay 6000]   read public results pages
 *   node bridge/luxmarket/collect.mjs pause | resume | status
 *   node bridge/luxmarket/collect.mjs ingest <capture.json>               add a page captured in the browser
 *
 * Rules it keeps: robots.txt is read first and a disallowed path is never requested; one request at a
 * time with a modest delay (default 6 s plus jitter); a generic User-Agent with no personal details;
 * 429 and 403 back off exponentially, and a bot challenge (Cloudflare `cf-mitigated: challenge`) is
 * recorded and never worked around: after three in a row the source is marked blocked and the run
 * stops for it. Progress is checkpointed after every page, so `pause` (or Ctrl-C) and `run` again
 * continue from the next unread page; rows are keyed by listing id, so nothing is duplicated.
 * Only metadata and gallery references are stored here. No media is downloaded.
 */
import { mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { cardToRow, parseHtml } from './parse.mjs'
import * as S from './store.mjs'
import { BASE, pageUrl, SOURCE, VIEWS } from './views.mjs'

export const UA = 'Mozilla/5.0 (compatible; market-research/0.1; +local)'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- robots.txt: the group naming our agent if there is one, else the * group; longest match wins, Allow beats Disallow on a tie
export const AGENT = 'market-research'
export function parseRobots(txt) {
  const groups = { own: [], any: [] }
  let rules = null
  let target = null
  let lastWasAgent = false
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim()
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/)
    if (!m) continue
    const [, k, val] = m
    if (/^user-agent$/i.test(k)) {
      if (!lastWasAgent) target = []
      const a = val.trim().toLowerCase()
      if (a === AGENT) target.push('own')
      else if (a === '*') target.push('any')
      lastWasAgent = true
      continue
    }
    lastWasAgent = false
    if (target && /^(dis)?allow$/i.test(k) && val) for (const g of target) groups[g].push({ allow: /^allow$/i.test(k), pat: val.trim() })
  }
  rules = groups.own.length ? groups.own : groups.any
  return rules
}
export function allowed(rules, pathWithQuery) {
  let best = null
  for (const r of rules) {
    const pat = r.pat.endsWith('$') ? r.pat.slice(0, -1) : r.pat
    const re = new RegExp('^' + pat.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + (r.pat.endsWith('$') ? '$' : ''))
    if (re.test(pathWithQuery) && (!best || r.pat.length > best.pat.length || (r.pat.length === best.pat.length && r.allow))) best = r
  }
  return !best || best.allow
}

/** Store one results page (from HTTP or a browser capture). Returns counts. */
export function storePage(db, view, page, { cards, published_total, url, via, checked_at, partial }) {
  let fresh = 0
  for (const c of cards) {
    const row = cardToRow(c, view, { source: SOURCE, base: BASE(), checked_at })
    if (S.upsertListing(db, row, view.key) === 'new') fresh++
    if (row.office_id) S.upsertSeller(db, { source: SOURCE, office_id: row.office_id, name: row.seller_name, city: row.city, country: row.country })
  }
  S.recordPage(db, { view: view.key, page, url, status: !cards.length ? 'empty' : partial ? `partial (first ${cards.length} cards)` : 'ok', cards: cards.length, new_cards: fresh, published_total, via, checked_at })
  const cp = S.readCheckpoint()
  const st = cp.views[view.key] ?? {}
  const perPage = Math.max(st.per_page ?? 0, cards.length)
  cp.views[view.key] = {
    ...st, status: cards.length ? 'ok' : 'done', per_page: perPage, published_total: published_total ?? st.published_total ?? null,
    last_ok_page: cards.length ? Math.max(st.last_ok_page ?? 0, page) : st.last_ok_page ?? 0,
    next_page: !partial && page === (st.next_page ?? 1) ? page + 1 : st.next_page ?? 1, pages_total: published_total && perPage ? Math.ceil(published_total / perPage) : st.pages_total ?? null,
  }
  S.writeCheckpoint(cp)
  return { cards: cards.length, fresh }
}

export async function run({ views = VIEWS, delay = 6000, fetchImpl = fetch, log = console.log, maxStrikes = 3, maxBackoff = 120_000 } = {}) {
  const db = S.open()
  let cp = S.readCheckpoint()
  if (cp.sources?.[SOURCE]?.status === 'blocked' && !process.env.LUXMARKET_RETRY_BLOCKED) {
    log(`source ${SOURCE} is marked blocked (${cp.sources[SOURCE].reason}); not retrying. Set LUXMARKET_RETRY_BLOCKED=1 for one new attempt.`)
    return { stopped: 'blocked' }
  }
  const robotsRes = await fetchImpl(BASE() + '/robots.txt', { headers: { 'user-agent': UA }, redirect: 'follow' })
  // a missing robots.txt (404) means no rules; any other failure means we do not know the rules, so we stop
  if (!robotsRes.ok && robotsRes.status !== 404) {
    log(`robots.txt answered HTTP ${robotsRes.status}; not collecting without the rules`)
    return { stopped: 'robots-unavailable', fetched: 0 }
  }
  const rules = robotsRes.ok ? parseRobots(await robotsRes.text()) : []
  let strikes = cp.sources?.[SOURCE]?.strikes ?? 0
  const runPages = {}
  let fetched = 0
  for (const view of views) {
    for (;;) {
      cp = S.readCheckpoint()
      if (cp.paused) { log(`paused before ${view.key}`); return { stopped: 'paused', fetched } }
      const st = cp.views[view.key] ?? {}
      const page = st.next_page ?? 1
      if (st.status === 'done' || (runPages[view.key] ?? 0) >= (view.budget ?? 3) || (st.pages_total && page > st.pages_total)) break
      const url = pageUrl(view, page)
      const u = new URL(url)
      if (!allowed(rules, u.pathname + u.search)) {
        log(`robots.txt disallows ${u.pathname}${u.search}; skipping ${view.key}`)
        cp.views[view.key] = { ...st, status: 'disallowed' }
        S.writeCheckpoint(cp)
        break
      }
      if (fetched) await sleep(delay + Math.random() * delay * 0.3)
      let res
      // redirects are not followed: the destination has not been checked against robots.txt
      try { res = await fetchImpl(url, { headers: { 'user-agent': UA, accept: 'text/html' }, redirect: 'manual' }) } catch (e) { res = { status: 0, headers: new Map(), text: async () => String(e) } }
      fetched++
      runPages[view.key] = (runPages[view.key] ?? 0) + 1
      if (res.status >= 300 && res.status < 400) {
        S.recordPage(db, { view: view.key, page, url, status: `redirect ${res.status} → ${res.headers.get?.('location') ?? '?'} (not followed)`, via: 'http' })
        log(`${view.key} p${page}: redirected; not followed`)
        cp = S.readCheckpoint(); cp.views[view.key] = { ...st, status: 'redirected' }; S.writeCheckpoint(cp)
        break
      }
      const challenged = res.status === 403 && res.headers.get?.('cf-mitigated') === 'challenge'
      if (!res.ok) {
        strikes++
        cp = S.readCheckpoint()
        cp.sources = { ...(cp.sources ?? {}), [SOURCE]: { ...(cp.sources?.[SOURCE] ?? {}), strikes } }
        S.writeCheckpoint(cp)
        S.recordPage(db, { view: view.key, page, url, status: challenged ? 'bot-challenge' : `http-${res.status}`, via: 'http' })
        const wait = Math.min(maxBackoff, delay * 2 ** strikes)
        log(`${view.key} p${page}: ${challenged ? 'bot challenge (not circumvented)' : 'HTTP ' + res.status}; strike ${strikes}/${maxStrikes}`)
        if (strikes >= maxStrikes) {
          cp = S.readCheckpoint()
          cp.sources = { ...(cp.sources ?? {}), [SOURCE]: { status: 'blocked', reason: challenged ? 'Cloudflare bot challenge on every request' : `HTTP ${res.status} repeated`, at: new Date().toISOString(), last_url: url } }
          S.writeCheckpoint(cp)
          log(`marking ${SOURCE} blocked for automated HTTP; continue with permitted browser reads or a partnership feed`)
          return { stopped: 'blocked', fetched }
        }
        await sleep(wait)
        continue
      }
      if (strikes) { strikes = 0; cp = S.readCheckpoint(); if (cp.sources?.[SOURCE]) { delete cp.sources[SOURCE].strikes; S.writeCheckpoint(cp) } }
      const html = await res.text()
      const parsed = parseHtml(html)
      const r = storePage(db, view, page, { ...parsed, url, via: 'http' })
      log(`${view.key} p${page}: ${r.cards} cards, ${r.fresh} new`)
      if (!r.cards) break
    }
  }
  return { stopped: 'complete', fetched }
}

export function setPaused(p) { S.setPaused(p) }

/** Ingest a capture saved from a page open in the browser: { view, page, url, published_total, cards[] } */
/** Pipe-separated capture text: first line "#view=..&page=..&total=..&url=..", second line the header. */
export function parsePsv(text) {
  const lines = text.trim().split(/\r?\n/)
  const meta = Object.fromEntries(new URLSearchParams(lines[0].replace(/^#/, '')))
  const h = lines[1].split('|')
  return { view: meta.view, page: +meta.page, partial: meta.partial ? +meta.partial : null, url: meta.url, published_total: meta.total ? +meta.total : null, category: meta.category, h, rows: lines.slice(2).filter(Boolean).map((l) => l.split('|')) }
}

/** Detail and seller findings recorded from listing and office pages (and sellers' own sites). */
export function ingestFindings(f) {
  const db = S.open()
  let n = 0
  for (const s of f.sellers ?? []) { S.upsertSeller(db, { source: SOURCE, ...s }); n++ }
  for (const d of f.details ?? []) {
    const old = db.prepare('SELECT detail, conflicts FROM listings WHERE source=? AND listing_id=?').get(SOURCE, String(d.listing_id))
    S.upsertListing(db, { source: SOURCE, ...d, detail: { ...(old?.detail ? JSON.parse(old.detail) : {}), ...(d.detail ?? {}) }, checked_at: d.checked_at ?? f.checked_at })
    if (d.flags?.length) {
      const c = old?.conflicts ? JSON.parse(old.conflicts) : []
      for (const fl of d.flags) if (!c.some((x) => x.field === fl.field && x.now === fl.now)) c.push({ ...fl, at: f.checked_at, confirm: true })
      db.prepare('UPDATE listings SET conflicts=? WHERE source=? AND listing_id=?').run(JSON.stringify(c), SOURCE, String(d.listing_id))
    }
    n++
  }
  return { findings: n }
}

export function ingest(capture) {
  if (capture?.kind === 'findings') return ingestFindings(capture)
  if (typeof capture === 'string') capture = parsePsv(capture)
  if (capture.h && capture.rows) { // compact table from station/extract.js
    capture.cards = capture.rows.map((r) => {
      const o = Object.fromEntries(capture.h.map((k, i) => [k, r[i] === '' ? null : r[i]]))
      // v1 captures labelled the place "heading" and the year/make/model line "tags"
      const line = o.line ?? o.tags ?? null
      const flags = o.flags ?? ''
      return { ...o, category: o.category ?? capture.category, line, title: o.title ?? null, priceText: o.priceText ?? (o.por === '1' && !(+o.price > 0) ? 'Price on request' : null),
        period: o.period ?? o.unit ?? null, tags: [flags.includes('v') && 'Video', flags.includes('t') && '3D tour'].filter(Boolean) }
    })
  }
  const view = VIEWS.find((x) => x.key === capture.view) ?? { key: capture.view, label: capture.view, category: capture.category ?? 'unknown', rental: !!capture.rental }
  return storePage(S.open(), view, capture.page ?? 1, { ...capture, via: capture.via ?? 'browser' })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [cmd, arg] = process.argv.slice(2)
  const flag = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null }
  if (cmd === 'run' || cmd === 'resume') {
    if (cmd === 'resume') setPaused(false)
    const only = flag('views')?.split(',')
    process.on('SIGINT', () => { setPaused(true); console.log('pausing; checkpoint saved'); process.exit(0) })
    console.log(await run({ views: only ? VIEWS.filter((x) => only.includes(x.key)) : VIEWS, delay: +(flag('delay') ?? 6000) }))
  } else if (cmd === 'pause') { setPaused(true); console.log('paused') }
  else if (cmd === 'ingest') {
    const files = arg ? [arg] : readdirSync(join(S.dir(), 'inbox')).filter((f) => /\.(json|psv)$/.test(f)).map((f) => join(S.dir(), 'inbox', f))
    for (const f of files) {
      const raw = readFileSync(f, 'utf8')
      console.log(basename(f), ingest(f.endsWith('.psv') ? raw : JSON.parse(raw)))
      if (!arg) { mkdirSync(join(S.dir(), 'inbox', 'done'), { recursive: true }); renameSync(f, join(S.dir(), 'inbox', 'done', basename(f))) }
    }
  }
  else if (cmd === 'status') console.log(JSON.stringify(S.readCheckpoint(), null, 2))
  else console.log('usage: collect.mjs run|resume|pause|status|ingest <file>')
}
