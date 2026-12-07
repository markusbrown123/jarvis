/**
 * Beat tracking for the floor pads: fed one analyser spectrum per frame, it
 * finds the hits in three bands (spectral flux against an adaptive
 * threshold), estimates the tempo from how those hits repeat, and runs a beat
 * clock locked to them that ticks every quarter of a beat.
 *
 * Nothing here touches the browser: it takes magnitudes and a time, so it can
 * be tested with made-up spectra. Audio never leaves the page and is never
 * kept — only the numbers below are.
 */

export interface Bands {
  bass: number
  mid: number
  high: number
}

export interface BeatFrame {
  /** Energy per band, 0..1 against what the music has been doing lately. */
  level: Bands
  /** Strength of a hit in each band this frame: 0 almost always, 0.4..1 on a hit. */
  onset: Bands
  /** 0 until the tempo has been found. */
  bpm: number
  /** The clock is running, locked to the music. */
  locked: boolean
  /** Quarter-beat ticks that fell due since the last frame. */
  ticks: number
  /** One of those ticks was the beat itself. */
  beat: boolean
  /** 0..1 through the current beat. */
  phase: number
  /** Nothing has been playing for a second or more. */
  silent: boolean
}

const BAND_HZ: [number, number][] = [
  [40, 180],
  [180, 2200],
  [2200, 10000],
]
const KEYS = ['bass', 'mid', 'high'] as const
/** How much each band's hits count towards the tempo: the kick carries it. */
const TEMPO_WEIGHT = [1, 0.8, 0.55]

/** The onset strength is kept at this resolution for the tempo search. */
const HOP = 0.02
const HISTORY = 400
/** One octave, so half and double time fold into a single answer. */
const MIN_BPM = 80
const MAX_BPM = 160
const PRIOR_BPM = 120
const ESTIMATE_EVERY = 0.5
const MIN_HISTORY_BINS = 130
/** The fine tempo search around the autocorrelation's pick: how far either side (a share of it) and the step in BPM. */
const REFINE_SPAN = 0.04
const REFINE_STEP = 0.1
const LOCK_CONF = 0.2
const UNLOCK_CONF = 0.08
/** Two hits in one band closer than this are one. */
const REFRACTORY = 0.09

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const wrap = (x: number, period: number) => x - period * Math.round(x / period)

interface Band {
  lo: number
  hi: number
  mean: number
  dev: number
  floor: number
  top: number
  level: number
  f1: number
  f2: number
  t1: number
  lastHit: number
}

export class BeatTracker {
  /** 0..1: how readily quiet or faint hits count. */
  sensitivity = 0.5

  private bands: Band[]
  private prev: Uint8Array
  private last = -1
  private ring = new Float32Array(HISTORY)
  private bins = 0
  private firstBin = -1
  private t0 = 0
  private accum = 0
  private nextEstimate = 0
  private conf = 0
  private weak = 0
  private candidate = 0
  private candidateRuns = 0
  private bpm = 0
  private locked = false
  private anchor = 0
  private tick = 0
  private quiet = 0
  /** How far behind a hit its spot in the onset history falls: a quarter of the analyser's window, found by measuring click tracks in Chrome. */
  private lag: number

  constructor(sampleRate: number, binCount: number) {
    const binHz = sampleRate / 2 / binCount
    this.lag = (binCount * 2) / sampleRate / 4
    this.prev = new Uint8Array(binCount)
    this.bands = BAND_HZ.map(([a, b]) => ({
      lo: Math.max(1, Math.round(a / binHz)),
      hi: Math.min(binCount, Math.max(2, Math.round(b / binHz))),
      mean: 0.02,
      dev: 0.01,
      floor: 1,
      top: 0,
      level: 0,
      f1: 0,
      f2: 0,
      t1: 0,
      lastHit: -1,
    }))
    this.bands.forEach((b) => (b.hi = Math.max(b.hi, b.lo + 1)))
  }

  /** Forget everything: after a gap in the audio, or a new source. */
  reset() {
    this.last = -1
    this.prev.fill(0)
    this.ring.fill(0)
    this.bins = 0
    this.firstBin = -1
    this.accum = 0
    this.nextEstimate = 0
    this.conf = 0
    this.weak = 0
    this.candidate = 0
    this.candidateRuns = 0
    this.bpm = 0
    this.locked = false
    this.quiet = 0
    for (const b of this.bands) {
      b.mean = 0.02
      b.dev = 0.01
      b.floor = 1
      b.top = 0
      b.level = 0
      b.f1 = b.f2 = 0
      b.lastHit = -1
    }
  }

