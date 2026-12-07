/**
 * Beat tracking for the floor pads: fed one analyser spectrum per frame, it
 * finds the hits in three bands (spectral flux against an adaptive
 * threshold). The kick and bass band (40 to 150 Hz) carries the tempo: its
 * hits must last about 80 ms (a key click or a knock is gone sooner), and
 * the tempo is only believed when those hits repeat at a steady 60 to 200
 * BPM over several seconds and the spectrum looks like music, not a voice.
 * A beat clock locked to the kicks ticks every quarter of a beat; the mid and
 * high hits are only reported while that clock runs.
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
  [40, 150],
  [150, 2200],
  [2200, 10000],
]
const KEYS = ['bass', 'mid', 'high'] as const
/** Two hits in one band closer than this are one: the kick's is long, so a decaying thump is not counted twice. */
const REFRACTORY = [0.25, 0.09, 0.09]
/** A kick must still be sounding this long after it started; clicks, knocks and key presses are over sooner. */
const MIN_HIT = 0.08
/** The rise of a hit starts about a frame before the frame it peaks in. */
const RISE_LEAD = 0.02
/** Of its rise above the level before it, how much a kick must still hold when MIN_HIT is up. */
const HOLD = 0.2
/** A kick is bass-led: its band may sit this far (of full scale) under the mids, no more. Voices and clicks sit further under. */
const BASS_UNDER = 0.2
/** Hits kept for the regularity check, and how far back they count (seconds). */
const HIT_KEEP = 24
const HIT_SPAN = 8
const MIN_HITS = 5
/** How steady the kicks must be: this share of the gaps between them must land on the eighth-note grid of the tempo, within this slack. */
const STEADY = 0.7
const GRID_SLACK = 0.15
const GRID_SLACK_MIN = 0.04
/** How long a key press keeps the detector shut, and the pause it needs before it stops holding a lock for it (seconds). */
const KEY_HOLD = 1.5

