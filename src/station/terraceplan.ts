import { HOUSE, LAIR_V3, TABLE } from './layout'

/**
 * Where the terrace's furniture stands, in one place so what is drawn
 * (terrace.tsx) and what stops you (the circles below, used by walkphys.ts)
 * cannot disagree. Positions are given as a house angle in degrees (from +X
 * towards −Z, so 90 is straight out from the glass door) and a distance out
 * from the house's centre, like the pool and the rail.
 */

const rad = (deg: number) => (deg * Math.PI) / 180
export const polar = (deg: number, r: number) => ({ x: r * Math.cos(rad(deg)), z: -r * Math.sin(rad(deg)) })

export type Lounger = { x: number; z: number; /** Yaw that turns the model's +z (its foot) out to the sea. */ yaw: number; deg: number; r: number }

const lounger = (deg: number, r: number): Lounger => {
  const { x, z } = polar(deg, r)
  // The long axis runs along the radius, head in, feet out to the sea.
  return { x, z, yaw: Math.atan2(x, z), deg, r }
}

/** Two on the right of the pool with a side table between them, one on the left; all facing the sea. */
// (v3 preview: the pool reaches the rail on the left, so the left lounger and its table stand on the dry deck inside it.)
export const LOUNGERS: Lounger[] = [lounger(25.5, 20.4), lounger(32, 20.4), LAIR_V3 ? lounger(139, 17.6) : lounger(139, 19.9)]
export const SIDE_TABLES = [polar(28.8, 19.9), LAIR_V3 ? polar(134.6, 17.4) : polar(134.5, 19.2)].map((p) => ({ ...p }))
/** Two low stools at the bar table, either side of it along the rail. */
export const STOOLS = (LAIR_V3 ? [155.2, 160.4] : [143.4, 148.6]).map((deg) => ({ ...polar(deg, 22.3), deg }))

/** Fire bowls on the deck either side of the pool, and planters against the rail (placed clear of the south pavilion's lower terrace, which reaches the deck's left end). */
export const FIRE_BOWLS = [
  { deg: 14, r: 19 },
  { deg: 164, r: 18.4 },
].map((b) => ({ ...polar(b.deg, b.r), deg: b.deg }))
export const PLANTERS = [
  ...[12.5, LAIR_V3 ? 168 : 157].map((deg) => ({ ...polar(deg, 22.6), deg })),
  // Four more along the rail beyond the pool, each midway between two string-light posts, far enough out to walk round the pool's edge.
  // (v3 preview: 52.2 stood in the stair's opening, at the top step, so it moves past the opening's east side; the pool
  // reaches the rail at 105 and 131.4, where they stood half in the water, so those two go.)
  ...(LAIR_V3 ? [66, 78.6] : [52.2, 78.6, 105, 131.4]).map((deg) => ({ ...polar(deg, 23.0), deg })),
]

/**
 * The house's other furniture (housedress.tsx draws it): two gallery benches facing the art walls, two tall
 * indoor plants by the glass, an outdoor lounge (a sofa and two chairs round a low table on a rug) on the deck
 * past the pool's east end, and two furled parasols behind the loungers. `deg`/`r` as above; `yaw` turns a
 * piece's +z to face outward from the house's centre.
 */
const facing = (deg: number, r: number) => ({ ...polar(deg, r), deg, r, yaw: Math.atan2(polar(deg, 1).x, polar(deg, 1).z) })
export const GALLERY_BENCHES = [facing(318, 10.4), facing(213, 10.6)]
export const BENCH = { len: 1.8, depth: 0.46 }
export const INDOOR_PLANTS = [10, 170].map((deg) => facing(deg, 13.9))
export const LOUNGE = facing(42, 18.3)
export const PARASOLS = [facing(28.8, 21.75), facing(136.5, 21.4)]
/** A point `side` metres along the tangent (anticlockwise seen from above is +) and `out` metres outward from a placed piece. */
export const offset = (p: { x: number; z: number; yaw: number }, side: number, out: number) => ({
  x: p.x + Math.sin(p.yaw) * out + Math.cos(p.yaw) * side,
  z: p.z + Math.cos(p.yaw) * out - Math.sin(p.yaw) * side,
})

