import { useEffect, useRef } from 'react'
import { floorBeat, shareAudio, useMusicSync, type MusicStatus } from '../lib/musicsync'
import { useStation } from '../station/stationStore'
import './beatdock.css'

/**
 * The music sync readout, in the corner while it is on (it is off by default
 * and not drawn at all until he switches it on in Settings): a dot that
 * flashes on every beat and the tempo it found, with a Hide button. There is
 * nothing to set: the tempo and the beat are found from the music. Hidden, the
 * sync keeps running; Settings brings the readout back.
 *
 * A live level meter shows the sound is arriving, and when it is not a plain
 * line says why (with a button to fix it). In Clean view and Focus the dot,
 * the meter and the tempo stay; the buttons go.
 */

const SAY: Partial<Record<MusicStatus, string>> = {
  quiet: 'No audio heard',
  muted: 'Mic is muted, no tab shared',
  denied: 'Mic blocked by the browser',
  blocked: 'Click anywhere to start audio',
  opening: 'Opening the mic…',
  paused: 'Paused while talking',
}
/** What is worth saying while the view is clean: only the things that mean no beat is coming. */
const PROBLEM: MusicStatus[] = ['quiet', 'muted', 'denied', 'blocked']

export function BeatDock() {
  const on = useMusicSync((s) => s.on)
  const hidden = useMusicSync((s) => s.hidden)
  const bpm = useMusicSync((s) => s.bpm)
  const locked = useMusicSync((s) => s.locked)
  const status = useMusicSync((s) => s.status)
  const setHidden = useMusicSync((s) => s.setHidden)
  const setMic = useMusicSync((s) => s.setMic)
  const compact = useStation((s) => s.intro === 'done' && (s.clean || s.focus))
  const dot = useRef<HTMLSpanElement>(null)
  const meter = useRef<HTMLSpanElement>(null)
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
        dot.current.style.boxShadow = `0 0 ${6 + 20 * k}px #00e5ff`
      }
      if (meter.current) meter.current.style.transform = `scaleX(${floorBeat.level})`
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [shown])
  if (!shown) return null
  return (
    <aside className={`beatdock${compact ? ' is-compact' : ''}`} aria-label="Music sync">
      <span className="bd-dot" ref={dot} />
      <b className="bd-bpm mono">{locked && bpm > 0 ? bpm : '—'}</b>
      <span className="bd-unit">BPM</span>
      <span className="bd-meter" title="What the sync is hearing">
        <span ref={meter} />
      </span>
      {!compact && (
        <button className="bd-hide" onClick={() => setHidden(true)} title="Hide this. The sync keeps running; Settings brings it back">
          Hide
        </button>
      )}
      {SAY[status] && (!compact || PROBLEM.includes(status)) && (
        <span className="bd-say" role="status">
          {SAY[status]}
          {!compact && status === 'muted' && (
            <button className="bd-act" onClick={() => setMic(true)} title="Let music listen through the microphone while JARVIS's own mic is muted">
              Use the mic
            </button>
          )}
          {!compact && (status === 'muted' || status === 'quiet' || status === 'denied') && (
            <button className="bd-act" onClick={() => void shareAudio()} title="Share the tab the music is playing in">
              Share a tab
            </button>
          )}
        </span>
      )}
    </aside>
  )
}