/** The onset strength is kept at this resolution for the tempo search. */
const HOP = 0.02
const HISTORY = 400
/** The tempos that count; the prior pulls half and double time towards the middle. */
const MIN_BPM = 60
const MAX_BPM = 200
const PRIOR_BPM = 120
const ESTIMATE_EVERY = 0.5
/** Four seconds of kicks before any tempo is believed. */
const MIN_HISTORY_BINS = 200
/** The fine tempo search around the autocorrelation's pick: how far either side (a share of it) and the step in BPM. */
const REFINE_SPAN = 0.04
const REFINE_STEP = 0.1
const LOCK_CONF = 0.2
const UNLOCK_CONF = 0.08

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
  /** The band's raw level last frame, and the frame before. */
  lv1: number
  lv2: number
  /** A kick that has peaked and has to still be sounding MIN_HIT after it began. */
  pend: { t: number; strength: number; pre: number; peak: number; led: boolean } | null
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
  /** Confirmed kicks, newest last (seconds, on the clock of `push`). */
  private hits: number[] = []
  /** The last time a frame was ignored because a key was down. */
  private keyAt = -10
  private musical = true
  /** Slow averages of the raw level in the three bands: what the room's spectrum looks like. */
  private slow = [0, 0, 0]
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
      lv1: 0,
      lv2: 0,
      pend: null,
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
    this.hits.length = 0
    this.keyAt = -10
    this.slow.fill(0)
    for (const b of this.bands) {
      b.mean = 0.02
      b.dev = 0.01
      b.floor = 1
      b.top = 0
      b.level = 0
      b.f1 = b.f2 = 0
      b.lastHit = -1
      b.lv1 = b.lv2 = 0
      b.pend = null
    }
  }

  /** A tap on the one count: take this tempo (0 keeps the one found) and put the beat at `now`. False when there is no tempo to go on. */
  setTempo(bpm: number, now: number): boolean {
    if (bpm > 0) this.bpm = bpm
    if (this.bpm <= 0) return false
    this.locked = true
    this.candidateRuns = 0
    this.anchor = now
    this.tick = 0
    return true
  }

  /** `ignore`: a key is being pressed, so this frame's clicks are not music: no hit is taken from it and nothing is learned from it. */
  push(spectrum: ArrayLike<number>, now: number, ignore = false): BeatFrame {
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
    let loudest = 0
    if (ignore) this.keyAt = now

    const raw = this.bands.map((b) => {
      let sum = 0
      for (let i = b.lo; i < b.hi; i++) sum += spectrum[i]
      return sum / (b.hi - b.lo) / 255
    })
    // What the room sounds like over a second or two: music leans on the low end, a voice or a click does not.
    const sa = 1 - Math.exp(-dt / 1.5)
    for (let k = 0; k < 3; k++) this.slow[k] += (raw[k] - this.slow[k]) * sa
    const musical = this.slow[0] >= this.slow[1] - BASS_UNDER && this.slow[2] <= this.slow[1] + 0.1

    this.bands.forEach((b, k) => {
      let flux = 0
      for (let i = b.lo; i < b.hi; i++) {
        const d = spectrum[i] - this.prev[i]
        if (d > 0) flux += d
      }
      const n = b.hi - b.lo
      const lv = raw[k]
      flux = flux / n / 255

      // Where the room's own noise sits, and how loud the music gets.
      b.floor = lv < b.floor ? lv : b.floor + 0.02 * dt
      b.top = Math.max(lv, b.top * Math.exp(-dt / 8))
      b.level += (lv - b.level) * (1 - Math.exp(-dt / 0.06))
      const norm = clamp01((b.level - b.floor) / Math.max(b.top - b.floor, 0.14))
      level[KEYS[k]] = norm
      loudest = Math.max(loudest, norm)

      if (ignore) {
        b.pend = null
        b.f1 = b.f2 = 0
        b.t1 = now
        b.lv2 = b.lv1
        b.lv1 = lv
        return
      }

      // A kick that has peaked is only a kick if it is still sounding when MIN_HIT is up.
      const p = b.pend
      if (p && now - p.t >= MIN_HIT - RISE_LEAD) {
        b.pend = null
        const held = Math.max(lv, b.lv1) >= p.pre + HOLD * (p.peak - p.pre)
        if (held && p.led && p.t > this.keyAt) {
          this.kick(p.t, p.strength)
          if (this.locked && musical) onset.bass = p.strength
        }
      }

      const over = flux - b.mean
      const a = 1 - Math.exp(-dt / (Math.min(1.2, 0.2 + age * 0.6)))
      b.mean += (flux - b.mean) * a
      b.dev += (Math.abs(over) - b.dev) * a

      // A hit is a peak of flux over its threshold, found a frame late so
      // the strength is the top of it, and stamped with the peak's own time.
      const thr = b.mean + (5.2 - 3 * s) * b.dev + (0.05 - 0.035 * s)
      if (settled && b.f1 > thr && b.f1 >= b.f2 && b.f1 >= flux && b.t1 - b.lastHit > REFRACTORY[k]) {
        const strength = clamp01(0.4 + (0.6 * (b.f1 - thr)) / thr)
        b.lastHit = b.t1
        if (k === 0) b.pend = { t: b.t1, strength, pre: b.lv2, peak: Math.max(b.lv1, lv), led: raw[0] >= raw[1] - BASS_UNDER }
        else if (this.locked && musical) onset[KEYS[k]] = strength
      }
      b.f2 = b.f1
      b.f1 = flux
      b.t1 = now
      b.lv2 = b.lv1
      b.lv1 = lv
    })
    this.prev.set(spectrum as Uint8Array)
    this.last = now
    this.quiet = loudest < 0.04 ? this.quiet + dt : 0

    if (settled && this.firstBin < 0) this.firstBin = this.bins
    this.bin(now)
    if (now >= this.nextEstimate) {
      this.nextEstimate = now + ESTIMATE_EVERY
      this.estimate(now)
    }
    if (this.quiet > 2) this.locked = false
    this.musical = musical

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

  /** A kick that held for MIN_HIT: it feeds the tempo search and nudges the clock. */
  private kick(t: number, strength: number) {
    this.hits.push(t)
    if (this.hits.length > HIT_KEEP) this.hits.shift()
    const i = Math.floor((t - this.t0) / HOP)
    this.stamp(i - 1, 0.5 * strength)
    this.stamp(i, strength)
    this.stamp(i + 1, 0.5 * strength)
    this.lock(t - this.lag, strength)
  }

  /** Add to the onset history at bin `i`, if that bin is still in it. */
  private stamp(i: number, v: number) {
    if (i < 0 || i < this.bins - HISTORY + 1 || i > this.bins) return
    if (i === this.bins) this.accum += v
    else this.ring[i % HISTORY] += v
  }

  /** Whether the kicks of the last few seconds repeat at this tempo: the gaps between them are whole multiples of half a beat. */
  private steady(period: number, now: number) {
    const hits = this.hits.filter((h) => now - h < HIT_SPAN)
    if (hits.length < MIN_HITS || hits[hits.length - 1] - hits[0] < 3) return false
    const grid = period / 2
    const slack = Math.max(GRID_SLACK_MIN, GRID_SLACK * grid)
    let on = 0
    for (let i = 1; i < hits.length; i++) {
      const g = hits[i] - hits[i - 1]
      const m = Math.round(g / grid)
      if (m >= 1 && m <= 8 && Math.abs(g - m * grid) <= slack) on++
    }
    return on >= STEADY * (hits.length - 1)
  }

  /** A kick landing near the clock's beat nudges the clock towards it. */
  private lock(t: number, strength: number) {
    if (!this.locked || strength < 0.6 || this.bpm <= 0) return
    const period = 60 / this.bpm
    const e = wrap(t - this.anchor, period)
    if (Math.abs(e) < period * 0.15) this.anchor += e * 0.1
  }

  /** Close the bins that are over; the kicks stamped into them are the onset history. */
  private bin(now: number) {
    for (;;) {
      const edge = this.t0 + (this.bins + 1) * HOP
      if (now < edge) return
      this.ring[this.bins % HISTORY] = this.accum
      this.accum = 0
      this.bins++
    }
  }

  private estimate(now: number) {
    if (this.firstBin < 0) return
    // Typing is not music, but it is not the music stopping either: hold what there is.
    if (now - this.keyAt < KEY_HOLD) return
    if (!this.musical) return this.weaken()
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

    const bpm = this.refine(x, n, 60 / (lag * HOP))
    if (!this.steady(60 / bpm, now)) return this.weaken()
    this.weak = 0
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
