/**
 * Option (Alt, left of Command) is Markus's Wispr Flow dictation key, so while
 * it is down JARVIS must not listen: the mic closes and recognition and the
 * wake phrase stop with it, and his own voice is cut at once. A moment after
 * the key is released, once Wispr's pasted text has landed, the mic goes back
 * the way it was — never on if it was already off. The key does nothing else:
 * no message is sent and no turn, draft or reply is touched.
 */

export const OPTION_RESTORE_MS = 1500

export interface OptionMuteDeps {
  /** He is up, not powering on or off. */
  active: () => boolean
  /** The microphone is open and listening. */
  micOn: () => boolean
  /** The mic could be opened again (not held off by Wispr Flow mode). */
  canResume: () => boolean
  /** Cut his voice, audio and anything queued. */
  silence: () => void
  /** Close the mic and stop recognition and wake listening, touching nothing else. */
  pause: () => void
  /** Open the mic and recognition again. */
  resume: () => void
}

type Target = Pick<Window, 'addEventListener' | 'removeEventListener'>

/** Starts listening for Option on `target`; returns the function that stops it. */
export function watchOption(deps: OptionMuteDeps, target: Target = window, restoreMs = OPTION_RESTORE_MS): () => void {
  let paused = false
  let timer: ReturnType<typeof setTimeout> | null = null

  const clear = () => {
    if (timer) clearTimeout(timer)
    timer = null
  }

  const restore = () => {
    timer = null
    if (!paused) return
    paused = false
    // Turned back on by hand in the meantime, or held off by Wispr Flow mode: leave it.
    if (!deps.micOn() && deps.canResume()) deps.resume()
  }

  const later = () => {
    clear()
    timer = setTimeout(restore, restoreMs)
  }

  const onDown = (e: Event) => {
    if ((e as KeyboardEvent).key !== 'Alt' || !deps.active()) return
    clear()
    deps.silence()
    if (!paused && deps.micOn()) {
      paused = true
      deps.pause()
    }
  }

  const onUp = (e: Event) => {
    if ((e as KeyboardEvent).key === 'Alt' && paused) later()
  }

  // A key released while the page was elsewhere never reaches it: start the
  // clock when the page is back, so the mic is not left off for good.
  const onFocus = () => {
    if (paused) later()
  }

  target.addEventListener('keydown', onDown, { capture: true })
  target.addEventListener('keyup', onUp, { capture: true })
  target.addEventListener('focus', onFocus)
  return () => {
    clear()
    target.removeEventListener('keydown', onDown, { capture: true })
    target.removeEventListener('keyup', onUp, { capture: true })
    target.removeEventListener('focus', onFocus)
  }
}
