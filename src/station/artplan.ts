/** Where Markus's own pictures (public/station/art) hang; art.tsx draws them. */

export type Spot = { wall: 'house'; deg: number } | { wall: 'garage'; right: number }
export type Piece = { id: string; file: string; w: number; y: number; at: Spot; replaces?: string }

/** `w` is the width in metres; the height follows the image's own proportions. `y` is the centre's height. */
export const REAL_ART: Piece[] = [
  { id: 'monogram', file: 'art1.jpg', w: 2.3, y: 2.15, at: { wall: 'house', deg: 196.4 }, replaces: 'faces' },
  { id: 'eagle', file: 'art3.jpeg', w: 3.0, y: 2.0, at: { wall: 'house', deg: 208.7 }, replaces: 'gotham' },
  { id: 'comfort', file: 'kaws-comfort.jpg', w: 1.7, y: 1.95, at: { wall: 'house', deg: 220.9 }, replaces: 'companion' },
  { id: 'head', file: 'art2.jpeg', w: 1.9, y: 2.2, at: { wall: 'house', deg: 233.2 }, replaces: 'page' },
  { id: 'tension', file: 'kaws-tension-no-2.jpg', w: 1.9, y: 3.0, at: { wall: 'garage', right: 8.7 } },
  // The graffiti ghost canvas: the gallery wall's glass end, between the pillar and the monogram.
  { id: 'ghost', file: 'ghost.jpg', w: 1.25, y: 1.95, at: { wall: 'house', deg: 187.4 } },
]

/**
 * Pieces that stand on the floor (decor.tsx). The two money canvases on easels flanking the garage
 * portal, each between the portal and its companion sculpture, facing the console, so they read
 * from the console and from the garage mouth; the KEEP OFF rug on the gallery floor in front of
 * the four wall pieces, its text upright to someone coming from the console.
 * `deg`/`r` as on the house wall (HOUSE: from +X towards -Z). Images keep their own proportions.
 */
export type Standing = { id: string; file: string; w: number; deg: number; r: number }
export const EASELS: Standing[] = [
  { id: 'money-pop', file: 'money-pop.jpg', w: 1.5, deg: 251, r: 13.3 },
  { id: 'money-crumpled', file: 'money-crumpled.jpg', w: 1.4, deg: 289, r: 13.3 },
]
export const RUG: Standing = { id: 'keep-off', file: 'rug-keepoff.jpg', w: 2.6, deg: 214.8, r: 11.4 }
export const standAt = (p: Standing) => {
  const a = (p.deg * Math.PI) / 180
  return { x: p.r * Math.cos(a), z: -p.r * Math.sin(a) }
}

/** The drawn pieces (artwork.ts ids) that give up their slot on the house wall. */
export const REPLACED: string[] = REAL_ART.flatMap((p) => (p.replaces ? [p.replaces] : []))
