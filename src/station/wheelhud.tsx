import { type ItemId } from './balconystate'
import { ITEMS, useWheel, WHEEL_HUB, WHEEL_OUTER, WHEEL_REACH } from './itemwheel'
import './wheelhud.css'

/**
 * The item wheel (itemwheel.ts): a ring of frosted glass segments round a glass hub, a soft dot steered by the mouse, the
 * segment it points at lit. Drawing only, with no text anywhere: the slot's picture is all it says. The slot in hand
 * carries a thin warm arc on its outer edge. Over the whole screen a dark edge comes in while it is open.
 */

const GAP = 0.035
const MID = (WHEEL_HUB + WHEEL_OUTER) / 2
const SIZE = WHEEL_OUTER * 2 + 8
const C = SIZE / 2
const ARC = WHEEL_OUTER - 9

const pt = (r: number, a: number) => `${(C + Math.cos(a) * r).toFixed(2)} ${(C + Math.sin(a) * r).toFixed(2)}`

/** The ring segment of slot `i` of `n`, from the top, clockwise, in the SIZE box. */
function segment(i: number, n: number) {
  const mid = (i / n) * Math.PI * 2 - Math.PI / 2
  const half = Math.PI / n - GAP
  const a0 = mid - half
  const a1 = mid + half
  const r = WHEEL_HUB + 6
  return `M ${pt(WHEEL_OUTER, a0)} A ${WHEEL_OUTER} ${WHEEL_OUTER} 0 0 1 ${pt(WHEEL_OUTER, a1)} L ${pt(r, a1 - GAP * 0.5)} A ${r} ${r} 0 0 0 ${pt(r, a0 + GAP * 0.5)} Z`
}

/** A thin arc along the outer edge of slot `i`. */
function edge(i: number, n: number) {
  const mid = (i / n) * Math.PI * 2 - Math.PI / 2
  const half = Math.PI / n - GAP - 0.07
  return `M ${pt(ARC, mid - half)} A ${ARC} ${ARC} 0 0 1 ${pt(ARC, mid + half)}`
}

/** One small line drawing per slot, in a 24 px box. */
function Icon({ id }: { id: ItemId }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <svg viewBox="0 0 24 24" width="40" height="40" {...p}>
      {id === 'cigarette' && (
        <>
          <path d="M3 17 L17 7" strokeWidth={2.2} />
          <path d="M17 7 L20 5" stroke="#ff9a52" strokeWidth={2.2} />
          <path d="M4.2 13 C5 10 7 9.5 8 7.5" opacity={0.45} />
        </>
      )}
      {id === 'cigar' && (
        <>
          <path d="M3.5 17.5 L17 8" strokeWidth={3.6} />
          <path d="M6.2 15.7 L7.6 14.7" stroke="#d4ad55" strokeWidth={3.8} />
          <path d="M17 8 L19.2 6.5" stroke="#ff9a52" strokeWidth={3.4} />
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
          <path d="M10 2.5 H14 V6 L17 9 V21 H7 V9 L10 6 Z" stroke="#7fb0ff" />
          <path d="M10 5 H14" stroke="#d4ad55" />
          <rect x="8.6" y="12" width="6.8" height="5.2" rx="0.6" stroke="#d4ad55" />
        </>
      )}
      {id === 'vape' && (
        <>
          <rect x="10.8" y="9" width="2.4" height="13" rx="1" />
          <rect x="10.8" y="4.5" width="2.4" height="4.5" rx="0.6" stroke="#e0a64a" />
          <path d="M11.4 4.5 V2.3 H12.6 V4.5" />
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
  const picked = useWheel((s) => s.picked)
  const equipped = useWheel((s) => s.equipped)
  const cx = useWheel((s) => s.cx)
  const cy = useWheel((s) => s.cy)
  const n = ITEMS.length
  const lit = open ? hover : picked
  const rings = ITEMS.map((_, i) => segment(i, n))
  const held = ITEMS.findIndex((it) => it.id === equipped)
  return (
    <div className={`st-wheel${open ? ' is-open' : ''}`} aria-hidden={!open}>
      <div className="st-wheel-vignette" />
      <div className="st-wheel-stage" role="menu" aria-label="Items">
        <svg className="st-wheel-shadow" width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <defs>
            <filter id="st-wheel-soft" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="22" />
            </filter>
            <filter id="st-wheel-bloom" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="9" />
            </filter>
          </defs>
          <g transform="translate(0 16)" filter="url(#st-wheel-soft)" fill="#000" opacity="0.38">
            {rings.map((d, i) => (
              <path key={ITEMS[i].id} d={d} />
            ))}
          </g>
        </svg>
        <div className="st-wheel-glass" style={{ width: SIZE, height: SIZE, clipPath: `path('${rings.join(' ')}')` }} />
        <div className="st-wheel-hub" style={{ width: WHEEL_HUB * 2, height: WHEEL_HUB * 2 }}>
          <i style={{ transform: `translate(${(cx / WHEEL_REACH) * (WHEEL_HUB - 14)}px, ${(cy / WHEEL_REACH) * (WHEEL_HUB - 14)}px)` }} />
        </div>
        <svg className="st-wheel-art" width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          {lit >= 0 && <path d={rings[lit]} className="st-wheel-bloom" filter="url(#st-wheel-bloom)" />}
          {rings.map((d, i) => (
            <path key={ITEMS[i].id} d={d} className={`st-wheel-seg${lit === i ? ' is-on' : ''}`} />
          ))}
          {held >= 0 && <path d={edge(held, n)} className="st-wheel-held" />}
        </svg>
        {ITEMS.map((it, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2
          return (
            <div key={it.id} className={`st-wheel-slot${lit === i ? ' is-on' : ''}`} role="menuitem" aria-label={it.label} style={{ transform: `translate(${Math.cos(a) * MID}px, ${Math.sin(a) * MID}px)` }}>
              <Icon id={it.id} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
