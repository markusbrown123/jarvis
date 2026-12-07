import type { AskHandlers } from './anthropic'
import type { Blade, Panel, SurveyQuestion } from '../store'
import { BRIDGE_WS_URL } from '../config'

/**
 * Client for the local bridge (see bridge/server.mjs).
 *
 * Same `ask()` shape as the browser-direct path, so App.tsx doesn't care which
 * brain is behind it. The difference is what's reachable: this one runs on your
 * machine, so every MCP server in your Claude Code config is in play.
 *
 * The bridge holds one Claude Agent SDK query, shared by every page that is
 * open (the Mac, the phone over Tailscale), and it lives as long as any of
 * them is connected. When the last one drops the conversation goes with it
 * while the transcript on screen still shows it, so the reconnect below is
 * loud rather than invisible: `watchConnection` exists so the HUD can say so.
 */

/** Anything the bridge sends. Deliberately loose — a frame from a future
 *  bridge build should be ignored, not crash the turn. */
type Frame = {
  type?: string
  delta?: string
  name?: string
  text?: string
  message?: string
  panel?: Panel
  blade?: Blade
  op?: string
  args?: unknown
  id?: string
  blocker?: boolean
  ask?: string
  reason?: string
  mode?: string
  seconds?: number
  when?: string
  servers?: Array<string | { name?: string }>
  /** On a frame about a turn: another page asked it. On `ready`: this page joined a session that was already running. */
  remote?: boolean
  resumed?: boolean
  turns?: Array<{ role: 'user' | 'jarvis'; text: string }>
  panels?: Panel[]
  blades?: Blade[]
  questions?: SurveyQuestion[]
  epoch?: string
  items?: FeedItem[]
  /** `sysaudio`: the Mac's sound as a byte spectrum (base64) and its level; `sysaudio_state`: how the helper is doing. */
  n?: number
  db?: number
  /** When the bridge sent it (epoch ms) and how long its newest sample had been there (ms). */
  sent?: number
  age?: number
  s?: string
  state?: string
}

/** A line that came in by another channel (Telegram, a finished job), shown in the chat as it lands. */
export type FeedItem = { seq: number; ts: number; source: string; role: 'user' | 'jarvis'; text: string }

/** Every question gets an id so its answer can be told from anyone else's. */
let askSeq = 0

let socket: WebSocket | null = null
let connecting: Promise<WebSocket> | null = null

/** Server names reported by the bridge, for the HUD readout. */
let servers: string[] = []
export const bridgeServers = () => servers

/** The list arrives twice — once from config, once with live status — so the
 *  HUD subscribes rather than reading it a single time at boot. */
let onServers: ((s: string[]) => void) | null = null
export function watchServers(fn: (s: string[]) => void) {
  onServers = fn
}

/** Panels arrive out of band — they're pushed while a turn is in flight,
 *  not returned by it. */
let onPanel: ((panel: Panel) => void) | null = null
export function watchPanels(fn: (panel: Panel) => void) {
  onPanel = fn
}

/**
 * The one request the bridge makes of us rather than the other way round.
 *
 * Everything else on this socket is pushed at the browser and needs no answer.
 * A camera frame has to travel back, so this handler is registered by the app
 * and its result is returned against the request's id.
 */
export type CaptureRequest = {
  /** 'look' for a single frame, 'watch' for a grid over time. */
  mode: 'look' | 'watch'
  reason: string
  seconds: number
  /** 'now' records forward; 'past' reads the rolling buffer. */
  when: 'now' | 'past'
}
export type CaptureResult = { data?: string; mimeType?: string; error?: string }

let onCapture: ((req: CaptureRequest) => Promise<CaptureResult>) | null = null
export function watchCapture(fn: (req: CaptureRequest) => Promise<CaptureResult>) {
  onCapture = fn
}

/**
 * A multiple-choice survey from the agent (AskUserQuestion). The tool call is
 * waiting on the bridge for `answerSurvey`; a `cancel` frame takes the card
 * back when he interrupts or the wait runs out.
 */
let onSurvey: ((id: string, questions: SurveyQuestion[]) => void) | null = null
let onSurveyCancel: ((id: string) => void) | null = null
export function watchSurvey(fn: (id: string, questions: SurveyQuestion[]) => void, cancelled: (id: string) => void) {
  onSurvey = fn
  onSurveyCancel = cancelled
}

/** One string per question, keyed by the question's own text. */
export function answerSurvey(id: string, answers: Record<string, string>) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'reply', id, answers }))
}

