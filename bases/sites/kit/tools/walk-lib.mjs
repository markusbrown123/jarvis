// Pure helpers for tools/walk.mjs, kept apart so the tests can use them without touching the disk.
import { join } from 'node:path'

const IMG = /\.(jpe?g|png|webp)$/i

/** Where a clip comes from: the paid Kling clip when it is on disk, else the free draft crossfade. */
export function clipSource(num, { kling, work }, exists) {
  const k = kling && join(kling, `t-${num}.mp4`)
  if (k && exists(k)) return { from: k, kind: 'kling' }
  const d = work && join(work, `draft-t-${num}.mp4`)
  if (d && exists(d)) return { from: d, kind: 'draft' }
  return null
}

/** The disclosure note after staging: names Kling when real clips were copied, keeps the rest of the wording. */
export function klingNote(note, kling, total) {
  if (!kling) return note
  const said = kling >= total ? 'The video transitions are Kling start/end-frame clips (Higgsfield).' : `${kling} of ${total} video transitions are Kling start/end-frame clips (Higgsfield); the rest are free draft crossfades.`
  const old = /The video transitions are free draft crossfades, not Kling clips\.|\d+ of \d+ video transitions are Kling[^.]*\.|The video transitions are Kling start\/end-frame clips \(Higgsfield\)\./
  return old.test(note) ? note.replace(old, said) : `${note} ${said}`.trim()
}

/**
 * A tour for photos that have just arrived: one room per photo, in file order, walked straight through.
 * Names and descriptions are placeholders for someone to fill in after looking at each photo, and the tour
 * says so (needsNaming) until they have. The tour's id, name, place, facts and source are kept.
 */
export function scaffoldTour(tour, files) {
  const byStem = new Map()
  for (const f of files.filter((f) => IMG.test(f))) {
    const stem = f.replace(/\.[^.]+$/, '')
    if (!byStem.has(stem) || /\.webp$/i.test(byStem.get(stem))) byStem.set(stem, f)
  }
  const photos = [...byStem.values()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  if (!photos.length) return null
  const folder = `media/${tour.id}`
  const nodes = photos.map((f, i) => ({
    id: `room-${i + 1}`,
    level: 'main',
    name: `Room ${i + 1}`,
    image: `${folder}/${f}`,
    alt: `Listing photo ${i + 1} (needs a description)`,
    blurb: '',
    at: [+(10 + (80 * i) / Math.max(1, photos.length - 1)).toFixed(1), 50],
    needsNaming: true,
    links: i + 1 < photos.length ? { forward: `room-${i + 2}` } : {},
  }))
  const { clips, ...rest } = tour
  return {
    ...rest,
    disclosure: { label: 'Internal practice sample', note: `Built from the listing's own photos to test the walk, in photo order. The photos belong to the listing's agent and photographer, so this is not published and not for outreach. Rooms are not named yet.` },
    levels: [{ id: 'main', name: 'Inside', blurb: 'The rooms the photos cover, in photo order.', entry: nodes[0].id }],
    start: nodes[0].id,
    nodes,
  }
}
