// node --test src/station/balcony.test.mjs — the terrace: the sliding door gates the walk-out; on foot, anywhere, the wheel only equips (slowing time while open), using the equipped item is separate, Q sips the whiskey (left hand) and E lights and draws a cigarette (right hand).
import assert from 'node:assert/strict'
import test, { after, before, beforeEach } from 'node:test'
import { createServer } from 'vite'

let vite, b, l, w, t
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  b = await vite.ssrLoadModule('/src/station/balconystate.ts')
  l = await vite.ssrLoadModule('/src/station/layout.ts')
  w = await vite.ssrLoadModule('/src/station/itemwheel.ts')
  t = await vite.ssrLoadModule('/src/station/timescale.ts')
})
after(() => vite.close())
beforeEach(() => {
  b.handReset()
  w.closeWheel()
})

const HERE = [0, 0]
const TERRACE = [0, -23]
const AT_TABLE = () => [l.TABLE.x + 1, l.TABLE.z + 1]
const key = (k, repeat = false, timeStamp = 0) => ({ key: k, repeat, timeStamp })
/** Steer the wheel's dot to the middle of segment `i` (from the top, clockwise). */
const aimAt = (i) => {
  const a = (i / w.ITEMS.length) * Math.PI * 2 - Math.PI / 2
  w.aimWheel(Math.cos(a) * w.WHEEL_REACH, Math.sin(a) * w.WHEEL_REACH, true)
}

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

for (const [name, p] of [['indoors', HERE], ['on the terrace', TERRACE]]) {
  test(`${name}: Q sips the equipped whiskey (left hand), E lights and draws an equipped cigarette (right hand)`, () => {
    b.handStep(0.1, ...p)
    b.equip('whiskey')
    assert.equal(b.itemE(), false)
    assert.equal(b.HAND.act, 'none')
    assert.equal(b.itemQ(), true)
    assert.equal(b.HAND.glass, true)
    assert.equal(b.HAND.act, 'sip')
    b.handStep(b.SIP_S + 0.1, ...p)
    assert.ok(b.HAND.level < 1)
    b.equip('cigarette')
    assert.equal(b.itemQ(), false)
    assert.equal(b.itemE(), true)
    assert.equal(b.HAND.act, 'light')
    b.handStep(b.actSeconds('light', 'cigarette') + 0.1, ...p)
    assert.equal(b.HAND.lit, true)
    assert.equal(b.itemE(), true)
    assert.equal(b.HAND.act, 'drag')
    b.handStep(b.DRAG_S + 0.1, ...p)
    assert.ok(b.HAND.len < 1)
  })
}

test('with empty hands neither E nor Q takes anything out or drinks', () => {
  assert.equal(b.itemE(), false)
  assert.equal(b.itemQ(), false)
  assert.equal(b.HAND.equipped, null)
  assert.equal(b.HAND.act, 'none')
  assert.equal(b.HAND.glass, false)
})

test('the bottle and the smokes are the right hand, the glass the left', () => {
  assert.equal(b.handOf('whiskey'), 'left')
  for (const id of ['bottle', 'cigarette', 'cigar', 'vape', 'bong']) assert.equal(b.handOf(id), 'right')
})

test('an empty glass is refilled at the bar table only', () => {
  b.equip('whiskey')
  b.HAND.level = 0
  b.handStep(0.1, ...HERE)
  const heard = []
  const off = b.onBeat((x) => heard.push(x))
  assert.equal(b.itemQ(), false)
  off()
  assert.deepEqual(heard, ['nope'])
  b.handStep(0.1, ...AT_TABLE())
  assert.equal(b.itemQ(), true)
  assert.equal(b.HAND.act, 'pour')
  b.handStep(5, ...AT_TABLE())
  assert.equal(b.HAND.level, 1)
})

