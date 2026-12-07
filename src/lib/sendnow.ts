/**
 * "Send now": a message pressed through while JARVIS is speaking.
 *
 * His voice is cut by the caller either way. `turnOpen` says the answer is
 * still being produced (here, or on another page), and a new question would
 * then interrupt the agent in the bridge and stop its work — so the message
 * waits for the turn to end instead, the way a typed message always has.
 * Whatever was already waiting goes with it, so nothing typed is dropped.
 */
export function planSendNow(said: string, queued: string | null, turnOpen: boolean): { text: string; now: boolean } | null {
  const text = said.trim()
  if (!text) return null
  return { text: queued ? `${queued}\n${text}` : text, now: !turnOpen }
}
