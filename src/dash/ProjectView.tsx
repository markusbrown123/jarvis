import { useEffect, useState, type CSSProperties } from 'react'
import { bridgeLink } from '../config'
import { fileUrl, hubActions, useHub, type ProjectView as View } from '../hub/client'
import { ago, elapsed } from '../hub/format'
import { refreshStreams, useStreamsLive } from '../hub/streams'
import type { Job } from '../hub/types'
import { LevelBar, colorOf } from './progress'
import { Chip, ItemCard } from './shared'
import { useScreen } from './projectscreen'
import { openItems, useTick } from './state'
import './projectview.css'

/**
 * A project's own screen: live, with working buttons, not a card. Status, what
 * is running, what waits on Markus and the latest outputs; Start work now,
 * Pause or resume autopilot, a note for the brief, the latest preview, the
 * folder and the brief; real estate adds the Inbox's walkthrough clips,
 * Automaton the lead batch and its sites. It opens from the Projects page and
 * from the station's mission tiles, and it keeps him where he is: nothing here
 * switches tabs. Nothing is sent, posted or deployed from it; those wait on
 * Needs for his yes (the bridge side is bridge/hub/projectview.mjs).
 */

const RUNNING = ['running', 'retrying', 'cancel_requested']
const FINISHED = ['completed', 'failed']
const WEEK = 7 * 86400000