test('a cigarette burns down to a butt that using it flicks away; what is in hand stays when you walk indoors', () => {
  b.equip('cigarette')
  b.HAND.lit = true
  for (let i = 0; i < 12 && b.HAND.len > 0.21; i++) {
    b.itemE()
    b.handStep(b.DRAG_S + 0.1, ...TERRACE)
  }
  b.handStep(3, ...HERE)
  assert.equal(b.HAND.smoke, 'cigarette')
  assert.equal(b.itemE(), true)
  assert.equal(b.HAND.act, 'toss')
  b.handStep(2, ...HERE)
  assert.equal(b.HAND.smoke, null)
  assert.equal(b.HAND.equipped, null)
})

test('Tab opens the wheel; held and let go it equips the slot under the mouse, tapped it stays open for a number key', () => {
  w.wheelKey(key('Tab', false, 1000), true)
  assert.equal(w.wheelOpen(), true)
  aimAt(3)
  assert.equal(w.ITEMS[w.useWheel.getState().hover].id, 'vape')
  w.wheelKey(key('Tab', false, 1500), false)
  assert.equal(w.wheelOpen(), false)
  assert.equal(b.HAND.equipped, 'vape')
  assert.equal(b.HAND.smoke, 'vape')
  assert.equal(b.HAND.act, 'none')
  w.wheelKey(key('Tab', false, 2000), true)
  w.wheelKey(key('Tab', false, 2050), false)
  assert.equal(w.wheelOpen(), true)
  assert.equal(w.wheelKey(key('6'), true), false)
  assert.equal(w.wheelOpen(), true)
  assert.equal(w.wheelKey(key('1'), true), true)
  assert.equal(w.wheelOpen(), false)
  assert.equal(b.HAND.equipped, 'cigarette')
  assert.equal(b.HAND.smoke, 'cigarette')
  assert.equal(b.HAND.act, 'none')
  assert.equal(b.HAND.lit, false)
  assert.equal(b.activate(), true)
  assert.equal(b.HAND.act, 'light')
  b.handStep(b.actSeconds('light', 'cigarette') + 0.1, ...HERE)
  assert.equal(b.HAND.lit, true)
  assert.equal(b.activate(), true)
  assert.equal(b.HAND.act, 'drag')
})

test('the wheel slows time and the world while it is open, and the same slot again puts the item away', () => {
  assert.equal(t.slowmoOn(), false)
  w.openWheel()
  assert.equal(t.slowmoOn(), true)
  aimAt(1)
  w.commitWheel()
  assert.equal(t.slowmoOn(), false)
  assert.equal(b.HAND.equipped, 'whiskey')
  assert.equal(b.HAND.glass, true)
  assert.equal(b.HAND.act, 'none')
  assert.equal(w.useWheel.getState().equipped, 'whiskey')
  w.openWheel()
  aimAt(1)
  w.commitWheel()
  assert.equal(b.HAND.equipped, null)
  assert.equal(b.HAND.glass, false)
  assert.equal(w.useWheel.getState().equipped, null)
})

test('choosing a slot never uses the item; another slot replaces it', () => {
  const heard = []
  const off = b.onBeat((x) => heard.push(x))
  for (const i of [0, 2, 3, 1, 0]) {
    w.openWheel()
    aimAt(i)
    w.commitWheel()
    assert.equal(b.HAND.act, 'none')
    assert.equal(b.HAND.equipped, w.ITEMS[i].id)
  }
  off()
  assert.equal(
    heard.some((x) => x === 'sip' || x === 'pourStart' || x === 'lighter' || x === 'inhale'),
    false,
  )
  assert.equal(b.HAND.smoke, 'cigarette')
  assert.equal(b.HAND.glass, false)
  assert.equal(b.HAND.lit, false)
})

test('the wheel offers the cigarette, whiskey, Johnnie Walker, cart and cigar; the bong has its own table in the house', () => {
  assert.deepEqual(
    w.ITEMS.map((i) => i.id),
    ['cigarette', 'whiskey', 'bottle', 'vape', 'cigar'],
  )
})

