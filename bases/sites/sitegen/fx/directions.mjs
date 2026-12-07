/**
 * Style directions for the premium layer: six hand-tuned looks (palette, self-hosted type, shape, motion
 * kit, background, hero) and the seeded choice of one per business. The seed (their id) fixes every
 * choice, so the same business always gets the same site and two roofers rarely get the same one.
 *
 * Palettes are explicit tokens (contrast is tested in test/fx.test.mjs). Fonts are SIL OFL files from
 * Google Fonts, self-hosted in assets/fonts so the Content-Security-Policy stays 'self'.
 */
import { contrast, ensure, hash, hsl, readable } from '../colour.mjs'

// FNV's low bits barely move between similar seeds, so finish with an avalanche step before taking a remainder.
const mixed = (str) => { let h = hash(str); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0 }
const pick = (list, seed, salt) => list[mixed(`${seed}:${salt}`) % list.length]

const FONTS = {
  bodoni: { family: 'Bodoni Moda', file: 'bodoni-moda', range: '400 900' },
  fraunces: { family: 'Fraunces', file: 'fraunces', range: '300 900' },
  instrument: { family: 'Instrument Serif', file: 'instrument-serif', range: '400' },
  instrumentIt: { family: 'Instrument Serif', file: 'instrument-serif-italic', range: '400', style: 'italic' },
  figtree: { family: 'Figtree', file: 'figtree', range: '300 900' },
  worksans: { family: 'Work Sans', file: 'work-sans', range: '300 800' },
  bigshoulders: { family: 'Big Shoulders Display', file: 'big-shoulders', range: '300 900' },
  barlow4: { family: 'Barlow', file: 'barlow-400', range: '400' },
  barlow6: { family: 'Barlow', file: 'barlow-600', range: '600' },
  chakra5: { family: 'Chakra Petch', file: 'chakra-petch-500', range: '500' },
  chakra7: { family: 'Chakra Petch', file: 'chakra-petch-700', range: '700' },
  grotesk: { family: 'Space Grotesk', file: 'space-grotesk', range: '300 700' },
  oxanium: { family: 'Oxanium', file: 'oxanium', range: '300 800' },
  mono: { family: 'JetBrains Mono', file: 'jetbrains-mono', range: '400 700' },
  bricolage: { family: 'Bricolage Grotesque', file: 'bricolage', range: '300 800' },
  hanken: { family: 'Hanken Grotesk', file: 'hanken', range: '300 800' },
}
export const FONT_FILES = FONTS

const SERIF_FALLBACK = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif'
const SANS_FALLBACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
const COND_FALLBACK = '"Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", Impact, sans-serif'
const MONO_FALLBACK = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'

// A display/body pair: which files to ship and how the headings are set.
const PAIRS = {
  bodoniFigtree: { display: `"Bodoni Moda", ${SERIF_FALLBACK}`, body: `"Figtree", ${SANS_FALLBACK}`, files: ['bodoni', 'figtree'], weight: 500, track: '-.02em', lh: 1.02, caps: false },
  instrumentFigtree: { display: `"Instrument Serif", ${SERIF_FALLBACK}`, body: `"Figtree", ${SANS_FALLBACK}`, files: ['instrument', 'instrumentIt', 'figtree'], weight: 400, track: '-.015em', lh: 1.0, caps: false },
  frauncesWork: { display: `"Fraunces", ${SERIF_FALLBACK}`, body: `"Work Sans", ${SANS_FALLBACK}`, files: ['fraunces', 'worksans'], weight: 500, track: '-.025em', lh: 1.04, caps: false },
  instrumentWork: { display: `"Instrument Serif", ${SERIF_FALLBACK}`, body: `"Work Sans", ${SANS_FALLBACK}`, files: ['instrument', 'instrumentIt', 'worksans'], weight: 400, track: '-.01em', lh: 1.02, caps: false },
  bricolageHanken: { display: `"Bricolage Grotesque", ${SANS_FALLBACK}`, body: `"Hanken Grotesk", ${SANS_FALLBACK}`, files: ['bricolage', 'hanken'], weight: 700, track: '-.035em', lh: 1.0, caps: false },
  shouldersBarlow: { display: `"Big Shoulders Display", ${COND_FALLBACK}`, body: `"Barlow", ${SANS_FALLBACK}`, files: ['bigshoulders', 'barlow4', 'barlow6', 'mono'], weight: 800, track: '.005em', lh: .92, caps: true },
  chakraGrotesk: { display: `"Chakra Petch", ${COND_FALLBACK}`, body: `"Space Grotesk", ${SANS_FALLBACK}`, files: ['chakra5', 'chakra7', 'grotesk', 'mono'], weight: 700, track: '.01em', lh: .98, caps: true },
  oxaniumGrotesk: { display: `"Oxanium", ${COND_FALLBACK}`, body: `"Space Grotesk", ${SANS_FALLBACK}`, files: ['oxanium', 'grotesk', 'mono'], weight: 700, track: '.015em', lh: .98, caps: true },
  shouldersHanken: { display: `"Big Shoulders Display", ${COND_FALLBACK}`, body: `"Hanken Grotesk", ${SANS_FALLBACK}`, files: ['bigshoulders', 'hanken', 'mono'], weight: 800, track: '.01em', lh: .92, caps: true },
}
export const PAIR_MONO = `"JetBrains Mono", ${MONO_FALLBACK}`

