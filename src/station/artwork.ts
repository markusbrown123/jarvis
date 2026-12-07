/**
 * The pictures on the house's back wall, drawn here and not loaded from anywhere: original
 * homages in three pop traditions — a screen-print grid in four colourways, a companion
 * figure with crossed-out eyes, and a noir city with a signal in the clouds. Each is a
 * canvas painted at the size it hangs at (wallart.tsx frames and lights them).
 */

type G = CanvasRenderingContext2D
type Pt = [number, number]

const TAU = Math.PI * 2
const IMPACT = 'Impact, "Arial Black", "Helvetica Neue", sans-serif'
const NARROW = 'bold "Arial Narrow", "Helvetica Neue", Arial, sans-serif'

function prng(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function spaced(g: G, px: number) {
  ;(g as unknown as { letterSpacing: string }).letterSpacing = `${px}px`
}

function text(g: G, s: string, x: number, y: number, size: number, fill: string, o: { font?: string; stroke?: string; sw?: number; align?: CanvasTextAlign; space?: number; skew?: number } = {}) {
  g.save()
  g.font = `${size}px ${o.font ?? IMPACT}`
  g.textAlign = o.align ?? 'left'
  g.textBaseline = 'alphabetic'
  spaced(g, o.space ?? 0)
  g.translate(x, y)
  if (o.skew) g.transform(1, 0, o.skew, 1, 0, 0)
  if (o.stroke) {
    g.lineJoin = 'round'
    g.lineWidth = o.sw ?? size * 0.12
    g.strokeStyle = o.stroke
    g.strokeText(s, 0, 0)
  }
  g.fillStyle = fill
  g.fillText(s, 0, 0)
  g.restore()
}

function poly(g: G, pts: Pt[]) {
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
}

/** Ben-Day dots on a 45° grid; `level` (0–1) says how big each is where it lies. */
function halftone(g: G, x: number, y: number, w: number, h: number, colour: string, step: number, level: (u: number, v: number) => number) {
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  g.fillStyle = colour
  const c = Math.SQRT1_2
  const n = Math.ceil(Math.hypot(w, h) / step)
  for (let i = -n; i < n; i++)
    for (let j = -n; j < n; j++) {
      const px = (i - j) * step * c + x + w / 2
      const py = (i + j) * step * c + y + h / 2
      if (px < x - step || px > x + w + step || py < y - step || py > y + h + step) continue
      const k = level(Math.min(1, Math.max(0, (px - x) / w)), Math.min(1, Math.max(0, (py - y) / h)))
      if (k < 0.03) continue
      g.beginPath()
      g.arc(px, py, step * 0.74 * Math.sqrt(Math.min(1, k)), 0, TAU)
      g.fill()
    }
  g.restore()
}

function grain(g: G, W: number, H: number, seed: number, amount: number, dark = '#000', light = '#fff') {
  const r = prng(seed)
  g.save()
  for (let i = 0; i < amount; i++) {
    g.globalAlpha = 0.04 + r() * 0.09
    g.fillStyle = r() < 0.55 ? dark : light
    const s = 1 + r() * 2.2
    g.fillRect(r() * W, r() * H, s, s)
  }
  g.restore()
}

function vignette(g: G, W: number, H: number, k: number) {
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, `rgba(0,0,0,${k})`)
  g.fillStyle = v
  g.fillRect(0, 0, W, H)
}

// ---------------------------------------------------------------- shapes

/** A bat's outline, wings spread: one half, mirrored. */
const BAT: Pt[] = [[0, -0.17], [0.05, -0.31], [0.11, -0.16], [0.2, -0.14], [0.4, -0.2], [0.7, -0.31], [0.93, -0.28], [1, -0.12], [0.9, 0.01], [0.9, 0.13], [0.76, 0.05], [0.68, 0.2], [0.54, 0.09], [0.42, 0.25], [0.24, 0.1], [0.1, 0.27], [0, 0.37]]
function bat(g: G, cx: number, cy: number, w: number) {
  const s = w / 2
  g.beginPath()
  g.moveTo(cx, cy + BAT[0][1] * s)
  for (let i = 1; i < BAT.length; i++) g.lineTo(cx + BAT[i][0] * s, cy + BAT[i][1] * s)
  for (let i = BAT.length - 2; i >= 0; i--) g.lineTo(cx - BAT[i][0] * s, cy + BAT[i][1] * s)
  g.closePath()
}

/** A caped figure in silhouette, standing on (x, y), `s` tall; `wind` swings the cape out behind. */
function caped(g: G, x: number, y: number, s: number, wind: number, colour: string) {
  g.save()
  g.fillStyle = colour
  g.strokeStyle = colour
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(x - 0.1 * s, y - 0.8 * s)
  g.bezierCurveTo(x - 0.1 * s + wind * 0.4 * s, y - 0.9 * s, x + wind * 0.9 * s, y - 0.5 * s, x + wind * 1.1 * s, y - 0.1 * s)
  g.bezierCurveTo(x + wind * 0.5 * s, y - 0.28 * s, x + wind * 0.2 * s, y - 0.2 * s, x + 0.1 * s, y - 0.32 * s)
  g.closePath()
  g.fill()
  poly(g, [[x - 0.13 * s, y - 0.8 * s], [x + 0.13 * s, y - 0.8 * s], [x + 0.08 * s, y - 0.4 * s], [x - 0.08 * s, y - 0.4 * s]])
  g.fill()
  g.lineWidth = 0.075 * s
  g.beginPath()
  g.moveTo(x - 0.04 * s, y - 0.42 * s)
  g.lineTo(x - 0.1 * s, y)
  g.moveTo(x + 0.04 * s, y - 0.42 * s)
  g.lineTo(x + 0.1 * s, y)
  g.stroke()
  g.beginPath()
  g.arc(x, y - 0.88 * s, 0.062 * s, 0, TAU)
  g.fill()
  poly(g, [[x - 0.06 * s, y - 0.9 * s], [x - 0.07 * s, y - 1.0 * s], [x - 0.02 * s, y - 0.93 * s]])
  g.fill()
  poly(g, [[x + 0.06 * s, y - 0.9 * s], [x + 0.07 * s, y - 1.0 * s], [x + 0.02 * s, y - 0.93 * s]])
  g.fill()
  g.restore()
}

