import { useEffect, useState } from 'react'
import { hubActions, useHub } from '../hub/client'
import { useNextCard } from '../dash/NeedsFeed'
import { loadDismissed, pickAlert, saveDismissed, waitingQueue, type Waiting } from './alertlogic'
import { useStation } from './stationStore'
import './needsalert.css'

const SNOOZE_MS = 4 * 3600_000

/**
 * One large frosted-glass card in the middle of the screen whenever a Needs item, a job or a Claude Code
 * session is waiting on Markus. It shows the title and what is needed, with Open, Snooze and Dismiss. It shows
 * in Talk, Walk, Clean and Focus (not during the opening flight or the idle cinematic mode), never takes
 * keyboard focus (no autofocus; the page keeps its typing), and hides itself when nothing waits or he dismisses
 * that item. Dismiss lasts for the browser session; Snooze is 4 hours.
 */
export function NeedsAlert() {
  const { card } = useNextCard()
  const jobs = useHub((s) => s.state?.jobs)
  const sessions = useHub((s) => s.code.sessions)
  const introDone = useStation((s) => s.intro === 'done')
  const screenUp = useStation((s) => Boolean(s.screen))
  const mode = useStation((s) => s.mode)
  const [dismissed, setDismissed] = useState<string[]>(loadDismissed)
  const [snoozed, setSnoozed] = useState<Record<string, number>>({})
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  // A snoozed item comes back when its time is up.
  useEffect(() => {
    const next = Math.min(...Object.values(snoozed).filter((t) => t > now), Infinity)
    if (!Number.isFinite(next)) return
    const id = window.setTimeout(() => setNow(Date.now()), Math.min(next - now + 50, 2 ** 31 - 1))
    return () => window.clearTimeout(id)
  }, [snoozed, now])
  const queue = waitingQueue(card, Object.values(jobs ?? {}), sessions)
  const w: Waiting | null = pickAlert(queue, { dismissed, snoozedUntil: snoozed, now: Date.now(), introDone, screenUp, mode })
  if (!w) return null
  const dismiss = () => {
    const next = [...dismissed, w.key]
    setDismissed(next)
    saveDismissed(next)
  }
  const snooze = async () => {
    setBusy(true)
    try {
      if (w.kind === 'need') for (const id of w.ids) await hubActions.snoozeItem(id)
      setSnoozed((s) => ({ ...s, [w.key]: Date.now() + SNOOZE_MS }))
      setNow(Date.now())
    } catch (err) {
      useHub.getState().say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const open = () => {
    const st = useStation.getState()
    if (w.kind === 'need') st.openNeeds()
    else if (w.kind === 'code') st.setDesk({ tab: 'code', session: w.ids[0] })
    else useHub.getState().go('jobs')
  }
  const chip = w.kind === 'need' ? 'Needs you' : w.kind === 'code' ? 'Claude Code is asking' : 'A job needs you'
  return (
    <div className="na-wrap">
      <div className="na-card" role="status" aria-live="polite" aria-label={chip}>
        <span className="na-chip">{chip}</span>
        <h2 className="na-title">{w.title}</h2>
        {w.line && <p className="na-line">{w.line}</p>}
        <div className="na-buttons">
          <button type="button" className="na-btn" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={open}>
            Open
          </button>
          <button type="button" className="na-btn" tabIndex={-1} disabled={busy} onMouseDown={(e) => e.preventDefault()} onClick={snooze}>
            Snooze 4 h
          </button>
          <button type="button" className="na-btn na-ghost" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={dismiss}>
            Dismiss
          </button>
        </div>
      </div>
    </div>
  )
}
