/**
 * The fleet in 3D: a parking lot seen from the air, a scroll that brings the camera down onto the
 * cars and then along them one by one, and a car view you can turn, zoom and look at from the
 * front, side, rear or through the driver's window. Phones without the power for it, Save-Data
 * and ?lite=1 get the photo mode in ui.mjs instead.
 *
 *   ?c=<company>   which company's fleet (default demo)
 *   ?lite=1        photo mode            ?night=1   start at dusk
 *   ?shot=<car>    a clean car view for posters and clips (no UI, sets window.__shot when ready)
 */
import * as UI from '/rental/ui.mjs'

const $ = UI.$
const params = new URLSearchParams(location.search)
UI.S.cid = (params.get('c') ?? 'demo').replace(/[^a-z0-9-]/g, '')
const SHOT = params.get('shot')
const touch = matchMedia('(hover: none)').matches

/* ------------------------------------------------------------------ boot */

let company
try {
  company = await UI.api.get('company')
} catch (e) {
  $('#loader-text').textContent = `Couldn't load the fleet: ${e.message}`
  throw e
}
UI.S.company = company
UI.applyBrand(company)

function wantsLite() {
  if (params.get('lite') === '1') return 'asked'
  if (navigator.connection?.saveData) return 'save-data'
  if (navigator.deviceMemory && navigator.deviceMemory < 2) return 'low-memory'
  try {
    const c = document.createElement('canvas')
    if (!(c.getContext('webgl2') || c.getContext('webgl'))) return 'no-webgl'
  } catch {
    return 'no-webgl'
  }
  return null
}
const liteReason = SHOT ? null : wantsLite()
const showPhotos = (id) => UI.details(company.fleet.find((v) => v.id === id))
// wired before the 3D starts loading: the opening's Browse the fleet, the fleet list, Reserve and the
// dialogs work while it loads. A car chosen to "see in 3D" meanwhile is shown at once by its photo, with
// its booking panel, and the garage takes over from the photo once it has loaded. A quiet choice (the car
// changed inside Reserve) opens nothing and leaves the focus where it is: a photo already holding follows it.
let waiting = null
UI.wire({ select: (id, { quiet } = {}) => {
  const car = company.fleet.find((v) => v.id === id)
  if (quiet && !UI.holding()) return
  waiting = id
  UI.showCar(car)
  UI.hold(car)
} })
// Escape while the photo waits for the 3D: the choice is dropped, the opening comes back with the focus on
// Browse the fleet, and the 3D opens nothing when it arrives (once it has, lot.mjs's Escape leaves the car)
const dropWaiting = (e) => {
  if (e.key !== 'Escape' || !waiting || !UI.holding(waiting) || document.querySelector('dialog[open]')) return
  waiting = null
  UI.unhold()
  UI.showCar(null)
  document.querySelector('.hero-cta')?.focus({ preventScroll: true })
}
addEventListener('keydown', dropWaiting)
if (liteReason) {
  UI.S.onSelect = showPhotos
  UI.lite(liteReason)
} else {
  if (SHOT) document.body.classList.add('shot')
  try {
    await import('/rental/lot.mjs')
    removeEventListener('keydown', dropWaiting)
    if (waiting && UI.holding(waiting)) UI.S.onSelect(waiting)   // only while its photo still holds
  } catch (e) {
    // the 3D garage failed (no WebGL context, a script that didn't load): the photo mode keeps the fleet,
    // the gallery and booking usable
    console.error('3D garage failed, showing the photo mode', e)
    removeEventListener('keydown', dropWaiting)
    document.body.classList.remove('car-mode', 'has-panel', 'shot')
    UI.S.onSelect = showPhotos
    UI.lite('3d-failed')
    const held = waiting && UI.holding(waiting)
    UI.unhold()
    if (held && !document.querySelector('dialog[open]')) showPhotos(waiting)
  }
}
