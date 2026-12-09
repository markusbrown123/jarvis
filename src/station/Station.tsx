import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useHub, type Graphics, type View } from '../hub/client'
import { useStore, sourceLabel } from '../store'
import { afkSeconds } from '../lib/afk'
import { setAmbientLevel, startAmbient, toggleAmbientMuted, useAmbient } from '../lib/ambient'
import { setMusicLevel, toggleMusicMuted, useMusicVolume } from '../lib/musicvolume'
import { setVoiceLevel, toggleVoiceMuted, useVoiceVolume } from '../lib/voicevolume'
import { ago, clock, until } from '../hub/format'
import { TerminalFeed, type TermFocus } from '../dash/Terminal'
import { VoiceWave } from '../dash/VoiceWave'
import { useTick } from '../dash/state'
import { StationScene } from './StationScene'
import { useIdleScrollTop } from './idlescroll'
import { useStation, type Mode } from './stationStore'
import { useStationModel } from './model'
import { useLiveEvents } from './events'
import { ZONE, ZONES, type View as Focus, type ZoneId } from './layout'
import { describe, termMatch } from './describe'
import { Detail } from './Detail'
import { DeskCode, DeskIdeas } from './desk'
import { Composer, Markdown, NeedsCard, SurveyCards } from './talkchat'
import { LabelLayer } from './labels'
import { useStreamsLive } from '../hub/streams'
import { IntroOverlay } from './intro'
import { FeedList } from './livefeed'
import { FocusTasks, TaskSidebar } from './sidebar'
import { useFeed } from './usefeed'
import { Mission } from './missioncontrol'
import { MoneyRail } from './moneyrail'
import { CleanTimer } from './cleantimer'
import { useChatSize } from './chatsize'
import { useIdleCine } from './idlecine'
import { MusicButton } from '../ui/BeatDock'
import { DeskRgbButton } from '../ui/DeskRgb'
import { RoomLightButton } from '../ui/RoomLight'
import { WisprFlow } from './wispr'
import { ItemWheel } from './wheelhud'
import { ArcadeOverlay } from './arcadeoverlay'
import './station.css'
import './clean.css'
import './liquidglass.css'

/**
 * JARVIS Station: the 3D control room, with live panels over it — business
 * and money, the terminal, what needs Markus, what's running — the voice
 * visualizer under the reactor, and a detail panel for whatever is selected.
 *
 * Four modes on the same live data: Talk (J — sat at the desk facing
 * JARVIS, the conversation clear in front of you), Walk (F — on foot,
 * first person, E to sit back down or open a zone), Command (panels,
 * labels, details — for working) and Cinematic (C — panels away, camera
 * pulled back and drifting, a strip of every system's live state and the
 * events as they happen).
 */

/** Builds the live state → scene model once and shares it; turns changes into events. */
function ModelSync() {
  const model = useStationModel()
  const setModel = useStation((s) => s.setModel)
  useEffect(() => setModel(model), [model, setModel])
  useLiveEvents()
  return null
}

/** A metric's origin and age, so a number is never read without its freshness. */
function Src({ text, state = 'live' }: { text: string; state?: 'live' | 'stale' | 'off' }) {
  return <span className={`biz-src s-${state}`}>{text}</span>
}

const STALE = 20 * 60000
const age = (at: number | undefined, label: string): { text: string; state: 'live' | 'stale' | 'off' } =>
  !at ? { text: `${label} · never read`, state: 'off' } : { text: `${label} · ${ago(at)}`, state: Date.now() - at > STALE ? 'stale' : 'live' }

function Holo({ title, badge, onOpen, children }: { title: string; badge?: ReactNode; onOpen?: () => void; children: ReactNode }) {
  return (
    <section className="holo">
      <header className="holo-head">
        <span className="holo-title">{title}</span>
        {badge}
        {onOpen && (
          <button className="holo-open" onClick={onOpen}>
            Open ›
          </button>
        )}
      </header>
      <div className="holo-body">{children}</div>
      <i className="holo-corner tl" />
      <i className="holo-corner tr" />
      <i className="holo-corner bl" />
      <i className="holo-corner br" />
    </section>
  )
}


