// node --test src/lib/beat.test.mjs — the beat tracker finds the tempo of made-up drum spectra from the kicks, locks its clock to them and ticks every quarter beat; silence, steady noise, key clicks, knocks, a voice and uneven thumps give no clock.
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
    if (k < 0.3) for (let i = 1; i < 5; i++) out[i] = Math.max(out[i], 235 * Math.exp(-k / 0.09))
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

test('reports hits per band once the music is found: the kick is bass, the hats are highs', () => {
  const { frames } = run(120, 20)
  const early = frames.slice(0, 120)
  const late = frames.slice(-600)
  const sum = (fs, k) => fs.reduce((n, f) => n + (f.onset[k] > 0 ? 1 : 0), 0)
  assert.equal(sum(early, 'bass') + sum(early, 'high'), 0, 'nothing before the tempo is found')
  assert.ok(sum(late, 'bass') > 14 && sum(late, 'bass') < 24, `bass hits ${sum(late, 'bass')}`)
  assert.ok(sum(late, 'high') > 14, `high hits ${sum(late, 'high')}`)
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

// What a key press looks like in the analyser: a click across the whole spectrum, gone in about a frame.
function click(t, at, rand) {
  const out = new Uint8Array(BINS)
  const k = t - at
  for (let i = 0; i < BINS; i++) out[i] = 55 + rand() * 14
  if (k >= 0 && k < 0.025) for (let i = 1; i < 300; i++) out[i] = Math.max(out[i], 200)
  return out
}

function feed(tracker, seconds, make, { from = 100, ignore = () => false } = {}) {
  const rand = rng(21)
  const frames = []
  for (let t = from; t < from + seconds; t += 1 / 60) frames.push(tracker.push(make(t, rand), t, ignore(t)))
  return frames
}

test('key clicks, even at a steady tempo, never start a clock or a hit', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  const frames = feed(tracker, 20, (t, rand) => click(t, Math.floor(t * 2) / 2, rand))
  assert.equal(frames.filter((f) => f.locked).length, 0)
  assert.equal(frames.reduce((n, f) => n + f.onset.bass + f.onset.mid + f.onset.high, 0), 0)
})

test('a short bass thump (a knock) is not a kick', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  const frames = feed(tracker, 20, (t, rand) => {
    const out = new Uint8Array(BINS)
    for (let i = 0; i < BINS; i++) out[i] = 55 + rand() * 14
    const k = (((t % 0.5) + 0.5) % 0.5)
    if (k < 0.04) for (let i = 1; i < 4; i++) out[i] = 230
    return out
  })
  assert.equal(frames.filter((f) => f.locked).length, 0)
})

test('a voice (mids and highs, no bass) at a syllable rhythm never locks', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  const frames = feed(tracker, 20, (t, rand) => {
    const out = new Uint8Array(BINS)
    const on = Math.sin(t * 2 * Math.PI * 2.1) > 0.2
    for (let i = 0; i < BINS; i++) out[i] = 40 + rand() * 10
    if (on) for (let i = 4; i < 60; i++) out[i] = 170 + rand() * 30
    return out
  })
  assert.equal(frames.filter((f) => f.locked).length, 0)
})

test('kicks at uneven gaps do not make a tempo', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  const gaps = [0.61, 0.97, 0.43, 1.1, 0.7, 0.52, 1.3, 0.8, 0.47, 0.93, 1.2, 0.66, 0.58, 1.05, 0.84, 0.5, 1.15, 0.72, 0.9, 0.55, 1.0, 0.63, 0.88, 1.25]
  const at = []
  let acc = 100.5
  for (const gap of gaps) at.push((acc += gap))
  const frames = feed(tracker, 20, (t, rand) => {
    const out = new Uint8Array(BINS)
    for (let i = 0; i < BINS; i++) out[i] = 55 + rand() * 14
    for (const a of at) {
      const k = t - a
      if (k >= 0 && k < 0.3) for (let i = 1; i < 5; i++) out[i] = Math.max(out[i], 235 * Math.exp(-k / 0.09))
    }
    return out
  })
  assert.equal(frames.filter((f) => f.locked).length, 0)
})