/** Blades arrive the same way panels do — pushed mid-turn, so the article is
 *  already open as he starts the sentence about it. */
let onBlade: ((blade: Blade) => void) | null = null
export function watchBlades(fn: (blade: Blade) => void) {
  onBlade = fn
}

/**
 * What the Mac is playing, for the music sync: the bridge listens natively and streams a spectrum about
 * sixty times a second to pages that asked (bridge/sysaudio.mjs). The ask is remembered and made again on
 * every connection, since the bridge forgets a page when its socket closes.
 */
export type SysAudioState = { state: 'stopped' | 'starting' | 'running' | 'denied' | 'unavailable'; message?: string; reason?: string }
let onSysFrame: ((spectrum: Uint8Array, db: number, lag?: number) => void) | null = null
let onSysState: ((s: SysAudioState) => void) | null = null
let sysWanted = false
export function watchSysAudio(frame: (spectrum: Uint8Array, db: number, lag?: number) => void, state: (s: SysAudioState) => void) {
  onSysFrame = frame
  onSysState = state
}
export function wantSysAudio(on: boolean) {
  sysWanted = on
  if (!on) onSysState?.({ state: 'stopped' })
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'sysaudio', on }))
}

/** Commands that redress the interface — theme, reactor, orbits, effects. Same
 *  out-of-band route as panels: JARVIS issues them while he is still mid-answer
 *  so the change is on screen as he says it, which means they cannot ride back
 *  on the turn's result. The op/args pair stays untyped here on purpose — this
 *  module is a transport, and the store is where the shape is decided. */
let onUi: ((op: string, args: any) => void) | null = null
export function watchUi(fn: (op: string, args: any) => void) {
  onUi = fn
}

/**
 * Connection state, for the UI.
 *
 *   'open'        — first connection of the page.
 *   'lost'        — the socket died. If it was the only device, the agent
 *                   session died with it and everything said so far is gone
 *                   as far as JARVIS knows.
 *   'reconnected' — we're back, on a fresh session with no memory of the above.
 *   'rejoined'    — we're back on the session another page kept alive.
 */
export type ConnectionState = 'open' | 'lost' | 'reconnected' | 'rejoined'
let onConnection: ((state: ConnectionState) => void) | null = null
export function watchConnection(fn: (state: ConnectionState) => void) {
  onConnection = fn
}

/**
 * What another page is doing with the one conversation. The question it asked
 * (`heard`) and the answer as it streams back arrive here, so this page can show
 * them and — if the user wants — speak them. Ids tell one remote turn from the
 * next, the same way they do for this page's own.
 */
export type RemoteEvent =
  | { type: 'heard'; ask: string; text: string }
  | { type: 'text'; ask: string; delta: string }
  | { type: 'text_end'; ask: string }
  | { type: 'tool'; ask: string; name: string }
  | { type: 'done'; ask: string }
  | { type: 'error'; ask: string }
let onRemote: ((ev: RemoteEvent) => void) | null = null
export function watchRemote(fn: (ev: RemoteEvent) => void) {
  onRemote = fn
}

/** What this page missed if it joined mid-conversation: the recent exchange and what is on screen. */
export type Catchup = {
  turns: Array<{ role: 'user' | 'jarvis'; text: string }>
  panels: Panel[]
  blades: Blade[]
}
let onSync: ((c: Catchup) => void) | null = null
export function watchSync(fn: (c: Catchup) => void) {
  onSync = fn
}

/** Lines from other channels. Each is delivered once, even when the bridge replays them after a reconnect. */
let onFeed: ((epoch: string, item: FeedItem) => void) | null = null
let feedEpoch = ''
let feedSeq = 0
export function watchFeed(fn: (epoch: string, item: FeedItem) => void) {
  onFeed = fn
}

/** A line the bridge wants said out loud and shown (proactive talk). The page answers over HTTP, so this holds no reply. */
export type Proactive = { id: string; text: string; blocker: boolean }
let onProactive: ((p: Proactive) => void) | null = null
export function watchProactive(fn: (p: Proactive) => void) {
  onProactive = fn
}

export function isConnected(): boolean {
  return socket?.readyState === WebSocket.OPEN
}

// ---------------------------------------------------------------------------
// Connection
// ---------------------------------------------------------------------------

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

/** Resolved by the socket-level dispatcher on the first `ready` of the current
 *  connection. Re-armed per connection so a reconnect re-announces. */