/** What the bridge says is on disk for this project, kept fresh while shown. */
function useView(project: string, panel?: string) {
  const [view, setView] = useState<View | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const settled = useHub((x) => Object.values(x.state?.jobs ?? {}).filter((j) => j.project === project && !RUNNING.includes(j.state)).length)
  useEffect(() => {
    let live = true
    const load = () =>
      hubActions
        .projectView(project, panel)
        .then((v) => live && (setView(v), setErr(null)))
        .catch((e: Error) => live && setErr(e.message))
    void load()
    const t = setInterval(load, 10000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [project, panel, settled])
  return { view, err }
}

function Outputs({ view, open }: { view: View; open: (path: string) => void }) {
  return (
    <section className="pv-sec">
      <h3>
        Latest outputs <b>{view.outputs.length}</b>
      </h3>
      {view.outputs.length === 0 ? (
        <p className="muted small">Nothing made yet. What a run produces lands in this project's out folder.</p>
      ) : (
        <div className="pv-outs">
          {view.outputs.map((o) => (
            <button key={o.path} type="button" className="pv-out" onClick={() => open(o.path)} title={o.path}>
              {o.kind === 'image' ? <img src={fileUrl(o.path)} alt="" loading="lazy" /> : <span className="pv-kind">{o.kind}</span>}
              <span className="pv-out-name">{o.name}</span>
              <span className="muted small">{ago(o.at)}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

/** A panel's own facts (what it tracks, and when each last changed) and links, from bases/panels.json. */
function Facts({ view, open }: { view: View; open: (path: string) => void }) {
  if (!view.facts?.length && !view.links?.length) return null
  return (
    <section className="pv-sec">
      <h3>
        What it tracks <b>{view.facts?.length ?? 0}</b>
      </h3>
      <div className="pv-rows">
        {view.facts?.map((f) => (
          <div key={f.label} className="pv-row">
            <span>
              <b>{f.label}</b>
              <span className="muted small">
                {' '}
                {f.n} file{f.n === 1 ? '' : 's'}
                {f.at ? ` · changed ${ago(f.at)}` : ''}
              </span>
            </span>
            <span className="pv-links">
              <button type="button" className="btn" onClick={() => open(f.path)}>
                Open
              </button>
            </span>
          </div>
        ))}
        {view.links?.length ? (
          <div className="pv-row">
            <span className="pv-links">
              {view.links.map((l) => (
                <a key={l.url} className="btn btn-quiet" href={l.url} target="_blank" rel="noreferrer">
                  {l.label} ↗
                </a>
              ))}
            </span>
          </div>
        ) : null}
      </div>
    </section>
  )
}

function Clips({ view }: { view: View }) {
  const ib = view.inbox
  if (!ib) return null
  return (
    <section className="pv-sec">
      <h3>
        Walkthrough clips · Inbox <b>{ib.listings.length}</b>
      </h3>
      {!ib.exists ? (
        <p className="muted small">No Inbox folder yet. Put a listing's photos in {ib.path} and JARVIS makes its walkthrough.</p>
      ) : ib.listings.length === 0 ? (
        <p className="muted small">The Inbox is empty: a folder of a listing's photos in {ib.path} gets a walkthrough.</p>
      ) : (
        <div className="pv-grid">
          {ib.listings.map((l) => (
            <article key={l.name} className="pv-listing">
              {l.thumb ? <img src={bridgeLink(l.thumb)} alt="" loading="lazy" /> : <div className="pv-nothumb">{l.photos} photos</div>}
              <b>{l.name}</b>
              <span className="muted small">
                {l.photos} photo{l.photos === 1 ? '' : 's'} · {ago(l.at)}
              </span>
              <div className="pv-links">
                {l.clips.map((c) => (
                  <a key={c.label} className="btn" href={bridgeLink(c.url)} target="_blank" rel="noreferrer">
                    {c.label}
                    {c.draft ? ' draft' : ''} ↗
                  </a>
                ))}
                {l.review && (
                  <a className="btn" href={bridgeLink(l.review)} target="_blank" rel="noreferrer">
                    Review ↗
                  </a>
                )}
                {!l.clips.length && !l.review && <span className="muted small">Not made yet</span>}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function Leads({ view }: { view: View }) {
  const leads = view.leads
  const sites = useHub((x) => x.state?.projects.automaton?.sites)
  const shown = [...(sites ?? [])].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12)
  const stages = Object.entries(leads?.stages ?? {})
  return (
    <>
      <section className="pv-sec">
        <h3>
          Lead batch <b>{leads?.batch ? `${leads.batch.n} · ${leads.batch.rows.length}` : 0}</b>
        </h3>
        {leads?.batch ? (
          <div className="pv-rows">
            {leads.batch.rows.map((r) => (
              <div key={r.id} className="pv-row">
                <span>
                  <b>{r.name}</b>
                  <span className="muted small">
                    {' '}
                    {r.trade}
                    {r.city && `, ${r.city}`} · {r.outcome ?? (r.tries ? `tried ${r.tries}×` : 'not called yet')}
                    {r.callNow && !r.outcome ? ' · good time to call' : ''}
                  </span>
                </span>
                <span className="pv-links">
                  <a className="btn" href={bridgeLink(r.sheet)} target="_blank" rel="noreferrer">
                    Call sheet ↗
                  </a>
                  {r.preview && (
                    <a className="btn" href={bridgeLink(r.preview)} target="_blank" rel="noreferrer">
                      Preview ↗
                    </a>
                  )}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">No batch is open{stages.length ? `. On file: ${stages.map(([k, v]) => `${v} ${k}`).join(', ')}.` : ' yet.'} Calling and sending stay with you.</p>
        )}
      </section>
      <section className="pv-sec">
        <h3>
          Sites and previews <b>{(sites ?? []).length}</b>
        </h3>
        {shown.length === 0 ? (
          <p className="muted small">No sites in the pipeline yet.</p>
        ) : (
          <div className="pv-rows">
            {shown.map((s) => (
              <div key={s.id} className="pv-row">
                <span>
                  <b>{s.name}</b>
                  <span className="muted small">
                    {' '}
                    {s.stage}
                    {s.check ? ` · ${s.check.state}` : ''} · {ago(s.updatedAt)}
                  </span>
                </span>
                <span className="pv-links">
                  {s.previewUrl ? (
                    <a className="btn" href={s.previewUrl} target="_blank" rel="noreferrer">
                      Preview ↗
                    </a>
                  ) : (
                    <span className="muted small">no preview yet</span>
                  )}
                  {s.publishedUrl && (
                    <a className="btn btn-quiet" href={s.publishedUrl} target="_blank" rel="noreferrer">
                      Live ↗
                    </a>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

function Work({ jobs }: { jobs: Job[] }) {
  useTick(1000)
  const live = jobs.filter((j) => RUNNING.includes(j.state))
  const done = jobs.filter((j) => FINISHED.includes(j.state) && Date.now() - j.updatedAt < WEEK).slice(0, 4)
  return (
    <section className="pv-sec">
      <h3>
        Running now <b>{live.length}</b>
      </h3>
      {live.length === 0 ? (
        <p className="muted small">No job is running for it.</p>
      ) : (
        live.map((j) => (
          <div key={j.id} className="pv-job">
            <span className="project-pulse" aria-hidden />
            <div>
              <b>{j.title}</b>
              <div className="muted small">
                {j.stage ?? 'starting'} · {elapsed(j.createdAt ?? j.updatedAt)}
                {j.last ? ` · ${j.last}` : ''}
              </div>
            </div>
          </div>
        ))
      )}
      {done.length > 0 && (
        <p className="muted small pv-done">
          {done.map((j) => `${j.state === 'completed' ? '✓' : '✕'} ${j.title.replace(/^[^:]+: /, '')} (${ago(j.updatedAt)})`).join('  ·  ')}
        </p>
      )}
    </section>
  )
}

/** The project's controls and live data. `compact` leaves out what the mission panel already shows around it (running, waiting, finished). */
export function ProjectBody({ project, panel, compact = false }: { project: string; panel?: string; compact?: boolean }) {
  const { data } = useStreamsLive()
  const { view, err } = useView(project, panel)
  const jobs = useHub((x) => x.state?.jobs)
  const items = useHub((x) => x.state?.items)
  const sites = useHub((x) => x.state?.projects.automaton?.sites)
  const writes = useHub((x) => x.code.writes)
  const say = useHub((x) => x.say)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const stream = data?.streams.find((s) => s.project === project)
  const ap = data?.autopilot[project]
  const mine = Object.values(jobs ?? {})
    .filter((j) => j.project === project)
    .sort((a, b) => b.updatedAt - a.updatedAt)
  const running = mine.some((j) => RUNNING.includes(j.state))
  const needs = openItems(items, false).filter((i) => i.project === project)
  const color = colorOf(project)

  const act = async (f: () => Promise<unknown>, done: string | ((r: never) => string)) => {
    setBusy(true)
    try {
      const r = await f()
      say(typeof done === 'string' ? done : done(r as never))
      void refreshStreams()
      return true
    } catch (e) {
      say((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const show = (what: 'folder' | 'brief' | 'inbox' | 'file', path?: string) => act(() => hubActions.projectOpen(project, what, path, panel), (r: { how: string }) => `On your Mac: ${r.how}`)

  const ops = panel ? view?.autopilot === true : true
  const fallback = project === 'automaton' && !panel ? [...(sites ?? [])].sort((a, b) => b.updatedAt - a.updatedAt).find((s) => s.previewUrl) : null
  const latest = view?.latest ?? (fallback?.previewUrl ? { label: `Preview ${fallback.name}`, url: fallback.previewUrl } : null)
  const done = stream?.milestones.filter((m) => m.done).length ?? 0
  const total = stream?.milestones.length ?? 0

  return (
    <div className="pv" style={{ '--c': color } as CSSProperties}>
      {!compact && stream && (
        <div className="pv-status">
          <p className="project-status">
            <span className="muted">Status</span> {stream.status}
          </p>
          {total > 0 && (
            <div className="pv-level">
              <span>
                <b>Level {done}</b> of {total}
              </span>
              <LevelBar steps={stream.milestones} color={color} live={running} />
            </div>
          )}
        </div>
      )}
      {ops && (
        <p className="muted small pv-ap">
          {!ap
            ? 'Reading autopilot…'
            : running
              ? 'JARVIS is working on it now.'
              : ap.off
                ? 'Autopilot is off on this Mac (JARVIS_NO_AUTOPILOT).'
                : ap.paused
                  ? 'Autopilot is paused: JARVIS leaves it until you say.'
                  : ap.blocked
                    ? 'Waiting on you: the last run could not go further without you.'
                    : ap.next
                      ? `Autopilot is on${ap.lastAt ? ` · last run ${ago(ap.lastAt)}` : ' · not run yet'} · next: ${ap.next}`
                      : 'Everything left is waiting on you.'}
        </p>
      )}
      {ops && !writes && <p className="project-warn small">JARVIS is in read-only mode, so a run can plan but not write files.</p>}
      <div className="pv-actions">
        {ops && (
          <>
            <button className="btn btn-primary" disabled={busy || running || !ap} onClick={() => act(() => hubActions.projectWork(project), `Working on ${stream?.name ?? project}`)}>
              {running ? 'Working…' : 'Start work now'}
            </button>
            <button className="btn" disabled={busy || !ap} onClick={() => act(() => hubActions.projectPause(project, !ap?.paused), ap?.paused ? 'Autopilot back on' : 'Autopilot paused')}>
              {ap?.paused ? 'Resume autopilot' : 'Pause autopilot'}
            </button>
          </>
        )}
        {latest?.url ? (
          <a className="btn" href={bridgeLink(latest.url)} target="_blank" rel="noreferrer" title={latest.label}>
            Open latest preview ↗
          </a>
        ) : (
          <button className="btn" disabled={busy || !latest?.path} onClick={() => latest?.path && show('file', latest.path)} title={latest?.label ?? 'Nothing made yet'}>
            Open latest output
          </button>
        )}
        <button className="btn" disabled={busy} onClick={() => show('folder')}>
          Open folder
        </button>
        <button className="btn" disabled={busy} onClick={() => show('brief')}>
          Open brief
        </button>
        {project === 'realestate' && (
          <button className="btn" disabled={busy || view?.inbox?.exists === false} onClick={() => show('inbox')}>
            Open Inbox
          </button>
        )}
      </div>
      {ops && (
        <form
          className="project-note"
          onSubmit={(e) => {
            e.preventDefault()
            if (!note.trim()) return
            void act(() => hubActions.projectNote(project, note), 'Noted in the brief').then((ok) => ok && setNote(''))
          }}
        >
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note to the brief (a choice, an answer)…" aria-label={`Note for ${stream?.name ?? project}`} />
          <button className="btn" type="submit" disabled={!note.trim() || busy}>
            Add note
          </button>
        </form>
      )}
      {err && !view && <p className="project-warn small">Couldn't read its folders: {err}</p>}
      {!compact && <Work jobs={mine} />}
      {!compact && needs.length > 0 && (
        <section className="pv-sec">
          <h3>
            Waiting on you <b>{needs.length}</b>
          </h3>
          <div className="project-needs">
            {needs.map((i) => (
              <ItemCard key={i.id} item={i} full />
            ))}
          </div>
        </section>
      )}
      {view && project === 'realestate' && <Clips view={view} />}
      {view?.leads && <Leads view={view} />}
      {view && panel && <Facts view={view} open={(p) => void show('file', p)} />}
      {view && <Outputs view={view} open={(p) => void show('file', p)} />}
      <p className="muted small pv-foot">Nothing here sends, posts or deploys. Those wait on Needs for your yes.</p>
    </div>
  )
}

/** The project screen over whatever page is showing; mount once per page that opens one. */
export function ProjectScreenHost() {
  const project = useScreen((s) => s.project)
  const close = useScreen((s) => s.close)
  const { data } = useStreamsLive()
  const running = useHub((x) => Object.values(x.state?.jobs ?? {}).some((j) => j.project === project && RUNNING.includes(j.state)))
  useEffect(() => {
    if (!project) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useHub.getState().paletteOpen) return
      e.preventDefault()
      e.stopImmediatePropagation()
      close()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [project, close])
  if (!project) return null
  const stream = data?.streams.find((s) => s.project === project)
  return (
    <>
      <div className="pv-scrim" onClick={close} aria-hidden />
      <section className="pv-screen" role="dialog" aria-label={stream?.name ?? project}>
        <header className="pv-head">
          <div>
            <h2>{stream?.name ?? project}</h2>
            <p className="muted">{stream?.line}</p>
          </div>
          <Chip tone={running ? 'work' : 'ok'}>{running ? 'building now' : 'JARVIS builds it'}</Chip>
          <button type="button" className="pv-close" onClick={close} aria-label="Close">
            ✕
          </button>
        </header>
        <ProjectBody project={project} />
      </section>
    </>
  )
}
