import { create } from 'zustand'
import { beat, HAND, selectItem, type ItemId } from './balconystate'
import { setSlowmo } from './timescale'

/**
 * The item wheel's behaviour (wheelhud.tsx draws it, a ring of segments like
 * a game's weapon wheel). On foot, hold `Tab`, steer the mouse towards a
 * segment and let go to take it; or tap `Tab` to leave it open and pick with
 * a click or the keys 1 to 5. `Tab` again or `Esc` closes it. Taking a slot
 * only equips the item, taking the equipped one again puts it away; the wheel
 * never uses anything (balconystate.ts). While it is open the world runs in
 * slow motion (timescale.ts), you stand still and the mouse steers the wheel,
 * not the view (walk.tsx).
 */

export const ITEMS: { id: ItemId; label: string }[] = [
  { id: 'cigarette', label: 'Cigarette' },
  { id: 'whiskey', label: 'Whiskey' },
  { id: 'bottle', label: 'Johnnie Walker' },
  { id: 'vape', label: 'Cart' },
  { id: 'cigar', label: 'Cigar' },
]

/** The ring's geometry (px, before the HUD fits it to the screen): the hub in the middle, the slots are the segments round it. */
export const WHEEL_HUB = 92
export const WHEEL_OUTER = 218
/** How far the steering dot can go, and how far from the middle counts as pointing at a slot (px). */
export const WHEEL_REACH = 64
const DEAD_IN = 22
const DEAD_OUT = 12
/** A slot is kept until the pointer is this far (in slots) past its edge, so the lit one never flickers on a border. */
const STICKY = 0.14
/** Held at least this long, letting go of Tab takes the slot; a quicker tap leaves the wheel open. */
const HOLD_MS = 220

export const useWheel = create<{ open: boolean; hover: number; picked: number; equipped: ItemId | null; cx: number; cy: number }>(() => ({ open: false, hover: -1, picked: -1, equipped: null, cx: 0, cy: 0 }))
export const wheelOpen = () => useWheel.getState().open

let tabDownAt = 0

export function openWheel() {
  if (useWheel.getState().open) return
  useWheel.setState({ open: true, hover: -1, picked: -1, equipped: HAND.equipped, cx: 0, cy: 0 })
  setSlowmo(true)
  beat('open')
}

/** `picked` is the slot being taken, so the HUD can settle on it while it fades. */
export function closeWheel(picked = -1) {
  if (!useWheel.getState().open) return
  useWheel.setState({ open: false, hover: -1, picked })
  setSlowmo(false)
  beat('close')
}

export function commitWheel(i = useWheel.getState().hover) {
  const it = ITEMS[i]
  closeWheel(it ? i : -1)
  if (!it) return
  selectItem(it.id)
  useWheel.setState({ equipped: HAND.equipped })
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
  const n = ITEMS.length
  const at = ((((Math.atan2(y, x) + Math.PI / 2) / (Math.PI * 2)) * n) % n + n) % n
  let hover = w.hover
  if (Math.min(len, WHEEL_REACH) < (hover >= 0 ? DEAD_OUT : DEAD_IN)) hover = -1
  else if (hover < 0 || Math.abs(((at - hover + n * 1.5) % n) - n / 2) > 0.5 + STICKY) hover = Math.round(at) % n
  if (hover !== w.hover && hover >= 0) beat('tick')
  useWheel.setState({ cx: x, cy: y, hover })
}

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __wheel: unknown }).__wheel = { useWheel, openWheel, closeWheel, commitWheel, aimWheel }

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