function NeedsHolo({ go, rows }: { go: (v: View) => void; rows: number }) {
  const top = useHub((x) => (x.state?.need?.id ? x.state.items[x.state.need.id] : undefined))
  const waiting = useHub((x) => x.state?.need?.waiting ?? 0)
  const select = useStation((x) => x.select)
  const items = top && rows > 0 ? [top] : []
  return (
    <Holo title="Needs Markus" badge={<span className={`holo-count ${items.length ? 'need' : ''}`}>{waiting}</span>} onOpen={() => go('needs')}>
      {items.length ? (
        items.map((i) => (
          <button key={i.id} className={`holo-row pri-${i.priority}`} onClick={() => select({ kind: 'item', id: i.id, zone: 'needs' })} title="Show in the room, with its actions">
            <span className="holo-dot" />
            <span className="holo-row-main">
              <span className="holo-row-title">{i.title}</span>
              <span className="holo-row-sub">
                {i.priority} · {i.project} · {ago(i.createdAt)}
              </span>
            </span>
          </button>
        ))
      ) : (
        <p className="holo-empty">All clear, sir.</p>
      )}
    </Holo>
  )
}

function FeedHolo({ go }: { go: (v: View) => void }) {
  const rows = useFeed()
  return (
    <Holo title="Running now" badge={<span className="holo-count">{rows.length}</span>} onOpen={() => go('jobs')}>
      <FeedList rows={rows} />
    </Holo>
  )
}

function BusinessHolo({ go }: { go: (v: View) => void }) {
  useTick(30000)
  const s = useHub((x) => x.state)
  const am = s?.projects.automaton
  const ex = s?.expenses
  const req = s?.usage.requests
  const five = s?.usage.windows.five_hour
  const fiveFresh = five && (!five.resetsAt || five.resetsAt > Date.now())
  const stage = (k: string) => am?.sites?.filter((x) => x.stage === k).length ?? 0
  const site = age(am?.site?.checkedAt, 'site probe')
  const pipe = am?.sites ? age(am.updatedAt, 'pipeline') : { text: `pipeline · ${am?.sitesError ?? 'unavailable'}`, state: 'off' as const }
  const leads = am?.leads ? age(am.updatedAt, 'leads table') : { text: `leads · ${am?.leadsError ?? 'unavailable'}`, state: 'off' as const }
  const usage = fiveFresh ? age(five!.observedAt, 'status line') : { text: 'no fresh status-line reading', state: 'off' as const }
  return (
    <Holo title="Business & money" onOpen={() => go('finance')}>
      <div className="biz">
        <button className="biz-cell" onClick={() => go('automaton')}>
          <span className="biz-k">automaton.llc</span>
          <span className={`biz-v ${am?.site?.ok ? 'ok' : 'bad'}`}>{am?.site ? (am.site.ok ? `up · ${am.site.ms} ms` : 'not answering') : 'unchecked'}</span>
          <Src {...site} />
        </button>
        <button className="biz-cell" onClick={() => go('automaton')}>
          <span className="biz-k">Sites to review</span>
          <span className="biz-v">{am?.sites ? stage('needs_review') + stage('needs_edits') : '—'}</span>
          <Src {...pipe} />
        </button>
        <button className="biz-cell" onClick={() => go('automaton')}>
          <span className="biz-k">Leads</span>
          <span className="biz-v">{am?.leads ? am.leads.total : '—'}</span>
          <Src {...leads} />
        </button>
        <button className="biz-cell" onClick={() => go('finance')}>
          <span className="biz-k">Spent this month</span>
          <span className="biz-v">{ex ? `$${ex.month.total.toFixed(2)}` : '—'}</span>
          <Src text={ex ? 'your expense ledger' : 'ledger · not loaded'} state={ex ? 'live' : 'off'} />
        </button>
        <button className="biz-cell" onClick={() => go('settings')}>
          <span className="biz-k">Claude 5h left</span>
          <span className="biz-v">{fiveFresh ? `${Math.round(100 - five!.usedPct)}% · ${until(five!.resetsAt)}` : 'unavailable'}</span>
          <Src {...usage} />
        </button>
        <button className="biz-cell" onClick={() => go('settings')}>
          <span className="biz-k">JARVIS spend</span>
          <span className="biz-v">{req ? `$${req.costUsd.toFixed(2)}` : '—'}</span>
          <Src text={req ? "this bridge's requests" : 'not reported yet'} state={req ? 'live' : 'off'} />
        </button>
      </div>
      <p className="biz-note">Trading: monitoring only — no broker connected, so no positions or P&amp;L are shown.</p>
    </Holo>
  )
}

