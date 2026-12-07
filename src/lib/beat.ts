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
 * Before that lock, the clock already runs on a provisional tempo: the first
 * kick that holds starts it (at the last good tempo, or 120), the first kicks
 * snap its phase, and their gaps set its tempo within a few seconds; the lock
 * then takes over without a jump. When the search loses the music mid-song
 * the clock coasts at the last tempo and keeps listening; only silence stops it.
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
  /** The clock is running, locked to the music (the tempo search has confirmed it). */
  locked: boolean
  /** The clock is running at all: locked, or on a provisional tempo (taken from the first kicks, the last good tempo or 120) that the kicks are pulling into place, or coasting at the last tempo through a stretch the search lost. */
  running: boolean
  /** Quarter-beat ticks that fell due since the last frame. */
  ticks: number
  /** One of those ticks was the beat itself. */
  beat: boolean
  /** 0..1 through the current beat. */
  phase: number
  /** Nothing has been playing for a second or more. */
  silent: boolean
  /** A kick caught on its rising edge this frame (locked, on the beat grid, a good way after the last one): 0.4..1, else 0. */
  kick: number
  /** When that kick sounded, on the clock of `push`: the frame it was seen in less the analysis lag. */
  kickAt: number
  /** A beat on the clock's grid (the clock follows the kicks), for placing the next one: `anchor + n * 60 / bpm`. */
  anchor: number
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
/** Two pulses are at least this share of a beat apart: a snare, a hat or a bass tail after the kick never makes a second. */
export const MIN_PULSE_GAP = 0.6
/** And never closer than this many seconds, whatever the tempo: at most 4 pulses a second, so a fast or mistaken tempo cannot strobe. */
export const MIN_PULSE_SECONDS = 0.25
/** A kick counts as the beat when it lands within this share of a beat (but at least 50 ms, at most 120 ms) of the clock's grid. */
const KICK_WINDOW = 0.2
/** How much of the gap between a kick and the clock's grid is taken out of the clock at each kick. */
const PLL_GAIN = 0.25
/** Before the thresholds have settled, a kick is a rise of the bass band's flux past about this (of full scale; higher at low sensitivity): only a real thump. */
const EARLY_FLUX = 0.1
/** The provisional clock's first tempo when there is no better one. */
const START_BPM = 120
/** The quick tempo from the gaps between kicks: how far back, how many kicks, and the share of gaps that must fit it. */
const QUICK_SPAN = 6
const QUICK_HITS = 4
const QUICK_FIT = 0.75
/** Silence this long (seconds) and the clock stops. */
const STOP_QUIET = 3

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
  /** The provisional clock is running (see the header), at this tempo; the kicks that have snapped its phase so far. */
  private prov = false
  private pbpm = 0
  private snaps = 0
  /** The last tempo the search confirmed: where a new provisional clock starts. Kept through reset(). */
  private goodBpm = 0
  /** A kick that snapped the provisional clock, for the pulser to fire on now. */
  private snapKick: { at: number; strength: number } | null = null
  /** Confirmed kicks, newest last (seconds, on the clock of `push`). */
  private hits: number[] = []
  /** The last time a frame was ignored because a key was down. */
  private keyAt = -10
  private musical = true
  /** The last kick taken as the beat (its time), and when the clock was last pulled by one. */
  private lastKick = -10
  private pllAt = -10
  /**
   * A tempo tapped in by hand (setTempo): it holds until release(), whatever the search hears. Music with no
   * steady kick (jazz, a swing ride) would otherwise lose it within seconds. The kicks may still nudge its phase.
   */
  private held = 0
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
    this.prov = false
    this.pbpm = 0
    this.snaps = 0
    this.snapKick = null
    this.quiet = 0
    this.hits.length = 0
    this.keyAt = -10
    this.lastKick = this.pllAt = -10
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

  /** A tap on the one count: take this tempo (0 keeps the one found) and put the beat at `now`. False when there is no tempo to go on. The tempo then holds until release(). */
  setTempo(bpm: number, now: number): boolean {
    if (bpm > 0) this.bpm = bpm
    if (this.bpm <= 0) return false
    this.held = this.bpm
    this.locked = true
    this.prov = false
    this.candidateRuns = 0
    this.anchor = now
    this.tick = 0
    return true
  }

  /** Let go of a tapped tempo: the tempo and the beat are found from the music again. */
  release() {
    this.held = 0
    this.reset()
  }

  /** `ignore`: a key is being pressed, so this frame's clicks are not music: no hit is taken from it and nothing is learned from it. */
  push(spectrum: ArrayLike<number>, now: number, ignore = false): BeatFrame {
    if (this.last < 0 || now - this.last > 1) {
      this.reset()
      // A gap in the audio does not forget a tapped tempo: the clock carries on from the tap's phase.
      if (this.held) {
        this.bpm = this.held
        this.locked = true
      }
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
    let kick = 0
    let kickAt = 0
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
      if ((settled ? b.f1 > thr : k === 0 && b.f1 > EARLY_FLUX * (1.4 - 0.8 * s)) && b.f1 >= b.f2 && b.f1 >= flux && b.t1 - b.lastHit > REFRACTORY[k]) {
        const strength = clamp01(0.4 + (0.6 * (b.f1 - thr)) / thr)
        b.lastHit = b.t1
        if (k === 0) b.pend = { t: b.t1, strength, pre: b.lv2, peak: Math.max(b.lv1, lv), led: raw[0] >= raw[1] - BASS_UNDER }
        else if (this.locked && musical) onset[KEYS[k]] = strength
      }
      // The beat itself: a kick caught on its rising edge, without waiting to see how long it lasts. Only a locked clock takes one, only near its grid (a hat, a bass tail or an off-beat hit is left), never closer than MIN_PULSE_GAP of a beat to the last, and it pulls the clock's phase towards it.
      if (k === 0 && settled && (this.locked || this.prov) && musical && this.clockBpm() > 0 && flux > thr && b.f1 <= thr && raw[0] >= raw[1] - BASS_UNDER) {
        const period = 60 / this.clockBpm()
        const at = now - 0.5 * dt - this.lag
        const e = wrap(at - this.anchor, period)
        if (Math.abs(e) <= Math.min(0.12, Math.max(0.05, KICK_WINDOW * period)) && at - this.lastKick >= MIN_PULSE_GAP * period) {
          kick = clamp01(0.4 + (0.6 * (flux - thr)) / thr)
          kickAt = at
          this.lastKick = at
          this.anchor += e * PLL_GAIN
          this.pllAt = now
        }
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
    if (this.quiet > STOP_QUIET) this.locked = this.prov = false
    // Room noise is not silence, but nothing in it is a hit: no kick, snare or hat for that long and the music has stopped.
    // A tapped tempo only stops on real silence (soft music can go a while with no hit), and comes back with the sound.
    else if (this.held) {
      this.bpm = this.held
      this.locked = true
      this.prov = false
    } else if (now - Math.max(this.bands[0].lastHit, this.bands[1].lastHit, this.bands[2].lastHit) > STOP_QUIET) this.locked = this.prov = false
    this.musical = musical
    // A provisional kick snapped the clock: fire on it now, unless the rising edge already did.
    if (this.snapKick) {
      if (!kick && this.snapKick.at - this.lastKick > 0.2) {
        kick = this.snapKick.strength
        kickAt = this.snapKick.at
        this.lastKick = kickAt
      }
      this.snapKick = null
    }
    const running = this.locked || this.prov

    let ticks = 0
    let beat = false
    let phase = 0
    if (running && this.clockBpm() > 0) {
      const period = 60 / this.clockBpm()
      const q = period / 4
      const n = Math.floor((now - this.anchor) / q)
      if (n > this.tick) {
        ticks = n - this.tick
        if (ticks > 8) ticks = 1
        for (let i = this.tick + 1; i <= n; i++) if (((i % 4) + 4) % 4 === 0) beat = true
        this.tick = n
        // The ticks are the locked clock's; a provisional one counts its beats but does not report them.
        if (!this.locked) {
          ticks = 0
          beat = false
        }
      } else if (n < this.tick) {
        this.tick = n
      }
      phase = (((now - this.anchor) / period) % 1 + 1) % 1
    }
    return { level, onset, bpm: running ? this.clockBpm() : 0, locked: this.locked, running, ticks, beat, phase, silent: this.quiet > 1, kick, kickAt, anchor: this.anchor }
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
    if (!this.locked && this.musical) this.provisional(t - this.lag, strength)
  }

  /** The tempo the clock runs at: the confirmed one, else the provisional one. */
  private clockBpm() {
    return this.locked ? this.bpm : this.prov ? this.pbpm : 0
  }

  /** A kick heard while the tempo is not confirmed: start the provisional clock on it, snap its phase to the first kicks (and to any far off its grid), nudge it on the rest, and take its tempo from the gaps between them. */
  private provisional(at: number, strength: number) {
    if (!this.prov) {
      this.prov = true
      this.pbpm = this.goodBpm || this.bpm || START_BPM
      this.anchor = at
      this.snaps = 1
      this.snapKick = { at, strength }
      return
    }
    const quick = this.quickTempo(at)
    if (quick) {
      // A new tempo is taken at the latest beat, so the phase does not move with it.
      const period = 60 / this.pbpm
      this.anchor += Math.floor((at - this.anchor) / period) * period
      this.pbpm = Math.abs(quick - this.pbpm) / this.pbpm > 0.03 ? quick : this.pbpm + (quick - this.pbpm) * 0.5
    }
    const period = 60 / this.pbpm
    const e = wrap(at - this.anchor, period)
    if (this.snaps < 3 || Math.abs(e) > 0.2 * period) {
      this.anchor = at
      this.snaps++
      if (Math.abs(e) > 0.1 * period) this.snapKick = { at, strength }
    } else this.anchor += e * 0.5
  }

  /** The beat that the gaps between the last few kicks fit, 70 to 180 BPM, or 0 when they fit none well enough. */
  private quickTempo(now: number) {
    const hs = this.hits.filter((h) => now - h < QUICK_SPAN)
    if (hs.length < QUICK_HITS) return 0
    const gaps: number[] = []
    for (let i = 1; i < hs.length; i++) gaps.push(hs[i] - hs[i - 1])
    let best = 0
    let bestFit = 0
    for (const g of gaps) {
      let p = g
      while (p < 60 / 180) p *= 2
      while (p > 60 / 70) p /= 2
      let fit = 0
      let sum = 0
      let cnt = 0
      for (const x of gaps) {
        const m = Math.round(x / p)
        if (m >= 1 && m <= 8 && Math.abs(x - m * p) <= Math.max(0.03, 0.08 * p)) {
          fit++
          sum += x
          cnt += m
        }
      }
      // Ties go to the tempo nearer 120.
      const score = fit - Math.abs(Math.log2(p / 0.5)) * 0.01
      if (score > bestFit) {
        bestFit = score
        best = cnt ? sum / cnt : p
      }
    }
    return bestFit >= QUICK_FIT * gaps.length - 0.02 && best > 0 ? 60 / best : 0
  }

  /** The search has lost the music, or found a new tempo: keep the clock running at the tempo it has (unless it is silent) while it finds it again. */
  private drop() {
    if (this.locked && this.bpm > 0 && this.quiet < 1) {
      this.prov = true
      this.pbpm = this.bpm
      this.snaps = 3
    }
    this.locked = false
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
    // The rising-edge kicks are already steering the clock; a second, later hand on it would only fight them.
    if (this.last - this.pllAt < period * 2.5) return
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
    // A tapped tempo is his: the search does not move it.
    if (this.held) return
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
        this.drop()
      }
    }

    // Which moment in the last few beats the hits pile up on, at the tempo it is running at.
    const period = 60 / this.bpm
    const lastBin = this.bins - 1
    const at = this.phaseAt(x, n, period / HOP)
    const found = this.t0 + (lastBin - at + 0.5) * HOP - this.lag
    const q = period / 4
    this.goodBpm = this.bpm
    if (!this.locked) {
      if (this.prov) {
        // The provisional clock hands over without a jump: from its latest beat, halfway to where the search puts the beat; the kicks do the rest.
        this.anchor += Math.floor((now - this.anchor) / (60 / this.pbpm)) * (60 / this.pbpm)
        this.anchor += wrap(found - this.anchor, period) * 0.5
        this.prov = false
      } else this.anchor = found
      this.tick = Math.floor((now - this.anchor) / q)
      this.locked = true
    } else {
      // While the kicks are steering the clock, the search does not pull the phase back.
      if (now - this.pllAt >= period * 2.5) this.anchor += wrap(found - this.anchor, period) * 0.3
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
    if (++this.weak >= 3) this.drop()
  }
}

