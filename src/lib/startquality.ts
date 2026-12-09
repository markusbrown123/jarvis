/**
 * The graphics quality a first visit starts at, from the screen. A saved choice (`graphics` in
 * `localStorage` `jarvis.dashboard`) always wins over this; the station's adaptive step-down
 * (`PerformanceMonitor`, `stepDown` in StationScene.tsx) still applies on top.
 *
 * A phone or tablet starts light. A laptop-sized screen starts on High (its pixel ratio is capped at
 * 1.5 instead of Ultra's 2, which is where a Retina laptop spends most of its GPU). A large or external
 * display starts on Ultra, as before.
 */
export type StartGraphics = 'low' | 'high' | 'ultra'

/** Screen area in CSS pixels up to which the screen counts as laptop-sized (1920x1080 = 2.07M is above it). */
export const LAPTOP_AREA = 1_800_000

export function startGraphics({ width, height, touch }: { width: number; height: number; dpr?: number; touch?: boolean }): StartGraphics {
  if (touch) return 'low'
  if (!(width > 0) || !(height > 0)) return 'ultra'
  return width * height <= LAPTOP_AREA ? 'high' : 'ultra'
}