/** Talk, and Walk / Command / Cinematic: in the top bar, clear of the five mission tiles below it. */
function ModeControls({ children }: { children: ReactNode }) {
  const mode = useStation((s) => s.mode)
  const setMode = useStation((s) => s.setMode)
  const focus = useStation((s) => s.focus)
  const toggleFocus = useStation((s) => s.toggleFocus)
  const clean = useStation((s) => s.clean)
  const toggleClean = useStation((s) => s.toggleClean)
  return (
    <div className="st-center">
      <button className={`st-talkbtn${mode === 'talk' ? ' on' : ''}`} onClick={() => setMode('talk')} aria-pressed={mode === 'talk'} title="Back to the Talk conversation (J)">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-7.2L8 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5Z" />
        </svg>
        Talk
      </button>
      {children}
      <span className="st-mode" role="group" aria-label="Mode">
        <button className={`m-focus${focus ? ' on' : ''}`} onClick={toggleFocus} aria-pressed={focus} title="Focus: just the chat and what is running (F)">
          Focus
        </button>
        <button className={`m-clean${clean ? ' on' : ''}`} onClick={toggleClean} aria-pressed={clean} title="Clean view: the room and the sea as a film, with only the chat and what is running (C, or Option+C anywhere)">
          Clean
        </button>
        <MusicButton />
        <DeskRgbButton />
        <RoomLightButton />
        {(
          [
            ['walk', 'Walk', 'Get up and walk the station, first person (Shift+F)'],
            ['command', 'Command', 'Panels and details, for working'],
            ['cinematic', 'Cinematic', 'The whole station, live, camera drifting (Shift+C)'],
          ] as [Mode, string, string][]
        ).map(([m, label, title]) => (
          <button key={m} className={`m-${m}${mode === m ? ' on' : ''}`} onClick={() => setMode(m)} title={title}>
            {label}
          </button>
        ))}
      </span>
    </div>
  )
}

/** Camera presets, Reset and Connections View: a rail in the bottom corner, only where they apply. */
function ViewBar() {
  const view = useStation((s) => s.view)
  const mode = useStation((s) => s.mode)
  const connections = useStation((s) => s.connections)
  const { fly, select, toggleConnections } = useStation.getState()
  const showRoblox = useHub((s) => s.prefs.showRoblox)
  if (mode !== 'command' && mode !== 'cinematic') return null
  const presets: Focus[] = (['overview', 'roblox', 'automaton', 'finance', 'jobs', 'needs', 'core'] as Focus[]).filter((v) => showRoblox || v !== 'roblox')
  return (
    <div className="st-bar">
      <div className="st-viewbar" role="toolbar" aria-label="Station camera">
        {mode === 'command' &&
          presets.map((v) => (
            <button key={v} className={view === v ? 'on' : ''} onClick={() => fly(v)} title={v === 'overview' ? 'See the whole station' : `Focus ${ZONE[v as ZoneId].label}`}>
              {v === 'overview' ? 'Overview' : ZONE[v as ZoneId].label}
            </button>
          ))}
        <button
          onClick={() => {
            select(null, false)
            fly('overview')
          }}
          title="Reset the view (R)"
        >
          Reset
        </button>
        {mode === 'command' && (
          <button className={connections ? 'on' : ''} onClick={toggleConnections} title="Show every connection and what it carries (L)">
            Connections
          </button>
        )}
      </div>
    </div>
  )
}

const EVENT_WORD: Record<string, string> = { assign: 'started', complete: 'finished', fail: 'failed', lead: 'leads', studio: 'studio', need: 'needs you', voice: 'voice' }