/** A city's buildings in silhouette between x0 and x1, standing on `base`. */
function skyline(g: G, x0: number, x1: number, base: number, tall: number, seed: number, colour: string, win?: { colour: string; chance: number; cell: number }) {
  const r = prng(seed)
  const unit = (x1 - x0) / 36
  let x = x0 - unit
  g.fillStyle = colour
  while (x < x1) {
    const w = unit * (0.7 + r() * 1.5)
    const h = tall * (0.25 + 0.75 * r() * r() + 0.1)
    const top = base - h
    g.fillStyle = colour
    g.fillRect(x, top, w, h + 4)
    const kind = r()
    if (kind < 0.3) {
      g.fillRect(x + w * 0.18, top - h * 0.12, w * 0.64, h * 0.12 + 1)
      g.fillRect(x + w * 0.38, top - h * 0.2, w * 0.24, h * 0.1)
    } else if (kind < 0.45) {
      poly(g, [[x + w * 0.1, top], [x + w * 0.5, top - h * 0.38], [x + w * 0.9, top]])
      g.fill()
    } else if (kind < 0.6) {
      g.fillRect(x + w * 0.48, top - h * 0.3, Math.max(2, w * 0.04), h * 0.3)
    } else if (kind < 0.68) {
      g.fillRect(x + w * 0.2, top - tall * 0.04, w * 0.6, tall * 0.04)
    }
    if (win) {
      g.fillStyle = win.colour
      const c = win.cell
      for (let wy = top + c; wy < base - c; wy += c * 1.6)
        for (let wx = x + c * 0.8; wx < x + w - c; wx += c * 1.5) {
          if (r() > win.chance) continue
          g.globalAlpha = 0.35 + r() * 0.5
          g.fillRect(wx, wy, c * 0.55, c * 0.8)
        }
      g.globalAlpha = 1
    }
    x += w + unit * (r() < 0.25 ? 0.08 : 0)
  }
}

/** The signal's lamp throwing a beam to a bat in a pool of light on the clouds. */
function signal(g: G, lamp: Pt, spot: Pt, rx: number, ry: number) {
  g.save()
  g.globalCompositeOperation = 'lighter'
  const dx = spot[0] - lamp[0]
  const dy = spot[1] - lamp[1]
  const len = Math.hypot(dx, dy)
  const nx = -dy / len
  const ny = dx / len
  const beam = g.createLinearGradient(lamp[0], lamp[1], spot[0], spot[1])
  beam.addColorStop(0, 'rgba(255,240,170,0.62)')
  beam.addColorStop(1, 'rgba(255,240,170,0.16)')
  g.fillStyle = beam
  poly(g, [[lamp[0] - nx * rx * 0.07, lamp[1] - ny * rx * 0.07], [lamp[0] + nx * rx * 0.07, lamp[1] + ny * rx * 0.07], [spot[0] + nx * rx * 0.86, spot[1] + ny * rx * 0.86], [spot[0] - nx * rx * 0.86, spot[1] - ny * rx * 0.86]])
  g.fill()
  const halo = g.createRadialGradient(spot[0], spot[1], rx * 0.3, spot[0], spot[1], rx * 2.1)
  halo.addColorStop(0, 'rgba(255,238,170,0.5)')
  halo.addColorStop(1, 'rgba(255,238,170,0)')
  g.fillStyle = halo
  g.fillRect(spot[0] - rx * 2.2, spot[1] - rx * 2.2, rx * 4.4, rx * 4.4)
  g.restore()
  g.save()
  g.translate(spot[0], spot[1])
  g.rotate(Math.atan2(dy, dx) * 0.12 - 0.08)
  const pool = g.createRadialGradient(0, 0, 0, 0, 0, rx)
  pool.addColorStop(0, '#fffbe2')
  pool.addColorStop(0.7, '#f2e8a8')
  pool.addColorStop(1, '#d8c878')
  g.fillStyle = pool
  g.beginPath()
  g.ellipse(0, 0, rx, ry, 0, 0, TAU)
  g.fill()
  g.fillStyle = '#10151a'
  bat(g, 0, ry * 0.02, rx * 1.15)
  g.fill()
  g.restore()
}

function clouds(g: G, W: number, H: number, seed: number, glow: Pt, tone: string) {
  const r = prng(seed)
  g.save()
  for (let i = 0; i < 70; i++) {
    const x = r() * W
    const y = r() * H * 0.6
    const near = 1 - Math.min(1, Math.hypot(x - glow[0], y - glow[1]) / (W * 0.55))
    g.globalAlpha = 0.05 + near * 0.11
    const rg = g.createRadialGradient(x, y, 0, x, y, W * (0.06 + r() * 0.1))
    rg.addColorStop(0, tone)
    rg.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = rg
    g.save()
    g.translate(x, y)
    g.scale(2.4, 0.6)
    g.translate(-x, -y)
    g.fillRect(x - W * 0.2, y - W * 0.2, W * 0.4, W * 0.4)
    g.restore()
  }
  g.restore()
}

// ---------------------------------------------------------------- Gotham, the skyline with the signal

function gotham(g: G, W: number, H: number) {
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#04060c')
  sky.addColorStop(0.5, '#0d1a26')
  sky.addColorStop(0.82, '#26404c')
  sky.addColorStop(1, '#3a5460')
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  const spot: Pt = [W * 0.7, H * 0.27]
  const glow = g.createRadialGradient(spot[0], spot[1], 0, spot[0], spot[1], W * 0.45)
  glow.addColorStop(0, 'rgba(220,214,160,0.55)')
  glow.addColorStop(0.5, 'rgba(120,140,130,0.2)')
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)
  clouds(g, W, H, 3, spot, '#b9c4c8')
  skyline(g, 0, W, H * 0.8, H * 0.36, 11, '#1c2c38', { colour: '#d8c27a', chance: 0.05, cell: W / 190 })
  const fog = g.createLinearGradient(0, H * 0.5, 0, H * 0.82)
  fog.addColorStop(0, 'rgba(60,84,94,0)')
  fog.addColorStop(1, 'rgba(70,98,108,0.55)')
  g.fillStyle = fog
  g.fillRect(0, H * 0.5, W, H * 0.32)
  skyline(g, 0, W, H * 0.9, H * 0.5, 29, '#0c151d', { colour: '#e8c870', chance: 0.07, cell: W / 150 })
  g.fillStyle = '#05080b'
  g.fillRect(0, H * 0.9, W, H * 0.1)
  const lamp: Pt = [W * 0.17, H * 0.86]
  signal(g, lamp, spot, W * 0.085, W * 0.055)
  g.fillStyle = '#05080b'
  poly(g, [[0, H * 0.96], [0, H * 0.88], [W * 0.11, H * 0.88], [W * 0.11, H * 0.84], [W * 0.24, H * 0.84], [W * 0.24, H * 0.88], [W * 0.34, H * 0.88], [W * 0.36, H * 0.96]])
  g.fill()
  g.fillStyle = '#10171d'
  g.fillRect(W * 0.12, H * 0.835, W * 0.1, H * 0.012)
  g.save()
  g.translate(lamp[0], lamp[1])
  g.rotate(-0.88)
  g.fillStyle = '#0a0f13'
  g.fillRect(-W * 0.03, -W * 0.032, W * 0.06, W * 0.064)
  g.fillStyle = '#fff2b0'
  g.beginPath()
  g.ellipse(W * 0.03, 0, W * 0.007, W * 0.028, 0, 0, TAU)
  g.fill()
  g.restore()
  caped(g, W * 0.27, H * 0.84, H * 0.14, 0.7, '#030507')
  vignette(g, W, H, 0.55)
  grain(g, W, H, 5, 2600)
}

