// node --test src/station/couchseat.test.mjs — sitting in the gorilla couch: where the seat is, when E sits, and the seated look's range.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, c, w
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  c = await vite.ssrLoadModule('/src/station/couchseat.ts')
  w = await vite.ssrLoadModule('/src/station/walkphys.ts')
})
after(() => vite.close())

test('the seat is in the couch (you cannot walk there, only the view sits), facing straight out into the room at seated eye height', () => {
  const s = c.couchSeat()
  assert.equal(w.canStand(s.x, s.z), false)
  const fx = -Math.sin(s.yaw)
  const fz = -Math.cos(s.yaw)
  const d = Math.hypot(s.x, s.z)
  assert.ok((-s.x * fx - s.z * fz) / d > 0.999, 'faces the room centre')
  assert.ok(c.SEAT_EYE > 1 && c.SEAT_EYE < 1.3)
})

test('walked up to the couch and facing it, E sits; turned away, or too far off, it does not', () => {
  const s = c.couchSeat()
  const d = Math.hypot(s.cx, s.cz)
  const ux = -s.cx / d
  const uz = -s.cz / d
  // Walk straight at it from the room until the couch stops you.
  let p = { x: s.cx + ux * 4, z: s.cz + uz * 4 }
  for (let i = 0; i < 400; i++) p = w.stepWalker(p, -ux * 0.02, -uz * 0.02)
  assert.ok(Math.hypot(p.x - s.cx, p.z - s.cz) > 1, 'the couch still stops you')
  assert.equal(c.canSit(p.x, p.z, -ux, -uz), true)
  assert.equal(c.canSit(p.x, p.z, ux, uz), false)
  assert.equal(c.canSit(s.cx + ux * 4, s.cz + uz * 4, -ux, -uz), false)
})

test('seated, the look turns at most SEAT_TURN either side of straight out and stays within the pitch range; the move eases in and out', () => {
  const y0 = 1
  assert.ok(Math.abs(c.seatLook(y0, y0 + 3, 0).yaw - (y0 + c.SEAT_TURN)) < 1e-9)
  assert.ok(Math.abs(c.seatLook(y0, y0 - 3, 0).yaw - (y0 - c.SEAT_TURN)) < 1e-9)
  assert.ok(Math.abs(c.seatLook(y0, y0 + 0.3, 0).yaw - (y0 + 0.3)) < 1e-9)
  assert.equal(c.seatLook(y0, y0, -2).pitch, c.SEAT_PITCH[0])
  assert.equal(c.seatLook(y0, y0, 2).pitch, c.SEAT_PITCH[1])
  assert.equal(c.sitEase(0), 0)
  assert.equal(c.sitEase(1), 1)
  assert.ok(c.sitEase(0.05) < 0.01 && c.sitEase(0.95) > 0.99)
})
