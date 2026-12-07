/**
 * Clickable answers inside model-authored markup (`.hud-choice`).
 *
 * The sanitiser strips every handler and attribute that could act, so the
 * markup itself is inert; the card that renders it listens once at its root
 * and calls pickChoice. A pick sends the option's letter (its `.hud-idx`) or,
 * with none, its label into the conversation exactly as if it had been typed,
 * marks it selected, and locks the group so a second tap cannot answer twice.
 */

/** Make options reachable from the keyboard. Safe to run repeatedly. */
export function prepareChoices(root: HTMLElement | null) {
  root?.querySelectorAll<HTMLElement>('.hud-choice').forEach((el) => {
    if (el.hasAttribute('tabindex')) return
    el.setAttribute('tabindex', '0')
    el.setAttribute('role', 'button')
  })
}

const groupOf = (el: HTMLElement): HTMLElement =>
  el.closest<HTMLElement>('.hud-rows, .hud-grid') ?? el.parentElement ?? el

function answerOf(el: HTMLElement): string {
  const pick = (sel: string) => el.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
  const idx = pick('.hud-idx').replace(/[.):]+$/, '')
  return (idx || pick('.hud-label') || (el.textContent ?? '').replace(/\s+/g, ' ').trim()).slice(0, 300)
}

/** True when the event landed on an option and an answer was sent. */
export function pickChoice(target: EventTarget | null, send: (text: string) => void): boolean {
  const el = (target as HTMLElement | null)?.closest?.<HTMLElement>('.hud-choice')
  if (!el) return false
  const group = groupOf(el)
  if (group.dataset.answered) return true
  const text = answerOf(el)
  if (!text) return false
  group.dataset.answered = '1'
  group.classList.add('is-answered')
  el.classList.add('is-picked')
  send(text)
  return true
}