/** Cinematic mode's caption: every system's live state, and events as they land. */
function CineStrip() {
  const model = useStation((s) => s.model)
  const showRoblox = useHub((s) => s.prefs.showRoblox)
  const events = useStation((s) => s.events)
  useTick(1000)
  const now = performance.now()
  const live = events.filter((e) => now - e.at < 8000).slice(-3).reverse()
  if (!model) return null
  return (
    <div className="st-cine">
      {live.map((e) => (
        <p key={e.id} className={`st-cine-ev e-${e.kind}`} style={{ '--zc': ZONE[e.zone].color } as CSSProperties}>
          <b>{ZONE[e.zone].label}</b> {EVENT_WORD[e.kind]} {e.label ? `· ${e.label}` : ''}
        </p>
      ))}
      <ul>
        {ZONES.filter((z) => showRoblox || z.id !== 'roblox').map((z) => (
          <li key={z.id} className={`st-cine-z z-${model.zones[z.id].state}`} style={{ '--zc': z.color } as CSSProperties}>
            <i />
            <b>{z.label}</b>
            <span>{model.zones[z.id].headline}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The terminal, narrowed to the selection while one is open. */
function StationTerminal({ go }: { go: (v: View) => void }) {
  const sel = useStation((s) => s.selected)
  const model = useStation((s) => s.model)
  const [follow, setFollow] = useState(true)
  useEffect(() => setFollow(true), [sel])
  const focus = useMemo<TermFocus | null>(() => {
    if (!sel || !model || !follow) return null
    return { label: describe(sel, model)?.title ?? ZONE[sel.zone].label, test: termMatch(sel, model), clear: () => setFollow(false) }
    // Rebuilt for a new selection, not on every model tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, follow, Boolean(model)])
  return (
    <Holo title="Terminal" onOpen={() => go('terminal')}>
      <TerminalFeed compact height={280} focus={focus} />
    </Holo>
  )
}

const QUALITIES: Graphics[] = ['low', 'high', 'ultra']

function VolumeControl({ cls, name, level, muted, onLevel, onMute, off, on, air, note }: { air?: boolean; note?: boolean; cls: string; name: string; level: number; muted: boolean; onLevel: (v: number) => void; onMute: () => void; off: string; on: string }) {
  const shown = muted ? 0 : Math.round(level * 100)
  return (
    <span className={`st-vol${cls}`} role="group" aria-label={`${name} volume`}>
      <button
        type="button"
        className={muted || shown === 0 ? 'off' : ''}
        onClick={onMute}
        aria-pressed={muted}
        title={muted ? off : on}
        aria-label={muted ? off : on}
      >
        <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {note ? (
            <>
              <path d="M6 12.2V3.4l7-1.6v8.8" />
              <circle cx="4.5" cy="12.4" r="1.6" />
              <circle cx="11.5" cy="10.8" r="1.6" />
              {(muted || shown === 0) && <path d="M2.5 2.5l11 11" />}
            </>
          ) : air ? (
            <>
              <path d="M1.8 13.2 5.6 6.8 8 10.4 9.9 7.8 14.2 13.2Z" />
              <path d="M6.4 3.6h4.6a1.5 1.5 0 1 0-1.5-1.5" />
              {(muted || shown === 0) && <path d="M2.5 2.5l11 11" />}
            </>
          ) : (
            <>
              <path d="M2.5 6.2h2.3L8 3.5v9L4.8 9.8H2.5z" />
              {muted || shown === 0 ? (
                <path d="M10.5 6l3 4M13.5 6l-3 4" />
              ) : (
                <>
                  <path d="M10.3 6.3a2.6 2.6 0 0 1 0 3.4" />
                  {shown > 50 && <path d="M12 4.7a5 5 0 0 1 0 6.6" />}
                </>
              )}
            </>
          )}
        </svg>
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={shown}
        onChange={(e) => onLevel(Number(e.target.value) / 100)}
        aria-label={`${name} volume`}
        aria-valuetext={`${shown} percent`}
        title={`${name} ${shown}%`}
      />
    </span>
  )
}

/** JARVIS's voice, beside it the room's own quiet sound (lib/ambient.ts) and the record player's music (lib/musicvolume.ts), each on its own level and mute. */
function VoiceVolume() {
  const voice = useVoiceVolume()
  const ambient = useAmbient()
  const music = useMusicVolume()
  return (
    <span className="st-vols">
      <VolumeControl
        cls=""
        name="JARVIS voice"
        level={voice.level}
        muted={voice.muted}
        onLevel={setVoiceLevel}
        onMute={toggleVoiceMuted}
        off="Unmute JARVIS and all sound"
        on="Mute all sound — voice, ambient, effects (the transcript keeps going)"
      />
      <VolumeControl
        cls=" st-amb"
        air
        name="Ambient"
        level={ambient.level}
        muted={ambient.muted}
        onLevel={setAmbientLevel}
        onMute={toggleAmbientMuted}
        off="Unmute ambient room sound"
        on="Mute ambient mountain air and wind"
      />
      <VolumeControl
        cls=" st-amb"
        note
        name="Music"
        level={music.level}
        muted={music.muted}
        onLevel={setMusicLevel}
        onMute={toggleMusicMuted}
        off="Unmute the record player"
        on="Mute the record player's music"
      />
    </span>
  )
}

// Only the clock ticks each second; the bar around it re-renders when something it shows changes.
function TopClock() {
  useTick(1000)
  const now = new Date()
  return (
    <div className="st-clock">
      <span className="mono">{clock(now.getTime())}</span>
      <span>{now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </div>
  )
}

function TopHud() {
  const link = useHub((s) => s.link)
  const graphics = useHub((s) => s.prefs.graphics)
  const setPrefs = useHub((s) => s.setPrefs)
  const go = useHub((s) => s.go)
  const showRoblox = useHub((s) => s.prefs.showRoblox)
  const needs = useHub((x) => x.state?.need?.waiting ?? 0)
  return (
    <header className="st-top">
      <div className="st-brand">
        <span className="st-mark">JARVIS</span>
        <span className="st-sub">Station</span>
        <span className={`st-link st-link-${link}`} role="img" title={link === 'live' ? 'Bridge live' : link === 'down' ? 'Bridge offline' : 'Connecting to the bridge'} aria-label={link === 'live' ? 'Bridge live' : link === 'down' ? 'Bridge offline' : 'Connecting to the bridge'}>
          ●
        </span>
      </div>
      <ModeControls>
        <TopClock />
      </ModeControls>
      <nav className="st-nav">
        <CleanTimer />
        <WisprFlow />
        {(
          [
            ['overview', 'Overview'],
            ['roblox', 'Roblox'],
            ['finance', 'Finance'],
            ['automaton', 'Automaton'],
            ['jobs', 'Jobs'],
            ['terminal', 'Terminal'],
          ] as [View, string][]
        )
          .filter(([v]) => showRoblox || v !== 'roblox')
          .map(([v, label]) => (
          <button key={v} className={`st-nl st-nl-${v}`} onClick={() => go(v)}>
            {label}
          </button>
        ))}
        <button className={needs ? 'st-need' : ''} onClick={() => useStation.getState().openNeeds()}>
          Needs {needs ? <b>{needs}</b> : null}
        </button>
        <VoiceVolume />
        <span className="st-quality" role="group" aria-label="Graphics quality">
          {QUALITIES.map((g) => (
            <button key={g} className={graphics === g ? 'on' : ''} onClick={() => setPrefs({ graphics: g })} title={`Graphics: ${g}`}>
              {g}
            </button>
          ))}
        </span>
      </nav>
    </header>
  )
}

function Dock({ captionOnly }: { captionOnly: boolean }) {
  const turns = useStore((s) => s.turns)
  const caption = useStore((s) => s.caption)
  const phase = useStore((s) => s.phase)
  const last = turns.at(-1)
  const live = phase === 'listening' || phase === 'waking'
  const line = live && caption && caption !== '…' ? { you: true, text: caption } : last && !captionOnly ? { you: last.role === 'user', text: last.text } : null
  return (
    <div className="st-dock">
      {line && <p className={`st-line ${line.you ? 'you' : 'him'}`}>{line.text}</p>}
      <VoiceWave size="large" />
    </div>
  )
}

const PHASE_WORD: Record<string, string> = {
  offline: 'Offline',
  boot: 'Starting up…',
  dormant: 'Standing by',
  waking: 'Listening…',
  listening: 'Listening…',
  thinking: 'Thinking…',
  tooling: 'Working…',
  speaking: 'Speaking',
}

/**
 * Talk mode's conversation: what Markus said and what JARVIS answered, in
 * full and easy to read, what he's doing right now, and a line to type to
 * him — the same conversation as voice, the phone and the terminal.
 */
function TalkPanel() {
  const turns = useStore((s) => s.turns)
  const phase = useStore((s) => s.phase)
  const caption = useStore((s) => s.caption)
  const tool = useStore((s) => s.activeTool)
  const clean = useStation((s) => s.clean && s.intro === 'done')
  const c = useStore((s) => s.controls)
  const body = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const pinned = useRef(true)
  const asked = useStore((s) => s.surveys.length)
  const needsOpen = useStation((s) => s.needsOpen)
  // Push-to-talk waits for the key, so standby says which one — a bare
  // "Standing by" read as stuck.
  const talkMode = useStore((s) => s.talkMode)
  const word =
    phase === 'dormant' && talkMode !== 'auto'
      ? talkMode === 'hold' ? 'Standing by — hold Space to talk' : 'Standing by — press Space to talk'
      : PHASE_WORD[phase] ?? phase
  const stateText = word + (phase === 'tooling' && tool && !clean ? ` · ${tool.replace(/^mcp__\w+?__/, '').replace(/_/g, ' ')}` : '')
  const live = (phase === 'listening' || phase === 'waking') && caption && caption !== '…'
  useEffect(() => {
  const running = useHub((s) => Object.values(s.state?.jobs ?? {}).some((j) => j.state === 'running'))
  useIdleScrollTop(body, !running && !live && asked === 0 && (phase === 'dormant' || phase === 'listening'))
    if (body.current) body.current.scrollTop = body.current.scrollHeight
    pinned.current = true
  }, [turns, live, caption, asked, needsOpen])
  const shown = turns.slice(-14)
  const tab = useStation((s) => s.desk.tab)
  const focused = useStation((s) => s.focus)
  const size = useChatSize(panel)
  // A panel that grows or shrinks keeps its newest message in view when it was already looking at it.
  useEffect(() => {
    const el = body.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      if (pinned.current) el.scrollTop = el.scrollHeight
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [tab])
  const setDesk = useStation((s) => s.setDesk)
  const codeState = useHub((s) => (s.code.sessions.some((x) => x.state === 'approval') ? 'ask' : s.code.sessions.some((x) => x.state === 'working') ? 'busy' : null))
  const fresh = useHub((s) => s.ideas.filter((i) => i.state === 'new').length)
  const sessions = useHub((s) => s.code.sessions)
  const [seen, setSeen] = useState<Record<string, number>>(() => Object.fromEntries(useHub.getState().code.sessions.map((x) => [x.id, x.updatedAt])))
  useEffect(() => {
    if (tab === 'code') setSeen(Object.fromEntries(sessions.map((x) => [x.id, x.updatedAt])))
  }, [tab, sessions])
  const unread = tab === 'code' ? 0 : sessions.filter((x) => x.state === 'ready' && x.updatedAt > (seen[x.id] ?? 0)).length
  return (
    <section
      ref={panel}
      className={`st-talk${tab === 'talk' ? ' chat' : ' wide'}${tab === 'talk' && size.sized ? ' sw' : ''}${size.dragging ? ' dragging' : ''}`}
      style={tab === 'talk' && !focused ? size.vars : undefined}
      aria-label="The desk"
    >
      <header className="st-talk-head">
        <nav className="st-desk-tabs" role="tablist" aria-label="At the desk">
          <button role="tab" aria-selected={tab === 'talk'} className={tab === 'talk' ? 'on' : ''} onClick={() => setDesk({ tab: 'talk' })}>
            JARVIS{asked > 0 && <i className="st-tab-dot d-ask" aria-label="asking you" />}
          </button>
          <button role="tab" aria-selected={tab === 'code'} className={tab === 'code' ? 'on' : ''} onClick={() => setDesk({ tab: 'code' })}>
            Claude Code{codeState && <i className={`st-tab-dot d-${codeState}`} aria-label={codeState === 'ask' ? 'waiting on you' : 'working'} />}
            {!codeState && unread > 0 && <b className="st-tab-n n-code" aria-label="new output">{unread}</b>}
          </button>
          <button role="tab" aria-selected={tab === 'ideas'} className={tab === 'ideas' ? 'on' : ''} onClick={() => setDesk({ tab: 'ideas' })}>
            Ideas{fresh > 0 && <b className="st-tab-n">{fresh}</b>}
          </button>
        </nav>
        <span className={`st-talk-state p-${phase}`} role="img" title={stateText} aria-label={stateText}>
          <i />
        </span>
      </header>
      {tab === 'code' && <DeskCode />}
      {tab === 'ideas' && <DeskIdeas />}
      {tab === 'talk' && (
        <>
          <div
            className="st-talk-body"
            ref={body}
            onScroll={(e) => {
              const el = e.currentTarget
              pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
            }}
          >
            {shown.map((t) => (
              <Fragment key={t.id}>
                <div className={`tc-msg ${t.role === 'user' ? 'you' : 'him'}`}>
                  <span className="tc-who">{t.role === 'user' ? 'You' : 'JARVIS'}</span>
                  {t.source && <span className="tc-src">{sourceLabel(t.source)}</span>}
                  <div className="tc-bubble">{t.role === 'user' ? t.text : <Markdown text={t.text} />}</div>
                  {t.role === 'jarvis' && t.tools && t.tools.length > 0 && <ToolsUsed tools={t.tools} />}
                </div>
              </Fragment>
            ))}
            <SurveyCards />
            <NeedsCard />
            {live && (
              <div className="tc-msg you live">
                <span className="tc-who">You</span>
                <div className="tc-bubble">{caption}</div>
              </div>
            )}
          </div>
          <Composer onSend={(t) => c.sendText(t)} onSendNow={(t) => c.sendNow(t)} offline={phase === 'offline'} />
        </>
      )}
      {tab === 'talk' && !focused && (
        <>
          <span className="tc-grip tc-grip-e" title="Drag to resize (double-click to reset)" {...size.grip('e')} />
          <span className="tc-grip tc-grip-s" title="Drag to resize (double-click to reset)" {...size.grip('s')} />
          <span className="tc-grip tc-grip-se" title="Drag to resize (double-click to reset)" {...size.grip('se')} />
        </>
      )}
    </section>
  )
}

/** A tiny dim "?" whose hover says what the keys are, in place of a line of help text. */
function HintIcon({ className, text }: { className: string; text: string }) {
  return (
    <span className={`st-tip ${className}`} role="img" title={text} aria-label={text}>
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="8" cy="8" r="6.2" />
        <path d="M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8c-.5.3-.8.6-.8 1.2M8 11.6h.01" />
      </svg>
    </span>
  )
}

/** The tools a reply used: a tiny dim icon, the names on hover. */
function ToolsUsed({ tools }: { tools: string[] }) {
  const text = `Used ${[...new Set(tools)].map((x) => x.replace(/^mcp__\w+?__/, '').replace(/_/g, ' ')).join(' · ')}`
  return (
    <span className="tc-tools" role="img" title={text} aria-label={text}>
      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m3.5 5 3 3-3 3M8.5 11.5h4" />
      </svg>
    </span>
  )
}

/** On foot: a crosshair, what E does here, and the controls. */
function WalkHud() {
  const hint = useStation((s) => s.walk.hint)
  const locked = useStation((s) => s.walk.locked)
  return (
    <>
      <div className="st-cross" aria-hidden />
      {hint && <p className="st-walk-hint">{hint}</p>}
      <ItemWheel />
      <ArcadeOverlay />
      <HintIcon
        className="st-walk-keys"
        text={`${locked ? '' : 'Click the room to look around with the mouse (Esc lets go). '}W A S D move · Shift run · mouse look · Q left hand · E right hand · Tab items · Space talk · F sit back down`}
      />
    </>
  )
}

export function Station() {
  const graphics = useHub((s) => s.prefs.graphics)
  const go = useHub((s) => s.go)
  const mode = useStation((s) => s.mode)
  const intro = useStation((s) => s.intro !== 'done')
  const focus = useStation((s) => s.focus && s.intro === 'done')
  const clean = useStation((s) => s.clean && s.intro === 'done')
  // With a selection open the right column makes room for its detail.
  const selected = useStation((s) => Boolean(s.selected))
  // Going into one of the desk's screens, or back out: the HUD steps aside.
  const screen = useStation((s) => s.screen?.phase ?? null)
  // The idle cinematic: the UI fades out under black bars while the camera runs its shots (idlecine.ts, cinema.tsx).
  const idleCine = useStation((s) => s.idleCine === 'on')
  const idleDip = useStation((s) => s.idleDip)
  useIdleCine()
  const root = useRef<HTMLDivElement>(null)
  // The chat, panels, top bar, rails and music prompt fade out (and back in) as web animations, so their own transitions and animations are left alone.
  useEffect(() => {
    if (!idleCine || !root.current) return
    const els = [...root.current.children, ...document.querySelectorAll('.beatdock, .beatprompt')].filter((el) => !el.classList.contains('station-canvas') && !el.classList.contains('st-idle-fx'))
    const fades = els.map((el) => el.animate([{ opacity: 0 }], { duration: 700, easing: 'ease', fill: 'forwards' }))
    // Once faded, take them out of paint and layout so the panels' own animations and blurs cost the film nothing.
    let live = true
    fades.forEach((f, i) => {
      f.finished.then(() => live && ((els[i] as HTMLElement).style.visibility = 'hidden'), () => {})
    })
    return () => {
      live = false
      for (const el of els) (el as HTMLElement).style.visibility = ''
      for (const f of fades) {
        f.reverse()
        f.finished.then(() => f.cancel(), () => {})
      }
    }
  }, [idleCine])
  // The projects he's building, for their pads (projectpads.tsx).
  useStreamsLive()
  // The room's quiet sound, from the first click or key; it plays in every view.
  useEffect(startAmbient, [])
  // J: Talk. F: Focus. Shift+F: Walk (F again sits back down). C: Clean view. Shift+C: Cinematic / Command. R: reset the view. L: Connections View.
  // In the Talk chat a plain F is typed into the message box (see Composer), so there the button does it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      // Option+C works everywhere, even in the chat box, where a plain C is just a letter.
      if (e.altKey && e.code === 'KeyC' && !e.metaKey && !e.ctrlKey && !e.repeat && !useStation.getState().screen) {
        e.preventDefault()
        useStation.getState().toggleClean()
        return
      }
      if (el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT' || el?.isContentEditable) return
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const st = useStation.getState()
      // In one of the desk's screens the keys belong to its page.
      if (st.screen) return
      if (e.key.toLowerCase() === 'c') {
        if (e.shiftKey) st.setMode(st.mode === 'cinematic' ? 'command' : 'cinematic')
        else st.toggleClean()
      }
      else if (e.key === 'j') st.setMode('talk')
      else if (e.key.toLowerCase() === 'f') {
        if (st.mode === 'walk') st.setMode('talk')
        else if (e.shiftKey) st.setMode('walk')
        else st.toggleFocus()
      } else if (e.key === 'r') {
        st.select(null, false)
        st.fly('overview')
      } else if (e.key === 'l') st.toggleConnections()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // AFK: after the Settings idle time (default 45 s) at the desk with no pointer, key, touch, wheel or voice activity the view
  // turns Clean; it holds off while JARVIS is speaking, working or waiting on you. Any input, a voice turn or Walk brings the
  // normal view back. Never touches the microphone or speech.
  useEffect(() => {
    let timer = 0
    const arm = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const st = useStation.getState()
        const app = useStore.getState()
        const busy = app.phase !== 'dormant' || app.surveys.length > 0 || st.needsOpen || useHub.getState().code.sessions.some((x) => x.state === 'approval')
        if (busy || st.clean || st.focus || st.intro !== 'done' || st.screen || st.mode !== 'talk') return arm()
        st.setClean(true, true)
      }, afkSeconds() * 1000)
    }
    const wake = () => {
      const st = useStation.getState()
      if (st.idleClean) st.setClean(false)
      arm()
    }
    const events = ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'] as const
    for (const n of events) window.addEventListener(n, wake, { passive: true })
    const offStation = useStation.subscribe((s, prev) => {
      if (s.idleClean && s.mode !== 'talk') s.setClean(false)
      if (s.mode !== prev.mode || s.focus !== prev.focus || s.needsOpen !== prev.needsOpen) arm()
    })
    const offApp = useStore.subscribe((s, prev) => {
      if (s.phase !== prev.phase || s.surveys.length > prev.surveys.length) wake()
    })
    arm()
    return () => {
      window.clearTimeout(timer)
      for (const n of events) window.removeEventListener(n, wake)
      offStation()
      offApp()
    }
  }, [])
  // The music sync panel lives outside the station; its CSS hides it while the view is clean (the sync itself keeps running).
  useEffect(() => {
    document.body.classList.toggle('clean-view', clean)
    return () => document.body.classList.remove('clean-view')
  }, [clean])
  // The panels are a HUD over the room. (Placed inside the 3D scene they
  // blank the frame once the reflective floor is on.)
  return (
    <div ref={root} className={`station is-${mode}${focus ? ' is-focus' : ''}${clean ? ' is-clean' : ''}${intro ? ' cine-on' : ''}${screen ? ' screen-fly' : ''}${idleCine ? ' idle-cine' : ''}${idleDip ? ' idle-dip' : ''}`}>
      <ModelSync />
      <StationScene graphics={graphics} />
      {!focus && !clean && <LabelLayer />}
      {focus && (
        <div className="st-focus">
          <TalkPanel />
          <FocusTasks />
        </div>
      )}
      {!focus && mode === 'command' && (
        <>
          <div className="st-panels st-left">
            <BusinessHolo go={go} />
            <StationTerminal go={go} />
          </div>
          <div className="st-panels st-right">
            <Detail />
            <NeedsHolo go={go} rows={selected ? 2 : 4} />
            <FeedHolo go={go} />
          </div>
        </>
      )}
      {!focus && mode === 'talk' && (
        <>
          <TalkPanel />
          {clean ? <FocusTasks /> : <TaskSidebar />}
        </>
      )}
      {!focus && !clean && (mode === 'command' || mode === 'talk') && <MoneyRail where="station" />}
      {!focus && (mode === 'command' || mode === 'talk') && <Mission />}
      {mode === 'cinematic' && <CineStrip />}
      {mode === 'walk' && <WalkHud />}
      <TopHud />
      <ViewBar />
      {!focus && !clean && <Dock captionOnly={mode === 'talk' || mode === 'walk'} />}
      <IntroOverlay />
      {/* Out of a screen: its page powers off like a monitor, then the camera pulls back. */}
      {screen === 'out' && <div className="screen-off" aria-hidden />}
      <div className="st-idle-fx" aria-hidden>
        <i className="st-idle-dip" />
        <i className="st-idle-bar top" />
        <i className="st-idle-bar bottom" />
      </div>
      {mode === 'command' && <HintIcon className="st-hint" text="Drag to orbit · click a system · R reset · L links · C cinematic · J talk · F walk" />}
    </div>
  )
}