/** A pulse to fire: the beat's time on the clock of `push`, and whether a kick set it (else the clock's grid filled a beat that had none). */
export interface Pulse {
  at: number
  kick: boolean
}

/**
 * Turns the tracker's frames into pulses. Each beat's time is the kick that was
 * heard for it, or, when none has been heard by then, the clock's grid, which the
 * kicks steer and which therefore stands in for a missed one. A pulse fires when
 * that time plus `shift` comes round: a positive shift (the speakers are slower
 * than the screen) waits for the kick; a negative one is earlier than a kick can
 * be known, so the grid sets it and the kick that follows only steers the grid.
 * Two pulses are never closer than MIN_PULSE_GAP of a beat.
 */
export class BeatPulser {
  private lastAt = -10
  private due: Pulse | null = null
  private period = 0

  reset() {
    this.lastAt = -10
    this.due = null
  }

  /** `shift`: seconds the pulse sits after its beat (negative: before). Returns the pulse that fires in this frame, if any. */
  push(f: BeatFrame, now: number, dt: number, shift: number): Pulse | null {
    if (!f.running || f.bpm <= 0) {
      this.reset()
      return null
    }
    const period = 60 / f.bpm
    const gap = Math.max(MIN_PULSE_GAP * period, MIN_PULSE_SECONDS)
    this.period = period
    if (f.kick > 0 && f.kickAt - this.lastAt >= gap) {
      this.due = { at: f.kickAt, kick: true }
    } else if (!this.due || !this.due.kick) {
      const from = Math.max(this.lastAt + gap, now - shift - 0.02)
      this.due = { at: f.anchor + Math.ceil((from - f.anchor) / period) * period, kick: false }
    }
    const due = this.due
    const when = due.at + shift
    if (now - when > 0.3 * period) {
      this.lastAt = due.at
      this.due = null
      return null
    }
    if (now + 0.5 * dt < when) return null
    this.lastAt = due.at
    this.due = null
    return due
  }

  /** A beat was placed by hand (a tap): count it as the last one fired. */
  mark(at: number) {
    this.lastAt = at
    this.due = null
  }

  /** Which beat a moment belongs to: 0 the one last fired, 1 the one still to come, -1 neither. */
  beatOf(time: number): number {
    const lim = 0.4 * this.period
    const last = Math.abs(time - this.lastAt)
    const next = this.due ? Math.abs(time - this.due.at) : Infinity
    if (last <= next) return last <= lim ? 0 : -1
    return next <= lim ? 1 : -1
  }
}
