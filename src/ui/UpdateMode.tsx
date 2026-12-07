import { useEffect, useRef, type ReactNode } from 'react'
import { BRIDGE_WS_URL } from '../config'
import { setUpdateMode, useUpdateMode } from '../lib/updatemode'
import './updatemode.css'

/** The page's root: the update screen while the mode is on, otherwise the app untouched. */
export function UpdateGate({ children }: { children: ReactNode }) {
  return useUpdateMode() ? <UpdateScreen /> : <>{children}</>
}

const CYAN = '125, 211, 252'
const BLUE = '56, 189, 248'
const DEEP = '14, 116, 190'

/** The reactor on a canvas sized to the device's own pixels, so a 4K screen gets 4K. */
function drawReactor(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  ctx.clearRect(0, 0, w, h)
  const cx = w / 2
  const cy = h / 2
  const R = Math.min(w, h) * 0.34
  const px = Math.max(1, Math.min(w, h) / 900)
  const breathe = 0.5 + 0.5 * Math.sin(t * 1.4)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'

  const halo = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.5)
  halo.addColorStop(0, `rgba(${BLUE}, ${0.22 + 0.1 * breathe})`)
  halo.addColorStop(0.45, `rgba(${DEEP}, 0.1)`)
  halo.addColorStop(1, `rgba(${DEEP}, 0)`)
  ctx.fillStyle = halo
  ctx.fillRect(-w / 2, -h / 2, w, h)

  const ring = (r: number, width: number, alpha: number, dash: number[] = []) => {
    ctx.setLineDash(dash.map((d) => d * px))
    ctx.lineWidth = width * px
    ctx.strokeStyle = `rgba(${BLUE}, ${alpha})`
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
  }

  // Outer ticks, turning slowly.
  ctx.save()
  ctx.rotate(t * 0.08)
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2
    const long = i % 10 === 0
    const r0 = R * (long ? 1.12 : 1.15)
    const r1 = R * 1.2
    ctx.lineWidth = (long ? 2.2 : 1.2) * px
    ctx.strokeStyle = `rgba(${CYAN}, ${long ? 0.85 : 0.45})`
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1)
    ctx.stroke()
  }
  ctx.restore()

  ring(R * 1.06, 1.5, 0.5)

  // Three bright arcs going the other way.
  ctx.save()
  ctx.rotate(-t * 0.22)
  ctx.lineWidth = 5 * px
  ctx.strokeStyle = `rgba(${CYAN}, 0.8)`
  for (let i = 0; i < 3; i++) {
    const a0 = (i / 3) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(0, 0, R * 0.96, a0, a0 + 1.25)
    ctx.stroke()
  }
  ctx.restore()

  ring(R * 0.86, 1.5, 0.55, [3, 9])

  // The coil: ten blocks round the core, each lit a beat after the one before.
  ctx.save()
  ctx.rotate(t * 0.12)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const lit = 0.5 + 0.5 * Math.sin(t * 2 - i * 0.65)
    ctx.save()
    ctx.rotate(a)
    ctx.beginPath()
    ctx.moveTo(R * 0.46, -R * 0.075)
    ctx.lineTo(R * 0.76, -R * 0.115)
    ctx.lineTo(R * 0.76, R * 0.115)
    ctx.lineTo(R * 0.46, R * 0.075)
    ctx.closePath()
    ctx.fillStyle = `rgba(${BLUE}, ${0.14 + 0.4 * lit})`
    ctx.fill()
    ctx.lineWidth = 1.5 * px
    ctx.strokeStyle = `rgba(${CYAN}, ${0.5 + 0.4 * lit})`
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()

  ring(R * 0.4, 3, 0.9)
  ring(R * 0.33, 1.2, 0.5, [2, 5])

  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.32)
  core.addColorStop(0, `rgba(235, 250, 255, ${0.9 + 0.1 * breathe})`)
  core.addColorStop(0.35, `rgba(${CYAN}, ${0.7 + 0.2 * breathe})`)
  core.addColorStop(1, `rgba(${BLUE}, 0)`)
  ctx.fillStyle = core
  ctx.beginPath()
  ctx.arc(0, 0, R * 0.32, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}

function UpdateScreen() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    let raf = 0
    let w = 0
    let h = 0
    let dpr = 0
    const t0 = performance.now()
    const frame = (now: number) => {
      // Read every frame, so dragging the window to another display re-sizes the bitmap at once.
      const ratio = window.devicePixelRatio || 1
      const cw = window.innerWidth
      const ch = window.innerHeight
      if (ratio !== dpr || cw !== w || ch !== h) {
        dpr = ratio
        w = cw
        h = ch
        el.width = Math.round(w * dpr)
        el.height = Math.round(h * dpr)
      }
      drawReactor(ctx, el.width, el.height, (now - t0) / 1000)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  // "Update mode off" said from another page reaches this one over the bridge.
  // Listen only: this page asks nothing, answers no camera request, and
  // redials quietly while the bridge restarts under it.
  useEffect(() => {
    let ws: WebSocket | null = null
    let timer = 0
    let gone = false
    let tries = 0
    const dial = () => {
      if (gone) return
      try {
        ws = new WebSocket(BRIDGE_WS_URL)
      } catch {
        timer = window.setTimeout(dial, 8000)
        return
      }
      const socket = ws
      socket.onopen = () => {
        tries = 0
      }
      socket.onmessage = (e) => {
        try {
          const msg = JSON.parse(String(e.data)) as { type?: string; op?: string; args?: { enabled?: boolean }; id?: string }
          if (msg.type === 'ui' && msg.op === 'updatemode' && msg.args?.enabled === false) setUpdateMode(false)
          else if (msg.type === 'capture' && msg.id) socket.send(JSON.stringify({ type: 'reply', id: msg.id, error: 'This page is in update mode and has no camera.' }))
        } catch {
          /* not a frame we know */
        }
      }
      socket.onclose = () => {
        if (!gone) timer = window.setTimeout(dial, Math.min(8000, 1000 * 2 ** tries++))
      }
    }
    dial()
    return () => {
      gone = true
      clearTimeout(timer)
      ws?.close()
    }
  }, [])

  return (
    <div className="update-mode" role="img" aria-label="JARVIS reactor — update mode">
      <canvas ref={canvas} className="update-canvas" />
      <button className="update-exit" onClick={() => setUpdateMode(false)}>
        Exit update mode
      </button>
    </div>
  )
}

/** A button for Settings. */
export function UpdateModeButton() {
  return (
    <button className="btn" onClick={() => setUpdateMode(true)}>
      Update mode — a black screen with only the reactor, no intro, mic muted; stays on across reloads
    </button>
  )
}
