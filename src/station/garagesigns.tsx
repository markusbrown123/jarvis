import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { BAYS } from './garage'
import { GARAGE, hallToWorld } from './layout'

/**
 * The garage's printed things: a bay number over each bay, two framed posters on the work bay's side wall
 * (an original race poster and a machine-shop print), and a fuel-safety sign over the jerrycans. Drawn on
 * canvases; unlit materials kept dim so they read as print in the hall's light rather than as screens.
 */

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const MONO = '"IBM Plex Mono", monospace'

function bayNumber(n: number) {
  return canvasTexture(256, 128, (g) => {
    g.fillStyle = '#121419'
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#c99a3b'
    g.fillRect(0, 0, 10, 128)
    g.fillStyle = '#dfe3ea'
    g.font = `700 78px ${MONO}`
    g.textBaseline = 'middle'
    g.fillText(String(n).padStart(2, '0'), 38, 68)
    g.font = `600 20px ${MONO}`
    g.fillStyle = '#8a909b'
    g.fillText('BAY', 170, 40)
  })
}

/** A night endurance race: a road running into a city on the horizon, a car's tail lights, the race's name. */
function racePoster() {
  const w = 512
  const h = 704
  return canvasTexture(w, h, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#0b1230')
    sky.addColorStop(0.55, '#26114a')
    sky.addColorStop(1, '#090611')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    const hz = h * 0.52
    // A skyline.
    g.fillStyle = '#0c0a1c'
    for (let x = 0, i = 0; x < w; i++) {
      const bw = 18 + ((i * 37) % 30)
      const bh = 30 + ((i * 53) % 110)
      g.fillRect(x, hz - bh, bw, bh)
      g.fillStyle = '#f2b84b'
      for (let k = 0; k < 4; k++) if ((i + k) % 3 === 0) g.fillRect(x + 4 + ((k * 7) % (bw - 8)), hz - bh + 8 + k * 14, 3, 4)
      g.fillStyle = '#0c0a1c'
      x += bw + 2
    }
    // The road, its kerbs and lane marks.
    g.fillStyle = '#121019'
    g.beginPath()
    g.moveTo(w / 2 - 8, hz)
    g.lineTo(w / 2 + 8, hz)
    g.lineTo(w * 0.95, h)
    g.lineTo(w * 0.05, h)
    g.closePath()
    g.fill()
    for (let k = 0; k < 9; k++) {
      const t0 = k / 9
      const t1 = (k + 0.5) / 9
      const y0 = hz + (h - hz) * t0 * t0
      const y1 = hz + (h - hz) * t1 * t1
      g.fillStyle = k % 2 ? '#e8e8e8' : '#c8202a'
      g.beginPath()
      g.moveTo(w / 2 - 8 - (w * 0.45 - 8) * t0 * t0, y0)
      g.lineTo(w / 2 - 8 - (w * 0.45 - 8) * t1 * t1, y1)
      g.lineTo(w / 2 - 8 - (w * 0.45 - 8) * t1 * t1 + 10 * t1, y1)
      g.lineTo(w / 2 - 8 - (w * 0.45 - 8) * t0 * t0 + 10 * t0, y0)
      g.fill()
      g.fillStyle = '#d9d9d9'
      g.fillRect(w / 2 - 1.5 - 3 * t0, y0, 3 + 6 * t0, (y1 - y0) * 0.8)
    }
    // A car going away: a low dark shape and two red streaks.
    g.fillStyle = '#05040a'
    g.beginPath()
    g.moveTo(w / 2 - 70, h * 0.84)
    g.lineTo(w / 2 + 70, h * 0.84)
    g.lineTo(w / 2 + 52, h * 0.79)
    g.lineTo(w / 2 - 52, h * 0.79)
    g.closePath()
    g.fill()
    g.fillStyle = '#ff2a3a'
    g.fillRect(w / 2 - 64, h * 0.815, 30, 7)
    g.fillRect(w / 2 + 34, h * 0.815, 30, 7)
    // Title.
    g.fillStyle = '#f4efe6'
    g.font = `800 64px ${MONO}`
    g.textAlign = 'center'
    g.fillText('NIGHT RUN', w / 2, 96)
    g.font = `600 22px ${MONO}`
    g.fillStyle = '#f2b84b'
    g.fillText('24 HOURS  ·  CIRCUIT No. 7', w / 2, 134)
    g.font = `500 16px ${MONO}`
    g.fillStyle = '#9aa0ad'
    g.fillText('START 22:00  ·  FINISH 22:00', w / 2, h - 22)
  })
}

