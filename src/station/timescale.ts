import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'

/**
 * Slow motion for the whole scene: the scene's clock hands every useFrame a shorter delta and a slower
 * elapsed time while it is on (the item wheel turns it on, like a game's weapon wheel), and eases back to
 * normal when it goes off. Sound and the DOM are not slowed.
 */

export const SLOWMO = 0.12
const EASE = 9

const s = { on: false, scale: 1 }
export const setSlowmo = (on: boolean) => void (s.on = on)
export const slowmoOn = () => s.on
export const timeScale = () => s.scale

export function TimeScale() {
  const clock = useThree((st) => st.clock)
  useEffect(() => {
    const get = clock.getDelta.bind(clock)
    clock.getDelta = () => {
      const real = get()
      const want = s.on ? SLOWMO : 1
      s.scale += (want - s.scale) * Math.min(1, real * EASE)
      if (Math.abs(want - s.scale) < 0.004) s.scale = want
      const dt = real * s.scale
      clock.elapsedTime -= real - dt
      return dt
    }
    return () => {
      delete (clock as { getDelta?: unknown }).getDelta
      s.scale = 1
    }
  }, [clock])
  return null
}
