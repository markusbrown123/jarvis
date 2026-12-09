import { useMemo, useState } from 'react'
import { hubActions, useHub } from '../hub/client'
import type { QueueStatus } from '../hub/types'
import { ago, clock } from '../hub/format'
import { useStore, type TalkMode } from '../store'
import { micLevel, micName } from '../lib/audio'
import { setWindowHours, windowHours } from '../lib/chatmemory'
import { AFK_CHOICES, afkLabel, afkSeconds, setAfkSeconds } from '../lib/afk'
import { IDLE_CINE_CHOICES, idleCineOn, idleCineSeconds, setIdleCineOn, setIdleCineSeconds } from '../lib/idlecine'
import { BEAT_OFFSET_MAX, beatOffsetMs, setBeatOffsetMs, shareAudio, useMusicSync, type MusicStatus } from '../lib/musicsync'
import { timingSummary, type Stat } from '../lib/metrics'
import { Empty } from './shared'
import { NeedsFeed } from './NeedsFeed'
import { LedgerPanel } from './Ledger'
import { useTick } from './state'
import { UsagePanel } from './Usage'
import { PhonePanel } from './Phone'
import { MemoryPanel } from './Memory'
import { HealthPanel } from './Health'
import { UpdateModeButton } from '../ui/UpdateMode'
import { setDiagnostics, useDiagnostics } from '../lib/diagnostics'

