import { useEffect, useRef } from 'react'
import { Dashboard } from './dash/Dashboard'
import { useHub, hubActions, markPresent, TOUCH, type View } from './hub/client'
import { useStore } from './store'
import { useStation } from './station/stationStore'
import { startVoice, diag as voiceDiag, type Voice, type VoiceHandlers, type VoiceMode } from './lib/voice'
import { createSpeaker, cycleVoice, currentVoiceName, diag as ttsDiag, cloudVoiceRefusal, onCloudVoice, speakingNow, speakingSince } from './lib/tts'
import { startAnnouncer } from './hub/announce'
import { startProactive } from './hub/proactive'
import { startAttention, attentionBusy, attentionPulse } from './hub/attention'
import * as sfx from './lib/sfx'
import * as music from './lib/music'
import * as hands from './lib/hands'
import { setHandsEnabled } from './lib/handsControl'
import { listenForClap } from './lib/clap'
import { listenForName } from './lib/coldwake'
import * as camera from './lib/camera'
import * as kokoro from './lib/kokoro'
import { TTS_ENGINE } from './config'
import { forTool, attention } from './lib/fillers'
import {
  ask,
  warm,
  interrupt,
  watchServers,
  watchPanels,
  watchBlades,
  watchSurvey,
  watchCapture,
  watchUi,
  watchConnection,
  watchFeed,
  watchProactive,
  watchRemote,
  watchSync,
  connectedLabels,
  usingBridge,
  type Msg,
} from './lib/brain'
import { startAnalyser, micLevel, releaseMic } from './lib/audio'
import { recordTurn, type TurnTiming } from './lib/metrics'
import { createRemoteTurns, isTalking } from './lib/remote'
import { planSendNow } from './lib/sendnow'
import { isRepeat } from './lib/sendguard'
import { probeCapabilities } from './lib/capabilities'
import { watchOption } from './lib/optionmute'
import { hasStarted, keepAwake } from './lib/keepalive'
import { env } from './config'
import { setUpdateMode } from './lib/updatemode'
import { applyDeskRgbCommand } from './lib/deskrgb'
import { applyRoomLightCommand } from './lib/roomlight'

/**
 * The conversation.
 *
 * This used to be a sequential loop — greet, await a capture, await an answer,
 * repeat — with the microphone opened and closed around each step. That shape
 * cannot be interrupted: while it is awaiting the answer, nothing is listening,
 * so there is no way for the user to get a word in.
 *
 * It is an event machine now. The voice loop runs continuously and pushes
 * events at us; every one of them is legal in every phase. Saying anything at
 * all stops him talking, and whatever you say next becomes the new turn.
 */

/** How long to wait for someone to start speaking after he wakes. Generous:
 *  people say his name and *then* think about what they wanted. */
const AWAIT_SPEECH_MS = 28000

/** After an answer, how long the mic stays open for a follow-up before he
 *  drops back to standby. Long enough that you don't have to say the name
 *  again to continue a thought. */
const FOLLOW_UP_MS = 35000
/** Spoken when a turn fails, and the longest it is allowed to hold up listening again. */
const FAILED_TURN_LINE = 'That one failed, sir. Say it again.'
const FAILED_TURN_SPEAK_MS = 2500

/** crypto.randomUUID needs a secure context, which a LAN address over plain
 *  http is not. Not worth failing a whole turn over an id. */
const newId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `id${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`

/** The same mishearings voice.ts accepts for the wake word — otherwise a turn
 *  that woke him as "travis" gets that word sent on to the model as a question. */
const NAME = '(?:jarvis|jarvys|jervis|travis|jarviss|java\'s|jarv)'
/** A bare vocative — "Jarvis", "hey jarvis" — with nothing asked. */
const BARE_NAME = new RegExp(`^(?:hey|hi|ok|okay|yo)?\\s*${NAME}[\\s,.!?]*$`, 'i')
/** A leading vocative on a real command: "Jarvis, what's the weather". */
const LEADING_NAME = new RegExp(`^(?:hey|hi|ok|okay|yo)?\\s*${NAME}\\b[\\s,.:!?-]*`, 'i')

/** Spoken controls handled here, never sent to the model: they have to work
 *  instantly and mean exactly one thing. */
