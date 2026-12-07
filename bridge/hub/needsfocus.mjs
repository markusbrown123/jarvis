/**
 * Needs Markus, one step at a time. The list can run to a dozen items, but
 * Markus is shown only the single next step that matters most right now
 * (Done or Skip moves on), and the voice tools name just that one.
 *
 * Order: whatever unblocks building and testing the sites and demos first,
 * then everything else. Keys and payments only count when a run is actually
 * blocked on them; until then they're held back. Calling businesses ("Call
 * ...", lead batch calls) always comes last and stays hidden until Markus
 * says testing is finished. An item with `after: <id>` is a later step of a
 * sequence: it stays out of the way until that item is done. Steps for paused
 * streams (Roblox, finance, the influencer, YouTube) never show, and two items with the
 * same title count once. Pure: the store feeds it items and his choices.
 */

const OPEN = new Set(['open', 'in_progress', 'verifying'])
const PRIORITY = { P1: 0, P2: 1, P3: 2 }
/** Streams Markus has paused (bases/PRIORITIES.md): no steps listed for them until he says otherwise. */
export const PAUSED_PROJECTS = new Set(['roblox', 'finance', 'influencer', 'youtube'])
const titleKey = (i) => String(i.title ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** A skipped item goes behind the rest for this long, then competes on its merits again. */
export const SKIP_MS = 12 * 3600000

const CALL_TITLE = /^\s*calls?\b|\b(lead|call) batch\b|\bbatch\b.*\bcalls?\b/i
const CALL_ID = /^leads:call(back)?:/
const KEY = /\b(api[_ ]?keys?|keys?|keychain|tokens?|secrets?|credentials?)\b/i
const PAYMENT = /\b(pay(ments?)?|billing|invoice|stripe|subscription|top[- ]?up|credits?)\b/i
const SITES = /\b(sites?|demos?|previews?|cal\.com|bookings?|netlify|go[- ]live|deploy|domain|dns|merge|pull request|worktree)\b/i

export const isCall = (i) => CALL_ID.test(i.id ?? '') || CALL_TITLE.test(i.title ?? '')
export const isKeyOrPayment = (i) => KEY.test(i.title ?? '') || PAYMENT.test(i.title ?? '')
const isSites = (i) => i.project === 'automaton' || SITES.test(`${i.title ?? ''} ${i.id ?? ''}`)

/**
 * items: the hub's items. focus: { testingFinished, skipped: {id: at} }.
 * blocked: project ids whose autopilot run is stuck waiting on Markus.
 * Returns { queue (best first), next, held: { calls, keys } }.
 */
export function rankNeeds(items, { testingFinished = false, skipped = {}, blocked = [] } = {}, now = Date.now()) {
  const all = items ?? {}
  const waitingOn = (i) => Boolean(i.after) && Boolean(all[i.after]) && !['resolved', 'canceled'].includes(all[i.after].state)
  const seen = new Set()
  const open = Object.values(all)
    .filter((i) => OPEN.has(i.state) && !waitingOn(i) && !PAUSED_PROJECTS.has(i.project))
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || String(a.id).localeCompare(String(b.id)))
    .filter((i) => {
      const k = titleKey(i) || i.id
      return seen.has(k) ? false : (seen.add(k), true)
    })
  const queue = []
  const held = { calls: 0, keys: 0 }
  for (const i of open) {
    if (isCall(i)) {
      if (testingFinished) queue.push({ i, rank: 2 })
      else held.calls++
    } else if (isKeyOrPayment(i) && !blocked.includes(i.project)) {
      held.keys++
    } else {
      queue.push({ i, rank: isSites(i) ? 0 : 1 })
    }
  }
  const skippedAt = (i) => (now - (skipped[i.id] ?? 0) < SKIP_MS ? skipped[i.id] : 0)
  queue.sort(
    (a, b) =>
      (a.rank === 2) - (b.rank === 2) ||
      skippedAt(a.i) - skippedAt(b.i) ||
      a.rank - b.rank ||
      (PRIORITY[a.i.priority] ?? 1) - (PRIORITY[b.i.priority] ?? 1) ||
      (a.i.createdAt ?? 0) - (b.i.createdAt ?? 0) ||
      a.i.id.localeCompare(b.i.id),
  )
  const ordered = queue.map((x) => x.i)
  return { queue: ordered, next: ordered[0] ?? null, held }
}
