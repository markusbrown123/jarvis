import { useEffect, useRef } from 'react'
import { floorBeat, useMusicSync } from '../lib/musicsync'
import './beatdock.css'

/**
 * The music sync readout, in the corner while it is on (it is off by default
 * and not drawn at all until he switches it on in Settings): a dot that
 * flashes on every beat and the tempo it found, with a Hide button. There is
 * nothing to set: the tempo and the beat are found from the music. Hidden, the
 * sync keeps running; Settings brings the readout back.
 */

export function BeatDock() {
  const on = useMusicSync((s) => s.on)
  const hidden = useMusicSync((s) => s.hidden)
  const bpm = useMusicSync((s) => s.bpm)
  const locked = useMusicSync((s) => s.locked)
  const setHidden = useMusicSync((s) => s.setHidden)
  const dot = useRef<HTMLSpanElement>(null)
  const shown = on && !hidden
  useEffect(() => {
    if (!shown) return
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const k = floorBeat.live ? floorBeat.flash : 0
      if (dot.current) {
        dot.current.style.opacity = String(0.18 + 0.82 * k)
        dot.current.style.transform = `scale(${1 + 0.5 * k})`
      }
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [shown])
  if (!shown) return null
  return (
    <aside className="beatdock" aria-label="Music sync">
      <span className="bd-dot" ref={dot} />
      <b className="bd-bpm mono">{locked && bpm > 0 ? bpm : '—'}</b>
      <span className="bd-unit">BPM</span>
      <button className="bd-hide" onClick={() => setHidden(true)} title="Hide this. The sync keeps running; Settings brings it back">
        Hide
      </button>
    </aside>
  )
}