// Each direction: tokens + the choices the seed may pick from. dark: page background is dark.
export const DIRECTIONS = {
  noir: {
    id: 'noir', label: 'Noir Cinematic', dark: true,
    pal: { bg: '#070B14', surface: '#0E1524', surface2: '#131C30', line: '#25324b', ink: '#E8EDF5', muted: '#9FACC1', accent: '#F2C14E', accent2: '#7CC6E8', deep: '#04070e', flood: '#fff1d2', sky1: '#12315c', sky2: '#070B14' },
    pairs: ['bodoniFigtree', 'instrumentFigtree'], radius: '0', grain: .085, hud: 1, letterbox: true,
    heroes: ['film', 'film', 'iris'], bgs: ['aurora', 'dust'], photos: ['bento', 'filmstrip', 'offset'], services: ['story', 'rows'], navs: ['hud', 'pill'], recipes: ['A', 'B'], cta: 'title',
  },
  editorial: {
    id: 'editorial', label: 'Editorial Luxe', dark: false,
    pal: { bg: '#F5EBDD', surface: '#EADBC4', surface2: '#FFF8EE', line: '#d9c6aa', ink: '#2B1B12', muted: '#6B5646', accent: '#8F3A1A', accent2: '#5E6B36', deep: '#2B1B12', flood: '#fff4e0', sky1: '#f7d9b0', sky2: '#F5EBDD' },
    pairs: ['frauncesWork', 'instrumentWork'], radius: '.2rem', grain: .05, hud: 0, letterbox: false,
    heroes: ['arch', 'arch', 'poster'], bgs: ['paper', 'aurora'], photos: ['offset', 'diptych', 'filmstrip'], services: ['story', 'rows'], navs: ['bar', 'pill'], recipes: ['B', 'C'], cta: 'plain',
  },
  coastal: {
    id: 'coastal', label: 'Coastal Glass', dark: false,
    pal: { bg: '#F6F9FA', surface: '#E5EEF1', surface2: '#FFFFFF', line: '#cfdde2', ink: '#0F2A3A', muted: '#456372', accent: '#0B6E78', accent2: '#B2741A', deep: '#0F2A3A', flood: '#e9fbff', sky1: '#bfe4ee', sky2: '#F6F9FA' },
    pairs: ['bricolageHanken'], radius: '1.1rem', grain: .03, hud: 0, letterbox: false,
    heroes: ['arch', 'iris', 'poster'], bgs: ['aurora', 'paper'], photos: ['bento', 'diptych', 'offset'], services: ['missions', 'story'], navs: ['pill', 'bar'], recipes: ['A', 'C'], cta: 'plain',
  },
  forge: {
    id: 'forge', label: 'Industrial Forge', dark: true,
    pal: { bg: '#14181C', surface: '#1E242A', surface2: '#252C33', line: '#38424b', ink: '#F2F4F5', muted: '#A3B0BA', accent: '#FF6A13', accent2: '#8FA3B0', deep: '#0c0f12', flood: '#ffd9b3', sky1: '#2a323a', sky2: '#14181C', signal: '#FFC21A' },
    pairs: ['shouldersBarlow', 'shouldersHanken'], radius: '0', chamfer: true, grain: .12, hud: 2, letterbox: false,
    heroes: ['poster', 'poster', 'film'], bgs: ['grid', 'embers'], photos: ['bento', 'filmstrip', 'diptych'], services: ['missions', 'rows'], navs: ['hud', 'bar'], recipes: ['A', 'C'], cta: 'hud',
  },
  coldheat: {
    id: 'coldheat', label: 'Cold-Heat Tech', dark: true,
    pal: { bg: '#0A1118', surface: '#111C27', surface2: '#172433', line: '#243648', ink: '#EAF2F8', muted: '#9DB1C1', accent: '#3CC8F0', accent2: '#FF7A29', deep: '#060b10', flood: '#dff6ff', sky1: '#0f3a52', sky2: '#0A1118', signal: '#FFD23F' },
    pairs: ['chakraGrotesk'], radius: '.5rem', grain: .07, hud: 2, letterbox: false,
    heroes: ['iris', 'iris', 'film'], bgs: ['aurora', 'frost'], photos: ['bento', 'diptych', 'filmstrip'], services: ['missions', 'story'], navs: ['hud', 'pill'], recipes: ['A', 'B'], cta: 'hud',
  },
  voltage: {
    id: 'voltage', label: 'Voltage Arcade', dark: true,
    pal: { bg: '#08090A', surface: '#131517', surface2: '#1a1d20', line: '#2c3136', ink: '#F4F5F0', muted: '#A4ABB1', accent: '#D7FF1F', accent2: '#FFC700', deep: '#040505', flood: '#f4ffc2', sky1: '#10131a', sky2: '#08090A', signal: '#FF3D2E' },
    pairs: ['oxaniumGrotesk'], radius: '0', chamfer: true, grain: .14, hud: 2, letterbox: false,
    heroes: ['poster', 'film'], bgs: ['grid', 'sparks'], photos: ['bento', 'filmstrip'], services: ['missions', 'rows'], navs: ['hud'], recipes: ['A', 'C'], cta: 'hud',
  },
}

