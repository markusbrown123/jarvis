import { useEffect } from 'react'
import type { Vector3 } from 'three'
import { useStore } from '../store'
import { useHub } from '../hub/client'
import { hands } from '../lib/hands'
import { idleCineOn, idleCineSeconds } from '../lib/idlecine'
import { useStation } from './stationStore'

/** Where the OrbitControls looked before the cinematic, for CameraRig to aim them at again once the camera is back (cinema.tsx sets it). */
export const IDLE_POSE = { target: null as Vector3 | null }

/**
 * The idle cinematic's timer: after the Settings delay (default 90 s) with no pointer, key, touch, wheel, hand or voice activity,
 * and JARVIS neither speaking, working nor waiting on Markus, the station turns to a film (cinema.tsx). Any input, his voice,
 * a question or Needs card, or leaving the desk brings the normal view back. Never touches the microphone or speech.
 */
export function useIdleCine() {
  useEffect(() => {
    let timer = 0
    let at = ''
    const arm = () => {
      window.clearTimeout(timer)
      if (!idleCineOn()) return
      timer = window.setTimeout(() => {
        const st = useStation.getState()
        const app = useStore.getState()
        const busy = app.phase !== 'dormant' || app.surveys.length > 0 || st.needsOpen || hands.length > 0 || useHub.getState().code.sessions.some((x) => x.state === 'approval')
        if (busy || st.intro !== 'done' || st.screen || st.mode !== 'talk' || st.idleCine !== 'off') return arm()
        st.setIdleCine('on')
      }, idleCineSeconds() * 1000)
    }
    const wake = () => {
      const st = useStation.getState()
      if (st.idleCine === 'on') st.setIdleCine('back')
      arm()
    }
    // The browser repeats a pointer event, same place, when the page under a still cursor changes: that is not Markus moving.
    const onPointerMove = (e: PointerEvent) => {
      const here = `${e.clientX},${e.clientY}`
      if (here === at) return
      at = here
      wake()
    }
    const others = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const
    for (const n of others) window.addEventListener(n, wake, { capture: true, passive: true })
    window.addEventListener('pointermove', onPointerMove, { capture: true, passive: true })
    const watchHands = window.setInterval(() => {
      if (hands.length > 0) wake()
    }, 400)
    const offStation = useStation.subscribe((s, prev) => {
      if (s.idleCine === 'on' && (s.mode !== 'talk' || s.screen || s.needsOpen)) s.setIdleCine('back')
      if (s.mode !== prev.mode || s.needsOpen !== prev.needsOpen || s.focus !== prev.focus) arm()
    })
    const offApp = useStore.subscribe((s, prev) => {
      if (s.phase !== prev.phase || s.surveys.length > prev.surveys.length) wake()
    })
    arm()
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(watchHands)
      for (const n of others) window.removeEventListener(n, wake, true)
      window.removeEventListener('pointermove', onPointerMove, true)
      offStation()
      offApp()
      useStation.getState().setIdleCine('off')
    }
  }, [])
}
