// The property model: reads property.json, resolves it, checks it, formats it.
// Pure functions only, so the page, the tools and the tests all use the same code.
import { CANVAS, isoFit } from './iso.mjs'

export const SQFT_TO_SQM = 0.09290304
export const FT_TO_M = 0.3048

export const STATUSES = ['available', 'reserved', 'sold']
export const IMAGERY = ['placeholder', 'ai-generated', 'renders', 'photographs']

export const DEFAULT_THEME = {
  palette: { bg: '#0b1211', surface: '#121c1a', ink: '#eef1ea', muted: '#93a39d', line: 'rgba(238,241,234,.16)', accent: '#c9a66b', accentInk: '#14110a' },
  fonts: { display: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif', body: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif', files: [] },
  shape: 'soft',
  caps: 'upper',
  placeholder: { sky: ['#0c1a26', '#d98f62'], glass: '#7fa6b8', glow: '#ffd89a' },
}

export const DEFAULT_COPY = {
  conceptTag: 'Concept demo',
  heroEyebrow: 'Concept residences',
  heroTitle: '{name}',
  heroSub: '{tagline}',
  scrollHint: 'Scroll',
  exploreHint: 'Hover a floor to explore',
  exploreHintTouch: 'Tap a floor to explore',
  facts: '{floors} floors\n{residences} residences',
  floor: 'Floor',
  level: 'Level',
  levels: 'Levels',
  from: 'From',
  bed: 'bed',
  beds: 'beds',
  bath: 'bath',
  baths: 'baths',
  studio: 'Studio',
  sf: 'sf',
  sqm: 'm²',
  ft: 'ft',
  m: 'm',
  available: 'Available',
  reserved: 'Reserved',
  sold: 'Sold',
  availableCount: '{n} available',
  noneAvailable: 'None available',
  exploreResidence: 'Explore residence',
  wholeFloor: 'Entire floor',
  facing: 'Faces',
  exposure: 'Exposure',
  elevation: 'Elevation',
  tablePpsf: 'Per sq ft',
  tablePpsfM: 'Per m²',
  allExposures: 'Any exposure',
  floorPlan: 'Floor plan',
  exploreFloor: 'Explore floor',
  backToTower: 'Back to tower',
  backToTour: 'Back to the tour',
  residenceFacts: 'Residence facts',
  illustrativePlan: 'Illustrative plan · not to scale',
  illustrativeImage: 'Illustrative image',
  illustration: 'Illustration, not a photograph',
  photoPending: 'Room photograph to follow',
  askUs: 'Ask us',
  backToPlan: 'Back to floor plan',
  viewPlan: 'View floor plan',
  close: 'Close',
  rooms: 'Rooms',
  more: 'More',
  goTo: 'Go to',
  roomSize: 'Room size',
  view: 'Views',
  walk: 'Walk this residence',
  tour: 'Private Tour',
  book: 'Book a Call',
  nextFloor: 'Floor up',
  prevFloor: 'Floor down',
  amenityFloor: 'Amenity level',
  residencesTitle: 'Residences',
  residencesLede: 'Every residence, floor by floor. Choose one to step inside.',
  allBeds: 'All',
  amenitiesTitle: 'Amenities',
  amenitiesLede: '',
  contactTitle: 'See it in person',
  contactLede: 'Arrange a private tour or a call with the sales team.',
  tableLevel: 'Floor',
  tableUnit: 'Residence',
  tableBeds: 'Beds',
  tableBaths: 'Baths',
  tableSize: 'Size',
  tablePrice: 'From',
  tableView: 'View',
  tourQuestion: "I'd like a private tour of {residence} on floor {level} (unit {unit}) at {name}.",
  bookNote: 'Interested in {residence}, floor {level} (unit {unit}) at {name}.',
  tourQuestionGeneral: "I'd like a private tour of {name}.",
  bookNoteGeneral: 'Interested in a private tour of {name}.',
  navResidences: 'Residences',
  navAmenities: 'Amenities',
  navContact: 'Contact',
  builtBy: 'Built by Automaton',
  imageryPlaceholder: 'Concept demo · fictional building · illustrated placeholder imagery',
  imageryAi: 'Concept demo, AI-generated imagery',
  imageryRenders: 'Concept demo · fictional building · rendered imagery',
  imageryPhotographs: 'Photographs of the building',
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
export const merge = (base, over) => {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over
  const out = { ...base }
  for (const k of Object.keys(over)) out[k] = merge(base[k], over[k])
  return out
}

/** A building where every residence is a whole floor: `property.fullFloor: true`. */
export const isFullFloor = (p) => p?.property?.fullFloor === true

/**
 * A full-floor building is written without plates or slots: each type is the whole floor (its footprint, its
 * cutaway `image` and `alt`) and a floor names the type it uses (`plan`), its `status`, `price` and, if it
 * differs from the type's, its `view`, `name` and `blurb`. This turns that into the plates, slots and units
 * the rest of the model reads, so the page, the checks, the walk and the assistant all share one shape.
 * A file that is not full-floor comes back untouched.
 */
export function normalizeFullFloor(raw) {
  if (!isFullFloor(raw) || raw.__fullFloor) return raw
  const plates = {}
  for (const [k, t] of Object.entries(raw.types ?? {})) {
    plates[k] = { image: t.image, alt: t.alt, footprint: t.footprint, slots: { R: { type: k, origin: [0, 0], ...(t.pin ? { pin: t.pin } : {}), ...(t.hotspots ? { hotspots: t.hotspots } : {}) } } }
  }
  const floors = (raw.floors ?? []).map((f) => {
    if (!f.plan) return f
    const { plan, status, price, view, name, blurb, id, cutaway, ...rest } = f
    return { ...rest, plate: plan, ...(cutaway ? { cutaway } : {}), units: [{ id: id ?? String(f.level), slot: 'R', status, ...(price != null ? { price } : {}), ...(view ? { view } : {}), ...(name ? { name } : {}), ...(blurb ? { blurb } : {}) }] }
  })
  return { ...raw, plates, floors, __fullFloor: true }
}

/** Defaults under the file's own theme and copy. */
export const withDefaults = (p) => {
  const n = normalizeFullFloor(p)
  return { ...n, theme: merge(DEFAULT_THEME, n.theme ?? {}), copy: { ...DEFAULT_COPY, ...(n.copy ?? {}) } }
}

export const fill = (s, vars) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`))

/** The line that says what kind of imagery the page shows. The file's own `disclosure.label` wins. */
export function imageryLabel(p) {
  const c = withDefaults(p).copy
  const d = p.disclosure ?? {}
  if (d.label) return d.label
  return { placeholder: c.imageryPlaceholder, 'ai-generated': c.imageryAi, renders: c.imageryRenders, photographs: c.imageryPhotographs }[d.imagery] ?? c.imageryPlaceholder
}

const num0 = (n) => typeof n === 'number' && Number.isFinite(n)

/** Resolve the file: every unit with its type, plate, floor, rooms and where to draw its pins. */
export function indexProperty(raw) {
  const p = withDefaults(raw)
  const floors = [...p.floors].sort((a, b) => a.level - b.level)
  const fits = {}
  const units = new Map()
  const byLevel = new Map()
  for (const f of floors) {
    byLevel.set(f.level, f)
    f.resolved = []
    for (const u of f.units ?? []) {
      const plate = p.plates[f.plate]
      const slot = plate.slots[u.slot]
      const type = p.types[slot.type]
      fits[f.plate] ??= isoFit(plate.footprint)
      const { project } = fits[f.plate]
      const [ox, oy] = slot.origin
      const pct = (pt) => ({ x: +((pt[0] / CANVAS.w) * 100).toFixed(2), y: +((pt[1] / CANVAS.h) * 100).toFixed(2) })
      const rooms = type.rooms.map((r) => {
        const [rx, ry, rw, rd] = r.rect
        const explicit = slot.hotspots?.[r.id]
        const hotspot = r.image ? (explicit ?? pct(project(ox + rx + rw / 2, oy + ry + rd / 2, 1.5))) : null
        return { ...r, label: r.label ?? r.name, size: r.size ?? [rw, rd], hotspot }
      })
      let n = 0
      for (const r of rooms) r.number = r.hotspot ? ++n : null
      const [fw, fd] = type.footprint
      const corners = [[0, 0], [fw, 0], [fw, fd], [0, fd]].map(([x, y]) => project(ox + x, oy + y, 0))
      const unit = {
        id: u.id,
        level: f.level,
        slot: u.slot,
        typeKey: slot.type,
        name: u.name ?? type.name,
        fullFloor: isFullFloor(raw),
        beds: type.beds,
        baths: type.baths,
        area: type.area,
        view: u.view ?? type.view,
        exposure: type.exposure ?? [],
        elevation: num0(p.property.baseElevationFt) && num0(p.property.floorHeightFt) ? Math.round(p.property.baseElevationFt + (f.level - 1) * p.property.floorHeightFt) : null,
        ppsf: u.price != null && type.area > 0 ? Math.round(u.price / type.area) : null,
        blurb: u.blurb ?? type.blurb,
        status: u.status,
        price: u.price ?? null,
        image: f.cutaway?.image ?? plate.image,
        alt: f.cutaway?.alt ?? plate.alt,
        rooms,
        pin: slot.pin ?? pct(project(ox + fw / 2, oy + fd / 2, 0)),
        outline: slot.pin ? null : corners.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
      }
      units.set(u.id, unit)
      f.resolved.push(unit)
    }
  }
  return { p, floors, byLevel, units, levelsWithUnits: floors.filter((f) => f.resolved.length).map((f) => f.level) }
}

export function floorSummary(f) {
  const us = f.resolved ?? []
  const open = us.filter((u) => u.status === 'available')
  const prices = open.map((u) => u.price).filter((n) => n != null)
  return { units: us.length, available: open.length, from: prices.length ? Math.min(...prices) : null }
}

export function totals(ix) {
  let residences = 0
  let available = 0
  for (const f of ix.floors) {
    const s = floorSummary(f)
    residences += s.units
    available += s.available
  }
  return { floors: ix.floors.length, residences, available }
}

/** Number and length formatting for the file's locale, in feet or metres. */
export function makeFormat(p, system = 'ft') {
  const { copy } = withDefaults(p)
  const locale = p.property.locale ?? 'en-US'
  const cur = p.property.currency ?? 'USD'
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const nf1 = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 })
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: cur, maximumFractionDigits: 0 })
  const compact = new Intl.NumberFormat(locale, { style: 'currency', currency: cur, notation: 'compact', maximumFractionDigits: 2 })
  const metric = system === 'm'
  return {
    area: (sqft) => (metric ? `${nf.format(Math.round(sqft * SQFT_TO_SQM))} ${copy.sqm}` : `${nf.format(sqft)} ${copy.sf}`),
    dims: ([w, d]) => (metric ? `${nf1.format(w * FT_TO_M)} × ${nf1.format(d * FT_TO_M)} ${copy.m}` : `${nf.format(w)}′ × ${nf.format(d)}′`),
    price: (n) => money.format(n),
    priceShort: (n) => compact.format(n),
    beds: (n) => (n === 0 ? copy.studio : `${n} ${n === 1 ? copy.bed : copy.beds}`),
    baths: (n) => `${n} ${n === 1 ? copy.bath : copy.baths}`,
    status: (s) => copy[s] ?? s,
    elev: (ft) => (metric ? `${nf.format(Math.round(ft * FT_TO_M))} ${copy.m}` : `${nf.format(ft)}′`),
    ppsf: (usdPerSqft) => money.format(metric ? Math.round(usdPerSqft / SQFT_TO_SQM) : usdPerSqft),
    n: (v) => nf.format(v),
  }
}

const HEX = /^(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\))$/i
const REL = /^(?!\/|[a-z][a-z0-9+.-]*:)(?!.*\.\.)[\w\-./@]+$/i

/**
 * Check a property file. Returns { errors, warnings }. `exists(path)` is given by the
 * caller (the CLI, with the disk); without it, files are not checked.
 */
export function validate(raw, { exists } = {}) {
  const errors = []
  const warnings = []
  const err = (m) => errors.push(m)
  const warn = (m) => warnings.push(m)
  const num = (v) => typeof v === 'number' && Number.isFinite(v)
  const str = (v) => typeof v === 'string' && v.trim() !== ''
  const imagePaths = []
  const img = (where, path, alt) => {
    if (!str(path)) return err(`${where}: image path missing`)
    if (!REL.test(path)) return err(`${where}: image path must be relative and stay inside the folder ("${path}")`)
    imagePaths.push({ where, path })
    if (!str(alt)) err(`${where}: alt text missing`)
  }

  if (!isObj(raw)) return { errors: ['the file is not a JSON object'], warnings }
  if (isFullFloor(raw)) {
    for (const [tk, t] of Object.entries(raw.types ?? {})) {
      if (!str(t.image)) err(`types.${tk}: a full-floor type needs its floor-plan cutaway "image"`)
      if (!str(t.alt)) err(`types.${tk}: a full-floor type needs the cutaway's "alt" text`)
    }
    const per = new Map()
    for (const f of raw.floors ?? []) {
      if (f.plan == null) {
        if (f.units?.length || f.plate) err(`floors[${f.level}]: a full-floor building has one residence per floor: use "plan", not "plate" or "units"`)
        continue
      }
      if (f.units?.length || f.plate) err(`floors[${f.level}]: use either "plan" (a full-floor residence) or an amenity floor with a name, not both`)
      if (!raw.types?.[f.plan]) err(`floors[${f.level}].plan "${f.plan}" is not in types`)
      per.set(f.plan, (per.get(f.plan) ?? 0) + 1)
    }
    for (const tk of Object.keys(raw.types ?? {})) if (!per.has(tk)) warn(`types.${tk} is not used by any floor`)
    raw = normalizeFullFloor(raw)
  }
  const p = raw.property
  if (!isObj(p) || !str(p.name)) err('property.name missing')
  if (isObj(p) && !str(p.id)) err('property.id missing')
  if (isObj(p) && p.locale) {
    try {
      new Intl.NumberFormat(p.locale)
    } catch {
      err(`property.locale "${p.locale}" is not a locale`)
    }
  }
  if (isObj(p)) {
    for (const k of ['baseElevationFt', 'floorHeightFt']) if (p[k] != null && !(num(p[k]) && p[k] >= 0)) err(`property.${k} must be a number of feet`)
    if ((p.baseElevationFt != null) !== (p.floorHeightFt != null)) warn('property.baseElevationFt and floorHeightFt go together: elevation is shown only when both are set')
  }
  if (isObj(p) && p.currency && !/^[A-Z]{3}$/.test(p.currency)) err('property.currency must be a 3-letter code')
  if (!IMAGERY.includes(raw.disclosure?.imagery)) err(`disclosure.imagery must be one of ${IMAGERY.join(', ')}`)
  if (raw.disclosure?.concept && !str(raw.disclosure?.note)) warn('disclosure.note is empty: say what is fictional')
  if (!str(raw.booking?.site)) err('booking.site missing (the kit site id that holds the booking link and the assistant)')

  for (const [k, v] of Object.entries(raw.theme?.palette ?? {})) if (!HEX.test(String(v))) err(`theme.palette.${k} is not a colour ("${v}")`)
  if (raw.theme?.shape && !['sharp', 'soft', 'pill'].includes(raw.theme.shape)) err('theme.shape must be sharp, soft or pill')
  if (raw.theme?.caps && !['upper', 'none'].includes(raw.theme.caps)) err('theme.caps must be upper or none')
  for (const f of raw.theme?.fonts?.files ?? []) {
    if (!str(f.family) || !str(f.src) || !REL.test(f.src)) err(`theme.fonts.files: each needs family and a relative src ("${f.src}")`)
    else imagePaths.push({ where: `font ${f.family}`, path: f.src })
  }

  const h = raw.hero
  if (!isObj(h)) err('hero missing')
  else {
    img('hero', h.image, h.alt)
    if (!Array.isArray(h.size) || !h.size.every((n) => num(n) && n > 0)) err('hero.size must be [width, height] in pixels')
    const t = h.tower
    const okPair = (a) => Array.isArray(a) && a.length === 2 && a.every((n) => num(n) && n >= 0 && n <= 1) && a[0] < a[1]
    if (!isObj(t) || !okPair(t.x) || !okPair(t.y)) err('hero.tower needs x: [left, right] and y: [top, bottom], fractions of the image (0 to 1)')
    else if (t.edges && !(Array.isArray(t.edges) && t.edges.every((n, i) => num(n) && (i === 0 || n > t.edges[i - 1])))) err('hero.tower.edges must be rising fractions')
    // slabs: per edge, the photographed slab's curve as offsets (1/10000 of the image height) from that edge, sampled
    // evenly across the tower from x[0] to x[1]; floor bands on the façade follow them
    if (isObj(t) && t.slabs !== undefined) {
      const rows = Array.isArray(t.slabs) ? t.slabs.map((s) => (typeof s === 'string' ? s.trim().split(/\s+/).map(Number) : null)) : null
      if (!rows || !Array.isArray(t.edges) || rows.length !== t.edges.length || rows.some((r) => !r || r.length < 2 || r.some((v) => !Number.isFinite(v))))
        err('hero.tower.slabs needs one string of offsets per edge (at least two numbers each)')
    }
  }

  const types = raw.types ?? {}
  const plates = raw.plates ?? {}
  if (!Object.keys(types).length) err('types: no residence types')
  for (const [tk, t] of Object.entries(types)) {
    const w = `types.${tk}`
    if (!str(t.name)) err(`${w}.name missing`)
    if (!num(t.beds) || t.beds < 0) err(`${w}.beds must be a number`)
    if (!num(t.baths) || t.baths < 0) err(`${w}.baths must be a number`)
    if (!num(t.area) || t.area <= 0) err(`${w}.area (square feet) must be a number`)
    if (t.exposure != null && !(Array.isArray(t.exposure) && t.exposure.every((e) => str(e)))) err(`${w}.exposure must be a list of compass words, like ["East", "South"]`)
    if (!Array.isArray(t.footprint) || t.footprint.length !== 2 || !t.footprint.every(num)) {
      err(`${w}.footprint must be [width, depth] in feet`)
      continue
    }
    if (!Array.isArray(t.rooms) || !t.rooms.length) {
      err(`${w}.rooms missing`)
      continue
    }
    const seen = new Set()
    let views = 0
    t.rooms.forEach((r, i) => {
      const rw = `${w}.rooms[${i}]${r.id ? ` (${r.id})` : ''}`
      if (!str(r.id) || !/^[a-z0-9-]+$/.test(r.id)) err(`${rw}.id must be lowercase letters, digits and dashes`)
      else if (seen.has(r.id)) err(`${rw}: duplicate room id`)
      else seen.add(r.id)
      if (!str(r.name)) err(`${rw}.name missing`)
      if (!Array.isArray(r.rect) || r.rect.length !== 4 || !r.rect.every(num)) return err(`${rw}.rect must be [x, y, width, depth] in feet`)
      const [x, y, rw2, rd] = r.rect
      if (x < 0 || y < 0 || x + rw2 > t.footprint[0] + 0.01 || y + rd > t.footprint[1] + 0.01) err(`${rw}.rect leaves the residence footprint`)
      if (r.image) {
        views++
        img(rw, r.image, r.alt)
        if (!str(r.blurb)) warn(`${rw}: no blurb`)
      }
      if (r.bridge !== undefined) {
        const b = r.bridge
        if (!r.image) err(`${rw}.bridge needs the room to have an image (the clip ends on it)`)
        if (!str(b?.forward) || !str(b?.reverse)) err(`${rw}.bridge needs forward and reverse clips`)
        if (b?.focus !== undefined && !(Array.isArray(b.focus) && b.focus.length === 2 && b.focus.every((v) => num(v) && v >= 0 && v <= 1))) err(`${rw}.bridge.focus must be [x, y] fractions of the plate`)
        if (b?.zoom !== undefined && !(num(b.zoom) && b.zoom >= 1)) err(`${rw}.bridge.zoom must be a number of at least 1`)
      }
    })
    if (!views) warn(`${w}: no room has an image, so it has no room views`)
  }

  const floors = raw.floors
  if (!Array.isArray(floors) || !floors.length) err('floors missing')
  const ids = new Set()
  const levels = new Set()
  for (const f of floors ?? []) {
    const w = `floors[${f.level}]`
    if (!num(f.level)) {
      err('a floor has no numeric level')
      continue
    }
    if (levels.has(f.level)) err(`${w}: duplicate level`)
    levels.add(f.level)
    if (!str(f.name) && !f.units?.length) warn(`${w}: an amenity floor with no name`)
    if (!f.units?.length) continue
    const plate = plates[f.plate]
    if (!plate) {
      err(`${w}.plate "${f.plate}" is not in plates`)
      continue
    }
    if (f.cutaway) img(`${w}.cutaway`, f.cutaway.image, f.cutaway.alt)
    for (const u of f.units) {
      const uw = `unit ${u.id}`
      if (!str(u.id)) err(`${w}: a unit has no id`)
      else if (ids.has(u.id)) err(`${uw}: duplicate id`)
      else ids.add(u.id)
      if (!plate.slots?.[u.slot]) err(`${uw}: slot "${u.slot}" is not on plate "${f.plate}"`)
      if (!STATUSES.includes(u.status)) err(`${uw}: status must be ${STATUSES.join(', ')}`)
      if (u.status === 'available' && !(num(u.price) && u.price > 0)) err(`${uw}: an available unit needs a price`)
      if (u.price != null && !num(u.price)) err(`${uw}: price must be a number`)
    }
  }

  for (const [pk, pl] of Object.entries(plates)) {
    const w = `plates.${pk}`
    img(w, pl.image, pl.alt)
    if (!Array.isArray(pl.footprint) || pl.footprint.length !== 2 || !pl.footprint.every(num)) err(`${w}.footprint must be [width, depth] in feet`)
    for (const [sk, s] of Object.entries(pl.slots ?? {})) {
      if (!types[s.type]) err(`${w}.slots.${sk}.type "${s.type}" is not in types`)
      else if (Array.isArray(pl.footprint) && Array.isArray(s.origin) && Array.isArray(types[s.type].footprint)) {
        const [ox, oy] = s.origin
        const [fw, fd] = types[s.type].footprint
        if (ox + fw > pl.footprint[0] + 0.01 || oy + fd > pl.footprint[1] + 0.01 || ox < 0 || oy < 0) err(`${w}.slots.${sk}: the residence does not fit on the plate`)
      } else err(`${w}.slots.${sk}.origin must be [x, y] in feet`)
    }
  }

  for (const [i, a] of (raw.amenities ?? []).entries()) if (!str(a.name)) err(`amenities[${i}].name missing`)

  if (exists) for (const { where, path } of imagePaths) if (!exists(path)) errors.push(`${where}: file not found (${path})`)

  const stats = { images: new Set(imagePaths.map((i) => i.path)).size }
  return { errors, warnings, stats }
}