// ---------------------------------------------------------------- the comic page and the strip

type Panel = { pts: Pt[]; paint: (g: G, x: number, y: number, w: number, h: number) => void }

function runPanels(g: G, panels: Panel[], border: number) {
  for (const p of panels) {
    const xs = p.pts.map((q) => q[0])
    const ys = p.pts.map((q) => q[1])
    const x = Math.min(...xs)
    const y = Math.min(...ys)
    g.save()
    poly(g, p.pts)
    g.clip()
    p.paint(g, x, y, Math.max(...xs) - x, Math.max(...ys) - y)
    g.restore()
    poly(g, p.pts)
    g.lineWidth = border
    g.lineJoin = 'miter'
    g.strokeStyle = '#0a0a0c'
    g.stroke()
  }
}

function caption(g: G, s: string, x: number, y: number, size: number) {
  g.save()
  g.font = `${size}px ${NARROW}`
  spaced(g, size * 0.04)
  const w = g.measureText(s).width + size * 0.9
  g.fillStyle = '#f6d84c'
  g.fillRect(x, y, w, size * 1.5)
  g.lineWidth = size * 0.1
  g.strokeStyle = '#0a0a0c'
  g.strokeRect(x, y, w, size * 1.5)
  g.fillStyle = '#0a0a0c'
  g.textBaseline = 'middle'
  g.fillText(s, x + size * 0.45, y + size * 0.78)
  g.restore()
}

function bubble(g: G, lines: string[], cx: number, cy: number, size: number, tail: Pt) {
  g.save()
  g.font = `${size}px ${NARROW}`
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + size * 1.5
  const h = lines.length * size * 1.15 + size * 0.9
  g.fillStyle = '#fffdf0'
  g.strokeStyle = '#0a0a0c'
  g.lineWidth = size * 0.12
  g.beginPath()
  g.ellipse(cx, cy, w / 2, h / 2, 0, 0, TAU)
  g.fill()
  g.stroke()
  g.beginPath()
  g.moveTo(cx - w * 0.12, cy + h * 0.38)
  g.lineTo(tail[0], tail[1])
  g.lineTo(cx + w * 0.04, cy + h * 0.46)
  g.closePath()
  g.fill()
  g.stroke()
  g.fillStyle = '#fffdf0'
  g.fillRect(cx - w * 0.1, cy + h * 0.3, w * 0.13, h * 0.2)
  g.fillStyle = '#0a0a0c'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, cx, cy - ((lines.length - 1) * size * 1.15) / 2 + i * size * 1.15))
  g.restore()
}

function night(g: G, x: number, y: number, w: number, h: number, a: string, b: string) {
  const s = g.createLinearGradient(0, y, 0, y + h)
  s.addColorStop(0, a)
  s.addColorStop(1, b)
  g.fillStyle = s
  g.fillRect(x, y, w, h)
}

function burst(g: G, cx: number, cy: number, r: number, points: number, seed: number) {
  const rnd = prng(seed)
  const pts: Pt[] = []
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU
    const k = i % 2 ? 0.55 + rnd() * 0.1 : 0.92 + rnd() * 0.22
    pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k])
  }
  poly(g, pts)
}

function speedLines(g: G, cx: number, cy: number, reach: number, colour: string, seed: number, n = 70) {
  const rnd = prng(seed)
  g.fillStyle = colour
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU
    const w = 0.012 + rnd() * 0.02
    const r0 = reach * (0.18 + rnd() * 0.25)
    poly(g, [[cx + Math.cos(a - w) * reach * 1.4, cy + Math.sin(a - w) * reach * 1.4], [cx + Math.cos(a + w) * reach * 1.4, cy + Math.sin(a + w) * reach * 1.4], [cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]])
    g.fill()
  }
}

function lightning(g: G, x: number, y: number, h: number, colour: string, w: number) {
  g.save()
  g.strokeStyle = colour
  g.lineWidth = w
  g.lineJoin = 'miter'
  g.shadowColor = colour
  g.shadowBlur = w * 3
  g.beginPath()
  g.moveTo(x, y)
  const r = prng(Math.floor(x))
  let px = x
  for (let i = 1; i <= 6; i++) {
    px += (r() - 0.5) * h * 0.22
    g.lineTo(px, y + (h * i) / 6)
  }
  g.stroke()
  g.restore()
}

