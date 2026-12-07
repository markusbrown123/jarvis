// node --test src/lib/clap-double.test.mjs — one clap or snap does nothing; two in quick succession wake him.
// The real clap.ts and audio.ts run (loaded through Vite); the microphone and the audio worklet are faked,
// and levels are fed in by hand, one per 256-sample window (about 5.3 ms at 48 kHz).
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const WINDOW_MS = (256 * 1000) / 48000
let port = null

function install() {
  const g = globalThis
  const track = { readyState: 'live', label: 'MacBook Pro Microphone', muted: false, stop() {} }
  Object.defineProperty(g, 'navigator', {
    configurable: true,
    value: {
      mediaDevices: {
        enumerateDevices: async () => [],
        getUserMedia: async () => ({ getAudioTracks: () => [track], getTracks: () => [track] }),
      },
    },
  })
  g.AudioContext = class {
    sampleRate = 48000
    audioWorklet = { addModule: async () => {} }
    resume() {}
    close() {}
    createMediaStreamSource() {
      return { connect() {}, disconnect() {} }
    }
  }
  g.AudioWorkletNode = class {
    constructor() {
      this.port = {}
      port = this.port
    }
  }
  URL.createObjectURL = () => 'blob:fake'
  URL.revokeObjectURL = () => {}
}

let vite
let clap
before(async () => {
  install()
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  clap = await vite.ssrLoadModule('/src/lib/clap.ts')
})
after(async () => {
  await vite.close()
})

const quiet = (ms) => Array.from({ length: Math.round(ms / WINDOW_MS) }, () => 0.004)
/** A strike: up from nothing in one window, gone in the next few. */
const strike = () => [0.4, 0.004, 0.004, 0.004]

async function hear(...levels) {
  let n = 0
  const l = await clap.listenForClap(() => n++, { minPeak: 0.02 })
  assert.equal(l.listening, true)
  for (const v of levels.flat()) port.onmessage({ data: v })
  l.stop()
  return n
}

test('one clap does nothing', async () => {
  assert.equal(await hear(quiet(1500), strike(), quiet(3000)), 0)
})

test('two claps within a second wake him, once', async () => {
  assert.equal(await hear(quiet(1500), strike(), quiet(400), strike(), quiet(1500)), 1)
})

test('two claps a back-to-back 200 ms apart still count', async () => {
  assert.equal(await hear(quiet(1500), strike(), quiet(200), strike(), quiet(1500)), 1)
})

test('two claps further apart than that are two single claps', async () => {
  assert.equal(await hear(quiet(1500), strike(), quiet(2000), strike(), quiet(3000)), 0)
})

test('a third clap after a double is a new first, not another wake', async () => {
  assert.equal(await hear(quiet(1500), strike(), quiet(400), strike(), quiet(400), strike(), quiet(1500)), 1)
})

test('talking is no clap, however many times', async () => {
  // A syllable swells over tens of milliseconds and fades the same way; a strike does neither.
  const speech = Array.from({ length: 80 }, (_, i) => 0.004 + 0.1 * Math.sin((Math.PI * i) / 79) ** 2)
  assert.equal(await hear(quiet(1000), speech, quiet(300), speech, quiet(1000)), 0)
})
