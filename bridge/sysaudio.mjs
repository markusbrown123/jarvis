/**
 * What the Mac is playing, for the beat sync (src/lib/musicsync.ts).
 *
 * Chrome can only share a tab's sound, never the system's, so this listens natively: a small Swift tool
 * (sysaudio/sysaudio.swift, ScreenCaptureKit, macOS 13+) hands over everything the Mac sends to its
 * speakers as mono PCM. Here it is turned into the same byte spectrum the page's own analyser would give
 * (1024-point FFT, Blackman window, -90..-20 dB), about sixty frames a second, and sent to the pages that
 * asked. The beat tracker stays on the page. Nothing is recorded, stored or played back: the sound is
 * analysed as it arrives and dropped.
 *
 * Runs only while a page has the sync switched on. The first run needs macOS's Screen & System Audio
 * Recording permission; when it is missing the page is told and a Needs card says exactly where to allow it.
 */

import { execFile, spawn } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { release } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DATA_DIR } from './hub/store.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const SOURCE = join(HERE, 'sysaudio', 'sysaudio.swift')
export const BINARY = join(DATA_DIR, 'bin', 'sysaudio')

export const SAMPLE_RATE = 48000
export const FFT = 1024
/** Bins sent: up to 12 kHz, which covers the highest band the tracker listens to (10 kHz). */
export const BINS_SENT = 256
const FRAME_MS = 1000 / 60
const RETRY_DENIED_MS = 5000
const CRASH_RETRIES = 3

export const NEED_ID = 'jarvis:sysaudio-permission'
export const SETTINGS_PATH = 'System Settings → Privacy & Security → Screen & System Audio Recording'
export const SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'

// ---------------------------------------------------------------- analysis

const WINDOW = new Float64Array(FFT).map((_, i) => {
  const a = 0.16
  const x = i / FFT
  return (1 - a) / 2 - 0.5 * Math.cos(2 * Math.PI * x) + (a / 2) * Math.cos(4 * Math.PI * x)
})
const REV = new Uint16Array(FFT).map((_, i) => {
  let r = 0
  for (let b = 0; b < 10; b++) if (i & (1 << b)) r |= 1 << (9 - b)
  return r
})
const COS = new Float64Array(FFT / 2).map((_, i) => Math.cos((2 * Math.PI * i) / FFT))
const SIN = new Float64Array(FFT / 2).map((_, i) => -Math.sin((2 * Math.PI * i) / FFT))
const re = new Float64Array(FFT)
const im = new Float64Array(FFT)

/**
 * The page's analyser, from `FFT` samples: magnitude per bin as Web Audio computes it, in dB, mapped from
 * -90..-20 dB onto a byte. Returns the first `BINS_SENT` bytes and the signal's level in dB.
 */