function comicPage(g: G, W: number, H: number) {
  g.fillStyle = '#efe4c2'
  g.fillRect(0, 0, W, H)
  const m = W * 0.035
  const gut = W * 0.026
  const row = (H - 2 * m - 2 * gut) / 3
  const panels: Panel[] = [
    {
      pts: [[m, m], [W - m, m], [W - m, m + row * 0.98], [m, m + row * 1.06]],
      paint: (c, x, y, w, h) => {
        night(c, x, y, w, h, '#05070f', '#2a4452')
        const mx = x + w * 0.76
        const my = y + h * 0.3
        const mg = c.createRadialGradient(mx, my, 0, mx, my, h * 0.5)
        mg.addColorStop(0, 'rgba(255,246,200,0.9)')
        mg.addColorStop(0.3, 'rgba(255,246,200,0.25)')
        mg.addColorStop(1, 'rgba(255,246,200,0)')
        c.fillStyle = mg
        c.fillRect(x, y, w, h)
        c.fillStyle = '#fff6d0'
        c.beginPath()
        c.arc(mx, my, h * 0.09, 0, TAU)
        c.fill()
        skyline(c, x, x + w, y + h * 1.02, h * 0.62, 41, '#0a1219', { colour: '#e8c870', chance: 0.09, cell: w / 100 })
        halftone(c, x, y + h * 0.4, w, h * 0.6, 'rgba(0,0,0,0.5)', w / 55, (_, v) => v * 0.8)
        caption(c, 'GOTHAM CITY.  2:14 A.M.', x + w * 0.03, y + h * 0.07, w * 0.052)
      },
    },
    {
      pts: [[m, m + row * 1.06 + gut], [W * 0.42, m + row * 1.03 + gut], [W * 0.39, m + row * 2.05 + gut], [m, m + row * 2.0 + gut]],
      paint: (c, x, y, w, h) => {
        c.fillStyle = '#f2c230'
        c.fillRect(x, y, w, h)
        speedLines(c, x + w * 0.5, y + h * 0.42, w * 0.7, '#e2461f', 8, 46)
        c.fillStyle = '#0c0c10'
        c.beginPath()
        c.moveTo(x + w * 0.1, y + h * 0.85)
        c.lineTo(x + w * 0.1, y + h * 0.28)
        c.lineTo(x + w * 0.2, y + h * 0.04)
        c.lineTo(x + w * 0.3, y + h * 0.22)
        c.lineTo(x + w * 0.7, y + h * 0.22)
        c.lineTo(x + w * 0.8, y + h * 0.04)
        c.lineTo(x + w * 0.9, y + h * 0.28)
        c.lineTo(x + w * 0.9, y + h * 0.85)
        c.closePath()
        c.fill()
        c.fillStyle = '#f0c8a0'
        c.beginPath()
        c.moveTo(x + w * 0.22, y + h * 0.66)
        c.lineTo(x + w * 0.78, y + h * 0.66)
        c.lineTo(x + w * 0.7, y + h * 0.82)
        c.lineTo(x + w * 0.3, y + h * 0.82)
        c.closePath()
        c.fill()
        c.fillStyle = '#fffdf0'
        poly(c, [[x + w * 0.2, y + h * 0.43], [x + w * 0.45, y + h * 0.48], [x + w * 0.43, y + h * 0.54], [x + w * 0.2, y + h * 0.5]])
        c.fill()
        poly(c, [[x + w * 0.8, y + h * 0.43], [x + w * 0.55, y + h * 0.48], [x + w * 0.57, y + h * 0.54], [x + w * 0.8, y + h * 0.5]])
        c.fill()
        text(c, 'WATCHING.', x + w * 0.5, y + h * 0.965, w * 0.115, '#0a0a0c', { align: 'center', space: w * 0.01 })
      },
    },
    {
      pts: [[W * 0.42 + gut, m + row * 1.03 + gut], [W - m, m + row * 1.1 + gut], [W - m, m + row * 2.0 + gut], [W * 0.39 + gut, m + row * 2.05 + gut]],
      paint: (c, x, y, w, h) => {
        night(c, x, y, w, h, '#6c1218', '#f08a2a')
        halftone(c, x, y, w, h, 'rgba(255,220,120,0.55)', w / 38, (_, v) => v)
        lightning(c, x + w * 0.62, y - 4, h * 0.8, '#fff8d8', w * 0.03)
        caped(c, x + w * 0.4, y + h * 0.68, h * 0.5, 0.9, '#07090c')
        text(c, 'KRAKOOM!', x + w * 0.5, y + h * 0.95, w * 0.2, '#ffe14a', { stroke: '#0a0a0c', align: 'center', skew: -0.18 })
      },
    },
    {
      pts: [[m, m + row * 2.0 + gut * 2], [W * 0.56, m + row * 2.05 + gut * 2], [W * 0.53, H - m], [m, H - m]],
      paint: (c, x, y, w, h) => {
        c.fillStyle = '#1c5f7a'
        c.fillRect(x, y, w, h)
        halftone(c, x, y, w, h, '#2f8aa8', w / 34, (u, v) => 0.4 + 0.6 * (1 - Math.hypot(u - 0.5, v - 0.5)))
        burst(c, x + w * 0.5, y + h * 0.5, h * 0.52, 14, 21)
        c.fillStyle = '#ff4a1c'
        c.fill()
        burst(c, x + w * 0.5, y + h * 0.5, h * 0.4, 14, 22)
        c.fillStyle = '#ffd92e'
        c.fill()
        c.lineWidth = w * 0.012
        c.strokeStyle = '#0a0a0c'
        c.stroke()
        text(c, 'POW!', x + w * 0.5, y + h * 0.62, w * 0.26, '#fffdf0', { stroke: '#0a0a0c', align: 'center', skew: -0.12, sw: w * 0.035 })
      },
    },
    {
      pts: [[W * 0.53 + gut, m + row * 2.05 + gut * 2], [W - m, m + row * 2.0 + gut * 2], [W - m, H - m], [W * 0.56 + gut, H - m]],
      paint: (c, x, y, w, h) => {
        night(c, x, y, w, h, '#06090e', '#1c3340')
        c.save()
        c.translate(x + w * 0.5, y + h * 0.84)
        c.fillStyle = '#04060a'
        c.beginPath()
        c.moveTo(-w * 0.3, 0)
        c.bezierCurveTo(-w * 0.3, -h * 0.36, w * 0.3, -h * 0.36, w * 0.3, 0)
        c.closePath()
        c.fill()
        c.restore()
        bat(c, x + w * 0.5, y + h * 0.62, w * 0.3)
        c.fillStyle = '#1d2a34'
        c.fill()
        bubble(c, ['THE CITY', 'SLEEPS.', "I DON'T."], x + w * 0.5, y + h * 0.27, w * 0.085, [x + w * 0.52, y + h * 0.52])
      },
    },
  ]
  runPanels(g, panels, W * 0.008)
  halftone(g, 0, 0, W, H, 'rgba(120,80,30,0.08)', W / 90, () => 0.5)
  grain(g, W, H, 13, 3000, '#5a4a2a', '#fff')
}

function comicStrip(g: G, W: number, H: number) {
  g.fillStyle = '#efe4c2'
  g.fillRect(0, 0, W, H)
  const m = H * 0.06
  const gut = W * 0.014
  const pw = (W - 2 * m - 2 * gut) / 3
  const top = m
  const bot = H - m
  const panels: Panel[] = [0, 1, 2].map((i) => {
    const x0 = m + i * (pw + gut)
    const sk = H * 0.04
    const pts: Pt[] = [[x0, top], [x0 + pw, top + (i === 1 ? 0 : sk)], [x0 + pw, bot], [x0, bot - (i === 1 ? 0 : sk)]]
    const paints: Panel['paint'][] = [
      (c, x, y, w, h) => {
        night(c, x, y, w, h, '#04060c', '#30505e')
        const mg = c.createRadialGradient(x + w * 0.5, y + h * 0.34, 0, x + w * 0.5, y + h * 0.34, h * 0.6)
        mg.addColorStop(0, 'rgba(255,244,190,0.8)')
        mg.addColorStop(1, 'rgba(255,244,190,0)')
        c.fillStyle = mg
        c.fillRect(x, y, w, h)
        c.fillStyle = '#fff6d0'
        c.beginPath()
        c.arc(x + w * 0.5, y + h * 0.34, h * 0.17, 0, TAU)
        c.fill()
        c.fillStyle = '#05080b'
        c.fillRect(x, y + h * 0.78, w, h * 0.3)
        caped(c, x + w * 0.5, y + h * 0.8, h * 0.4, -0.8, '#05080b')
      },
      (c, x, y, w, h) => {
        night(c, x, y, w, h, '#0a121a', '#2c4452')
        clouds(c, w * 1.6, h * 1.6, 7, [w * 0.8, h * 0.45], '#c0c8c4')
        skyline(c, x, x + w, y + h * 1.0, h * 0.4, 61, '#070d12', { colour: '#e8c870', chance: 0.08, cell: w / 70 })
        signal(c, [x + w * 0.2, y + h * 0.9], [x + w * 0.58, y + h * 0.3], w * 0.2, w * 0.13)
      },
      (c, x, y, w, h) => {
        c.fillStyle = '#e0a21a'
        c.fillRect(x, y, w, h)
        speedLines(c, x + w * 0.5, y + h * 0.5, w * 0.8, '#fff0a0', 17, 44)
        c.fillStyle = '#08080b'
        c.fillRect(x, y + h * 0.28, w, h * 0.3)
        c.fillStyle = '#fffdf0'
        poly(c, [[x + w * 0.14, y + h * 0.4], [x + w * 0.4, y + h * 0.44], [x + w * 0.38, y + h * 0.5], [x + w * 0.14, y + h * 0.46]])
        c.fill()
        poly(c, [[x + w * 0.86, y + h * 0.4], [x + w * 0.6, y + h * 0.44], [x + w * 0.62, y + h * 0.5], [x + w * 0.86, y + h * 0.46]])
        c.fill()
        text(c, 'NOW.', x + w * 0.5, y + h * 0.9, w * 0.26, '#08080b', { align: 'center', skew: -0.14 })
      },
    ]
    return { pts, paint: paints[i] }
  })
  runPanels(g, panels, H * 0.014)
  halftone(g, 0, 0, W, H, 'rgba(120,80,30,0.08)', W / 120, () => 0.5)
  grain(g, W, H, 14, 2200, '#5a4a2a', '#fff')
}

