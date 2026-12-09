// node --test src/station/balcony.test.mjs — the terrace: the sliding door gates the walk-out; on foot, anywhere, the wheel only equips (slowing time while open), using the equipped item is separate, Q sips the whiskey (left hand) and E lights and draws a cigarette (right hand), a draw lasting as long as the button is held.
import assert from 'node:assert/strict'
import test, { after, before, beforeEach } from 'node:test'
import { createServer } from 'vite'

let vite, b, l, w, t, h
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  b = await vite.ssrLoadModule('/src/station/balconystate.ts')
  l = await vite.ssrLoadModule('/src/station/layout.ts')
  w = await vite.ssrLoadModule('/src/station/itemwheel.ts')
  t = await vite.ssrLoadModule('/src/station/timescale.ts')
  h = await vite.ssrLoadModule('/src/station/high.ts')
})
after(() => vite.close())
beforeEach(() => {
  b.handReset()
  h.highReset()
  w.closeWheel()
})

const HERE = [0, 0]
const TERRACE = [0, -23]
const AT_TABLE = () => [l.TABLE.x + 1, l.TABLE.z + 1]
const key = (k, repeat = false, timeStamp = 0) => ({ key: k, repeat, timeStamp })
/** Hold the use button for `secs` past the raise (the draw has already been started), let go, and run the breath out to its end. */
const hold = (secs, p = HERE) => {
  const k = b.SMOKES[b.HAND.smoke ?? 'cigarette']
  for (let i = 0; i < Math.ceil((k.up + secs) / 0.05); i++) b.handStep(0.05, ...p)
  b.releaseUse()
  for (let i = 0; i < 400 && b.HAND.act !== 'none'; i++) b.handStep(0.05, ...p)
}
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
    hold(1, p)
    assert.equal(b.HAND.act, 'none')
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
    hold(2, TERRACE)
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
  aimAt(2)
  assert.equal(w.ITEMS[w.useWheel.getState().hover].id, 'vape')
  w.wheelKey(key('Tab', false, 1500), false)
  assert.equal(w.wheelOpen(), false)
  assert.equal(b.HAND.equipped, 'vape')
  assert.equal(b.HAND.smoke, 'vape')
  assert.equal(b.HAND.act, 'none')
  w.wheelKey(key('Tab', false, 2000), true)
  w.wheelKey(key('Tab', false, 2050), false)
  assert.equal(w.wheelOpen(), true)
  assert.equal(w.wheelKey(key('5'), true), false)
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