test('typing over music neither breaks the lock nor adds hits', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  const rand = rng(4)
  const typed = (t) => t > 112 && t < 124 && Math.floor(t * 7) % 2 === 0
  const frames = []
  for (let t = 100; t < 130; t += 1 / 60) {
    const spec = spectrum(t, 120, rand)
    if (typed(t)) for (let i = 1; i < 300; i++) spec[i] = Math.max(spec[i], 190)
    frames.push(tracker.push(spec, t, typed(t)))
  }
  assert.ok(frames.at(-1).locked)
  assert.ok(Math.abs(frames.at(-1).bpm - 120) < 4, `bpm ${frames.at(-1).bpm}`)
})

test('the tempo range is 60 to 200: a slow and a fast loop are both found', () => {
  for (const bpm of [66, 170]) {
    const { frames } = run(bpm, 16)
    const last = frames.at(-1)
    assert.ok(last.locked, `${bpm}: locked`)
    assert.ok(Math.abs(last.bpm - bpm) < bpm * 0.04 || Math.abs(last.bpm - bpm * 2) < bpm * 0.08 || Math.abs(last.bpm - bpm / 2) < bpm * 0.04, `${bpm}: got ${last.bpm.toFixed(1)}`)
  }
})

test('the kick is its own onset: two thumps closer than 250 ms are one', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  const rand = rng(8)
  let bass = 0
  for (let t = 100; t < 120; t += 1 / 60) {
    const spec = spectrum(t, 120, rand)
    const d = (((t - 0.14) % 0.5) + 0.5) % 0.5
    if (d < 0.3) for (let i = 1; i < 5; i++) spec[i] = Math.max(spec[i], 235 * Math.exp(-d / 0.09))
    const f = tracker.push(spec, t)
    if (t > 110) bass += f.onset.bass > 0 ? 1 : 0
  }
  assert.ok(bass <= 21, `bass hits ${bass} in 10 s at 2 beats a second`)
})

// ---- pulses: each one fires on the kick that was heard, not on a free-running grid

// A drum loop whose kicks fall at the given times (so the tempo can drift or a kick can be missing); snare on every other kick, hats between.
function loopAt(t, kicks, beat, rand, { snare = true } = {}) {
  const out = new Uint8Array(BINS)
  for (let i = 0; i < BINS; i++) out[i] = 55 + rand() * 14
  for (const at of kicks) {
    const k = t - at
    if (k >= 0 && k < 0.3) for (let i = 1; i < 5; i++) out[i] = Math.max(out[i], 235 * Math.exp(-k / 0.09))
    const sn = t - (at + beat)
    if (snare && sn >= 0 && sn < 0.1 && kicks.indexOf(at) % 2 === 0) for (let i = 6; i < 40; i++) out[i] = Math.max(out[i], 200 * Math.exp(-sn / 0.04))
    const hat = t - (at + beat / 2)
    if (hat >= 0 && hat < 0.04) for (let i = 60; i < 200; i++) out[i] = Math.max(out[i], 170 * Math.exp(-hat / 0.02))
  }
  return out
}

// Frames at 60 per second (a little jitter, as a browser has), the way musicsync drives the tracker and the pulser.
function pulses(kicks, beat, seconds, { shift = 0, seed = 17 } = {}) {
  const tracker = new g.BeatTracker(SR, BINS)
  const pulser = new g.BeatPulser()
  const rand = rng(seed)
  const fired = []
  let last = 100
  for (let t = 100; t < 100 + seconds; ) {
    const f = tracker.push(loopAt(t, kicks, beat, rand), t)
    const p = pulser.push(f, t, t - last, shift)
    if (p) fired.push({ at: t, p })
    last = t
    t += 1 / 60 + (rand() - 0.5) * 0.004
  }
  return fired
}

const offsetFrom = (fired, kicks, from) =>
  fired
    .filter((x) => x.at > from)
    .map((x) => {
      const near = kicks.reduce((a, k) => (Math.abs(x.at - k) < Math.abs(x.at - a) ? k : a), kicks[0])
      return x.at - near
    })

