import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { useStation } from './stationStore'

/** What the room is drawing right now, for the Settings health readout. */
export const renderStats = { fps: 0, cap: 0, drawing: false, frames: 0 }

/** How much the room has been asked to shed because frames ran slow: 0 is the full look, 1 and 2 drop the cheapest things first (perf.tsx). */
export const adapt = { level: 0 }

/** True while the tab is not on screen, so the room can stop drawing for nobody. */
export function useTabHidden(): boolean {
  const [hidden, setHidden] = useState(document.hidden)
  useEffect(() => {
    const on = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return hidden
}

/** With nobody at the keyboard for this long, and JARVIS not working, the room drops to IDLE_FPS. */
const IDLE_AFTER_MS = 90_000
export const IDLE_FPS = 15

const VOICE_BUSY = new Set(['waking', 'listening', 'thinking', 'tooling', 'speaking'])

let lastInput = Date.now()
let inputBound = false
const bindInput = () => {
  if (inputBound) return
  inputBound = true
  const mark = () => {
    lastInput = Date.now()
  }
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, mark, { passive: true })
}

/** The frame rate the room is held to: 0 for the display's own, IDLE_FPS when nobody is looking or talking. */
export function useRenderCap(): number {
  const phase = useStore((s) => s.phase)
  const mode = useStation((s) => s.mode)
  const film = useStation((s) => s.idleCine !== 'off')
  const [idle, setIdle] = useState(false)
  // Cinematic and the idle film are for watching (the film starts after no input, so it would otherwise hit this cap), and walking needs every frame.
  const watching = mode === 'cinematic' || mode === 'walk' || film || VOICE_BUSY.has(phase)
  useEffect(() => {
    bindInput()
    const check = () => setIdle(!watching && Date.now() - lastInput > IDLE_AFTER_MS)
    check()
    const t = setInterval(check, 2000)
    const wake = () => setIdle(false)
    for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, wake, { passive: true })
    return () => {
      clearInterval(t)
      for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) window.removeEventListener(ev, wake)
    }
  }, [watching])
  return idle ? IDLE_FPS : 0
}