function noirPoster(g: G, W: number, H: number) {
  const bg = g.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#f3c61c')
  bg.addColorStop(0.62, '#e8a317')
  bg.addColorStop(1, '#7a3a0e')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  speedLines(g, W * 0.5, H * 0.36, W * 0.8, 'rgba(255,240,170,0.35)', 3, 60)
  g.fillStyle = '#fff1a8'
  g.beginPath()
  g.arc(W * 0.5, H * 0.36, W * 0.34, 0, TAU)
  g.fill()
  halftone(g, W * 0.16, H * 0.36 - W * 0.34, W * 0.68, W * 0.68, 'rgba(232,163,23,0.55)', W / 46, (_, v) => (v > 0.5 ? (v - 0.5) * 1.4 : 0))
  g.fillStyle = '#0b0b0e'
  bat(g, W * 0.5, H * 0.36, W * 0.62)
  g.fill()
  skyline(g, 0, W, H * 0.8, H * 0.3, 77, '#0b0b0e', { colour: '#ffcf4a', chance: 0.05, cell: W / 90 })
  g.fillStyle = '#0b0b0e'
  g.fillRect(0, H * 0.8, W, H * 0.2)
  text(g, 'THE LONG', W * 0.5, H * 0.855, W * 0.1, '#f5c518', { align: 'center', space: W * 0.01 })
  text(g, 'NIGHT', W * 0.5, H * 0.945, W * 0.16, '#fffdf0', { align: 'center', space: W * 0.02 })
  text(g, 'A  GOTHAM  NOIR', W * 0.5, H * 0.07, W * 0.04, '#0b0b0e', { align: 'center', space: W * 0.012, font: NARROW })
  g.strokeStyle = '#0b0b0e'
  g.lineWidth = W * 0.012
  g.strokeRect(W * 0.03, W * 0.03, W * 0.94, H - W * 0.06)
  vignette(g, W, H, 0.45)
  grain(g, W, H, 9, 3400)
}

// ---------------------------------------------------------------- the companion

type Skin = { skin: string; shade: string; ink: string; glove?: string }

/** Round head with bone ears and crossed-out eyes, centred on (cx, cy), radius r. */
function companionHead(g: G, cx: number, cy: number, r: number, c: Skin) {
  g.save()
  g.lineJoin = 'round'
  g.lineCap = 'round'
  const ink = r * 0.05
  for (const s of [-1, 1]) {
    g.save()
    g.translate(cx + s * r * 0.74, cy - r * 0.8)
    g.rotate(s * 0.62)
    for (const pass of [0, 1]) {
      g.fillStyle = pass ? c.skin : c.ink
      const e = pass ? 0 : ink
      g.fillRect(-r * 0.2, -r * 0.075 - e, r * 0.4, r * 0.15 + 2 * e)
      for (const k of [-1, 1])
        for (const j of [-1, 1]) {
          g.beginPath()
          g.arc(k * r * 0.21, j * r * 0.1, r * 0.115 + e, 0, TAU)
          g.fill()
        }
    }
    g.restore()
  }
  g.fillStyle = c.ink
  g.beginPath()
  g.arc(cx, cy, r + ink, 0, TAU)
  g.fill()
  g.fillStyle = c.skin
  g.beginPath()
  g.arc(cx, cy, r, 0, TAU)
  g.fill()
  g.save()
  g.beginPath()
  g.arc(cx, cy, r, 0, TAU)
  g.clip()
  g.fillStyle = c.shade
  g.beginPath()
  g.arc(cx + r * 0.42, cy + r * 0.12, r * 1.02, 0, TAU)
  g.arc(cx, cy, r * 1.05, 0, TAU, true)
  g.fill()
  g.restore()
  g.strokeStyle = c.ink
  g.fillStyle = c.ink
  g.lineWidth = r * 0.085
  for (const s of [-1, 1]) {
    const ex = cx + s * r * 0.4
    const ey = cy - r * 0.08
    const d = r * 0.17
    g.beginPath()
    g.moveTo(ex - d, ey - d)
    g.lineTo(ex + d, ey + d)
    g.moveTo(ex + d, ey - d)
    g.lineTo(ex - d, ey + d)
    g.stroke()
    for (const [kx, ky] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) {
      g.beginPath()
      g.arc(ex + kx * d, ey + ky * d, r * 0.062, 0, TAU)
      g.fill()
    }
  }
  g.fillStyle = c.shade
  g.beginPath()
  g.ellipse(cx, cy + r * 0.18, r * 0.1, r * 0.075, 0, 0, TAU)
  g.fill()
  g.lineWidth = r * 0.045
  g.beginPath()
  g.moveTo(cx - r * 0.36, cy + r * 0.5)
  g.bezierCurveTo(cx - r * 0.15, cy + r * 0.62, cx + r * 0.15, cy + r * 0.62, cx + r * 0.36, cy + r * 0.5)
  g.stroke()
  g.lineWidth = r * 0.032
  for (let i = -2; i <= 2; i++) {
    g.beginPath()
    g.moveTo(cx + i * r * 0.14, cy + r * 0.5 + (Math.abs(i) < 2 ? r * 0.06 : 0) - r * 0.035)
    g.lineTo(cx + i * r * 0.14, cy + r * 0.5 + (Math.abs(i) < 2 ? r * 0.06 : 0) + r * 0.06)
    g.stroke()
  }
  g.restore()
}

