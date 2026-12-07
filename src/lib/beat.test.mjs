// node --test src/lib/beat.test.mjs — the beat tracker finds the tempo of made-up drum spectra, locks its clock to the kicks and ticks every quarter beat; silence and steady noise give no clock.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, g
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  g = await vite.ssrLoadModule('/src/lib/beat.ts')
})
after(() => vite.close())

const BINS = 512
const SR = 48000

function rng(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

// A drum loop: kick on every beat, snare on 2 and 4, hats on the eighths, over room noise.
function spectrum(t, bpm, rand, { kick = true, noise = 14 } = {}) {
  const beat = 60 / bpm
  const out = new Uint8Array(BINS)
  for (let i = 0; i < BINS; i++) out[i] = 55 + rand() * noise
  const since = (every, offset = 0) => (((t - offset) % every) + every) % every
  if (kick) {
    const k = since(beat)
    if (k < 0.12) for (let i = 1; i < 5; i++) out[i] = Math.max(out[i], 235 * Math.exp(-k / 0.05))
  }
  const sn = since(beat * 2, beat)
  if (sn < 0.1) for (let i = 6; i < 40; i++) out[i] = Math.max(out[i], 200 * Math.exp(-sn / 0.04))
  const hat = since(beat / 2, beat / 4)
  if (hat < 0.04) for (let i = 60; i < 200; i++) out[i] = Math.max(out[i], 170 * Math.exp(-hat / 0.02))
  return out
}

function run(bpm, seconds, { kick = true, seed = 7, jitter = true } = {}) {
  const tracker = new g.BeatTracker(SR, BINS)
  const rand = rng(seed)
  const beats = []
  const ticks = []
  let t = 100
  const frames = []
  while (t < 100 + seconds) {
    const f = tracker.push(spectrum(t, bpm, rand, { kick }), t)
    frames.push(f)
    if (f.beat) beats.push(t)
    for (let i = 0; i < f.ticks; i++) ticks.push(t)
    t += jitter ? 0.012 + rand() * 0.012 : 1 / 60
  }
  return { tracker, frames, beats, ticks, end: t }
}

test('finds the tempo of a steady loop', () => {
  for (const bpm of [90, 120, 128, 140]) {
    const { frames } = run(bpm, 14)
    const last = frames.at(-1)
    assert.ok(last.locked, `${bpm}: locked`)
    assert.ok(Math.abs(last.bpm - bpm) < bpm * 0.03, `${bpm}: got ${last.bpm.toFixed(1)}`)
  }
})

test('ticks four times a beat, and the beat lands on the kick', () => {
  const bpm = 120
  const { beats, ticks, end } = run(bpm, 20)
  const period = 60 / bpm
  const lateTicks = ticks.filter((t) => t > 100 + 10)
  const rate = lateTicks.length / (end - 110)
  assert.ok(Math.abs(rate - 4 / period) < 0.6, `quarter-beat ticks per second ${rate.toFixed(2)}`)
  const lateBeats = beats.filter((t) => t > 100 + 10)
  assert.ok(lateBeats.length > 12)
  for (const b of lateBeats) {
    const off = (((b - 100) % period) + period) % period
    const err = Math.min(off, period - off)
    assert.ok(err < 0.06, `beat tick ${err.toFixed(3)}s from the kick`)
  }
})

test('reports hits per band: the kick is bass, the hats are highs', () => {
  const { frames } = run(120, 8)
  const sum = (k) => frames.reduce((n, f) => n + (f.onset[k] > 0 ? 1 : 0), 0)
  assert.ok(sum('bass') > 8 && sum('bass') < 20, `bass hits ${sum('bass')}`)
  assert.ok(sum('high') > 8, `high hits ${sum('high')}`)
})

test('silence and steady noise never start a clock', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  const rand = rng(3)
  let locked = 0
  let ticks = 0
  for (let t = 0; t < 20; t += 1 / 60) {
    const spec = new Uint8Array(BINS)
    for (let i = 0; i < BINS; i++) spec[i] = 60 + rand() * 12
    const f = tracker.push(spec, t)
    locked += f.locked ? 1 : 0
    ticks += f.ticks
  }
  assert.equal(locked, 0)
  assert.equal(ticks, 0)
})

test('the clock stops when the music does', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  const rand = rng(11)
  let t = 0
  for (; t < 12; t += 1 / 60) tracker.push(spectrum(t, 120, rand), t)
  assert.ok(tracker.push(spectrum(t, 120, rand), t).locked)
  let ticksAfter = 0
  for (const end = t + 8; t < end; t += 1 / 60) {
    const f = tracker.push(new Uint8Array(BINS), t)
    if (t > end - 3) ticksAfter += f.ticks
  }
  assert.equal(ticksAfter, 0)
})

test('a gap in the audio starts again instead of ticking through it', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  const rand = rng(5)
  let t = 0
  for (; t < 12; t += 1 / 60) tracker.push(spectrum(t, 120, rand), t)
  const f = tracker.push(spectrum(t + 5, 120, rand), t + 5)
  assert.equal(f.locked, false)
  assert.equal(f.ticks, 0)
})

test('sensitivity: a faint loop is caught high and missed low', () => {
  const faint = (s) => {
    const tracker = new g.BeatTracker(SR, BINS)
    tracker.sensitivity = s
    const rand = rng(9)
    let hits = 0
    for (let t = 0; t < 10; t += 1 / 60) {
      const spec = spectrum(t, 120, rand, { noise: 6 })
      for (let i = 0; i < BINS; i++) spec[i] = 55 + (spec[i] - 55) * 0.18
      hits += tracker.push(spec, t).onset.bass > 0 ? 1 : 0
    }
    return hits
  }
  assert.ok(faint(1) > faint(0), `high ${faint(1)} vs low ${faint(0)}`)
})