const STOP_TALKING =
  /^(?:ok(?:ay)?,?\s*)?(?:stop(?: talking)?|quiet|be quiet|shush|hush|enough|that'?s enough|shut up)[.!]*$/i
const STOP_LISTENING =
  /^(?:stop listening|mute(?: yourself)?|(?:turn )?(?:the )?mic(?:rophone)? off|go to sleep)[.!]*$/i
const CANCEL_REPLY = /^(?:cancel(?: that| it| the reply)?|never ?mind|forget (?:it|that))[.!]*$/i
/** Background work, never the conversation: "cancel that task", "stop the job". */
const CANCEL_TASK = /^(?:cancel|stop|kill) (?:that|the|this|my) (?:task|job|build|render|background (?:task|job))[.!]*$/i
/** Opening words that mean "this belongs to what I just said". */
const JOINS = /^(?:and|also|plus|or|but|then|actually|wait|sorry|no,|i mean)\b/i

/** A turn started by hand stays open this long before giving up. */
const MANUAL_LISTEN_MS = 120000
/** Seconds of a finished answer with nothing playing before the speaking phase is ended. */
const GATE_STUCK_TICKS = 8

/** Set once he has been up in this tab, so a reload brings him straight back. */
const RESUME_KEY = 'jarvis.resume'
/** Set just before the dev server reloads the page by itself, so that reload is not mistaken for a refresh by hand. */
const AUTO_RELOAD_KEY = 'jarvis.autoReload'
/** After a double clap or snap wakes him muted, his name opens the microphone for this long. */
const CLAP_NAME_MS = 20000

if (import.meta.hot) {
  import.meta.hot.on('vite:beforeFullReload', () => {
    try {
      sessionStorage.setItem(AUTO_RELOAD_KEY, '1')
    } catch {
      /* private mode: that reload counts as a refresh */
    }
  })
}

/**
 * He comes up muted. Only a first load or a refresh by hand opens the
 * microphone on its own; a reload the dev server did, a restored tab or a
 * back-navigation stays muted, as do reconnects and restarts of the voice loop.
 */
function loadOpensMic(): boolean {
  let resumed = false
  let auto = false
  try {
    resumed = sessionStorage.getItem(RESUME_KEY) === '1'
    auto = sessionStorage.getItem(AUTO_RELOAD_KEY) === '1'
    sessionStorage.removeItem(AUTO_RELOAD_KEY)
  } catch {
    /* no storage: treat as a first load */
  }
  if (auto) return false
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  return !resumed || nav?.type === 'reload'
}

/** The longest start-up waits on the microphone before carrying on without it. */
const MIC_WAIT_MS = 10000

/** Whether `p` settles within `ms`. It carries on either way; this only stops the wait. */
const within = (p: Promise<unknown>, ms: number) =>
  Promise.race([
    p.then(
      () => true,
      () => true,
    ),
    new Promise<boolean>((r) => setTimeout(() => r(false), ms)),
  ])

export default function App() {
  const store = useStore
  const phase = useStore((s) => s.phase)
  const wispr = useStore((s) => s.wispr)
  const micArmed = useStore((s) => s.micArmed)
  const clapAt = useStore((s) => s.clapAt)
  const intro = useStation((s) => s.intro)
  /** Whether this page load opens the microphone (decided once, on the first look). */
  const loadMic = useRef<boolean | null>(null)
  /** How he was woken, when that decides the microphone: his name opens it, a double clap leaves it muted. */
  const wakeMic = useRef<boolean | null>(null)
  const history = useRef<Msg[]>([])
  const speaker = useRef<ReturnType<typeof createSpeaker> | null>(null)
  /** The start-up hello has been said (or deliberately skipped) on this page. */
  const greeted = useRef(false)
  const announcer = useRef<(() => void) | null>(null)
  const proactive = useRef(false)
  const chimer = useRef<(() => void) | null>(null)
  const voice = useRef<Voice | null>(null)
  /** Bumped on every mute/unmute, so a slow start-up can tell it has been overtaken. */
  const micEpoch = useRef(0)

  /**
   * Monotonic turn counter. Every await in a turn checks it on the way out:
   * if it has moved, that turn was superseded by a barge-in and must not touch
   * the phase, the speaker, or the busy state on its way to the floor.
   */
  const turn = useRef(0)
  /** The request in flight, so a continuation can be joined to it. */
  const inflight = useRef<{ text: string; spokeAt: number; tools: boolean; answered: boolean } | null>(null)
  /** Turns Markus started on this page and still waiting on the bridge, whether or not they were stood down. */
  const asking = useRef(0)
  /** A request abandoned while it was being prepared, waiting for the rest of
   *  the thought. `joinOnly`: only join if the new words say they belong. */
  const carry = useRef<{ text: string; at: number; joinOnly: boolean } | null>(null)
  const handlers = useRef<VoiceHandlers | null>(null)
  const booting = useRef(false)
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const voicePoll = useRef<ReturnType<typeof setInterval> | null>(null)
  const gatePoll = useRef<ReturnType<typeof setInterval> | null>(null)
  /** Push-to-talk is closing a turn: the last words are being transcribed. */
  const finishing = useRef(false)
  /** Something typed while he was still talking. He finishes first. */
  const typedNext = useRef<string | null>(null)
  const lastSendNow = useRef<{ text: string; at: number } | null>(null)
  /** The turn in flight was typed. Noise the mic picks up while he answers it —
   *  his own voice, a fan, the keyboard you just typed on — is not you cutting
   *  in, and used to cancel the answer, so typed questions often got none. */
  const typedTurn = useRef(false)

  // -- helpers --------------------------------------------------------------

  const clearIdle = () => {
    if (idleTimer.current) clearTimeout(idleTimer.current)
    idleTimer.current = null
  }

  const silence = () => {
    speaker.current?.cancel()
    speaker.current = null
  }

  /** One voice at a time: a new speaker stops whichever one still held the line, so a greeting that was
   *  slow to generate can never surface after the answer that replaced it. */
  const takeVoice = (next: NonNullable<typeof speaker.current>) => {
    if (speaker.current && speaker.current !== next) speaker.current.cancel()
    speaker.current = next
  }

  /** Sound is coming out now, or he is in the middle of an answer. Only his
   *  name, the Stop button and Escape may cut this off; keys and noise never. */
  const talking = isTalking

  /** Send what was typed while he was talking, now that he has stopped. */
  const sendTyped = () => {
    const next = typedNext.current
    typedNext.current = null
    if (!next) return false
    void respond(next, 'typed')
    return true
  }

  const goDormant = () => {
    clearIdle()
    silence()
    turn.current++
    const s = store.getState()
    s.setCaption('')
    s.setActiveTool(null)
    music.working(false)
    music.duck(false)
    sfx.duck(false)
    s.setPhase('dormant')
  }

  /** Open the mic and wait. `window` is how long before he gives up. */
  const listen = (window: number) => {
    clearIdle()
    const s = store.getState()
    s.setCaption('')
    s.setPhase('listening')
    sfx.play('listen')
    // Push-to-talk that runs out of time sends what it has rather than
    // throwing away a long dictation because the second press was forgotten.
    idleTimer.current = setTimeout(
      () => (s.talkMode === 'auto' ? goDormant() : void finishSpeaking()),
      window,
    )
  }

  /**
   * After a spoken control ("stop", "cancel that task"). Auto keeps the mic
   * open for the next sentence; push-to-talk waits for the next press, and
   * does not cut off what he is saying about it.
   */
  const standBy = () => {
    if (store.getState().talkMode === 'auto') {
      listen(FOLLOW_UP_MS)
      return
    }
    clearIdle()
    store.getState().setCaption('')
    store.getState().setPhase('dormant')
  }

  // -- one turn -------------------------------------------------------------

  const respond = async (said: string, source: 'voice' | 'typed' = 'voice'): Promise<void> => {
    markPresent()
    const mine = ++turn.current
    const stale = () => mine !== turn.current
    const now = Date.now()
    const timing: TurnTiming = {
      id: newId(),
      at: now,
      speechEnd:
        source === 'voice' && now - voiceDiag.lastSpeechAt < 30000 ? voiceDiag.lastSpeechAt : 0,
      endpoint: now,
      firstText: 0,
      firstSound: 0,
      done: 0,
      source,
    }
    const job = { text: said, spokeAt: 0, tools: false, answered: false }
    inflight.current = job
    typedTurn.current = source === 'typed'

    clearIdle()
    const s = store.getState()
    // Last turn's panels and blades go now, before the new answer starts
    // putting its own up. Anything the model marked sticky survives.
    s.clearPanels()
    s.clearBlades()
    s.setCaption('')
    s.pushTurn({ id: newId(), role: 'user', text: said })
    s.setPhase('thinking')

    const spk = createSpeaker()
    takeVoice(spk)
    sfx.duck(true)
    music.duck(true)

    const turnId = newId()
    let started = false
    let filled = false

    asking.current++
    try {
      const { text } = await ask(said, history.current, {
        onText: (delta) => {
          // The transcript shows the whole reply even if he was stood down
          // mid-turn (a long tool turn easily is); only voice and phase stop.
          if (!started) {
            started = true
            if (!stale()) {
              timing.firstText = Date.now()
              job.spokeAt = timing.firstText
              store.getState().setPhase('speaking')
              // The answer arriving is what ends the tool phase — a timer would
              // clear the readout while a slow tool was still running.
              store.getState().setActiveTool(null)
              music.working(false)
            }
            store.getState().pushTurn({ id: turnId, role: 'jarvis', text: '' })
          }
          store.getState().appendToTurn(turnId, delta)
          if (!stale()) spk.push(delta)
        },
        onTextEnd: () => {
          if (stale()) return
          spk.flush()
        },
        onTool: (name) => {
          if (stale()) return
          job.tools = true
          // Only claim the tooling phase while he has nothing to say yet.
          // Setting it unconditionally pinned the machine in 'tooling' for the
          // rest of any answer that called a tool after it started talking,
          // which also broke the reactor's lip-sync for the remainder.
          if (!started) store.getState().setPhase('tooling')
          store.getState().setActiveTool(name)
          sfx.play('tool')
          music.working(true)
          // Say something the moment work starts — a tool can take ten seconds
          // and silence that long reads as a crash. Once per turn only; a
          // chain of five tools shouldn't produce five apologies.
          if (!filled && !started) {
            filled = true
            spk.say(forTool(name))
          }
        },
      })
      job.answered = true

      // A reply that came back whole, with nothing streamed, still goes in the transcript.
      if (!started && text) store.getState().pushTurn({ id: turnId, role: 'jarvis', text })

      if (stale()) return

      // The bridge keeps conversation state in its own session, so history is
      // only threaded through on the direct path.
      if (!usingBridge) {
        history.current.push({ role: 'user', content: said })
        history.current.push({ role: 'assistant', content: text || '…' })
        if (history.current.length > 16) {
          history.current = history.current.slice(-16)
        }
      }

      await spk.end()
      if (stale()) return
      timing.firstSound = spk.firstSound()
      timing.done = Date.now()
      recordTurn(timing)
      sfx.play('done')
    } catch (err) {
      if (stale()) return
      console.error(err)
      sfx.play('error')
      store
        .getState()
        .setError(err instanceof Error ? err.message : 'Something went wrong.')
      // Say it, then fall through to listening: a failed turn that goes quiet
      // for the whole follow-up window reads as a crash.
      spk.cancel()
      const apology = createSpeaker()
      takeVoice(apology)
      apology.say(FAILED_TURN_LINE)
      await Promise.race([apology.end(), new Promise((r) => setTimeout(r, FAILED_TURN_SPEAK_MS))])
      apology.cancel()
    } finally {
      asking.current--
      if (!stale()) {
        inflight.current = null
        speaker.current = null
        sfx.duck(false)
        music.duck(false)
        store.getState().setActiveTool(null)
        music.working(false)
        // A turn has just finished: the moment to find out the mic session
        // died during it, not five turns later.
        voice.current?.refresh()
        // Stay open. Having to say his name again to add one more sentence is
        // the difference between a conversation and a vending machine. Turns
        // started by hand end by hand, so those go back to standby.
        if (!sendTyped()) {
          if (store.getState().talkMode === 'auto' && store.getState().micArmed) listen(FOLLOW_UP_MS)
          else goDormant()
        }
      }
    }
  }

  // -- voice events ---------------------------------------------------------

  /**
   * What the voice loop should do with what it hears, derived from phase.
   *
   * Hold and tap are push-to-talk: the mic counts between the presses and at
   * no other time. Not while he talks, so he can never hear himself and answer
   * it — and not while he works, so nothing overheard can cancel a job half
   * done. Space is how you cut in — and so is simply talking while he speaks.
   * Option held closes the mic altogether (Wispr Flow's dictation key).
   */
  const mode = (): VoiceMode => {
    const st = store.getState()
    if (!st.micArmed) return 'deaf'
    const manual = st.talkMode !== 'auto'
    switch (st.phase) {
      case 'offline':
      case 'boot':
        return 'deaf'
      case 'dormant':
        return manual ? 'deaf' : 'wake'
      case 'waking':
      case 'listening':
        return manual ? 'dictate' : 'command'
      case 'speaking':
        // Speaking over him cuts him off — except on a typed question, where
        // mic noise is not you cutting in (Space, Escape or Cancel still stop him).
        return typedTurn.current ? 'deaf' : 'guard'
      default:
        // thinking, tooling, speaking. A typed question is answered without
        // listening for barge-in; Space, Escape or Cancel still stop him.
        return manual || typedTurn.current ? 'deaf' : 'guard'
    }
  }

  const onWake = (trailing: string) => {
    const phase = store.getState().phase
    if (phase === 'offline' || phase === 'boot' || !store.getState().micArmed) return

    store.getState().setError(null)
    sfx.play('wake')

    // "Jarvis, what's happening in AI this week" in one breath. Waiting for a
    // greeting he didn't need is the most common way an assistant wastes time.
    if (trailing) {
      void respond(trailing)
      return
    }

    store.getState().setPhase('waking')

    // Answer to his name. Deliberately NOT awaited any more: the microphone is
    // already open and the echo filter knows his voice, so the user can talk
    // straight over the greeting instead of waiting it out.
    const greeting = createSpeaker()
    takeVoice(greeting)
    greeting.say(attention())
    void greeting.end()

    listen(AWAIT_SPEECH_MS)
  }

  /**
   * Someone started talking. This is the whole point of the rewrite: he stops,
   * immediately, whatever he was doing.
   */
  const onSpeechStart = () => {
    clearIdle()
    const phase = store.getState().phase
    if (phase === 'dormant') silence() // an announcement; nothing else is under way
    if (phase === 'offline' || phase === 'boot' || phase === 'dormant' || !store.getState().micArmed) return

    const wasBusy =
      phase === 'thinking' || phase === 'tooling' || phase === 'speaking'

    // Talking again before he has done anything usually means the thought was
    // not finished. Keep the request so the rest can be joined to it. Never
    // once a tool has run: that request has already acted.
    const job = inflight.current
    if (wasBusy && job && !job.tools) {
      if (phase === 'thinking') {
        carry.current = { text: job.text, at: Date.now(), joinOnly: false }
      } else if (phase === 'speaking' && job.spokeAt && Date.now() - job.spokeAt < 3000) {
        carry.current = { text: job.text, at: Date.now(), joinOnly: true }
      }
    }

    silence()
    typedNext.current = null
    if (wasBusy) {
      // Abandon the answer in flight. The turn counter moves in respond()'s
      // replacement; bumping it here covers the case where nothing replaces it.
      turn.current++
      interrupt()
      store.getState().setActiveTool(null)
      music.working(false)
      sfx.duck(false)
      music.duck(false)
    }
    store.getState().setPhase('listening')
    // Heard over him, and it may not have been Markus at all: don't sit in
    // listening for ever if no turn follows.
    idleTimer.current = setTimeout(
      () => (store.getState().talkMode === 'auto' ? goDormant() : void finishSpeaking()),
      AWAIT_SPEECH_MS,
    )
  }

  const onUtterance = (text: string) => {
    const phase = store.getState().phase
    if (phase === 'offline' || phase === 'boot' || phase === 'dormant' || !store.getState().micArmed) return

    // People keep using his name as a vocative once they're already talking to
    // him. Strip it rather than sending "jarvis" to the model as a question.
    // In push-to-talk the press already said you were talking to him; a bare
    // name is nothing asked, and finishSpeaking says so.
    const manual = store.getState().talkMode !== 'auto'
    if (BARE_NAME.test(text)) {
      if (!manual) listen(AWAIT_SPEECH_MS)
      return
    }
    let said = text.replace(LEADING_NAME, '').trim()
    if (!said) {
      if (!manual) listen(AWAIT_SPEECH_MS)
      return
    }

    if (STOP_TALKING.test(said)) {
      carry.current = null
      silence()
      standBy()
      return
    }
    if (STOP_LISTENING.test(said)) {
      carry.current = null
      void setMicArmed(false)
      return
    }
    if (CANCEL_TASK.test(said)) {
      carry.current = null
      cancelLatestJob()
      return
    }
    if (CANCEL_REPLY.test(said)) {
      cancelReply()
      return
    }

    const c = carry.current
    carry.current = null
    if (c && Date.now() - c.at < 15000 && (!c.joinOnly || JOINS.test(said))) {
      said = `${c.text} ${said}`
    }

    void respond(said)
  }

  // -- controls the interface calls -----------------------------------------

  const busy = () => {
    const p = store.getState().phase
    return p === 'thinking' || p === 'tooling' || p === 'speaking'
  }

  /** Abandon the reply in flight, in the bridge as well as on the speaker. */
  const abandonReply = () => {
    silence()
    if (!busy()) return
    turn.current++
    interrupt()
    store.getState().setActiveTool(null)
    music.working(false)
    sfx.duck(false)
    music.duck(false)
  }

  /** Quiet now; the answer keeps arriving as text and nothing else stops. */
  const stopTalking = () => silence()

  const cancelReply = () => {
    carry.current = null
    abandonReply()
    if (sendTyped()) return
    if (store.getState().talkMode === 'auto') listen(FOLLOW_UP_MS)
    else goDormant()
  }

  /**
   * That's the whole thought — send it.
   *
   * In push-to-talk this is the second press. He goes to thinking at once, so
   * the press visibly lands, while the voice loop finishes transcribing the
   * last words; if nothing at all was heard he says so and stands down rather
   * than sitting on "thinking" for ever.
   */
  const finishSpeaking = async () => {
    const st = store.getState()
    if (st.talkMode === 'auto') {
      await voice.current?.finish()
      return
    }
    if (finishing.current) return
    if (st.phase !== 'listening' && st.phase !== 'waking') return
    finishing.current = true
    clearIdle()
    const before = turn.current
    st.setPhase('thinking')
    try {
      await voice.current?.finish()
    } finally {
      finishing.current = false
    }
    // Nothing became a turn: nothing was heard, or it was only his name.
    if (turn.current === before && store.getState().phase === 'thinking') {
      goDormant()
      store.getState().setError('I didn’t catch anything — press Space and try again.')
    }
  }

  /** The newest background job JARVIS is running, cancelled for real: it
   *  reads "cancellation requested" until the job has actually stopped. */
  const cancelLatestJob = () => {
    const jobs = Object.values(useHub.getState().state?.jobs ?? {})
    const job = jobs.filter((j) => j.source === 'jarvis' && j.state === 'running').sort((a, b) => b.updatedAt - a.updatedAt)[0]
    const spk = createSpeaker()
    takeVoice(spk)
    if (!job) spk.say('There is no background job of mine running, sir.')
    else {
      spk.say(`Cancelling ${job.title}.`)
      void hubActions.cancelJob(job.id).catch((err: Error) => store.getState().setError(err.message))
    }
    void spk.end()
    standBy()
  }

  const startTalking = () => {
    const st = store.getState()
    if (st.phase === 'offline' || st.phase === 'boot') return
    if (finishing.current || st.wispr) return
    if (!st.micArmed) void setMicArmed(true)
    st.setError(null)
    if (busy()) onSpeechStart()
    // Whatever he was saying — an answer, an announcement — stops: you have
    // the floor, and the mic should hear you, not him.
    silence()
    carry.current = null
    listen(st.talkMode === 'auto' ? AWAIT_SPEECH_MS : MANUAL_LISTEN_MS)
  }

  /** Off really means off: the stream is closed and the mic light goes out. */
  const setMicArmed = async (on: boolean) => {
    const st = store.getState()
    // Wispr Flow mode keeps the mic off until Wispr Flow is turned off.
    if (on && st.wispr) return
    if (on === st.micArmed) return
    const epoch = ++micEpoch.current
    if (!on) {
      // Flag first: anything the recogniser still delivers sees a deaf mic.
      st.setMicArmedFlag(false)
      voice.current?.stop()
      voice.current = null
      releaseMic()
      carry.current = null
      finishing.current = false
      st.setCaption('')
      if (st.phase === 'listening' || st.phase === 'waking') goDormant()
      return
    }
    st.setMicArmedFlag(true)
    // Still powering up: the boot sequence opens the microphone itself when it gets there.
    if (!handlers.current) return
    try {
      await startAnalyser()
    } catch {
      /* the reactor just won't pulse with your voice */
    }
    const v = await startVoice(handlers.current)
    // Muted again (or muted and unmuted) while the mic was opening: don't
    // leave a recogniser running, or two of them.
    if (!store.getState().micArmed || epoch !== micEpoch.current) {
      v.stop()
      releaseMic()
      return
    }
    voice.current = v
  }

  /** The mic closes and recognition stops, as for a mute, but nothing else is
   *  touched: the phase, a turn being prepared and the text box stay as they are. */
  const pauseMic = () => {
    micEpoch.current++
    const st = store.getState()
    st.setMicArmedFlag(false)
    voice.current?.stop()
    voice.current = null
    releaseMic()
  }

  const sendText = (text: string) => {
    const said = text.trim()
    if (!said) return
    carry.current = null
    // Typing never cuts him off: he finishes his sentence, then this goes.
    if (talking()) {
      typedNext.current = said
      return
    }
    abandonReply()
    void respond(said, 'typed')
  }

  /** Cut his voice (this page's audio only) and send the message. While the answer is still arriving it goes the moment that ends, so the agent is never stopped. */
  const sendNow = (text: string) => {
    const open = inflight.current ? !inflight.current.answered : talking()
    const plan = planSendNow(text, typedNext.current, open)
    if (!plan) return
    const now = Date.now()
    if (isRepeat(text, lastSendNow.current, now)) return
    lastSendNow.current = { text, at: now }
    carry.current = null
    silence()
    if (!plan.now) {
      typedNext.current = plan.text
      return
    }
    typedNext.current = null
    void respond(plan.text, 'typed')
  }

  const onPartial = (text: string) => {
    if (!store.getState().micArmed) return
    store.getState().setCaption(text)
  }

  const onVoiceError = (message: string) => {
    store.getState().setError(message)
  }

  /** Dropped input or a mic restart, shown in the HUD. Clears only its own
   *  message, never an unrelated error that has landed since. */
  const voiceWarning = useRef<string | null>(null)
  const onVoiceWarn = (message: string | null) => {
    const st = store.getState()
    if (message) {
      voiceWarning.current = message
      st.setError(message)
    } else if (voiceWarning.current && st.error === voiceWarning.current) {
      st.setError(null)
      voiceWarning.current = null
    } else {
      voiceWarning.current = null
    }
  }

  // His voice falling back to the system voice, or coming back, is always
  // shown: the label names the voice in use and a notice says why it changed.
  useEffect(
    () =>
      onCloudVoice((down) => {
        const st = store.getState()
        st.setVoice(currentVoiceName())
        if (down) {
          voiceWarning.current = cloudVoiceRefusal() || 'ElevenLabs voice unreachable — speaking with the system voice until it is back.'
          st.setError(voiceWarning.current)
        } else {
          onVoiceWarn(null)
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  // -- power on -------------------------------------------------------------

  /** Waits between automatic power-up retries; the last one repeats, so it never gives up. */
  const BOOT_RETRY_MS = [1000, 2000, 4000, 8000]
  const bootRetry = useRef<{ fails: number; timer: ReturnType<typeof setTimeout> | null; off: (() => void) | null; message: string | null }>({
    fails: 0,
    timer: null,
    off: null,
    message: null,
  })
  const cancelBootRetry = () => {
    const r = bootRetry.current
    if (r.timer) clearTimeout(r.timer)
    r.off?.()
    r.timer = null
    r.off = null
  }
  /** A failed power-up tries again by itself; the first tap or key, or the network coming back, tries at once. */
  const retryPowerOn = () => {
    cancelBootRetry()
    const r = bootRetry.current
    const now = () => {
      cancelBootRetry()
      void powerOn()
    }
    r.timer = setTimeout(now, BOOT_RETRY_MS[Math.min(r.fails++, BOOT_RETRY_MS.length - 1)])
    window.addEventListener('pointerdown', now, true)
    window.addEventListener('keydown', now, true)
    window.addEventListener('online', now)
    r.off = () => {
      window.removeEventListener('pointerdown', now, true)
      window.removeEventListener('keydown', now, true)
      window.removeEventListener('online', now)
    }
  }

  const powerOn = async () => {
    // The ignition button and the space bar can both land here, and the phase
    // only moves after the first await — so without this a double press boots
    // twice, arming two voice loops and two download polls.
    if (booting.current) return
    booting.current = true
    cancelBootRetry()

    try {
      await ignite()
      const r = bootRetry.current
      r.fails = 0
      if (r.message && store.getState().error === r.message) store.getState().setError(null)
      r.message = null
    } catch (err) {
      // The guard must not outlive a failed boot. Audio unlock can be refused,
      // the microphone prompt dismissed, the bridge unreachable at the wrong
      // moment — and with the flag still latched the ignition button was dead
      // for the rest of the page, recoverable only by reloading. Reset it, put
      // the button back, and try again by itself: offline is never a resting place.
      booting.current = false
      console.error('[jarvis] power-up failed:', err)
      store.getState().setPhase('offline')
      store.getState().setBootStage('idle')
      const why = err instanceof Error ? err.message : 'something went wrong'
      bootRetry.current.message = `Power-up failed: ${why} — retrying. Click anywhere or press a key to retry now.`
      store.getState().setError(bootRetry.current.message)
      retryPowerOn()
    }
  }

  const ignite = async () => {
    const s = store.getState()

    // Must happen inside the click handler — browsers won't start an
    // AudioContext or speech synthesis without a user gesture.
    s.setBootStage('audio')
    await sfx.unlockAudio()
    // No start-up music or sound: he comes up quietly and greets you instead.
    // music.enable() is what lets any track play, so leaving it out keeps the
    // boot swell, the ambient bed and the working music all silent.

    // Started by voice or on its own (no key press or click), Chrome may hold
    // his voice until the first one. Say so, and release it on that input.
    if (!sfx.soundAllowed()) {
      s.setSoundLocked(true)
      const release = () => {
        void sfx.unlockAudio().then(() => {
          if (!sfx.soundAllowed()) return
          window.removeEventListener('pointerdown', release, true)
          window.removeEventListener('keydown', release, true)
          store.getState().setSoundLocked(false)
        })
      }
      window.addEventListener('pointerdown', release, true)
      window.addEventListener('keydown', release, true)
    }

    s.setPhase('boot')
    s.setBootStage('bridge')

    watchServers((servers) => store.getState().setConnected(servers))
    watchPanels((panel) => store.getState().pushPanel(panel))
    watchBlades((blade) => store.getState().pushBlade(blade))
    watchSurvey(
      (id, questions) => store.getState().pushSurvey({ id, questions }),
      (id) => store.getState().dropSurvey(id),
    )

    // The same conversation on another device: shown here as it happens, never
    // spoken here — the device that heard the question is the one that answers.
    watchRemote(
      createRemoteTurns({
        takeOver: () => {
          clearIdle()
          silence()
          return ++turn.current
        },
        turn: () => turn.current,
        settled: () => {
          if (!sendTyped()) goDormant()
        },
      }),
    )
    // Telegram, a finished job: straight into the chat as a line. It never takes a turn, so it
    // leaves his speech, the phase and the microphone alone.
    watchFeed((epoch, item) =>
      store.getState().pushTurn({ id: `feed-${epoch}-${item.seq}`, role: item.role, text: item.text, source: item.source }),
    )
    // Opened in the middle of a conversation: catch up on it, once, if this
    // page has nothing of its own on screen yet.
    watchSync((c) => {
      const st = store.getState()
      if (st.turns.length > 0) return
      for (const t of c.turns) st.pushTurn({ id: newId(), role: t.role, text: t.text })
      for (const p of c.panels) st.pushPanel(p)
      for (const b of c.blades) st.pushBlade(b)
    })

    /**
     * JARVIS asking to see something.
     *
     * Announced on screen for as long as it takes, with whatever he said he was
     * looking for. The camera's own light is on too, but a hardware light that
     * appears with no explanation is exactly the thing that makes people
     * distrust an assistant — so the interface says it before they have to ask.
     */
    watchCapture(async (req) => {
      const note =
        req.mode === 'watch'
          ? req.when === 'past'
            ? req.reason || 'reviewing the last few seconds'
            : `${req.reason || 'watching'} · ${req.seconds}s`
          : req.reason || 'taking a look'
      store.getState().setLooking(note)

      // The past is only available if something has been remembering it, and
      // that only happens while the camera is on screen. Answering plainly
      // beats opening the camera and recording the next few seconds instead,
      // which is a different question from the one that was asked.
      if (req.mode === 'watch' && req.when === 'past' && camera.bufferedSeconds() < 1) {
        store.getState().setLooking(null)
        return {
          error:
            'There is no recent footage — the camera has to be open on screen ' +
            'for me to remember what just happened. Ask me to open the camera, ' +
            'and I can watch from then on.',
        }
      }

      // Held for the whole capture. Without this the stream can be torn down by
      // whoever else was using it half way through a six-second watch.
      let held = false
      try {
        await camera.holdCamera()
        held = true
        if (req.mode === 'look') return camera.grabFrame()
        if (req.when === 'past') {
          const grid = camera.recentGrid(req.seconds, 9)
          return grid ?? { error: 'There is not enough recent footage to review.' }
        }
        return await camera.watchAhead(req.seconds, 9)
      } catch (err) {
        return {
          error:
            (err as DOMException)?.name === 'NotAllowedError'
              ? 'The camera is not permitted, so I cannot see anything.'
              : `The camera could not be read: ${(err as Error)?.message ?? err}`,
        }
      } finally {
        if (held) camera.releaseCamera()
        store.getState().setLooking(null)
      }
    })

    // The interface is JARVIS's to drive. These arrive out of band, pushed
    // mid-turn the way panels are, so a command can retint the reactor or put
    // something into orbit while he is still speaking the sentence about it.
    watchUi((op, args) => {
      const s = store.getState()
      const a = (args ?? {}) as Record<string, never>
      switch (op) {
        case 'patch':
          s.applyUi(args)
          break
        case 'orbit':
          if (a.action === 'add') s.addOrbit(args)
          else if (a.action === 'remove') s.removeOrbit(String(a.id))
          else s.clearOrbits()
          break
        case 'effect':
          s.fireEffect(a.kind)
          break
        case 'reset':
          s.resetUi()
          break
        case 'dash': {
          // JARVIS moving the dashboard ("show me Turbo"): only inside a turn
          // Markus started here. A phone message or a finished job's report
          // never moves the view out from under him.
          if (!asking.current) break
          const d = (args ?? {}) as { view?: View; game?: string | null; immersive?: boolean }
          const prefs = useHub.getState().prefs
          useHub.getState().setPrefs({
            view: d.view ?? prefs.view,
            selectedGame: d.game ?? prefs.selectedGame,
            immersive: Boolean(d.immersive),
          })
          break
        }
        case 'screen':
          s.clearScreen(a.what ?? 'all')
          break
        case 'hands':
          void setHandsEnabled(Boolean((args as { enabled?: boolean })?.enabled))
          break
        case 'updatemode':
          setUpdateMode(Boolean(a.enabled))
          break
        case 'focusmode':
          useStation.getState().setFocus(Boolean(a.enabled))
          break
        case 'deskrgb':
          applyDeskRgbCommand(a)
          break
        case 'roomlight':
          applyRoomLightCommand(a)
          break
        default:
          console.warn('[jarvis] unknown ui op:', op, args)
      }
    })
    // In bridge mode the conversation lives in the agent session, which is tied
    // to the socket — so a drop silently wipes his memory while the transcript
    // on screen still shows it. Better to say so than to let him quietly forget.
    watchConnection((state) => {
      if (state === 'lost') {
        store.getState().setError('Bridge connection lost — reconnecting.')
      } else if (state === 'reconnected') {
        store
          .getState()
          .setError('Bridge reconnected. The previous conversation was not kept.')
      } else if (state === 'open') {
        const e = store.getState().error
        if (e?.startsWith('Cannot reach the bridge') || e?.startsWith('Bridge not responding')) store.getState().setError(null)
      } else if (state === 'rejoined') {
        store.getState().setError('Bridge reconnected. The conversation carried on while you were away.')
      }
    })
    const warming = warm().catch((err: Error) => s.setError(err.message))

    if (!usingBridge && !env.anthropicKey) {
      s.setError(
        'No Anthropic API key — copy .env.example to .env.local and set VITE_ANTHROPIC_API_KEY.',
      )
    }

    // Pull the neural voice down during the boot sequence so the first
    // "Hey Jarvis" isn't waiting on an 86MB download. Deliberately not awaited
    // — if it's slow, JARVIS comes up on the system voice and swaps over the
    // moment the model is ready.
    if (TTS_ENGINE === 'kokoro') {
      void kokoro.load()
      voicePoll.current = setInterval(() => {
        const p = kokoro.loadProgress()
        if (kokoro.isReady() || kokoro.isUnavailable()) {
          store.getState().setBootNote('')
          if (voicePoll.current) clearInterval(voicePoll.current)
          voicePoll.current = null
        } else if (p > 0 && p < 1) {
          store.getState().setBootNote(`voice ${Math.round(p * 100)}%`)
        }
      }, 200)
    }

    await warming
    store.getState().setConnected(connectedLabels())
    store.getState().setVoice(currentVoiceName())

    // Typing works whatever the microphone does. These used to be registered
    // only once the voice loop had started — so where the microphone never
    // came up (an app's preview window, a permission prompt left unanswered)
    // the text box silently did nothing as well, for good.
    store.getState().setControls({
      stopTalking,
      cancelReply,
      finishSpeaking,
      startTalking,
      setMicArmed: (on) => void setMicArmed(on),
      sendText,
      sendNow,
    })

    store.getState().setBootStage('microphone')

    // He comes up muted unless this load or the way he was woken opens the
    // microphone; a muted start opens no stream at all. A retry of a failed
    // boot never changes what an earlier one (or Markus) already decided.
    loadMic.current ??= loadOpensMic()
    if (!store.getState().micArmed && !store.getState().wispr && (wakeMic.current ?? loadMic.current)) {
      store.getState().setMicArmedFlag(true)
    }

    // The analyser is what makes the reactor pulse with your voice. It needs a
    // getUserMedia stream; speech recognition does not, and gets its own. So a
    // failure here costs the animation and nothing else — saying "voice input
    // is unavailable" was both alarming and untrue. Capped: a microphone
    // request that is never answered used to hold the whole start-up.
    const openAnalyser = async () => {
      const ok = await Promise.race([
        startAnalyser().then(
          () => true,
          () => false,
        ),
        new Promise<boolean>((r) => setTimeout(() => r(false), MIC_WAIT_MS)),
      ])
      if (!ok) {
        console.warn(
          '[jarvis] no microphone stream — the reactor will not pulse with your ' +
            'voice. Speech recognition is unaffected.',
        )
      }
    }
    if (store.getState().micArmed) await openAnalyser()

    // Ask the bridge which speech engines exist before the loop starts, so the
    // first turn already uses ElevenLabs when a key is present and the browser
    // fallback when it is not — no flag, no reload.
    await probeCapabilities()
    store.getState().setBootStage('voice')

    // One voice loop, started once, running until the page closes.
    handlers.current = {
      mode,
      onWake,
      onSpeechStart,
      talking,
      onPartial,
      onUtterance,
      onError: onVoiceError,
      onWarn: onVoiceWarn,
    }
    // Muted by default: no voice loop until his name or the mic button opens it.
    // His name may have opened it while he powered up, hence the second look.
    // Capped: a microphone that never comes up no longer holds the start-up;
    // typing works regardless (the controls are registered above).
    if (store.getState().micArmed) {
      await openAnalyser()
      const starting = startVoice(handlers.current).then((v) => {
        if (store.getState().micArmed) voice.current = v
        else {
          v.stop()
          releaseMic()
        }
      })
      if (!(await within(starting, MIC_WAIT_MS))) {
        store
          .getState()
          .setError(
            'The microphone hasn’t started, so I can’t hear you yet — check for a permission prompt, or open JARVIS in Chrome at http://localhost:5173. Typing works.',
          )
      }
    }

    // The mic is gated to his name alone for as long as the phase says he is
    // talking. If his answer is whole and nothing is coming out of the speakers,
    // that phase has outlived the speech — end it rather than stay deaf.
    let quietTicks = 0
    gatePoll.current ??= setInterval(() => {
      const st = store.getState()
      const stuck =
        st.phase === 'speaking' && Boolean(inflight.current?.answered) && !speakingSince() && !finishing.current
      quietTicks = stuck ? quietTicks + 1 : 0
      if (quietTicks < GATE_STUCK_TICKS) return
      quietTicks = 0
      console.warn('[jarvis] voice: still "speaking" with nothing playing — releasing the mic.')
      silence()
    }, 1000)

    // Wispr Flow was switched on before he booted: the mic he just opened goes off again.
    if (store.getState().wispr && store.getState().micArmed) void setMicArmed(false)

    // Unless a typed question is already being answered.
    if (store.getState().phase === 'boot') store.getState().setPhase('dormant')
    store.getState().setBootStage('ready')
    try {
      sessionStorage.setItem(RESUME_KEY, '1')
    } catch {
      /* private mode: he just waits for the start screen after a reload */
    }
    keepAwake()

    // His only start-up: a greeting, in whichever voice is configured — held
    // until his voice is released if Chrome is still holding it, and, while
    // the opening plays, until the camera is in through the glass: a hello
    // out over the sea, before you're anywhere, is just odd.
    // Once per page, and only into silence: if anything has been said since the page opened (a typed or
    // phone question answered while the flight was still on), a hello now would land after the answer.
    const greet = () => {
      if (greeted.current || ttsDiag.spoken > 0 || speakingNow()) return
      greeted.current = true
      const greeting = createSpeaker()
      takeVoice(greeting)
      greeting.say('Hey sir.')
      void greeting.end()
    }
    const ready = () => {
      const st = useStation.getState()
      const { view, immersive } = useHub.getState().prefs
      const opening = view === 'station' && !immersive && !st.home
      return !store.getState().soundLocked && !opening
    }
    if (ready()) greet()
    else {
      const go = () => {
        if (!ready()) return
        offStore()
        offStation()
        if (store.getState().phase === 'dormant') greet()
      }
      const offStore = store.subscribe(go)
      const offStation = useStation.subscribe(go)
    }

    // The chime that says he needs you: waits out his sentences, even with the mic muted.
    chimer.current ??= startAttention({ speaking: () => store.getState().phase === 'speaking' || Boolean(speakingNow()) })

    // Important things, said out loud as they land — only while he's idle, and after the chime.
    const idle = () => store.getState().phase === 'dormant' && !store.getState().soundLocked && !speakingNow() && !attentionBusy()
    const say = (text: string) => {
      const line = createSpeaker()
      takeVoice(line)
      line.say(text)
      void line.end()
    }
    announcer.current ??= startAnnouncer({ idle, say })
    // The bridge speaks up first (finished, failed, stuck, needs you): it sends the line, this page says it if he is here.
    if (!proactive.current) {
      proactive.current = true
      watchProactive(startProactive({ idle, say, soundReady: () => !store.getState().soundLocked }))
    }
  }

  // -- clap to start --------------------------------------------------------

  /**
   * A clap brings him up, as an alternative to the button.
   *
   * Only while the ignition screen is showing, and torn down the moment he
   * boots — the microphone is about to belong to the voice loop, and two
   * analysers arguing over the same stream is how you get an assistant that
   * hears half of what you say.
   *
   * Deliberately silent about failure. If the microphone is refused, or has not
   * been granted yet, the button is still right there; announcing an error
   * about a feature nobody asked for would be worse than quietly doing without.
   *
   * Not on a phone: there the lock screen's tap is the way in (ui/PhoneLock.tsx).
   * Listening behind it would ask for the microphone the moment the app opens,
   * and Safari won't let him speak until there's been a tap anyway.
   */
  useEffect(() => {
    if (phase !== 'offline' || TOUCH || wispr) return
    const live: { stop: () => void }[] = []
    let gone = false
    const keep = (l: { stop: () => void }) => {
      if (gone) l.stop()
      else live.push(l)
    }
    // Two claps or snaps bring him up muted; "Hey Jarvis" right after opens the mic.
    void listenForClap(() => {
      if (gone) return
      wakeMic.current = false
      store.getState().markClapWake()
      void powerOn()
    }).then(keep)
    // ...and saying his name brings him up listening.
    void listenForName(() => {
      if (gone) return
      wakeMic.current = true
      void powerOn()
    }).then(keep)
    return () => {
      gone = true
      live.forEach((l) => l.stop())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, wispr])

  // -- "Hey Jarvis" to unmute -------------------------------------------------

  /**
   * Muted, he still hears his name, but only through the opening (intro) and
   * for a short while after a double clap or snap woke him. Nothing else
   * unmutes him by itself: not a reconnect, a restarted voice loop or a reload
   * of the page. The recogniser here is the browser's own and is gone before
   * the real voice loop starts.
   */
  useEffect(() => {
    if (micArmed || wispr || phase === 'offline') return
    const left = clapAt + CLAP_NAME_MS - Date.now()
    if (intro === 'done' && left <= 0) return
    let gone = false
    let gate: { stop: () => void } | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const close = () => {
      gone = true
      clearTimeout(timer)
      gate?.stop()
      gate = null
    }
    if (intro === 'done') timer = setTimeout(close, left)
    void listenForName(() => {
      if (gone) return
      close()
      void setMicArmed(true)
    }).then((g) => {
      if (gone) g.stop()
      else gate = g
    })
    return close
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [micArmed, wispr, phase, intro, clapAt])

  // -- autostart ------------------------------------------------------------

  /**
   * `?autostart` boots him without the button. Only useful in a browser started
   * with --autoplay-policy=no-user-gesture-required (bin/jarvis does this);
   * anywhere else he boots the same way a clap boots him, and may stay silent
   * until the page is clicked.
   */
  useEffect(() => {
    // A reload of a tab that was already running (a rebuild, a crash, a
    // refresh) comes straight back up; if the browser still wants a gesture
    // for sound, the one "press any key or click" hint covers it.
    loadMic.current ??= loadOpensMic()
    let resume = false
    try {
      resume = sessionStorage.getItem(RESUME_KEY) === '1'
    } catch {
      /* no storage */
    }
    // A phone that has been started once comes straight back too: its first tap, if sound needs one, retries the power-up.
    if (resume || (TOUCH && hasStarted()) || new URLSearchParams(window.location.search).has('autostart')) {
      void powerOn()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // -- level pump + keys ----------------------------------------------------

  useEffect(() => {
    let raf = 0

    const pump = () => {
      const st = store.getState()
      // While speaking, follow JARVIS's own output rather than the mic, so the
      // orb lip-syncs instead of reacting to room noise.
      const lvl =
        st.phase === 'speaking' && speaker.current
          ? speaker.current.level()
          : micLevel()
      st.setLevel(Math.max(lvl, attentionPulse()))
      raf = requestAnimationFrame(pump)
    }
    pump()

    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const tag = t?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return

      // V auditions the next British voice installed on this machine. Which
      // ones exist varies per Mac, so hearing them beats trusting a ranking.
      // Bare V only — ⌘V and ⌃V are paste, and swallowing those was rude.
      if (
        e.key === 'v' &&
        !talking() &&
        !e.repeat &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        e.preventDefault()
        const name = cycleVoice()
        store.getState().setVoice(name)
        silence()
        const demo = createSpeaker()
        takeVoice(demo)
        demo.say(`Voice set to ${name.replace(/\(.*?\)/g, '').trim()}. At your service, sir.`)
        void demo.end()
        return
      }

      // G puts the camera on and starts tracking hands. Off by default and
      // never implicit: a webcam that turns itself on because an interface
      // thought it might be useful is not a trade anyone agreed to.
      if (e.key === 'g' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        void setHandsEnabled()
        return
      }

      // T speaks a fixed line, bypassing the wake word, the recogniser and the
      // model entirely. When "I can't hear him" is the report, this is the one
      // keypress that separates a broken voice engine from a broken voice loop
      // — and it prints the verdict rather than making you infer it.
      if (e.key === 't' && !talking() && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        silence()
        const t = createSpeaker()
        takeVoice(t)
        t.say('Audio test. If you can hear this, speech output is working, sir.')
        void t.end().then(() => {
          const d = (window as unknown as Record<string, Record<string, unknown>>).__tts
          console.info('[jarvis] audio test →', d)
          if (d && d.started === 0 && d.rescued === 0) {
            store.getState().setError(
              `No sound produced. engine=${d.engine} voice=${d.voice} error=${d.lastError || 'none'}`,
            )
          }
        })
        return
      }

      // M releases or re-opens the microphone. Caps Lock sends 'M'.
      if (e.key.toLowerCase() === 'm' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        void setMicArmed(!store.getState().micArmed)
        return
      }

      // Enter: that's the whole thought, don't wait for the pause.
      if (e.key === 'Enter' && store.getState().phase === 'listening') {
        e.preventDefault()
        void finishSpeaking()
        return
      }

      // Escape stands the whole thing down — the one thing the old build had
      // no key for at all.
      if (e.key === 'Escape') {
        e.preventDefault()
        if (store.getState().phase !== 'offline') {
          goDormant()
          sendTyped()
        }
        return
      }

      // Space starts a turn without the wake word. Worth using while filming so
      // a missed wake word doesn't cost a take.
      if (e.code !== 'Space' || e.repeat) return
      e.preventDefault()
      // A key never cuts him off while he is talking; Escape and Stop do.
      if (talking()) return

      const phase = store.getState().phase
      const talkMode = store.getState().talkMode
      if (phase === 'offline') {
        void powerOn()
      } else if (phase === 'boot') {
        /* ignore — the boot sequence owns the phase until it finishes */
      } else if (talkMode === 'hold') {
        startTalking()
      } else if (talkMode === 'tap') {
        // Press to talk, press again to send. A press while he is thinking,
        // working or speaking cuts him off and starts listening to you.
        if (phase === 'listening' || phase === 'waking') void finishSpeaking()
        else startTalking()
      } else if (
        phase === 'thinking' ||
        phase === 'tooling' ||
        phase === 'speaking'
      ) {
        onSpeechStart()
        listen(AWAIT_SPEECH_MS)
      } else {
        onWake('')
      }
    }
    window.addEventListener('keydown', onKey)

    // Ctrl+M toggles the mic from anywhere, the message box included, without typing a character.
    // (Not Option: Option mutes him for Wispr Flow, and Option+M would type a µ. Not Command: ⌘M minimises the window.)
    const onMicChord = (e: KeyboardEvent) => {
      if (e.code !== 'KeyM' || !e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.isComposing) return
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat) return
      void setMicArmed(!store.getState().micArmed)
    }
    window.addEventListener('keydown', onMicChord, true)

    // Option is Wispr Flow's dictation key, pressed anywhere (typing boxes too):
    // while it is down he does not listen, and a moment after it comes up the
    // mic goes back as it was. The key is never consumed, so Wispr Flow still gets it.
    const stopOption = watchOption({
      active: () => store.getState().phase !== 'offline' && store.getState().phase !== 'boot',
      micOn: () => store.getState().micArmed,
      canResume: () => !store.getState().wispr,
      silence,
      pause: pauseMic,
      resume: () => void setMicArmed(true),
    })

    // Hold to talk: letting go of Space is the end of the thought.
    const onKeyUp = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.code !== 'Space' || store.getState().talkMode !== 'hold') return
      if (store.getState().phase === 'listening') void finishSpeaking()
    }
    window.addEventListener('keyup', onKeyUp)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keydown', onMicChord, true)
      stopOption()
      window.removeEventListener('keyup', onKeyUp)
      clearIdle()
      if (voicePoll.current) clearInterval(voicePoll.current)
      if (gatePoll.current) clearInterval(gatePoll.current)
      voice.current?.stop()
      speaker.current?.cancel()
      // The camera must not outlive the page that turned it on.
      hands.disableHands()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <Dashboard onStart={() => void powerOn()} />
}