/** A whole companion standing on `baseY`, `h` tall; `wave` raises one arm. */
function companionBody(g: G, cx: number, baseY: number, h: number, c: Skin, wave = false) {
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const limb = (a: Pt, b: Pt, w: number, fill: string) => {
    g.strokeStyle = c.ink
    g.lineWidth = w + h * 0.016
    g.beginPath()
    g.moveTo(...a)
    g.lineTo(...b)
    g.stroke()
    g.strokeStyle = fill
    g.lineWidth = w
    g.beginPath()
    g.moveTo(...a)
    g.lineTo(...b)
    g.stroke()
  }
  const glove = c.glove ?? '#f4f1ea'
  const hip = baseY - h * 0.3
  limb([cx - h * 0.09, hip], [cx - h * 0.11, baseY - h * 0.05], h * 0.11, c.skin)
  limb([cx + h * 0.09, hip], [cx + h * 0.11, baseY - h * 0.05], h * 0.11, c.skin)
  for (const s of [-1, 1]) {
    g.fillStyle = c.ink
    g.beginPath()
    g.ellipse(cx + s * h * 0.13, baseY - h * 0.03, h * 0.115, h * 0.062, 0, 0, TAU)
    g.fill()
    g.fillStyle = glove
    g.beginPath()
    g.ellipse(cx + s * h * 0.13, baseY - h * 0.03, h * 0.1, h * 0.05, 0, 0, TAU)
    g.fill()
  }
  g.fillStyle = c.ink
  g.beginPath()
  g.ellipse(cx, baseY - h * 0.5, h * 0.215, h * 0.285, 0, 0, TAU)
  g.fill()
  g.fillStyle = c.skin
  g.beginPath()
  g.ellipse(cx, baseY - h * 0.5, h * 0.2, h * 0.27, 0, 0, TAU)
  g.fill()
  g.save()
  g.beginPath()
  g.ellipse(cx, baseY - h * 0.5, h * 0.2, h * 0.27, 0, 0, TAU)
  g.clip()
  g.fillStyle = c.shade
  g.fillRect(cx + h * 0.08, baseY - h * 0.9, h * 0.2, h * 0.9)
  g.restore()
  const sh: Pt[] = [[cx - h * 0.18, baseY - h * 0.62], [cx + h * 0.18, baseY - h * 0.62]]
  limb(sh[0], [cx - h * 0.33, baseY - h * 0.34], h * 0.09, c.skin)
  if (wave) limb(sh[1], [cx + h * 0.3, baseY - h * 0.74], h * 0.09, c.skin)
  else limb(sh[1], [cx + h * 0.33, baseY - h * 0.34], h * 0.09, c.skin)
  const hands: Pt[] = [[cx - h * 0.33, baseY - h * 0.33], wave ? [cx + h * 0.3, baseY - h * 0.75] : [cx + h * 0.33, baseY - h * 0.33]]
  for (const [hx, hy] of hands) {
    g.fillStyle = c.ink
    g.beginPath()
    g.arc(hx, hy, h * 0.072, 0, TAU)
    g.fill()
    g.fillStyle = glove
    g.beginPath()
    g.arc(hx, hy, h * 0.058, 0, TAU)
    g.fill()
  }
  companionHead(g, cx, baseY - h * 0.8, h * 0.17, c)
  g.restore()
}

function kawsHead(g: G, W: number, H: number) {
  g.fillStyle = '#17b6c9'
  g.fillRect(0, 0, W, H)
  halftone(g, 0, 0, W, H, '#0e8fa3', W / 36, (_, v) => 0.25 + 0.8 * v)
  g.fillStyle = '#ff5f3a'
  g.beginPath()
  g.arc(W * 0.5, H * 0.52, W * 0.43, 0, TAU)
  g.fill()
  g.fillStyle = '#ffc7b8'
  for (const [x, y, r] of [[0.1, 0.1, 0.025], [0.88, 0.16, 0.03], [0.14, 0.86, 0.03], [0.9, 0.82, 0.022]]) {
    g.beginPath()
    g.arc(W * x, H * y, W * r, 0, TAU)
    g.fill()
  }
  companionHead(g, W * 0.5, H * 0.56, W * 0.31, { skin: '#f4efe4', shade: '#cfc8b8', ink: '#0d0d10' })
  grain(g, W, H, 31, 1600)
}

function kawsLineup(g: G, W: number, H: number) {
  g.fillStyle = '#ff8fb8'
  g.fillRect(0, 0, W, H)
  halftone(g, 0, H * 0.55, W, H * 0.45, '#ff6fa2', W / 60, (_, v) => (v - 0.55) * 2.2)
  g.fillStyle = '#ffe9f1'
  g.fillRect(0, H * 0.88, W, H * 0.12)
  const set: [number, number, Skin, boolean][] = [
    [0.2, 0.86, { skin: '#f4efe4', shade: '#cfc8b8', ink: '#0d0d10' }, false],
    [0.5, 0.88, { skin: '#2a2c34', shade: '#16171c', ink: '#0d0d10', glove: '#ece8de' }, true],
    [0.8, 0.86, { skin: '#6fb3e8', shade: '#4a8fc6', ink: '#0d0d10' }, false],
  ]
  for (const [x, y, sk, wave] of set) {
    g.save()
    g.globalAlpha = 0.22
    g.fillStyle = '#0d0d10'
    g.beginPath()
    g.ellipse(W * x, H * (y + 0.005), W * 0.12, H * 0.02, 0, 0, TAU)
    g.fill()
    g.restore()
    companionBody(g, W * x, H * y, H * (x === 0.5 ? 0.78 : 0.7), sk, wave)
  }
  grain(g, W, H, 33, 1600)
}

// ---------------------------------------------------------------- four colourways

type Way = { bg: string; skin: string; hair: string; lips: string; shade: string; eyes: string; cloth: string }
const FACE_WAYS: Way[] = [
  { bg: '#ff2e7e', skin: '#ffe45c', hair: '#1a1530', lips: '#e5156a', shade: '#f2b800', eyes: '#2a56ff', cloth: '#12a3b8' },
  { bg: '#ffd21a', skin: '#ff8bb5', hair: '#2a1d6e', lips: '#c4003c', shade: '#e0508a', eyes: '#00b36b', cloth: '#ff4d2e' },
  { bg: '#1cb4ff', skin: '#fff3d6', hair: '#c4005e', lips: '#ff3d2e', shade: '#ffd27a', eyes: '#1a1530', cloth: '#ffe14a' },
  { bg: '#7ee83b', skin: '#ff9d3b', hair: '#221a52', lips: '#ff1f6d', shade: '#e0701a', eyes: '#ffffff', cloth: '#b01cff' },
]

