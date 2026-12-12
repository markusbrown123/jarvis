import { useState } from 'react'
import { hubActions, useHub } from '../hub/client'
import { useNextCard } from '../dash/NeedsFeed'
import { bannerVisible, loadDismissed, saveDismissed } from './bannerlogic'
import { useStation } from './stationStore'
import './needsbanner.css'

/**
 * A large "Needs you" banner centred over the station whenever a Needs item is open, in every mode
 * (talk, walk, music, the game). It shows the top item's title and a short line, with Dismiss (hides this
 * item for the session) and Snooze (hides it for 4 hours, and the hub moves on to the next step).
 * It sits in the upper middle and only the card takes clicks, so the chat input stays clear and usable.
 */
export function NeedsBanner() {
  const { card } = useNextCard()
  const introDone = useStation((s) => s.intro === 'done')
  const screenUp = useStation((s) => Boolean(s.screen))
  const [dismissed, setDismissed] = useState<string[]>(loadDismissed)
  const [busy, setBusy] = useState(false)
  if (!card || !bannerVisible({ cardKey: card.key, dismissed, introDone, screenUp })) return null
  const dismiss = () => {
    const next = [...dismissed, card.key]
    setDismissed(next)
    saveDismissed(next)
  }
  const snooze = async () => {
    setBusy(true)
    try {
      for (const id of card.ids) await hubActions.snoozeItem(id)
    } catch (err) {
      useHub.getState().say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const line = card.action && card.action !== card.title ? card.action : card.why
  return (
    <div className="nb-wrap" role="region" aria-label="Needs you">
      <div className="nb-card" role="alert">
        <span className="nb-chip">Needs you</span>
        <h2 className="nb-title">{card.title}</h2>
        {line && <p className="nb-line">{line.length > 160 ? `${line.slice(0, 157)}…` : line}</p>}
        <div className="nb-buttons">
          <button type="button" className="nb-btn" onClick={() => useStation.getState().openNeeds()}>
            Open
          </button>
          <button type="button" className="nb-btn" disabled={busy} onClick={snooze}>
            Snooze 4 h
          </button>
          <button type="button" className="nb-btn nb-ghost" onClick={dismiss}>
            Dismiss
          </button>
        </div>
      </div>
    </div>
  )
}