export function Needs() {
  const s = useHub((x) => x.state)
  return (
    <div className="view view-needs">
      <header className="view-head">
        <div>
          <h1>Needs Markus</h1>
          <p className="muted">The one thing JARVIS can’t do for you that matters most right now.</p>
        </div>
      </header>
      <LedgerPanel only="attention" />
      <NeedsFeed />
      {s?.dismissed && s.dismissed.length > 0 && (
        <details className="needs-done">
          <summary>Marked done ({s.dismissed.length}) — they stay off the list</summary>
          <ul>
            {s.dismissed.map((d) => (
              <li key={d.key}>
                <span>
                  {d.title} <span className="muted">· {ago(d.at)}</span>
                </span>
                <button
                  className="btn"
                  onClick={async () => {
                    try {
                      await hubActions.restoreDone(d.key)
                      useHub.getState().say('Back on the list at its next check')
                    } catch (err) {
                      useHub.getState().say((err as Error).message)
                    }
                  }}
                >
                  Bring back
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

export function Activity() {
  const s = useHub((x) => x.state)
  const showRoblox = useHub((x) => x.prefs.showRoblox)
  const [q, setQ] = useState('')
  const [project, setProject] = useState('all')
  const [level, setLevel] = useState('all')
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return [...(s?.activity ?? [])]
      .reverse()
      .filter((a) => (project === 'all' || a.project === project) && (level === 'all' || a.level === level))
      .filter((a) => !needle || `${a.title} ${a.detail}`.toLowerCase().includes(needle))
      .slice(0, 300)
  }, [s, q, project, level])
  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Activity</h1>
          <p className="muted">Completions, failures and changes from every source, newest first.</p>
        </div>
      </header>
      <div className="filters">
        <input className="input" placeholder="Search activity" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" />
        <select className="input" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Project">
          {['all', ...(showRoblox ? ['roblox'] : []), 'automaton', 'finance', 'jarvis', 'other'].map((p) => (
            <option key={p} value={p}>
              {p === 'all' ? 'All projects' : p}
            </option>
          ))}
        </select>
        <select className="input" value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Level">
          {['all', 'error', 'warn', 'success', 'info'].map((l) => (
            <option key={l} value={l}>
              {l === 'all' ? 'All levels' : l}
            </option>
          ))}
        </select>
      </div>
      <ol className="activity">
        {rows.map((a) => (
          <li key={a.id} className={`act act-${a.level}`}>
            <span className="act-time mono" title={new Date(a.ts).toLocaleString()}>
              {clock(a.ts)}
            </span>
            <span className="act-project">{a.project ?? a.source}</span>
            <span className="act-title">{a.title}</span>
            {a.detail && a.detail !== a.title && <span className="act-detail">{a.detail}</span>}
          </li>
        ))}
        {!rows.length && <Empty title="No matching activity" />}
      </ol>
    </div>
  )
}

function StatRow({ name, s, target }: { name: string; s: Stat; target: string }) {
  return (
    <div className="usage-row">
      <div className="usage-name">{name}</div>
      <div className="usage-value">
        {s ? (
          <>
            median <b className="mono">{(s.median / 1000).toFixed(2)}s</b> · p95 <b className="mono">{(s.p95 / 1000).toFixed(2)}s</b>{' '}
            <span className="muted">· {s.n} turns · target {target}</span>
          </>
        ) : (
          <span className="muted">No turns measured yet</span>
        )}
      </div>
    </div>
  )
}

/** The music sync switch (lib/musicsync.ts); once on, a beat dot and the tempo sit in the corner (ui/BeatDock.tsx). Off by default. */
const MUSIC_STATUS: Record<MusicStatus, string> = {
  off: 'Off.',
  muted: 'No tab audio shared and the microphone is muted: turn it on (M), share a tab, or let music use the microphone.',
  opening: 'Opening the microphone…',
  denied: 'The browser is blocking the microphone: allow it from the address bar.',
  blocked: 'The audio engine is asleep: click anywhere.',
  paused: 'Paused while you or JARVIS are talking.',
  quiet: 'No audio heard: play something, or share the tab it is playing in.',
  listening: 'Listening.',
}

function MusicSyncPanel() {
  const { on, hidden, mic, status, bpm, note, setOn, setHidden, setMic } = useMusicSync()
  const [offset, setOffset] = useState(beatOffsetMs)
  return (
    <section className="card">
      <header className="card-head">
        <h3>Music on the floor</h3>
      </header>
      <label className="check">
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
        Let the station's floor pads and the drones' lights beat to the music, on the beat. It finds the tempo and the beat by itself, from a tab's or the system's audio if you share one (best), otherwise from the microphone. The sound is analysed in this browser and never recorded or sent anywhere
      </label>
      {on && (
        <div className="field-row">
          <button className="btn" onClick={() => void shareAudio()}>
            Share tab audio…
          </button>
          <button className="btn" onClick={() => setMic(!mic)} title="Lets music listen through the microphone even while JARVIS's own mic is muted">
            {mic ? 'Music may use the mic while muted: on' : 'Let music use the mic while muted'}
          </button>
          {hidden && (
            <button className="btn" onClick={() => setHidden(false)}>
              Show the music prompt
            </button>
          )}
        </div>
      )}
      {on && (
        <label className="field">
          <span>
            Beat offset · {offset > 0 ? '+' : ''}
            {offset} ms
          </span>
          <input
            type="range"
            min={-BEAT_OFFSET_MAX}
            max={BEAT_OFFSET_MAX}
            step={5}
            value={offset}
            onChange={(e) => {
              setBeatOffsetMs(Number(e.target.value))
              setOffset(beatOffsetMs())
            }}
            onDoubleClick={() => {
              setBeatOffsetMs(0)
              setOffset(0)
            }}
          />
          <span className="fine">
            The sync already allows for the sound's delay to the speakers and the screen's to your eye; this trims what is left. If the lights flash after the kick, move it down (earlier); if before, up (later). 0 is the measured alignment; double-click resets it.
          </span>
        </label>
      )}
      <p className="fine">
        {note || MUSIC_STATUS[status]}
        {on && status === 'listening' && bpm > 0 ? ` ${bpm} BPM.` : ''} It stands down while you talk to JARVIS, while he answers, while the mic is muted and while Option is held, so it never fights voice recognition.
      </p>
    </section>
  )
}

/** How many heavy Claude sessions (desk Claude Code, self builds, background jobs) run at once; the rest queue (bridge/hub/queue.mjs). */
function SessionLimit({ queue }: { queue?: QueueStatus }) {
  const [busy, setBusy] = useState(false)
  const limit = queue?.limit ?? 3
  const set = async (n: number) => {
    setBusy(true)
    try {
      await hubActions.queueSettings(n)
    } catch (err) {
      useHub.getState().say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card">
      <header className="card-head">
        <h3>Heavy sessions</h3>
      </header>
      <label className="field">
        <span>At most this many running at once</span>
        <select className="input" value={limit} disabled={busy || !queue} onChange={(e) => void set(Number(e.target.value))}>
          {[...new Set([...Array.from({ length: 12 }, (_, i) => i + 1), limit])].map((n) => (
            <option key={n} value={n}>
              {n}
              {n === 3 ? ' (default)' : ''}
            </option>
          ))}
        </select>
      </label>
      <p className="fine">
        Desk Claude Code, self builds, background jobs and project work. Beyond the limit they wait in a line (what you are focused on first, then fixes you asked for, then research) and start by themselves when a slot frees and the Mac's 1-minute load is under its core count. Changing it never stops anything already running. You can also say "allow five sessions at once".
        {queue && ` Now: ${queue.running} running, ${queue.waiting.length} waiting, load ${queue.load} on ${queue.cores} cores.`}
      </p>
    </section>
  )
}

export function Settings() {
  useTick(500)
  const s = useHub((x) => x.state)
  const prefs = useHub((x) => x.prefs)
  const setPrefs = useHub((x) => x.setPrefs)
  const talkMode = useStore((x) => x.talkMode)
  const setTalkMode = useStore((x) => x.setTalkMode)
  const micArmed = useStore((x) => x.micArmed)
  const controls = useStore((x) => x.controls)
  const [chatHours, setChatHours] = useState(windowHours)
  const [afk, setAfk] = useState(afkSeconds)
  const [cineOn, setCineOn] = useState(idleCineOn)
  const [cineSecs, setCineSecs] = useState(idleCineSeconds)
  const diagnostics = useDiagnostics()
  const t = timingSummary()
  const level = micLevel()
  const rb = s?.projects.roblox
  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Settings</h1>
        </div>
      </header>
      <div className="settings-grid">
        <section className="card">
          <header className="card-head">
            <h3>Voice</h3>
          </header>
          <label className="field">
            <span>Talk mode</span>
            <select className="input" value={talkMode} onChange={(e) => setTalkMode(e.target.value as TalkMode)}>
              <option value="tap">Tap — Space to talk, Space again to send</option>
              <option value="hold">Hold to talk — hold Space, let go to send</option>
              <option value="auto">Auto — “Hey Jarvis”, ends when you pause</option>
            </select>
          </label>
          <label className="field">
            <span>Remember the chat for</span>
            <select
              className="input"
              value={chatHours}
              onChange={(e) => {
                setWindowHours(Number(e.target.value))
                setChatHours(windowHours())
              }}
            >
              {[1, 2, 3, 4].map((h) => (
                <option key={h} value={h}>
                  {h} {h === 1 ? 'hour' : 'hours'} — the chat and the unsent text come back after a reload if you were last here within this long
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Go Clean after idle</span>
            <select
              className="input"
              value={afk}
              onChange={(e) => {
                setAfkSeconds(Number(e.target.value))
                setAfk(afkSeconds())
              }}
            >
              {AFK_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {afkLabel(n)} — the station turns Clean by itself after this long with no movement, key or voice
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={cineOn}
              onChange={(e) => {
                setIdleCineOn(e.target.checked)
                setCineOn(idleCineOn())
              }}
            />
            Idle cinematic — after a while with no input the station fades its panels, slides in black bars and sweeps the camera round the room and the house; any key, movement, touch or JARVIS speaking brings it all back
          </label>
          <label className="field">
            <span>Idle cinematic delay</span>
            <select
              className="input"
              value={cineSecs}
              disabled={!cineOn}
              onChange={(e) => {
                setIdleCineSeconds(Number(e.target.value))
                setCineSecs(idleCineSeconds())
              }}
            >
              {IDLE_CINE_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {afkLabel(n)} with no mouse, key, touch, hand or voice activity
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            <span>Microphone</span>
            <div className="field-row">
              <span className="mono">{micArmed ? micName() || 'starting…' : 'off (released)'}</span>
              <button className="btn" onClick={() => controls.setMicArmed(!micArmed)}>
                {micArmed ? 'Turn off' : 'Turn on'}
              </button>
            </div>
            <div className="meter-h">
              <span style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
            <span className="fine">The built-in Mac microphone is preferred automatically over an iPhone or AirPods.</span>
          </div>
          <div className="field">
            <span>Measured on this browser</span>
            <StatRow name="End of speech → endpoint" s={t.endpoint} target="0.7–1.2s ordinary pause" />
            <StatRow name="End of speech → first words" s={t.firstText} target="—" />
            <StatRow name="End of speech → voice starts" s={t.firstSound} target="1.5–2.5s" />
          </div>
          <label className="check">
            <input type="checkbox" checked={diagnostics} onChange={(e) => setDiagnostics(e.target.checked)} />
            Show the live voice diagnostics panel — whether he is hearing you and whether he is producing sound. Off by default, remembered on this browser
          </label>
          <p className="fine keys-hint">Keys: 0 station · 1–9 views · Space talk · Enter finish speaking · M mic on/off · Esc stand down · T audio test · ⌘K commands</p>
        </section>

        <MemoryPanel />

        <PhonePanel phone={s?.phone} />

        <SessionLimit queue={s?.queue} />

        <section className="card">
          <header className="card-head">
            <h3>Appearance</h3>
          </header>
          <label className="field">
            <span>Station graphics</span>
            <select className="input" value={prefs.graphics} onChange={(e) => setPrefs({ graphics: e.target.value as typeof prefs.graphics })}>
              <option value="ultra">Ultra — soft shadows, ambient occlusion, full reflections, film grain</option>
              <option value="high">High — shadows, reflections, light shafts</option>
              <option value="low">Low — flat lighting, for battery or older Macs</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.autoStart} onChange={(e) => setPrefs({ autoStart: e.target.checked })} />
            Start by himself when the window opens (when Chrome allows sound without a click)
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.announce} onChange={(e) => setPrefs({ announce: e.target.checked })} />
            Say important things out loud when they land — a new P1 for you, a job you gave him finishing or failing (not mid-conversation, not in quiet hours; only used while Proactive talk below is off)
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={s?.phone?.proactive !== false}
              onChange={(e) => void hubActions.phoneSettings({ proactive: e.target.checked }).catch(() => {})}
            />
            Proactive talk — he speaks up first when a job, desk session or cloud build finishes, fails, gets stuck or needs you: one short line aloud with a small toast when you are here, a text to your phone when you are away (a call only for a real blocker). Never more than one line every 30 seconds, never in the phone's quiet hours (Phone)
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.attentionChime} onChange={(e) => setPrefs({ attentionChime: e.target.checked })} />
            Attention chime — a short chime and one pulse of the reactor when something needs you (a new Needs item, a job finishing or failing, a question waiting). Plays even with the mic muted, never over his voice, at most every 30 seconds
          </label>
          <label className="field">
            <span>Chime volume · {Math.round(prefs.chimeVolume * 100)}%</span>
            <input type="range" min={0} max={1} step={0.05} value={prefs.chimeVolume} disabled={!prefs.attentionChime} onChange={(e) => setPrefs({ chimeVolume: Number(e.target.value) })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.reducedMotion} onChange={(e) => setPrefs({ reducedMotion: e.target.checked })} />
            Reduced motion
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.highEffect} onChange={(e) => setPrefs({ highEffect: e.target.checked })} />
            Station high — a few hits off the bong in a few minutes bring on a gentle, fading high in the Station's walk view (warmer colour, soft glow, a slow sway, slower and duller room sound); off turns all of it off
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.lowPower} onChange={(e) => setPrefs({ lowPower: e.target.checked })} />
            Low power (no glow effects, fewer particles, lower resolution)
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.navCollapsed} onChange={(e) => setPrefs({ navCollapsed: e.target.checked })} />
            Collapse the left navigation
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.needsCollapsed} onChange={(e) => setPrefs({ needsCollapsed: e.target.checked })} />
            Collapse the Needs Markus panel
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.backdrop} onChange={(e) => setPrefs({ backdrop: e.target.checked })} />
            Living backdrop behind the pages — a new scene each time, your projects built into it (B next scene, N knowledge graph)
          </label>
          <label className="check">
            <input type="checkbox" checked={prefs.showRoblox} onChange={(e) => setPrefs({ showRoblox: e.target.checked })} />
            Show Roblox — its page, tasks and station zone (paused, so hidden by default)
          </label>
          <label className="field">
            <span>Voice view</span>
            <select className="input" value={prefs.voiceVisual} onChange={(e) => setPrefs({ voiceVisual: e.target.value as typeof prefs.voiceVisual })}>
              <option value="burst">The burst — filaments and node clusters lit by your projects</option>
              <option value="core">The crystal core</option>
            </select>
          </label>
          <button className="btn" onClick={() => setPrefs({ immersive: true })}>
            Open the immersive voice view
          </button>
          <UpdateModeButton />
        </section>

        <MusicSyncPanel />

        <UsagePanel usage={s?.usage} />

        <HealthPanel />

        <section className="card">
          <header className="card-head">
            <h3>Integrations</h3>
          </header>
          {prefs.showRoblox && (
            <div className="usage-row">
              <div className="usage-name">Roblox studio</div>
              <div className="usage-value">
                {rb?.source ? `Read ${ago(rb.source.fetchedAt)} from ${rb.source.path}` : rb?.error ? `Failing: ${rb.error}` : 'Not read yet'}
              </div>
            </div>
          )}
          <div className="usage-row">
            <div className="usage-name">Automaton</div>
            <div className="usage-value">
              {s?.projects.automaton?.repo?.path ?? 'Folder not found'} · database: {s?.projects.automaton?.sites ? 'read-only access working' : s?.projects.automaton?.sitesError ?? 'not connected'}
            </div>
          </div>
          <div className="usage-row">
            <div className="usage-name">Claude Code</div>
            <div className="usage-value">
              Status line {s?.usage.statusLine ? `received ${ago(s.usage.statusLine.at)}` : 'not connected'} · hooks{' '}
              {s?.usage.sources.hooks ? `received ${ago(s.usage.sources.hooks)}` : 'not connected'}
            </div>
          </div>
          <p className="fine">Project paths and links live in ~/.jarvis/projects.json.</p>
        </section>
      </div>
    </div>
  )
}
