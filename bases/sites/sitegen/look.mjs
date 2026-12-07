/**
 * The look of one business's site: palette, type, hero and section layouts, theme and voice,
 * chosen from what suits their trade and then varied by a seed (their id), so two roofers get
 * different sites and the same roofer always gets the same one. Pure data, no markup.
 *
 * Every palette is built from hues and forced to pass contrast (see test/look.test.mjs), and the
 * type stacks are system fonts only, so a page loads nothing from anywhere else.
 */
import { contrast, ensure, hash, hsl, hueOf, pick, readable } from './colour.mjs'
import { direction } from './fx/directions.mjs'

const SYS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
export const TYPES = {
  grotesk: { display: `"SF Pro Display", ${SYS}`, weight: 800, track: '-.035em', lh: 1.02, caps: false },
  editorial: { display: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif', weight: 600, track: '-.02em', lh: 1.08, caps: false },
  condensed: { display: '"Avenir Next Condensed", "Arial Narrow", "Franklin Gothic Medium", "Roboto Condensed", Impact, sans-serif', weight: 800, track: '.005em', lh: .98, caps: true },
  rounded: { display: `ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", Nunito, ${SYS}`, weight: 800, track: '-.025em', lh: 1.04, caps: false },
  slab: { display: 'Rockwell, "Rockwell Nova", "Roboto Slab", "Zilla Slab", "Courier New", serif', weight: 700, track: '-.015em', lh: 1.06, caps: false },
}
export const BODY = SYS

// What suits each trade. hues: base colour families; sparks: the bright second colour; the rest are
// the layouts that read right for the trade. The seed picks one of each.
const T = (hues, sparks, types, heroes, services, themes) => ({ hues, sparks, types, heroes, services, themes })
export const TRADE_LOOK = {
  hvac: T([192, 207, 174, 222], [24, 14, 38], ['grotesk', 'rounded'], ['split', 'field', 'editorial'], ['tiles', 'cards', 'rows'], ['light', 'light', 'dusk']),
  roofing: T([8, 214, 22, 232], [40, 32, 48], ['condensed', 'slab'], ['poster', 'field', 'split'], ['rows', 'tiles', 'split'], ['light', 'dusk']),
  plumbing: T([212, 198, 226, 184], [172, 28, 190], ['rounded', 'grotesk'], ['split', 'editorial', 'field'], ['cards', 'tiles', 'split'], ['light', 'light', 'dusk']),
  electrical: T([226, 244, 210], [50, 46, 56], ['condensed', 'grotesk'], ['poster', 'field'], ['tiles', 'rows'], ['dusk', 'dusk', 'light']),
  paving: T([214, 220, 200], [48, 52, 38], ['condensed', 'slab'], ['poster', 'field'], ['rows', 'split'], ['dusk', 'light']),
  remodeling: T([28, 150, 16, 200], [20, 36, 8], ['editorial', 'grotesk'], ['editorial', 'split', 'field'], ['split', 'rows', 'cards'], ['light', 'light', 'dusk']),
  landscaping: T([140, 128, 96, 160], [84, 40, 56], ['editorial', 'rounded'], ['field', 'editorial', 'split'], ['tiles', 'cards', 'split'], ['light', 'light']),
  tree: T([108, 92, 30, 140], [78, 36, 50], ['slab', 'editorial'], ['field', 'poster', 'editorial'], ['rows', 'split', 'tiles'], ['light', 'dusk']),
  concrete: T([30, 215, 205], [24, 18, 44], ['condensed', 'slab'], ['poster', 'split'], ['rows', 'tiles'], ['light', 'dusk']),
  fencing: T([26, 150, 214, 12], [40, 30, 88], ['slab', 'grotesk'], ['split', 'poster', 'editorial'], ['cards', 'rows', 'split'], ['light', 'light', 'dusk']),
  garagedoor: T([216, 204, 232], [356, 10, 40], ['grotesk', 'condensed'], ['split', 'poster', 'field'], ['tiles', 'cards', 'rows'], ['light', 'dusk']),
  pest: T([160, 140, 178, 100], [44, 14, 60], ['rounded', 'grotesk'], ['split', 'field', 'editorial'], ['cards', 'tiles', 'split'], ['light', 'light']),
  painting: T([280, 340, 190, 24], [340, 48, 170, 200], ['editorial', 'grotesk'], ['editorial', 'poster', 'field'], ['tiles', 'split', 'cards'], ['light', 'light', 'dusk']),
  pressure: T([200, 188, 214], [172, 48, 160], ['rounded', 'condensed'], ['field', 'split', 'poster'], ['tiles', 'cards'], ['light', 'dusk']),
  cleaning: T([170, 186, 330, 150], [48, 340, 160], ['rounded', 'editorial'], ['split', 'editorial', 'field'], ['cards', 'tiles', 'split'], ['light', 'light']),
  realestate: T([222, 28, 196, 160], [42, 200, 20], ['editorial', 'grotesk'], ['editorial', 'split', 'field'], ['rows', 'split', 'cards'], ['light', 'dusk']),
  other: T([208, 160, 20, 270], [32, 48, 340], ['grotesk', 'rounded', 'editorial'], ['split', 'field', 'editorial'], ['cards', 'tiles', 'rows'], ['light', 'dusk']),
}

/** A full palette. Everything a page needs, with the text colours already contrast-checked. */
export function palette(hue, sparkHue, theme) {
  const deep = hsl(hue, 46, 9)
  // Bright, but light enough to read as text on the dark band too (the art uses it as colour only).
  const spark = ensure(sparkHue, 92, 56, deep, 4.8, true)
  const field = ensure(hue, 58, 26, '#ffffff', 8)
  if (theme === 'dusk') {
    const bg = hsl(hue, 38, 9)
    const alt = hsl(hue, 34, 14)
    const card = hsl(hue, 30, 20)
    const btn = hsl(sparkHue, 92, 58)
    return {
      theme,
      bg, alt, card, line: hsl(hue, 24, 28),
      ink: hsl(hue, 25, 95), soft: ensure(hue, 14, 72, card, 5.2, true),
      btn, onBtn: readable(btn), link: ensure(sparkHue, 90, 64, card, 5.2, true),
      deep, onDeep: hsl(hue, 25, 95), softDeep: ensure(hue, 14, 72, deep, 6, true),
      field: hsl(hue, 52, 17), onField: hsl(hue, 25, 96), softField: ensure(hue, 18, 78, hsl(hue, 52, 17), 6, true),
      spark, onSpark: readable(spark),
    }
  }
  const bg = hsl(hue, 26, 97.5)
  const alt = hsl(hue, 24, 93)
  const btn = ensure(hue, 70, 36, '#ffffff', 4.8)
  return {
    theme,
    bg, alt, card: '#ffffff', line: hsl(hue, 18, 84),
    ink: hsl(hue, 38, 9), soft: ensure(hue, 14, 38, alt, 5.2),
    btn, onBtn: '#ffffff', link: ensure(hue, 72, 34, alt, 5),
    deep, onDeep: hsl(hue, 30, 96), softDeep: ensure(hue, 16, 74, deep, 6.5, true),
    field, onField: hsl(hue, 30, 97), softField: ensure(hue, 22, 82, field, 6.5, true),
    spark, onSpark: readable(spark),
  }
}

const VOICES = ['plain', 'neighborly', 'precise']

/** The look for a business. `b.accent`, if the owner gave one, fixes the hue (their brand wins). */
export function look(b, { premium = false } = {}) {
  const seed = String(b.seed ?? b.id ?? `${b.name}|${b.telephone ?? ''}`)
  const t = TRADE_LOOK[b.trade] ?? TRADE_LOOK.other
  const branded = /^#[0-9a-f]{6}$/i.test(b.accent ?? '')
  const hue = branded ? hueOf(b.accent) : (pick(t.hues, seed, 'hue') + (hash(`${seed}:jitter`) % 17) - 8 + 360) % 360
  const sparkHue = pick(t.sparks, seed, 'spark')
  const theme = branded ? 'light' : pick(t.themes, seed, 'theme')
  const pal = palette(hue, sparkHue, theme)
  if (branded) pal.btn = ensure(hue, 70, 36, '#ffffff', 4.8)
  const type = pick(t.types, seed, 'type')
  const hero = pick(t.heroes, seed, 'hero')
  const services = pick(t.services, seed, 'services')
  const voice = pick(VOICES, seed, 'voice')
  const process = pick(['rail', 'numerals'], seed, 'process')
  const flip = hash(`${seed}:flip`) % 2 === 1
  const motif = hash(`${seed}:motif`) % 3
  const quote = pick(['steps', 'panel', 'ladder'], seed, 'quote')
  const classic = { seed, hue, sparkHue, theme, pal, type, font: TYPES[type], hero, services, voice, process, flip, motif, quote, signature: [Math.round(hue), sparkHue, theme, type, hero, services, process].join('/') }
  if (!premium || b.premium === false) return classic
  // The premium layer replaces palette, type and layout choices with one seeded "direction" (see fx/directions.mjs).
  const fx = direction(b, b.trade)
  const tk = fx.tokens
  const fxPal = {
    theme: fx.dark ? 'dusk' : 'light',
    bg: tk.bg, alt: tk.surface, card: tk.surface2, line: tk.line,
    ink: tk.ink, soft: tk.muted,
    btn: tk.btn, onBtn: tk.onBtn, link: tk.accentText,
    deep: tk.deep, onDeep: tk.onDeep, softDeep: tk.softDeep,
    field: tk.surface, onField: tk.ink, softField: tk.muted,
    spark: tk.accent, onSpark: tk.onAccent,
  }
  const font = { display: fx.pair.display, weight: fx.pair.weight, track: fx.pair.track, lh: fx.pair.lh, caps: fx.pair.caps }
  return {
    ...classic, pal: fxPal, theme: fxPal.theme, type: fx.pairKey, font, bodyFont: fx.pair.body, radius: fx.radius,
    pill: fx.nav === 'pill' || fx.id === 'coastal' ? '999px' : fx.radius, hero: 'premium', services: fx.services, flip: fx.flip, fx,
    signature: [fx.id, fx.hero, fx.services, fx.photos, fx.bg, fx.nav, fx.recipe, fx.pairKey].join('/'),
  }
}

export { contrast }
