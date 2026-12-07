// node --test src/lib/optionmute.test.mjs — Option (Wispr Flow's key) closes the mic while it is down and puts it back a moment after it comes up; it never sends anything.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, g
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  g = await vite.ssrLoadModule('/src/lib/optionmute.ts')
})
after(() => vite.close())

const RESTORE = 40
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const key = (target, type, k) => {
  const e = new Event(type, { cancelable: true })
  e.key = k
  target.dispatchEvent(e)
  return e
}

function rig({ mic = true, wispr = false, active = true } = {}) {
  const s = { mic, wispr, spoke: 0, sent: 0, log: [] }
  const target = new EventTarget()
  const stop = g.watchOption(
    {
      active: () => active,
      micOn: () => s.mic,
      canResume: () => !s.wispr,
      silence: () => void s.spoke++,
      pause: () => {
        s.mic = false
        s.log.push('pause')
      },
      resume: () => {
        s.mic = true
        s.log.push('resume')
      },
    },
    target,
    RESTORE,
  )
  return { s, target, stop }
}

test('the restore delay is about a second and a half', () => {
  assert.equal(g.OPTION_RESTORE_MS, 1500)
})

test('Option down closes the mic and cuts his voice at once; up brings the mic back after the delay', async () => {
  const { s, target, stop } = rig()
  const down = key(target, 'keydown', 'Alt')
  assert.equal(s.mic, false)
  assert.equal(s.spoke, 1)
  assert.equal(down.defaultPrevented, false, 'the key still reaches Wispr Flow')
  key(target, 'keyup', 'Alt')
  assert.equal(s.mic, false, 'still closed right after release, while Wispr pastes')
  await wait(RESTORE / 2)
  assert.equal(s.mic, false)
  await wait(RESTORE)
  assert.equal(s.mic, true)
  assert.deepEqual(s.log, ['pause', 'resume'])
  stop()
})

test('muted before: Option never turns the mic on', async () => {
  const { s, target, stop } = rig({ mic: false })
  key(target, 'keydown', 'Alt')
  key(target, 'keyup', 'Alt')
  await wait(RESTORE * 2)
  assert.equal(s.mic, false)
  assert.deepEqual(s.log, [])
  assert.equal(s.spoke, 1, 'he is still cut off')
  stop()
})

test('pressing Option again before the delay ends keeps the mic closed, then one restore', async () => {
  const { s, target, stop } = rig()
  key(target, 'keydown', 'Alt')
  key(target, 'keyup', 'Alt')
  await wait(RESTORE / 2)
  key(target, 'keydown', 'Alt')
  await wait(RESTORE * 2)
  assert.equal(s.mic, false, 'held again: still closed')
  key(target, 'keyup', 'Alt')
  await wait(RESTORE * 2)
  assert.equal(s.mic, true)
  assert.deepEqual(s.log, ['pause', 'resume'])
  stop()
})

test('turned on by hand during the pause: left alone; Wispr Flow mode: not reopened', async () => {
  const a = rig()
  key(a.target, 'keydown', 'Alt')
  key(a.target, 'keyup', 'Alt')
  a.s.mic = true
  await wait(RESTORE * 2)
  assert.deepEqual(a.s.log, ['pause'])
  a.stop()

  const b = rig()
  key(b.target, 'keydown', 'Alt')
  key(b.target, 'keyup', 'Alt')
  b.s.wispr = true
  await wait(RESTORE * 2)
  assert.equal(b.s.mic, false)
  assert.deepEqual(b.s.log, ['pause'])
  b.stop()
})

test('other keys, and Option while he is not up, do nothing', async () => {
  const { s, target, stop } = rig()
  key(target, 'keydown', 'Shift')
  key(target, 'keyup', 'Shift')
  assert.equal(s.mic, true)
  assert.equal(s.spoke, 0)
  stop()

  const off = rig({ active: false })
  key(off.target, 'keydown', 'Alt')
  assert.equal(off.s.mic, true)
  assert.equal(off.s.spoke, 0)
  off.stop()
})

test('Option on its own sends nothing, and a page that comes back after a missed release restores the mic', async () => {
  const { s, target, stop } = rig()
  key(target, 'keydown', 'Alt')
  target.dispatchEvent(new Event('focus'))
  await wait(RESTORE * 2)
  assert.equal(s.mic, true)
  assert.equal(s.sent, 0)
  stop()
  key(target, 'keydown', 'Alt')
  assert.equal(s.mic, true, 'stopped watching')
})
