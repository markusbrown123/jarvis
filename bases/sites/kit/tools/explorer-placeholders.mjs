// Placeholder images for the property explorer, drawn from the property file alone.
// No keys, no network: the hero, one isometric cutaway per plate and one view per room, in
// the client's own palette, so the explorer works end to end until the real renders arrive.
import { mkdirSync, writeFileSync, existsSync, openSync, readSync, closeSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isoFit, CANVAS, WALL, CUT } from '../public/explorer/iso.mjs'
import { slotList, withDefaults } from '../public/explorer/model.mjs'

const MARK = 'explorer-placeholder'

const rgb = (h) => {
  const s = h.replace('#', '')
  const f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.slice(0, 6)
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16))
}
const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => {
  const A = rgb(a)
  const B = rgb(b)
  return hex(A.map((v, i) => v + (B[i] - v) * t))
}
const lighten = (c, t) => mix(c, '#ffffff', t)
const darken = (c, t) => mix(c, '#000000', t)
const n1 = (v) => +v.toFixed(1)

function rng(seed) {
  let a = [...String(seed)].reduce((h, ch) => (Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0), 2166136261)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function palette(p) {
  const t = withDefaults(p).theme
  const ph = t.placeholder
  const bg = t.palette.bg
  const accent = t.palette.accent
  return {
    bg,
    surface: t.palette.surface,
    accent,
    skyTop: ph.sky[0],
    skyLow: ph.sky[1],
    glass: ph.glass,
    glow: ph.glow,
    oak: mix('#b98b5e', accent, 0.12),
    oakDark: mix('#8e6840', accent, 0.1),
    linen: '#efe8dc',
    plaster: '#e9e2d6',
    stone: '#c9c4ba',
    charcoal: '#2c3238',
    tint: mix('#c9b9a3', accent, 0.35),
  }
}

const svg = (slot, w, h, body, defs = '') =>
  `<!-- ${MARK} slot=${slot} : drawn by tools/explorer.mjs placeholders. Replace with a render. -->\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * (w === 1600 ? 1.5 : 1)}" height="${h * (w === 1600 ? 1.5 : 1)}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>\n`

// ---------------------------------------------------------------- hero

export function heroSvg(raw) {
  const p = withDefaults(raw)
  const c = palette(raw)
  const W = 1600
  const H = 900
  const r = rng(`hero:${p.property.id}`)
  const t = p.hero.tower
  const L = t.x[0] * W
  const R = t.x[1] * W
  const T = t.y[0] * H
  const B = t.y[1] * H
  const n = p.floors.length
  const lvlH = (B - T) / n
  let sceneBody = ''

  const far = []
  for (let x = -20; x < W; ) {
    const w = 30 + r() * 70
    const h = 70 + r() * 190
    far.push(`<rect x="${n1(x)}" y="${n1(B - h)}" width="${n1(w)}" height="${n1(h + 4)}"/>`)
    x += w + r() * 14
  }
  sceneBody += `<g fill="${mix(c.skyLow, c.bg, 0.62)}" opacity=".92">${far.join('')}</g>`

  const near = []
  const dots = []
  for (let x = -30; x < W; ) {
    const w = 50 + r() * 90
    const h = 50 + r() * 150
    if (x + w > L - 60 && x < R + 60) {
      x += w + 6
      continue
    }
    near.push(`<rect x="${n1(x)}" y="${n1(B - h)}" width="${n1(w)}" height="${n1(h + 4)}"/>`)
    for (let k = 0; k < w * h * 0.0016; k++) dots.push(`<rect x="${n1(x + 4 + r() * (w - 8))}" y="${n1(B - h + 6 + r() * (h - 14))}" width="3" height="4"/>`)
    x += w + r() * 10
  }
  sceneBody += `<g fill="${mix(c.bg, '#000', 0.25)}">${near.join('')}</g><g fill="${c.glow}" opacity=".55">${dots.join('')}</g>`

  // the tower: glass, slabs, mullions, lit windows, crown, podium
  const cols = p.theme.placeholder.cols ?? 9
  const cw = (R - L) / cols
  let tower = `<rect x="${n1(L)}" y="${n1(T)}" width="${n1(R - L)}" height="${n1(B - T)}" fill="url(#glass)"/>`
  let lit = ''
  let slabs = ''
  for (let i = 0; i < n; i++) {
    const y = B - (i + 1) * lvlH
    slabs += `M${n1(L)} ${n1(y)}H${n1(R)}`
    for (let j = 0; j < cols; j++) if (r() < (i < 3 ? 0.8 : 0.3)) lit += `<rect x="${n1(L + j * cw + 2)}" y="${n1(y + lvlH * 0.2)}" width="${n1(cw - 4)}" height="${n1(lvlH * 0.62)}"/>`
  }
  let mull = ''
  for (let j = 1; j < cols; j++) mull += `M${n1(L + j * cw)} ${n1(T)}V${n1(B)}`
  tower += `<path d="${slabs}" stroke="#fff" stroke-opacity=".13" stroke-width="1.2" fill="none"/><path d="${mull}" stroke="#fff" stroke-opacity=".08" stroke-width="1" fill="none"/>`
  tower += `<g fill="${c.glow}" opacity=".82" filter="url(#soft)">${lit}</g><g fill="${lighten(c.glow, 0.35)}" opacity=".9">${lit}</g>`
  tower += `<rect x="${n1(L)}" y="${n1(T)}" width="${n1((R - L) * 0.1)}" height="${n1(B - T)}" fill="#fff" opacity=".1"/>`
  tower += `<rect x="${n1(L + (R - L) * 0.82)}" y="${n1(T)}" width="${n1((R - L) * 0.18)}" height="${n1(B - T)}" fill="#000" opacity=".2"/>`
  const mid = (L + R) / 2
  if (p.theme.placeholder.crown === 'setback') {
    const steps = [[0.1, 2.4], [0.22, 1.8]]
    let y0 = T
    for (const [inset, hh] of steps) {
      const x0 = L + (R - L) * inset
      const w = (R - L) * (1 - 2 * inset)
      y0 -= lvlH * hh
      tower += `<rect x="${n1(x0)}" y="${n1(y0)}" width="${n1(w)}" height="${n1(lvlH * hh + 1)}" fill="url(#glass)"/><rect x="${n1(x0)}" y="${n1(y0)}" width="${n1(w)}" height="${n1(lvlH * hh + 1)}" fill="${c.glow}" opacity=".2"/><rect x="${n1(x0 - 2)}" y="${n1(y0 - 3)}" width="${n1(w + 4)}" height="4" fill="${lighten(c.skyLow, 0.5)}" opacity=".8"/>`
      tower += `<rect x="${n1(x0 + w * 0.08)}" y="${n1(y0 + lvlH * 0.3)}" width="${n1(w * 0.84)}" height="${n1(lvlH * 0.5)}" fill="${lighten(c.glow, 0.35)}" opacity=".85"/>`
    }
    tower += `<path d="M${n1(mid)} ${n1(y0 - 3)}V${n1(y0 - 40)}" stroke="#fff" stroke-opacity=".5" stroke-width="1.6"/>`
  } else {
    tower += `<rect x="${n1(L + 7)}" y="${n1(T - lvlH * 1.5)}" width="${n1(R - L - 14)}" height="${n1(lvlH * 1.5)}" fill="url(#glass)"/><rect x="${n1(L + 7)}" y="${n1(T - lvlH * 1.5)}" width="${n1(R - L - 14)}" height="${n1(lvlH * 1.5)}" fill="${c.glow}" opacity=".16"/>`
    tower += `<path d="M${n1(mid)} ${n1(T - lvlH * 1.5)}V${n1(T - lvlH * 1.5 - 46)}" stroke="#fff" stroke-opacity=".55" stroke-width="2"/><circle cx="${n1(mid)}" cy="${n1(T - lvlH * 1.5 - 48)}" r="3" fill="#ff7a6a"/>`
  }
  tower += `<rect x="${n1(L - 56)}" y="${n1(B - lvlH * 2.2)}" width="${n1(R - L + 112)}" height="${n1(lvlH * 2.2)}" fill="${darken(c.glass, 0.7)}"/><rect x="${n1(L - 56)}" y="${n1(B - lvlH * 1.4)}" width="${n1(R - L + 112)}" height="${n1(lvlH * 0.9)}" fill="${c.glow}" opacity=".85"/><rect x="${n1(L - 74)}" y="${n1(B - lvlH * 2.4)}" width="${n1(R - L + 148)}" height="5" fill="${lighten(c.skyLow, 0.5)}" opacity=".7"/>`
  sceneBody += `<g>${tower}</g>`

  const sceneId = 'scene'
  const stars = Array.from({ length: 70 }, () => `<circle cx="${n1(r() * W)}" cy="${n1(r() * B * 0.55)}" r="${n1(0.5 + r() * 1.2)}" opacity="${n1(0.25 + r() * 0.5)}"/>`).join('')
  const clouds = Array.from({ length: 6 }, () => `<ellipse cx="${n1(r() * W)}" cy="${n1(B * (0.2 + r() * 0.45))}" rx="${n1(140 + r() * 260)}" ry="${n1(10 + r() * 22)}"/>`).join('')
  const ripples = Array.from({ length: 70 }, () => {
    const y = B + 8 + r() * (H - B - 10)
    const x = r() * W
    return `<path d="M${n1(x)} ${n1(y)}h${n1(20 + r() * 110)}" stroke-width="${n1(1 + (y - B) / 70)}" opacity="${n1(0.05 + r() * 0.1)}"/>`
  }).join('')

  const defs = `
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.skyTop}"/><stop offset=".55" stop-color="${mix(c.skyTop, c.skyLow, 0.45)}"/><stop offset="1" stop-color="${c.skyLow}"/></linearGradient>
<linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c.skyLow, c.bg, 0.55)}"/><stop offset="1" stop-color="${darken(c.skyTop, 0.25)}"/></linearGradient>
<linearGradient id="glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c.glass, c.skyTop, 0.55)}"/><stop offset=".65" stop-color="${mix(c.glass, c.skyTop, 0.8)}"/><stop offset="1" stop-color="${mix(c.glass, c.skyLow, 0.45)}"/></linearGradient>
<radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${lighten(c.skyLow, 0.35)}" stop-opacity=".95"/><stop offset="1" stop-color="${c.skyLow}" stop-opacity="0"/></radialGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="reflect" maskUnits="userSpaceOnUse" x="0" y="${n1(B)}" width="${W}" height="${H - B}"><rect x="0" y="${n1(B)}" width="${W}" height="${H - B}" fill="url(#fade)"/></mask>
<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.skyLow}" stop-opacity="0"/><stop offset="1" stop-color="${c.skyLow}" stop-opacity=".45"/></linearGradient>
<radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
<filter id="blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>`

  const body = `
<rect width="${W}" height="${n1(B)}" fill="url(#sky)"/>
<g fill="#fff">${stars}</g>
<ellipse cx="${W * 0.27}" cy="${n1(B - 30)}" rx="520" ry="260" fill="url(#sun)"/>
<g fill="${lighten(c.skyLow, 0.2)}" opacity=".16" filter="url(#blur)">${clouds}</g>
<g id="${sceneId}">${sceneBody}</g>
<rect y="${n1(B - 160)}" width="${W}" height="160" fill="url(#haze)"/>
<rect y="${n1(B)}" width="${W}" height="${n1(H - B)}" fill="url(#water)"/>
<g mask="url(#reflect)"><g transform="translate(0 ${n1(B * 2)}) scale(1 -1)" filter="url(#soft)"><use href="#${sceneId}"/></g></g>
<g stroke="${lighten(c.skyLow, 0.5)}" fill="none">${ripples}</g>
<rect width="${W}" height="${H}" fill="url(#vig)"/>`
  return svg('hero', W, H, body, defs)
}

// ---------------------------------------------------------------- isometric cutaway

const COL = (c) => ({
  floorLiving: c.oak,
  floorBed: mix(c.linen, c.tint, 0.35),
  floorBath: mix(c.stone, '#fff', 0.1),
  floorOther: mix(c.stone, c.oak, 0.12),
  floorKitchen: mix(c.stone, c.oak, 0.3),
  core: mix(c.stone, '#000', 0.22),
  wallTop: '#f4efe6',
  wallL: '#e2dbcd',
  wallR: '#c9c0ae',
})

function furnitureFor(room, c) {
  const [x, y, w, d] = room.abs
  const f = []
  const b = (x0, y0, x1, y1, h, col, top, z0 = 0) => f.push({ x0, y0, x1, y1, z0, z1: z0 + h, col, top })
  const flat = (x0, y0, x1, y1, col, z = 0.04) => f.push({ x0, y0, x1, y1, z0: z, z1: z + 0.02, col, top: col, flat: true })
  const wood = c.oakDark
  const tint = c.tint
  if (room.kind === 'living') {
    const sw = Math.min(9, w * 0.45)
    const sx = x + w * 0.22
    flat(sx - 1.5, y + 4, sx + sw + 1.5, y + 12.5, mix(tint, c.accent, 0.25))
    b(sx, y + 1, sx + sw, y + 1.9, 2.6, c.linen, lighten(c.linen, 0.2))
    b(sx, y + 1.9, sx + sw, y + 4.4, 1.4, c.linen, lighten(c.linen, 0.25))
    b(sx, y + 1.9, sx + 0.8, y + 4.4, 2.1, c.linen, lighten(c.linen, 0.25))
    b(sx + sw - 0.8, y + 1.9, sx + sw, y + 4.4, 2.1, c.linen, lighten(c.linen, 0.25))
    b(sx + 1.1, y + 2.1, sx + 2.6, y + 3.2, 2.3, c.accent, lighten(c.accent, 0.15))
    b(sx + sw * 0.28, y + 6.2, sx + sw * 0.78, y + 8.8, 1, wood, mix(wood, '#fff', 0.2))
    b(sx + sw + 2, y + 5.5, sx + sw + 4.4, y + 7.9, 2.2, c.charcoal, mix(c.charcoal, '#fff', 0.15))
    const dx = x + w * 0.5
    const dy = y + d * 0.58
    b(dx, dy, dx + 7, dy + 3.4, 2.4, wood, mix(wood, '#fff', 0.3))
    for (const off of [0.6, 2.8, 5]) {
      b(dx + off, dy - 1.8, dx + off + 1.4, dy - 0.4, 1.5, c.charcoal, mix(c.charcoal, '#fff', 0.2))
      b(dx + off, dy + 3.8, dx + off + 1.4, dy + 5.2, 1.5, c.charcoal, mix(c.charcoal, '#fff', 0.2))
    }
    b(x + 0.6, y + d * 0.42, x + 2.9, y + d - 0.6, 3, '#d8d2c6', c.stone)
    b(x + 0.6, y + d * 0.42, x + 1.4, y + d - 0.6, 6, '#ece6da', '#f4efe6')
    const iy = y + d * 0.5
    b(x + 5.2, iy, x + 8.6, iy + Math.min(8, d * 0.34), 3.1, '#e6e0d4', '#faf7f0')
    for (let i = 0; i < 3; i++) b(x + 9.2, iy + 1 + i * 2.3, x + 10.2, iy + 2 + i * 2.3, 2.1, c.charcoal, mix(c.charcoal, '#fff', 0.2))
  } else if (room.kind === 'bed') {
    const bw = Math.min(6.4, w - 5)
    const bx = x + w / 2 - bw / 2
    flat(bx - 1.3, y + 3.5, bx + bw + 1.3, y + 11, mix(tint, c.accent, 0.2))
    b(bx - 0.2, y + 0.7, bx + bw + 0.2, y + 1.4, 3.2, wood, mix(wood, '#fff', 0.25))
    b(bx, y + 1.4, bx + bw, y + 8.6, 1.6, c.linen, '#fbf8f2')
    b(bx + 0.4, y + 1.6, bx + bw / 2 - 0.2, y + 2.9, 2.1, '#fff', '#fff')
    b(bx + bw / 2 + 0.2, y + 1.6, bx + bw - 0.4, y + 2.9, 2.1, '#fff', '#fff')
    b(bx, y + 4.8, bx + bw, y + 8.6, 1.9, mix(c.accent, c.linen, 0.45), mix(c.accent, c.linen, 0.3))
    b(bx - 2.2, y + 0.9, bx - 0.5, y + 2.6, 1.8, wood, mix(wood, '#fff', 0.3))
    b(bx + bw + 0.5, y + 0.9, bx + bw + 2.2, y + 2.6, 1.8, wood, mix(wood, '#fff', 0.3))
    b(bx - 1.8, y + 1.2, bx - 0.9, y + 2.1, 3, c.glow, lighten(c.glow, 0.5), 1.8)
    b(bx + bw + 0.9, y + 1.2, bx + bw + 1.8, y + 2.1, 3, c.glow, lighten(c.glow, 0.5), 1.8)
    if (d >= 14) b(x + 0.5, y + d * 0.45, x + 2.4, y + d - 0.5, 5.5, '#ddd5c6', '#efe9dd')
  } else if (room.kind === 'bath') {
    const vw = Math.min(6.5, w - 1.2)
    b(x + 0.6, y + 0.7, x + 0.6 + vw, y + 2.7, 3, '#e6e0d4', '#faf7f0')
    b(x + 0.6, y + 0.55, x + 0.6 + vw, y + 0.75, 5.6, lighten(c.glass, 0.5), lighten(c.glass, 0.7), 0.4)
    if (w * d >= 90) b(x + w - 3.2, y + 2.5, x + w - 0.5, y + 7.5, 1.8, '#fbf8f2', '#ffffff')
    flat(x + 0.6, y + d - 4.2, x + 4, y + d - 0.6, mix(c.stone, '#000', 0.12), 0.12)
    b(x + 0.55, y + d - 4.2, x + 0.7, y + d - 0.6, 6.2, lighten(c.glass, 0.6), lighten(c.glass, 0.8))
    b(x + 0.55, y + d - 0.75, x + 4, y + d - 0.6, 6.2, lighten(c.glass, 0.6), lighten(c.glass, 0.8))
    b(x + w - 2.6, y + d - 2.4, x + w - 0.6, y + d - 0.6, 1.5, '#fbf8f2', '#ffffff')
  } else if (room.kind === 'kitchen') {
    b(x + 0.5, y + 0.5, x + w - 0.5, y + 2.7, 3, '#e7e0d2', '#faf7f0')
    b(x + 0.5, y + 0.5, x + 3, y + 2.7, 7, '#d3cabb', '#e6dfd1')
    b(x + w - 3, y + 0.5, x + w - 0.5, y + 2.7, 7, '#d3cabb', '#e6dfd1')
    b(x + w * 0.4, y + 0.55, x + w * 0.4 + 3, y + 2.6, 3.1, c.charcoal, mix(c.charcoal, '#fff', 0.2))
    const ix0 = x + w * 0.22
    const iy0 = y + d * 0.34
    b(ix0, iy0, x + w * 0.8, iy0 + 4, 3.1, '#ece6da', '#ffffff')
    for (let i = 0; i < 4; i++) b(ix0 + 1 + i * ((x + w * 0.8 - ix0 - 3) / 3), iy0 + 4.7, ix0 + 2.3 + i * ((x + w * 0.8 - ix0 - 3) / 3), iy0 + 6, 2.2, c.charcoal, mix(c.charcoal, '#fff', 0.2))
    if (d >= 18) {
      const tx = x + w * 0.2
      const ty = y + d * 0.72
      b(tx, ty, tx + 9, ty + 3.6, 2.4, wood, mix(wood, '#fff', 0.3))
      for (let i = 0; i < 4; i++) {
        b(tx + 0.8 + i * 2, ty - 1.7, tx + 2 + i * 2, ty - 0.4, 1.5, c.charcoal, mix(c.charcoal, '#fff', 0.2))
        b(tx + 0.8 + i * 2, ty + 4, tx + 2 + i * 2, ty + 5.3, 1.5, c.charcoal, mix(c.charcoal, '#fff', 0.2))
      }
    }
  } else if (room.kind === 'laundry') {
    b(x + 0.6, y + 0.8, x + 3.1, y + 3.3, 3, '#e6e0d4', '#faf7f0')
    if (w >= 6) b(x + 3.5, y + 0.8, x + 6, y + 3.3, 3, '#e6e0d4', '#faf7f0')
  }
  return f
}

export function plateSvg(raw, plateKey) {
  const p = withDefaults(raw)
  const c = palette(raw)
  const col = COL(c)
  const plate = p.plates[plateKey]
  const [PW, PD] = plate.footprint
  const { project, k } = isoFit(plate.footprint)
  const P = (x, y, z = 0) => project(x, y, z).map(n1).join(',')
  const poly = (pts, fill, extra = '') => `<polygon points="${pts.map((q) => P(...q)).join(' ')}" fill="${fill}" ${extra}/>`
  const items = []
  const pushBox = (b) => {
    const { x0, y0, x1, y1, z0 = 0, z1, col: cc, top, flat } = b
    const long = Math.max(x1 - x0, y1 - y0)
    if (long > 4.5 && !flat) {
      const alongX = x1 - x0 >= y1 - y0
      const parts = Math.ceil(long / 3.5)
      for (let i = 0; i < parts; i++) {
        const a = i / parts
        const bb = (i + 1) / parts
        pushBox({ ...b, ...(alongX ? { x0: x0 + (x1 - x0) * a, x1: x0 + (x1 - x0) * bb } : { y0: y0 + (y1 - y0) * a, y1: y0 + (y1 - y0) * bb }) })
      }
      return
    }
    const sk = (x0 + x1 + y0 + y1) / 2 + z0 * 0.01
    const stroke = `stroke="${darken(cc, 0.2)}" stroke-opacity=".35" stroke-width=".6" stroke-linejoin="round"`
    const tp = top ?? lighten(cc, 0.2)
    let s = ''
    if (!flat) {
      s += poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], darken(cc, 0.05), stroke)
      s += poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], darken(cc, 0.22), stroke)
    }
    s += poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], tp, flat ? '' : stroke)
    items.push({ key: sk, svg: s })
  }

  let floor = ''
  const slabH = 1.4
  floor += `<polygon points="${[[2, 2, -slabH], [PW + 5, 2, -slabH], [PW + 5, PD + 5, -slabH], [2, PD + 5, -slabH]].map((q) => P(...q)).join(' ')}" fill="#000" opacity=".55" filter="url(#shadow)" transform="translate(${n1(k * 1.5)} ${n1(k * 2.5)})"/>`
  floor += poly([[0, PD, -slabH], [PW, PD, -slabH], [PW, PD, 0], [0, PD, 0]], mix(c.stone, '#000', 0.12))
  floor += poly([[PW, 0, -slabH], [PW, PD, -slabH], [PW, PD, 0], [PW, 0, 0]], mix(c.stone, '#000', 0.34))
  floor += poly([[0, 0, 0], [PW, 0, 0], [PW, PD, 0], [0, PD, 0]], col.core)

  const wallSegs = new Map()
  const addEdge = (ax, ay, bx, by, owner) => {
    const horiz = ay === by
    const len = Math.abs(horiz ? bx - ax : by - ay)
    const pieces = Math.max(1, Math.round(len / 3))
    for (let i = 0; i < pieces; i++) {
      const t0 = i / pieces
      const t1 = (i + 1) / pieces
      const s = horiz ? [ax + (bx - ax) * t0, ay, ax + (bx - ax) * t1, by] : [ax, ay + (by - ay) * t0, bx, ay + (by - ay) * t1]
      const key = s.map((v) => v.toFixed(1)).join(',')
      if (!wallSegs.has(key)) wallSegs.set(key, { s, horiz, owners: new Set() })
      wallSegs.get(key).owners.add(owner)
    }
  }

  const slots = Object.entries(plate.slots)
  const roomsAll = []
  for (const [sk, slot] of slots) {
    const type = p.types[slot.type]
    const [ox, oy] = slot.origin
    for (const r of type.rooms) {
      const [rx, ry, rw, rd] = r.rect
      const abs = [ox + rx, oy + ry, rw, rd]
      roomsAll.push({ ...r, abs, slot: sk })
    }
  }

  for (const r of roomsAll) {
    const [x, y, w, d] = r.abs
    const fc = { living: col.floorLiving, bed: col.floorBed, bath: col.floorBath, kitchen: col.floorKitchen }[r.kind] ?? col.floorOther
    floor += poly([[x, y, 0.02], [x + w, y, 0.02], [x + w, y + d, 0.02], [x, y + d, 0.02]], fc)
    let lines = ''
    if (r.kind === 'living' || r.kind === 'bed') for (let yy = y + 2; yy < y + d; yy += 2) lines += `M${P(x, yy, 0.03)}L${P(x + w, yy, 0.03)}`
    if (r.kind === 'bath') {
      for (let yy = y + 2; yy < y + d; yy += 2) lines += `M${P(x, yy, 0.03)}L${P(x + w, yy, 0.03)}`
      for (let xx = x + 2; xx < x + w; xx += 2) lines += `M${P(xx, y, 0.03)}L${P(xx, y + d, 0.03)}`
    }
    if (lines) floor += `<path d="${lines}" stroke="#000" stroke-opacity=".07" stroke-width=".8" fill="none"/>`
    addEdge(x, y, x + w, y, r.id)
    addEdge(x, y + d, x + w, y + d, r.id)
    addEdge(x, y, x, y + d, r.id)
    addEdge(x + w, y, x + w, y + d, r.id)
  }
  for (const [sk, slot] of slots) {
    const [fw, fd] = p.types[slot.type].footprint
    const [ox, oy] = slot.origin
    addEdge(ox, oy, ox + fw, oy, `u${sk}`)
    addEdge(ox, oy + fd, ox + fw, oy + fd, `u${sk}`)
    addEdge(ox, oy, ox, oy + fd, `u${sk}`)
    addEdge(ox + fw, oy, ox + fw, oy + fd, `u${sk}`)
  }
  const doors = []
  for (const r of roomsAll) {
    const [x, y, w, d] = r.abs
    const cands = [
      { horiz: true, at: y + d, lo: x + w / 2 - 1.5, hi: x + w / 2 + 1.5 },
      { horiz: false, at: x + w, lo: y + d / 2 - 1.5, hi: y + d / 2 + 1.5 },
      { horiz: false, at: x, lo: y + d / 2 - 1.5, hi: y + d / 2 + 1.5 },
      { horiz: true, at: y, lo: x + w / 2 - 1.5, hi: x + w / 2 + 1.5 },
    ]
    const pick = cands.find((q) => !(q.horiz ? q.at === 0 || q.at === PD : q.at === 0 || q.at === PW))
    if (pick) doors.push(pick)
  }

  const wallCol = { top: col.wallTop, l: col.wallL, r: col.wallR }
  for (const { s, horiz, owners } of wallSegs.values()) {
    const [ax, ay, bx, by] = s
    const mid = horiz ? (ax + bx) / 2 : (ay + by) / 2
    if (doors.some((q) => q.horiz === horiz && q.at === (horiz ? ay : ax) && mid > q.lo && mid < q.hi)) continue
    const farLong = horiz && ay === 0
    const farShort = !horiz && ax === 0
    const h = farLong || farShort ? WALL : CUT
    const t = 0.32
    const x0 = horiz ? ax : ax - t / 2
    const x1 = horiz ? bx : ax + t / 2
    const y0 = horiz ? ay - t / 2 : ay
    const y1 = horiz ? ay + t / 2 : by
    const kind = [...owners].map((o) => roomsAll.find((r) => r.id === o)?.kind)
    const glazed = (farLong || farShort) && !kind.every((kd) => kd === 'bath' || kd === 'laundry' || kd === 'other')
    const wb = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), z1: h, col: wallCol.l, top: wallCol.top }
    const sk = (wb.x0 + wb.x1 + wb.y0 + wb.y1) / 2
    let sv = ''
    sv += poly([[wb.x0, wb.y1, 0], [wb.x1, wb.y1, 0], [wb.x1, wb.y1, h], [wb.x0, wb.y1, h]], wallCol.l)
    sv += poly([[wb.x1, wb.y0, 0], [wb.x1, wb.y1, 0], [wb.x1, wb.y1, h], [wb.x1, wb.y0, h]], wallCol.r)
    sv += poly([[wb.x0, wb.y0, h], [wb.x1, wb.y0, h], [wb.x1, wb.y1, h], [wb.x0, wb.y1, h]], wallCol.top)
    if (glazed && farLong) sv += poly([[wb.x0 + 0.25, wb.y1, 1.2], [wb.x1 - 0.25, wb.y1, 1.2], [wb.x1 - 0.25, wb.y1, h - 0.7], [wb.x0 + 0.25, wb.y1, h - 0.7]], 'url(#pane)', 'opacity=".95"')
    if (glazed && farShort) sv += poly([[wb.x1, wb.y0 + 0.25, 1.2], [wb.x1, wb.y1 - 0.25, 1.2], [wb.x1, wb.y1 - 0.25, h - 0.7], [wb.x1, wb.y0 + 0.25, h - 0.7]], 'url(#pane2)', 'opacity=".95"')
    items.push({ key: sk + (h > CUT ? -0.2 : 0.2), svg: sv })
  }

  for (const r of roomsAll) for (const fb of furnitureFor(r, c)) pushBox(fb)
  items.sort((a, b) => a.key - b.key)

  const defs = `
<linearGradient id="pane" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c.skyTop, c.glass, 0.35)}"/><stop offset="1" stop-color="${mix(c.skyLow, c.glass, 0.25)}"/></linearGradient>
<linearGradient id="pane2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c.skyTop, c.glass, 0.5)}"/><stop offset="1" stop-color="${mix(c.skyLow, c.glass, 0.5)}"/></linearGradient>
<filter id="shadow" x="-10%" y="-10%" width="120%" height="140%"><feGaussianBlur stdDeviation="${n1(k * 2.2)}"/></filter>`
  const body = `<g>${floor}</g><g>${items.map((i) => i.svg).join('')}</g>`
  return svg(`plate-${plateKey}`, CANVAS.w, CANVAS.h, body, defs)
}

