// node --test src/lib/noisebuf.test.mjs — the room's looped noise has no seam: the step where the end runs into the start is an ordinary step, not a click.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, loopNoise
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  ;({ loopNoise } = await vite.ssrLoadModule('/src/lib/noisebuf.ts'))
})
after(() => vite.close())

const ctx = (rate) => ({
  sampleRate: rate,
  createBuffer: (_ch, length, sampleRate) => {
    const data = new Float32Array(length)
    return { length, sampleRate, duration: length / sampleRate, getChannelData: () => data }
  },
})

/** The loop-point step against the rms of the steps inside the buffer. */
function seamRatio(buf) {
  const d = buf.getChannelData(0)
  let sum = 0
  for (let i = 1; i < d.length; i++) sum += (d[i] - d[i - 1]) ** 2
  const rms = Math.sqrt(sum / (d.length - 1))
  return Math.abs(d[0] - d[d.length - 1]) / rms
}

for (const kind of ['white', 'pink', 'brown']) {
  test(`${kind} noise loops without a click`, () => {
    let worst = 0
    for (let k = 0; k < 12; k++) {
      // A new length each time so the cache hands back a fresh buffer.
      const buf = loopNoise(ctx(8000), kind, 3 + k * 0.01)
      worst = Math.max(worst, seamRatio(buf))
    }
    assert.ok(worst < 7, `the loop point steps ${worst.toFixed(1)}x a normal step`)
  })
}

test('the buffer is the length asked for, scaled (the crossfade can swell it by at most the square root of two), and cached', () => {
  const a = loopNoise(ctx(8000), 'white', 2, 0.3)
  assert.equal(a.length, 16000)
  assert.ok(a.getChannelData(0).every((v) => Math.abs(v) <= 0.3 * Math.SQRT2 + 1e-6))
  assert.equal(loopNoise(ctx(8000), 'white', 2, 0.3), a)
})
