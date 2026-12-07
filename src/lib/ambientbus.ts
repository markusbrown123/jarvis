/**
 * The one gain every ambient sound ends in. The bed, the pool's water and the
 * terrace's small sounds each live in an AudioContext of their own (a node
 * cannot cross contexts), so each ends in a bus made here, and every bus is
 * driven from the same place: the Ambient slider scales it, mute, the master
 * mute and music take it to zero, and a bus made later starts where the
 * others are. Nothing ambient connects to a destination any other way.
 */

type Bus = { ctx: BaseAudioContext; gain: GainNode; trim: number; cap: number }

const buses = new Set<Bus>()
let level = 0
let quiet = true

/** Seconds a mute or slider move takes to settle (the time constant, so about seven of these to inaudible). */
export const BUS_TAU = 0.15

const target = (b: Bus) => (quiet || level <= 0 ? 0 : Math.min(b.cap, level * b.trim))

function drive(b: Bus, tau: number) {
  const p = b.gain.gain
  const t = b.ctx.currentTime
  // Anchor where the gain is now: an earlier, still pending event would otherwise pull it back.
  p.cancelScheduledValues(t)
  p.setValueAtTime(p.value, t)
  const to = target(b)
  p.setTargetAtTime(to, t, tau)
  // setTargetAtTime only ever approaches zero.
  if (to === 0) p.setValueAtTime(0, t + tau * 8)
}

/** The slider's level (0..1) and whether anything should be heard at all; every bus follows, smoothly. */
export function setAmbientBus(nextLevel: number, nextQuiet: boolean, tau = BUS_TAU): void {
  level = nextLevel
  quiet = nextQuiet
  for (const b of buses) {
    if (b.ctx.state === 'closed') buses.delete(b)
    else drive(b, tau)
  }
}

/**
 * A bus in `ctx`, already connected to its output: connect the sound to the returned gain.
 * Its gain is the slider's level times `trim` (never above `cap`), 0 while quiet, from the first sample.
 */
export function ambientBus(ctx: BaseAudioContext, trim = 1, cap = Infinity): GainNode {
  const gain = ctx.createGain()
  const b: Bus = { ctx, gain, trim, cap }
  gain.gain.value = target(b)
  gain.connect(ctx.destination)
  buses.add(b)
  return gain
}
