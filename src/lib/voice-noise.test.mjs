// node --test src/lib/voice-noise.test.mjs — what the voice loop throws away as the room, not Markus.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite
let noiseReason
before(async () => {
  globalThis.window = globalThis
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  ;({ noiseReason } = await vite.ssrLoadModule('/src/lib/voice.ts'))
})
after(() => vite.close())

test('ordinary sentences pass, with or without a confidence reading', () => {
  assert.equal(noiseReason("what's the weather in London"), null)
  assert.equal(noiseReason('what time is it', 0.9), null)
})

test('low-confidence transcripts are dropped', () => {
  assert.match(noiseReason('check out this new reel guys', 0.2), /low-confidence/)
})

test('tiny fragments and filler sounds are dropped', () => {
  assert.ok(noiseReason('a'))
  assert.ok(noiseReason('uh'))
  assert.ok(noiseReason('hmm'))
})

test('his name and the control words always get through', () => {
  assert.equal(noiseReason('Jarvis', 0.9), null)
  assert.equal(noiseReason('no', 0.9), null)
  assert.equal(noiseReason('stop', 0.9), null)
})
