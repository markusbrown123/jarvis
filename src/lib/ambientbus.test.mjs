// node --test src/lib/ambientbus.test.mjs — every ambient sound ends in a bus: at slider full and mute on the output is silent (and exactly 0 a moment later), a bus made after the mute starts silent, and the slider scales every bus.
import assert from 'node:assert/strict'
import test, { after, before, beforeEach } from 'node:test'
import { createServer } from 'vite'

let vite, bus
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  bus = await vite.ssrLoadModule('/src/lib/ambientbus.ts')
})
after(() => vite.close())

/** An AudioParam that keeps its automation list and can be read at any time, the way the browser would play it. */
function param(clock, initial) {
  const events = [{ type: 'set', t: 0, v: initial }]
  const add = (e) => {
    events.push(e)
    events.sort((a, b) => a.t - b.t)
  }
  const at = (time) => {
    let v = initial
    let from = 0
    let target = null
    for (const e of events) {
      if (e.t > time) break
      if (e.type === 'set') {
        v = e.v
        from = e.t
        target = null
      } else {
        v = target ? target.to + (v - target.to) * Math.exp(-(e.t - from) / target.tau) : v
        target = { to: e.v, tau: e.tau }
        from = e.t
      }
    }
    return target ? target.to + (v - target.to) * Math.exp(-(time - from) / target.tau) : v
  }
  return {
    get value() {
      return at(clock.now)
    },
    set value(v) {
      events.length = 0
      events.push({ type: 'set', t: 0, v })
    },
    at,
    setValueAtTime: (v, t) => add({ type: 'set', t, v }),
    setTargetAtTime: (v, t, tau) => add({ type: 'target', t, v, tau }),
    cancelScheduledValues: (t) => {
      for (let i = events.length - 1; i > 0; i--) if (events[i].t >= t) events.splice(i, 1)
    },
  }
}

/** Just enough of an AudioContext: a clock, gains and a destination. */
function context() {
  const clock = {
    now: 0,
  }
  return {
    clock,
    state: 'running',
    get currentTime() {
      return clock.now
    },
    destination: {},
    createGain() {
      return { gain: param(clock, 1), connect() {} }
    },
  }
}

const SOURCE = 1 // a source at full scale in front of the bus
const output = (gain, t) => Math.abs(SOURCE * gain.gain.at(t))

beforeEach(() => bus.setAmbientBus(0, true))

test('slider full, then mute: the output is silent, then exactly zero', () => {
  const ctx = context()
  bus.setAmbientBus(1, false)
  const b = bus.ambientBus(ctx, 0.385)
  assert.equal(output(b, 0), 0.385)
  ctx.clock.now = 5
  bus.setAmbientBus(1, true)
  assert.ok(output(b, 5) > 0.385 - 1e-6, 'starts from where it was')
  assert.ok(output(b, 5.5) < 0.02, 'falls smoothly, not in one step')
  assert.ok(output(b, 6.5) < 1e-3, 'inaudible within a second or so')
  assert.equal(output(b, 5 + 0.15 * 8 + 0.01), 0, 'then exactly silent')
})

test('every bus follows: the pool, the terrace and the bed together', () => {
  const ctx = context()
  bus.setAmbientBus(1, false)
  const buses = [bus.ambientBus(ctx, 0.385), bus.ambientBus(ctx, 1.5), bus.ambientBus(ctx, 40, 1.5)]
  ctx.clock.now = 2
  bus.setAmbientBus(1, true)
  for (const b of buses) assert.equal(output(b, 2 + 0.15 * 8 + 0.01), 0)
})

test('a bus made after the mute is silent from its first sample', () => {
  const ctx = context()
  bus.setAmbientBus(1, true)
  const b = bus.ambientBus(ctx, 1.5)
  assert.equal(output(b, 0), 0)
  assert.equal(output(b, 100), 0)
})

test('the slider scales the bus, capped where asked, and unmuting brings it back', () => {
  const ctx = context()
  bus.setAmbientBus(0.025, false)
  const terrace = bus.ambientBus(ctx, 40, 1.5)
  const pool = bus.ambientBus(ctx, 1.5)
  assert.ok(Math.abs(output(terrace, 0) - 1) < 1e-9, 'the default level is unity for the terrace')
  assert.ok(Math.abs(output(pool, 0) - 0.0375) < 1e-9)
  ctx.clock.now = 1
  bus.setAmbientBus(1, false)
  assert.ok(Math.abs(output(terrace, 20) - 1.5) < 1e-6, 'capped')
  assert.ok(Math.abs(output(pool, 20) - 1.5) < 1e-6, 'full slider')
  ctx.clock.now = 30
  bus.setAmbientBus(1, true)
  ctx.clock.now = 30.2
  bus.setAmbientBus(1, false)
  assert.ok(Math.abs(output(pool, 60) - 1.5) < 1e-6, 'unmute is not cut off by the zero the mute had scheduled')
  assert.equal(output(terrace, 60) > 1.4, true)
})

test('the slider at zero is silent, and a closed context is let go', () => {
  const ctx = context()
  bus.setAmbientBus(0, false)
  const b = bus.ambientBus(ctx, 1.5)
  assert.equal(output(b, 0), 0)
  ctx.state = 'closed'
  assert.doesNotThrow(() => bus.setAmbientBus(1, false))
})
