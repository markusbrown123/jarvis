import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { floorBeat, shareAudio, useMusicSync, type MusicStatus } from '../lib/musicsync'
import './beatdock.css'

/**
 * Music sync, in two parts. `MusicButton` sits in the top bar (and stays there
 * in Clean view): a pill that switches the sync on and off and shows it
 * working: a dot that flashes on every beat, the tempo it found and a live
 * level meter. On by default; nothing to set, the tempo and the beat are found
 * from the music. `BeatDock` is only the prompt: when no sound is arriving, a
 * glass note under the top bar says why in plain words, with the button that
 * fixes it. It never shows while the music is fine.
 */

const SAY: Partial<Record<MusicStatus, { head: string; body: string }>> = {
  quiet: { head: 'No sound reaching the beat sync', body: 'Play something, or share the tab it is playing in.' },
  muted: { head: 'The microphone is muted, so the beat sync cannot hear the music', body: 'Let it listen through the microphone, or share the tab the music is playing in.' },
  denied: { head: 'The browser is blocking the microphone', body: 'Allow it from the address bar and this picks up by itself, or share the tab instead.' },
  blocked: { head: 'Audio is waiting for a click', body: 'Click anywhere to start it.' },
}

/** The top-bar pill: beat dot, name, tempo and level meter. */
export function MusicButton() {
  const on = useMusicSync((s) => s.on)
  const bpm = useMusicSync((s) => s.bpm)
  const locked = useMusicSync((s) => s.locked)
  const status = useMusicSync((s) => s.status)
  const setOn = useMusicSync((s) => s.setOn)
  const setHidden = useMusicSync((s) => s.setHidden)
  const dot = useRef<HTMLSpanElement>(null)
  const meter = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!on) return
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const k = floorBeat.live ? floorBeat.pulse : 0
      if (dot.current) {
        dot.current.style.opacity = String(0.35 + 0.65 * k)
        dot.current.style.transform = `scale(${1 + 0.6 * k})`
      }
      if (meter.current) meter.current.style.transform = `scaleX(${floorBeat.level})`
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [on])
  const problem = on && Boolean(SAY[status])
  return (
    <button
      className={`m-music${on ? ' on' : ''}${problem ? ' warn' : ''}`}
      onClick={() => {
        setOn(!on)
        if (!on) setHidden(false)
      }}
      aria-pressed={on}
      title={on ? 'Music sync is on: the room beats to the music and finds the tempo by itself. Click to turn it off' : 'Music sync is off. Click to let the room beat to the music'}
    >
      <span className="mm-dot" ref={dot} />
      <span className="mm-name">Music</span>
      {on && <b className="mm-bpm">{locked && bpm > 0 ? bpm : '–'}</b>}
      {on && (
        <span className="mm-meter" aria-hidden>
          <span ref={meter} />
        </span>
      )}
    </button>
  )
}

/** The prompt: only while music sync is on and no sound is arriving. */
export function BeatDock() {
  const on = useMusicSync((s) => s.on)
  const hidden = useMusicSync((s) => s.hidden)
  const status = useMusicSync((s) => s.status)
  const note = useMusicSync((s) => s.note)
  const setMic = useMusicSync((s) => s.setMic)
  const [seen, setSeen] = useState<MusicStatus | null>(null)
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const say = SAY[status]
  const shown = on && !hidden && Boolean(say) && seen !== status
  // Hangs under the Music pill it is about, kept on screen.
  useLayoutEffect(() => {
    if (!shown) return
    const place = () => {
      const r = document.querySelector('.m-music')?.getBoundingClientRect()
      if (!r) return setAt(null)
      setAt({ top: Math.round(r.bottom + 10), left: Math.round(Math.max(12, Math.min(window.innerWidth - 372, r.left + r.width / 2 - 180))) })
    }
    place()
    window.addEventListener('resize', place)
    const t = window.setInterval(place, 1000)
    return () => {
      window.removeEventListener('resize', place)
      window.clearInterval(t)
    }
  }, [shown])
  // A new problem shows again even after the last one was dismissed.
  useEffect(() => {
    if (say) setSeen((was) => (was === status ? was : null))
  }, [status, say])
  if (!shown || !say) return null
  return (
    <aside className="beatprompt" role="status" aria-label="Music sync" style={at ? { top: at.top, left: at.left } : undefined}>
      <div className="bp-text">
        <b>{say.head}</b>
        <span>{note || say.body}</span>
      </div>
      <div className="bp-actions">
        {status === 'muted' && (
          <button className="bp-primary" onClick={() => setMic(true)} title="Let music listen through the microphone while JARVIS's own mic is muted">
            Use the microphone
          </button>
        )}
        {status !== 'blocked' && (
          <button className={status === 'muted' ? '' : 'bp-primary'} onClick={() => void shareAudio()} title="Share the tab the music is playing in">
            Share a tab
          </button>
        )}
        <button className="bp-quiet" onClick={() => setSeen(status)}>
          Dismiss
        </button>
      </div>
    </aside>
  )
}
