/**
 * Noise for the room's own sounds (the ambient bed, the terrace's one-shots,
 * the pool), made once and shared: an AudioBuffer belongs to no context, so
 * every module that needs white, pink or brown noise gets the same buffer
 * instead of each filling its own.
 *
 * A looped buffer of coloured noise clicks once per lap if it is just cut
 * off: pink and brown noise are mostly slow movement, so the last sample and
 * the first are far apart, and the filters downstream ring on the step. These
 * are built so the end runs on into the start: the last stretch is crossfaded
 * (equal power, the two pieces being unrelated) with the stretch that would
 * have come after it, so the loop point is an ordinary place in the noise.
 */

export type NoiseKind = 'white' | 'pink' | 'brown'

/** Seconds of crossfade at the loop point. */
const FADE = 0.4

const cache = new Map<string, AudioBuffer>()

function fill(out: Float32Array, kind: NoiseKind) {
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let b3 = 0
  let b4 = 0
  let b5 = 0
  let b6 = 0
  let last = 0
  for (let i = 0; i < out.length; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'white') {
      out[i] = w
    } else if (kind === 'brown') {
      // Slightly brown, so water has body and no hiss.
      last = (last + w * 0.12) / 1.02
      out[i] = last * 3.2
    } else {
      b0 = 0.99886 * b0 + w * 0.0555179
      b1 = 0.99332 * b1 + w * 0.0750759
      b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856
      b4 = 0.55 * b4 + w * 0.5329522
      b5 = -0.7616 * b5 - w * 0.016898
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09
      b6 = w * 0.115926
    }
  }
}

/** A mono buffer of `seconds` of noise that loops without a seam, scaled by `level`. Cached per kind, length, level and sample rate. */
export function loopNoise(ctx: BaseAudioContext, kind: NoiseKind, seconds: number, level = 1): AudioBuffer {
  const key = `${kind}:${seconds}:${level}:${ctx.sampleRate}`
  const hit = cache.get(key)
  if (hit) return hit
  const n = Math.floor(ctx.sampleRate * seconds)
  const f = Math.min(Math.floor(ctx.sampleRate * FADE), n >> 1)
  const raw = new Float32Array(n + f)
  fill(raw, kind)
  const buf = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = raw[i] * level
  for (let i = 0; i < f; i++) {
    const t = ((i + 0.5) / f) * (Math.PI / 2)
    d[i] = (raw[i] * Math.sin(t) + raw[n + i] * Math.cos(t)) * level
  }
  cache.set(key, buf)
  return buf
}
