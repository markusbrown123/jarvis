import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { floorBeat, openSpotifyWeb, shareAudio, tapBeat, unTapBeat, useMusicSync, type MusicStatus } from '../lib/musicsync'
import { addTap, TAP_IDLE_MS } from '../lib/taptempo'
import './beatdock.css'

/**
 * Music sync, in two parts. `MusicButton` sits in the top bar (and stays there
 * in Clean view): a pill that switches the sync on and off and shows it
 * working: a dot that flashes on every beat, the tempo it found and a live
 * level meter. On by default; nothing to set, the tempo and the beat are found
 * from the music. `BeatDock` is only the prompt: when no sound is arriving, a
 * glass note under the top bar says why in plain words, with the button that
 * fixes it. It never shows while the music is fine. Hovering or clicking the
 * pill opens a small frosted popover under it: Tap tempo with the live tempo,
 * Reset, and the on/off switch.
 */

const SAY: Partial<Record<MusicStatus, { head: string; body: string }>> = {
  quiet: { head: 'No sound reaching the beat sync', body: 'Play something, or share the tab it is playing in.' },
  muted: { head: 'The microphone is muted, so the beat sync cannot hear the music', body: 'Let it listen through the microphone, or share the tab the music is playing in.' },
  denied: { head: 'The browser is blocking the microphone', body: 'Allow it from the address bar and this picks up by itself, or share the tab instead.' },
  blocked: { head: 'Audio is waiting for a click', body: 'Click anywhere to start it.' },
}

const SAY_SYSTEM = { head: 'JARVIS cannot hear what the Mac plays yet', body: 'Allow Screen & System Audio Recording for the app that runs JARVIS.' }
const SAY_NOTHING = { head: 'Nothing playing on this Mac', body: 'Play something and the room beats to it.' }

/** The top-bar pill: beat dot, name, tempo and level meter. */
export function MusicButton() {
  const on = useMusicSync((s) => s.on)
  const half = useMusicSync((s) => s.half)
  const setHalf = useMusicSync((s) => s.setHalf)
  const bpm = useMusicSync((s) => s.bpm)
  const locked = useMusicSync((s) => s.locked)
  const status = useMusicSync((s) => s.status)
  const setOn = useMusicSync((s) => s.setOn)
  const setHidden = useMusicSync((s) => s.setHidden)
  const tab = useMusicSync((s) => s.tab)
  const system = useMusicSync((s) => s.system)
  const dot = useRef<HTMLSpanElement>(null)
  const meter = useRef<HTMLSpanElement>(null)
  const pill = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const hold = () => window.clearTimeout(timer.current)
  const later = (to: boolean, ms: number) => {
    hold()
    timer.current = window.setTimeout(() => setOpen(to), ms)
  }
  useEffect(() => hold, [])
  // Under the pill, centred on it, kept on screen.
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const r = pill.current?.getBoundingClientRect()
      if (!r) return setAt(null)
      setAt({ top: Math.round(r.bottom + 8), left: Math.round(Math.max(12, Math.min(window.innerWidth - POP_W - 12, r.left + r.width / 2 - POP_W / 2))) })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open])
  // A click anywhere else, or Escape, closes it.
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      const n = e.target as Node
      if (!pill.current?.contains(n) && !pop.current?.contains(n)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const toggle = () => {
    setOn(!on)
    if (!on) setHidden(false)
  }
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
  const sysDenied = system === 'denied' && !tab
  const warning = sysDenied ? SAY_SYSTEM : status === 'quiet' && system === 'running' ? SAY_NOTHING : SAY[status]
  return (
    <>
    <button
      ref={pill}
      className={`m-music${on ? ' on' : ''}${problem ? ' warn' : ''}`}
      onClick={() => {
        hold()
        toggle()
        setOpen(true)
      }}
      onPointerEnter={() => later(true, 120)}
      onPointerLeave={() => later(false, 250)}
      aria-pressed={on}
      aria-expanded={open}
      title={
        open
          ? undefined
          : on
          ? `${problem && warning ? `${warning.head}. ${warning.body} ` : ''}Music sync is on: the room beats to the music and finds the tempo by itself. Click to turn it off`
          : 'Music sync is off. Click to let the room beat to the music'
      }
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
    {open &&
      at &&
      createPortal(
        <div ref={pop} className="tt-pop" style={at} role="dialog" aria-label="Music tempo" onPointerEnter={hold} onPointerLeave={() => later(false, 250)}>
          {on && <TapTempo bpm={locked && bpm > 0 ? bpm : 0} />}
          <button className="tt-switch" role="switch" aria-checked={on} onClick={toggle}>
            <span>Music sync</span>
            <i aria-hidden />
          </button>
          {on && (
            <button
              className="tt-switch"
              role="switch"
              aria-checked={half}
              onClick={() => setHalf(!half)}
              title="Pulse on every other beat (the one and the three), for slow-feeling music like jazz"
            >
              <span>Half time</span>
              <i aria-hidden />
            </button>
          )}
        </div>,
        document.body,
      )}
    {on && !tab && system !== 'running' && (
      <button className="m-music-tab" onClick={() => void shareAudio()} title="Share the browser tab the music is playing in (for Spotify: the web player, open.spotify.com)">
        Sync to a tab
      </button>
    )}
    </>
  )
}

const POP_W = 236

