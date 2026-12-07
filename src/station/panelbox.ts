import { useEffect, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

const KEY = 'jarvis.tasks.box.v1'
const MIN_W = 260
const MIN_H = 160
const EDGE = 8

type Box = { w?: number; h?: number; dx: number; dy: number }
export type Grip = 'w' | 's' | 'sw'

const num = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) ? n : undefined)

function load(): Box {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Box> | null
    return raw ? { w: num(raw.w), h: num(raw.h), dx: num(raw.dx) ?? 0, dy: num(raw.dy) ?? 0 } : { dx: 0, dy: 0 }
  } catch {
    return { dx: 0, dy: 0 }
  }
}

function save(box: Box) {
  try {
    if (box.w === undefined && box.h === undefined && !box.dx && !box.dy) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(box))
  } catch {
    /* per-browser preference only */
  }
}

/** Where the panel would sit with no offset, so a move can be kept inside the window. */
function home(el: HTMLElement, box: Box) {
  const r = el.getBoundingClientRect()
  return { left: r.left - box.dx, top: r.top - box.dy, right: r.right - box.dx, bottom: r.bottom - box.dy }
}

/** The panel may go anywhere under the top bar. */
const floor = () => (document.querySelector('.station .st-top')?.getBoundingClientRect().bottom ?? 56) + 4

function keep(h: ReturnType<typeof home>, box: Box): Box {
  const dx = Math.min(window.innerWidth - EDGE - h.right, Math.max(EDGE - h.left, box.dx))
  const dy = Math.min(window.innerHeight - EDGE - h.bottom, Math.max(floor() - h.top, box.dy))
  return dx === box.dx && dy === box.dy ? box : { ...box, dx: Math.round(dx), dy: Math.round(dy) }
}

/**
 * The Tasks panel: moved by its header, resized from its left edge, bottom
 * edge or bottom-left corner (it is fixed to the right, so the left edge is the
 * one that grows), kept inside the window, and remembered in this browser.
 * Double-click the header to put it back where it was; a grip, to reset its size.
 */
export function usePanelBox(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  const [box, setBox] = useState<Box>(load)
  const [active, setActive] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const fit = () => {
      const el = ref.current
      if (!el) return
      setBox((b) => keep(home(el, b), b))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [ref, enabled])

  const drag = (kind: 'move' | Grip) => ({
    onPointerDown(e: ReactPointerEvent) {
      const el = ref.current
      if (!enabled || !el || e.button !== 0) return
      if (kind === 'move' && (e.target as HTMLElement).closest('button, a, input')) return
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const start = box
      const h0 = home(el, start)
      const sx = e.clientX
      const sy = e.clientY
      let next = start
      setActive(true)
      const move = (ev: PointerEvent) => {
        const mx = ev.clientX - sx
        const my = ev.clientY - sy
        if (kind === 'move') {
          next = keep(h0, { ...start, dx: start.dx + mx, dy: start.dy + my })
        } else {
          next = { ...start }
          if (kind !== 's') next.w = Math.round(Math.min(r.right - EDGE, Math.max(MIN_W, r.width - mx)))
          if (kind !== 'w') next.h = Math.round(Math.min(window.innerHeight - r.top - EDGE, Math.max(MIN_H, r.height + my)))
        }
        setBox(next)
      }
      const up = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', up)
        setActive(false)
        save(next)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', up)
    },
    onDoubleClick(e: ReactMouseEvent) {
      if (!enabled || (kind === 'move' && (e.target as HTMLElement).closest('button, a, input'))) return
      const next: Box = kind === 'move' ? { ...box, dx: 0, dy: 0 } : { dx: box.dx, dy: box.dy }
      setBox(next)
      save(next)
    },
  })

  const style: Record<string, string> = {}
  if (enabled) {
    if (box.w !== undefined) style['--tk-w'] = `${box.w}px`
    if (box.h !== undefined) style['--tk-h'] = `${box.h}px`
    if (box.dx || box.dy) {
      style['--tk-dx'] = `${box.dx}px`
      style['--tk-dy'] = `${box.dy}px`
    }
  }
  return { style, active, sized: enabled && (box.w !== undefined || box.h !== undefined), moved: enabled && (box.dx !== 0 || box.dy !== 0), drag }
}
