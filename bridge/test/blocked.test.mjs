// node --test bridge/test/blocked.test.mjs — Markus's standing rules (Dec 7): Ridge Rd and Furman St are held until tomorrow on screen, in blades and in speech; JARVIS restarts only when he says yes in that very message.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

const tmp = mkdtempSync(join(tmpdir(), 'jarvis-blocked-'))
process.env.JARVIS_DATA_DIR = join(tmp, 'data')
process.env.WALKTHROUGH_INBOX = join(tmp, 'Inbox')
mkdirSync(process.env.JARVIS_DATA_DIR)
const hold = await import('../hub/blocked.mjs')
const guard = await import('../hub/restartguard.mjs')
const hub = await import('../hub/store.mjs')
const pv = await import('../hub/projectview.mjs')
const wt = await import('../hub/walkthroughs.mjs')
const { displayServer } = await import('../panels.mjs')
const { hubServer } = await import('../hub/tools.mjs')

let vite, page
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  page = await vite.ssrLoadModule('/src/lib/blocked.ts')
})
after(() => vite.close())

const DAY = new Date(2026, 11, 7, 12).getTime()
const AFTER = new Date(2026, 11, 8, 7).getTime()

const NAMED = [
  '117 Ridge Rd, Rumson', 'ridge-rd', 'Ridge Road walkthrough', 'RIDGE_RD', '/Users/m/RealEstate/Inbox/ridge-rd/photo-01.jpg',
  'furman-st', 'Furman Street', '90 Furman St APT 1010', 'file?path=%2FUsers%2Fm%2FInbox%2Ffurman-st%2Fp01.jpg', 'zpid 2079500609',
]
const CLEAN = ['elm-st', 'Penfield 3', 'the ridge of the roof', 'a furnace', 'Miami tower demo', '/Users/m/RealEstate/Inbox/elm-st/p01.jpg']

test('the page and the bridge hold the same two names, and let everything else through', () => {
  for (const t of NAMED) {
    assert.equal(hold.isBlocked(t, DAY), true, t)
    assert.equal(page.isBlocked(t, DAY), true, `page: ${t}`)
  }
  for (const t of CLEAN) {
    assert.equal(hold.isBlocked(t, DAY), false, t)
    assert.equal(page.isBlocked(t, DAY), false, `page: ${t}`)
  }
})

test('it lifts by itself tomorrow morning, not before', () => {
  assert.equal(hold.isBlocked('ridge-rd', AFTER), false)
  assert.equal(page.isBlocked('ridge-rd', AFTER), false)
  assert.equal(hold.isBlocked('ridge-rd', new Date(2026, 11, 8, 5).getTime()), true)
})

test('speech and text lose the sentence, keep the rest', () => {
  const said = 'The Miami demo is done. The Ridge Rd cuts look better now! Next is Penfield.'
  for (const scrub of [hold.scrub, page.scrub]) {
    const out = scrub(said, DAY)
    assert.ok(!/ridge/i.test(out), out)
    assert.match(out, /Miami demo is done/)
    assert.match(out, /Next is Penfield/)
    assert.equal(scrub(said, AFTER), said)
  }
})

test('a blade or panel naming them never reaches the screen, and the model is told', async () => {
  const sent = []
  const s = displayServer((p) => sent.push(p), (b) => sent.push(b))
  const tools = s.instance._registeredTools
  for (const [name, args] of [
    ['display', { title: 'Photos', html: '<img src="/Users/m/RealEstate/Inbox/ridge-rd/photo-01.jpg">' }],
    ['display', { title: 'Furman St', html: '<p>Kitchen</p>' }],
    ['blade', { kind: 'image', url: '/Users/m/RealEstate/Inbox/furman-st/p01.jpg', title: 'Kitchen' }],
    ['blade', { kind: 'gallery', images: ['/Users/m/RealEstate/Inbox/ridge-rd/photo-02.jpg'], title: 'Rooms' }],
  ]) {
    const r = await tools[name].handler(args, {})
    assert.equal(r.isError, true, name)
    assert.match(r.content[0].text, /on hold until tomorrow/)
  }
  assert.deepEqual(sent, [])
  const ok = await tools.blade.handler({ kind: 'image', url: '/Users/m/RealEstate/Inbox/elm-st/p01.jpg', title: 'Kitchen' }, {})
  assert.ok(!ok.isError)
  assert.equal(sent.length, 1)
})