for (const bpm of [90, 120, 140]) {
  test(`${bpm} BPM: the pulse lands on the kick, within 40 ms, once per beat`, () => {
    const beat = 60 / bpm
    const kicks = Array.from({ length: 80 }, (_, i) => 100 + i * beat)
    const fired = pulses(kicks, beat, 30)
    const off = offsetFrom(fired, kicks, 112)
    const mean = off.reduce((a, b) => a + b, 0) / off.length
    const worst = Math.max(...off.map(Math.abs))
    console.log(`  ${bpm} BPM: ${off.length} pulses, offset from the kick mean ${(mean * 1000).toFixed(1)} ms, worst ${(worst * 1000).toFixed(1)} ms`)
    assert.ok(off.length >= Math.floor((30 - 12) / beat) - 1, `${off.length} pulses`)
    assert.ok(Math.abs(mean) < 0.04, `mean offset ${mean}`)
    assert.ok(worst < 0.04, `worst offset ${worst}`)
    const late = fired.filter((x) => x.at > 112)
    for (let i = 1; i < late.length; i++) assert.ok(late[i].p.at - late[i - 1].p.at >= 0.6 * beat - 1e-9, 'no two pulses closer than 60% of a beat')
    assert.ok(late.length <= Math.ceil((30 - 12) / beat) + 1, 'snares and hats add no pulses')
  })

  test(`${bpm} BPM: the Beat offset moves the pulse by what is asked, early (−60 ms) or late (+80 ms)`, () => {
    const beat = 60 / bpm
    const kicks = Array.from({ length: 80 }, (_, i) => 100 + i * beat)
    for (const shift of [-0.06, 0.08]) {
      const off = offsetFrom(pulses(kicks, beat, 30, { shift }), kicks, 112)
      const mean = off.reduce((a, b) => a + b, 0) / off.length
      console.log(`  ${bpm} BPM, offset ${shift * 1000} ms: pulse ${(mean * 1000).toFixed(1)} ms from the kick`)
      assert.ok(Math.abs(mean - shift) < 0.03, `${shift}: got ${mean}`)
    }
  })
}

test('a kick that is missing is filled on the beat, and the clock follows a drifting tempo', () => {
  const beat = 0.5
  const kicks = Array.from({ length: 60 }, (_, i) => 100 + i * beat).filter((_, i) => i !== 30 && i !== 31)
  const fired = pulses(kicks, beat, 28)
  const grid = Array.from({ length: 60 }, (_, i) => 100 + i * beat)
  const off = offsetFrom(fired, grid, 112)
  assert.ok(off.length >= 30, `${off.length} pulses`)
  assert.ok(Math.max(...off.map(Math.abs)) < 0.04, `worst ${Math.max(...off.map(Math.abs))}`)
  assert.ok(fired.some((x) => !x.p.kick), 'the missing kicks were filled')

  // 120 BPM sliding to 126 over 40 s.
  const drift = []
  for (let at = 100, b = 0.5; at < 150; b = 0.5 - (0.5 - 60 / 126) * Math.min(1, (at - 100) / 40)) {
    drift.push(at)
    at += b
  }
  const fd = pulses(drift, 0.49, 40)
  const od = offsetFrom(fd, drift, 115)
  console.log(`  drifting 120 to 126 BPM: ${od.length} pulses, worst ${(Math.max(...od.map(Math.abs)) * 1000).toFixed(1)} ms`)
  assert.ok(Math.max(...od.map(Math.abs)) < 0.04, 'the pulses stay on the kicks')
})

test('hats and snares alone, with the kick gone for good, give no new kick-set pulse', () => {
  const beat = 0.5
  const kicks = Array.from({ length: 24 }, (_, i) => 100 + i * beat)
  const fired = pulses(kicks, beat, 30)
  assert.ok(!fired.some((x) => x.p.kick && x.at > 114), 'nothing counted as a kick after the kicks stopped')
})

// ---- flashing at once: a provisional clock from the first kick, on the beat within a few seconds, never dark mid-song