test('every segment of the ring is reached by pointing at its middle, and the hub is a dead zone', () => {
  w.openWheel()
  for (let i = 0; i < w.ITEMS.length; i++) {
    aimAt(i)
    assert.equal(w.useWheel.getState().hover, i)
  }
  w.aimWheel(3, -3, true)
  assert.equal(w.useWheel.getState().hover, -1)
  w.aimWheel(500, 0, true)
  assert.ok(Math.hypot(w.useWheel.getState().cx, w.useWheel.getState().cy) <= w.WHEEL_REACH + 1e-6)
})

for (const [name, p] of [['indoors', HERE], ['on the terrace', TERRACE]]) {
  test(`${name}: the Johnnie Walker slot only takes the bottle; using it pours the glass full, then it will not pour over a full one`, () => {
    w.openWheel()
    aimAt(2)
    w.commitWheel()
    assert.equal(b.HAND.equipped, 'bottle')
    assert.equal(b.HAND.act, 'none')
    assert.equal(b.activate(), false)
    assert.equal(b.HAND.act, 'none')
    b.HAND.level = 0.3
    const heard = []
    const off = b.onBeat((x) => heard.push(x))
    assert.equal(b.activate(), true)
    assert.equal(b.HAND.act, 'pour')
    assert.equal(b.HAND.glass, true)
    b.handStep(b.actSeconds('pour', null) + 0.1, ...p)
    off()
    assert.equal(b.HAND.act, 'none')
    assert.equal(b.HAND.level, 1)
    assert.deepEqual(
      heard.filter((x) => x === 'pourStart' || x === 'pourEnd'),
      ['pourStart', 'pourEnd'],
    )
    assert.equal(b.activate(), false)
  })

  test(`${name}: the bong is lit, drawn on and put out of mind like any smoke, and a cigarette from the wheel replaces it`, () => {
    b.equip('bong')
    assert.equal(b.HAND.smoke, 'bong')
    assert.equal(b.HAND.act, 'none')
    assert.equal(b.activate(), true)
    assert.equal(b.HAND.act, 'light')
    b.handStep(b.actSeconds('light', 'bong') + 0.1, ...p)
    assert.equal(b.HAND.lit, true)
    assert.equal(b.itemE(), true)
    assert.equal(b.HAND.act, 'drag')
    b.handStep(b.actSeconds('drag', 'bong') + 0.1, ...p)
    assert.equal(b.HAND.len, 1)
    w.openWheel()
    aimAt(0)
    w.commitWheel()
    assert.equal(b.HAND.smoke, 'cigarette')
    assert.equal(b.HAND.lit, false)
  })
}

test('using with nothing equipped does nothing', () => {
  assert.equal(b.activate(), false)
  assert.equal(b.HAND.act, 'none')
})

test('the cart is ready to draw on as soon as it is taken: no lighting step, the first use is a pull', () => {
  b.handReset()
  b.equip('vape')
  assert.equal(b.HAND.lit, true)
  assert.equal(b.activate(), true)
  assert.equal(b.HAND.act, 'drag')
  b.handStep(b.actSeconds('drag', 'vape') + 0.1, ...HERE)
  assert.equal(b.HAND.act, 'none')
  assert.equal(b.HAND.equipped, 'vape')
})

test('the cigar is its own slot: lit, then drawn on, and it burns slower than a cigarette', () => {
  b.handReset()
  b.equip('cigar')
  assert.equal(b.HAND.smoke, 'cigar')
  assert.equal(b.activate(), true)
  assert.equal(b.HAND.act, 'light')
  b.handStep(b.actSeconds('light', 'cigar') + 0.1, ...HERE)
  assert.equal(b.HAND.lit, true)
  assert.ok(b.SMOKES.cigar.cost < b.SMOKES.cigarette.cost)
})
