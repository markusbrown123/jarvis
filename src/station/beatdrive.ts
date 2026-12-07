import { floorBeat } from '../lib/musicsync'
import { useHub } from '../hub/client'

/**
 * The music as a pulse, 0..1: a quick rise on every kick-locked beat and a
 * smooth fall, the one count of the bar strongest and 2, 3 and 4 softer. 0
 * whenever music sync is off or standing down. The floor pads and the room's
 * lights read it in a useFrame and add it to their own brightness; nothing
 * else in the station listens to the music. It costs nothing while it is off.
 */
export function beatPulse(): number {
  if (!floorBeat.live) return 0
  return useHub.getState().prefs.reducedMotion ? floorBeat.pulse * 0.35 : floorBeat.pulse
}
