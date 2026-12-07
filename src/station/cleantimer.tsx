import { useEffect, useState } from 'react'

/**
 * A plain countdown for the Clean view's top bar: click to start or pause
 * 25 minutes, ↺ to start over. It is kept in this browser (the time it ends,
 * or what was left when paused), so a reload doesn't lose it, and when it
 * reaches zero it turns amber. No sound: it never talks over JARVIS.
 */

const KEY = 'jarvis.station.timer'
const FULL = 25 * 60_000
type Timer = { end: number | null; left: number }

const read = (): Timer => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<Timer>
    if (typeof v.left === 'number' && v.left >= 0 && v.left <= FULL * 4) return { end: typeof v.end === 'number' ? v.end : null, left: v.left }
  } catch {
    // none saved
  }
  return { end: null, left: FULL }
}

const mmss = (ms: number) => {
  const s = Math.ceil(ms / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function CleanTimer() {
  const [timer, setTimer] = useState(read)
  const [now, setNow] = useState(() => Date.now())
  const running = timer.end !== null
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [running])
  const left = running ? Math.max(0, timer.end! - now) : timer.left
  const done = running && left === 0
  const save = (t: Timer) => {
    localStorage.setItem(KEY, JSON.stringify(t))
    setNow(Date.now())
    setTimer(t)
  }
  const toggle = () => {
    if (done) save({ end: null, left: FULL })
    else if (running) save({ end: null, left })
    else save({ end: Date.now() + (left || FULL), left })
  }
  const started = running || left < FULL
  return (
    <span className={`st-timer${running ? ' on' : ''}${done ? ' done' : ''}`}>
      <button type="button" onClick={toggle} title={done ? 'Time is up: click to reset' : running ? 'Pause the timer' : 'Start a 25 minute timer'} aria-label="Timer">
        <span className="mono">{mmss(left)}</span>
      </button>
      {started && !done && (
        <button type="button" className="st-timer-reset" onClick={() => save({ end: null, left: FULL })} title="Reset the timer" aria-label="Reset the timer">
          ↺
        </button>
      )}
    </span>
  )
}
