// The owner-route check, as functions: a client's enquiry becomes an email to its owner with a private approve link,
// and the link works. `owner-route-check.mjs` runs it against the live kit; test/ownerroute.test.mjs runs it in process.
// Nothing here emails a customer: the one email is the owner's own, to the test address you give.

export const MARKER = 'Owner Route Check'
const LINK = /https?:\/\/[^\s"'<>]+\/d\/([0-9a-f]{32})/

/** The approve link out of the owner's email (text or html). */
export const reviewLink = (mail) => String(mail ?? '').match(LINK)?.[0] ?? null

const auth = (adminKey) => ({ authorization: `Bearer ${adminKey}` })
const jsonHeaders = (adminKey) => ({ ...auth(adminKey), 'content-type': 'application/json' })

/**
 * Phase 1. Turns the owner route on for the sample client with the test address, sends one test enquiry from the
 * client's own site address, reads the feed to see whether the kit chose the owner route (it does only when
 * RESEND_API_KEY and KIT_NOTIFY_FROM are set on the kit), and puts the client back as it was, whatever happens.
 * → { checks: [{ ok, msg }], route }
 */
export async function ownerRoute({ kit, adminKey, clientId, owner, fetch = globalThis.fetch, now = Date.now() }) {
  const checks = []
  const check = (ok, msg) => checks.push({ ok: Boolean(ok), msg })
  const base = kit.replace(/\/+$/, '')
  const admin = `${base}/api/admin/clients`

  const rec = await fetch(`${admin}?id=${clientId}`, { headers: auth(adminKey) })
  check(rec.status === 200, `the kit knows the client ${clientId} (${rec.status})`)
  if (rec.status !== 200) return { checks, route: null }
  const before = await rec.json()
  const origin = before.origins?.[0]
  check(origin?.startsWith('https://'), `the client has a published origin (${origin})`)
  if (!origin) return { checks, route: null }

  const restore = {
    id: clientId,
    notifyEmail: before.notifyEmail ?? '',
    followupTo: before.followupTo ?? 'owner',
    features: before.features ?? { assistant: false, booking: false, followup: false, textback: false },
  }
  let route = null
  try {
    const on = await fetch(admin, {
      method: 'POST',
      headers: jsonHeaders(adminKey),
      body: JSON.stringify({ id: clientId, notifyEmail: owner, followupTo: 'owner', features: { ...restore.features, followup: true } }),
    })
    check(on.status === 200, `owner route switched on for the test (${on.status})`)
    if (on.status !== 200) return { checks, route }

    const lead = await fetch(`${base}/api/lead`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ site: clientId, name: MARKER, email: 'owner-route-check@example.com', phone: '609 555 0100', message: 'Automated owner-route check. Nothing here is a real customer.', page: '/contact/' }),
    })
    check(lead.status === 200, `the test enquiry is accepted from ${origin} (${lead.status})`)

    const feed = await fetch(`${base}/api/feed?since=${now - 120_000}`, { headers: auth(adminKey) })
    check(feed.status === 200, `the feed reads back (${feed.status})`)
    const { events = [] } = feed.status === 200 ? await feed.json() : {}
    const mine = events.filter((e) => e.type === 'lead' && e.site === clientId && e.record?.name === MARKER).at(-1)
    check(mine, 'the test enquiry is on the feed')
    route = mine?.siteInfo?.route ?? null
    check(route === 'owner', route === 'owner' ? 'the kit chose the owner route, so RESEND_API_KEY and KIT_NOTIFY_FROM are set on it' : `the kit chose the "${route}" route: RESEND_API_KEY or KIT_NOTIFY_FROM is not set on the live kit (or the deploy has not picked them up)`)
  } finally {
    const off = await fetch(admin, { method: 'POST', headers: jsonHeaders(adminKey), body: JSON.stringify(restore) })
    check(off.status === 200, `the client is put back as it was: followup ${restore.features.followup}, notifyEmail ${restore.notifyEmail || 'none'} (${off.status})`)
  }
  return { checks, route }
}

/**
 * Phase 2, with the link from the owner's email. Opening the page must change nothing; "I sent it" must stick
 * with the owner's own wording; the page must stay out of search and carry a locked-down policy.
 */
export async function approvePage({ link, siteName, fetch = globalThis.fetch }) {
  const checks = []
  const check = (ok, msg) => checks.push({ ok: Boolean(ok), msg })
  const token = link.match(LINK)?.[1]
  check(token, 'the link is an approve page address (/d/<32 hex>)')
  if (!token) return { checks }

  const get = () => fetch(link, { redirect: 'manual' })
  const first = await get()
  const html = await first.text()
  check(first.status === 200, `the page opens (${first.status})`)
  check(/noindex/.test(first.headers.get('x-robots-tag') ?? ''), 'the page is kept out of search (X-Robots-Tag)')
  check(/no-store/.test(first.headers.get('cache-control') ?? ''), 'the page is not cached')
  check(/script-src 'sha256-[A-Za-z0-9+/=]+'/.test(first.headers.get('content-security-policy') ?? ''), 'the policy allows only the page\'s own hashed script')
  check(html.includes(MARKER), 'the enquiry is shown (the test name)')
  check(siteName ? html.includes(siteName) : true, `the reply is written in the business's name (${siteName ?? 'any'})`)
  check(/Nothing has been sent/.test(html), 'the page says nothing has been sent')
  check(/Open in my email/.test(html) && /Text it instead/.test(html), 'the owner can send it from their own email or phone')

  const second = await (await get()).text()
  check(second.includes('Nothing has been sent') && !/Marked as sent/.test(second), 'opening it twice changes nothing (mail scanners do this)')

  const wording = `Edited by the owner-route check ${token.slice(0, 6)}`
  const done = await fetch(`${link.replace(/\/+$/, '')}/done`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ action: 'sent', subject: 'x', body: wording }).toString() })
  check(done.status === 303, `"I sent it" is accepted (${done.status})`)
  const after = await (await get()).text()
  check(/Marked as sent/.test(after) && after.includes(wording), 'it stays marked as sent, with the owner\'s own wording')
  return { checks }
}

/** Print and total a list of checks. → failed count */
export function report(checks, out = console.log) {
  let failed = 0
  for (const c of checks) {
    out(`${c.ok ? 'PASS' : 'FAIL'}  ${c.msg}`)
    if (!c.ok) failed++
  }
  return failed
}
