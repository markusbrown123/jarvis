import { create } from 'zustand'
import type * as THREE from 'three'

/**
 * The garage cabinet's two games, Snake and Night Run (Markus's arcade.js from garage-arcade/START_HERE.md,
 * brought into the module system unchanged in behaviour: a 320 x 240 canvas, `input`, `tick`, `draw`, `state`,
 * no timers and no network), and the one session the cabinet plays (arcadecabinet.tsx draws it on the screen,
 * walk.tsx routes the keys while you stand at it).
 */

export type ArcadeKey = 'left' | 'right' | 'up' | 'down' | 'start' | 'menu'
export type ArcadeState = { phase: 'menu' | 'play' | 'over' | 'won'; game: string; score: number }
export type GarageArcade = { input: (key: ArcadeKey) => void; tick: (seconds: number) => void; draw: () => void; readonly state: ArcadeState }

type Cell = { x: number; y: number }
type Car = { lane: number; y: number }

// Pass an offscreen canvas or the cabinet's existing screen canvas.
// The host drives tick and routes controls only while the cabinet is in use.
export function createGarageArcade(canvas: HTMLCanvasElement): GarageArcade {
  const ctx = canvas.getContext('2d')!
  canvas.width = 320
  canvas.height = 240
  const titles = ['Snake', 'Night Run']
  let choice = 0,
    phase: ArcadeState['phase'] = 'menu',
    score = 0,
    elapsed = 0,
    snake: Cell[] = [],
    food: Cell | undefined
  let heading: [number, number] = [1, 0],
    nextHeading: [number, number] = [1, 0],
    lane = 1,
    traffic: Car[] = [],
    spawnIn = 0,
    distance = 0
  const columns = 20,
    rows = 12
  const roadX = 55,
    laneWidth = 70

  function newFood(): Cell | undefined {
    const free: Cell[] = []
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        if (!snake.some((p) => p.x === x && p.y === y)) free.push({ x, y })
      }
    }
    return free[Math.floor(Math.random() * free.length)]
  }

  function start() {
    phase = 'play'
    score = elapsed = 0
    if (choice === 0) {
      snake = [
        { x: 8, y: 6 },
        { x: 7, y: 6 },
        { x: 6, y: 6 },
      ]
      heading = nextHeading = [1, 0]
      food = { x: 11, y: 6 }
    } else {
      lane = 1
      traffic = []
      spawnIn = 0.4
      distance = 0
    }
  }

  function input(key: ArcadeKey) {
    if (key === 'menu') {
      phase = 'menu'
      return
    }
    if (phase === 'menu') {
      if (key === 'start') start()
      else if (['left', 'right', 'up', 'down'].includes(key)) choice = 1 - choice
    } else if (phase === 'over' || phase === 'won') {
      if (key === 'start') start()
    } else if (choice === 0) {
      const dirs: Record<string, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }
      const d = dirs[key]
      if (d && (d[0] !== -heading[0] || d[1] !== -heading[1])) nextHeading = d
    } else if (key === 'left' || key === 'right') {
      lane = Math.min(2, Math.max(0, lane + (key === 'left' ? -1 : 1)))
    }
  }

  function advanceSnake() {
    heading = nextHeading
    const head = { x: snake[0].x + heading[0], y: snake[0].y + heading[1] }
    const eating = !!food && head.x === food.x && head.y === food.y
    const body = eating ? snake : snake.slice(0, -1)
    if (head.x < 0 || head.x >= columns || head.y < 0 || head.y >= rows || body.some((p) => p.x === head.x && p.y === head.y)) {
      phase = 'over'
      return
    }
    snake.unshift(head)
    if (!eating) snake.pop()
    else {
      score += 10
      food = newFood()
      if (!food) phase = 'won'
    }
  }

  function tick(seconds: number) {
    if (phase !== 'play' || !Number.isFinite(seconds)) return
    const dt = Math.min(0.1, Math.max(0, seconds))
    if (choice === 0) {
      elapsed += dt
      const period = Math.max(0.08, 0.16 - score / 4000)
      while (elapsed >= period && phase === 'play') {
        elapsed -= period
        advanceSnake()
      }
    } else {
      const speed = Math.min(185, 90 + score / 2)
      distance += speed * dt
      spawnIn -= dt
      if (spawnIn <= 0) {
        traffic.push({ lane: Math.floor(Math.random() * 3), y: -29 })
        spawnIn = 1.25
      }
      for (const car of traffic) {
        car.y += dt * speed
        if (car.lane === lane && car.y + 29 > 191 && car.y < 220) phase = 'over'
      }
      traffic = traffic.filter((car) => {
        if (car.y <= 240) return true
        score += 10
        return false
      })
    }
  }

  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  function label(str: string, x: number, y: number, size: number, color: string) {
    ctx.font = 'bold ' + size + 'px monospace'
    ctx.fillStyle = color
    ctx.fillText(str, x, y)
  }
  function vehicle(n: number, y: number, color: string) {
    const x = roadX + laneWidth * n + 22
    rect(x, y, 26, 29, color)
    rect(x + 4, y + 5, 18, 7, '#203348')
    rect(x + 4, y + 20, 18, 3, '#24323e')
  }
  function draw() {
    rect(0, 0, 320, 240, '#0a1421')
    if (phase === 'menu') {
      label('GARAGE ARCADE', 22, 53, 30, '#ffce65')
      for (let i = 0; i < titles.length; i++) {
        label((i === choice ? '> ' : '  ') + titles[i], 32, 104 + 38 * i, 23, i === choice ? '#77ffcf' : '#a3bbcf')
      }
      label('Arrows select   Enter plays', 18, 215, 16, '#f0f2f4')
      return
    }
    if (choice === 0) {
      rect(0, 40, 320, 192, '#192939')
      if (food) rect(food.x * 16 + 3, 40 + food.y * 16 + 3, 10, 10, '#ffbd58')
      snake.forEach((p, i) => rect(p.x * 16 + 1, 41 + p.y * 16, 14, 14, i === 0 ? '#e2ffd5' : '#57d6a1'))
    } else {
      rect(roadX, 0, 210, 240, '#253541')
      for (let n = 1; n <= 2; n++) {
        for (let y = (distance % 32) - 32; y < 240; y += 32) rect(roadX + n * 70 - 1, y, 2, 14, '#a1adb5')
      }
      traffic.forEach((car) => vehicle(car.lane, car.y, '#f7a86a'))
      vehicle(lane, 191, '#63e4e3')
    }
    rect(0, 0, 320, 30, '#0a1421')
    label(titles[choice], 8, 21, 17, '#f4f5f6')
    label('SCORE ' + score, 197, 21, 17, '#ffce65')
    if (phase === 'over' || phase === 'won') {
      rect(26, 85, 268, 74, '#101923')
      label(phase === 'won' ? 'Board cleared' : 'Game over', 46, 115, 23, '#ffce65')
      label('Enter to play again', 46, 144, 17, '#ffffff')
    }
  }
  return {
    input,
    tick,
    draw,
    get state() {
      return { phase, game: titles[choice], score }
    },
  }
}

