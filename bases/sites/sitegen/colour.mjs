/** Colour maths for the generator: palettes are built from hues and then forced to pass contrast. */
const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n))

export function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360
  s = clamp(s / 100)
  l = clamp(l / 100)
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const hex = (x) => Math.round(f(x) * 255).toString(16).padStart(2, '0')
  return `#${hex(0)}${hex(8)}${hex(4)}`
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
export const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map(lin)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Darken (or lighten, if `up`) a colour in HSL steps until it reaches `min` contrast against `against`. */
export function ensure(h, s, l, against, min = 4.6, up = false) {
  let c = hsl(h, s, l)
  for (let i = 0; i < 80 && contrast(c, against) < min; i++) {
    l += up ? 1 : -1
    c = hsl(h, s, clamp(l / 100) * 100)
  }
  return c
}

/** White or near-black, whichever reads better on `bg`. */
export const readable = (bg, dark = '#101418', light = '#ffffff') => (contrast(bg, light) >= contrast(bg, dark) ? light : dark)

// A small, fast string hash, so a business always gets the same look.
export function hash(str) {
  let h = 2166136261
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}
export const pick = (list, seed, salt = 0) => list[hash(`${seed}:${salt}`) % list.length]

/** The hue (0–360) of a #rrggbb colour. */
export function hueOf(hex) {
  const [r, g, b] = rgb(hex)
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (!d) return 210
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (Math.round(h * 60) + 360) % 360
}
