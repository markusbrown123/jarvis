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