// ---------------------------------------------------------------- the cabinet's one session

/**
 * One canvas and one game session for the life of the page: a graphics change or the garage remounting only
 * rebinds the screen texture to it, so controls and scores are never duplicated. There are no timers: the
 * games advance only from the cabinet's own frame callback while you play at it (arcadecabinet.tsx).
 */
let session: { canvas: HTMLCanvasElement; game: GarageArcade } | null = null
/** The screen textures currently showing the canvas (one per mounted cabinet; normally one). */
const screens = new Set<THREE.Texture>()

export function arcadeSession() {
  if (!session) {
    const canvas = document.createElement('canvas')
    const game = createGarageArcade(canvas)
    game.draw()
    session = { canvas, game }
  }
  return session
}

/** Redraw the canvas and mark every bound screen texture for upload. */
export function arcadePaint() {
  const s = arcadeSession()
  s.game.draw()
  for (const t of screens) t.needsUpdate = true
}

export function bindArcadeScreen(t: THREE.Texture) {
  screens.add(t)
  arcadePaint()
  return () => void screens.delete(t)
}

/** Whether you are playing at the cabinet (walk.tsx hands the keys to the game and holds the view on the screen). */
export const useArcade = create<{ active: boolean; phase: ArcadeState['phase']; game: string; score: number }>(() => ({ active: false, phase: 'menu', game: 'Snake', score: 0 }))

const publish = () => {
  const { phase, game, score } = arcadeSession().game.state
  const cur = useArcade.getState()
  if (cur.phase !== phase || cur.game !== game || cur.score !== score) useArcade.setState({ phase, game, score })
}

export function arcadeInput(key: ArcadeKey) {
  if (!useArcade.getState().active) return
  arcadeSession().game.input(key)
  arcadePaint()
  publish()
}

/** One step of play: only while active and playing (the cabinet's loop is not mounted otherwise). */
export function arcadeStep(seconds: number) {
  const { game } = arcadeSession()
  if (game.state.phase !== 'play') return
  game.tick(seconds)
  arcadePaint()
  publish()
}

export const enterArcade = () => {
  arcadeSession()
  useArcade.setState({ active: true })
  publish()
}
export const leaveArcade = () => useArcade.setState({ active: false })