// ---------------------------------------------------------------- room views (one-point perspective)

const W = 1600
const H = 1000
const BX0 = 360
const BX1 = 1240
const BY0 = 190
const BY1 = 700
const fS = (s) => (800 - 360 * s) / 800
const px = (u, s) => W / 2 + u * (800 - 360 * s)
const py = (s) => H - s * 300
const poly2 = (pts, fill, extra = '') => `<polygon points="${pts.map((q) => q.map(n1).join(',')).join(' ')}" fill="${fill}" ${extra}/>`

function pbox(u0, u1, s0, s1, h, col, top, z = 0) {
  const f0 = fS(s0)
  const f1 = fS(s1)
  const yb0 = py(s0) - z * f0
  const yb1 = py(s1) - z * f1
  const hf0 = h * f0
  const hf1 = h * f1
  const ft = top ?? lighten(col, 0.2)
  let s = ''
  if (u1 <= 0) s += poly2([[px(u1, s0), yb0], [px(u1, s1), yb1], [px(u1, s1), yb1 - hf1], [px(u1, s0), yb0 - hf0]], darken(col, 0.22))
  if (u0 >= 0) s += poly2([[px(u0, s0), yb0], [px(u0, s1), yb1], [px(u0, s1), yb1 - hf1], [px(u0, s0), yb0 - hf0]], darken(col, 0.22))
  s += poly2([[px(u0, s0), yb0 - hf0], [px(u1, s0), yb0 - hf0], [px(u1, s1), yb1 - hf1], [px(u0, s1), yb1 - hf1]], ft)
  s += poly2([[px(u0, s0), yb0], [px(u1, s0), yb0], [px(u1, s0), yb0 - hf0], [px(u0, s0), yb0 - hf0]], col)
  return { s: s0, svg: s }
}
const pflat = (u0, u1, s0, s1, col, op = 1) => ({ s: -1, svg: poly2([[px(u0, s0), py(s0)], [px(u1, s0), py(s0)], [px(u1, s1), py(s1)], [px(u0, s1), py(s1)]], col, `opacity="${op}"`) })

