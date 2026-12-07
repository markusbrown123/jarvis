/**
 * Layered, seeded SVG scenery for the cinematic modules: a sky of stars, three depth layers and one lit
 * window at the centre that the camera can zoom into. All colours are CSS custom properties (set by the
 * direction and re-mapped per "world"), so one set of shapes serves a night tower, a winter house, a dawn
 * roof. Everything here is an illustration: it is drawn, decorative, hidden from screen readers, and never
 * presented as the business's own work.
 *
 * Original artwork written for this generator; no third-party scene or template was copied.
 */
import { hash } from '../colour.mjs'

export function rng(seedStr) {
  let s = hash(seedStr) | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const f0 = (n) => Math.round(n)

function stars(r, n = 64) {
  let o = ''
  for (let i = 0; i < n; i++) o += `<circle cx="${f0(r() * 2300 - 400)}" cy="${f0(r() * 430)}" r="${(0.6 + r() * 1.3).toFixed(1)}"/>`
  return o
}
function towers(r, n, minW, maxW, minH, maxH, lit) {
  let o = '', x = -420
  for (let i = 0; i < n; i++) {
    const w = minW + r() * (maxW - minW), h = minH + r() * (maxH - minH)
    o += `<rect x="${f0(x)}" y="${f0(900 - h)}" width="${f0(w)}" height="${f0(h)}"/>`
    if (lit) for (let k = 0; k < 3; k++) o += `<rect class="win dim" x="${f0(x + 8 + r() * (w - 18))}" y="${f0(900 - h + 10 + r() * (h - 30))}" width="4" height="5"/>`
    x += w + r() * 14
  }
  return o
}
function hills(r, base, amp) {
  let d = `M-420 900 L-420 ${base}`
  for (let x = -420; x <= 2010; x += 40) d += ` L${x} ${(base - Math.sin(x / 230 + r() * 0.4) * amp - r() * amp * 0.35).toFixed(0)}`
  return `<path d="${d} L2010 900Z"/>`
}
function housesRow(r) {
  let o = '', x = -430
  while (x < 2040) {
    const w = 150 + r() * 110, h = 90 + r() * 70, top = 760, ph = 60 + r() * 50
    o += `<rect x="${f0(x)}" y="${f0(top - h + 80)}" width="${f0(w)}" height="${f0(h + 60)}"/><polygon points="${f0(x - 14)},${f0(top - h + 80)} ${f0(x + w / 2)},${f0(top - h + 80 - ph)} ${f0(x + w + 14)},${f0(top - h + 80)}"/>`
    x += w + 10 + r() * 60
  }
  return o
}
function nearTower(r) {
  let o = '<rect class="body" x="620" y="120" width="360" height="800"/><rect class="body" x="650" y="70" width="300" height="60"/><rect class="body" x="745" y="20" width="110" height="60"/>'
  o += '<line class="mast" x1="800" y1="20" x2="800" y2="-30"/><path class="edge" d="M620 920V120H650V70H745V20H855V70H950V120H980V920"/>'
  for (let row = 0; row < 19; row++)
    for (let col = 0; col < 8; col++) {
      const cx = 640 + col * 42, cy = 150 + row * 38
      if (Math.abs(cx + 13 - 800) < 26 && Math.abs(cy + 9 - 450) < 22) continue
      const t = r()
      o += `<rect class="win${t < 0.5 ? ' dim' : t < 0.78 ? ' mid2' : ''}" x="${cx}" y="${cy}" width="26" height="18"/>`
    }
  return o + '<rect class="focal" x="779" y="436" width="42" height="28"/>'
}
function nearHouse(unit, roofy) {
  let o = '<defs><clipPath id="fxrp"><polygon points="500,540 800,300 1100,540"/></clipPath></defs>'
  o += '<rect class="body" x="560" y="520" width="480" height="400"/><polygon class="body" points="500,540 800,300 1100,540"/><rect class="body" x="940" y="330" width="46" height="120"/>'
  o += '<g class="roofline" clip-path="url(#fxrp)">'
  for (let i = 0; i < 18; i++) o += `<line x1="480" x2="1120" y1="${320 + i * 14}" y2="${320 + i * 14}"/>`
  o += '</g><path class="edge" d="M500 540L800 300L1100 540M560 540V920M1040 540V920"/>'
  if (roofy) o += '<path class="ridge" d="M500 540L800 300L1100 540"/>'
  for (let rr = 0; rr < 2; rr++) for (let c = 0; c < 3; c++) o += `<rect class="win${(rr + c) % 3 === 0 ? '' : ' dim'}" x="${610 + c * 140}" y="${600 + rr * 110}" width="80" height="70"/>`
  o += '<rect class="focal" x="771" y="415" width="58" height="70"/>'
  if (unit)
    o += '<g class="unit"><rect class="u" x="1110" y="770" width="170" height="150" rx="6"/><circle cx="1195" cy="845" r="52"/><circle cx="1195" cy="845" r="30"/><line x1="1195" y1="793" x2="1195" y2="897"/><line x1="1143" y1="845" x2="1247" y2="845"/><rect class="cap" x="1100" y="760" width="190" height="14"/></g>'
  return o
}

const KINDS = {
  tower: (r) => ({ far: towers(r, 48, 36, 70, 110, 430, false), mid: towers(r, 22, 70, 130, 220, 560, true), near: nearTower(r) }),
  roofs: (r) => ({ far: hills(r, 640, 50), mid: housesRow(r), near: nearHouse(false, true) }),
  hvac: (r) => ({ far: hills(r, 650, 44), mid: housesRow(r), near: nearHouse(true, false) }),
}

/** Which scene suits a trade. */
export const sceneKind = (trade) => (trade === 'realestate' ? 'tower' : trade === 'hvac' || trade === 'plumbing' ? 'hvac' : 'roofs')

/** { stars, far, mid, near } as inner SVG markup (no outer <svg>). */
export function layers(kind, seed) {
  const r = rng(`${seed}:${kind}`)
  return { stars: stars(r), ...(KINDS[kind] ?? KINDS.roofs)(r) }
}
export const svgLayer = (inner, cls) => `<svg class="${cls}" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${inner}</svg>`

/** A hidden sprite of the whole scene (for photo-plate crops through <use>) plus the sky gradient. */
export function sprite(kind, seed) {
  const L = layers(kind, seed)
  return `<svg class="fx-sprite" width="0" height="0" aria-hidden="true" focusable="false"><defs><g id="fxscene" class="fx-sc"><g class="stars">${L.stars}</g><g class="far">${L.far}</g><g class="mid">${L.mid}</g><g class="near">${L.near}</g></g></defs></svg>`
}

// Crops (x y w h in the 1600x900 scene) that read as different "shots" of the same place.
export const CROPS = {
  tower: [[0, 0, 1600, 900], [520, -70, 560, 640], [0, 380, 1600, 520], [260, 40, 1100, 640], [840, 140, 760, 700], [-300, 200, 1100, 700]],
  roofs: [[0, 0, 1600, 900], [330, 190, 940, 560], [760, 430, 760, 470], [-200, 380, 1100, 520], [420, 240, 720, 560], [900, 120, 700, 700]],
  hvac: [[0, 0, 1600, 900], [760, 520, 700, 420], [330, 190, 940, 560], [-200, 400, 1100, 500], [420, 240, 720, 560], [900, 100, 700, 700]],
}
export const WORLDS = ['w-a', 'w-b', 'w-c', 'w-d']

/** One photo-plate: a crop of the sprite scene in a given world, with the sky behind it. */
export function plate(kind, i, world) {
  const crops = CROPS[kind] ?? CROPS.roofs
  const [x, y, w, h] = crops[i % crops.length]
  return `<svg class="plate-svg ${world}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><use href="#fxscene"/></svg>`
}
