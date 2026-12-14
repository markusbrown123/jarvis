// node --test src/lib/sendguard.test.mjs — text the page copied or a job card shows is never sent as Markus's message; a repeated message is never dropped (it is not the guard's job).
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

test('a repeated message is not a card text: sending the same thing twice sends twice', () => {
  assert.equal(g.isRepeat, undefined)
  assert.equal(g.REPEAT_MS, undefined)
  assert.equal(g.isCardText('open the finance page', {}, null), false)
  assert.equal(g.isCardText('open the finance page', {}, null), false)
})