/** A quad on a side wall: depth t (0 front, 1 back) and height z (0 floor, 1 ceiling). */
function wallQuad(side, t0, t1, z0, z1, fill, extra = '') {
  const X = (t) => (side === 'L' ? 360 * t : W - 360 * t)
  const top = (t) => BY0 * t
  const bot = (t) => H - 300 * t
  const Y = (t, z) => bot(t) - z * (bot(t) - top(t))
  return poly2([[X(t0), Y(t0, z0)], [X(t1), Y(t1, z0)], [X(t1), Y(t1, z1)], [X(t0), Y(t0, z1)]], fill, extra)
}

function viewPane(x0, y0, x1, y1, c, id, mullions = 3) {
  const r = rng(`pane:${id}`)
  let s = `<clipPath id="pc${id}"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/></clipPath><g clip-path="url(#pc${id})">`
  s += `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="url(#view)"/>`
  const hz = y0 + (y1 - y0) * 0.66
  let sky = ''
  for (let x = x0 - 10; x < x1; ) {
    const w = 18 + r() * 40
    const h = 12 + r() * 60
    sky += `<rect x="${n1(x)}" y="${n1(hz - h)}" width="${n1(w)}" height="${n1(h)}"/>`
    x += w + r() * 6
  }
  s += `<g fill="${mix(c.skyLow, c.bg, 0.6)}" opacity=".85">${sky}</g><rect x="${x0}" y="${n1(hz)}" width="${x1 - x0}" height="${n1(y1 - hz)}" fill="url(#sea)"/>`
  s += `<ellipse cx="${n1(x0 + (x1 - x0) * 0.3)}" cy="${n1(hz)}" rx="${n1((x1 - x0) * 0.22)}" ry="26" fill="${c.skyLow}" opacity=".5"/></g>`
  for (let i = 1; i <= mullions; i++) s += `<rect x="${n1(x0 + ((x1 - x0) * i) / (mullions + 1) - 3)}" y="${y0}" width="6" height="${y1 - y0}" fill="${darken(c.charcoal, 0.1)}"/>`
  s += `<rect x="${x0 - 5}" y="${y0 - 5}" width="${x1 - x0 + 10}" height="5" fill="${c.charcoal}"/><rect x="${x0 - 5}" y="${y1}" width="${x1 - x0 + 10}" height="5" fill="${c.charcoal}"/>`
  return s
}