/** A machine-shop print: a large gear in line drawing over a measured grid, with a title block. */
function shopPrint() {
  const w = 512
  const h = 704
  return canvasTexture(w, h, (g) => {
    g.fillStyle = '#e9e3d6'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(30,40,60,0.12)'
    g.lineWidth = 1
    for (let x = 16; x < w; x += 24) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, h)
      g.stroke()
    }
    for (let y = 16; y < h; y += 24) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(w, y)
      g.stroke()
    }
    const cx = w / 2
    const cy = h * 0.42
    g.strokeStyle = '#1d2a44'
    g.lineWidth = 4
    g.beginPath()
    const teeth = 18
    for (let i = 0; i <= teeth * 4; i++) {
      const a = (i / (teeth * 4)) * Math.PI * 2
      const r = i % 4 < 2 ? 170 : 145
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    }
    g.stroke()
    for (const r of [110, 48]) {
      g.beginPath()
      g.arc(cx, cy, r, 0, Math.PI * 2)
      g.stroke()
    }
    g.lineWidth = 2
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      g.beginPath()
      g.arc(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80, 14, 0, Math.PI * 2)
      g.stroke()
    }
    // A dimension line across it.
    g.strokeStyle = '#b5382c'
    g.beginPath()
    g.moveTo(cx - 170, cy + 200)
    g.lineTo(cx + 170, cy + 200)
    g.stroke()
    g.fillStyle = '#b5382c'
    g.font = `600 18px ${MONO}`
    g.textAlign = 'center'
    g.fillText('Ø 340', cx, cy + 192)
    // Title block.
    g.strokeStyle = '#1d2a44'
    g.lineWidth = 2
    g.strokeRect(24, h - 120, w - 48, 96)
    g.beginPath()
    g.moveTo(24, h - 76)
    g.lineTo(w - 24, h - 76)
    g.stroke()
    g.fillStyle = '#1d2a44'
    g.font = `800 34px ${MONO}`
    g.fillText('MACHINE SHOP', w / 2, h - 86)
    g.font = `500 16px ${MONO}`
    g.fillText('SPUR GEAR  ·  18 T  ·  MOD 4  ·  SHEET 1 OF 1', w / 2, h - 44)
  })
}

function fuelSign() {
  return canvasTexture(256, 160, (g) => {
    g.fillStyle = '#f2c230'
    g.fillRect(0, 0, 256, 160)
    g.fillStyle = '#111'
    g.fillRect(8, 8, 240, 144)
    g.fillStyle = '#f2c230'
    g.fillRect(14, 14, 228, 132)
    g.fillStyle = '#111'
    g.font = `800 30px ${MONO}`
    g.textAlign = 'center'
    g.fillText('FUEL', 128, 62)
    g.font = `700 18px ${MONO}`
    g.fillText('NO NAKED FLAMES', 128, 96)
    g.fillText('NO SMOKING', 128, 122)
  })
}

type Print = { tex: THREE.Texture; right: number; deep: number; y: number; w: number; h: number; frame: number; side: 1 | -1; dim: number }

/** All of it, against the side walls (`side` 1 is the wall at +right, facing the hall). */
export function GarageSigns() {
  const prints = useMemo<Print[]>(() => {
    const wall = GARAGE.half - 0.03
    const out: Print[] = []
    let n = 1
    for (const right of [BAYS.west, BAYS.east])
      for (const deep of BAYS.deep) {
        const side = right > 0 ? 1 : -1
        out.push({ tex: bayNumber(n++), right: side * wall, deep, y: 3.45, w: 0.62, h: 0.31, frame: 0, side, dim: 0.5 })
      }
    out.push({ tex: racePoster(), right: -wall, deep: 1.55, y: 2.15, w: 0.8, h: 1.1, frame: 0.035, side: -1, dim: 0.42 })
    out.push({ tex: shopPrint(), right: -wall, deep: 13.0, y: 2.25, w: 1.0, h: 1.375, frame: 0.04, side: -1, dim: 0.27 })
    out.push({ tex: fuelSign(), right: -wall, deep: 8.05, y: 1.45, w: 0.32, h: 0.2, frame: 0, side: -1, dim: 0.5 })
    return out
  }, [])
  useEffect(() => () => prints.forEach((p) => p.tex.dispose()), [prints])
  const frameMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0e0f12', roughness: 0.6, metalness: 0.3 }), [])
  useEffect(() => () => frameMat.dispose(), [frameMat])
  return (
    <>
      {prints.map((p, i) => {
        const [x, z] = hallToWorld(p.right, p.deep)
        // A wall at +right is at world -x and faces +x; the one at -right faces -x.
        const ry = p.side > 0 ? Math.PI / 2 : -Math.PI / 2
        return (
          <group key={i} position={[x, p.y, z]} rotation-y={ry}>
            {p.frame > 0 && (
              <mesh position-z={-0.012} material={frameMat}>
                <boxGeometry args={[p.w + 2 * p.frame, p.h + 2 * p.frame, 0.03]} />
              </mesh>
            )}
            <mesh position-z={0.005}>
              <planeGeometry args={[p.w, p.h]} />
              <meshBasicMaterial map={p.tex} color={new THREE.Color(p.dim, p.dim, p.dim)} />
            </mesh>
          </group>
        )
      })}
    </>
  )
}