// The teal-copper variant of cold-heat, for plumbing: the same chassis, a friendlier pair and a warmer metal.
const AQUA = { id: 'coldheat', label: 'Cold-Heat Tech (aqua)', pal: { bg: '#08262B', surface: '#0F3339', surface2: '#144147', line: '#24555b', ink: '#EAF4F2', muted: '#A2C3C1', accent: '#D98A52', accent2: '#4FD1C5', deep: '#051a1d', flood: '#e2fbf7', sky1: '#0f4a50', sky2: '#08262B', signal: '#FFB84D' }, pairs: ['bricolageHanken'], radius: '.9rem', hud: 1 }

// Which directions suit which trade (the seed picks one of these).
const ALLOWED = {
  realestate: ['noir', 'editorial', 'coastal'],
  hvac: ['coldheat', 'coastal', 'forge'],
  roofing: ['forge', 'editorial', 'coastal'],
  plumbing: ['coldheat', 'coastal', 'editorial'],
  electrical: ['voltage', 'forge', 'coldheat'],
  paving: ['forge', 'editorial'],
  concrete: ['forge', 'editorial'],
  remodeling: ['editorial', 'coastal', 'noir'],
  landscaping: ['editorial', 'coastal'],
  tree: ['editorial', 'forge'],
  painting: ['editorial', 'coastal', 'noir'],
  cleaning: ['coastal', 'editorial'],
  pest: ['coastal', 'forge'],
  fencing: ['forge', 'editorial'],
  garagedoor: ['forge', 'coastal', 'voltage'],
  pressure: ['coastal', 'coldheat'],
}
const FALLBACK_ALLOWED = ['forge', 'coastal', 'editorial', 'coldheat']

