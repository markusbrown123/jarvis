/**
 * Paying clients, kept in the kit's store so one can be added without redeploying the kit.
 *
 *   clients/c/<id>      the record: name, plan, price, token, origins, agreement, payment, intake
 *   clients/t/<token>   → id, for the client's own links (/c/<token>)
 *
 * The token is the only thing in a client's links: 32 random hex characters, unguessable.
 * A client record also stands in for a site (for the lead form) once it has origins.
 */
import { store } from './store.mjs'
import { getSite } from './sites.mjs'

const text = (v, max) => (typeof v === 'string' ? v.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : '')
const one = (v, max) => text(v, max).replace(/\s+/g, ' ')
const https = (v) => (/^https:\/\/[^\s"'<>]{4,300}$/.test(String(v ?? '')) ? String(v) : '')

/**
 * What a client's site may carry for the assistant and booking: its approved facts, greeting, suggestions,
 * look, booking link and reminder wording. Everything is trimmed and bounded; anything else is dropped.
 * A field left out of `raw` is left out of the result, so an update changes only what it names.
 */
export function cleanSiteBlock(raw = {}) {
  const out = {}
  if (raw.facts !== undefined) out.facts = text(raw.facts, 12_000)
  if (raw.greeting !== undefined) out.greeting = one(raw.greeting, 300)
  if (raw.suggestions !== undefined) out.suggestions = (Array.isArray(raw.suggestions) ? raw.suggestions : []).map((x) => one(x, 60)).filter(Boolean).slice(0, 4)
  if (raw.accent !== undefined) out.accent = /^#[0-9a-f]{6}$/i.test(raw.accent) ? raw.accent.toLowerCase() : ''
  if (raw.theme !== undefined) out.theme = raw.theme === 'light' ? 'light' : 'dark'
  if (raw.booking !== undefined) out.booking = { url: https(raw.booking?.url), label: one(raw.booking?.label, 40) || 'Book a call' }
  // Only Google's own write-a-review links: the review request may point nowhere else.
  if (raw.review !== undefined) out.review = { url: /^https:\/\/(search\.google\.com\/local\/writereview\?placeid=[A-Za-z0-9_-]{10,300}|g\.page\/r\/[A-Za-z0-9_-]{6,200}(\/review)?)$/.test(raw.review?.url ?? '') ? raw.review.url : '' }
  if (raw.reminder !== undefined) out.reminder = { call: one(raw.reminder?.call, 80), covers: one(raw.reminder?.covers, 300), bring: one(raw.reminder?.bring, 300), signoff: one(raw.reminder?.signoff, 80) }
  return out
}

/** The things a package switches on. */
export const cleanFeatures = (raw = {}) => ({ assistant: raw?.assistant === true, booking: raw?.booking === true, followup: raw?.followup === true, textback: raw?.textback === true })

const S = () => store('clients')

export async function getClient(id) {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,48}$/.test(id)) return null
  return S().get(`c/${id}`, { type: 'json' })
}

export async function byToken(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token)) return null
  const ref = await S().get(`t/${token}`, { type: 'json' })
  return ref ? getClient(ref.id) : null
}

export async function putClient(rec) {
  await S().setJSON(`c/${rec.id}`, rec)
  if (rec.token) await S().setJSON(`t/${rec.token}`, { id: rec.id })
  return rec
}

/** The lead form's view of a client: only once it's published with its origins. */
export async function clientSite(id) {
  const c = await getClient(id)
  if (!c?.origins?.length) return null
  return {
    ...cleanSiteBlock(c.site),
    id: c.id,
    name: c.name,
    origins: c.origins,
    thanks: c.thanks ?? "Thanks, we've got your details and will call you back soon.",
    contact: c.contact ?? {},
    notifyEmail: c.notifyEmail ?? null,
    followupTo: c.followupTo === 'markus' ? 'markus' : 'owner',
    client: true,
    features: cleanFeatures(c.features),
  }
}

/** A built-in site, or a published client's. */
export async function resolveSite(id) {
  return getSite(id) ?? (await clientSite(id))
}