let firstReady = deferred()

let everConnected = false
/** Something asked for the bridge, so a drop (or a failed first dial) is worth redialling. */
let wanted = false

/** Backoff for the automatic re-dial. It never gives up: a bridge restarting
 *  for a self-restart or a build can be away for longer than any fixed number
 *  of tries, and a page that stopped trying stayed disconnected until the next
 *  ask(). A dial against a stopped bridge is cheap, so the last delay repeats. */
const RECONNECT_DELAYS = [500, 1000, 2000, 4000, 8000]
let attempt = 0
let reconnectTimer = 0

function scheduleReconnect() {
  const delay = RECONNECT_DELAYS[Math.min(attempt, RECONNECT_DELAYS.length - 1)]
  attempt += 1
  clearTimeout(reconnectTimer)
  reconnectTimer = window.setTimeout(() => {
    // A failed dial never opened, so its close handler will not schedule the
    // next one: do it here, or a restart longer than one delay is permanent.
    void connect().catch(scheduleReconnect)
  }, delay)
}

/** The tab came back or the network returned: dial now rather than at the next delay. */
function redialNow() {
  if (!wanted || socket || connecting) return
  attempt = 0
  clearTimeout(reconnectTimer)
  void connect().catch(scheduleReconnect)
}

/**
 * A heartbeat for the socket. The browser only reports a dead connection when
 * the network layer gives up, which after a sleep or a Wi-Fi change can take
 * minutes, and meanwhile the page looks connected and nothing answers. So the
 * page pings, the bridge pongs, and a link that has said nothing for `deadMs`
 * is treated as lost and redialled. Armed only once this bridge has answered a
 * ping, so an older bridge that doesn't know the ping is never cut off for it.
 */
const heartbeat = { pingMs: 15000, deadMs: 40000, probeMs: 4000 }
/** For tests: shorter beats. */
export function tuneHeartbeat(t: Partial<typeof heartbeat>) {
  Object.assign(heartbeat, t)
}
let lastFrame = 0
let ponged = false
let beatTimer = 0

/** The link is gone though the browser hasn't said so: let go of it and dial again. */
function dropSocket(ws: WebSocket) {
  clearInterval(beatTimer)
  if (socket !== ws) return
  socket = null
  try {
    ws.close()
  } catch {
    /* already gone */
  }
  onConnection?.('lost')
  scheduleReconnect()
}

function startHeartbeat(ws: WebSocket) {
  clearInterval(beatTimer)
  lastFrame = Date.now()
  ponged = false
  const ping = () => {
    if (socket !== ws) return clearInterval(beatTimer)
    if (ponged && Date.now() - lastFrame > heartbeat.deadMs) return dropSocket(ws)
    if (ws.readyState === WebSocket.OPEN) ws.send('{"type":"ping"}')
  }
  ping()
  beatTimer = window.setInterval(ping, heartbeat.pingMs)
}

/** Back from sleep or the network returned with a socket that looks open: ask it now, and drop it if nothing answers. */
function probe() {
  const ws = socket
  if (!ws || !ponged || ws.readyState !== WebSocket.OPEN) return
  const at = Date.now()
  ws.send('{"type":"ping"}')
  setTimeout(() => lastFrame < at && dropSocket(ws), heartbeat.probeMs)
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && typeof document !== 'undefined') {
  const back = () => {
    redialNow()
    probe()
  }
  window.addEventListener('online', back)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') back()
  })
}

/**
 * One message listener per socket, owning everything that isn't part of a
 * turn. It used to live inside warmBridge, bound to that one socket: after any
 * reconnect the SYSTEM rail froze for the life of the page, and every extra
 * warmBridge() call leaked another listener onto the same socket.
 */
