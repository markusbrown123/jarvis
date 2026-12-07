import { useStore } from '../store'
import * as sfx from './sfx'
import { diag, reconnectVoice } from './voice'

/**
 * Once he has started, he stays started: the page never goes back to a
 * "press Start" screen on its own. What can still fall asleep under a running
 * page is the audio engine (the browser suspends it after the Mac sleeps or the
 * tab is hidden) and the microphone (permission or device lost until a
 * gesture), so the first interaction, the tab coming back or the network
 * returning wakes both. The microphone only if it is meant to be on: muted
 * stays muted.
 */

const STARTED_KEY = 'jarvis.started'

/** Whether he has ever been started on this device, so a reload doesn't greet him with a start screen again. */
export function hasStarted(): boolean {
  try {
    return localStorage.getItem(STARTED_KEY) === '1'
  } catch {
    return false
  }
}

/** What waking does, split out so it can be exercised without a page. */
export async function wake() {
  const s = useStore.getState()
  if (s.phase === 'offline' || s.phase === 'boot') return
  if (!sfx.soundAllowed()) await sfx.probeSound()
  if (sfx.soundAllowed() && s.soundLocked) s.setSoundLocked(false)
  const micDown = s.micArmed && !s.wispr && !diag.running
  if (micDown) reconnectVoice()
}

let armed = false

/** Called once he is up: remember it, and keep him awake from here on. */
export function keepAwake() {
  try {
    localStorage.setItem(STARTED_KEY, '1')
  } catch {
    /* private mode: a reload just starts the way it always did */
  }
  if (armed) return
  armed = true
  const go = () => void wake()
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, go, { capture: true, passive: true })
  for (const ev of ['focus', 'pageshow', 'online']) window.addEventListener(ev, go)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && go())
  // Between gestures too: an engine that was suspended while the tab sat in view comes back without a click where the browser allows it.
  setInterval(() => document.visibilityState === 'visible' && !sfx.soundAllowed() && go(), 5000)
}
