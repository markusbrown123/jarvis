import { useEffect, useRef, useState } from 'react'
import { activeScene, RGBS, SCENES, setRoomLight, setScene, useRoomLight, ZONES } from '../lib/roomlight'
import { useDeskRgb } from '../lib/deskrgb'
import { DeskColorPicker } from './DeskColorPicker'
import './roomlight.css'

const WIDTH = 264

/** The room's lights: a small bulb in the top bar that opens a frosted panel (level, temperature, scenes, on/off, a slider per zone). */
export function RoomLightButton() {
  const light = useRoomLight()
  const desk = useDeskRgb()
  const [open, setOpen] = useState(false)
  const [colour, setColour] = useState(false)
  const [at, setAt] = useState({ x: 0, y: 0 })
  const btn = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      const t = e.target as Node
      if (!pop.current?.contains(t) && !btn.current?.contains(t)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('pointerdown', away, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [open])

  const toggle = () => {
    const r = btn.current?.getBoundingClientRect()
    if (r) setAt({ x: Math.max(8, Math.min(window.innerWidth - WIDTH - 8, r.right - WIDTH)), y: r.bottom + 8 })
    setOpen(!open)
  }
  const scene = activeScene(light)

  return (
    <span className="m-rlwrap">
      <button
        ref={btn}
        className={`m-rl${light.on ? ' on' : ''}`}
        style={{ ['--rl' as string]: light.on ? light.level / 100 : 0 }}
        onClick={toggle}
        aria-expanded={open}
        aria-label="Room lights"
        title="Room lights: brightness, warmth and scenes"
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
        </svg>
      </button>
      {open && (
        <div ref={pop} className="rl-pop" style={{ left: at.x, top: at.y, width: WIDTH, maxHeight: Math.max(160, window.innerHeight - at.y - 8) }} role="dialog" aria-label="Room lights">
          <div className="rl-head">
            <span>{!light.on ? 'Off' : light.blackout ? 'Blackout' : `${light.level}%`}</span>
            <button className={`rl-off${light.on && light.blackout ? ' on' : ''}`} onClick={() => setRoomLight({ on: true, blackout: !(light.on && light.blackout) })} aria-pressed={light.on && light.blackout} title="Put the room lights out and keep only the RGB lights">
              Lights off
            </button>
            <button className={`rl-switch${light.on ? ' on' : ''}`} onClick={() => setRoomLight({ on: !light.on })} role="switch" aria-checked={light.on} aria-label="Lights on">
              <i />
            </button>
          </div>
          <label className="rl-row">
            <span className="rl-lab">Brightness</span>
            <input type="range" min={0} max={100} step={1} value={light.level} onChange={(e) => setRoomLight({ on: true, blackout: false, level: Number(e.target.value) })} aria-label="Brightness" />
          </label>
          <label className="rl-row">
            <span className="rl-end">Warm</span>
            <input className="rl-temp" type="range" min={0} max={100} step={1} value={light.warmth} onChange={(e) => setRoomLight({ warmth: Number(e.target.value) })} aria-label="Colour temperature, warm to cool" />
            <span className="rl-end">Cool</span>
          </label>
          <div className="rl-scenes" role="group" aria-label="Scenes">
            {SCENES.map((s) => (
              <button key={s.name} className={scene === s.name ? 'on' : ''} onClick={() => setScene(s.name)}>
                {s.name}
              </button>
            ))}
          </div>
          <div className="rl-zones">
            {ZONES.map(({ zone, label }) => (
              <label key={zone} className="rl-row">
                <span className="rl-lab">{label}</span>
                <input type="range" min={0} max={100} step={1} value={light.zones[zone]} onChange={(e) => setRoomLight({ zones: { [zone]: Number(e.target.value) } })} aria-label={`${label} lights`} />
              </label>
            ))}
          </div>
          <div className="rl-zones">
            {RGBS.map(({ rgb, label }) => (
              <label key={rgb} className="rl-row">
                <span className="rl-lab">{label}</span>
                <input type="range" min={0} max={100} step={1} value={light.rgb[rgb]} onChange={(e) => setRoomLight({ rgb: { [rgb]: Number(e.target.value) } })} aria-label={`${label} level`} />
              </label>
            ))}
          </div>
          <div className="rl-zones">
            <button className="rl-colour" onClick={() => setColour(!colour)} aria-expanded={colour}>
              <span className="rl-lab">Desk colour</span>
              <i style={{ background: desk.on && desk.mode === 'solid' ? desk.color : undefined }} className={desk.on && desk.mode === 'cycle' ? 'cycle' : desk.on ? '' : 'off'} />
              <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true" style={{ transform: colour ? 'rotate(180deg)' : undefined }}>
                <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {colour && <DeskColorPicker />}
          </div>
          <div className="rl-day">
            <label className="rl-row">
              <span className="rl-lab">Daylight</span>
              <input type="range" min={0} max={100} step={1} value={light.daylight} onChange={(e) => setRoomLight({ daylight: Number(e.target.value) })} aria-label="Daylight" />
            </label>
            <div className="rl-row">
              <span className="rl-lab">Blinds</span>
              <button className={`rl-switch rl-blinds${light.blinds ? ' on' : ''}`} onClick={() => setRoomLight({ blinds: !light.blinds })} role="switch" aria-checked={light.blinds} aria-label="Blinds closed">
                <i />
              </button>
            </div>
          </div>
        </div>
      )}
    </span>
  )
}
