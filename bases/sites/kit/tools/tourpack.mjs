// Puts the property explorer and walk mode into a built client site, under /tour/, in that client's look.
// Writes files only: nothing is sent, deployed or paid for. Used by ship.mjs; covered by test/tourpack.test.mjs.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BODY, look } from '../../sitegen/look.mjs'

export const EXPLORER_DIR = fileURLToPath(new URL('../public/explorer/', import.meta.url))

// What belongs to one property rather than to the explorer: each client brings their own.
const PER_CLIENT = new Set(['img', 'property.json', 'themes', 'media', 'tours.json'])
const SHAPE = { rounded: 'pill', grotesk: 'soft', slab: 'soft', editorial: 'sharp', condensed: 'sharp' }

const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${a})`

/** The explorer's theme block, taken from the site's own palette and type so the tour looks like the rest of the site. */
export function themeFor(business) {
  const lk = look(business, { premium: business.premium !== false })
  const { pal, type, font, fx } = lk
  const shape = fx ? (fx.radius === '0' || fx.radius === '.2rem' ? 'sharp' : parseFloat(fx.radius) >= 0.9 ? 'pill' : 'soft') : SHAPE[type] ?? 'soft'
  return {
    palette: { bg: pal.deep, surface: pal.field, ink: pal.onDeep, muted: pal.softDeep, line: rgba(pal.onDeep, 0.18), accent: pal.spark, accentInk: pal.onSpark },
    fonts: { display: font.display, body: lk.bodyFont ?? BODY },
    shape,
    caps: font.caps ? 'upper' : 'none',
  }
}

function copyRuntime(from, to) {
  mkdirSync(to, { recursive: true })
  for (const e of readdirSync(from, { withFileTypes: true })) {
    if (PER_CLIENT.has(e.name)) continue
    if (e.isDirectory()) copyRuntime(join(from, e.name), join(to, e.name))
    else cpSync(join(from, e.name), join(to, e.name))
  }
}

const retitle = (html, title, description) =>
  html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * packTour({ business, tourDir, siteDir, kit })
 *   business  the sitegen record (its palette and type become the tour's theme)
 *   tourDir   the client's folder: property.json, img/, and optionally tours.json (defaults to the Calder concept demo)
 *   siteDir   the built site (build()'s outDir); the tour goes in <siteDir>/tour/
 *   kit       { url, site, bookingUrl?, bookingLabel?, features } as ship.mjs has them
 * Returns what was written. Never copies walk/media/ (a listing's photos stay out of a build unless the client's own folder carries them).
 */
export function packTour({ business, tourDir = EXPLORER_DIR, siteDir, kit, explorerDir = EXPLORER_DIR }) {
  const src = resolve(tourDir)
  if (!existsSync(join(src, 'property.json'))) throw new Error(`${src}/property.json is missing: a tour needs its property file`)
  const out = join(resolve(siteDir), 'tour')
  copyRuntime(explorerDir, out)
  if (existsSync(join(src, 'img'))) cpSync(join(src, 'img'), join(out, 'img'), { recursive: true })

  const property = JSON.parse(readFileSync(join(src, 'property.json'), 'utf8'))
  property.theme = { ...themeFor(business), ...(property.theme?.placeholder ? { placeholder: property.theme.placeholder } : {}) }
  property.property = { ...property.property, contact: { ...property.property?.contact, ...(business.email ? { email: business.email } : {}), ...(business.telephone ? { phone: business.telephone } : {}) } }
  property.booking = {
    site: kit.site,
    assistant: !!kit.features?.assistant,
    kit: kit.features?.assistant ? kit.url : '',
    ...(kit.features?.booking && kit.bookingUrl ? { url: kit.bookingUrl, label: kit.bookingLabel } : {}),
  }
  writeFileSync(join(out, 'property.json'), JSON.stringify(property, null, 2))

  const own = join(src, 'tours.json')
  const walkData = existsSync(own) ? readFileSync(own, 'utf8') : JSON.stringify({ tours: [] }, null, 2)
  writeFileSync(join(out, 'walk', 'tours.json'), walkData)

  const name = property.property?.name ?? business.name
  for (const [file, what] of [['index.html', ''], ['walk/index.html', 'Walk through ']]) {
    const f = join(out, file)
    const html = readFileSync(f, 'utf8')
    writeFileSync(f, retitle(html, `${what}${name} | ${business.name}`, `${what}${name}${property.property?.tagline ? `: ${property.property.tagline}` : ''}. By ${business.name}.`))
  }
  return { dir: out, property: name, concept: !!property.disclosure?.concept }
}
