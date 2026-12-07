import { useEffect, useRef } from 'react'
import { create } from 'zustand'
import { ProjectBody } from '../dash/ProjectView'
import { useTick } from '../dash/state'
import { useHub } from '../hub/client'
import { ago, elapsed } from '../hub/format'
import { useStreams } from '../hub/streams'
import { EXPLORER } from './explorer.config'
import type { Tile } from './feed'
import { STATE_WORD } from './feed'
import { buildMission, type DoneRow, type NeedRow, type Progress, type TileView } from './mission'
import { useStation } from './stationStore'
import { openRow } from './usefeed'
import './missioncontrol.css'

/** Mission control: five tiles for the current focus, and the one you opened in full (mission.ts). */

const useMission = create<{ open: Tile | null; set: (t: Tile | null) => void }>((set) => ({ open: null, set: (open) => set({ open }) }))

function useMissionView(): TileView[] {
  const jobs = useHub((s) => s.state?.jobs)
  const items = useHub((s) => s.state?.items)
  const sessions = useHub((s) => s.code.sessions)
  const streams = useStreams((s) => s.data?.streams)
  useTick(1000)
  return buildMission({ jobs, items, sessions, streams })
}

/** The project a tile is part of: real estate's two, and the client-site streams that Automaton's runs build. */
const PROJECT_OF: Record<Tile, string> = { higgsfield: 'realestate', pipeline: 'realestate', explorer: 'automaton', automaton: 'automaton', premium: 'automaton' }

/** The tiles with their own entry in bases/panels.json: each reads its own folder, brief and outputs, not its project's. */
const OWN_PANEL = new Set<Tile>(['explorer', 'automaton', 'premium'])

const tileState = (t: TileView) => (t.needs.length ? 'needs' : t.working.length ? 'busy' : 'idle')

function tileLine(t: TileView): string {
  const parts = [t.working.length && `${t.working.length} working`, t.needs.length && `${t.needs.length} need${t.needs.length === 1 ? 's' : ''} you`].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Nothing running'
}

