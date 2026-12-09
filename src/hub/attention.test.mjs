// node --test src/hub/attention.test.mjs — the attention chime, driven by simulated hub events.
// The real attention.ts and sfx.ts run (loaded through Vite); the audio device and the clock are faked.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const audio = { oscillators: 0 }
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} })
const node = () => ({ connect: (n) => n, disconnect() {}, gain: param(), frequency: param(), Q: param() })
class FakeAudioContext {
  state = 'running'
  currentTime = 0
  sampleRate = 8000
  destination = {}
  createGain = node
  createBiquadFilter = node
  createBuffer = (_c, n) => ({ getChannelData: () => new Float32Array(n) })
  createBufferSource = () => ({ ...node(), start() {} })
  createOscillator() {
    audio.oscillators++
    return { ...node(), start() {}, stop() {} }
  }
  resume() { return Promise.resolve() }
}

let vite, att, hub, sfx, store
let clock = 1_000_000
let talking = false
let stop = () => {}
const chimes = () => audio.oscillators / 5 // five oscillators per chime
const tick = () => sleep(40) // the controller polls every 10 ms here

const item = (id) => ({ id, source: 'test', project: 'jarvis', title: id, priority: 'P2', state: 'open', createdAt: 1, updatedAt: 1 })
const job = (id, state) => ({ id, source: 'jarvis', project: 'jarvis', title: id, state, updatedAt: 1 })
const feed = (items = [], jobs = []) => ({
  items: Object.fromEntries(items.map((i) => [i.id, i])),
  jobs: Object.fromEntries(jobs.map((j) => [j.id, j])),
})
const push = (items, jobs) => hub.useHub.setState({ state: feed(items, jobs) })

before(async () => {
  const g = globalThis
  g.window = g
  g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  g.AudioContext = FakeAudioContext
  g.matchMedia = () => ({ matches: false, addEventListener() {} })
  g.location = { hostname: 'localhost', search: '', protocol: 'http:', host: 'localhost' }
  g.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) })
  g.WebSocket = class { close() {} }
  g.document = { visibilityState: 'visible', addEventListener() {} }
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  sfx = await vite.ssrLoadModule('/src/lib/sfx.ts')
  hub = await vite.ssrLoadModule('/src/hub/client.ts')
  att = await vite.ssrLoadModule('/src/hub/attention.ts')
  store = (await vite.ssrLoadModule('/src/store.ts')).useStore
  sfx.soundAllowed() // creates the (fake) audio context
  // The chime ships off (client.ts DEFAULT_PREFS); these tests are about what it does when it is on.
  hub.useHub.getState().setPrefs({ attentionChime: true, chimeVolume: 0.6 }) // loadPrefs silences it once; give it a volume to count
  push([item('old')], [job('old-job', 'completed')])
  stop = att.startAttention({ speaking: () => talking, now: () => clock, every: 10 })
})

after(async () => {
  stop()
  await vite?.close()
  setTimeout(() => process.exit(0), 50).unref()
})

test('what was already there at start is not news', async () => {
  await tick()
  assert.equal(chimes(), 0)
})

test('a new Needs item rings one chime and pulses the reactor, with the mic muted', async () => {
  store.getState().setMicArmedFlag(false)
  push([item('old'), item('n1')], [job('old-job', 'completed')])
  await tick()
  assert.equal(chimes(), 1)
  assert.ok(att.attentionPulse() > 0.05, 'the reactor swells')
  assert.ok(att.attentionBusy(), 'announcements hold off while it rings')
  assert.equal(att.attentionPulse(Date.now() + 5000), 0, 'and it settles')
})

test('a second one inside 30 seconds is held, then rings once the gap has passed', async () => {
  clock += 10_000
  push([item('old'), item('n1'), item('n2')], [job('old-job', 'completed')])
  await tick()
  assert.equal(chimes(), 1, 'held')
  clock += 21_000
  await tick()
  assert.equal(chimes(), 2, 'rang after the gap')
})

test('events that land together share one chime; a job ending and a question count too', async () => {
  clock += 31_000
  push(
    [item('old'), item('n1'), item('n2'), item('n3'), item('n4')],
    [job('old-job', 'completed'), job('j1', 'completed'), job('j2', 'failed'), job('j3', 'needs_markus')],
  )
  await tick()
  assert.equal(chimes(), 3)
  await tick()
  assert.equal(chimes(), 3, 'and nothing repeats')
})

test('never while he is mid-sentence: it waits until he stops', async () => {
  clock += 31_000
  talking = true
  push([item('old'), item('n1'), item('n2'), item('n3'), item('n4'), item('n5')], [job('old-job', 'completed')])
  await tick()
  assert.equal(chimes(), 3, 'silent while he talks')
  talking = false
  await tick()
  assert.equal(chimes(), 4, 'rings when he finishes')
})

test('a Claude Code question counts', async () => {
  clock += 31_000
  hub.useHub.setState({ code: { writes: true, sessions: [{ id: 's1', state: 'approval', approval: { id: 'a1', tool: 'Bash', detail: 'ls' } }] } })
  await tick()
  assert.equal(chimes(), 5)
})

test('the toggle turns it off (and drops what was pending)', async () => {
  clock += 31_000
  hub.useHub.getState().setPrefs({ attentionChime: false })
  push([item('old'), item('n1'), item('late')], [job('old-job', 'completed')])
  await tick()
  hub.useHub.getState().setPrefs({ attentionChime: true })
  await tick()
  assert.equal(chimes(), 5)
})
