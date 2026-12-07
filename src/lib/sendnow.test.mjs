// node --test src/lib/sendnow.test.mjs — "Send now" while he speaks: sent at once once the answer has finished arriving, never dropped, never stopping the agent.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, plan
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  ;({ planSendNow: plan } = await vite.ssrLoadModule('/src/lib/sendnow.ts'))
})
after(() => vite.close())

test('only his voice is playing (the answer is all in): it goes now', () => {
  assert.deepEqual(plan('  and the other one too ', null, false), { text: 'and the other one too', now: true })
})

test('the answer is still being produced: it waits for the turn, so the agent is not interrupted', () => {
  assert.deepEqual(plan('wait, one more thing', null, true), { text: 'wait, one more thing', now: false })
})

test('a message already waiting goes with it, in order', () => {
  assert.deepEqual(plan('second', 'first', true), { text: 'first\nsecond', now: false })
  assert.deepEqual(plan('second', 'first', false), { text: 'first\nsecond', now: true })
})

test('nothing typed, nothing sent', () => {
  assert.equal(plan('   ', 'first', false), null)
})
