import { useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useIdleScrollTop } from './idlescroll'
import { hubActions, useHub } from '../hub/client'
import { useMedia, useTick } from '../dash/state'
import { NextSteps } from './nextsteps'
import { buildTasks, clockOf, durationOf, type DoneRow, type TaskRow } from './tasks'
import { useStation } from './stationStore'
import { usePanelBox } from './panelbox'
import './sidebar.css'
import './fit.css'

/**
 * Talk mode's right-hand sidebar, outside the conversation: the next steps
 * behind a small count badge at the top, what is running now as cards (the
 * job's own step count as a thin bar, a timer that ticks each second), and
 * what finished in the last hour as one muted line each — a failed one with
 * why and a Retry. Collapsible; closed by default on a narrow screen.
 */

const KEY = 'jarvis.tasks.open'
const readPref = (): boolean | null => {
  try {
    const v = localStorage.getItem(KEY)
    return v === '1' ? true : v === '0' ? false : null
  } catch {
    return null
  }
}

const ONLY_KEY = 'jarvis.tasks.runningOnly'
const readOnly = (): boolean => {
  try {
    return localStorage.getItem(ONLY_KEY) !== '0'
  } catch {
    return true
  }
}

function openTask(row: TaskRow) {
  const st = useStation.getState()
  if (row.kind === 'job') st.select({ kind: 'job', id: row.id, zone: 'jobs' })
  else {
    st.setDesk({ tab: 'code', session: row.id })
    st.setMode('talk')
  }
}

const KIND = { job: 'Background job', desk: 'Claude Code' } as const
const projectName = (p: string) => (p ? p[0].toUpperCase() + p.slice(1).replace(/_/g, ' ') : '')

function Card({ row, now, open = true }: { row: TaskRow; now: number; open?: boolean }) {
  const pct = row.progress ? Math.round((row.progress.done / row.progress.total) * 100) : null
  const live = row.state === 'running' || row.state === 'retrying'
  return (
    <article className={`tk-card s-${row.state}`} aria-label={row.title}>
      {open ? (
        <button type="button" className="tk-title" onClick={() => openTask(row)} title={row.title}>
          {row.title}
        </button>
      ) : (
        <p className="tk-title static" title={row.title}>
          {row.title}
        </p>
      )}
      <p className="tk-status" title={row.status}>
        {row.status}
      </p>
      <div className={`tk-bar${pct === null && live ? ' indet' : ''}`} role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined} aria-valuetext={pct === null ? 'In progress' : `${row.progress!.done} of ${row.progress!.total} steps`}>
        {pct !== null && <i style={{ width: `${pct}%` }} />}
        {pct === null && live && <i />}
      </div>
      <p className="tk-meta">
        <span>
          {[projectName(row.project), KIND[row.kind], row.progress ? `${row.progress.done} of ${row.progress.total} steps` : ''].filter(Boolean).join(' · ')}
        </span>
        <time>{clockOf(now - row.since)}</time>
      </p>
    </article>
  )
}

function Retry({ row }: { row: NonNullable<DoneRow['retry']> }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      await hubActions.startJob(row.title, row.project, row.instructions)
      useHub.getState().say('Started again')
    } catch (err) {
      useHub.getState().say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className="tk-retry" disabled={busy} onClick={run}>
      Retry
    </button>
  )
}

const ICON = {
  done: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  failed: <path d="m6.5 6.5 11 11m0-11-11 11" />,
  stopped: <path d="M6 12h12" />,
}

function Finished({ row }: { row: DoneRow }) {
  return (
    <li className={`tk-done o-${row.outcome}`}>
      <svg viewBox="0 0 24 24" aria-label={row.outcome === 'done' ? 'Finished' : row.outcome === 'failed' ? 'Failed' : 'Stopped'}>{ICON[row.outcome]}</svg>
      <span className="tk-done-title" title={row.title}>
        {row.title}
      </span>
      <time>{durationOf(row.durationMs)}</time>
      {row.outcome === 'failed' && (
        <p className="tk-reason">
          <span title={row.reason}>{row.reason}</span>
          {row.retry && <Retry row={row.retry} />}
        </p>
      )}
    </li>
  )
}

/** The grips and header handlers that make a Tasks panel movable and resizable (not in Focus, where it is a fixed column). */
function useTasksBox(ref: RefObject<HTMLElement | null>) {
  const focus = useStation((s) => s.focus)
  const box = usePanelBox(ref, !focus)
  const cls = `${box.sized ? ' sw' : ''}${box.moved ? ' mv' : ''}${box.active ? ' dragging' : ''}`
  const grips = focus ? null : (
    <>
      {(['w', 's', 'sw'] as const).map((g) => (
        <span key={g} className={`tk-grip tk-grip-${g}`} title="Drag to resize (double-click to reset)" {...box.drag(g)} />
      ))}
    </>
  )
  return { cls, style: box.style as CSSProperties, head: focus ? {} : box.drag('move'), grips }
}

