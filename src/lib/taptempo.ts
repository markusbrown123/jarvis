/** Tap tempo: the tempo from the last few taps, for the Music pill's popover (ui/BeatDock.tsx). Times are milliseconds. */

/** No tap for this long and the next one starts a fresh count. */
export const TAP_IDLE_MS = 2000
/** The tempo is only handed to the beat clock once this many taps are in; the average runs over at most TAP_MAX. */
export const TAP_MIN = 4
export const TAP_MAX = 8
/** Taps closer than this are one press counted twice. */
const TAP_DEBOUNCE_MS = 60
/** The range the beat tracker works in (beat.ts); a tap at half or double time is folded into it. */
const LO = 60
const HI = 200

export interface TapResult {
  /** The taps kept, newest last: pass them back with the next tap. */
  taps: number[]
  /** Tempo from the average gap between the kept taps; 0 until there are two. */
  bpm: number
  /** Enough taps (TAP_MIN) for the tempo to be trusted. */
  steady: boolean
}

export function addTap(taps: readonly number[], now: number): TapResult {
  const last = taps[taps.length - 1]
  if (last !== undefined && now - last < TAP_DEBOUNCE_MS && now >= last) {
    return { taps: [...taps], bpm: tempo(taps), steady: taps.length >= TAP_MIN }
  }
  const kept = last !== undefined && now - last <= TAP_IDLE_MS && now > last ? taps : []
  const next = [...kept, now].slice(-TAP_MAX)
  return { taps: next, bpm: tempo(next), steady: next.length >= TAP_MIN }
}

function tempo(taps: readonly number[]): number {
  if (taps.length < 2) return 0
  const gap = (taps[taps.length - 1] - taps[0]) / (taps.length - 1)
  if (!(gap > 0)) return 0
  let bpm = 60000 / gap
  while (bpm < LO) bpm *= 2
  while (bpm > HI) bpm /= 2
  return bpm
}
