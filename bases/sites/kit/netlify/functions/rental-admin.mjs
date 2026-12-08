/**
 * /api/rental-admin — a rental company's staff dashboard API. Bearer key per company:
 * RENTAL_ADMIN_KEY_<ID> (at least 24 characters), or the kit's KIT_ADMIN_KEY for Markus.
 *
 *   GET  ?c=<id>&action=overview          reservations (newest first), analytics, the full company record
 *   POST { c, action: 'status', ref, status, note }     confirm / decline / cancel / mark deposit paid
 *   POST { c, action: 'fleet', fleet }                   replace the fleet (each vehicle checked)
 *   POST { c, action: 'settings', patch }                brand, contact, policies, fees, delivery, protection,
 *                                                        extras, discounts, packages, payments, services, faq, reviews
 *   POST { c, action: 'upload', name, data }             a photo / GLB / clip, base64; returns its URL
 *   POST { c, action: 'reset' }                          drop the dashboard's changes (back to the base file)
 */
import { timingSafeEqual } from 'node:crypto'
import { addEvent, store } from '../../lib/store.mjs'
import { clean, json, readJson } from '../../lib/http.mjs'
import { LABELS, analytics, checkVehicle, loadCompany, reservations } from '../../lib/rental.mjs'
import COMPANIES from '../../rental/companies/index.mjs'

export const config = { path: '/api/rental-admin' }
export const deps = { now: () => Date.now() }

const SETTINGS = ['brand', 'contact', 'locations', 'serviceArea', 'policies', 'fees', 'delivery', 'protection', 'extras', 'discounts',
  'packages', 'payments', 'services', 'faq', 'reviews', 'taxRate', 'booking', 'notifyEmail']
const MOVES = {
  requested: ['confirmed', 'declined', 'cancelled'],
  awaiting_deposit: ['cancelled', 'deposit_paid'],
  deposit_paid: ['confirmed', 'declined', 'cancelled'],
  confirmed: ['cancelled'],
  expired: ['confirmed', 'declined'],
}
const MAX_UPLOAD = { jpg: 8e6, jpeg: 8e6, png: 8e6, webp: 8e6, glb: 30e6, mp4: 30e6 }

function keyOk(req, id) {
  const got = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  return [process.env[`RENTAL_ADMIN_KEY_${id.toUpperCase()}`], process.env.KIT_ADMIN_KEY].some((k) =>
    k && k.length >= 24 && got.length === k.length && timingSafeEqual(Buffer.from(got), Buffer.from(k)))
}

async function saveOverrides(id, change) {
  const s = store('rental-config')
  const cur = (await s.get(id, { type: 'json' })) ?? {}
  await s.setJSON(id, { ...cur, ...change, updated: deps.now() })
}

export default async (req) => {
  const url = new URL(req.url)
  const isPost = req.method === 'POST'
  let body = {}
  if (isPost) {
    try {
      body = await readJson(req, 42_000_000)
    } catch {
      return json(400, { error: 'Bad request.' })
    }
  }
  const id = String((isPost ? body.c : url.searchParams.get('c')) ?? '')
  if (!COMPANIES[id]) return json(404, { error: 'Unknown company.' })
  if (!keyOk(req, id)) return json(401, { error: 'Wrong or missing staff key.' })
  const company = await loadCompany(id)
  const now = deps.now()
  const action = isPost ? body.action : url.searchParams.get('action')

  if (action === 'overview') {
    const all = await reservations(id, company, now)
    return json(200, { company, reservations: all.reverse().map((r) => ({ ...r, label: LABELS[r.status] })), analytics: analytics(company, all, now) },
      { 'cache-control': 'no-store' })
  }
  if (!isPost) return json(400, { error: 'Unknown action.' })

  if (action === 'status') {
    const s = store('rental-reservations')
    const key = `${id}/${clean(body.ref, 40)}`
    const r = await s.get(key, { type: 'json' })
    if (!r) return json(404, { error: 'No such reservation.' })
    const to = clean(body.status, 20)
    if (!(MOVES[r.status] ?? []).includes(to)) return json(409, { error: `A ${r.status} reservation can't become ${to}.` })
    r.status = to
    r.history.push({ at: now, status: to, by: 'staff', note: clean(body.note, 300) })
    await s.setJSON(key, r)
    await addEvent(`rental_${to}`, id, r.ref, now)
    return json(200, { ok: true, ref: r.ref, status: to, label: LABELS[to] })
  }

  if (action === 'fleet') {
    if (!Array.isArray(body.fleet) || body.fleet.length > 200) return json(422, { error: 'fleet must be a list' })
    const errs = []
    const ids = new Set()
    for (const v of body.fleet) {
      for (const e of checkVehicle(v)) errs.push(`${v.id ?? '?'}: ${e}`)
      if (ids.has(v.id)) errs.push(`${v.id}: duplicate id`)
      ids.add(v.id)
    }
    if (errs.length) return json(422, { error: 'Some vehicles need fixing.', errors: errs.slice(0, 20) })
    await saveOverrides(id, { fleet: body.fleet })
    return json(200, { ok: true, count: body.fleet.length })
  }

  if (action === 'settings') {
    const patch = body.patch ?? {}
    const bad = Object.keys(patch).filter((k) => !SETTINGS.includes(k))
    if (bad.length) return json(422, { error: `Not editable here: ${bad.join(', ')}` })
    await saveOverrides(id, patch)
    return json(200, { ok: true })
  }

  if (action === 'upload') {
    const name = clean(body.name, 80).toLowerCase().replace(/[^a-z0-9.-]+/g, '-')
    const ext = name.split('.').pop()
    if (!MAX_UPLOAD[ext]) return json(422, { error: 'Photos (jpg, png, webp), 3D models (glb) or clips (mp4) only.' })
    const data = Buffer.from(String(body.data ?? ''), 'base64')
    if (!data.length || data.length > MAX_UPLOAD[ext]) return json(413, { error: `Too large: up to ${MAX_UPLOAD[ext] / 1e6} MB for .${ext}.` })
    const key = `${id}/${now.toString(36)}/${name}`
    await store('rental-files').set(key, data)
    return json(200, { ok: true, url: `/api/rental?action=file&key=${encodeURIComponent(key)}` })
  }

  if (action === 'reset') {
    await store('rental-config').delete(id)
    return json(200, { ok: true })
  }
  return json(400, { error: 'Unknown action.' })
}
