// Isometric projection shared by the explorer page and the placeholder generator, so a
// hotspot computed in the browser lands where the generated cutaway drew its room.
// x runs right-and-down, y left-and-down, z up. Units are feet.
export const CANVAS = { w: 1600, h: 1000 }
export const WALL = 9
export const CUT = 3.4
const C = Math.cos(Math.PI / 6)

export function isoFit(footprint, { w = CANVAS.w, h = CANVAS.h, pad = 0.07, wallH = WALL } = {}) {
  const [W, D] = footprint
  const minX = -D * C
  const maxX = W * C
  const minY = -wallH
  const maxY = (W + D) * 0.5 + 1.5
  const k = Math.min((w * (1 - 2 * pad)) / (maxX - minX), (h * (1 - 2 * pad)) / (maxY - minY))
  const ox = w / 2 - (k * (minX + maxX)) / 2
  const oy = h / 2 - (k * (minY + maxY)) / 2
  return { k, project: (x, y, z = 0) => [ox + (x - y) * C * k, oy + ((x + y) * 0.5 - z) * k] }
}