export function TaskSidebar() {
  const panel = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const tk = useTasksBox(panel)
  const jobs = useHub((s) => s.state?.jobs)
  const sessions = useHub((s) => s.code.sessions)
  const waiting = useHub((s) => s.state?.need?.waiting ?? 0)
  const wide = useMedia('(min-width: 1900px)')
  const [pref, setPref] = useState<boolean | null>(readPref)
  const [stepsOpen, setStepsOpen] = useState(false)
  const [only, setOnly] = useState(readOnly)
  useTick(1000)
  const open = pref ?? wide
  const toggle = () => {
    setPref(!open)
    try {
      localStorage.setItem(KEY, open ? '0' : '1')
    } catch {
      /* private mode: the choice lasts until the page reloads */
    }
  }
  const toggleOnly = () => {
    setOnly(!only)
    try {
      localStorage.setItem(ONLY_KEY, only ? '0' : '1')
    } catch {
      /* private mode: the choice lasts until the page reloads */
    }
  }
  const now = Date.now()
  const { active, finished } = buildTasks(jobs, sessions, now)
  useIdleScrollTop(body, open && active.length === 0)
  if (!open)
    return (
      <button type="button" className="tk-tab" onClick={toggle} aria-expanded={false} aria-label={`Show tasks${active.length ? `, ${active.length} running` : ''}${waiting ? `, ${waiting} next steps` : ''}`}>
        Tasks
        {active.length + waiting > 0 && <b>{active.length + waiting}</b>}
      </button>
    )
  return (
    <aside ref={panel} className={`tk${tk.cls}`} style={tk.style} aria-label="Tasks">
      <header className="tk-head tk-move" title="Drag to move (double-click to put back)" {...tk.head}>
        <h2>Tasks</h2>
        {waiting > 0 && (
          <button type="button" className="tk-badge" aria-expanded={stepsOpen} onClick={() => setStepsOpen((o) => !o)}>
            {waiting === 1 ? '1 next step' : `${waiting} next steps`}
            <svg viewBox="0 0 24 24" aria-hidden className={stepsOpen ? 'up' : ''}>
              <path d="m7 10 5 5 5-5" />
            </svg>
          </button>
        )}
        <button type="button" className="tk-collapse" onClick={toggle} aria-label="Hide tasks" title="Hide tasks">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="m10 7 5 5-5 5" />
          </svg>
        </button>
      </header>
      <div className="tk-body" ref={body}>
        {stepsOpen && waiting > 0 && <NextSteps />}
        <div className="tk-filter">
          <button type="button" className="tk-only" aria-pressed={only} onClick={toggleOnly}>
            {only ? 'Show all' : 'Running only'}
          </button>
          <span className="tk-count">{only ? `${active.length} running · ${finished.length} hidden` : `${active.length} running · ${finished.length} finished`}</span>
        </div>
        <section aria-label="Running">
          {active.length ? (
            active.map((r) => <Card key={r.id} row={r} now={now} />)
          ) : (
            <p className="tk-empty">Nothing is running.</p>
          )}
        </section>
        {!only && finished.length > 0 && (
          <section aria-label="Finished in the last hour">
            <h3 className="tk-sub">Finished</h3>
            <ul className="tk-done-list">
              {finished.map((r) => (
                <Finished key={r.id} row={r} />
              ))}
            </ul>
          </section>
        )}
      </div>
      {tk.grips}
    </aside>
  )
}

/**
 * Focus mode's right column: only what is running now, each with its status,
 * progress bar and timer. A job's card just reports; a Claude Code session's
 * opens its tab on the left. Nothing here moves him off the conversation.
 */
export function FocusTasks() {
  const panel = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const tk = useTasksBox(panel)
  const jobs = useHub((s) => s.state?.jobs)
  const sessions = useHub((s) => s.code.sessions)
  useTick(1000)
  const now = Date.now()
  const { active } = buildTasks(jobs, sessions, now)
  useIdleScrollTop(body, active.length === 0)
  return (
    <aside ref={panel} className={`tk tk-focus${tk.cls}`} style={tk.style} aria-label="Running now">
      <header className="tk-head tk-move" title="Drag to move (double-click to put back)" {...tk.head}>
        <h2>Running</h2>
        <span className="tk-count">{active.length ? `${active.length} now` : 'idle'}</span>
      </header>
      <div className="tk-body" ref={body}>
        {active.length ? active.map((r) => <Card key={r.id} row={r} now={now} open={r.kind === 'desk'} />) : <p className="tk-empty">Nothing is running.</p>}
      </div>
      {tk.grips}
    </aside>
  )
}