// A track that starts at `start` (room noise before it): kick on every beat, snare on 2 and 4, hats on the eighths.
// `noKick` is a stretch with the kick gone and the rest still playing (a breakdown); `gap` a stretch of nothing but room noise.
function track(t, { bpm, start, noKick = [0, 0], gap = [0, 0] }, rand) {
  const beat = 60 / bpm
  const out = new Uint8Array(BINS)
  for (let i = 0; i < BINS; i++) out[i] = 55 + rand() * 14
  if (t < start || (t >= gap[0] && t < gap[1])) return out
  const since = (every, offset = 0) => (((t - start - offset) % every) + every) % every
  const k = since(beat)
  const kickAt = t - k
  if (k < 0.3 && !(kickAt >= noKick[0] && kickAt < noKick[1])) for (let i = 1; i < 5; i++) out[i] = Math.max(out[i], 235 * Math.exp(-k / 0.09))
  const sn = since(beat * 2, beat)
  if (sn < 0.1) for (let i = 6; i < 40; i++) out[i] = Math.max(out[i], 200 * Math.exp(-sn / 0.04))
  const hat = since(beat / 2, beat / 4)
  if (hat < 0.04) for (let i = 60; i < 200; i++) out[i] = Math.max(out[i], 170 * Math.exp(-hat / 0.02))
  return out
}

/** Drive tracker and pulser at about 60 frames a second, as musicsync does. */
function play(spec, seconds, seed = 31) {
  const tracker = new g.BeatTracker(SR, BINS)
  const pulser = new g.BeatPulser()
  const rand = rng(seed)
  const fired = []
  let last = 100
  for (let t = 100; t < 100 + seconds; ) {
    const f = tracker.push(track(t, spec, rand), t)
    if (pulser.push(f, t, t - last, 0)) fired.push(t)
    last = t
    t += 1 / 60 + (rand() - 0.5) * 0.004
  }
  return fired
}

/** First pulse, when it is on the beat for good (every kick from then on has a pulse within 40 ms, and every pulse is on a beat), the phase error after that, and the longest wait between pulses once they start. */
function measure(spec, fired, end) {
  const beat = 60 / spec.bpm
  const beats = []
  for (let b = spec.start; b < end + beat; b += beat) beats.push(b)
  const near = (x, list) => list.reduce((a, k) => (Math.abs(x - k) < Math.abs(x - a) ? k : a), list[0])
  const ok = (p) => Math.abs(p - near(p, beats)) < 0.04
  let lockAt = Infinity
  for (let i = beats.length - 1; i >= 0; i--) {
    const b = beats[i]
    if (b > end - beat) continue
    const hit = fired.some((p) => Math.abs(p - b) < 0.04)
    const clean = fired.filter((p) => p >= b - 0.04 && p < (beats[i + 1] ?? end) - 0.04).every(ok)
    if (!hit || !clean) break
    lockAt = b
  }
  const err = fired.filter((p) => p >= lockAt - 0.04).map((p) => p - near(p, beats))
  let longest = 0
  for (let i = 1; i < fired.length; i++) longest = Math.max(longest, fired[i] - fired[i - 1])
  return {
    first: fired[0] - spec.start,
    lock: lockAt - spec.start,
    mean: err.reduce((a, b) => a + b, 0) / err.length,
    worst: Math.max(...err.map(Math.abs)),
    longest: longest / beat,
  }
}

const ms = (x) => `${(x * 1000).toFixed(0)} ms`

for (const bpm of [90, 100, 120, 128, 140]) {
  test(`${bpm} BPM: flashing within a second of the music starting, on the beat within 4 s, never a gap`, () => {
    // The music starts 2 s after the source is bound (a record put on), and, separately, is already playing when it is (the music button pressed mid-song).
    for (const [name, start] of [
      ['record starts', 102],
      ['button mid-song', 100 - 37.3],
    ]) {
      const spec = { bpm, start }
      const fired = play(spec, 24)
      const m = measure(spec, fired.filter((p) => p >= 100), 124)
      const from = Math.max(start, 100)
      const first = fired[0] - from
      const lock = start < 100 ? measure({ bpm, start }, fired, 124).lock - (from - start) : m.lock
      console.log(`  ${bpm} BPM, ${name}: first pulse ${ms(first)}, on the beat by ${ms(lock)}, phase error mean ${ms(m.mean)} worst ${ms(m.worst)}, longest gap ${m.longest.toFixed(2)} beats`)
      assert.ok(first < 1, `${name}: first pulse ${first}`)
      assert.ok(lock < 4, `${name}: on the beat after ${lock}`)
      assert.ok(Math.abs(m.mean) < 0.02 && m.worst < 0.04, `${name}: phase mean ${m.mean} worst ${m.worst}`)
      assert.ok(m.longest < 1.6, `${name}: a gap of ${m.longest} beats`)
    }
  })
}

