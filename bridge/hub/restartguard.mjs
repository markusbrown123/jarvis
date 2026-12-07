/**
 * JARVIS restarts or updates himself only when Markus says yes in that very
 * message. Nothing else counts: not an earlier "yes", not a build that says it
 * needs one, not a job, a cloud build finishing or a model's own judgement.
 *
 * The bridge records each message Markus sends (voice, typed, phone) before the
 * model sees it; self_restart and self_update ask here, and a grant is used up
 * by the one restart it allowed.
 */

const FRESH_MS = 10 * 60_000

let said = { text: '', at: 0, used: false }
let offeredAt = 0

const NEGATED = /\b(don'?t|do not|dont|never|not (yet|now|right now)|no\b|hold off|wait|stop|cancel|without)\b/i
const QUESTION = /\?\s*$|^\s*(do|does|did|should|shall|would|could|can|will|is|are|why|what|when|how)\b/i
const ASKS = /\b(restart|reboot|relaunch|reload)\b[^.?!]{0,30}\b(yourself|jarvis|him|you|the bridge)\b|\b(update|upgrade)\s+(yourself|jarvis)\b|\b(yourself|jarvis)\b[^.?!]{0,20}\b(restart|reboot|relaunch)\b|^\s*(please\s+)?(restart|reboot)\s*[.!]?\s*$/i
const YES = /^\s*(yes|yeah|yep|yup|sure|ok(ay)?|go ahead|do it|go on|please do|yes please|alright|affirmative)\b[\s,.!a-z]{0,24}$/i

/** Every message Markus sends, before the model sees it. */
export function noteUser(text, now = Date.now()) {
  if (typeof text !== 'string') return
  said = { text, at: now, used: false }
}

/** A restart was asked for without his say, or JARVIS just asked him: a plain "yes" next means it. */
function offer(now) {
  offeredAt = now
}

/** What JARVIS just said to him; a question about restarting makes his next "yes" count. */
export function noteReply(text, now = Date.now()) {
  if (typeof text === 'string' && /\b(restart|update)\b/i.test(text) && /\?\s*$/.test(text.trim())) offer(now)
}

/** Whether his latest message allows a restart now. A true answer is used up. */
export function mayRestart(now = Date.now()) {
  const t = said.text
  const recent = !said.used && now - said.at < FRESH_MS
  if (!recent || !t) {
    offer(now)
    return { ok: false, why: 'He has not said yes to a restart in his latest message. Ask him once; do nothing until he answers.' }
  }
  const asked = ASKS.test(t) && !NEGATED.test(t) && !QUESTION.test(t.trim().replace(/^(jarvis|hey jarvis)[,\s]+/i, ''))
  const offered = offeredAt > 0 && offeredAt <= said.at && said.at - offeredAt < FRESH_MS
  const yes = offered && YES.test(t) && !NEGATED.test(t)
  if (asked || yes) {
    said.used = true
    offeredAt = 0
    return { ok: true }
  }
  offer(now)
  return { ok: false, why: 'His latest message does not ask for a restart. Ask him once whether to restart; do nothing until he says yes.' }
}

export const _reset = () => {
  said = { text: '', at: 0, used: false }
  offeredAt = 0
}
