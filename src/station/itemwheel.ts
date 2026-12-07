import { create } from 'zustand'
import { beat, flick, draw, HAND, onBalcony, pickItem, type ItemId } from './balconystate'

/**
 * The item wheel's behaviour (ItemWheel.tsx draws it). On the terrace, `I`
 * opens it (press again to close) and so does holding `Q`: let go on a slot to
 * take it. Five slots, picked by the mouse or the keys 1 to 5. While it is
 * open the world slows (balcony.tsx), you stop walking and the mouse steers
 * the wheel instead of the view. A tap of `Q` with something lit draws on it;
 * with empty hands it opens the wheel. `R` taps the ash or flicks the butt.
 */

export const ITEMS: { id: ItemId; label: string; verb: string }[] = [
  { id: 'cigarette', label: 'Cigarette', verb: 'Light one' },
  { id: 'cigar', label: 'Cigar', verb: 'Cut and light' },
  { id: 'whiskey', label: 'Whiskey', verb: 'Sip' },
  { id: 'vape', label: 'Vape cart', verb: 'Take a hit' },
  { id: 'bottle', label: 'Bottle', verb: 'Pour a measure' },
]

/** How far the steering dot can go, and how far from the middle counts as pointing at a slot (px). */
export const WHEEL_REACH = 118
const DEAD = 34
const HOLD_MS = 220

export const useWheel = create<{ open: boolean; hover: number; cx: number; cy: number }>(() => ({ open: false, hover: -1, cx: 0, cy: 0 }))
export const wheelOpen = () => useWheel.getState().open

let qDownAt = 0
let qHeld = false
let heldOpened = false

export function openWheel() {
  if (useWheel.getState().open) return
  useWheel.setState({ open: true, hover: -1, cx: 0, cy: 0 })
  beat('open')
}

export function closeWheel() {
  if (!useWheel.getState().open) return
  useWheel.setState({ open: false, hover: -1 })
  beat('close')
}

export function commitWheel(i = useWheel.getState().hover) {
  const it = ITEMS[i]
  closeWheel()
  if (it) pickItem(it.id)
}

/** Move the steering dot by (dx, dy) in px from where it was, or put it at (x, y) from the centre. */
export function aimWheel(dx: number, dy: number, absolute: boolean) {
  const w = useWheel.getState()
  let x = absolute ? dx : w.cx + dx
  let y = absolute ? dy : w.cy + dy
  const len = Math.hypot(x, y)
  if (len > WHEEL_REACH) {
    x = (x / len) * WHEEL_REACH
    y = (y / len) * WHEEL_REACH
  }
  const hover = len < DEAD ? -1 : Math.round((((Math.atan2(y, x) + Math.PI / 2) / (Math.PI * 2)) * ITEMS.length + ITEMS.length) % ITEMS.length) % ITEMS.length
  if (hover !== w.hover && hover >= 0) beat('tick')
  useWheel.setState({ cx: x, cy: y, hover })
}

/** Called every frame: holding Q long enough opens the wheel. */
export function wheelTick(now: number) {
  if (qHeld && !heldOpened && !wheelOpen() && now - qDownAt > HOLD_MS) {
    heldOpened = true
    openWheel()
  }
}

/** The balcony's keys. True when the key was ours (the caller then keeps it from the app's own shortcuts). */
export function balconyKey(k: string, down: boolean, repeat: boolean, now: number): boolean {
  if (!onBalcony()) {
    if (wheelOpen()) closeWheel()
    qHeld = heldOpened = false
    return false
  }
  if (k === 'q') {
    if (down) {
      if (!repeat) {
        qDownAt = now
        qHeld = true
        heldOpened = false
      }
    } else {
      const wasHeld = qHeld
      qHeld = false
      if (!wasHeld) return true
      if (heldOpened) {
        heldOpened = false
        commitWheel()
      } else if (wheelOpen()) commitWheel()
      else if (HAND.smoke) draw()
      else openWheel()
    }
    return true
  }
  if (!down) return false
  if (k === 'i') {
    if (!repeat) (wheelOpen() ? closeWheel : openWheel)()
    return true
  }
  if (k === 'r') {
    if (!repeat && !wheelOpen()) flick()
    return true
  }
  if (wheelOpen() && k.length === 1 && k >= '1' && k <= String(ITEMS.length)) {
    if (!repeat) commitWheel(Number(k) - 1)
    return true
  }
  return false
}