  push(spectrum: ArrayLike<number>, now: number): BeatFrame {
    if (this.last < 0 || now - this.last > 1) {
      this.reset()
      this.prev.set(spectrum as Uint8Array)
      this.t0 = now
      this.nextEstimate = now + ESTIMATE_EVERY
    }
    const dt = Math.min(0.1, Math.max(0.001, now - this.last))
    const s = this.sensitivity
    // The adaptive thresholds start from guesses: learn fast, and call nothing a hit, until they have settled.
    const age = now - this.t0
    const settled = age > 1.2
    const onset: Bands = { bass: 0, mid: 0, high: 0 }
    const level: Bands = { bass: 0, mid: 0, high: 0 }
    let odf = 0
    let loudest = 0

    this.bands.forEach((b, k) => {
      let sum = 0
      let flux = 0
      for (let i = b.lo; i < b.hi; i++) {
        const c = spectrum[i]
        sum += c
        const d = c - this.prev[i]
        if (d > 0) flux += d
      }
      const n = b.hi - b.lo
      const lv = sum / n / 255
      flux = flux / n / 255

      // Where the room's own noise sits, and how loud the music gets.
      b.floor = lv < b.floor ? lv : b.floor + 0.02 * dt
      b.top = Math.max(lv, b.top * Math.exp(-dt / 8))
      b.level += (lv - b.level) * (1 - Math.exp(-dt / 0.06))
      const norm = clamp01((b.level - b.floor) / Math.max(b.top - b.floor, 0.14))
      level[KEYS[k]] = norm
      loudest = Math.max(loudest, norm)

      const over = flux - b.mean
      const tempoOver = Math.max(0, over) / (b.dev + 0.01)
      if (settled) odf += TEMPO_WEIGHT[k] * Math.min(tempoOver, 8)
      const a = 1 - Math.exp(-dt / (Math.min(1.2, 0.2 + age * 0.6)))
      b.mean += (flux - b.mean) * a
      b.dev += (Math.abs(over) - b.dev) * a

      // A hit is a peak of flux over its threshold, found a frame late so
      // the strength is the top of it, and stamped with the peak's own time.
      const thr = b.mean + (5.2 - 3 * s) * b.dev + (0.05 - 0.035 * s)
      if (settled && b.f1 > thr && b.f1 >= b.f2 && b.f1 >= flux && b.t1 - b.lastHit > REFRACTORY) {
        const strength = clamp01(0.4 + (0.6 * (b.f1 - thr)) / thr)
        onset[KEYS[k]] = strength
        b.lastHit = b.t1
        if (k === 0) this.lock(b.t1 - this.lag, strength)
      }
      b.f2 = b.f1
      b.f1 = flux
      b.t1 = now
    })
    this.prev.set(spectrum as Uint8Array)
    this.last = now
    this.quiet = loudest < 0.04 ? this.quiet + dt : 0

    if (settled && this.firstBin < 0) this.firstBin = this.bins
    this.bin(now, dt, odf)
    if (now >= this.nextEstimate) {
      this.nextEstimate = now + ESTIMATE_EVERY
      this.estimate(now)
    }
    if (this.quiet > 2) this.locked = false

    let ticks = 0
    let beat = false
    let phase = 0
    if (this.locked && this.bpm > 0) {
      const period = 60 / this.bpm
      const q = period / 4
      const n = Math.floor((now - this.anchor) / q)
      if (n > this.tick) {
        ticks = n - this.tick
        if (ticks > 8) ticks = 1
        for (let i = this.tick + 1; i <= n; i++) if (((i % 4) + 4) % 4 === 0) beat = true
        this.tick = n
      } else if (n < this.tick) {
        this.tick = n
      }
      phase = (((now - this.anchor) / period) % 1 + 1) % 1
    }
    return { level, onset, bpm: this.locked ? this.bpm : 0, locked: this.locked, ticks, beat, phase, silent: this.quiet > 1 }
  }

  /** A kick landing near the clock's beat nudges the clock towards it. */
  private lock(t: number, strength: number) {
    if (!this.locked || strength < 0.6 || this.bpm <= 0) return
    const period = 60 / this.bpm
    const e = wrap(t - this.anchor, period)
    if (Math.abs(e) < period * 0.15) this.anchor += e * 0.1
  }

  /** Share this frame's strength out over the bins its interval covers, so a frame rate that does not divide the bin size leaves no pattern of its own in the history. */
  private bin(now: number, dt: number, odf: number) {
    let t = now - dt
    for (;;) {
      const edge = this.t0 + (this.bins + 1) * HOP
      this.accum += (odf * (Math.min(now, edge) - Math.max(t, edge - HOP))) / HOP
      if (now < edge) return
      this.ring[this.bins % HISTORY] = this.accum
      this.accum = 0
      this.bins++
      t = edge
    }
  }

