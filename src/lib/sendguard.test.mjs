// node --test src/lib/sendguard.test.mjs — text the page copied or a job card shows is never sent as Markus's message; the same message twice in a row is one.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, g
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  g = await vite.ssrLoadModule('/src/lib/sendguard.ts')
})
after(() => vite.close())

const ERR = 'Tower explorer: next milestone toward a sellable product. Reached maximum number of turns (40)'

test('text the page copied is not his message, for ten minutes', () => {
  g.noteCopied(ERR, 1000)
  assert.equal(g.isCardText(`  ${ERR}\n`, {}, null, 2000), true)
  assert.equal(g.isCardText(ERR, {}, null, 1000 + 11 * 60 * 1000), false)
})

test('a job card or the error banner is not his message', () => {
  const jobs = { a: { id: 'a', title: 'Tower explorer', blocker: 'Reached maximum number of turns (40)' } }
  assert.equal(g.isCardText('Tower explorer: Reached maximum number of turns (40)', jobs, null), true)
  assert.equal(g.isCardText('mic is blocked', {}, 'mic is blocked'), true)
  assert.equal(g.isCardText('what is on my calendar', jobs, 'mic is blocked'), false)
})

test('the same message within the window is a repeat; a different one or a later one is not', () => {
  const last = { text: 'open the finance page', at: 1000 }
  assert.equal(g.isRepeat('open the  finance page', last, 5000), true)
  assert.equal(g.isRepeat('open the finance page', last, 1000 + g.REPEAT_MS), false)
  assert.equal(g.isRepeat('something else', last, 2000), false)
  assert.equal(g.isRepeat('open the finance page', null, 2000), false)
})
