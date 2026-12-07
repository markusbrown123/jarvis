import { useEffect, useRef, useState } from 'react'
import { DESK_PRESETS, setDeskRgb, useDeskRgb } from '../lib/deskrgb'
import './deskrgb.css'

/** The desk's RGB: a small swatch in the top bar that opens a compact panel (colour, presets, cycle and speed). */
export function DeskRgbButton() {
  const rgb = useDeskRgb()
  const [open, setOpen] = useState(false)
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
    if (r) setAt({ x: Math.max(8, Math.min(window.innerWidth - 248, r.right - 240)), y: r.bottom + 8 })
    setOpen(!open)
  }
  const swatch = rgb.on ? (rgb.mode === 'cycle' ? undefined : rgb.color) : undefined

  return (
    <span className="m-rgbwrap">
      <button
        ref={btn}
        className={`m-rgb${rgb.on ? ' on' : ''}${rgb.on && rgb.mode === 'cycle' ? ' cycle' : ''}`}
        style={swatch ? { ['--rgb' as string]: swatch } : undefined}
        onClick={toggle}
        aria-expanded={open}
        aria-label="Desk lighting"
        title="Desk RGB: pick the colour of the desk's lights, or cycle through the rainbow"
      >
        <i />
      </button>
      {open && (
        <div ref={pop} className="rgb-pop" style={{ left: at.x, top: at.y }} role="dialog" aria-label="Desk RGB">
          <div className="rgb-row">
            <input type="color" value={rgb.color} onChange={(e) => setDeskRgb({ on: true, mode: 'solid', color: e.target.value })} aria-label="Desk colour" />
            {DESK_PRESETS.map((p) => (
              <button
                key={p.name}
                className={`rgb-dot${rgb.on && rgb.mode === 'solid' && rgb.color === p.color ? ' on' : ''}`}
                style={{ background: p.color }}
                onClick={() => setDeskRgb({ on: true, mode: 'solid', color: p.color })}
                title={p.name}
                aria-label={p.name}
              />
            ))}
          </div>
          <div className="rgb-seg" role="group" aria-label="Mode">
            <button className={!rgb.on ? 'on' : ''} onClick={() => setDeskRgb({ on: false })} title="Back to JARVIS's own colours">
              Off
            </button>
            <button className={rgb.on && rgb.mode === 'solid' ? 'on' : ''} onClick={() => setDeskRgb({ on: true, mode: 'solid' })}>
              Solid
            </button>
            <button className={rgb.on && rgb.mode === 'cycle' ? 'on' : ''} onClick={() => setDeskRgb({ on: true, mode: 'cycle' })}>
              Cycle
            </button>
          </div>
          <label className="rgb-speed">
            <span>Speed</span>
            <input
              type="range"
              min={2}
              max={100}
              step={1}
              value={Math.round(rgb.speed * 100)}
              onChange={(e) => setDeskRgb({ speed: Number(e.target.value) / 100 })}
              aria-label="Cycle speed"
            />
          </label>
        </div>
      )}
    </span>
  )
}