/** Every image the file asks for, with what it is for: the slot spec the tools print. */
export function slotList(raw) {
  const p = withDefaults(raw)
  const out = []
  const seen = new Map()
  const add = (s) => {
    if (seen.has(s.path)) return seen.get(s.path).usedBy.push(s.usedBy[0])
    seen.set(s.path, s)
    out.push(s)
  }
  add({ kind: 'hero', id: 'hero', path: p.hero.image, size: p.hero.size, aspect: '16:9', usedBy: ['hero'] })
  for (const [pk, pl] of Object.entries(p.plates)) add({ kind: 'cutaway', id: `plate-${pk}`, path: pl.image, size: [2400, 1500], aspect: '16:10', plate: pk, usedBy: [`plate ${pk}`] })
  for (const f of p.floors) if (f.units?.length && f.cutaway) add({ kind: 'cutaway', id: `floor-${f.level}`, path: f.cutaway.image, size: [2400, 1500], aspect: '16:10', plate: f.plate, level: f.level, usedBy: [`floor ${f.level}`] })
  for (const [tk, t] of Object.entries(p.types)) for (const r of t.rooms) if (r.image) add({ kind: 'room', id: `${tk}-${r.id}`, path: r.image, size: [2400, 1500], aspect: '16:10', type: tk, room: r, usedBy: [`${t.name} / ${r.name}`] })
  return out
}