const shiftHue = (hex, deg) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  let h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + 360) % 360
  const l = (max + min) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  return hsl(h + deg, s * 100, l * 100)
}

/**
 * The full premium look for a business. `b.fx` may force any choice ({ direction, hero, bg, photos, services,
 * nav, recipe, pair }); `b.accent` (brand colour) replaces the accent.
 */
export function direction(b, trade) {
  const seed = String(b.seed ?? b.id ?? `${b.name}|${b.telephone ?? ''}`)
  const forced = b.fx ?? {}
  const allowed = ALLOWED[trade] ?? FALLBACK_ALLOWED
  const id = DIRECTIONS[forced.direction] ? forced.direction : pick(allowed, seed, 'dir')
  let d = DIRECTIONS[id]
  if (id === 'coldheat' && trade === 'plumbing') d = { ...d, ...AQUA, pal: AQUA.pal }
  const p = { ...d.pal }
  // Small seeded shift of the two accents so two businesses on the same direction do not share an exact colour.
  const jit = (mixed(`${seed}:acc`) % 15) - 7
  p.accent = shiftHue(p.accent, jit)
  p.accent2 = shiftHue(p.accent2, -jit)
  if (/^#[0-9a-f]{6}$/i.test(b.accent ?? '')) p.accent = b.accent
  const bgForText = p.bg
  // Roles the stylesheet needs: text-safe accent, button fill and its text, muted text, all contrast-checked.
  const accentText = d.dark ? ensureOn(p.accent, p.surface2, 6.2, true) : ensureOn(p.accent, p.surface, 4.8, false)
  const btn = d.dark ? p.accent : ensureOn(p.accent, '#ffffff', 4.6, false)
  const pairKey = PAIRS[forced.pair] ? forced.pair : pick(d.pairs, seed, 'pair')
  const pair = PAIRS[pairKey]
  const choose = (key, list) => (forced[key] && list.includes(forced[key]) ? forced[key] : pick(list, seed, key))
  const tokens = {
    ...p,
    muted: ensureOn(p.muted, p.surface2 ?? p.surface, 5.4, d.dark),
    accentText,
    btn,
    onBtn: readable(btn, '#0b0d10', '#ffffff'),
    onAccent: readable(p.accent, '#0b0d10', '#ffffff'),
    onDeep: d.dark ? p.ink : '#F5EBDD',
    softDeep: ensureOn(d.dark ? p.muted : '#cdbfae', p.deep, 6, true),
  }
  return {
    id: d.id, label: d.label, dark: d.dark, tokens, pair, pairKey, files: pair.files.map((k) => FONTS[k]),
    radius: d.radius, chamfer: !!d.chamfer, grain: d.grain ?? .06, hud: d.hud ?? 0, letterbox: !!d.letterbox,
    hero: choose('hero', d.heroes), bg: choose('bg', d.bgs), photos: choose('photos', d.photos), services: choose('services', d.services),
    nav: choose('nav', d.navs), recipe: choose('recipe', d.recipes), cta: d.cta,
    flip: mixed(`${seed}:flip`) % 2 === 1,
    seed,
  }
}

function ensureOn(hex, against, min, up) {
  if (contrast(hex, against) >= min) return hex
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b), mn = Math.min(r, g, b), dd = max - mn
  let h = dd === 0 ? 0 : max === r ? ((g - b) / dd) % 6 : max === g ? (b - r) / dd + 2 : (r - g) / dd + 4
  h = (h * 60 + 360) % 360
  let l = ((max + mn) / 2) * 100
  const s = dd === 0 ? 0 : (dd / (1 - Math.abs(2 * (l / 100) - 1))) * 100
  let c = hex
  for (let i = 0; i < 100 && contrast(c, against) < min; i++) {
    l += up ? 1 : -1
    c = hsl(h, s, Math.max(0, Math.min(100, l)))
  }
  return c
}

export const _internals = { ensureOn, ensure }
