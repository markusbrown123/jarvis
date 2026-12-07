// node --test src/station/balcony.test.mjs — the terrace: the sliding door gates the walk-out, and the whiskey and cigarette come and go with E and Q.
import assert from 'node:assert/strict'
import test, { after, before, beforeEach } from 'node:test'
import { createServer } from 'vite'

let vite, b, l
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  b = await vite.ssrLoadModule('/src/station/balconystate.ts')
  l = await vite.ssrLoadModule('/src/station/layout.ts')
})
after(() => vite.close())
beforeEach(() => b.handReset())

const T = () => [l.TABLE.x + 1, l.TABLE.z + 1]

test('the glass door can only be walked through once it is open', () => {
  const inDoor = [0, -(l.HOUSE.r)]
  l.SLIDER.open = 0.5
  assert.equal(l.walkable(...inDoor, 0.3), false)
  l.SLIDER.open = 1
  assert.equal(l.walkable(...inDoor, 0.3), true)
})

test('the door is open for every view but walking, which opens it only near', () => {
  assert.equal(b.doorTarget(false, 0, 0), 1)
  assert.equal(b.doorTarget(true, 0, 0), 0)
  assert.equal(b.doorTarget(true, 0, -11), 1)
})

test('at the table E pours and Q takes a cigarette; away from it there is nothing', () => {
  assert.equal(b.balconyUse(0, 0).hint, null)
  const u = b.balconyUse(...T())
  assert.match(u.hint, /pour a whiskey/)
  assert.match(u.hint, /take a cigarette/)
  u.e()
  u.q()
  assert.equal(b.HAND.glass, true)
  assert.equal(b.HAND.cig, true)
})

test('a sip lowers the level; an empty glass wants the table', () => {
  b.HAND.glass = true
  const p = [0, -23]
  assert.ok(b.onTerrace(...p) && !b.atTable(...p))
  b.balconyUse(...p).e()
  assert.equal(b.HAND.act, 'sip')
  b.handStep(b.SIP_S + 0.1, ...p)
  assert.equal(b.HAND.act, 'none')
  assert.ok(b.HAND.level < 1)
  b.HAND.level = 0
  assert.match(b.balconyUse(...p).hint, /empty/)
})

test('a cigarette burns down and is gone; going indoors puts everything down', () => {
  b.HAND.cig = true
  const p = [0, -23]
  for (let i = 0; i < 6 && b.HAND.cig; i++) {
    b.balconyUse(...p).q()
    b.handStep(b.DRAG_S + 0.1, ...p)
  }
  assert.equal(b.HAND.cig, false)
  b.HAND.glass = true
  b.handStep(0.1, 0, 0)
  assert.equal(b.HAND.glass, false)
})
