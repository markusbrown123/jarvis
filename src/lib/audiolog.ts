/**
 * Every sound JARVIS starts, with where it came from.
 *
 * "I heard him say it twice" is only answerable by knowing which source made
 * each sound: a second speaker, a cue, a bed. Read it in the console with
 * `__jarvisAudio()`, or watch `[jarvis] audio start` lines.
 */

export type AudioStart = {
  at: number
  /** `speech:system#3`, `speech:elevenlabs#3`, `cue:wake`, `music:work` … */
  source: string
  detail: string
}

const MAX = 200
const starts: AudioStart[] = []

export function audioStart(source: string, detail = ''): void {
  starts.push({ at: Date.now(), source, detail })
  if (starts.length > MAX) starts.shift()
  console.debug('[jarvis] audio start', source, detail)
}

export const audioStarts = (): AudioStart[] => starts.slice()

if (typeof window !== 'undefined') {
  ;(window as unknown as { __jarvisAudio?: () => AudioStart[] }).__jarvisAudio = audioStarts
}

/**
 * What is making (or capturing) sound right now. Each module registers a
 * probe that answers with a detail line while its source is alive and null
 * when it is not, so the list can never go stale. `logActiveSources` prints
 * it; the music sync calls it while music plays, so anything that should have
 * gone quiet (the ambient bed, a noise burst) shows up by name.
 */
const probes = new Map<string, () => string | null>()

export function audioProbe(name: string, probe: () => string | null): void {
  probes.set(name, probe)
}

export function activeSources(): { name: string; detail: string }[] {
  const live: { name: string; detail: string }[] = []
  for (const [name, probe] of probes) {
    try {
      const detail = probe()
      if (detail !== null) live.push({ name, detail })
    } catch {
      /* a probe that throws is not a source */
    }
  }
  return live
}

export function logActiveSources(why: string): void {
  const live = activeSources()
  console.info(`[jarvis] audio sources (${why}): ${live.length ? live.map((s) => `${s.name} [${s.detail}]`).join(', ') : 'none'}`)
}

if (typeof window !== 'undefined') {
  ;(window as unknown as { __jarvisSources?: () => { name: string; detail: string }[] }).__jarvisSources = activeSources
}