/** String-light posts round the rail, and which of them a strand runs between. */
export const POST_H = 2.75
export const POSTS = (() => {
  const out: { x: number; z: number; deg: number }[] = []
  for (let deg = 6; deg <= 174; deg += 13.2) {
    const p = polar(deg, HOUSE.rail - 0.55)
    // Not on the bar table, nor in the opening at the stair landing (v3).
    if (Math.hypot(p.x - TABLE.x, p.z - TABLE.z) < 1.1) continue
    if (HOUSE.gap && deg > (HOUSE.gap.a0 * 180) / Math.PI - 1.5 && deg < (HOUSE.gap.a1 * 180) / Math.PI + 1.5) continue
    out.push({ ...p, deg })
  }
  return out
})()

/**
 * A slim pergola over the bar table, between the two string-light posts that
 * stand either side of it: those two are its outer corners, and two more posts
 * a step in towards the pool are its inner ones.
 */
export const PERGOLA = (() => {
  const tableDeg = (Math.atan2(-TABLE.z, TABLE.x) * 180) / Math.PI
  const lo = POSTS.filter((p) => p.deg < tableDeg).sort((a, b) => b.deg - a.deg)[0]
  const hi = POSTS.filter((p) => p.deg > tableDeg).sort((a, b) => a.deg - b.deg)[0]
  const side = (outer: { x: number; z: number; deg: number }) => ({ outer, inner: { ...polar(outer.deg, HOUSE.rail - 0.55 - 1.4), deg: outer.deg } })
  return { lo: side(lo), hi: side(hi), height: POST_H }
})()

/** Pool lamps sit in the water along both long edges and the shelf's step line. */
export const POOL_LAMPS = (() => {
  const p = HOUSE.pool
  const out: { x: number; z: number }[] = []
  for (let i = 0; i < 9; i++) {
    const deg = ((p.a0 + ((p.a1 - p.a0) * (i + 0.5)) / 9) * 180) / Math.PI
    out.push(polar(deg, p.r0 + 0.5), polar(deg, p.r1 - 0.5))
  }
  for (const side of [p.a0, p.a1]) for (const r of [p.r0 + 1.6, (p.r0 + p.r1) / 2, p.r1 - 1.2]) out.push(polar(((side + (side === p.a0 ? 0.012 : -0.012)) * 180) / Math.PI, r))
  return out
})()

/** What stops you, as circles on the floor (x, z, radius) like layout.ts OBSTACLES. */
export const TERRACE_SOLIDS: [number, number, number][] = [
  // A lounger is a long thing: three circles down its length.
  ...LOUNGERS.flatMap((l): [number, number, number][] =>
    [-0.7, 0, 0.7].map((t) => [l.x + Math.sin(l.yaw) * t, l.z + Math.cos(l.yaw) * t, 0.42]),
  ),
  ...SIDE_TABLES.map((t): [number, number, number] => [t.x, t.z, 0.3]),
  ...STOOLS.map((s): [number, number, number] => [s.x, s.z, 0.22]),
  ...FIRE_BOWLS.map((f): [number, number, number] => [f.x, f.z, 0.5]),
  ...PLANTERS.map((q): [number, number, number] => [q.x, q.z, 0.5]),
  ...GALLERY_BENCHES.flatMap((b): [number, number, number][] => [-0.6, 0, 0.6].map((t) => { const p = offset(b, t, 0); return [p.x, p.z, 0.28] })),
  ...INDOOR_PLANTS.map((q): [number, number, number] => [q.x, q.z, 0.38]),
  ...[-0.75, 0, 0.75].map((t): [number, number, number] => { const p = offset(LOUNGE, t, -0.85); return [p.x, p.z, 0.45] }),
  ...[-1.2, 1.2].map((t): [number, number, number] => { const p = offset(LOUNGE, t, 0.15); return [p.x, p.z, 0.45] }),
  ...[0].map((): [number, number, number] => [LOUNGE.x, LOUNGE.z, 0.42]),
  ...PARASOLS.map((q): [number, number, number] => [q.x, q.z, 0.25]),
  ...POSTS.map((p): [number, number, number] => [p.x, p.z, 0.08]),
  ...[PERGOLA.lo.inner, PERGOLA.hi.inner].map((p): [number, number, number] => [p.x, p.z, 0.08]),
]
