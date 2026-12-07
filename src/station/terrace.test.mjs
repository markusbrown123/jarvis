// node --test src/station/terrace.test.mjs — the terrace on foot: nothing to fall off or clip through, the pool's shelf, the door's rule.
import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createServer } from 'vite'

let vite, l, p, t, d
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' })
  l = await vite.ssrLoadModule('/src/station/layout.ts')
  p = await vite.ssrLoadModule('/src/station/walkphys.ts')
  t = await vite.ssrLoadModule('/src/station/terraceplan.ts')
  d = await vite.ssrLoadModule('/src/station/door.ts')
  l.SLIDER.open = 1
})
after(() => vite.close())

const START = { x: 0, z: -(l?.HOUSE.r ?? 15) - 1.2 }
const polar = (x, z) => ({ r: Math.hypot(x, z), a: Math.atan2(-z, x) })

// Every spot a walker can get to from the door, on a 0.1 m grid.
function reach() {
  const H = l.HOUSE
  const seen = new Set()
  const key = (i, j) => i * 100000 + j
  const q = [[Math.round(0 / 0.1), Math.round((-H.r - 1.2) / 0.1)]]
  const out = []
  while (q.length) {
    const [i, j] = q.pop()
    if (seen.has(key(i, j))) continue
    seen.add(key(i, j))
    const x = i * 0.1
    const z = j * 0.1
    if (!p.canStand(x, z)) continue
    out.push([x, z])
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q.push([i + a, j + b])
  }
  return out
}

test('from the glass door, the terrace is reachable and bounded: the rail, the pool and the walls hold', () => {
  const H = l.HOUSE
  const spots = reach().filter(([x, z]) => Math.hypot(x, z) > H.r + 0.5 && z < 10)
  assert.ok(spots.length > 20000, `only ${spots.length} terrace cells reachable`)
  for (const [x, z] of spots) {
    const { r, a } = polar(x, z)
    assert.ok(r < H.rail - 0.29, `past the rail at ${x.toFixed(1)}, ${z.toFixed(1)} (r ${r.toFixed(2)})`)
    assert.ok(a > H.deck.a0 && a < H.deck.a1, `off the deck's ends at ${x.toFixed(1)}, ${z.toFixed(1)}`)
    // In the pool's footprint only on the shelf.
    const P = H.pool
    if (r > P.r0 && r < P.r1 && a > P.a0 && a < P.a1) {
      assert.ok(r < P.r0 + l.SHELF.depth + 1e-6, `in the deep water at ${x.toFixed(1)}, ${z.toFixed(1)}`)
      assert.ok(l.wadeDepth(x, z) <= l.SHELF.max + 1e-9)
    } else assert.equal(l.wadeDepth(x, z), 0)
    for (const [ox, oz, rr] of [...l.OBSTACLES, ...t.TERRACE_SOLIDS]) assert.ok(Math.hypot(x - ox, z - oz) >= rr + p.BODY - 0.002, `inside a solid at ${x.toFixed(1)}, ${z.toFixed(1)}`)
  }
})

test('sprinting into every wall, in every direction, never gets out (60 fps and a slow laptop frame)', () => {
  const H = l.HOUSE
  let seed = 7
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
  for (const dt of [1 / 60, 0.05]) {
    for (let run = 0; run < 400; run++) {
      let pos = { x: (rnd() - 0.5) * 40, z: -3 - rnd() * 22 }
      if (!p.canStand(pos.x, pos.z)) pos = { x: 0, z: -H.r - 1.2 }
      const yaw = rnd() * Math.PI * 2
      const turns = 1 + Math.floor(rnd() * 3)
      for (let k = 0; k < 260; k++) {
        const heading = yaw + (Math.floor((k * turns) / 260) * Math.PI) / 2 + (rnd() - 0.5) * 0.2
        pos = p.stepWalker(pos, Math.sin(heading) * 5.2 * dt, Math.cos(heading) * 5.2 * dt)
        assert.ok(p.canStand(pos.x, pos.z), `clipped at ${pos.x.toFixed(2)}, ${pos.z.toFixed(2)}`)
      }
    }
  }
})

test('walking the rail and the glass in a straight sprint ends against them, not past them', () => {
  const H = l.HOUSE
  // Straight at the rail from the pool's side strips, and along the glass into each corner.
  for (const deg of [10, 25, 40, 140, 155, 170]) {
    const a = (deg * Math.PI) / 180
    let pos = { x: 19 * Math.cos(a), z: -19 * Math.sin(a) }
    if (!p.canStand(pos.x, pos.z)) continue
    for (let k = 0; k < 120; k++) pos = p.stepWalker(pos, Math.cos(a) * 0.09, -Math.sin(a) * 0.09)
    const r = Math.hypot(pos.x, pos.z)
    assert.ok(r > H.rail - 1.2 && r < H.rail - 0.29, `at ${deg} degrees ended at r ${r.toFixed(2)}`)
  }
})