function printFace(g: G, x: number, y: number, s: number, w: Way) {
  g.save()
  g.beginPath()
  g.rect(x, y, s, s)
  g.clip()
  g.fillStyle = w.bg
  g.fillRect(x, y, s, s)
  const P = (u: number, v: number): Pt => [x + u * s, y + v * s]
  const mis = s * 0.014
  const shape = (pts: [number, number, number, number, number, number][], start: Pt, dx = 0, dy = 0) => {
    g.beginPath()
    g.moveTo(start[0] + dx, start[1] + dy)
    for (const p of pts) g.bezierCurveTo(p[0] + dx, p[1] + dy, p[2] + dx, p[3] + dy, p[4] + dx, p[5] + dy)
    g.closePath()
  }
  const flat = (u: number[]) => u.flatMap((n, i) => (i % 2 ? [y + n * s] : [x + n * s])) as [number, number, number, number, number, number]
  const hairBack: [number, number, number, number, number, number][] = [flat([0.12, 0.2, 0.2, 0.04, 0.5, 0.05]), flat([0.8, 0.04, 0.88, 0.2, 0.9, 0.5]), flat([0.92, 0.7, 0.86, 0.86, 0.8, 0.92]), flat([0.7, 0.9, 0.3, 0.9, 0.2, 0.92]), flat([0.14, 0.86, 0.08, 0.7, 0.1, 0.5])]
  const cloth: [number, number, number, number, number, number][] = [flat([0.2, 0.84, 0.3, 0.76, 0.4, 0.74]), flat([0.46, 0.8, 0.54, 0.8, 0.6, 0.74]), flat([0.7, 0.76, 0.8, 0.84, 0.9, 1]), flat([0.6, 1.05, 0.4, 1.05, 0.1, 1])]
  const face: [number, number, number, number, number, number][] = [flat([0.7, 0.18, 0.76, 0.34, 0.73, 0.5]), flat([0.7, 0.62, 0.62, 0.74, 0.5, 0.77]), flat([0.38, 0.74, 0.3, 0.62, 0.27, 0.5]), flat([0.24, 0.34, 0.3, 0.2, 0.5, 0.18])]
  const fringe: [number, number, number, number, number, number][] = [flat([0.6, 0.12, 0.74, 0.2, 0.74, 0.34]), flat([0.62, 0.3, 0.5, 0.2, 0.36, 0.26]), flat([0.3, 0.28, 0.26, 0.2, 0.25, 0.3]), flat([0.24, 0.2, 0.32, 0.1, 0.5, 0.11])]
  const startFace = P(0.5, 0.18)
  const startHair = P(0.1, 0.5)
  const startCloth = P(0.1, 1)
  const startFringe = P(0.5, 0.11)
  // flat colour first, misregistered ink after: the print's look
  shape(hairBack, startHair)
  g.fillStyle = w.hair
  g.fill()
  shape(cloth, startCloth)
  g.fillStyle = w.cloth
  g.fill()
  shape(face, startFace)
  g.fillStyle = w.skin
  g.fill()
  g.save()
  shape(face, startFace)
  g.clip()
  g.fillStyle = w.shade
  poly(g, [P(0.53, 0.1), P(0.9, 0.1), P(0.9, 0.9), P(0.5, 0.8), P(0.58, 0.62), P(0.52, 0.5)])
  g.fill()
  g.restore()
  shape(fringe, startFringe)
  g.fillStyle = w.hair
  g.fill()
  for (const ex of [0.4, 0.61]) {
    const [cx, cy] = P(ex, 0.46)
    g.fillStyle = '#fffdf6'
    g.beginPath()
    g.ellipse(cx, cy, s * 0.07, s * 0.032, 0, 0, TAU)
    g.fill()
    g.fillStyle = w.eyes
    g.beginPath()
    g.arc(cx + s * 0.006, cy, s * 0.027, 0, TAU)
    g.fill()
    g.fillStyle = w.hair
    g.beginPath()
    g.arc(cx + s * 0.006, cy, s * 0.012, 0, TAU)
    g.fill()
    g.strokeStyle = w.hair
    g.lineWidth = s * 0.013
    g.beginPath()
    g.ellipse(cx, cy - s * 0.002, s * 0.075, s * 0.036, 0, Math.PI * 1.05, Math.PI * 1.95)
    g.stroke()
    g.lineWidth = s * 0.017
    g.beginPath()
    g.moveTo(cx - s * 0.08, cy - s * 0.06)
    g.quadraticCurveTo(cx, cy - s * 0.09, cx + s * 0.08, cy - s * 0.055)
    g.stroke()
  }
  g.strokeStyle = w.shade
  g.lineWidth = s * 0.011
  g.beginPath()
  g.moveTo(...P(0.5, 0.5))
  g.quadraticCurveTo(...P(0.47, 0.6), ...P(0.51, 0.62))
  g.stroke()
  g.fillStyle = w.lips
  g.beginPath()
  g.moveTo(...P(0.41, 0.68))
  g.quadraticCurveTo(...P(0.47, 0.645), ...P(0.5, 0.66))
  g.quadraticCurveTo(...P(0.53, 0.645), ...P(0.6, 0.68))
  g.quadraticCurveTo(...P(0.5, 0.74), ...P(0.41, 0.68))
  g.fill()
  g.strokeStyle = '#120f26'
  g.lineWidth = s * 0.008
  g.beginPath()
  g.moveTo(...P(0.41, 0.68))
  g.quadraticCurveTo(...P(0.5, 0.69), ...P(0.6, 0.68))
  g.stroke()
  g.strokeStyle = '#120f26'
  g.lineWidth = s * 0.011
  g.lineJoin = 'round'
  for (const [pts, st] of [[face, startFace], [fringe, startFringe], [cloth, startCloth]] as const) {
    shape([...pts], st, mis, mis * 0.7)
    g.stroke()
  }
  grain(g, s, s, 71, 420)
  g.restore()
}