export function spectrumOf(samples) {
  let sq = 0
  for (let i = 0; i < FFT; i++) {
    const s = samples[i]
    sq += s * s
    re[REV[i]] = s * WINDOW[i]
    im[REV[i]] = 0
  }
  for (let size = 2; size <= FFT; size <<= 1) {
    const half = size >> 1
    const step = FFT / size
    for (let start = 0; start < FFT; start += size) {
      for (let k = 0, w = 0; k < half; k++, w += step) {
        const a = start + k
        const b = a + half
        const tr = re[b] * COS[w] - im[b] * SIN[w]
        const ti = re[b] * SIN[w] + im[b] * COS[w]
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
  }
  const out = new Uint8Array(BINS_SENT)
  for (let k = 0; k < BINS_SENT; k++) {
    const db = 20 * Math.log10(Math.hypot(re[k], im[k]) / FFT + 1e-12)
    out[k] = Math.max(0, Math.min(255, Math.round(((db + 90) / 70) * 255)))
  }
  return { bins: out, db: 20 * Math.log10(Math.sqrt(sq / FFT) + 1e-6) }
}

// ---------------------------------------------------------------- helper

/** Whether this Mac can run the helper at all: macOS 13 or later (Darwin 22). */
export function supported(platform = process.platform, darwin = release()) {
  if (platform !== 'darwin') return { ok: false, why: 'System audio capture is only available on a Mac.' }
  if (Number.parseInt(darwin, 10) < 22) return { ok: false, why: 'System audio capture needs macOS 13 or later.' }
  return { ok: true }
}

function build({ source, binary }) {
  if (existsSync(binary) && statSync(binary).mtimeMs >= statSync(source).mtimeMs) return Promise.resolve()
  mkdirSync(dirname(binary), { recursive: true })
  return new Promise((resolve, reject) => {
    execFile('swiftc', ['-O', '-swift-version', '5', source, '-o', binary], { timeout: 300_000 }, (err, _out, stderr) => {
      if (!err) return resolve()
      reject(new Error(err.code === 'ENOENT' ? 'The Swift compiler is not installed (run `xcode-select --install`).' : `The audio helper would not build: ${String(stderr || err.message).split('\n').find((l) => /error/.test(l)) ?? err.message}`))
    })
  })
}

/**
 * The tap on the Mac's audio, shared by every page that asks. `room` is the bridge's room (its clients get
 * `sendTo`), `hub` the store for the Needs card. `helper` and `compile` can be swapped for a test.
 */
export function createSysAudio({ room, hub, log = () => {}, helper = { binary: BINARY, source: SOURCE }, compile = build, check = supported, spawnHelper = spawn }) {
  /** The pages listening, by client. */
  const listeners = new Set()
  let state = { state: 'stopped' }
  let child = null
  let timer = 0
  let retry = 0
  let crashes = 0
  let building = null
  let generation = 0
  // Latest PCM, newest last: FFT samples plus what arrived since the last frame.
  const ring = new Float32Array(FFT * 4)
  let have = 0
  let lastFrame = 0
  let lastFeedAt = 0
  let sinceFrame = 0
  let tick = 0
  let n = 0

  const tell = (next) => {
    state = next
    for (const c of listeners) room.sendTo(c, { type: 'sysaudio_state', ...state })
  }

  const feed = (samples) => {
    lastFeedAt = performance.now()
    sinceFrame += samples.length
    if (samples.length >= ring.length) {
      ring.set(samples.subarray(samples.length - ring.length))
      have = ring.length
      return
    }
    ring.copyWithin(0, samples.length)
    ring.set(samples, ring.length - samples.length)
    have = Math.min(ring.length, have + samples.length)
  }

  /** Sixty frames a second whether or not sound arrives, so silence reads as silence. */
  const frame = () => {
    const now = performance.now()
    // The system sends no buffers while nothing plays: the gap since the last frame was silence.
    if (!sinceFrame) feed(new Float32Array(Math.min(ring.length, Math.round(((now - lastFrame) / 1000) * SAMPLE_RATE))))
    sinceFrame = 0
    lastFrame = now
    if (have < FFT) return
    const { bins, db } = spectrumOf(ring.subarray(ring.length - FFT))
    n++
    // `sent` (epoch ms) and `age` (ms since the newest sample reached the bridge) let the page work out how late this spectrum is, to place the beat against what is heard.
    const msg = JSON.stringify({ type: 'sysaudio', n, db: Math.round(db * 10) / 10, sent: Date.now(), age: Math.round(now - lastFeedAt), s: Buffer.from(bins).toString('base64') })
    for (const c of listeners) if (c.socket.readyState === 1 && c.socket.bufferedAmount < 1_000_000) c.socket.send(msg)
  }

  const needCard = (open) => {
    if (open) {
      hub.upsertItem({
        id: NEED_ID,
        source: 'jarvis',
        project: 'jarvis',
        title: 'Allow JARVIS to hear what the Mac plays',
        why: 'The beat sync cannot hear Spotify or anything else until macOS allows it.',
        instructions: `Open ${SETTINGS_PATH}, switch on the app that runs JARVIS (Terminal, or whatever you started him from; the first time macOS also asks, so click Allow), then quit and reopen that app and say "restart yourself". Switch the sync off and on again after.`,
        priority: 'P3',
        state: 'open',
        resumes: 'The beat sync picks it up by itself within a few seconds.',
        destination: { label: 'Screen & System Audio Recording', url: SETTINGS_URL },
        actions: [
          { kind: 'open', label: 'Open the setting', url: SETTINGS_URL },
          { kind: 'copy', label: 'Copy the path', value: SETTINGS_PATH },
        ],
      })
    } else if (hub.getItem(NEED_ID)?.state === 'open') {
      hub.upsertItem({ id: NEED_ID, state: 'resolved' }, { fromSource: false })
    }
  }

  const stopChild = () => {
    clearTimeout(retry)
    clearInterval(tick)
    tick = 0
    const c = child
    child = null
    if (c) {
      c.removeAllListeners()
      try {
        c.stdin.end()
        c.kill()
      } catch {
        /* already gone */
      }
    }
  }

  async function run(id) {
    const ok = check()
    if (!ok.ok) return tell({ state: 'unavailable', reason: 'platform', message: ok.why })
    if (!existsSync(helper.binary) || statSync(helper.binary).mtimeMs < statSync(helper.source).mtimeMs) {
      tell({ state: 'starting', message: 'Building the audio helper (first time only, about a minute)…' })
    } else if (state.state !== 'denied') tell({ state: 'starting', message: 'Starting the audio helper…' })
    building ??= compile({ source: helper.source, binary: helper.binary }).finally(() => (building = null))
    try {
      await building
    } catch (err) {
      log(`system audio: ${err.message}`)
      if (id === generation && listeners.size) tell({ state: 'unavailable', reason: 'build', message: err.message })
      return
    }
    if (id !== generation || !listeners.size) return

    let ended = false
    const c = spawnHelper(helper.binary, [], { stdio: ['pipe', 'pipe', 'pipe'] })
    child = c
    let leftover = Buffer.alloc(0)
    c.stdout.on('data', (chunk) => {
      const all = leftover.length ? Buffer.concat([leftover, chunk]) : chunk
      const whole = all.length - (all.length % 4)
      leftover = all.subarray(whole)
      if (!whole) return
      // Aligned copy: a Buffer slice can start at any byte.
      const f = new Float32Array(whole / 4)
      Buffer.from(f.buffer).set(all.subarray(0, whole))
      feed(f)
    })
    c.stderr.on('data', (chunk) => {
      for (const line of String(chunk).split('\n')) {
        const m = /^STATUS (\w+)\s*(.*)$/.exec(line.trim())
        if (!m || ended) continue
        if (m[1] === 'running') {
          crashes = 0
          log('system audio: listening to what the Mac plays (ScreenCaptureKit)')
          needCard(false)
          tell({ state: 'running' })
        } else if (m[1] === 'denied') {
          ended = true
          log('system audio: macOS has not allowed screen & system audio recording yet')
          needCard(true)
          tell({ state: 'denied', message: `macOS has not allowed this yet: ${SETTINGS_PATH}.` })
          stopChild()
          if (listeners.size) retry = setTimeout(() => run(id), RETRY_DENIED_MS)
        } else if (m[1] === 'error') {
          ended = true
          log(`system audio: ${m[2]}`)
          fail(id, m[2])
        }
      }
    })
    c.on('error', (err) => {
      if (ended) return
      ended = true
      log(`system audio: could not start the helper (${err.message})`)
      fail(id, err.message)
    })
    c.on('exit', (code) => {
      if (ended || id !== generation) return
      ended = true
      fail(id, `the helper exited (${code})`)
    })
    lastFrame = performance.now()
    tick = setInterval(frame, FRAME_MS)
  }

  function fail(id, why) {
    stopChild()
    if (id !== generation || !listeners.size) return
    if (++crashes > CRASH_RETRIES) return tell({ state: 'unavailable', reason: 'crashed', message: `The audio helper keeps stopping (${why}).` })
    retry = setTimeout(() => run(id), 2000)
  }

  function start() {
    generation++
    crashes = 0
    ring.fill(0)
    have = 0
    void run(generation)
  }

  function stop() {
    generation++
    stopChild()
    state = { state: 'stopped' }
  }

  return {
    get state() {
      return state
    },
    /** A page switched the sync on (or off) or asked again. */
    set(client, on) {
      if (!on) return this.leave(client)
      const first = listeners.size === 0
      listeners.add(client)
      if (first) start()
      else room.sendTo(client, { type: 'sysaudio_state', ...state })
    },
    leave(client) {
      listeners.delete(client)
      if (!listeners.size && (child || state.state !== 'stopped')) stop()
    },
    /** One message from a page, already known to be about system audio. */
    message(client, raw) {
      try {
        const msg = JSON.parse(raw.toString())
        if (msg.type === 'sysaudio' && typeof msg.on === 'boolean') this.set(client, msg.on)
      } catch {
        /* not ours */
      }
    },
    stop() {
      listeners.clear()
      stop()
    },
  }
}
