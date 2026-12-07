import { useCallback, useEffect, useState } from 'react'
import { useHub, hubActions } from '../hub/client'
import { ago } from '../hub/format'
import { Chip } from './shared'

/**
 * The task ledger (bridge/hub/ledger.mjs): every request, job and desk session,
 * kept on disk. What died when the bridge stopped, or was never confirmed done,
 * is listed here with a one-click Resume that relaunches it with its brief.
 */

type Entry = {
  id: string
  kind: 'job' | 'desk' | 'request'
  title: string
  request: string
  owner: string
  project: string
  files: string[]
  status: 'queued' | 'running' | 'done' | 'died'
  outcome: string | null
  note: string | null
  resumable: boolean
  resumedAs: string | null
  updatedAt: number
}

const TONE = { died: 'fail', queued: 'need', running: 'work', done: 'ok' } as const
const LABEL = { died: 'Died', queued: 'Not verified done', running: 'Running', done: 'Done' } as const

function useLedger() {
  const [entries, setEntries] = useState<Entry[]>([])
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    try {
      setEntries((await hubActions.ledger()).entries)
      setError(null)
    } catch (err) {
      setError((err as Error).message)
    }
  }, [])
  useEffect(() => {
    void load()
    const id = setInterval(() => document.visibilityState === 'visible' && void load(), 5000)
    return () => clearInterval(id)
  }, [load])
  return { entries, error, load }
}

function Row({ e, onResumed }: { e: Entry; onResumed: () => void }) {
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  return (
    <article className={`jobcard tone-${TONE[e.status]}`}>
      <header className="jobcard-head" onClick={() => setOpen(!open)}>
        <span className="job-dot" />
        <div className="jobcard-main">
          <div className="job-title" title={e.title}>
            {e.title}
          </div>
          <div className="job-sub">
            <Chip tone={TONE[e.status]}>{LABEL[e.status]}</Chip>
            <span>
              {e.kind === 'desk' ? 'desk session' : e.kind === 'job' ? 'background job' : 'request'} · {e.owner} · {e.project} · updated {ago(e.updatedAt)}
            </span>
          </div>
          {e.note && <div className="job-now">{e.note}</div>}
        </div>
        {e.resumable && (
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={async (ev) => {
              ev.stopPropagation()
              setBusy(true)
              try {
                await hubActions.resumeTask(e.id)
                useHub.getState().say('Relaunched with its original brief')
                onResumed()
              } catch (err) {
                useHub.getState().say((err as Error).message)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Resuming…' : 'Resume'}
          </button>
        )}
      </header>
      {open && (
        <div className="jobcard-body">
          <div className="job-line">
            <b>Brief:</b> {e.request}
          </div>
          {e.files.length > 0 && (
            <div className="job-line mono small">
              {e.files.length} files touched: {e.files.join(', ')}
            </div>
          )}
          {e.resumedAs && <div className="job-line small">Resumed as {e.resumedAs}</div>}
          <div className="job-line mono small">{e.id}</div>
        </div>
      )}
    </article>
  )
}

/** `only="attention"`: just what died, and nothing at all when nothing did (the Needs page). The Jobs page also lists what is not verified done. */
export function LedgerPanel({ only }: { only?: 'attention' }) {
  const { entries, error, load } = useLedger()
  const died = entries.filter((e) => e.status === 'died' && !e.resumedAs)
  const unverified = entries.filter((e) => e.status === 'queued')
  const attention = only === 'attention' ? died : [...died, ...unverified]
  const live = entries.filter((e) => e.status === 'running')
  const done = entries.filter((e) => e.status === 'done' || (e.status === 'died' && e.resumedAs))
  if (only === 'attention' && !attention.length) return null
  return (
    <section className="jobgroup">
      <header className="card-head">
        <h3>
          Task ledger <span className="mono muted">{attention.length}</span>
        </h3>
        <span className="muted small">
          {error ? `Ledger unavailable: ${error}` : 'Everything asked of JARVIS, kept on disk. Died or unconfirmed work is first; Resume relaunches it with its brief.'}
        </span>
      </header>
      {attention.map((e) => (
        <Row key={e.id} e={e} onResumed={load} />
      ))}
      {only !== 'attention' && (
        <>
          {live.map((e) => (
            <Row key={e.id} e={e} onResumed={load} />
          ))}
          {done.length > 0 && (
            <details>
              <summary className="muted small">Finished ({done.length})</summary>
              {done.slice(0, 60).map((e) => (
                <Row key={e.id} e={e} onResumed={load} />
              ))}
            </details>
          )}
        </>
      )}
    </section>
  )
}