function dispatch(ws: WebSocket, first: boolean) {
  let announced = false
  ws.addEventListener('message', (e: MessageEvent) => {
    let msg: Frame
    try {
      msg = JSON.parse(e.data as string)
    } catch {
      return
    }
    lastFrame = Date.now()
    if (msg.type === 'pong') {
      ponged = true
      return
    }
    if (msg.type === 'sysaudio') {
      if (onSysFrame && msg.s) {
        const bytes = atob(msg.s)
        const spectrum = new Uint8Array(bytes.length)
        for (let i = 0; i < bytes.length; i++) spectrum[i] = bytes.charCodeAt(i)
        // How old the newest sample is on arrival (seconds), when the bridge's clock and this page's agree; a page on another machine may not, and then it is left out.
        const lag = typeof msg.sent === 'number' && typeof msg.age === 'number' ? (Date.now() - msg.sent + msg.age) / 1000 : -1
        onSysFrame(spectrum, msg.db ?? -120, lag >= 0 && lag < 0.3 ? lag : undefined)
      }
      return
    }
    if (msg.type === 'sysaudio_state') {
      onSysState?.({ state: (msg.state ?? 'stopped') as SysAudioState['state'], message: msg.message, reason: msg.reason })
      return
    }

    if (msg.type === 'ready') {
      if (sysWanted) ws.send(JSON.stringify({ type: 'sysaudio', on: true }))
      // The bridge announces immediately on connect from Claude Code's config,
      // then again with live status once the agent initialises. Keep listening
      // so the later, more accurate list wins.
      servers = (msg.servers ?? [])
        .map((s) => (typeof s === 'string' ? s : (s.name ?? '')))
        .filter(Boolean)
      onServers?.(servers)
      firstReady.resolve()
      // Said once per connection, and only now, because whether the session
      // survived is something the bridge has to tell us.
      if (!announced) {
        announced = true
        onConnection?.(first ? 'open' : msg.resumed ? 'rejoined' : 'reconnected')
      }
    } else if (msg.type === 'feed' && msg.epoch) {
      // A restarted bridge numbers from 1 again; a replay repeats what is already on screen.
      if (msg.epoch !== feedEpoch) {
        feedEpoch = msg.epoch
        feedSeq = 0
      }
      for (const item of msg.items ?? []) {
        if (item.seq <= feedSeq) continue
        feedSeq = item.seq
        onFeed?.(msg.epoch, item)
      }
    } else if (msg.type === 'proactive' && typeof msg.id === 'string' && typeof msg.text === 'string') {
      onProactive?.({ id: msg.id, text: msg.text, blocker: msg.blocker === true })
    } else if (msg.type === 'sync') {
      onSync?.({ turns: msg.turns ?? [], panels: msg.panels ?? [], blades: msg.blades ?? [] })
    } else if (msg.remote && msg.ask) {
      switch (msg.type) {
        case 'heard':
          onRemote?.({ type: 'heard', ask: msg.ask, text: msg.text ?? '' })
          break
        case 'text':
          onRemote?.({ type: 'text', ask: msg.ask, delta: msg.delta ?? '' })
          break
        case 'text_end':
          onRemote?.({ type: 'text_end', ask: msg.ask })
          break
        case 'tool':
          if (msg.name) onRemote?.({ type: 'tool', ask: msg.ask, name: prettyToolName(msg.name) })
          break
        case 'done':
          onRemote?.({ type: 'done', ask: msg.ask })
          break
        case 'error':
          onRemote?.({ type: 'error', ask: msg.ask })
          break
      }
    } else if (msg.type === 'panel' && msg.panel) {
      onPanel?.(msg.panel)
    } else if (msg.type === 'blade' && msg.blade) {
      onBlade?.(msg.blade)
    } else if (msg.type === 'capture' && msg.id) {
      const id = msg.id
      const reply = (payload: Record<string, unknown>) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'reply', id, ...payload }))
        }
      }
      if (!onCapture) {
        reply({ error: 'The interface has no camera handler.' })
      } else {
        // Always answers, even on failure: the bridge is holding a turn open
        // waiting for this, and a rejection that never arrives is a turn that
        // hangs until the idle timer notices.
        onCapture({
          mode: msg.mode === 'watch' ? 'watch' : 'look',
          reason: msg.reason ?? '',
          seconds: Math.max(2, Math.min(15, Number(msg.seconds) || 6)),
          when: msg.when === 'past' ? 'past' : 'now',
        })
          .then(reply)
          .catch((err) => reply({ error: String(err?.message ?? err) }))
      }
    } else if (msg.type === 'survey' && msg.id) {
      if (onSurvey) onSurvey(msg.id, msg.questions ?? [])
      else ws.send(JSON.stringify({ type: 'reply', id: msg.id, error: 'The interface has no survey card.' }))
    } else if (msg.type === 'cancel' && msg.id) {
      onSurveyCancel?.(msg.id)
    } else if (msg.type === 'ui' && msg.op) {
      // A `ui` frame with no args is normal — reset and clear take none — so an
      // absent args object is an empty one, not a reason to drop the command.
      onUi?.(msg.op, (msg.args ?? {}) as Record<string, unknown>)
    }
  })
}

