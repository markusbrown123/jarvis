// node --test bridge/test/sysaudio.test.mjs — system audio for the beat sync. The helper is a stand-in that plays a
// generated drum loop (and one that is denied); the real room, WebSocket server and the page's own beat tracker are used.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { createServer } from 'vite'
import { WebSocket, WebSocketServer } from 'ws'
import { createRoom, serveRoom } from '../room.mjs'
import { BINS_SENT, FFT, NEED_ID, SAMPLE_RATE, SETTINGS_PATH, createSysAudio, spectrumOf, supported } from '../sysaudio.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(check, what, ms = 4000) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (check()) return
    await sleep(20)
  }
  assert.fail(`timed out waiting for: ${what}`)
}

const dir = mkdtempSync(join(tmpdir(), 'sysaudio-'))
// Plays a kick on every beat (louder on the one) and a quiet hat, in real time, as mono float PCM.
const loop = join(dir, 'loop.mjs')
writeFileSync(
  loop,
  `const SR = ${SAMPLE_RATE}, bpm = Number(process.env.BPM ?? 120), beat = 60 / bpm
process.stderr.write('STATUS running\\n')
let made = 0, t0 = performance.now()
process.stdin.resume(); process.stdin.on('end', () => process.exit(0))
setInterval(() => {
  const want = Math.floor(((performance.now() - t0) / 1000) * SR)
  const out = new Float32Array(want - made)
  for (let k = 0; k < out.length; k++) {
    const t = (made + k) / SR, since = t % beat, bar = Math.floor(t / beat) % 4
    const f = 45 + 110 * Math.exp(-since * 28)
    out[k] = (bar === 0 ? 0.8 : 0.55) * Math.sin(2 * Math.PI * f * since) * Math.exp(-since * 9) + (Math.random() - 0.5) * 0.002
  }
  made = want
  process.stdout.write(Buffer.from(out.buffer))
}, 10)
`,
)
const denied = join(dir, 'denied.mjs')
writeFileSync(denied, `process.stderr.write('STATUS denied\\n'); process.exit(3)\n`)
const broken = join(dir, 'broken.mjs')
writeFileSync(broken, `process.stderr.write('STATUS error no display\\n'); process.exit(4)\n`)

const fakeHub = () => {
  const items = {}
  return {
    items,
    getItem: (id) => items[id] ?? null,
    upsertItem: (p) => void (items[p.id] = { ...items[p.id], ...p }),
  }
}

async function setup(script, env = {}) {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' })
  await new Promise((r) => wss.once('listening', r))
  const room = createRoom()
  const hub = fakeHub()
  const logs = []
  const sys = createSysAudio({
    room,
    hub,
    log: (l) => logs.push(l),
    helper: { binary: script, source: script },
    compile: async () => {},
    check: () => ({ ok: true }),
    spawnHelper: (bin, _args, opts) => spawn(process.execPath, [bin], { ...opts, env: { ...process.env, ...env } }),
  })
  serveRoom(wss, room, () => ({ servers: () => [], onMessage() {}, close() {} }), () => {}, sys)
  const ws = new WebSocket(`ws://127.0.0.1:${wss.address().port}`)
  const page = { frames: [], states: [] }
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString())
    if (m.type === 'sysaudio') page.frames.push(m)
    if (m.type === 'sysaudio_state') page.states.push(m)
  })
  await new Promise((r) => ws.once('open', r))
  return { ws, page, hub, logs, sys, stop: () => (sys.stop(), ws.close(), wss.close()) }
}

const stops = []
after(() => stops.forEach((s) => s()))

test('a pure tone shows up in the bin of its frequency, silence shows up as silence', () => {
  const tone = new Float32Array(FFT).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 750 * i) / SAMPLE_RATE))
  const { bins, db } = spectrumOf(tone)
  const hz = 750 / (SAMPLE_RATE / FFT)
  const peak = bins.indexOf(Math.max(...bins))
  assert.ok(Math.abs(peak - hz) <= 1, `peak at bin ${peak}, wanted ${hz}`)
  assert.ok(bins[peak] > 180, `a 0.5 tone reads strong, got ${bins[peak]}`)
  assert.ok(bins[100] < 40, 'far from the tone it is quiet')
  assert.ok(Math.abs(db - 20 * Math.log10(0.5 / Math.SQRT2)) < 0.2)
  const quiet = spectrumOf(new Float32Array(FFT))
  assert.equal(Math.max(...quiet.bins), 0)
  assert.equal(quiet.bins.length, BINS_SENT)
})

