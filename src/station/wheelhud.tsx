import { itemStatus, type ItemId } from './balconystate'
import { ITEMS, useWheel, WHEEL_HUB, WHEEL_OUTER, WHEEL_REACH } from './itemwheel'
import './wheelhud.css'

/** The item wheel (itemwheel.ts): a ring of segments round a hub, a dot steered by the mouse, the segment it points at lit. */

const GAP = 0.035
const MID = (WHEEL_HUB + WHEEL_OUTER) / 2
const SIZE = WHEEL_OUTER * 2 + 8

const pt = (r: number, a: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`

/** The ring segment of slot `i` of `n`, from the top, clockwise. */
function segment(i: number, n: number) {
  const mid = (i / n) * Math.PI * 2 - Math.PI / 2
  const half = Math.PI / n - GAP
  const a0 = mid - half
  const a1 = mid + half
  return `M ${pt(WHEEL_OUTER, a0)} A ${WHEEL_OUTER} ${WHEEL_OUTER} 0 0 1 ${pt(WHEEL_OUTER, a1)} L ${pt(WHEEL_HUB + 6, a1 - GAP * 0.5)} A ${WHEEL_HUB + 6} ${WHEEL_HUB + 6} 0 0 0 ${pt(WHEEL_HUB + 6, a0 + GAP * 0.5)} Z`
}

/** One small line drawing per slot, in a 24 px box. */
function Icon({ id }: { id: ItemId }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <svg viewBox="0 0 24 24" width="34" height="34" {...p}>
      {id === 'cigarette' && (
        <>
          <path d="M3 17 L17 7" strokeWidth={2.4} />
          <path d="M17 7 L20 5" stroke="#ff7a30" strokeWidth={2.4} />
          <path d="M4.2 13 C5 10 7 9.5 8 7.5" opacity={0.5} />
        </>
      )}
      {id === 'whiskey' && (
        <>
          <path d="M6 5 L7.5 20 H16.5 L18 5 Z" />
          <path d="M6.7 11 H17.3" />
          <rect x="9" y="13" width="3.2" height="3.2" rx="0.6" />
        </>
      )}
      {id === 'bottle' && (
        <>
          <path d="M10 2.5 H14 V6 L17 9 V21 H7 V9 L10 6 Z" />
          <rect x="8.6" y="12" width="6.8" height="5.2" rx="0.6" />
        </>
      )}
      {id === 'vape' && (
        <>
          <rect x="10" y="9" width="4" height="12" rx="1" />
          <path d="M11.2 9 V6 H12.8 V9" />
          <circle cx="12" cy="3.4" r="1" stroke="#7affc8" />
        </>
      )}
      {id === 'bong' && (
        <>
          <path d="M9.5 3 V11 L5 20 H15 L10.5 11" />
          <path d="M6.6 16.5 H13.4" />
          <path d="M10.5 12 L17 8" />
        </>
      )}
    </svg>
  )
}

export function ItemWheel() {
  const open = useWheel((s) => s.open)
  const hover = useWheel((s) => s.hover)
  const cx = useWheel((s) => s.cx)
  const cy = useWheel((s) => s.cy)
  if (!open) return null
  const n = ITEMS.length
  const on = hover >= 0 ? ITEMS[hover] : null
  return (
    <div className="st-wheel" role="menu" aria-label="Items">
      <svg className="st-wheel-ring" width={SIZE} height={SIZE} viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`}>
        <circle r={WHEEL_HUB} className="st-wheel-hub" />
        {ITEMS.map((it, i) => (
          <path key={it.id} d={segment(i, n)} className={`st-wheel-seg${hover === i ? ' is-on' : ''}`} />
        ))}
      </svg>
      {ITEMS.map((it, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2
        return (
          <div key={it.id} className={`st-wheel-slot${hover === i ? ' is-on' : ''}`} role="menuitem" style={{ transform: `translate(${Math.cos(a) * MID}px, ${Math.sin(a) * MID}px)` }}>
            <Icon id={it.id} />
            <i>{i + 1}</i>
          </div>
        )
      })}
      <div className="st-wheel-mid">
        <b>{on ? on.label : 'Items'}</b>
        <span>{on ? itemStatus(on.id) : 'Point at one'}</span>
      </div>
      <div className="st-wheel-dot" style={{ transform: `translate(${(cx / WHEEL_REACH) * (WHEEL_HUB - 8)}px, ${(cy / WHEEL_REACH) * (WHEEL_HUB - 8)}px)` }} />
      <p className="st-wheel-help">Move the mouse towards one, then let go of Tab · or press 1 to {n} · Esc closes</p>
    </div>
  )
}