function connect(): Promise<WebSocket> {
  if (socket?.readyState === WebSocket.OPEN) return Promise.resolve(socket)
  if (connecting) return connecting
  wanted = true

  firstReady = deferred()

  connecting = new Promise<WebSocket>((resolve, reject) => {
    const ws = new WebSocket(BRIDGE_WS_URL)
    let settled = false

    /**
     * Every terminal path runs through here, and clearing `connecting` is the
     * whole point. The timeout used to reject without clearing it, which
     * bricked the client: the fast path above hands that same dead promise to
     * every later caller, so one slow start cost you a page reload.
     */
    const settle = (err: Error | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      connecting = null
      if (err) reject(err)
      else resolve(ws)
    }

    const timer = setTimeout(() => {
      ws.close()
      settle(new Error('Bridge not responding — is `npm run bridge` running?'))
    }, 6000)

    ws.onopen = () => {
      socket = ws
      attempt = 0
      dispatch(ws, !everConnected)
      startHeartbeat(ws)
      settle(null)
      everConnected = true
    }
    ws.onerror = () => {
      /**
       * The browser will not tell us why.
       *
       * A refused handshake and a rejected Origin arrive here identically — no
       * status, no reason, just `error` — and the two have completely different
       * fixes. The old message named only one of them, and confidently: it said
       * to start the bridge. When the real cause was the page being served on a
       * port outside the range the bridge trusts, that advice sent everyone to
       * inspect a process that was running perfectly the whole time.
       *
       * So say both, and put the actual port in front of them, since that is
       * the fact that distinguishes the two cases at a glance.
       */
      settle(
        new Error(
          `Cannot reach the bridge at ${BRIDGE_WS_URL}. Either it is not ` +
            'running (start it with `npm start`), or this page is on a port it ' +
            `refuses — it accepts localhost:5173-5199 and 4173-4199, and this ` +
            `page is on ${location.port || '80'}.`,
        ),
      )
    }
    ws.onclose = () => {
      // A close before open is just a failed dial; after open it's a lost
      // session, and the two want different handling.
      settle(new Error('The bridge closed the connection.'))
      if (socket === ws) {
        clearInterval(beatTimer)
        socket = null
        onConnection?.('lost')
        scheduleReconnect()
      }
    }
  })

  return connecting
}

