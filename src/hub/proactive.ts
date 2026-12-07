import { afkSeconds } from '../lib/afk'
import { hubActions, idleMs, useHub } from './client'

/**
 * A line the bridge wants said (bridge/hub/proactive.mjs: something finished,
 * failed, got stuck or needs him). This page answers whether he is here to hear
 * it: if it is hidden, sound is still locked, or nothing has moved for the
 * Settings "Go Clean after idle" time, it says "away" and the bridge texts him
 * instead. Otherwise it shows a toast at once and says the line as soon as he
 * is not mid-conversation. Output only: a muted microphone does not stop it.
 */

const WAIT_MS = 60_000

export function startProactive({ say, idle, soundReady }: { say: (text: string) => void; idle: () => boolean; soundReady: () => boolean }) {
  return ({ id, text }: { id: string; text: string }) => {
    const ack = (result: 'shown' | 'away') => void hubActions.proactiveAck(id, result).catch(() => {})
    if (document.visibilityState !== 'visible' || !soundReady() || idleMs() > afkSeconds() * 1000) return ack('away')
    ack('shown')
    useHub.getState().say(text, 9000)
    const until = Date.now() + WAIT_MS
    const timer = window.setInterval(() => {
      if (Date.now() > until || document.visibilityState !== 'visible') return window.clearInterval(timer)
      if (!idle()) return
      window.clearInterval(timer)
      say(text)
    }, 1000)
  }
}
