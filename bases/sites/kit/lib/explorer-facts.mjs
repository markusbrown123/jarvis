/**
 * The assistant's facts for a property explorer, written out of its property.json and nothing
 * else: change the file and the assistant changes with it. Nothing here is invented.
 */
import { indexProperty, totals, makeFormat, isFullFloor } from '../public/explorer/model.mjs'

export function explorerFacts(raw) {
  const ix = indexProperty(raw)
  const f = makeFormat(raw, 'ft')
  const t = totals(ix)
  const p = raw.property
  const out = []
  out.push(`${p.name}${p.location ? `, ${p.location}` : ''}. ${t.floors} floors, ${t.residences} residences, ${t.available} of them available now.${p.developer ? ` Developer: ${p.developer}.` : ''}`)
  const full = isFullFloor(raw)
  if (full) out.push('Every residence is a whole floor: one residence per floor, so the floor number is the residence. The unit id is the floor number.')
  if (raw.disclosure?.note) out.push(`IMPORTANT: ${raw.disclosure.note}`)
  if (p.tagline) out.push(p.tagline)

  out.push('\nRESIDENCE TYPES')
  for (const [key, ty] of Object.entries(raw.types)) {
    const units = [...ix.units.values()].filter((u) => u.typeKey === key)
    const open = units.filter((u) => u.status === 'available' && u.price != null)
    const levels = units.map((u) => u.level)
    const price = open.length ? ` From ${f.price(Math.min(...open.map((u) => u.price)))} to ${f.price(Math.max(...open.map((u) => u.price)))}.` : ' None available now.'
    out.push(`- ${ty.name}: ${f.beds(ty.beds)}, ${f.baths(ty.baths)}, ${f.area(ty.area)}${ty.view ? `, views: ${ty.view}` : ''}. Floors ${Math.min(...levels)} to ${Math.max(...levels)}; ${open.length} available.${price} ${ty.blurb ?? ''}`.trim())
  }

  out.push('\nAVAILABLE RESIDENCES (unit, floor, price from)')
  for (const fl of ix.floors) for (const u of fl.resolved ?? []) if (u.status === 'available') out.push(`- ${u.id}: ${u.name}, floor ${u.level}, ${f.beds(u.beds)}, ${f.baths(u.baths)}, ${f.area(u.area)}, from ${f.price(u.price)}${full && u.view ? `, faces ${u.view}` : ''}`)
  out.push('Reserved and sold residences are not listed. No other prices are known.')

  out.push('\nFLOORS WITHOUT RESIDENCES')
  for (const fl of ix.floors) if (!(fl.resolved ?? []).length) out.push(`- Floor ${fl.level}: ${fl.name ?? 'common area'}${fl.blurb ? `. ${fl.blurb}` : ''}`)

  if (raw.amenities?.length) {
    out.push('\nAMENITIES')
    for (const a of raw.amenities) out.push(`- ${a.name}${a.level ? ` (floor ${a.level})` : ''}${a.blurb ? `: ${a.blurb}` : ''}`)
  }

  const rooms = [...new Set(Object.values(raw.types).flatMap((ty) => ty.rooms.filter((r) => r.image).map((r) => r.name)))]
  out.push(`\nTHE PAGE: visitors scroll the tower, hover or tap a floor to see ${full ? 'its residence' : 'its residences'}, step into ${full ? 'the whole-floor plan' : 'a floor plan'}, and open room views (${rooms.join(', ')}). The Private Tour and Book a Call buttons arrange a visit.`)
  out.push('Nothing else is known: not completion dates, fees, taxes, financing, parking or floor-by-floor differences beyond what is listed. For those, offer to have the sales team follow up.')
  return out.join('\n')
}