  private estimate(now: number) {
    if (this.firstBin < 0) return
    const n = Math.min(this.bins - this.firstBin, HISTORY)
    if (n < MIN_HISTORY_BINS) return
    const x = new Float32Array(n)
    let mean = 0
    for (let i = 0; i < n; i++) mean += x[i] = this.ring[(this.bins - n + i) % HISTORY]
    mean /= n
    let r0 = 0
    for (let i = 0; i < n; i++) r0 += (x[i] -= mean) ** 2
    if (r0 < 1e-3) return this.weaken()
    r0 /= n

    const minLag = Math.floor(60 / (MAX_BPM * HOP))
    const maxLag = Math.ceil(60 / (MIN_BPM * HOP))
    const r = new Float32Array(maxLag * 2 + 2)
    for (let l = minLag - 1; l < r.length; l++) {
      let sum = 0
      for (let i = l; i < n; i++) sum += x[i] * x[i - l]
      r[l] = sum / (n - l) / r0
    }
    let best = 0
    let bestScore = 0
    for (let l = minLag; l <= maxLag; l++) {
      const bpm = 60 / (l * HOP)
      const prior = Math.exp(-0.5 * (Math.log2(bpm / PRIOR_BPM) / 0.6) ** 2)
      const score = (r[l] + 0.5 * r[2 * l]) * prior
      if (score > bestScore) {
        bestScore = score
        best = l
      }
    }
    if (!best) return this.weaken()
    const d = r[best - 1] - 2 * r[best] + r[best + 1]
    const lag = d < 0 ? best + (0.5 * (r[best - 1] - r[best + 1])) / d : best
    this.conf = r[best]
    // Chance alone puts a peak of about 2.5 / sqrt(n) in the autocorrelation of noise: a lock has to clear that.
    if (this.conf < (this.locked ? UNLOCK_CONF : Math.max(LOCK_CONF, 3 / Math.sqrt(n)))) return this.weaken()
    this.weak = 0

    const bpm = this.refine(x, n, 60 / (lag * HOP))
    if (!this.bpm) {
      this.bpm = bpm
    } else if (Math.abs(bpm - this.bpm) / this.bpm < 0.04) {
      this.bpm += (bpm - this.bpm) * 0.4
      this.candidateRuns = 0
    } else {
      // A different tempo has to turn up three times running before it is believed.
      this.candidateRuns = Math.abs(bpm - this.candidate) / this.bpm < 0.04 ? this.candidateRuns + 1 : 1
      this.candidate = bpm
      if (this.candidateRuns >= 3) {
        this.bpm = bpm
        this.candidateRuns = 0
        this.locked = false
      }
    }

    // Which moment in the last few beats the hits pile up on, at the tempo it is running at.
    const period = 60 / this.bpm
    const lastBin = this.bins - 1
    const at = this.phaseAt(x, n, period / HOP)
    const found = this.t0 + (lastBin - at + 0.5) * HOP - this.lag
    const q = period / 4
    if (!this.locked) {
      this.anchor = found
      this.tick = Math.floor((now - this.anchor) / q)
      this.locked = true
    } else {
      const shift = wrap(found - this.anchor, period) * 0.3
      this.anchor += shift
      // Keep the anchor on the latest beat, so a small change of tempo moves the phase by next to nothing; the tick count moves by the same whole beats.
      const whole = Math.floor((now - this.anchor) / period) - 1
      if (whole > 0) {
        this.anchor += whole * period
        this.tick -= 4 * whole
      }
    }
  }

  /** What a beat grid of `pb` bins catches of the onset strength, `off` bins back from the end for its newest beat; newer beats count more. */
  private comb(x: Float32Array, n: number, pb: number, off: number) {
    let sum = 0
    let wsum = 0
    let w = 1
    for (let pos = n - 1 - off; pos >= 1 && wsum < 14; pos -= pb) {
      const i = Math.floor(pos)
      const f = pos - i
      const hi = Math.min(n - 1, i + 1)
      sum += w * (x[i] * (1 - f) + x[hi] * f + 0.25 * (x[i - 1] + x[hi]))
      wsum += w
      w *= 0.9
    }
    return wsum ? sum / wsum : 0
  }

  /** Where in the last beat the hits pile up, in bins back from the end. */
  private phaseAt(x: Float32Array, n: number, pb: number) {
    let at = 0
    let top = -Infinity
    for (let off = 0; off < pb; off += 0.5) {
      const v = this.comb(x, n, pb, off)
      if (v > top) {
        top = v
        at = off
      }
    }
    return at
  }

  /** The tempo near the autocorrelation's pick at which a beat grid catches the most onset energy. */
  private refine(x: Float32Array, n: number, around: number) {
    let best = around
    let top = -Infinity
    for (let b = around * (1 - REFINE_SPAN); b <= around * (1 + REFINE_SPAN); b += REFINE_STEP) {
      if (b < MIN_BPM || b > MAX_BPM) continue
      const pb = 60 / b / HOP
      for (let off = 0; off < pb; off += 0.5) {
        const v = this.comb(x, n, pb, off)
        if (v > top) {
          top = v
          best = b
        }
      }
    }
    return best
  }

  private weaken() {
    this.conf = 0
    if (++this.weak >= 3) this.locked = false
  }
}
