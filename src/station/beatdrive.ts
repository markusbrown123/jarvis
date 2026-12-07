import { floorBeat } from '../lib/musicsync'
import { useHub } from '../hub/client'
import { BASE, PROJECT_RING } from './layout'

/**
 * How hard the music is hitting a pad that stands `r` metres from the
 * reactor, 0..1 (0 whenever music sync is off or standing down): the bass
 * drives the pads nearest the centre, the mids the ring of zone pads, the
 * highs the outer project pads, and every pad takes the kick on each beat
 * (the first of the bar hardest). Read it in a useFrame; it costs nothing
 * while the music is off.
 */
export function padDrive(r: number): number {
  if (!floorBeat.live) return 0
  const t = Math.min(1, Math.max(0, (r - BASE) / (PROJECT_RING - BASE)))
  const bands = t < 0.5 ? floorBeat.bass + (floorBeat.mid - floorBeat.bass) * (t * 2) : floorBeat.mid + (floorBeat.high - floorBeat.mid) * (t * 2 - 1)
  const v = Math.max(bands, floorBeat.kick)
  return useHub.getState().prefs.reducedMotion ? v * 0.35 : v
}

/** The beat as a light: 0..1, a short sharp flash on every beat (the first of the bar full strength), 0 when music sync is off or standing down. */
export function beatFlash(): number {
  if (!floorBeat.live) return 0
  return useHub.getState().prefs.reducedMotion ? floorBeat.flash * 0.35 : floorBeat.flash
}

/** The beat as a movement: 0..1, 1 on the beat and falling away through it (the first of the bar is not special here), 0 when music sync is off or standing down. */
export function beatKick(): number {
  if (!floorBeat.live) return 0
  return useHub.getState().prefs.reducedMotion ? floorBeat.kick * 0.35 : floorBeat.kick
}