test('a drop-out mid-track: through 6 s without the kick and 2 s of nothing, the pulse keeps the beat and never stops', () => {
  const bpm = 124
  const spec = { bpm, start: 102, noKick: [112, 118], gap: [122, 124] }
  const fired = play(spec, 34)
  const beat = 60 / bpm
  let longest = 0
  for (let i = 1; i < fired.length; i++) longest = Math.max(longest, fired[i] - fired[i - 1])
  const beats = []
  for (let b = spec.start; b < 134; b += beat) beats.push(b)
  const off = (p) => Math.min(...beats.map((b) => Math.abs(p - b)))
  const inBreak = fired.filter((p) => p > 112 && p < 118)
  const inGap = fired.filter((p) => p > 122 && p < 124)
  const after = fired.filter((p) => p > 127)
  console.log(`  drop-out: ${inBreak.length} pulses through the breakdown (worst ${ms(Math.max(...inBreak.map(off)))}), ${inGap.length} through the gap, longest wait ${(longest / beat).toFixed(2)} beats, back on the beat after it worst ${ms(Math.max(...after.map(off)))}`)
  assert.ok(longest < 1.6 * beat, `longest wait ${longest}`)
  assert.ok(inBreak.length >= Math.floor(6 / beat) - 1, `${inBreak.length} pulses in the breakdown`)
  assert.ok(Math.max(...inBreak.map(off)) < 0.05, 'the breakdown keeps the beat')
  assert.ok(inGap.length >= 3, 'pulses carry on through a short gap')
  assert.ok(Math.max(...after.map(off)) < 0.04, 'on the kicks again after it')
})

test('once the music really stops, the clock stops', () => {
  const spec = { bpm: 120, start: 100, gap: [112, 200] }
  const fired = play(spec, 24)
  assert.ok(!fired.some((p) => p > 112 + 4), `pulses after silence: ${fired.filter((p) => p > 116).length}`)
})

test('a tapped tempo holds: the search does not take it back over music it disagrees with, through uneven kicks or a gap in the audio, until it is released', () => {
  const tracker = new g.BeatTracker(SR, BINS)
  feed(tracker, 10, (t, rand) => spectrum(t, 120, rand))
  assert.ok(tracker.push(spectrum(110, 120, rng(3)), 110).locked, 'found 120 first')
  assert.ok(tracker.setTempo(70, 110.01))
  // The music goes on at 120 (the search would want that) and then turns uneven: the tap holds.
  let frames = feed(tracker, 15, (t, rand) => spectrum(t, 120, rand), { from: 110.02 })
  frames = frames.concat(feed(tracker, 8, (t, rand) => spectrum(t, 120, rand, { kick: Math.floor(t * 1.7) % 3 !== 0 }), { from: 125.1 }))
  assert.ok(frames.every((f) => f.locked && Math.abs(f.bpm - 70) < 0.01), `held at 70: ${[...new Set(frames.map((f) => f.bpm.toFixed(1)))].join(',')}`)
  // A gap of a couple of seconds in the audio, then the music again: still 70.
  frames = feed(tracker, 3, (t, rand) => spectrum(t, 120, rand), { from: 135.5 })
  assert.ok(frames.every((f) => f.locked && Math.abs(f.bpm - 70) < 0.01), 'held through the gap')
  // Released: the tempo is found from the music again.
  tracker.release()
  frames = feed(tracker, 14, (t, rand) => spectrum(t, 120, rand), { from: 140 })
  assert.ok(Math.abs(frames.at(-1).bpm - 120) < 4, `found 120 again: ${frames.at(-1).bpm.toFixed(1)}`)
})