function printTin(g: G, x: number, y: number, s: number, w: { bg: string; can: string; band: string; ink: string; ring: string }) {
  g.save()
  g.beginPath()
  g.rect(x, y, s, s)
  g.clip()
  g.fillStyle = w.bg
  g.fillRect(x, y, s, s)
  const cx = x + s * 0.5
  const L = x + s * 0.26
  const Rr = x + s * 0.74
  const top = y + s * 0.22
  const bot = y + s * 0.8
  const ry = s * 0.055
  const body = (dx: number, dy: number) => {
    g.beginPath()
    g.moveTo(L + dx, top + dy)
    g.lineTo(L + dx, bot + dy)
    g.ellipse(cx + dx, bot + dy, (Rr - L) / 2, ry, 0, Math.PI, 0, true)
    g.lineTo(Rr + dx, top + dy)
    g.closePath()
  }
  body(0, 0)
  g.fillStyle = w.can
  g.fill()
  g.fillStyle = w.band
  g.fillRect(L, y + s * 0.35, Rr - L, s * 0.34)
  g.fillStyle = w.ink
  g.fillRect(L, y + s * 0.35, Rr - L, s * 0.012)
  g.fillRect(L, y + s * 0.69 - s * 0.012, Rr - L, s * 0.012)
  g.fillStyle = '#d9dde2'
  g.beginPath()
  g.ellipse(cx, top, (Rr - L) / 2, ry, 0, 0, TAU)
  g.fill()
  g.fillStyle = '#9aa0a8'
  g.beginPath()
  g.ellipse(cx, top, (Rr - L) / 2 - s * 0.012, ry - s * 0.008, 0, 0, TAU)
  g.fill()
  g.fillStyle = w.ring
  g.beginPath()
  g.arc(cx, y + s * 0.52, s * 0.07, 0, TAU)
  g.fill()
  g.fillStyle = w.band
  g.beginPath()
  g.arc(cx, y + s * 0.52, s * 0.05, 0, TAU)
  g.fill()
  g.strokeStyle = w.ink
  g.lineWidth = s * 0.008
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    g.beginPath()
    g.moveTo(cx + Math.cos(a) * s * 0.016, y + s * 0.52 + Math.sin(a) * s * 0.016)
    g.lineTo(cx + Math.cos(a) * s * 0.044, y + s * 0.52 + Math.sin(a) * s * 0.044)
    g.stroke()
  }
  g.fillStyle = w.ink
  g.beginPath()
  g.arc(cx, y + s * 0.52, s * 0.013, 0, TAU)
  g.fill()
  text(g, 'REACTOR', cx, y + s * 0.415, s * 0.05, w.ink, { align: 'center', space: s * 0.006, font: NARROW })
  text(g, 'CONDENSED', cx, y + s * 0.655, s * 0.033, w.ink, { align: 'center', space: s * 0.004, font: NARROW })
  g.save()
  g.beginPath()
  body(0, 0)
  g.clip()
  g.fillStyle = 'rgba(255,255,255,0.28)'
  g.fillRect(L + s * 0.04, top, s * 0.045, bot - top)
  g.fillStyle = 'rgba(0,0,0,0.22)'
  g.fillRect(Rr - s * 0.09, top, s * 0.09, bot - top)
  g.restore()
  g.strokeStyle = w.ink
  g.lineWidth = s * 0.011
  body(s * 0.012, s * 0.008)
  g.stroke()
  g.fillStyle = 'rgba(0,0,0,0.2)'
  g.beginPath()
  g.ellipse(cx + s * 0.05, bot + ry * 1.3, (Rr - L) / 2, ry * 0.9, 0, 0, TAU)
  g.fill()
  grain(g, s, s, 72, 380)
  g.restore()
}

const TIN_WAYS = [
  { bg: '#ff3b30', can: '#ffffff', band: '#ffd21a', ink: '#12121a', ring: '#12121a' },
  { bg: '#1cb4ff', can: '#ffe14a', band: '#ff2e7e', ink: '#12121a', ring: '#ffffff' },
  { bg: '#ffd21a', can: '#ff5a1f', band: '#ffffff', ink: '#12121a', ring: '#1c8fff' },
  { bg: '#9b4dff', can: '#7ee83b', band: '#12121a', ink: '#ffffff', ring: '#ffd21a' },
]

function grid(g: G, W: number, H: number, cell: (c: CanvasRenderingContext2D, x: number, y: number, s: number, i: number) => void) {
  g.fillStyle = '#f4f1e8'
  g.fillRect(0, 0, W, H)
  const gap = W * 0.012
  const s = (W - gap * 3) / 2
  for (let i = 0; i < 4; i++) cell(g, gap + (i % 2) * (s + gap), gap + Math.floor(i / 2) * (s + gap), s, i)
}

// ---------------------------------------------------------------- the hang

export type FrameName = 'white' | 'black' | 'walnut' | 'brass'

export type Piece = {
  id: string
  title: string
  /** Picture size in metres, mat and frame not counted. */
  w: number
  h: number
  /** Where it hangs: the house's angle in degrees (see HOUSE), and the height of its centre. */
  deg: number
  y: number
  frame: FrameName
  draw: (g: G, W: number, H: number) => void
}

export const PIECES: Piece[] = [
  { id: 'faces', title: 'Four Faces', w: 1.55, h: 1.55, deg: 196.4, y: 2.05, frame: 'white', draw: (g, W, H) => grid(g, W, H, (c, x, y, s, i) => printFace(c, x, y, s, FACE_WAYS[i])) },
  { id: 'gotham', title: 'Signal over Gotham', w: 2.1, h: 1.35, deg: 208.7, y: 2.05, frame: 'black', draw: gotham },
  { id: 'companion', title: 'Companion, Cyan', w: 1.3, h: 1.6, deg: 220.9, y: 2.05, frame: 'black', draw: kawsHead },
  { id: 'page', title: 'Page One', w: 1.3, h: 1.82, deg: 233.2, y: 2.1, frame: 'walnut', draw: comicPage },
  { id: 'tins', title: 'Reactor Tins', w: 1.55, h: 1.55, deg: 306.7, y: 2.05, frame: 'white', draw: (g, W, H) => grid(g, W, H, (c, x, y, s, i) => printTin(c, x, y, s, TIN_WAYS[i])) },
  { id: 'night', title: 'The Long Night', w: 1.2, h: 1.76, deg: 318.9, y: 2.1, frame: 'black', draw: noirPoster },
  { id: 'lineup', title: 'Three Companions', w: 2.0, h: 1.2, deg: 331.1, y: 2.05, frame: 'brass', draw: kawsLineup },
  { id: 'strip', title: 'Night Shift', w: 2.0, h: 0.95, deg: 343.4, y: 2.05, frame: 'walnut', draw: comicStrip },
]

/** How the companion sculptures' faces are painted: crossed-out eyes on a plain head, the way a vinyl toy has them. */
export function paintToyFace(g: G, W: number, H: number, skin: string, ink: string) {
  g.fillStyle = skin
  g.fillRect(0, 0, W, H)
  g.strokeStyle = ink
  g.fillStyle = ink
  g.lineCap = 'round'
  // The sphere's front is at u = 0.25; one pixel is the same angle across as down at its equator.
  const px = W / 360
  const front = W * 0.25
  for (const s of [-1, 1]) {
    const ex = front + s * 24 * px
    const ey = H * 0.44
    const d = 10 * px
    g.lineWidth = 6.5 * px
    g.beginPath()
    g.moveTo(ex - d, ey - d)
    g.lineTo(ex + d, ey + d)
    g.moveTo(ex + d, ey - d)
    g.lineTo(ex - d, ey + d)
    g.stroke()
    for (const [kx, ky] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) {
      g.beginPath()
      g.arc(ex + kx * d, ey + ky * d, 4.2 * px, 0, TAU)
      g.fill()
    }
  }
  g.lineWidth = 3 * px
  g.beginPath()
  g.moveTo(front - 20 * px, H * 0.62)
  g.bezierCurveTo(front - 8 * px, H * 0.67, front + 8 * px, H * 0.67, front + 20 * px, H * 0.62)
  g.stroke()
}