test('only a Mac on macOS 13 or later can run the helper', () => {
  assert.equal(supported('darwin', '25.6.0').ok, true)
  assert.equal(supported('darwin', '22.1.0').ok, true)
  assert.match(supported('darwin', '21.6.0').why, /macOS 13/)
  assert.match(supported('linux', '6.1').why, /only available on a Mac/)
})

test('a drum loop through the helper reaches the page as frames the page tracker locks its tempo to', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  const { BeatTracker } = await vite.ssrLoadModule('/src/lib/beat.ts')
  const s = await setup(loop, { BPM: '120' })
  stops.push(s.stop, () => vite.close())
  s.ws.send(JSON.stringify({ type: 'sysaudio', on: true }))
  await until(() => s.page.states.some((x) => x.state === 'running'), 'the helper to report running')
  const tracker = new BeatTracker(SAMPLE_RATE, 512)
  const spec = new Uint8Array(512)
  let beats = 0
  let locked = 0
  let maxDb = -200
  let used = 0
  const t0 = performance.now()
  while (performance.now() - t0 < 14000) {
    for (const f of s.page.frames.splice(0)) {
      spec.set(Buffer.from(f.s, 'base64'))
      const r = tracker.push(spec, performance.now() / 1000)
      used++
      maxDb = Math.max(maxDb, f.db)
      if (r.beat) beats++
      if (r.locked) locked = r.bpm
    }
    await sleep(16)
  }
  assert.ok(used > 14 * 40, `about sixty frames a second, got ${used} in 14 s`)
  assert.ok(maxDb > -30, `the loop is audible in the level, got ${maxDb} dB`)
  assert.ok(Math.abs(locked - 120) < 3, `locked on 120 BPM, got ${locked}`)
  assert.ok(beats >= 8, `beats ticked, got ${beats}`)
  assert.equal(s.hub.items[NEED_ID], undefined, 'no Needs card while it works')
})

test('a missing permission is told to the page, put on Needs with the exact path, and tried again', async () => {
  const s = await setup(denied)
  stops.push(s.stop)
  s.ws.send(JSON.stringify({ type: 'sysaudio', on: true }))
  await until(() => s.page.states.some((x) => x.state === 'denied'), 'a denied state')
  const need = s.hub.items[NEED_ID]
  assert.equal(need.state, 'open')
  assert.ok(need.instructions.includes(SETTINGS_PATH))
  assert.ok(need.actions.some((a) => a.kind === 'open' && a.url.startsWith('x-apple.systempreferences:')))
  assert.ok(s.page.states.find((x) => x.state === 'denied').message.includes(SETTINGS_PATH))
  s.ws.send(JSON.stringify({ type: 'sysaudio', on: false }))
  await sleep(50)
  assert.equal(s.sys.state.state, 'stopped')
})

test('a helper that cannot work is given up on after a few tries and the page is told to use the fallback', async () => {
  const s = await setup(broken)
  stops.push(s.stop)
  s.ws.send(JSON.stringify({ type: 'sysaudio', on: true }))
  await until(() => s.page.states.some((x) => x.state === 'unavailable'), 'the unavailable state', 12000)
  assert.equal(s.page.states.at(-1).reason, 'crashed')
})

test('the helper is stopped when the last page leaves', async () => {
  const s = await setup(loop)
  stops.push(s.stop)
  s.ws.send(JSON.stringify({ type: 'sysaudio', on: true }))
  await until(() => s.page.states.some((x) => x.state === 'running'), 'running')
  s.ws.close()
  await until(() => s.sys.state.state === 'stopped', 'stopped after the page left')
})
