import { useEffect, useRef, type RefObject } from 'react'

/** Idle this long before the panel drifts back to its top. */
const IDLE_MS = 2000
/** Hands off after any wheel, touch or drag: his scrolling is never fought. */
const HANDS_OFF_MS = 5000
const CHECK_MS = 500

/**
 * A panel that has nothing going on scrolls itself back to the top, smoothly,
 * so it never has to be scrolled up by hand. Waits IDLE_MS after it went idle
 * and HANDS_OFF_MS after the last wheel, touch or drag on it; anything busy
 * leaves it exactly where it is.
 */
export function useIdleScrollTop(ref: RefObject<HTMLElement | null>, idle: boolean) {
  const lastInput = useRef(0)
  const idleSince = useRef(0)

  useEffect(() => {
    // On the window rather than the element: the panel itself comes and goes (hidden, shown), the listener must not.
    const touch = (e: Event) => {
      if (e.target instanceof Node && ref.current?.contains(e.target)) lastInput.current = performance.now()
    }
    const events = ['wheel', 'touchstart', 'touchmove', 'pointerdown'] as const
    for (const e of events) window.addEventListener(e, touch, { passive: true, capture: true })
    return () => {
      for (const e of events) window.removeEventListener(e, touch, { capture: true })
    }
  }, [ref])

  useEffect(() => {
    if (!idle) {
      idleSince.current = 0
      return
    }
    idleSince.current = performance.now()
    let lastAuto = 0
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = setInterval(() => {
      const el = ref.current
      if (!el || el.scrollTop < 2) return
      const now = performance.now()
      if (now - idleSince.current < IDLE_MS || now - lastInput.current < HANDS_OFF_MS || now - lastAuto < 1200) return
      lastAuto = now
      el.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
    }, CHECK_MS)
    return () => clearInterval(id)
  }, [ref, idle])
}