test('the dashboard never gets a job, item, preview or activity line that names them, and the Needs queue agrees', () => {
  const now = Date.now()
  hub.upsertJob({ id: 'j1', source: 'jarvis', project: 'realestate', title: 'Kling run for Furman St', state: 'running', createdAt: now, updatedAt: now })
  hub.upsertJob({ id: 'j2', source: 'jarvis', project: 'realestate', title: 'Miami tower demo', state: 'running', createdAt: now, updatedAt: now })
  hub.upsertItem({ id: 'i1', project: 'realestate', title: 'Approve the Ridge Rd cut', state: 'open', priority: 'P1' })
  hub.upsertItem({ id: 'i2', project: 'realestate', title: 'Pick the Miami tower', state: 'open', priority: 'P2' })
  hub.setPreview({ id: 'p1', project: 'realestate', kind: 'IMG', title: 'frame', file: '/Users/m/RealEstate/Inbox/ridge-rd/walkthrough/thumbnail.jpg' })
  hub.activity({ id: 'a1', source: 'jarvis', project: 'realestate', title: 'Walkthrough made: ridge-rd' })
  hub.activity({ id: 'a2', source: 'jarvis', project: 'realestate', title: 'Miami demo checked' })
  const s = hub.snapshot()
  assert.deepEqual(Object.keys(s.jobs), ['j2'])
  assert.deepEqual(Object.keys(s.items), ['i2'])
  assert.deepEqual(Object.keys(s.previews), [])
  assert.ok(s.activity.some((a) => a.id === 'a2'))
  assert.ok(!s.activity.some((a) => a.id === 'a1' || /furman|ridge/i.test(a.title)))
  assert.ok(!s.need.queue.includes('i1'))
  assert.notEqual(s.need.id, 'i1')
  assert.ok(!JSON.stringify(s).match(/ridge[ -]?rd|furman/i))
})

test('the Inbox, its review pages and its files leave them out and refuse them', async () => {
  for (const name of ['ridge-rd', 'furman-st', 'elm-st']) {
    mkdirSync(join(tmp, 'Inbox', name, 'walkthrough'), { recursive: true })
    writeFileSync(join(tmp, 'Inbox', name, 'p01.jpg'), 'x')
    writeFileSync(join(tmp, 'Inbox', name, 'walkthrough', 'thumbnail.jpg'), 'x')
  }
  assert.deepEqual(pv.inbox().listings.map((l) => l.name), ['elm-st'])
  await assert.rejects(pv.open('realestate', 'file', join(tmp, 'Inbox', 'ridge-rd', 'p01.jpg'), { run: async () => {} }), /on hold/i)
  assert.ok(pv.recent(join(tmp, 'Inbox')).every((f) => !/ridge|furman/.test(f.path)))
  const sig = wt.fileUrl('ridge-rd', 'thumbnail.jpg').split('/')[3]
  let status = null
  wt.serve({ method: 'GET' }, { writeHead: (c) => (status = c), end() {} }, `/api/walkthroughs/${sig}/ridge-rd/thumbnail.jpg`)
  assert.equal(status, 404)
  wt.take([{ listing: 'ridge-rd', status: 'rendered', result: { shots: 3, duration_s: 9, backend: 'x', cost_usd: 0 } }], 0)
  assert.ok(!hub.getItem('realestate:walkthrough:ridge-rd'))
})

// --- restarts ---

const say = (text, at) => guard.noteUser(text, at)
const T = 1_000_000

test('only an explicit yes to a restart in that very message restarts him', () => {
  for (const [msg, ok] of [
    ['restart yourself', true],
    ['Jarvis, restart yourself please', true],
    ['yes, update yourself', true],
    ['restart', true],
    ['what is the weather', false],
    ['how is the build going', false],
    ['do I need to restart you?', false],
    ["don't restart yourself", false],
    ['not yet, restart later', false],
    ['yes', false],
    ['the build says it needs a restart', false],
  ]) {
    guard._reset()
    say(msg, T)
    assert.equal(guard.mayRestart(T + 1000).ok, ok, msg)
  }
})

test('an old message does not count, and a grant is used up by the one restart', () => {
  guard._reset()
  say('restart yourself', T)
  assert.equal(guard.mayRestart(T + 11 * 60_000).ok, false)
  say('restart yourself', T + 20 * 60_000)
  assert.equal(guard.mayRestart(T + 20 * 60_000 + 500).ok, true)
  assert.equal(guard.mayRestart(T + 20 * 60_000 + 900).ok, false)
})

test('a plain yes counts only straight after JARVIS asked about restarting', () => {
  guard._reset()
  say('how is the build going', T)
  guard.noteReply('It is built. Shall I restart now?', T + 2000)
  say('yes', T + 5000)
  assert.equal(guard.mayRestart(T + 5500).ok, true)
  guard._reset()
  say('how is the build going', T)
  assert.equal(guard.mayRestart(T + 500).ok, false) // the model tried on its own: refused, and that is the offer
  say('yes', T + 5000)
  assert.equal(guard.mayRestart(T + 5500).ok, true)
  guard._reset()
  say('yes', T)
  assert.equal(guard.mayRestart(T + 500).ok, false)
})

test('self_restart and self_update change nothing without his yes (the tools themselves, with no restart ever launched)', async () => {
  const tools = hubServer({ emit() {}, runner: {}, phone: null, voice: null, sources: {}, code: null }).instance._registeredTools
  for (const name of ['self_restart', 'self_update']) {
    guard._reset()
    guard.noteUser('what is on my list', Date.now())
    const r = await tools[name].handler({}, {})
    assert.match(r.content[0].text, /not said yes|does not ask for a restart|Ask him/i, name)
  }
})
