// Pure helpers for tools/walk.mjs, kept apart so the tests can use them without touching the disk.
import { join } from 'node:path'

const IMG = /\.(jpe?g|png|webp)$/i

/** Where a clip comes from: the paid Kling clip when it is on disk, else the free draft crossfade. */
export function clipSource(num, { kling, work, control }, exists) {
  const k = kling && join(kling, `t-${num}.mp4`)
  if (k && exists(k)) return { from: k, kind: 'kling' }
  const c = control && join(control, `t-${num}.mp4`)
  if (c && exists(c)) return { from: c, kind: 'draft' }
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

/** The disclosure note once free draft crossfades exist where the note said there were no clips; a note that says anything else is left alone. */
export function draftNote(note, drafts) {
  const none = /No transition clips yet, so rooms change with a plain cut\./
  return drafts && none.test(note) ? note.replace(none, 'The video transitions are free draft crossfades, not Kling clips.') : note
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

/**
 * The pairs worth a Kling transition in a tour whose rooms form a graph: each room's "forward" link, which is
 * the continuous walk (left, right and up are cuts or level changes). Rooms are laid out as chains for
 * transitions.py, which pairs neighbouring stills in listing order; a chain break is "cut_before". The
 * transition index transitions.py gives a pair is the position of its start still (1-based), so the clip
 * names it will write (t-NN.mp4) and the tour's clip keys ("from>to") can be derived here, with no guessing.
 */
export function chainPlan(tour) {
  const byId = new Map(tour.nodes.map((n) => [n.id, n]))
  const next = new Map()
  const hasIn = new Set()
  for (const n of tour.nodes) {
    const to = n.links?.forward
    if (to && byId.has(to) && to !== n.id) {
      next.set(n.id, to)
      hasIn.add(to)
    }
  }
  const heads = tour.nodes.filter((n) => next.has(n.id) && !hasIn.has(n.id)).map((n) => n.id)
  const shots = []
  const clips = {}
  const seen = new Set()
  for (const h of heads) {
    let cur = h
    let first = true
    while (cur) {
      const n = byId.get(cur)
      shots.push({ file: n.image.split('/').pop(), room: n.name, ...(first && shots.length ? { cut_before: true } : {}) })
      const to = next.get(cur)
      if (to) clips[`${cur}>${to}`] = shots.length
      seen.add(cur)
      first = false
      if (!to || seen.has(to)) {
        if (to) shots.push({ file: byId.get(to).image.split('/').pop(), room: byId.get(to).name })
        break
      }
      cur = to
    }
  }
  return { shots, clips: Object.fromEntries(Object.entries(clips).map(([k, i]) => [k, `media/${tour.id}/t-${String(i).padStart(2, '0')}.mp4`])) }
}