export function roomSvg(raw, typeKey, room) {
  const p = withDefaults(raw)
  const c = palette(raw)
  const kind = room.kind
  const wallC = kind === 'bath' ? mix(c.stone, c.accent, 0.12) : c.plaster
  const floorC = kind === 'bath' ? mix(c.stone, '#fff', 0.1) : c.oak
  let s = ''
  s += `<rect width="${W}" height="${H}" fill="${lighten(wallC, 0.2)}"/>`
  s += poly2([[0, 0], [W, 0], [BX1, BY0], [BX0, BY0]], lighten(wallC, 0.28))
  s += poly2([[0, 0], [BX0, BY0], [BX0, BY1], [0, H]], darken(wallC, 0.1))
  s += poly2([[W, 0], [BX1, BY0], [BX1, BY1], [W, H]], darken(wallC, 0.17))
  s += `<rect x="${BX0}" y="${BY0}" width="${BX1 - BX0}" height="${BY1 - BY0}" fill="${wallC}"/>`
  s += poly2([[0, H], [BX0, BY1], [BX1, BY1], [W, H]], floorC)
  let boards = ''
  for (let i = -9; i <= 9; i++) boards += `M${n1(W / 2 + i * 90)} ${BY1}L${n1(W / 2 + i * 190)} ${H}`
  s += `<path d="${boards}" stroke="#000" stroke-opacity=".08" stroke-width="2" fill="none"/>`
  s += `<rect x="0" y="${BY1}" width="${W}" height="${H - BY1}" fill="url(#floorShade)"/>`

  const items = []
  if (kind === 'living') {
    s += viewPane(BX0 + 60, BY0 + 28, BX1 - 60, BY1 - 40, c, 'a', 4)
    for (let i = 0; i < 6; i++) s += `<ellipse cx="${n1(300 + i * 200)}" cy="${n1(BY0 - 0 + 6)}" rx="16" ry="4" fill="${c.glow}" opacity=".85"/>`
    s += wallQuad('R', 0.35, 1, 0.1, 0.58, mix(c.oak, '#fff', 0.1))
    s += wallQuad('R', 0.35, 1, 0.64, 0.95, mix(c.oak, '#fff', 0.18))
    s += wallQuad('R', 0.35, 1, 0.58, 0.64, mix(c.stone, '#fff', 0.2))
    s += wallQuad('L', 0.15, 0.55, 0.12, 0.85, c.charcoal)
    items.push(pflat(-0.62, 0.38, 0.14, 0.52, mix(c.tint, c.accent, 0.28), 0.95))
    items.push(pbox(-0.46, 0.02, 0.36, 0.5, 70, c.linen, lighten(c.linen, 0.2)))
    items.push(pbox(-0.46, 0.02, 0.36, 0.4, 150, c.linen, lighten(c.linen, 0.2)))
    items.push(pbox(-0.46, -0.38, 0.36, 0.5, 100, c.linen, lighten(c.linen, 0.22)))
    items.push(pbox(0.02 - 0.08, 0.02, 0.36, 0.5, 100, c.linen, lighten(c.linen, 0.22)))
    items.push(pbox(-0.32, -0.12, 0.2, 0.28, 52, c.oakDark, mix(c.oakDark, '#fff', 0.25)))
    items.push(pbox(0.14, 0.32, 0.22, 0.32, 105, c.accent, lighten(c.accent, 0.12)))
    items.push(pbox(0.34, 0.86, 0.34, 0.5, 112, '#e8e2d6', '#faf7f0'))
    for (let i = 0; i < 3; i++) items.push(pbox(0.4 + i * 0.14, 0.46 + i * 0.14, 0.26, 0.31, 95, c.charcoal, mix(c.charcoal, '#fff', 0.2)))
    s += `<path d="M${px(0.6, 0.45)} 0V${n1(py(0.45) - 112 * fS(0.45) - 130)}" stroke="${c.charcoal}" stroke-width="3"/><ellipse cx="${n1(px(0.6, 0.45))}" cy="${n1(py(0.45) - 112 * fS(0.45) - 126)}" rx="46" ry="16" fill="${c.glow}" opacity=".9"/>`
  } else if (kind === 'bed') {
    s += viewPane(BX0 + 40, BY0 + 28, BX0 + 400, BY1 - 40, c, 'b', 1)
    s += `<rect x="${BX0 + 470}" y="${BY0 + 40}" width="330" height="260" fill="${darken(wallC, 0.06)}"/><rect x="${BX0 + 490}" y="${BY0 + 60}" width="290" height="220" fill="${mix(c.accent, c.plaster, 0.55)}"/><rect x="${BX0 + 520}" y="${BY0 + 90}" width="230" height="160" fill="${lighten(c.accent, 0.25)}" opacity=".6"/>`
    s += wallQuad('R', 0.3, 1, 0.1, 0.9, mix(c.oak, c.plaster, 0.45))
    s += `<rect x="${BX0 + 400}" y="${BY0}" width="120" height="${BY1 - BY0}" fill="${c.stone}" opacity=".5"/>`
    items.push(pflat(-0.7, 0.7, 0.1, 0.78, mix(c.tint, c.accent, 0.25), 0.95))
    items.push(pbox(-0.3, 0.3, 0.93, 0.96, 230, c.oakDark, mix(c.oakDark, '#fff', 0.2)))
    items.push(pbox(-0.3, 0.3, 0.5, 0.93, 90, c.linen, '#fbf8f2'))
    items.push(pbox(-0.28, -0.03, 0.86, 0.92, 44, '#fff', '#fff', 90))
    items.push(pbox(0.03, 0.28, 0.86, 0.92, 44, '#fff', '#fff', 90))
    items.push(pbox(-0.3, 0.3, 0.5, 0.74, 22, mix(c.accent, c.linen, 0.5), mix(c.accent, c.linen, 0.35), 90))
    items.push(pbox(-0.52, -0.37, 0.88, 0.96, 84, c.oakDark, mix(c.oakDark, '#fff', 0.25)))
    items.push(pbox(0.37, 0.52, 0.88, 0.96, 84, c.oakDark, mix(c.oakDark, '#fff', 0.25)))
    for (const side of [-1, 1]) s += `<circle cx="${n1(px(side * 0.445, 0.92))}" cy="${n1(py(0.92) - 84 * fS(0.92) - 56 * fS(0.92))}" r="${n1(40 * fS(0.92))}" fill="${c.glow}" opacity=".9"/>`
  } else if (kind === 'kitchen') {
    s += viewPane(BX0 + 40, BY0 + 28, BX0 + 340, BY1 - 40, c, 'k', 1)
    s += `<rect x="${BX0 + 400}" y="${BY0}" width="${BX1 - BX0 - 400}" height="${BY1 - BY0}" fill="${mix(c.oak, '#fff', 0.14)}"/><path d="M${BX0 + 480} ${BY0}V${BY1}M${BX0 + 560} ${BY0}V${BY1}M${BX0 + 640} ${BY0}V${BY1}M${BX0 + 720} ${BY0}V${BY1}" stroke="#000" stroke-opacity=".14" stroke-width="3"/><rect x="${BX0 + 400}" y="${BY0 + 260}" width="${BX1 - BX0 - 400}" height="40" fill="${mix(c.stone, '#fff', 0.25)}"/>`
    s += wallQuad('R', 0.3, 1, 0.1, 0.9, mix(c.oak, c.plaster, 0.3))
    items.push(pbox(0.0, 0.92, 0.9, 0.99, 100, '#e7e0d2', '#faf7f0'))
    items.push(pbox(-0.55, 0.3, 0.38, 0.6, 104, '#ece6da', '#ffffff'))
    for (let i = 0; i < 4; i++) items.push(pbox(-0.46 + i * 0.2, -0.36 + i * 0.2, 0.28, 0.34, 72, c.charcoal, mix(c.charcoal, '#fff', 0.2)))
    for (let i = 0; i < 3; i++) s += `<path d="M${n1(px(-0.3 + i * 0.28, 0.5))} 0V${n1(py(0.5) - 104 * fS(0.5) - 150)}" stroke="${c.charcoal}" stroke-width="2"/><ellipse cx="${n1(px(-0.3 + i * 0.28, 0.5))}" cy="${n1(py(0.5) - 104 * fS(0.5) - 146)}" rx="30" ry="11" fill="${c.glow}" opacity=".92"/>`
  } else {
    s += `<rect x="${BX0 + 120}" y="${BY0 + 60}" width="300" height="300" fill="${lighten(c.glass, 0.55)}"/><rect x="${BX0 + 130}" y="${BY0 + 70}" width="280" height="280" fill="${lighten(c.glass, 0.75)}"/><path d="M${BX0 + 130} ${BY0 + 130}H${BX0 + 410}M${BX0 + 130} ${BY0 + 210}H${BX0 + 410}" stroke="#fff" stroke-opacity=".5" stroke-width="4"/>`
    s += viewPane(BX0 + 520, BY0 + 40, BX1 - 40, BY0 + 180, c, 'c', 2)
    let tiles = ''
    for (let i = 1; i < 12; i++) tiles += `M${BX0 + i * 73} ${BY0}V${BY1}`
    for (let j = 1; j < 8; j++) tiles += `M${BX0} ${BY0 + j * 64}H${BX1}`
    s += `<path d="${tiles}" stroke="#000" stroke-opacity=".06" stroke-width="2" fill="none"/>`
    s += wallQuad('R', 0.3, 1, 0.1, 0.9, mix(c.stone, '#000', 0.08))
    s += wallQuad('L', 0.2, 0.9, 0.05, 0.92, lighten(c.glass, 0.7), 'opacity=".5"')
    s += `<rect x="${BX0 + 520}" y="${BY0 + 215}" width="300" height="170" fill="${lighten(c.glass, 0.6)}"/><rect x="${BX0 + 530}" y="${BY0 + 225}" width="280" height="150" fill="${lighten(c.glass, 0.82)}"/><path d="M${BX0 + 560} ${BY0 + 360}L${BX0 + 700} ${BY0 + 235}" stroke="#fff" stroke-opacity=".5" stroke-width="10"/>`
    items.push(pbox(0.06, 0.9, 0.82, 0.99, 120, '#efe9dd', '#faf7f0'))
    items.push(pbox(0.22, 0.34, 0.83, 0.9, 14, '#d9d3c7', '#cfc9be', 120))
    items.push(pbox(0.58, 0.7, 0.83, 0.9, 14, '#d9d3c7', '#cfc9be', 120))
    items.push(pbox(-0.64, -0.08, 0.28, 0.68, 84, '#fbf8f2', '#ffffff'))
    items.push(pbox(-0.58, -0.14, 0.32, 0.64, 6, '#cbc5b9', '#d9d3c7', 84))
    items.push(pbox(-0.12, -0.1, 0.66, 0.68, 200, c.accent, lighten(c.accent, 0.1), 84))
    for (let i = 0; i < 4; i++) s += `<ellipse cx="${n1(420 + i * 250)}" cy="${n1(BY0 - 70 + 8)}" rx="16" ry="4" fill="${c.glow}" opacity=".85"/>`
  }
  items.sort((a, b) => a.s - b.s).forEach((i) => (s += i.svg))
  const defs = `
<linearGradient id="view" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c.skyTop, c.skyLow, 0.1)}"/><stop offset=".66" stop-color="${mix(c.skyTop, c.skyLow, 0.85)}"/></linearGradient>
<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c.skyLow, c.bg, 0.5)}"/><stop offset="1" stop-color="${darken(c.skyTop, 0.2)}"/></linearGradient>
<linearGradient id="floorShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".2"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
<radialGradient id="vig" cx=".5" cy=".5" r=".78"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient>`
  s += `<rect width="${W}" height="${H}" fill="url(#vig)"/>`
  return svg(`${typeKey}-${room.id}`, W, H, s, defs)
}

