/**
 * Markus's requests of Dec 7 2026, written into the ledger once. Briefs use only
 * what he asked for. Status is what the repo shows: `done` only where a commit
 * landed it; work in the tree uncommitted, or with no trace, stays `queued` so
 * it can't be mistaken for done.
 */

const T = new Date(2026, 11, 7, 9).getTime()

const e = (slug, title, request, extra) => ({
  id: `seed:2026-12-07:${slug}`,
  kind: 'request',
  title,
  request,
  project: 'jarvis',
  createdAt: T,
  ...extra,
})

const done = (note, files) => ({ status: 'done', outcome: 'completed', note, files })
const UNCOMMITTED = 'Code is in the working tree but not committed or checked in the app yet.'

export const SEED = [
  // Interactions
  e('foot-e-q', 'E and Q on foot', 'Interactions: E and Q on foot.', {
    files: ['src/station/walk.tsx', 'src/station/itemwheel.ts'],
    note: UNCOMMITTED,
  }),
  e('tab-wheel', 'Tab wheel', 'Interactions: the Tab wheel.', {
    files: ['src/station/itemwheel.ts', 'src/station/wheelhud.tsx', 'src/station/wheelhud.css'],
    note: UNCOMMITTED,
  }),
  e('johnnie-walker', 'Johnnie Walker bottle', 'Interactions: the Johnnie Walker bottle.', {
    note: 'No trace of it anywhere in the code at seeding.',
  }),
  e('cart', 'Cart', 'Interactions: the cart.', {
    files: ['src/station/balconystate.ts', 'src/station/balcony.tsx'],
    note: UNCOMMITTED,
  }),
  e('fp-hands', 'First-person hands', 'Interactions: first-person hands.', done('Landed in edea6bc.', ['src/station/fphands.ts', 'docs/STATION.md'])),
  e('bong', 'Indoor bong', 'Interactions: the indoor bong.', {
    files: ['src/station/balconystate.ts', 'src/station/fphands.ts'],
    note: `${UNCOMMITTED} A bong exists on the balcony; the indoor one is not verified.`,
  }),

  // Audio, guards, UI state
  e(
    'banned-listing',
    'Banned-listing block until tomorrow',
    'Guards: the banned-listing block, on screen and in speech, until tomorrow.',
    {
      project: 'realestate',
      ...done('Landed in c1ac8ce (Ridge Rd and Furman St held until tomorrow morning, in blades and in speech). It lapses on its own.', [
        'bridge/hub/blocked.mjs',
        'bridge/hub/projectview.mjs',
        'bridge/panels.mjs',
        'bridge/hub/tools.mjs',
      ]),
    },
  ),
  e('no-auto-restart', 'Remove auto-restart', 'Guards: remove the auto-restart.', done('Landed in c1ac8ce (restarts only on his yes in that very message).', ['bridge/hub/restartguard.mjs', 'bridge/hub/tools.mjs'])),
  e('music-sync', 'Music sync', 'Audio: music sync.', done('Landed over a455521, b9bf5b6, e376493, 3d54c0c, 08a2c3f.', ['bridge/sysaudio.mjs', 'src/lib/musicsync.ts', 'src/station/beatdrive.ts'])),
  e('monitors', 'Monitors', 'UI state: the monitors.', done('Landed in bceec1f and 3d54c0c.', ['src/station/StationScene.tsx', 'src/dash/NeedsFeed.tsx'])),
  e('quiz-highlight', 'Quiz highlight', 'UI state: the quiz highlight.', done('Landed in 3a2ad35.', ['src/station/talkchat.tsx', 'src/station/liquidglass.css'])),
  e('send-now', 'Send now', 'UI state: Send now.', done('Landed in 6225160.', ['src/station/talkchat.tsx', 'src/station/talkchat.css'])),
  e('option-key', 'Option key', 'UI state: the Option key.', {
    files: ['src/lib/optionmute.ts', 'src/App.tsx'],
    note: 'A handler exists in src/App.tsx; whether this request is finished is not verified.',
  }),

  // Garage and traffic
  e(
    'garage-8',
    'Garage: 8 vehicles',
    'Garage: 8 vehicles.',
    done('Landed in 93fae17, then dc32508 (slot outlines sized per vehicle) and 69f4efb (body shapes).', ['public/garage/cars.json', 'src/station/garageroom.tsx', 'src/station/garagecars.tsx']),
  ),
  e('night-traffic', 'Night traffic', 'Traffic: night traffic.', done('Landed in 826f3ae (day and night road traffic).', ['src/station/coast.tsx'])),

  // House
  e('balcony-pool-collision', 'Balcony and pool collision', 'House: balcony and pool collision.', {
    files: ['src/station/walkphys.ts', 'src/station/terrace.tsx', 'src/station/terraceplan.ts', 'src/station/balcony.tsx', 'src/station/walk.tsx'],
    note: UNCOMMITTED,
  }),
  e('sliding-door', 'Sliding door', 'House: the sliding door.', {
    files: ['src/station/door.ts', 'src/station/balcony.tsx'],
    note: UNCOMMITTED,
  }),

  // Layout fix: a desk session, id as Markus gave it
  {
    id: 'code-mxcvqnkw',
    kind: 'desk',
    title: 'Layout fix',
    request: 'Layout fix (desk session code-mxcvqnkw).',
    project: 'jarvis',
    createdAt: T,
    status: 'died',
    outcome: 'unknown',
    note: 'Seeded by session id only: the original brief was not recorded and no trace of the session was found, so it is shown as died until someone confirms it finished.',
  },
]
