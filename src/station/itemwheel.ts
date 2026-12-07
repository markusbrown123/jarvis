import { create } from 'zustand'
import { beat, pickItem, type ItemId } from './balconystate'

/**
 * The item wheel's behaviour (wheelhud.tsx draws it, a ring of segments like
 * a game's weapon wheel). On foot, hold `Tab`, steer the mouse towards a
 * segment and let go to take it; or tap `Tab` to leave it open and pick with
 * a click or the keys 1 to 5. `Tab` again or `Esc` closes
 * it. While it is open you stand still and the mouse steers the wheel, not
 * the view (walk.tsx).
 */

export const ITEMS: { id: ItemId; label: string }[] = [
  { id: 'cigarette', label: 'Cigarette' },
  { id: 'whiskey', label: 'Whiskey' },
  { id: 'bottle', label: 'Johnnie Walker' },
  { id: 'vape', label: 'Cart' },
  { id: 'bong', label: 'Bong' },
]

/** The ring's geometry (px): the steering dot stays inside the hub, the slots are the segments round it. */
export const WHEEL_HUB = 66
export const WHEEL_OUTER = 168
/** How far the steering dot can go, and how far from the middle counts as pointing at a slot (px). */
export const WHEEL_REACH = 58
const DEAD = 20
/** Held at least this long, letting go of Tab takes the slot; a quicker tap leaves the wheel open. */
const HOLD_MS = 220

export const useWheel = create<{ open: boolean; hover: number; cx: number; cy: number }>(() => ({ open: false, hover: -1, cx: 0, cy: 0 }))
export const wheelOpen = () => useWheel.getState().open

let tabDownAt = 0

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

/** The wheel's keys. True when the key was ours (the caller then keeps it from the app's own shortcuts). */
export function wheelKey(e: KeyboardEvent, down: boolean): boolean {
  const k = e.key.toLowerCase()
  if (k === 'tab') {
    if (down) {
      if (e.repeat) return true
      if (wheelOpen()) commitWheel()
      else {
        tabDownAt = e.timeStamp
        openWheel()
      }
    } else if (wheelOpen() && e.timeStamp - tabDownAt > HOLD_MS) commitWheel()
    return true
  }
  if (!down || !wheelOpen()) return false
  if (k === 'escape') {
    closeWheel()
    return true
  }
  if (k.length === 1 && k >= '1' && k <= String(ITEMS.length)) {
    if (!e.repeat) commitWheel(Number(k) - 1)
    return true
  }
  return false
}