test('the wheel offers the cigarette, whiskey, cart and cigar; the Johnnie Walker is on the terrace bar table and the bong on its own table in the house', () => {
  assert.deepEqual(
    w.ITEMS.map((i) => i.id),
    ['cigarette', 'whiskey', 'vape', 'cigar'],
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

test('the Johnnie Walker lives on the terrace bar table: E there pours a glass from it and it goes back, leaving the glass in hand; with the glass, E sips', () => {
  const heard = []
  const off = b.onBeat((x) => heard.push(x))
  b.handStep(0.05, ...AT_TABLE())
  assert.equal(b.barTable(), true)
  assert.equal(b.HAND.equipped, 'bottle')
  assert.equal(b.HAND.act, 'pour')
  assert.equal(b.HAND.glass, true)
  b.handStep(b.actSeconds('pour', null) + 0.1, ...AT_TABLE())
  assert.equal(b.HAND.act, 'none')
  assert.equal(b.HAND.level, 1)
  assert.equal(b.HAND.equipped, 'whiskey')
  assert.equal(b.barTable(), true)
  assert.equal(b.HAND.act, 'sip')
  off()
  assert.deepEqual(heard.filter((x) => x === 'pourStart' || x === 'pourEnd'), ['pourStart', 'pourEnd'])
})

test('the ashtray on the bar table: a lit smoke taps its ash into it, then is put out in it; an unlit one is not taken', () => {
  b.equip('cigarette')
  assert.equal(b.barTable(), false)
  assert.equal(b.HAND.equipped, 'cigarette')
  b.activate()
  for (let i = 0; i < 100 && b.HAND.act !== 'none'; i++) b.handStep(0.05, ...AT_TABLE())
  assert.equal(b.HAND.lit, true)
  b.HAND.ash = 0.6
  const heard = []
  const off = b.onBeat((x) => heard.push(x))
  assert.equal(b.barTable(), true)
  assert.equal(b.HAND.ash, 0)
  assert.equal(b.HAND.equipped, 'cigarette')
  assert.ok(b.ASHTRAY.flecks > 0)
  assert.equal(b.ASHTRAY.stubs.length, 0)
  assert.equal(b.barTable(), true)
  off()
  assert.equal(b.HAND.equipped, null)
  assert.deepEqual(b.ASHTRAY.stubs, ['cigarette'])
  assert.deepEqual(heard, ['tap', 'stub'])
})

for (const [name, p] of [['indoors', HERE], ['on the terrace', TERRACE]]) {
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
    hold(1, p)
    assert.equal(b.HAND.act, 'none')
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
  hold(0.5)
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

test('a draw lasts as long as the button is held: a tap is a small puff, a long hold a big breath out, and the burn goes by time drawn', () => {
  b.equip('cigarette')
  b.HAND.lit = true
  const breaths = []
  const off = b.onBeat((x, v) => x === 'exhale' && breaths.push(v))
  b.activate()
  hold(0)
  const afterTap = b.HAND.len
  b.activate()
  hold(2.5)
  off()
  assert.equal(breaths.length, 2)
  assert.ok(breaths[1] > breaths[0] * 1.8)
  const tapBurn = 1 - afterTap
  const longBurn = afterTap - b.HAND.len
  assert.ok(longBurn > tapBurn * 4)
  // Nothing burns faster for clicking: the ash and length follow seconds drawn.
  assert.ok(Math.abs(longBurn - b.SMOKES.cigarette.cost * 2.5) < 0.03)
})

test('holding past the limit coughs it out', () => {
  b.equip('vape')
  const heard = []
  const off = b.onBeat((x) => heard.push(x))
  b.activate()
  for (let i = 0; i < 200 && b.HAND.phase !== 'down'; i++) b.handStep(0.05, ...HERE)
  off()
  assert.equal(b.HAND.hold, true)
  assert.equal(b.HAND.phase, 'down')
  assert.ok(heard.includes('cough'))
  assert.ok(b.HAND.drawn >= b.SMOKES.vape.cap)
})

test('while it is held up, the view shows it at the lips and drawing; let go, it comes down breathing out', () => {
  b.equip('vape')
  b.activate()
  for (let i = 0; i < 20; i++) b.handStep(0.05, ...HERE)
  let v = b.dragView()
  assert.equal(v.lift, 1)
  assert.equal(v.pull, 1)
  b.releaseUse()
  b.handStep(0.05, ...HERE)
  b.handStep(0.2, ...HERE)
  v = b.dragView()
  assert.equal(v.pull, 0)
  assert.ok(v.out > 0)
})

test('a cigarette or cigar is taken up unlit, and stays unlit (no burn, no ash) until the lighter catches it; put away and taken up again it is a fresh one', () => {
  for (const id of ['cigarette', 'cigar']) {
    b.handReset()
    b.equip(id)
    assert.equal(b.HAND.lit, false, `${id} unlit on equip`)
    for (let i = 0; i < 100; i++) b.handStep(0.05, ...HERE)
    assert.equal(b.HAND.lit, false, `${id} does not light itself`)
    assert.equal(b.HAND.len, 1, `${id} does not burn unlit`)
    assert.equal(b.HAND.ash, 0, `${id} grows no ash unlit`)
    // The first use is the lighter, not a draw.
    b.activate()
    assert.equal(b.HAND.act, 'light')
    b.releaseUse()
    for (let i = 0; i < 200 && b.HAND.act !== 'none'; i++) b.handStep(0.05, ...HERE)
    assert.equal(b.HAND.lit, true, `${id} lit by the lighter`)
    b.unequip()
    b.equip(id)
    assert.equal(b.HAND.lit, false, `${id} taken up again is unlit`)
    assert.equal(b.HAND.len, 1)
  }
})

/** A lit bong drawn for `secs` past the raise, run through the hold and the breath out, with what was heard and the head's tilt along the way. */
const bongHit = (secs, p = HERE) => {
  b.equip('bong')
  b.HAND.lit = true
  const heard = []
  const off = b.onBeat((x, v) => heard.push([x, v]))
  b.activate()
  const k = b.SMOKES.bong
  for (let i = 0; i < Math.ceil((k.up + secs) / 0.05); i++) b.handStep(0.05, ...p)
  b.releaseUse()
  const phases = []
  let tiltMax = 0
  let breathOutT = 0
  for (let i = 0; i < 400 && b.HAND.act !== 'none'; i++) {
    b.handStep(0.05, ...p)
    if (phases.at(-1) !== b.HAND.phase) phases.push(b.HAND.phase)
    tiltMax = Math.max(tiltMax, b.dragView().tilt)
    if (b.HAND.phase === 'down') breathOutT += 0.05
  }
  off()
  b.unequip()
  return { heard, phases, tiltMax, breathOutT }
}

test('the bong hit is bubbles that quicken as it is drawn, a held breath, then a long soft breath out with the head tipped back', () => {
  const { heard, phases, tiltMax, breathOutT } = bongHit(2.2)
  const names = heard.map(([x]) => x)
  assert.deepEqual(phases.filter((x) => x === 'hold' || x === 'down'), ['hold', 'down'])
  assert.ok(names.filter((x) => x === 'pull').length >= 3)
  assert.equal(names.includes('inhale'), false)
  assert.equal(names.includes('exhale'), false)
  const pulls = heard.filter(([x]) => x === 'pull').map(([, v]) => v)
  assert.deepEqual(pulls, [...pulls].sort((a, c) => a - c))
  assert.ok(names.indexOf('hold') > names.lastIndexOf('pull'))
  assert.ok(names.indexOf('breathOut') > names.indexOf('hold'))
  assert.ok(breathOutT > 3.5, `the breath out is slow (${breathOutT}s)`)
  assert.ok(tiltMax > 0.95 && tiltMax <= 1)
  assert.equal(b.dragView().tilt, 0)
})

test('held to the limit the bong is coughed out as before, with no soft breath over it and no tipped head', () => {
  const { heard, phases, tiltMax } = bongHit(9)
  const names = heard.map(([x]) => x)
  assert.ok(names.includes('cough'))
  assert.equal(names.includes('breathOut'), false)
  assert.equal(phases.includes('hold'), false)
  assert.equal(tiltMax, 0)
})

test('the high: two hits do nothing, the third brings it on, more hits make it stronger up to a cap, and it fades by itself in 30 to 60 s', () => {
  const T = 1000
  h.registerHit(T)
  h.registerHit(T + 10)
  assert.equal(h.highLevel(T + 20), 0)
  h.registerHit(T + 20)
  assert.ok(h.highLevel(T + 22) > 0.1)
  const first = h.highLevel(T + 30)
  assert.ok(first > 0.3 && first <= 1)
  assert.ok(h.highLevel(T + 20 + 25) < first, 'fading')
  assert.ok(h.highLevel(T + 20 + 29) > 0)
  assert.equal(h.highLevel(T + 20 + 31), 0)
  // Each further hit lifts it, and it never passes 1 however many are taken.
  h.registerHit(T + 40)
  const second = h.highLevel(T + 46)
  assert.ok(second > first)
  for (let i = 0; i < 20; i++) h.registerHit(T + 45 + i)
  let peak = 0
  for (let t = T + 45; t < T + 200; t += 0.5) peak = Math.max(peak, h.highLevel(t))
  assert.ok(peak <= 1 && peak > 0.9)
  assert.equal(h.highLevel(T + 400), 0)
})

test('hits older than the window do not count, and the setting turns the high off', () => {
  h.registerHit(0)
  h.registerHit(100)
  h.registerHit(h.HIGH_WINDOW + 50)
  assert.equal(h.highLevel(h.HIGH_WINDOW + 60), 0)
  h.highReset()
  h.setHighEnabled(false)
  for (let i = 0; i < 5; i++) h.registerHit(500 + i)
  assert.equal(h.highLevel(520), 0)
  h.setHighEnabled(true)
  for (let i = 0; i < 3; i++) h.registerHit(600 + i)
  assert.ok(h.highLevel(610) > 0)
})

test('only a real pull on the bong counts as a hit; a tap and the other smokes do not', () => {
  for (let i = 0; i < 4; i++) bongHit(0.1)
  assert.equal(h.highLevel(), 0)
  b.handReset()
  b.equip('vape')
  for (let i = 0; i < 4; i++) {
    b.activate()
    hold(2)
  }
  assert.equal(h.highLevel(), 0)
  b.handReset()
  for (let i = 0; i < 3; i++) bongHit(1.5)
  assert.ok(h.highLevel() > 0)
})

test('the high sways the view and echoes a turn, and nothing at all with Reduced motion or at zero', () => {
  h.highViewReset()
  h.highView(0.016, 1, 0, 0, 1.1, 1.6, false)
  assert.equal(h.HIGH_VIEW.roll, 0)
  for (let i = 0; i < 3; i++) h.registerHit(performance.now() / 1000)
  let max = 0
  for (let i = 0; i < 400; i++) {
    h.highView(0.016, 2 + i * 0.016, -i * 0.01, 0, 1.1, 1.6, false)
    max = Math.max(max, Math.abs(h.HIGH_VIEW.roll))
  }
  assert.ok(max > 0 && max < 0.02, `roll stays small (${max})`)
  assert.ok(h.HIGH_VIEW.echoX > 0 && h.HIGH_VIEW.echoX <= 0.031)
  h.highView(0.016, 9, 0, 0, 1.1, 1.6, true)
  assert.equal(h.HIGH_VIEW.roll + h.HIGH_VIEW.yaw + h.HIGH_VIEW.pitch + h.HIGH_VIEW.zoom, 0)
})