// ---------------------------------------------------------------- the pipeline

/** What is on disk for a slot: 'missing', 'placeholder' (our drawing) or 'real'. */
export function slotState(root, slot) {
  const file = join(root, slot.path)
  if (!existsSync(file)) return 'missing'
  if (!slot.path.endsWith('.svg')) return 'real'
  const fd = openSync(file, 'r')
  const buf = Buffer.alloc(80)
  readSync(fd, buf, 0, 80, 0)
  closeSync(fd)
  return buf.toString().includes(MARK) ? 'placeholder' : 'real'
}

/**
 * Write a placeholder for every slot whose file is missing and whose path ends in .svg.
 * A slot that already has a file is never touched unless `force` and it is still ours.
 */
export function generate(raw, root, { force = false } = {}) {
  const out = []
  for (const slot of slotList(raw)) {
    const state = slotState(root, slot)
    if (!slot.path.endsWith('.svg')) {
      out.push({ ...slot, state, action: state === 'missing' ? 'needs a render (path is not .svg, no placeholder written)' : 'kept' })
      continue
    }
    if (state === 'real' || (state === 'placeholder' && !force)) {
      out.push({ ...slot, state, action: 'kept' })
      continue
    }
    const svgText = slot.kind === 'hero' ? heroSvg(raw) : slot.kind === 'cutaway' ? plateSvg(raw, slot.plate) : roomSvg(raw, slot.type, slot.room)
    const file = join(root, slot.path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, svgText)
    out.push({ ...slot, state: 'placeholder', action: 'written' })
  }
  return out
}