/** One segment per milestone, ticked ones lit: the bar is the brief's checklist, nothing else. */
function Bar({ p, big }: { p: Progress | null; big?: boolean }) {
  if (!p) return <span className={`ms-bar none${big ? ' big' : ''}`} title="No brief to read" />
  return (
    <span className={`ms-bar${big ? ' big' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done} title={`${p.done} of ${p.total} milestones ticked`}>
      {Array.from({ length: p.total }, (_, i) => (
        <i key={i} className={i < p.done ? 'on' : ''} />
      ))}
    </span>
  )
}

function Bar5({ tiles }: { tiles: TileView[] }) {
  const open = useMission((s) => s.open)
  const set = useMission((s) => s.set)
  return (
    <div className="ms-bar5" role="toolbar" aria-label="Current focus">
      {tiles.map((t) => (
        <button key={t.id} type="button" className={`ms-tile s-${tileState(t)}${open === t.id ? ' on' : ''}`} onClick={() => set(open === t.id ? null : t.id)} aria-pressed={open === t.id}>
          <span className="ms-tile-top">
            <i className="ms-dot" />
            <span className="ms-name">{t.name}</span>
          </span>
          <span className="ms-pct">{t.progress ? `${t.progress.pct}%` : '—'}</span>
          <Bar p={t.progress} />
          <span className="ms-tile-line">{tileLine(t)}</span>
        </button>
      ))}
    </div>
  )
}

function Needs({ rows, close }: { rows: NeedRow[]; close: () => void }) {
  const select = useStation((s) => s.select)
  const go = (n: NeedRow) => {
    if (n.row) openRow(n.row)
    else if (n.itemId) select({ kind: 'item', id: n.itemId, zone: 'needs' })
    else return
    close()
  }
  if (!rows.length) return <p className="ms-empty">Nothing is waiting on you here.</p>
  return (
    <>
      {rows.map((n) => (
        <button key={`${n.kind}:${n.key}`} type="button" className="ms-row s-needs" onClick={() => go(n)} disabled={n.kind === 'milestone'}>
          <span className="ms-row-title">
            {n.priority && <b className="ms-pri">{n.priority}</b>}
            {n.title}
          </span>
          {n.why && <span className="ms-row-sub">{n.why}</span>}
        </button>
      ))}
    </>
  )
}

function Finished({ rows, close }: { rows: DoneRow[]; close: () => void }) {
  const select = useStation((s) => s.select)
  if (!rows.length) return <p className="ms-empty">Nothing finished in the last week.</p>
  return (
    <>
      {rows.map((d) => (
        <button
          key={d.id}
          type="button"
          className={`ms-row ${d.ok ? 's-ok' : 's-bad'}`}
          onClick={() => {
            select({ kind: 'job', id: d.id, zone: 'jobs' })
            close()
          }}
        >
          <span className="ms-row-title">
            <b className="ms-mark">{d.ok ? '✓' : '✕'}</b>
            {d.title}
          </span>
          <span className="ms-row-sub">
            {d.ok ? 'Done' : 'Failed'} {ago(d.at)}
            {d.last && ` · ${d.last}`}
          </span>
        </button>
      ))}
    </>
  )
}

/** The tower explorer, framed. Focus goes into it so the arrow keys and WASD walk straight away. */
function ExplorerPanel({ t }: { t: TileView }) {
  const set = useMission((s) => s.set)
  const frame = useRef<HTMLIFrameElement>(null)
  return (
    <section className="ms-panel ms-explorer" aria-label={t.name}>
      <header className="ms-head">
        <div>
          <h2>{EXPLORER.title}</h2>
          <p>Click a floor, step into a room, walk with the arrow keys or WASD</p>
        </div>
        <a className="ms-close" href={EXPLORER.url} target="_blank" rel="noreferrer" aria-label="Open in its own tab" title="Open in its own tab">
          ↗
        </a>
        <button type="button" className="ms-close" onClick={() => set(null)} aria-label="Close">
          ✕
        </button>
      </header>
      <iframe ref={frame} className="ms-explorer-frame" src={EXPLORER.url} title={EXPLORER.title} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" onLoad={() => frame.current?.focus()} />
    </section>
  )
}

function Panel({ t }: { t: TileView }) {
  const set = useMission((s) => s.set)
  const close = () => set(null)
  const p = t.progress
  return (
    <section className={`ms-panel s-${tileState(t)}`} aria-label={t.name}>
      <header className="ms-head">
        <div>
          <h2>{t.name}</h2>
          <p>{t.line}</p>
        </div>
        <button type="button" className="ms-close" onClick={close} aria-label="Close">
          ✕
        </button>
      </header>
      <div className="ms-money">
        <div className="ms-money-top">
          <span className="ms-money-k">Progress toward earning</span>
          <span className="ms-money-v">{p ? `${p.done} of ${p.total} milestones · ${p.pct}%` : 'No brief to read'}</span>
        </div>
        <Bar p={p} big />
        {p?.next && <p className="ms-next">Next: {p.next}</p>}
        {p && !p.next && <p className="ms-next">Every milestone on the brief is ticked.</p>}
      </div>
      <ProjectBody project={PROJECT_OF[t.id]} panel={OWN_PANEL.has(t.id) ? t.id : undefined} compact />
      <div className="ms-cols">
        <div className="ms-col">
          <h3>
            Working now <b>{t.working.length}</b>
          </h3>
          {t.working.length ? (
            t.working.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`ms-row s-${r.state}`}
                onClick={() => {
                  openRow(r)
                  close()
                }}
              >
                <span className="ms-row-title">
                  <i className="ms-dot" />
                  {r.name}
                  <em>{elapsed(r.since)}</em>
                </span>
                <span className="ms-row-sub">
                  {STATE_WORD[r.state]}
                  {r.stage && ` · ${r.stage}`}
                </span>
                {r.last && <span className="ms-row-last">› {r.last}</span>}
              </button>
            ))
          ) : (
            <p className="ms-empty">No agent or job is working on this right now.</p>
          )}
        </div>
        <div className="ms-col">
          <h3>
            Waiting on you <b>{t.needs.length}</b>
          </h3>
          <Needs rows={t.needs} close={close} />
        </div>
        <div className="ms-col">
          <h3>
            Finished lately <b>{t.finished.length}</b>
          </h3>
          <Finished rows={t.finished} close={close} />
        </div>
      </div>
    </section>
  )
}

export function Mission() {
  const tiles = useMissionView()
  const open = useMission((s) => s.open)
  const set = useMission((s) => s.set)
  // Esc closes the panel first, ahead of the station's own "back to overview".
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useHub.getState().paletteOpen) return
      e.preventDefault()
      e.stopImmediatePropagation()
      set(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, set])
  const shown = tiles.find((t) => t.id === open)
  return (
    <>
      <Bar5 tiles={tiles} />
      {shown && (
        <>
          <div className="ms-scrim" onClick={() => set(null)} aria-hidden />
          {EXPLORER.tiles.includes(shown.id) ? <ExplorerPanel t={shown} /> : <Panel t={shown} />}
        </>
      )}
    </>
  )
}