/** Open the socket early so the first "Hey Jarvis" isn't waiting on a handshake. */
export async function warmBridge(): Promise<void> {
  try {
    await connect()
  } catch (err) {
    // A bridge that is still starting when the page boots must not leave it
    // unconnected: nothing else would dial again until the next ask().
    scheduleReconnect()
    throw err
  }
  // Don't block startup if the bridge never announces — the dispatcher fills
  // the rail in whenever the list does turn up.
  await Promise.race([
    firstReady.promise,
    new Promise<void>((resolve) => setTimeout(resolve, 2500)),
  ])
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

/**
 * No frame of any kind for two minutes means the turn is never coming back.
 * Generous on purpose: a long agent run can sit silent through a slow tool,
 * and cutting a real answer off is worse than waiting. What this catches is
 * the case that used to hang forever — the bridge alive but the turn lost.
 */
const IDLE_TIMEOUT_MS = 120_000

/** The turn in flight, so a barge-in can settle it locally. */
let pending: { finish: (fallback?: string) => void } | null = null

export async function ask(
  prompt: string,
  handlers: AskHandlers,
): Promise<{ text: string; tools: string[] }> {
  /**
   * A new question supersedes the one in flight.
   *
   * Two concurrent turns genuinely would corrupt each other — both listeners
   * see every delta, and the first 'done' resolves both with the other's text —
   * but refusing the new one was the wrong way to prevent that. It surfaced as
   * "JARVIS is already answering", which is a sentence about this module's
   * bookkeeping rather than about anything the user did, and it contradicts the
   * premise the whole app is built on: say something and it becomes the turn.
   *
   * It fired far more than it looked like it should, because the only thing
   * that cleared the slot was a barge-in — and a barge-in only fires in guard
   * mode. A transcript can arrive well after the speech that produced it: the
   * segment queue means several can be waiting, and their onsets happened while
   * the machine was still listening, when nothing interrupts. So the second
   * utterance of a normal sentence could land on a turn that was already
   * running and simply be refused.
   *
   * Cancelling settles the old promise synchronously, so by the time the code
   * below claims the slot there is nothing left to collide with. The abandoned
   * turn's caller sees its own `stale()` check and stands down quietly.
   */
  if (pending) cancel()

  // Claim the slot in this same tick. connect() below awaits, and two calls
  // made before it settles would otherwise both sail past the check above.
  let cancelledWhileDialling = false
  pending = {
    finish: () => {
      cancelledWhileDialling = true
    },
  }

  let ws: WebSocket
  try {
    ws = await connect()
  } catch (err) {
    pending = null
    throw err
  }

  // Barged in on before the socket was even up. Nothing was ever asked.
  if (cancelledWhileDialling) {
    pending = null
    return { text: '', tools: [] }
  }

  const id = `a${++askSeq}`
  const tools: string[] = []
  let text = ''

  return new Promise((resolve, reject) => {
    let done = false
    let timer = 0

    const cleanup = () => {
      done = true
      pending = null
      clearTimeout(timer)
      ws.removeEventListener('message', onMessage)
      ws.removeEventListener('close', onClose)
      ws.removeEventListener('error', onError)
    }

    const finish = (fallback = '') => {
      if (done) return
      cleanup()
      // Prefer the streamed text; fall back to the final result if this build
      // didn't emit deltas.
      resolve({ text: (text || fallback).trim(), tools })
    }

    const fail = (err: Error) => {
      if (done) return
      cleanup()
      reject(err)
    }

    const arm = () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        fail(new Error('The bridge went quiet — that turn was lost, sir.'))
      }, IDLE_TIMEOUT_MS)
    }

    const onMessage = (e: MessageEvent) => {
      // Any frame at all is proof of life, including ones this turn ignores.
      arm()

      let msg: Frame
      try {
        msg = JSON.parse(e.data as string)
      } catch {
        // A frame we can't read is not a reason to abandon the turn. It used
        // to be: the parse threw inside the listener, nothing settled the
        // promise, and App's `busy` flag stayed true for the life of the page.
        return
      }

      /**
       * Somebody else's answer.
       *
       * A superseded turn keeps streaming for a moment after it is abandoned,
       * and this listener is attached to the socket rather than to a turn — so
       * without this check the tail of the old answer is read as the beginning
       * of the new one. Measured before it existed: ask for ALPHA, barge in,
       * ask for BRAVO, and BRAVO's answer came back as "ALPHA".
       */
      if (msg.ask && msg.ask !== id) return

      try {
        switch (msg.type) {
          case 'text':
            text += msg.delta ?? ''
            handlers.onText(msg.delta ?? '')
            break

          case 'text_end':
            handlers.onTextEnd?.()
            break

          case 'tool':
            if (!msg.name) break
            tools.push(msg.name)
            handlers.onTool(prettyToolName(msg.name))
            break

          case 'done':
            finish(msg.text ?? '')
            break

          case 'error':
            fail(new Error(msg.message ?? 'The bridge reported an error.'))
            break
        }
      } catch (err) {
        fail(err instanceof Error ? err : new Error(String(err)))
      }
    }

    const onClose = () => {
      fail(new Error('The bridge disconnected mid-answer — that session is gone.'))
    }
    const onError = () => {
      fail(new Error('The connection to the bridge failed.'))
    }

    pending = { finish }
    ws.addEventListener('message', onMessage)
    ws.addEventListener('close', onClose)
    ws.addEventListener('error', onError)
    arm()

    try {
      ws.send(JSON.stringify({ type: 'ask', text: prompt, id }))
    } catch (err) {
      // The socket can go into CLOSING between connect() resolving and here.
      fail(err instanceof Error ? err : new Error(String(err)))
    }
  })
}

/**
 * Cut JARVIS off mid-answer.
 *
 * Tells the bridge to stop, then settles the in-flight turn here rather than
 * waiting for a 'done' that a barge-in may never produce. Whatever he had
 * already said is returned, so the caller's await always comes back and the
 * transcript keeps the half-sentence the user actually heard.
 */
export function cancel(): void {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'interrupt' }))
  }
  pending?.finish()
}

/** The older name for `cancel()`. */
export function interrupt(): void {
  cancel()
}

/** `mcp__higgsfield__generate_image` -> `higgsfield · generate image` */
function prettyToolName(raw: string): string {
  if (!raw.startsWith('mcp__')) return raw
  const [, server, ...rest] = raw.split('__')
  return `${server} · ${rest.join(' ').replace(/_/g, ' ')}`
}
