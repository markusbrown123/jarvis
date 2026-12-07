/** Where Markus's own pictures (public/station/art) hang; art.tsx draws them. */

export type Spot = { wall: 'house'; deg: number } | { wall: 'garage'; right: number }
export type Piece = { id: string; file: string; w: number; y: number; at: Spot; replaces?: string }

/** `w` is the width in metres; the height follows the image's own proportions. `y` is the centre's height. */
export const REAL_ART: Piece[] = [
  { id: 'monogram', file: 'art1.jpg', w: 1.7, y: 2.05, at: { wall: 'house', deg: 196.4 }, replaces: 'faces' },
  { id: 'eagle', file: 'art3.jpeg', w: 2.2, y: 2.05, at: { wall: 'house', deg: 208.7 }, replaces: 'gotham' },
  { id: 'comfort', file: 'kaws-comfort.jpg', w: 1.5, y: 2.05, at: { wall: 'house', deg: 220.9 }, replaces: 'companion' },
  { id: 'head', file: 'art2.jpeg', w: 1.4, y: 2.05, at: { wall: 'house', deg: 233.2 }, replaces: 'page' },
  { id: 'tension', file: 'kaws-tension-no-2.jpg', w: 1.9, y: 3.0, at: { wall: 'garage', right: 8.7 } },
]

/** The drawn pieces (artwork.ts ids) that give up their slot on the house wall. */
export const REPLACED: string[] = REAL_ART.flatMap((p) => (p.replaces ? [p.replaces] : []))
