import { useSyncExternalStore } from 'react'

/**
 * The room's lights, set by Markus like a Hue app: one master level, a
 * warm-to-cool temperature, an on/off switch, scenes and a slider per zone.
 * It is a base level only: the scene multiplies the house's warm lights, the
 * warm LEDs, the picture spots and the desk's light by `LAMP`.
 *
 * Two groups. The general lights: the master level scales all of them, down
 * to 0 = dark (the house's lights, the sun, the sky's light through the glass
 * and the moon, the reflections, JARVIS's light on the room, the garage's main
 * lights). The Daylight slider and the blinds scale the natural part further
 * (`naturalGain`); the master level scales them too, day or night, so 0% is
 * dark with the blinds open. The RGB / accent lights (the desk RGB, the garage's LEDs and floor
 * outlines) have a level each and ignore the master level. Blackout puts
 * the general lights out and shuts the blinds but leaves the RGB lights on; the
 * switch puts everything out. The beat pulse only ever drives the RGB group, on
 * top of its own level: the general lights never rise above theirs. At the
 * defaults (on, 100%, neutral, daylight 100, blinds open) nothing changes.
 * Kept in this browser only.
 */

const KEY = 'jarvis.roomLight.v1'

export type Zone = 'ceiling' | 'desk'
export const ZONES: { zone: Zone; label: string }[] = [
  { zone: 'ceiling', label: 'Ceiling' },
  { zone: 'desk', label: 'Desk' },
]

export type Rgb = 'desk' | 'garage'
export const RGBS: { rgb: Rgb; label: string }[] = [
  { rgb: 'desk', label: 'Desk RGB' },
  { rgb: 'garage', label: 'Garage LEDs' },
]

export type RoomLight = { on: boolean; level: number; warmth: number; zones: Record<Zone, number>; daylight: number; blinds: boolean; blackout: boolean; rgb: Record<Rgb, number> }

type Preset = { name: string; level: number; warmth: number; zones?: Partial<Record<Zone, number>>; blinds?: boolean; blackout?: boolean }
export const SCENES: Preset[] = [
  { name: 'Bright', level: 100, warmth: 55 },
  { name: 'Relax', level: 70, warmth: 20 },
  { name: 'Evening', level: 45, warmth: 8 },
  { name: 'Night', level: 12, warmth: 4, zones: { desk: 60 } },
  { name: 'Cinema', level: 30, warmth: 25, zones: { ceiling: 10, desk: 50 } },
  { name: 'Blackout', level: 0, warmth: 50, blackout: true },
]

const DEFAULT: RoomLight = { on: true, level: 100, warmth: 50, zones: { ceiling: 100, desk: 100 }, daylight: 100, blinds: false, blackout: false, rgb: { desk: 100, garage: 100 } }

const pct = (v: unknown, fallback: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : fallback
}

function sanitize(raw: Partial<RoomLight> | null | undefined): RoomLight {
  return {
    on: raw?.on !== false,
    level: pct(raw?.level, DEFAULT.level),
    warmth: pct(raw?.warmth, DEFAULT.warmth),
    zones: { ceiling: pct(raw?.zones?.ceiling, 100), desk: pct(raw?.zones?.desk, 100) },
    daylight: pct(raw?.daylight, DEFAULT.daylight),
    blinds: raw?.blinds === true,
    blackout: raw?.blackout === true,
    rgb: { desk: pct(raw?.rgb?.desk, 100), garage: pct(raw?.rgb?.garage, 100) },
  }
}

function load(): RoomLight {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<RoomLight> | null)
  } catch {
    return DEFAULT
  }
}

let current: RoomLight = load()
const listeners = new Set<() => void>()

export const getRoomLight = () => current

/** What the scene reads each frame, eased towards the setting: a gain per zone, the master level, the daylight (0 with the blinds shut), the colour temperature as an rgb tint (neutral is 1, 1, 1) and a gain per RGB group (not on the master level). */
export const LAMP = { ceiling: 1, desk: 1, master: 1, day: 1, r: 1, g: 1, b: 1, rgbDesk: 1, rgbGarage: 1 }

/** How much of the sun, the sky's light and the moon gets into the room: the master level, then the daylight and the blinds. `_night` (SKY.uNight) is not used: 0% is dark by day too. */
export const naturalGain = (_night?: number) => LAMP.day * LAMP.master

/** Warm (0) to cool (100) as a tint whose brightest channel is 1, so the temperature never adds light. */
function tint(warmth: number): [number, number, number] {
  const t = (warmth - 50) / 50
  return t < 0 ? [1, 1 + t * 0.2, 1 + t * 0.5] : [1 - t * 0.28, 1 - t * 0.1, 1]
}

