import { useEffect, useRef, useState } from 'react'
import { BRIDGE_HTTP_URL } from '../config'
import { useHub } from '../hub/client'
import { renderStats } from '../station/renderbudget'

type Reading = { ms: number; at: number; loopMs: number | null; jobs: number | null; streams: number | null; rssMb: number | null } | { ms: null; at: number }

const EVERY_MS = 4000
const KEEP = 15

/** The bridge's own answer time, measured from here, with what it says about itself. Only polls while Settings is open. */
function useBridgeHealth() {
  const [read, setRead] = useState<Reading | null>(null)
  const [slowest, setSlowest] = useState(0)
  const samples = useRef<number[]>([])
  useEffect(() => {
    let live = true
    const probe = async () => {
      const t0 = performance.now()
      try {
        const res = await fetch(`${BRIDGE_HTTP_URL}/health`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
        const body = (await res.json()) as { loopMs?: number; jobs?: number; streams?: number; rssMb?: number }
        const ms = Math.round(performance.now() - t0)
        samples.current = [...samples.current, ms].slice(-KEEP)
        if (live) {
          setSlowest(Math.max(...samples.current))
          setRead({ ms, at: Date.now(), loopMs: body.loopMs ?? null, jobs: body.jobs ?? null, streams: body.streams ?? null, rssMb: body.rssMb ?? null })
        }
      } catch {
        if (live) setRead({ ms: null, at: Date.now() })
      }
    }
    void probe()
    const t = setInterval(probe, EVERY_MS)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [])
  return { read, slowest }
}

/** How late this page's own timers fire: a page that is busy answers clicks late too. */
function usePageLag() {
  const [lag, setLag] = useState(0)
  useEffect(() => {
    let worst = 0
    let last = performance.now()
    const t = setInterval(() => {
      const now = performance.now()
      worst = Math.max(worst, now - last - 250)
      last = now
    }, 250)
    const report = setInterval(() => {
      setLag(Math.round(Math.max(0, worst)))
      worst = 0
    }, 2000)
    return () => {
      clearInterval(t)
      clearInterval(report)
    }
  }, [])
  return lag
}

const tone = (bad: boolean, worse: boolean) => (worse ? 'fail' : bad ? 'need' : 'ok')

function Row({ name, value, level, note }: { name: string; value: string; level?: 'ok' | 'need' | 'fail'; note?: string }) {
  return (
    <div className="usage-row">
      <div className="usage-name">{name}</div>
      <div className="usage-value">
        <b className={`mono health-${level ?? 'ok'}`}>{value}</b>
        {note && <span className="muted"> · {note}</span>}
      </div>
    </div>
  )
}

export function HealthPanel() {
  const { read, slowest } = useBridgeHealth()
  const pageLag = usePageLag()
  const jobs = useHub((s) => s.state?.jobs)
  const sessions = useHub((s) => s.code.sessions)
  const link = useHub((s) => s.link)
  const running = Object.values(jobs ?? {}).filter((j) => j.state === 'running' || j.state === 'retrying').length
  const working = sessions.filter((c) => c.state === 'working').length
  const answered = read && read.ms !== null
  const ms = answered ? read.ms : null
  const detail = answered ? read : null
  const fps = renderStats.fps
  const roomNote = !renderStats.drawing ? 'the room is not being drawn' : renderStats.cap ? `held to ${renderStats.cap} while nobody is here` : 'at full speed'
  return (
    <section className="card">
      <header className="card-head">
        <h3>Health</h3>
      </header>
      <Row
        name="Bridge answers in"
        value={ms === null ? (read ? 'not answering' : 'measuring…') : `${ms} ms`}
        level={ms === null ? (read ? 'fail' : 'ok') : tone(ms > 250, ms > 1000)}
        note={ms === null ? undefined : `slowest of the last ${KEEP}: ${slowest} ms`}
      />
      <Row
        name="Bridge busy-ness"
        value={detail?.loopMs == null ? '—' : `${detail.loopMs} ms behind`}
        level={detail?.loopMs == null ? 'ok' : tone(detail.loopMs > 100, detail.loopMs > 500)}
        note={detail?.streams == null ? undefined : `${detail.streams} ${detail.streams === 1 ? 'window' : 'windows'} listening${detail.rssMb ? ` · ${detail.rssMb} MB` : ''}`}
      />
      <Row name="Running now" value={`${running} ${running === 1 ? 'job' : 'jobs'} · ${working} Claude Code`} note={detail?.jobs != null && detail.jobs !== running ? `the bridge counts ${detail.jobs} jobs` : undefined} />
      <Row name="Room" value={renderStats.drawing ? `${fps} fps` : 'paused'} level={renderStats.drawing && fps > 0 ? tone(fps < 30, fps < 15) : 'ok'} note={roomNote} />
      <Row name="This page" value={`${pageLag} ms behind`} level={tone(pageLag > 100, pageLag > 400)} note={link === 'live' ? 'live link to the bridge' : link === 'connecting' ? 'connecting' : 'link is down'} />
      <p className="fine">Updates every few seconds while this page is open. A reading that stays amber or red means something is holding JARVIS up.</p>
    </section>
  )
}
