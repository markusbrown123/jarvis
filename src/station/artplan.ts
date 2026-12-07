/** Where Markus's own pictures (public/station/art) hang; art.tsx draws them. */

export type Spot = { wall: 'house'; deg: number } | { wall: 'garage'; right: number }
export type Piece = { id: string; file: string; w: number; y: number; at: Spot; replaces?: string }

/** `w` is the width in metres; the height follows the image's own proportions. `y` is the centre's height. */
export const REAL_ART: Piece[] = [
  // The gallery wall, hung salon-style: sizes and gaps differ, centres step up and down. The crumpled
  // $100 is the main piece, 5 m wide; the pop-art $100 is the second wide piece at the wall's end;
  // Comfort hangs over the head, a stacked pair.
  { id: 'ghost', file: 'ghost.jpg', w: 0.95, y: 1.75, at: { wall: 'house', deg: 186.9 } },
  { id: 'monogram', file: 'art1.jpg', w: 1.3, y: 2.75, at: { wall: 'house', deg: 192.7 }, replaces: 'faces' },
  { id: 'money-crumpled', file: 'money-crumpled.jpg', w: 5.0, y: 2.25, at: { wall: 'house', deg: 206.5 }, replaces: 'gotham' },
  { id: 'comfort', file: 'kaws-comfort.jpg', w: 0.95, y: 3.0, at: { wall: 'house', deg: 219.8 }, replaces: 'companion' },
  { id: 'eagle', file: 'art3.jpeg', w: 1.7, y: 2.85, at: { wall: 'house', deg: 226.5 } },
  { id: 'head', file: 'art2.jpeg', w: 0.8, y: 1.4, at: { wall: 'house', deg: 219.8 }, replaces: 'page' },
  { id: 'money-pop', file: 'money-pop.jpg', w: 3.0, y: 2.6, at: { wall: 'house', deg: 237.0 } },
  { id: 'tension', file: 'kaws-tension-no-2.jpg', w: 1.9, y: 3.0, at: { wall: 'garage', right: 8.7 } },
]

/** The drawn pieces (artwork.ts ids) that give up their slot on the house wall. */
export const REPLACED: string[] = REAL_ART.flatMap((p) => (p.replaces ? [p.replaces] : []))

/**
 * The gallery's seating (decor.tsx): the gorilla couch backed to the art wall, facing the console, the
 * KEEP OFF rug in front of it, and Bearbricks on two walnut plinths either side of it, a large and a small on each.
 * `deg`/`r` as on the house wall (HOUSE: from +X towards -Z). Clear of the turntable at 200 degrees.
 */
export type Standing = { id: string; file: string; w: number; deg: number; r: number }
export const RUG: Standing = { id: 'keep-off', file: 'rug-keepoff.jpg', w: 2.6, deg: 231.5, r: 9.9 }
export const COUCH = { deg: 231.5, r: 11.2 }
export const PLINTHS = [
  { deg: 223.8, r: 11.3 },
  { deg: 239.2, r: 11.3 },
]
/** The chrome duck with champagne bottles (public/station/hf/duck.glb, from Markus's photo) on a walnut plinth, centred on the back wall's east stretch, which is otherwise left blank. */
export const DUCK = { deg: 325, r: 13.2 }
export const standAt = (p: { deg: number; r: number }) => {
  const a = (p.deg * Math.PI) / 180
  return { x: p.r * Math.cos(a), z: -p.r * Math.sin(a) }
}
