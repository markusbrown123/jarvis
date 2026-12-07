/**
 * Drawn imagery for the generated sites: one illustrated scene per trade, in the business's own
 * palette, as inline SVG. It loads nothing, so the strict Content-Security-Policy holds (colours
 * are attributes, never style="…"). These are illustrations, never presented as the business's
 * own work: their real photos are asked for in the preview's gap boxes.
 *
 *   scene(look, tone)   a 480×360 picture for the trade; tone 'dark' sits on a dark field
 *   glyph(look, i)      a small abstract mark for a service tile
 */
import { hash, hsl } from './colour.mjs'

const R = (x, y, w, h, f, rx = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"${extra}/>`
const C = (x, y, r, f, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${extra}/>`
const P = (pts, f, extra = '') => `<polygon points="${pts}" fill="${f}"${extra}/>`
const L = (d, s, w = 4) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const F = (d, f, extra = '') => `<path d="${d}" fill="${f}"${extra}/>`

function colours(look, tone) {
  const { pal, hue } = look
  if (tone === 'dark')
    return { sky: hsl(hue, 46, 31), sky2: hsl(hue, 44, 38), solid: pal.onField, solid2: hsl(hue, 34, 74), shade: hsl(hue, 52, 20), ink: pal.deep, paper: hsl(hue, 30, 94), spark: pal.spark, line: hsl(hue, 30, 60) }
  return { sky: pal.alt, sky2: hsl(hue, 34, 86), solid: pal.field, solid2: hsl(hue, 46, 50), shade: hsl(hue, 30, 78), ink: pal.deep, paper: '#ffffff', spark: pal.spark, line: pal.line }
}

// The shape behind the subject: an orb, an arch, or slanted bands. The seed picks one.
function backdrop(m, c, flip) {
  const x = flip ? 130 : 350
  if (m === 0) return C(x, 120, 78, c.spark, ' opacity=".95"')
  if (m === 1) return F(`M${x - 90} 300V150a90 90 0 0 1 180 0V300Z`, c.sky2)
  return [P(`${x - 120},300 ${x - 40},40 ${x},40 ${x - 80},300`, c.sky2), P(`${x - 20},300 ${x + 60},40 ${x + 90},40 ${x + 10},300`, c.sky2, ' opacity=".6"')].join('')
}
const ground = (c) => R(0, 290, 480, 70, c.shade) + R(0, 290, 480, 6, c.solid, 0, ' opacity=".35"')

const MOTIFS = {
  hvac: (c) => [
    P('92,185 212,96 332,185', c.solid), R(112, 185, 200, 105, c.paper), R(138, 215, 46, 75, c.solid2, 4), R(210, 214, 70, 52, c.sky2, 4),
    L('M210 240H280M245 214V266', c.paper, 3),
    R(352, 218, 96, 72, c.paper, 8), C(400, 254, 24, c.sky2), C(400, 254, 5, c.solid),
    L('M400 254V232M400 254l19 11M400 254l-19 11', c.solid, 5),
    L('M360 202c14-12 28 12 42 0s28 12 42 0', c.spark, 5), L('M366 182c12-10 24 10 36 0s24 10 36 0', c.spark, 4),
  ].join(''),
  roofing: (c) => {
    const xl = (y) => 240 - (y - 70) * (170 / 120)
    const xr = (y) => 240 + (y - 70) * (170 / 120)
    return [
      R(322, 84, 36, 70, c.solid2), R(318, 78, 44, 12, c.solid),
      R(96, 188, 288, 102, c.paper), R(214, 222, 52, 68, c.solid2, 4), R(130, 214, 50, 40, c.sky2, 4), R(300, 214, 50, 40, c.sky2, 4),
      P('64,192 240,64 416,192', c.solid),
      ...[100, 124, 148, 172].map((y) => L(`M${xl(y) + 14} ${y}H${xr(y) - 14}`, c.shade, 4)),
      L('M64 192 240 64 416 192', c.spark, 5),
    ].join('')
  },
  plumbing: (c) => [
    L('M40 250H170V140H300V232H440', c.solid, 26), L('M40 250H170V140H300V232H440', c.sky2, 8),
    R(24, 232, 22, 36, c.ink, 4), R(434, 214, 22, 36, c.ink, 4),
    C(170, 140, 30, c.spark), C(170, 140, 7, c.ink), L('M170 110V170M140 140H200', c.ink, 6),
    F('M300 262c-16-22-26-34-26-46a26 26 0 0 1 52 0c0 12-10 24-26 46Z', c.spark),
    C(300, 296, 5, c.solid2), C(260, 280, 4, c.solid2), C(344, 284, 4, c.solid2),
  ].join(''),
  electrical: (c) => [
    R(46, 96, 130, 170, c.paper, 22), R(80, 140, 14, 36, c.ink, 4), R(128, 140, 14, 36, c.ink, 4), C(111, 214, 12, c.ink),
    L('M176 180C230 180 210 300 270 300', c.solid2, 6),
    P('330,40 226,206 292,206 262,322 398,142 322,142', c.spark), P('330,40 226,206 292,206 262,322 398,142 322,142', 'none', ` stroke="${c.ink}" stroke-width="5" stroke-linejoin="round"`),
    C(430, 74, 8, c.spark), C(86, 66, 6, c.solid2),
  ].join(''),
  paving: (c) => [
    P('180,160 300,160 470,340 10,340', c.solid), P('160,160 180,160 10,340 0,340', c.sky2),
    ...[0, 1, 2, 3, 4].map((i) => {
      const y = 170 + i * i * 7 + i * 14
      const w = 3 + i * 2.2
      return P(`${240 - w},${y} ${240 + w},${y} ${240 + w + 2},${y + 14 + i * 3} ${240 - w - 2},${y + 14 + i * 3}`, c.spark)
    }),
    L('M184 160 16 330M296 160 464 330', c.paper, 4),
    F('M0 160c60-30 110-34 180 0Z', c.solid2), F('M300 160c60-26 120-30 180-4V160Z', c.solid2),
  ].join(''),
  remodeling: (c) => [
    R(46, 40, 310, 240, c.paper, 12),
    ...[0, 1, 2, 3, 4, 5].map((i) => L(`M${46 + i * 62} 40V280`, c.line, 1.5)), ...[0, 1, 2, 3].map((i) => L(`M46 ${40 + i * 60}H356`, c.line, 1.5)),
    L('M80 80H320V250H80ZM80 160H200V250M200 80V160', c.solid, 9), L('M200 160H238', c.paper, 11),
    F('M200 160a38 38 0 0 1 38 38', 'none', ` stroke="${c.spark}" stroke-width="4"`),
    L('M80 66H320M80 60V72M320 60V72', c.solid2, 3),
    R(318, 190, 64, 64, c.solid2, 6), R(346, 214, 64, 64, c.spark, 6), R(374, 178, 64, 64, c.solid, 6),
  ].join(''),
  landscaping: (c) => [
    F('M0 250C70 190 140 190 220 236S380 250 480 196V300H0Z', c.solid2), F('M0 290C100 240 220 250 300 276S430 290 480 262V360H0Z', c.solid),
    ...[[92, 200, 38], [168, 190, 28], [388, 188, 42], [330, 206, 24]].flatMap(([x, y, r]) => [R(x - 4, y, 8, r * 1.2, c.ink), C(x, y - r * .2, r, c.solid), C(x - r * .35, y - r * .5, r * .5, c.sky2, ' opacity=".35"')]),
    F('M222 360C230 320 260 300 330 284c-30 20-50 40-56 76Z', c.paper),
  ].join(''),
  tree: (c) => [
    ground(c), P('222,290 238,170 262,170 282,290', c.ink), L('M250 210 206 168M252 196 296 150', c.ink, 10),
    C(250, 112, 70, c.solid), C(190, 150, 48, c.solid), C(312, 146, 52, c.solid), C(232, 84, 38, c.solid2, ' opacity=".5"'), C(292, 124, 22, c.solid2, ' opacity=".4"'),
    C(402, 262, 42, c.paper), C(402, 262, 42, 'none', ` stroke="${c.ink}" stroke-width="5"`), C(402, 262, 28, 'none', ` stroke="${c.solid2}" stroke-width="4"`), C(402, 262, 14, 'none', ` stroke="${c.solid2}" stroke-width="4"`), C(402, 262, 4, c.spark),
  ].join(''),
  concrete: (c) => [
    P('96,150 392,150 452,208 36,208', c.paper), R(36, 208, 416, 56, c.solid), R(36, 264, 416, 6, c.ink, 0, ' opacity=".4"'),
    L('M180 150 150 208M244 150V208M308 150 338 208', c.line, 3), L('M66 180H420', c.line, 3),
    P('150,70 310,70 326,102 134,102', c.spark), R(206, 102, 20, 26, c.ink, 4), R(190, 124, 52, 10, c.ink, 5),
    L('M120 238c40-14 80 14 120 0s80 14 120 0', c.solid2, 4),
  ].join(''),
  fencing: (c) => [
    ground(c), R(14, 160, 452, 14, c.ink, 3), R(14, 242, 452, 14, c.ink, 3),
    ...Array.from({ length: 10 }, (_, i) => { const x = 28 + i * 44; return P(`${x},134 ${x + 18},108 ${x + 36},134 ${x + 36},292 ${x},292`, i % 2 ? c.solid2 : c.solid) }),
    C(412, 60, 30, c.spark),
  ].join(''),
  garagedoor: (c) => [
    R(46, 70, 388, 222, c.paper, 8), P('36,78 240,22 444,78', c.solid), R(100, 126, 280, 166, c.ink),
    ...[0, 1, 2, 3].map((i) => R(108, 134 + i * 39, 264, 33, c.solid, 4)), ...[0, 1, 2, 3].map((i) => R(122 + i * 62, 140, 48, 18, c.sky2, 3)),
    C(404, 168, 9, c.spark), R(24, 292, 432, 8, c.solid2),
  ].join(''),
  pest: (c) => [
    F('M240 36 380 84V172c0 78-56 126-140 158C156 298 100 250 100 172V84Z', c.solid), F('M240 66 354 104V172c0 62-44 100-114 128C170 272 126 234 126 172V104Z', c.solid2, ' opacity=".5"'),
    L('M178 176l46 48 84-96', c.paper, 18),
    L('M52 300c10-50 36-80 82-100M88 250c-24-4-40-20-46-44 26 0 42 14 46 44Z', c.solid, 5), L('M428 300c-10-50-36-80-82-100', c.solid, 5), F('M392 250c24-4 40-20 46-44-26 0-42 14-46 44Z', c.solid2),
    C(240, 190, 156, 'none', ` stroke="${c.spark}" stroke-width="4" stroke-dasharray="4 14" stroke-linecap="round"`),
  ].join(''),
  painting: (c) => [
    R(36, 40, 214, 240, c.solid2), R(250, 40, 194, 240, c.paper), R(36, 40, 408, 14, c.ink, 0, ' opacity=".18"'),
    R(90, 94, 200, 56, c.spark, 14), R(280, 112, 20, 16, c.ink), L('M300 120H350V190H240V230', c.ink, 8), R(228, 228, 24, 70, c.ink, 8),
    R(36, 290, 408, 10, c.solid, 0, ' opacity=".5"'),
    R(320, 214, 40, 60, c.solid, 4, ' transform="rotate(-12 340 244)"'), R(350, 214, 40, 60, c.spark, 4, ' transform="rotate(2 370 244)"'), R(380, 214, 40, 60, c.sky2, 4, ' transform="rotate(14 400 244)"'),
  ].join(''),
  pressure: (c) => [
    R(30, 214, 420, 76, c.shade, 8), R(30, 214, 200, 76, c.ink, 8, ' opacity=".28"'), L('M70 240c20-8 30 8 50 0M130 262c20-8 30 8 50 0', c.ink, 4),
    P('86,60 150,60 176,92 86,92', c.solid), R(60, 70, 36, 18, c.ink, 4), L('M60 78H20', c.ink, 8),
    P('176,84 330,204 260,214 164,98', c.spark, ' opacity=".8"'),
    ...[[300, 190], [330, 176], [346, 214], [286, 224]].map(([x, y]) => C(x, y, 6, c.paper)),
    ...[[360, 150], [394, 170], [376, 118]].map(([x, y]) => C(x, y, 5, c.solid2)),
  ].join(''),
  cleaning: (c) => [
    R(120, 44, 240, 240, c.solid, 10), R(138, 62, 98, 98, c.paper), R(244, 62, 98, 98, c.paper), R(138, 168, 98, 98, c.paper), R(244, 168, 98, 98, c.paper),
    L('M150 140 220 76M258 140 328 76', c.spark, 6),
    ...[[400, 90, 26], [76, 200, 20], [420, 220, 14], [88, 90, 12]].map(([x, y, s]) => F(`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`, c.spark)),
    R(300, 270, 130, 18, c.ink, 9), R(352, 238, 26, 40, c.solid2, 5),
  ].join(''),
  realestate: (c) => [
    R(150, 60, 120, 230, c.paper), R(270, 110, 90, 180, c.solid2), R(110, 150, 40, 140, c.solid2),
    ...[0, 1, 2, 3, 4, 5].flatMap((r) => [0, 1, 2].map((k) => R(162 + k * 36, 78 + r * 34, 22, 20, (r + k) % 3 === 0 ? c.spark : c.sky2, 2))),
    ...[0, 1, 2, 3].flatMap((r) => [0, 1].map((k) => R(282 + k * 36, 128 + r * 38, 22, 22, (r + k) % 2 ? c.sky2 : c.paper, 2))),
    R(60, 290, 360, 6, c.ink, 0, ' opacity=".4"'), L('M392 290V222M392 222c-18 0-26-12-26-26s14-26 26-26 26 12 26 26-8 26-26 26Z', c.solid, 5),
  ].join(''),
  other: (c) => [
    ground(c), R(120, 160, 240, 130, c.paper), P('96,166 240,70 384,166', c.solid), R(214, 214, 52, 76, c.solid2, 4), R(144, 190, 50, 44, c.sky2, 4), R(286, 190, 50, 44, c.sky2, 4),
    F('M406 70q0 22-22 22 22 0 22 22 0-22 22-22-22 0-22-22Z', c.spark),
  ].join(''),
}
const GROUNDED = new Set(['hvac', 'roofing', 'garagedoor', 'landscaping'])

export function scene(look, trade, tone = 'light') {
  const c = colours(look, tone)
  const body = (MOTIFS[trade] ?? MOTIFS.other)(c)
  const base = GROUNDED.has(trade) ? ground(c) : ''
  const ref = hash(`${look.seed}:art`).toString(36)
  return `<svg class="art" viewBox="0 0 480 360" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice" data-art="${trade}-${ref.slice(0, 3)}">${backdrop(look.motif, c, look.flip)}${base}${body}</svg>`
}

/** A small abstract mark for a service tile; they differ by position so tiles don't repeat. */
export function glyph(look, i) {
  const c = colours(look, look.theme === 'dusk' ? 'dark' : 'light')
  const k = (i + hash(look.seed)) % 6
  const g = [
    L('M6 36c8-14 14-14 22 0s14 14 22 0', c.spark, 6),
    C(28, 28, 20, 'none', ` stroke="${c.spark}" stroke-width="6"`) + C(28, 28, 7, c.spark),
    [0, 1, 2].flatMap((x) => [0, 1, 2].map((y) => C(12 + x * 16, 12 + y * 16, 4.5, c.spark))).join(''),
    P('6,50 28,8 50,50', c.spark),
    F('M6 50V28a22 22 0 0 1 44 0V50Z', c.spark),
    R(8, 8, 18, 18, c.spark, 3) + R(30, 30, 18, 18, c.spark, 3),
  ][k]
  return `<svg class="glyph" viewBox="0 0 56 56" aria-hidden="true" focusable="false">${g}</svg>`
}