function target() {
  const s = current
  const k = s.on && !s.blackout ? s.level / 100 : 0
  const rgb = s.on ? 1 : 0
  const [r, g, b] = tint(s.warmth)
  return { ceiling: k * (s.zones.ceiling / 100), desk: k * (s.zones.desk / 100), master: k, day: s.blinds || s.blackout ? 0 : s.daylight / 100, r, g, b, rgbDesk: rgb * (s.rgb.desk / 100), rgbGarage: rgb * (s.rgb.garage / 100) }
}

let raf = 0
function ease() {
  raf = 0
  const to = target()
  let moving = false
  for (const k of Object.keys(LAMP) as (keyof typeof LAMP)[]) {
    const d = to[k] - LAMP[k]
    if (Math.abs(d) < 0.002) LAMP[k] = to[k]
    else {
      LAMP[k] += d * 0.2
      moving = true
    }
  }
  if (moving) raf = requestAnimationFrame(ease)
}

Object.assign(LAMP, target())

export function setRoomLight(patch: Partial<Omit<RoomLight, 'zones' | 'rgb'>> & { zones?: Partial<Record<Zone, number>>; rgb?: Partial<Record<Rgb, number>> }): void {
  current = sanitize({ ...current, ...patch, zones: { ...current.zones, ...patch.zones }, rgb: { ...current.rgb, ...patch.rgb } })
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    /* per-browser preference only */
  }
  if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(ease)
  for (const l of listeners) l()
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useRoomLight(): RoomLight {
  return useSyncExternalStore(subscribe, () => current)
}

/** The scene whose settings the lights are at now, if any. */
export function activeScene(s: RoomLight): string | null {
  if (!s.on) return null
  if (s.blackout) return SCENES.find((p) => p.blackout)?.name ?? null
  return (
    SCENES.find(
      (p) => !p.blackout && p.level === s.level && p.warmth === s.warmth && (p.blinds === undefined || p.blinds === s.blinds) && (['ceiling', 'desk'] as Zone[]).every((z) => s.zones[z] === (p.zones?.[z] ?? 100)),
    )?.name ?? null
  )
}

export function setScene(name: string): boolean {
  const p = SCENES.find((s) => s.name.toLowerCase() === name.toLowerCase())
  if (!p) return false
  if (p.blackout) {
    setRoomLight({ on: true, blackout: true })
    return true
  }
  setRoomLight({ on: true, blackout: false, level: p.level, warmth: p.warmth, zones: { ceiling: p.zones?.ceiling ?? 100, desk: p.zones?.desk ?? 100 }, ...(p.blinds === undefined ? {} : { blinds: p.blinds }) })
  return true
}

/** JARVIS's `room_lights` tool: level 0..100 (of one zone if `zone` is given), on (everything), blackout (RGB only), rgb 0..100 (of one RGB group if `rgb_group` is given), warmth 0..100 (0 warmest), a scene name, or a nudge. */
export function applyRoomLightCommand(
  args: { level?: unknown; on?: unknown; daylight?: unknown; blinds?: unknown; blackout?: unknown; rgb?: unknown; rgb_group?: unknown; warmth?: unknown; scene?: unknown; zone?: unknown; adjust?: unknown } | undefined,
): void {
  const a = args ?? {}
  if (typeof a.scene === 'string' && setScene(a.scene)) return
  const patch: Parameters<typeof setRoomLight>[0] = {}
  if (typeof a.on === 'boolean') {
    patch.on = a.on
    if (a.on) patch.blackout = false
  }
  if (typeof a.blackout === 'boolean') {
    patch.blackout = a.blackout
    if (a.blackout) patch.on = true
  }
  const zone = ZONES.find((z) => z.zone === a.zone)?.zone
  if (a.level !== undefined && Number.isFinite(Number(a.level))) {
    if (zone) patch.zones = { [zone]: Number(a.level) }
    else patch.level = Number(a.level)
    if (a.on === undefined) patch.on = true
    if (a.blackout === undefined) patch.blackout = false
  }
  if (a.rgb !== undefined) {
    const n = typeof a.rgb === 'boolean' ? (a.rgb ? 100 : 0) : Number(a.rgb)
    if (Number.isFinite(n)) {
      const group = RGBS.find((g) => g.rgb === a.rgb_group)?.rgb
      patch.rgb = group ? { [group]: n } : { desk: n, garage: n }
      if (n > 0 && a.on === undefined) patch.on = true
    }
  }
  if (a.daylight !== undefined && Number.isFinite(Number(a.daylight))) patch.daylight = Number(a.daylight)
  if (typeof a.blinds === 'boolean') patch.blinds = a.blinds
  if (a.warmth !== undefined && Number.isFinite(Number(a.warmth))) patch.warmth = Number(a.warmth)
  const step = { dimmer: { level: -20 }, brighter: { level: 20 }, warmer: { warmth: -20 }, cooler: { warmth: 20 } }[String(a.adjust)]
  if (step?.level) {
    patch.level = current.level + step.level
    patch.on = true
    patch.blackout = false
  }
  if (step?.warmth) patch.warmth = current.warmth + step.warmth
  setRoomLight(patch)
}
