import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

const KEY = 'jarvis.chat.size.v1'
const IDLE_MS = 12000
const MIN_W = 340
const MIN_H = 220

type Size = { w?: number; h?: number }
export type Edge = 'e' | 's' | 'se'

function load(): Size {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Size | null
    const ok = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : undefined)
    return raw ? { w: ok(raw.w), h: ok(raw.h) } : {}
  } catch {
    return {}
  }
}

function save(size: Size) {
  try {
    if (size.w === undefined && size.h === undefined) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(size))
  } catch {
    /* per-browser preference only */
  }
}

/** Room the chat may not take: Tasks, when it is showing on the right. */
function rightKeepOut(): number {
  const tk = document.querySelector<HTMLElement>('.station .tk, .station .tk-focus')
  const r = tk?.getBoundingClientRect()
  return r && r.width > 0 && r.height > 0 && r.left > MIN_W + 48 ? window.innerWidth - r.left + 24 : 24
}

/**
 * The chat's size: dragged by its right edge, bottom edge or corner (a double
 * click on a grip puts it back), remembered in this browser, and shrunk to a
 * short strip over the room when nobody has touched it for a while: the pointer
 * is away, nothing is focused, JARVIS is quiet and no key has been pressed. Any
 * of those brings it back to its full size.
 */
export function useChatSize(ref: RefObject<HTMLElement | null>, busy: boolean, ping: unknown) {
  const [size, setSize] = useState<Size>(load)
  const [dragging, setDragging] = useState(false)
  const [idle, setIdle] = useState(false)
  const last = useRef(Date.now())
  const held = useRef({ hover: false, focus: false, drag: false, busy })
  held.current.busy = busy

  const bump = useCallback(() => {
    last.current = Date.now()
    setIdle(false)
  }, [])

  useEffect(() => {
    const id = setInterval(() => {
      const h = held.current
      if (h.hover || h.focus || h.drag || h.busy) last.current = Date.now()
      else if (Date.now() - last.current > IDLE_MS) setIdle(true)
    }, 1000)
    window.addEventListener('keydown', bump, true)
    return () => {
      clearInterval(id)
      window.removeEventListener('keydown', bump, true)
    }
  }, [bump])
  useEffect(bump, [bump, busy, ping])

  const hold = (key: 'hover' | 'focus', on: boolean) => {
    held.current[key] = on
    bump()
  }

  const grip = (edge: Edge) => ({
    onPointerDown(e: ReactPointerEvent) {
      const el = ref.current
      if (!el || e.button !== 0) return
      e.preventDefault()
      const box = el.getBoundingClientRect()
      const sx = e.clientX
      const sy = e.clientY
      const maxW = Math.max(MIN_W, window.innerWidth - box.left - rightKeepOut())
      const maxH = Math.max(MIN_H, window.innerHeight - box.top - 16)
      let next = size
      held.current.drag = true
      setDragging(true)
      const move = (ev: PointerEvent) => {
        next = {
          w: edge !== 's' ? Math.round(Math.min(maxW, Math.max(MIN_W, box.width + ev.clientX - sx))) : size.w ?? Math.round(box.width),
          h: edge !== 'e' ? Math.round(Math.min(maxH, Math.max(MIN_H, box.height + ev.clientY - sy))) : size.h ?? Math.round(box.height),
        }
        setSize(next)
      }
      const up = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', up)
        held.current.drag = false
        setDragging(false)
        save(next)
        bump()
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', up)
    },
    onDoubleClick() {
      const next: Size = {}
      setSize(next)
      save(next)
    },
  })

  return {
    idle,
    dragging,
    sized: size.w !== undefined,
    vars: { ...(size.w !== undefined && { '--chat-w': `${size.w}px` }), ...(size.h !== undefined && { '--chat-h': `${size.h}px` }) } as Record<string, string>,
    grip,
    hover: (on: boolean) => hold('hover', on),
    focus: (on: boolean) => hold('focus', on),
  }
}
