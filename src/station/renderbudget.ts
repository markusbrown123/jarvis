import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { useStation } from './stationStore'

/** What the room is drawing right now, for the Settings health readout. */
export const renderStats = { fps: 0, cap: 0, drawing: false, frames: 0 }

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
  const [idle, setIdle] = useState(false)
  // Cinematic is for watching, and walking needs every frame.
  const watching = mode === 'cinematic' || mode === 'walk' || VOICE_BUSY.has(phase)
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