/** Tap in time with the music: the tempo from the last taps, and each tap becomes the one count. */
function TapTempo({ bpm }: { bpm: number }) {
  const taps = useRef<number[]>([])
  const idle = useRef(0)
  const [live, setLive] = useState(0)
  const [tapped, setTapped] = useState(false)
  const [flash, setFlash] = useState(0)
  useEffect(() => () => window.clearTimeout(idle.current), [])
  const tap = (stamp: number) => {
    const r = addTap(taps.current, (stamp > 0 ? stamp : performance.now()))
    taps.current = r.taps
    setLive(r.bpm)
    setTapped(true)
    setFlash((f) => f + 1)
    tapBeat(r.steady ? r.bpm : 0)
    window.clearTimeout(idle.current)
    idle.current = window.setTimeout(() => {
      taps.current = []
      setLive(0)
    }, TAP_IDLE_MS)
  }
  const reset = () => {
    window.clearTimeout(idle.current)
    taps.current = []
    setLive(0)
    setTapped(false)
    unTapBeat()
  }
  const shown = live > 0 ? Math.round(live) : bpm > 0 ? bpm : 0
  return (
    <>
      <button
        className="tt-tap"
        onPointerDown={(e) => e.button === 0 && tap(e.timeStamp)}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
            e.preventDefault()
            tap(e.timeStamp)
          }
        }}
        title="Tap on the one count of the music, four or more times"
      >
        Tap tempo
      </button>
      <div className="tt-row">
        <b key={flash} className={`tt-bpm${flash ? ' hit' : ''}`}>
          {shown || '–'}
        </b>
        <span className="tt-unit">BPM</span>
        {tapped && (
          <button className="tt-reset" onClick={reset} title="Forget the taps and find the tempo from the music again">
            Reset
          </button>
        )}
      </div>
    </>
  )
}

const TAB_HELP = 'Choose the Spotify tab and tick "Share tab audio".'

/** The prompt: only after "Sync to a tab" is clicked, until it is hearing the music. A problem otherwise shows on the pill (amber, with the reason on hover). */
export function BeatDock() {
  const on = useMusicSync((s) => s.on)
  const status = useMusicSync((s) => s.status)
  const note = useMusicSync((s) => s.note)
  const share = useMusicSync((s) => s.share)
  const guide = useMusicSync((s) => s.guide)
  const tab = useMusicSync((s) => s.tab)
  const music = useMusicSync((s) => s.music)
  const input = useMusicSync((s) => s.input)
  const system = useMusicSync((s) => s.system)
  const sysNote = useMusicSync((s) => s.sysNote)
  const setGuide = useMusicSync((s) => s.setGuide)
  const setMic = useMusicSync((s) => s.setMic)
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const meter = useRef<HTMLSpanElement>(null)
  // The Mac's own sound is the preferred source: until macOS allows it, say so (the Needs card has the exact steps).
  const sysSay = system === 'denied' && !tab ? { head: SAY_SYSTEM.head, body: sysNote || SAY_SYSTEM.body } : null
  const say = sysSay ?? (status === 'quiet' && system === 'running' ? SAY_NOTHING : SAY[status])
  const shareProblem = share === 'no-audio' || share === 'unsupported' || share === 'ended' || share === 'failed'
  const shown = on && guide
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
  // The live level, so he can see it hears the music.
  useEffect(() => {
    if (!shown) return
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      if (meter.current) meter.current.style.transform = `scaleX(${floorBeat.level})`
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [shown])
  // Once the shared tab is plainly being heard, the card has done its job.
  useEffect(() => {
    if (!guide || !tab || !music) return
    const t = window.setTimeout(() => setGuide(false), 4000)
    return () => window.clearTimeout(t)
  }, [guide, tab, music, setGuide])
  if (!shown) return null
  let head: string
  let body: string
  if (guide && tab) {
    head = music ? 'Hearing the tab: the beat is locked to it' : 'Tab shared: waiting for the music'
    body = music ? 'The floor pads and lights follow the kick.' : 'Press play in the shared tab. The meter below moves when it hears sound.'
  } else if (guide || shareProblem) {
    head = share === 'asking' ? 'Pick the tab in the browser window' : shareProblem ? 'No tab sound yet' : 'Sync to a tab'
    body = note || TAB_HELP
  } else {
    head = say?.head ?? ''
    body = sysSay ? sysSay.body : note || (say?.body ?? '')
  }
  return (
    <aside className="beatprompt" role="status" aria-label="Music sync" style={at ? { top: at.top, left: at.left } : undefined}>
      <div className="bp-text">
        <b>{head}</b>
        <span>{body}</span>
        {(guide || shareProblem) && !tab && (
          <span className="bp-fine">
            The Spotify desktop app cannot be shared as a tab. Use the Spotify web player at open.spotify.com in Chrome, or let the microphone hear it.
          </span>
        )}
      </div>
      {on && status !== 'blocked' && (
        <div className="bp-level" title={input ? `Hearing: ${input}` : 'Live level'}>
          <span ref={meter} />
        </div>
      )}
      <div className="bp-actions">
        {status !== 'blocked' && (
          <button className="bp-primary" onClick={() => void shareAudio()} title="Share the tab the music is playing in">
            Sync to a tab
          </button>
        )}
        {(guide || shareProblem) && !tab && (
          <button onClick={openSpotifyWeb} title="Spotify in a browser tab, which can be shared">
            Open Spotify web player
          </button>
        )}
        {(status === 'muted' || guide || shareProblem) && !tab && (
          <button onClick={() => setMic(true)} title="Let music listen through the microphone, with echo cancelling, noise suppression and auto gain off">
            Use the microphone
          </button>
        )}
        <button
          className="bp-quiet"
          onClick={() => setGuide(false)}
        >
          Dismiss
        </button>
      </div>
    </aside>
  )
}