test('the pool: wade in off the coping, shallow to the knee, and the deep end is a wall', () => {
  const H = l.HOUSE
  const P = H.pool
  let pos = { x: 0, z: -(P.r0 - 1) }
  assert.equal(l.wadeDepth(pos.x, pos.z), 0)
  let deepest = 0
  for (let k = 0; k < 200; k++) {
    pos = p.stepWalker(pos, 0, -0.05)
    deepest = Math.max(deepest, l.wadeDepth(pos.x, pos.z))
  }
  const r = Math.hypot(pos.x, pos.z)
  assert.ok(r > P.r0 + 1 && r <= P.r0 + l.SHELF.depth + 1e-6, `stopped at r ${r.toFixed(2)}`)
  assert.ok(deepest > 0.4 && deepest <= l.SHELF.max + 1e-9)
  // Across the pool from the far side, it won't let you in at all.
  let far = { x: 0, z: -(P.r1 + 0.8) }
  for (let k = 0; k < 100; k++) far = p.stepWalker(far, 0, 0.05)
  assert.ok(Math.hypot(far.x, far.z) > P.r1, `walked into the deep end: r ${Math.hypot(far.x, far.z).toFixed(2)}`)
  // And along the side edges.
  const a1 = P.a1 + 0.06
  let side = { x: 19.5 * Math.cos(a1), z: -19.5 * Math.sin(a1) }
  for (let k = 0; k < 100; k++) side = p.stepWalker(side, Math.sin(a1) * 0.05, Math.cos(a1) * 0.05)
  assert.ok(polar(side.x, side.z).a > P.a1)
})

test('the furniture stops you, and a walker who is already inside something can still get out', () => {
  const lg = t.LOUNGERS[0]
  let pos = { x: lg.x + 3, z: lg.z }
  for (let k = 0; k < 80; k++) pos = p.stepWalker(pos, -0.05, 0)
  assert.ok(p.canStand(pos.x, pos.z))
  assert.ok(Math.hypot(pos.x - lg.x, pos.z - lg.z) > 0.6)
  const inside = { x: lg.x, z: lg.z }
  assert.equal(p.canStand(inside.x, inside.z), false)
  const out = p.stepWalker(inside, 1, 0)
  assert.ok(Math.hypot(out.x - inside.x, out.z - inside.z) > 0.9)
})

test('the door opens only near it and looking at it, never shuts on you in the doorway, and is open in every other view', () => {
  d.doorReset()
  const R = l.HOUSE.r
  // Facing it from inside: the sea is −z, so the door is dead ahead.
  assert.equal(d.doorTarget(true, 0, -R + 4, 0, -1, 0.016), 1)
  // Facing away from it, at the same spot (after the grace).
  d.doorReset()
  assert.equal(d.doorTarget(true, 0, -R + 4, 0, 1, 0.016), 0)
  // Too far.
  d.doorReset()
  assert.equal(d.doorTarget(true, 0, -R + 9, 0, -1, 0.016), 0)
  // Looking away for a moment, it stays open; for long, it shuts.
  d.doorReset()
  assert.equal(d.doorTarget(true, 0, -R + 4, 0, -1, 0.016), 1)
  assert.equal(d.doorTarget(true, 0, -R + 4, 0, 1, 0.5), 1)
  assert.equal(d.doorTarget(true, 0, -R + 4, 0, 1, 1.5), 0)
  // In the doorway, whichever way you look.
  assert.equal(d.doorTarget(true, 0, -R + 0.5, 0, 1, 1), 1)
  assert.equal(d.doorTarget(true, 0, -R - 0.5, 0, 1, 1), 1)
  // From the terrace, looking back at it.
  d.doorReset()
  assert.equal(d.doorTarget(true, 0, -R - 3.5, 0, 1, 0.016), 1)
  assert.equal(d.doorTarget(false, 0, 0, 0, 1, 0.016), 1)
  void START
})

test('fire bowls and planters stop you, and stand clear of the pool, the rail and the posts', () => {
  const H = l.HOUSE
  for (const o of [...t.FIRE_BOWLS, ...t.PLANTERS]) {
    assert.equal(p.canStand(o.x, o.z), false)
    const { r, a } = polar(o.x, o.z)
    assert.ok(r + 0.5 < H.rail, `reaches the rail at ${o.deg} degrees`)
    assert.ok(!(r > H.pool.r0 - 1 && r < H.pool.r1 + 1 && a > H.pool.a0 - 0.1 && a < H.pool.a1 + 0.1), `in the pool at ${o.deg} degrees`)
    for (const q of t.POSTS) assert.ok(Math.hypot(o.x - q.x, o.z - q.z) > 0.9, `on a post at ${o.deg} degrees`)
    for (const [ox, oz, rr] of l.OBSTACLES) assert.ok(Math.hypot(o.x - ox, o.z - oz) > rr + 0.5, `inside an obstacle at ${o.deg} degrees`)
  }
  let pos = { x: t.FIRE_BOWLS[0].x, z: t.FIRE_BOWLS[0].z - 3 }
  for (let k = 0; k < 80; k++) pos = p.stepWalker(pos, 0, 0.05)
  assert.ok(Math.hypot(pos.x - t.FIRE_BOWLS[0].x, pos.z - t.FIRE_BOWLS[0].z) > 0.75)
})
