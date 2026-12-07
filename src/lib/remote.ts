import { useStore } from '../store'
import { speakingSince } from './tts'
import type { RemoteEvent } from './bridge'

/**
 * A conversation that another page is having.
 *
 * With the Mac and the iPhone both open, either may ask. The page that asked
 * runs the turn in App.respond and is the only one that speaks it; every other
 * page runs it here, from the frames the bridge relays: it shows the question
 * and the answer as they happen and says nothing, so the same words are never
 * coming out of two devices at once.
 *
 * Either way this page is "talking" for as long as the answer is coming, so the
 * rule that typing never cuts him off holds across devices: a message typed on
 * the iPhone while the Mac is mid-sentence waits for him to finish.
 */

/** Sound is coming out now, or he is in the middle of an answer — here or on another page. */
export const isTalking = () => useStore.getState().phase === 'speaking' || speakingSince() !== 0

export type RemoteDeps = {
  /** Another page's question takes the floor: quiet this page and supersede its own turn. Returns the new turn number. */
  takeOver: () => number
  /** The turn number now — if it has moved, the user acted on this page since. */
  turn: () => number
  /** The answer is over: hand the page back (typed message waiting, or stand by). */
  settled: () => void
}

type Current = {
  ask: string
  /** Before the page has started (or after it has gone offline) it only shows the words and touches nothing else. */
  quiet: boolean
  token: number
  started: boolean
  turnId: string
}

export function createRemoteTurns(deps: RemoteDeps) {
  let cur: Current | null = null
  let ids = 0
  const id = () => `r${++ids}`

  const begin = (ask: string): Current => {
    const phase = useStore.getState().phase
    if (phase === 'offline' || phase === 'boot') {
      cur = { ask, quiet: true, token: -1, started: false, turnId: '' }
      return cur
    }
    cur = { ask, quiet: false, token: deps.takeOver(), started: false, turnId: '' }
    return cur
  }

  /** Still the answer in front of the user, and they have not stood him down. */
  const live = (c: Current) => !c.quiet && cur === c && deps.turn() === c.token

  const finish = (c: Current) => {
    if (cur === c) cur = null
    if (c.quiet) return
    // Stood down, or taken over by the next question, since it began.
    if (deps.turn() !== c.token) return
    useStore.getState().setActiveTool(null)
    deps.settled()
  }

  return (ev: RemoteEvent) => {
    const s = useStore.getState()

    if (ev.type === 'heard') {
      // The last question's cards go as the new one starts, as on the asking page.
      s.clearPanels()
      s.clearBlades()
      s.setCaption('')
      s.pushTurn({ id: id(), role: 'user', text: ev.text })
      if (!begin(ev.ask).quiet) s.setPhase('thinking')
      return
    }

    // Joined mid-answer (or missed the question): pick the answer up where it is.
    if (!cur && (ev.type === 'text' || ev.type === 'tool')) begin(ev.ask)
    const c = cur
    if (!c || c.ask !== ev.ask) return

    switch (ev.type) {
      case 'text':
        if (!c.started) {
          c.started = true
          if (live(c)) {
            s.setPhase('speaking')
            s.setActiveTool(null)
          }
          c.turnId = id()
          s.pushTurn({ id: c.turnId, role: 'jarvis', text: '' })
        }
        s.appendToTurn(c.turnId, ev.delta)
        break
      case 'tool':
        if (!live(c)) return
        if (!c.started) s.setPhase('tooling')
        s.setActiveTool(ev.name)
        break
      case 'done':
      case 'error':
        finish(c)
        break
    }
  }
}
