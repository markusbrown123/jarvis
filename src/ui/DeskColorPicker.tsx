import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { addDeskFavourite, DESK_PRESETS, removeDeskFavourite, setDeskRgb, useDeskFavourites, useDeskRgb } from '../lib/deskrgb'
import './colorpicker.css'

const SIZE = 200
const RING = 20
const SQUARE = 102
const HOLD_MS = 600

type Hsv = { h: number; s: number; v: number }

function hexToHsv(hex: string): Hsv {
  const n = parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d + 6) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  return { h: h * 60, s: max === 0 ? 0 : d / max, v: max }
}

function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  const part = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0')
  return `#${part(f(5))}${part(f(3))}${part(f(1))}`
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

function Favourite({ color, on, onApply, onRemove }: { color: string; on: boolean; onApply: () => void; onRemove: () => void }) {
  const timer = useRef(0)
  const held = useRef(false)
  const clear = () => window.clearTimeout(timer.current)
  useEffect(() => clear, [])
  const down = () => {
    held.current = false
    clear()
    timer.current = window.setTimeout(() => {
      held.current = true
      onRemove()
    }, HOLD_MS)
  }
  return (
    <span className="dc-favwrap">
      <button
        className={`dc-dot${on ? ' on' : ''}`}
        style={{ background: color }}
        onPointerDown={down}
        onPointerUp={clear}
        onPointerLeave={clear}
        onPointerCancel={clear}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (held.current) held.current = false
          else onApply()
        }}
        title={`${color.toUpperCase()}: click to use, hold to remove`}
        aria-label={`Favourite ${color.toUpperCase()}`}
      />
      <button className="dc-x" onClick={onRemove} title="Remove favourite" aria-label={`Remove favourite ${color.toUpperCase()}`}>
        <svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true">
          <path d="M2 2l6 6M8 2L2 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </span>
  )
}

/** The desk RGB's free colour picker: a hue ring around a saturation and brightness square, the quick presets, and saved favourites. It sets the desk RGB itself, so the picked colour drives the strips, keys, light and beat pulse exactly as a preset does. */
export function DeskColorPicker() {
  const rgb = useDeskRgb()
  const favs = useDeskFavourites()
  const [st, setSt] = useState(() => ({ hsv: hexToHsv(rgb.color), hex: rgb.color }))
  const drag = useRef<'ring' | 'square' | null>(null)
  const root = useRef<HTMLDivElement>(null)

  // Keep the picker's hue and saturation through greys; follow the colour only when something else (a preset, a favourite, JARVIS) changed it.
  if (rgb.color !== st.hex) setSt({ hsv: hexToHsv(rgb.color), hex: rgb.color })

  const commit = (hsv: Hsv) => {
    const hex = hsvToHex(hsv)
    setSt({ hsv, hex })
    setDeskRgb({ on: true, mode: 'solid', color: hex })
  }

  const aim = (e: PointerEvent) => {
    const r = root.current?.getBoundingClientRect()
    if (!r || !drag.current) return
    if (drag.current === 'ring') {
      const dx = e.clientX - (r.left + r.width / 2)
      const dy = e.clientY - (r.top + r.height / 2)
      commit({ ...st.hsv, h: (((Math.atan2(dx, -dy) * 180) / Math.PI) + 360) % 360 })
    } else {
      const left = r.left + (r.width - SQUARE) / 2
      const top = r.top + (r.height - SQUARE) / 2
      commit({ ...st.hsv, s: clamp01((e.clientX - left) / SQUARE), v: 1 - clamp01((e.clientY - top) / SQUARE) })
    }
  }

  const down = (e: PointerEvent) => {
    const r = root.current?.getBoundingClientRect()
    if (!r) return
    const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2))
    drag.current = d > SIZE / 2 - RING - 5 ? 'ring' : 'square'
    e.currentTarget.setPointerCapture(e.pointerId)
    aim(e)
  }

  const nudgeHue = (e: KeyboardEvent) => {
    const step = { ArrowRight: 4, ArrowUp: 4, ArrowLeft: -4, ArrowDown: -4 }[e.key]
    if (!step) return
    e.preventDefault()
    commit({ ...st.hsv, h: (st.hsv.h + step + 360) % 360 })
  }
  const nudgeSv = (e: KeyboardEvent) => {
    const k = e.key
    if (!k.startsWith('Arrow')) return
    e.preventDefault()
    const { h, s, v } = st.hsv
    commit({ h, s: clamp01(s + (k === 'ArrowRight' ? 0.04 : k === 'ArrowLeft' ? -0.04 : 0)), v: clamp01(v + (k === 'ArrowUp' ? 0.04 : k === 'ArrowDown' ? -0.04 : 0)) })
  }

  const ringAt = ((st.hsv.h - 90) * Math.PI) / 180
  const ringR = SIZE / 2 - RING / 2
  const solid = rgb.on && rgb.mode === 'solid'
  const saved = favs.includes(rgb.color)
  const apply = (color: string) => setDeskRgb({ on: true, mode: 'solid', color })

  return (
    <div className="dc">
      <div
        ref={root}
        className="dc-wheel"
        style={{ width: SIZE, height: SIZE, ['--dc-ring' as string]: `${RING}px`, ['--dc-sq' as string]: `${SQUARE}px`, ['--dc-hue' as string]: `hsl(${st.hsv.h} 100% 50%)` }}
        onPointerDown={down}
        onPointerMove={(e) => e.buttons && aim(e)}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <i className="dc-ring" />
        <i className="dc-sv" />
        <b
          className="dc-knob"
          style={{ left: SIZE / 2 + Math.cos(ringAt) * ringR, top: SIZE / 2 + Math.sin(ringAt) * ringR, background: `hsl(${st.hsv.h} 100% 50%)` }}
          role="slider"
          tabIndex={0}
          aria-label="Hue"
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={Math.round(st.hsv.h)}
          onKeyDown={nudgeHue}
        />
        <b
          className="dc-knob"
          style={{ left: SIZE / 2 - SQUARE / 2 + st.hsv.s * SQUARE, top: SIZE / 2 - SQUARE / 2 + (1 - st.hsv.v) * SQUARE, background: st.hex }}
          role="slider"
          tabIndex={0}
          aria-label="Saturation and brightness, arrow keys"
          aria-valuetext={`Saturation ${Math.round(st.hsv.s * 100)}%, brightness ${Math.round(st.hsv.v * 100)}%`}
          aria-valuenow={Math.round(st.hsv.v * 100)}
          onKeyDown={nudgeSv}
        />
      </div>
      <div className="dc-now">
        <i style={{ background: rgb.color }} />
        <span>{rgb.color.toUpperCase()}</span>
        <button className="dc-save" onClick={() => addDeskFavourite(rgb.color)} disabled={saved} title="Keep this colour in your favourites">
          {saved ? 'Saved' : 'Save as favourite'}
        </button>
      </div>
      <div className="dc-row" role="group" aria-label="Presets">
        {DESK_PRESETS.map((p) => (
          <button key={p.name} className={`dc-dot${solid && rgb.color === p.color ? ' on' : ''}`} style={{ background: p.color }} onClick={() => apply(p.color)} title={p.name} aria-label={p.name} />
        ))}
      </div>
      {favs.length > 0 && (
        <div className="dc-row dc-favs" role="group" aria-label="Favourites">
          {favs.map((c) => (
            <Favourite key={c} color={c} on={solid && rgb.color === c} onApply={() => apply(c)} onRemove={() => removeDeskFavourite(c)} />
          ))}
        </div>
      )}
    </div>
  )
}
