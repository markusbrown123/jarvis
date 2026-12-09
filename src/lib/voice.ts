import { BRIDGE_HTTP_URL } from '../config'
import { getMic, micLevel, releaseMic, startAnalyser } from './audio'
import { speakingNow } from './tts'
import { SILENCE_MS, startVad, type Vad, type VadHandlers } from './vad'
import { caps, sttRefused } from './capabilities'

/**
 * The voice loop.
 *
 * One recogniser, running for the life of the page. It is never torn down for
 * a turn, and that single fact is most of what separates this from a kiosk:
 * the microphone is still open while JARVIS is talking, so you can cut him off
 * the way you would cut off a person.
 *
 * The obvious design — one recogniser hunting for the wake word, a second one
 * capturing the command, stopping the first to start the second because the
 * browser only hands out one at a time — is what this replaces. It works, but
 * nothing is listening during an answer, so barge-in is impossible, and every
 * restart leaves a quarter-second of deafness that eats whole wake words.
 *
 * Keeping the mic open costs one thing: JARVIS hears himself through the
 * speakers. That is handled here in text rather than in acoustics — see
 * `isEcho` — because the browser gives SpeechRecognition its own capture and
 * won't let us put a canceller in front of it.
 */

export type VoiceMode =
  /** Powered down. Only his name matters. */
  | 'wake'
  /** He is expecting you to speak. Everything is a command, and a pause long
   *  enough ends it. */
  | 'command'
  /** Push-to-talk. Everything is a command, and nothing ends it but the key
   *  (finish). Pauses, however long, are part of the thought. */
  | 'dictate'
  /** He is thinking or talking. Anything you say is an interruption. */
  | 'guard'
  /** Something is playing that must not be transcribed at all. */
  | 'deaf'

export type VoiceHandlers = {
  /** Read fresh on every result, so the app never has to re-subscribe. */
  mode: () => VoiceMode
  /** Fired on his name, from a partial — waiting for endpointing feels slow.
   *  `trailing` is whatever followed it, so "Jarvis, what's the weather" is
   *  one breath rather than two turns. */
  onWake: (trailing: string) => void
  /** The user has genuinely started talking. This is the barge-in trigger. */
  onSpeechStart: () => void
  /** Sound is coming out of the speakers now, or he is partway through an
   *  answer. Markus's voice over it cuts him off at once. */
  talking: () => boolean
  /** Live transcript, for the caption under the reactor. */
  onPartial: (text: string) => void
  /** A complete, endpointed utterance. */
  onUtterance: (text: string) => void
  /** The recogniser is unusable. Distinct from the user saying nothing. */
  onError: (message: string) => void
  /** Input was dropped or the mic session had to be restarted. `null` clears
   *  the warning once words are getting through again. */
  onWarn?: (message: string | null) => void
}

export type Voice = {
  stop: () => void
  /** Treat what has been said so far as the whole thought, now. Resolves once
   *  the last words are transcribed and the utterance (if any) has been sent. */
  finish: () => Promise<void>
  /** True while a recogniser is actually running. */
  live: () => boolean
  /** Called when a turn completes: checks the mic session is still alive and
   *  restarts it if it is not. Cheap enough to call every turn. */
  refresh: () => void
}

// ---------------------------------------------------------------------------
// Endpointing
// ---------------------------------------------------------------------------

/** One utterance often produces several partials containing his name. */
const WAKE_DEBOUNCE = 1500

/**
 * His name, and the only wake phrase.
 *
 * The optional prefix is genuinely optional: addressing him by name alone is
 * correct, and during an answer "Jarvis" on its own is the natural way to cut
 * in. The negative lookahead keeps possessives ("Jarvis's job") from waking him.
 *
 * The alternates are not padding. "Jarvis" is not in a general dictation
 * model's high-frequency vocabulary, and Chrome routinely returns Travis,
 * Jervis, Jarvys or Java's for a perfectly clear utterance — every one of which
 * used to be silently discarded, so the wake word "just didn't work" with no
 * indication why. Better a rare false wake than a name that does not answer.
 */
const WAKE =
  /\b(?:hey|hi|ok|okay|yo)?\s*(?:jarvis|jarvys|jervis|jarvis's|travis|jarviss|java's|jarv)\b(?!'s)/i

/** Everything after the wake phrase, which is usually the actual command. */
function afterWake(text: string): string {
  const m = WAKE.exec(text)
  if (!m) return ''
  return text
    .slice(m.index + m[0].length)
    .replace(/^[\s,.:;!?-]+/, '')
    .trim()
}

// ---------------------------------------------------------------------------
// Assembling one utterance out of several segments
// ---------------------------------------------------------------------------

/**
 * Why this exists.
 *
 * The voice-activity detector is an energy gate, and energy is a fact about the
 * room rather than about the sentence. It ends a segment after a fixed quiet
 * gap, so "what's the weather in — " *pause* " — London" is two segments, two
 * transcripts and, before this, two turns: the first one asking the model a
 * truncated question, the second arriving as a bare noun with no question left
 * to attach it to. People pause. They pause to think of the word, to look at
 * something, mid-list, before the important part. An assistant that treats the
 * first gap as the end of the thought is one you have to talk to carefully, and
 * having to talk carefully is the whole failure.
 *
 * So the segment is no longer the turn. Transcripts accumulate here, and the
 * turn fires only when the text looks finished AND the room has gone quiet.
 *
 * Crucially this costs nothing in the common case. A complete sentence with no
 * one speaking fires immediately — `holdFor` returns 0 — so the latency of an
 * ordinary question is exactly what it was. The waiting only happens when there
 * is a reason to wait.
 */

/**
 * Ending on one of these means the sentence is not over, whatever the silence
 * says. Function words only: they are closed-class, so the list is complete in
 * a way a content-word list could never be, and none of them is a plausible
 * last word of a real request.
 */
const CONTINUES =
  /\b(and|or|but|so|because|since|if|when|while|that|which|who|whose|to|of|in|on|at|by|for|with|from|about|into|onto|over|under|between|through|the|a|an|my|your|his|her|its|our|their|is|are|was|were|be|been|do|does|did|have|has|had|can|could|would|should|will|shall|might|must|like|than|then|as|very|really|just|some|any|all|both|either|neither)$/i

/** Trailing punctuation a transcriber emits mid-thought. */
const TRAILS = /[,;:–—-]$/

/**
 * While he talks, Markus's voice cuts him off.
 *
 * The moment the detector confirms speech on the microphone — sustained energy
 * over the raised guard threshold — he stops and does not pick the sentence
 * back up; what Markus says becomes the next turn. Keys never do it: typing is
 * not on the microphone, and a click or a knock is too short to be confirmed
 * as speech. His own playback is held off by the raised threshold, and by the
 * text check in the browser fallback, where the words are what is heard.
 * While he is not talking (thinking, working), only his name cuts in, as
 * before. Stop, Escape and the Option key are the other ways out, and none of
 * them go through the microphone's detector.
 */

/**
 * Does the wake word in `said` come from his own mouth? He may say "Jarvis" in
 * an answer, and it comes back through the microphone as exactly the phrase
 * that is allowed to cut him off.
 */
function nameIsHisOwn(said: string, spoken: string): boolean {
  const m = WAKE.exec(said)
  if (!m || !spoken) return false
  const word = norm(m[0]).split(' ').pop() ?? ''
  return norm(spoken).split(' ').includes(word)
}

/**
 * Transcribers label non-speech in brackets — [background noise], (coughing),
 * [outro jingle] — or with music notes. Those are the room, never the user.
 */
const stripNoiseTags = (text: string) =>
  text
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|[♪♫]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * A quiet gap this long with a finished-looking sentence ends the turn.
 *
 * Small on purpose: by the time a transcript reaches the assembler the detector
 * has already sat through SILENCE_MS of quiet and the transcriber has taken its
 * own few hundred milliseconds, so roughly a second of real silence has passed
 * already. All this window has to catch is someone drawing breath to add one
 * more clause. Making it generous here is what would make every ordinary
 * question feel slow.
 */
const SETTLE_MS = 450
/** ...and this long when the sentence is plainly unfinished. */
const CONTINUE_MS = 1600
/**
 * Nothing is held longer than this in total. A ceiling rather than a timer:
 * without it, someone who ends every clause on "and" could hold a turn open
 * for ever, and the assistant would look like it had stopped listening.
 */
const MAX_HOLD_MS = 6000

/**
 * How long to keep waiting, given what has been said so far.
 * 0 means "this is a complete thought, send it now".
 */
function holdFor(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return CONTINUE_MS
  // An explicit terminator is the speaker telling us they are done.
  if (/[.!?]$/.test(text)) return 0
  if (TRAILS.test(text.trim())) return CONTINUE_MS
  if (CONTINUES.test(words[words.length - 1])) return CONTINUE_MS
  // One or two words is usually the start of something, not the whole of it —
  // except for the short commands that genuinely are complete.
  if (words.length <= 2 && !OVERRIDE.test(text)) return CONTINUE_MS
  return SETTLE_MS
}

type Assembler = {
  /** Add a transcript. `active` is true if the user is audibly still going. */
  feed: (text: string, active: boolean) => void
  /** Add a transcript and decide nothing: only flush sends it (push-to-talk). */
  hold: (text: string) => void
  /** Send whatever is held right now, if anything. */
  flush: () => void
  /** Throw away whatever is held — used when he stands down. */
  cancel: () => void
  /** The user has started talking again: keep waiting for the rest. */
  extend: () => void
  held: () => string
}

function makeAssembler(h: {
  emit: (text: string) => void
  partial: (text: string) => void
}): Assembler {
  let held = ''
  let timer: ReturnType<typeof setTimeout> | null = null
  let firstAt = 0

  const clear = () => {
    if (timer) clearTimeout(timer)
    timer = null
  }

  const fire = () => {
    clear()
    const text = held.trim()
    held = ''
    firstAt = 0
    if (text) h.emit(text)
  }

  return {
    feed(text, active) {
      if (!text.trim()) return
      held = `${held} ${text}`.replace(/\s+/g, ' ').trim()
      if (!firstAt) firstAt = Date.now()
      // The caption shows the whole thought as it assembles, not just the
      // fragment that happened to arrive last.
      h.partial(held)
      diag.holding = held
      clear()

      // Already talking again. Decide nothing now — the next transcript is
      // part of this same sentence and will bring more of it.
      if (active) {
        timer = setTimeout(fire, MAX_HOLD_MS)
        return
      }

      const wait = Math.min(
        holdFor(held),
        Math.max(0, MAX_HOLD_MS - (Date.now() - firstAt)),
      )
      diag.waitedMs = wait
      if (wait === 0) {
        fire()
        return
      }
      timer = setTimeout(fire, wait)
    },
    hold(text) {
      if (!text.trim()) return
      held = `${held} ${text}`.replace(/\s+/g, ' ').trim()
      if (!firstAt) firstAt = Date.now()
      h.partial(held)
      diag.holding = held
      clear()
    },
    flush: fire,
    extend() {
      if (!held) return
      clear()
      // The same ceiling as an active feed: the next transcript re-decides.
      timer = setTimeout(fire, Math.max(0, MAX_HOLD_MS - (Date.now() - firstAt)))
    },
    cancel() {
      clear()
      held = ''
      firstAt = 0
      diag.holding = ''
    },
    held: () => held,
  }
}

// ---------------------------------------------------------------------------
// Hearing himself
// ---------------------------------------------------------------------------

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Short words that must always cut through, even when they collide with what
 * he happens to be saying. Suppressing "stop" because he just said "stop"
 * would be the single most infuriating failure this file could have.
 */
const OVERRIDE =
  /\b(stop|wait|jarvis|cancel|enough|quiet|hold on|shut up|never ?mind|forget it|no)\b/i

/**
 * Words too common to be evidence of anything.
 *
 * This set is the difference between a usable filter and an infuriating one.
 * "What about the second one?" is a perfectly ordinary follow-up, and every
 * word in it is likely to appear somewhere in the answer it follows — so a
 * naive bag-of-words match suppresses the user's real question as an echo.
 * Only distinctive words count as proof he is hearing himself.
 */
const STOP = new Set(
  ('a an the and or but so of to in on at by for with from is are was were be ' +
    'it its this that these those i you he she we they me him her them my your ' +
    'our their what which who how why when where do does did can could would ' +
    'should will shall not no yes if then than as about into over under out up ' +
    'down one two three first second third now here there just very really got ' +
    'get have has had say said tell me okay ok well right').split(' '),
)

/**
 * Is this the microphone hearing the speakers?
 *
 * Compared as bags of words rather than by string distance: the recogniser
 * mangles its own playback badly enough that a substring match rarely holds,
 * but the *words* survive.
 */
function isEcho(heard: string, spoken: string): boolean {
  if (!spoken) return false
  if (OVERRIDE.test(heard)) return false

  const all = norm(heard).split(' ').filter(Boolean)
  if (!all.length) return true

  const mine = new Set(norm(spoken).split(' '))
  const content = all.filter((w) => !STOP.has(w))

  // Nothing distinctive was said at all, so there is no strong evidence either
  // way. Demand a total match before discarding it — the cost of dropping a
  // real question is much higher than the cost of one stray echo getting in.
  if (content.length < 2) {
    // One word on its own that he has just said is him. "Yes, sir?" arrives
    // back through the mic as a bare "yes", and letting that through made his
    // own greeting a turn — he answered himself, then answered that, and the
    // user's real request was interrupted by the loop. Control words were let
    // through above, so "stop" and "no" still always work.
    if (all.length < 2) return mine.has(all[0])
    return all.every((w) => mine.has(w))
  }

  let hits = 0
  for (const w of content) if (mine.has(w)) hits++
  return hits / content.length >= 0.6
}

/** Below this Scribe is guessing: a video, a feed or a far-off voice, not Markus. */
const MIN_CONFIDENCE = 0.35
const FILLER = /^(?:u+h+|u+m+|h+m+|m+h*m*|a+h+|e+r+m*|oh|huh)$/

/**
 * Why this transcript is the room rather than a sentence, or null if it is not.
 * His name and the control words always get past the fragment check, so "no"
 * and "Jarvis" on their own still work.
 */
export function noiseReason(said: string, confidence?: number): string | null {
  if (confidence !== undefined && confidence < MIN_CONFIDENCE) return 'low-confidence transcript'
  if (OVERRIDE.test(said) || WAKE.test(said)) return null
  const words = norm(said).split(' ').filter(Boolean)
  if (said.replace(/[^a-z]/gi, '').length < 3) return 'fragment too short to be speech'
  if (words.length === 1 && FILLER.test(words[0])) return 'filler sound'
  return null
}

// ---------------------------------------------------------------------------
// Diagnostics
// ---------------------------------------------------------------------------

/**
 * Live state of the voice loop, published on `window.__voice`.
 *
 * When someone says the wake word and nothing happens there are only a handful
 * of possible causes — the recogniser never started, it started and died, it is
 * running but hearing silence, or it is hearing you and transcribing the name
 * as something else. From outside the page those are indistinguishable, which
 * makes the failure impossible to report and impossible to fix. This tells them
 * apart in one glance.
 */
export const diag = {
  /** Which input engine is running: 'elevenlabs' (VAD+Scribe) or 'browser'. */
  engine: 'browser',
  /** Whether the microphone pipeline is live. */
  running: false,
  /** Speech segments captured since load. */
  sessions: 0,
  /** The most recent transcript, whatever the mode. */
  heard: '',
  heardAt: 0,
  /** Last failure — a transcription error, or a capture error. */
  lastError: '',
  /** Times the wake word matched. */
  wakes: 0,
  /** When the user's speech last ended (ms epoch), for the turn timeline. */
  lastSpeechAt: 0,
  /** Current mode, as the app last reported it. */
  mode: '',
  /** Why the last transcript was ignored — '' when it was accepted. */
  dropped: '',
  /** Transcripts accepted and passed to the app. */
  accepted: 0,
  /** Text assembled but not yet sent, because the thought looks unfinished. */
  holding: '',
  /** How long the assembler decided to wait before sending, in ms. */
  waitedMs: 0,
  /** Things heard while he was talking that were not his name, and so left
   *  him talking. */
  selfGuarded: 0,
  /** Transcription failures (network, or the bridge speech proxy). */
  restarts: 0,
  /** Milliseconds the last transcription round-trip took. */
  idleMs: 0,
  /** Times the mic session was torn down and rebuilt by the watchdog. */
  recoveries: 0,
  /** Why, and when, the last rebuild happened. */
  lastRecovery: '',
  /** This window can't hear at all (microphone blocked, or no working speech
   *  recognition) — said on screen rather than left as a silent standby. */
  unusable: false,
}

/** How long one transcription may take before it is abandoned. Without a bound
 *  a single stalled request blocks every segment queued behind it. */
const STT_TIMEOUT_MS = 15000
/** Pause before the one retry of a transcription lost to a dropped connection. */
const STT_RETRY_MS = 700
/** A segment this large is real speech (~2s+ of Opus), not a click. */
const SPEECH_BYTES = 10000
/** Rebuilding the mic more often than this means rebuilding is not helping. */
const RECOVER_COOLDOWN_MS = 8000
/** Waits between reconnect attempts while the microphone will not come back. */
const RECONNECT_BACKOFF_MS = [1000, 2500, 5000, 10000]
const backoff = (n: number) => RECONNECT_BACKOFF_MS[Math.min(n, RECONNECT_BACKOFF_MS.length - 1)]

/** Everything waiting out a backoff, or listening for a tap on "reconnect". */
const nudges = new Set<() => void>()

/** Wait `ms` (for ever when Infinity), or until reconnectVoice() is called. */
function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      nudges.delete(done)
      resolve()
    }
    const timer = Number.isFinite(ms) ? setTimeout(done, ms) : undefined
    nudges.add(done)
  })
}

/** The "tap to reconnect" button: retry the microphone now instead of after the wait. */
export function reconnectVoice(): void {
  for (const n of [...nudges]) n()
}

/** Speech-recognition errors that mean the window can't recognise speech,
 *  as opposed to 'no-speech' or 'aborted', which are ordinary. */
const BROKEN_RECOGNITION = new Set(['network', 'audio-capture', 'language-not-supported', 'bad-grammar'])

/** What to do when this window can't hear: Chrome on the Mac, Settings on the phone. */
const HEAR_HELP =
  typeof window !== 'undefined' && window.matchMedia?.('(hover: none) and (pointer: coarse)').matches
    ? 'On the iPhone, allow the microphone for JARVIS (Settings → Safari → Microphone) and turn on Dictation (Settings → General → Keyboard).'
    : 'Open JARVIS in Chrome at http://localhost:5173 — app and editor preview windows block the microphone and speech recognition. You can still type to him.'

/** Record why a transcript went nowhere. Silence always has a reason; this is
 *  the difference between debugging it and speculating about it. */
function drop(why: string) {
  diag.dropped = why
}

if (typeof window !== 'undefined') {
  ;(window as unknown as Record<string, unknown>).__voice = diag
}

/**
 * Pick the voice engine and start it.
 *
 * Two engines, chosen by what the bridge reported at boot (see capabilities.ts):
 *   - ElevenLabs available -> local voice-activity detection for instant
 *     barge-in, and ElevenLabs Scribe for the words. The reliable path.
 *   - nothing configured -> the browser's own SpeechRecognition, so a student
 *     with no keys still has a working assistant. Less robust, but free and
 *     zero-setup, and guarded by a heartbeat so its silent death is recovered.
 *
 * The microphone is opened once here so a denied permission is reported loudly
 * rather than surfacing later as an unexplained deafness, whichever engine runs.
 */
export async function startVoice(h: VoiceHandlers): Promise<Voice> {
  try {
    await getMic()
  } catch (err) {
    return startWhenMicReturns(h, err)
  }
  return startEngine(h)
}

function startEngine(h: VoiceHandlers): Promise<Voice> | Voice {
  if (!caps().stt) {
    diag.engine = 'browser'
    return startBrowserVoice(h)
  }
  diag.engine = 'elevenlabs'
  // Scribe can stop answering for good while the page runs — the credits run
  // out, the key is revoked. The wake word then "just doesn't work": the level
  // meter moves, every sentence comes back 401, nothing is sent. So the
  // ElevenLabs engine hands over to the browser's recogniser in place, behind
  // the same Voice the app already holds.
  let inner: Voice | null = null
  let handedOver = false
  const toBrowser = (why: string) => {
    if (handedOver) return
    handedOver = true
    sttRefused()
    inner?.stop()
    diag.engine = 'browser'
    // Shown until the browser has heard something: a chip that says what
    // failed, and that the last sentence did not arrive.
    const notice = `Speech-to-text failed: ElevenLabs ${why}. Listening with the browser now — say that again.`
    h.onWarn?.(notice)
    inner = startBrowserVoice({
      ...h,
      onUtterance: (text) => {
        h.onWarn?.(null)
        h.onUtterance(text)
      },
      onWake: (text) => {
        h.onWarn?.(null)
        h.onWake(text)
      },
    })
  }
  return startElevenVoice(h, toBrowser).then((v) => {
    if (!handedOver) inner = v
    else v.stop()
    return {
      stop: () => inner?.stop(),
      finish: async () => {
        await inner?.finish()
      },
      live: () => inner?.live() ?? false,
      refresh: () => inner?.refresh(),
    }
  })
}

/**
 * The microphone would not open at start-up: no device yet after waking from
 * sleep or a restart, another app holding it, a permission still to grant.
 * This used to hand back a voice that did nothing, so the HUD sat on
 * "Reconnecting microphone…" until the page was reloaded. Now it keeps trying
 * with a short backoff, and starts the real engine the moment the mic opens.
 * A refused permission waits for a tap instead, since only a person can fix it.
 */
function startWhenMicReturns(h: VoiceHandlers, first: unknown): Voice {
  let ended = false
  let inner: Voice | null = null
  diag.running = false
  void (async () => {
    let err = first
    for (let tries = 0; !ended; ) {
      const denied = err instanceof DOMException && err.name === 'NotAllowedError'
      diag.lastError = denied ? 'mic' : ''
      diag.unusable = denied
      h.onWarn?.(
        denied
          ? `Microphone access denied — allow it, then tap to reconnect. ${HEAR_HELP}`
          : 'Microphone unavailable — reconnecting.',
      )
      await pause(denied ? Infinity : backoff(tries++))
      if (ended) return
      try {
        await getMic()
      } catch (e) {
        err = e
        continue
      }
      if (ended) return
      const v = await startEngine(h)
      if (ended) {
        v.stop()
        return
      }
      inner = v
      diag.lastError = ''
      diag.unusable = false
      h.onWarn?.(null)
      return
    }
  })()
  return {
    stop: () => {
      ended = true
      inner?.stop()
      diag.running = false
      reconnectVoice() // wakes the wait above so it can see it has ended
    },
    finish: async () => {
      await inner?.finish()
    },
    live: () => inner?.live() ?? false,
    refresh: () => inner?.refresh(),
  }
}

/** VAD + ElevenLabs Scribe. */
async function startElevenVoice(h: VoiceHandlers, refused: (why: string) => void): Promise<Voice> {
  let lastWake = 0
  let vad: Vad | null = null
  let ended = false

  /** Consecutive transcription failures, and consecutive empty transcripts of
   *  audio that was plainly speech. Either one growing means input is being
   *  lost; both reset the moment words come back. */
  let failStreak = 0
  let emptyStreak = 0
  let warnTimer: ReturnType<typeof setTimeout> | null = null
  let warned = false

  const warn = (message: string, ttl = 0) => {
    console.warn(`[jarvis] voice: ${message}`)
    warned = true
    if (warnTimer) clearTimeout(warnTimer)
    warnTimer = null
    h.onWarn?.(message)
    if (ttl) warnTimer = setTimeout(clearWarn, ttl)
  }
  const clearWarn = () => {
    if (warnTimer) clearTimeout(warnTimer)
    warnTimer = null
    if (!warned) return
    warned = false
    h.onWarn?.(null)
  }

  /**
   * Segments waiting for the transcriber, oldest first.
   *
   * This was a boolean — `if (transcribing) return` — and that single line was
   * the worst bug in the pause story. Segments arrive faster than Scribe
   * answers whenever someone speaks in bursts, which is exactly what pausing
   * mid-sentence looks like, so the second half of the thought was not merely
   * mis-timed, it was silently discarded. Queue instead: nothing a person says
   * out loud gets thrown away because the network was busy.
   *
   * Order is preserved because the drain is single-flight, which matters —
   * "London" arriving before "what's the weather in" is worse than either.
   */
  const pendingAudio: { blob: Blob; mode: VoiceMode }[] = []
  let draining: Promise<void> | null = null

  /**
   * The mode each segment began in. A recording that started while the mic did
   * not count (he was talking, or push-to-talk was idle) is his voice or the
   * room, and is never sent — even if the transcript arrives after the user
   * has pressed Space, when the mode would otherwise say it counts.
   */
  let segMode: VoiceMode = 'deaf'
  let lastMode: VoiceMode = 'deaf'

  /** Set while push-to-talk is closing a turn: the words already spoken are
   *  still transcribed and kept, though the app has moved on to thinking. */
  let finishing = false

  /**
   * Transcripts become turns here rather than one-per-segment.
   * See makeAssembler for why.
   */
  const assemble = makeAssembler({
    emit: (text) => {
      diag.dropped = ''
      diag.accepted++
      diag.holding = ''
      clearWarn()
      h.onUtterance(text)
    },
    partial: (text) => h.onPartial(text),
  })

  /**
   * Send one captured segment to the bridge and act on the words.
   *
   * The mode is re-read here, not at capture time, because a barge-in flips the
   * machine from 'guard' to 'listening' between the segment starting and its
   * transcript arriving — and the transcript belongs to the mode the user is in
   * now, not the one they interrupted.
   */
  const transcribe = async (blob: Blob, startedIn: VoiceMode) => {
    if (startedIn === 'deaf') {
      drop('recorded while the mic was not listening')
      return
    }
    if (ended) return
    const mode: VoiceMode = finishing ? 'dictate' : h.mode()
    if (mode === 'deaf') return
    const t0 = performance.now()
    const failed = (why: string) => {
      diag.restarts++
      drop(why)
      failStreak++
      // One failure is a hiccup. Two in a row means what he is saying is not
      // arriving, and he should be told rather than left talking to a wall.
      // The microphone is fine here — the speech service or the bridge is not
      // (a restart, a build) — so rebuilding the mic would only flash it red.
      if (failStreak >= 2) warn(`Voice input dropped — ${why}. Say it again.`)
    }
    try {
      const send = () =>
        fetch(`${BRIDGE_HTTP_URL}/stt`, {
          method: 'POST',
          headers: { 'content-type': blob.type || 'audio/webm' },
          body: blob,
          signal: AbortSignal.timeout(STT_TIMEOUT_MS),
        })
      // The speech service dropping for a moment (bridge restarting, a gateway
      // error) must not cost the sentence that was just spoken: try once more.
      // A timeout is not retried — it would hold the whole queue for another
      // full window.
      let res = await send().catch((err) => {
        if (err instanceof DOMException && err.name === 'TimeoutError') throw err
        return null
      })
      if (!res || res.status === 502 || res.status === 503 || res.status === 504) {
        await new Promise((r) => setTimeout(r, STT_RETRY_MS))
        res = await send()
      }
      diag.idleMs = Math.round(performance.now() - t0)
      // Stopped (muted) while this was in flight: the words are discarded.
      if (ended) return
      if (!res.ok) {
        diag.lastError = `stt ${res.status}`
        // 401 from Scribe is final for this key (no credits left, or revoked):
        // retrying sentence after sentence only loses every one of them.
        if (res.status === 401 || res.status === 402) {
          const body = await res.text().catch(() => '')
          drop(`ElevenLabs refused transcription (${res.status})`)
          refused(/quota/i.test(body) ? 'is out of credits' : 'refused the key')
          return
        }
        failed(`transcription failed (${res.status})`)
        return
      }
      const { text, confidence } = (await res.json()) as { text?: string; confidence?: number }
      if (ended) return
      const said = stripNoiseTags((text ?? '').trim())
      diag.lastError = ''
      failStreak = 0

      // Heard, but not as speech meant for him. Not counted as an empty
      // transcript: the capture is fine, the room is just noisy.
      const noise = said ? noiseReason(said, confidence) : null
      if (noise) {
        drop(`${noise}: "${said.slice(-40)}"`)
        return
      }

      if (!said) {
        drop('nothing intelligible in the segment')
        // Plainly real speech that transcribes to nothing, again and again, is
        // a capture that has gone bad rather than a quiet room.
        if (blob.size > SPEECH_BYTES && (mode === 'command' || mode === 'dictate')) {
          emptyStreak++
          if (emptyStreak >= 3) {
            warn('Voice input dropped — I am hearing you but getting no words.')
            recover('empty transcripts')
          }
        }
        return
      }
      emptyStreak = 0
      clearWarn()

      // Heard while he was talking. Only his name counts; the keyboard, the
      // room, his own playback and anything else said over him are dropped and
      // he finishes his sentence. The name cuts him off here, then the words
      // that came with it carry on as the next turn.
      if (startedIn === 'guard') {
        if (!WAKE.test(said) || nameIsHisOwn(said, speakingNow())) {
          diag.selfGuarded++
          drop('heard while he was talking, and not his name')
          return
        }
        if (h.mode() === 'guard') h.onSpeechStart()
      }

      // Push-to-talk: the mic only counts while he is silent, so there is no
      // echo to filter, and nothing is decided until the key says so.
      if (mode === 'dictate') {
        diag.heard = said
        diag.heardAt = Date.now()
        assemble.hold(said)
        return
      }

      // His own voice, come back through the microphone. The raised guard
      // threshold stops most of it at the door; this catches the rest.
      if (isEcho(said, speakingNow())) {
        drop('echo of his own voice')
        return
      }

      diag.heard = said
      diag.heardAt = Date.now()

      if (mode === 'wake') {
        if (WAKE.test(said) && Date.now() - lastWake > WAKE_DEBOUNCE) {
          lastWake = Date.now()
          diag.wakes++
          diag.dropped = ''
          diag.accepted++
          clearWarn()
          h.onWake(afterWake(said))
        } else {
          drop(`heard "${said.slice(-40)}" — not his name`)
        }
        return
      }

      // Not a turn yet — a piece of one. The assembler decides when the thought
      // is finished, reading the words and whether the room is still noisy.
      assemble.feed(said, vad?.meter().speaking ?? false)
    } catch (err) {
      diag.lastError = String(err)
      failed(
        err instanceof DOMException && err.name === 'TimeoutError'
          ? 'the speech service timed out'
          : 'could not reach the speech service',
      )
    }
  }

  /** One transcription at a time, in the order the segments were spoken.
   *  Resolves when the queue is empty, including anything added meanwhile. */
  const drain = (): Promise<void> => {
    if (draining) return draining
    draining = (async () => {
      try {
        while (pendingAudio.length) {
          const next = pendingAudio.shift()!
          await transcribe(next.blob, next.mode)
        }
      } finally {
        draining = null
      }
    })()
    return draining
  }

  let recovering = false

  const vadHandlers: VadHandlers = {
    onStart: () => {
      let mode = h.mode()
      // Markus's voice over his: he stops now, and the rest of the sentence
      // is not resumed. The segment is Markus's, so it takes the mode he is
      // in after the cut, not the one he was talking in.
      if (mode !== 'deaf' && mode !== 'dictate' && h.talking()) {
        h.onSpeechStart()
        mode = h.mode()
      }
      segMode = mode
      diag.mode = mode
      diag.sessions++
      if (mode === 'deaf' || mode === 'dictate') return
      // Standing down mid-thought throws the thought away with it. Otherwise
      // held text would surface as the opening of the *next* conversation.
      if (mode === 'wake') assemble.cancel()
      // Talking again after a pause: the held words are not the whole thought.
      if (mode === 'command') assemble.extend()
      // In guard mode with nothing being said (he is thinking or working) this
      // only records; the words are checked for his name once transcribed.
    },
    onEnd: (blob) => {
      if (ended) return
      // The segment closes after SILENCE_MS of quiet, so speech ended then.
      diag.lastSpeechAt = Date.now() - SILENCE_MS
      pendingAudio.push({ blob, mode: segMode })
      void drain()
    },
    onLevel: (v) => {
      const mode = h.mode()
      // The moment the mic starts counting for the user, a recording already
      // running is his voice or the room — start a fresh one, so the user's
      // first words are not thrown away along with it.
      if (mode !== lastMode) {
        const wasListening = lastMode === 'command' || lastMode === 'dictate'
        const nowListening = mode === 'command' || mode === 'dictate'
        if (nowListening && !wasListening && (segMode === 'deaf' || segMode === 'guard') && vad?.meter().speaking) vad.drop()
        lastMode = mode
      }
      // Only paint the live level while actually listening for a command, so a
      // dormant reactor stays calm and does not twitch at every room noise.
      if (mode !== 'command' && mode !== 'dictate') return
      // Never over the assembled text. This used to run unconditionally and
      // overwrote a half-built sentence with an ellipsis sixty times a second,
      // so a pause looked like the interface had forgotten what you just said.
      if (assemble.held()) return
      h.onPartial(v > 0.04 ? '…' : '')
    },
    onError: (message) => {
      diag.lastError = 'capture'
      diag.running = false
      // The recovery loop keeps retrying, so this is never final. Shown as a
      // warning, it clears itself once the microphone is back.
      if (!recovering) warn(message)
    },
  }

  vad = await startVad(vadHandlers)
  diag.running = vad.live()

  /**
   * Rebuild the capture session: the detector, its AudioContext and, if the
   * device itself has gone, the microphone stream. Everything that can wedge
   * "mic light on, nothing heard" lives in those three, so a fresh set is the
   * recovery whatever the cause.
   *
   * It keeps going until the detector is live again. It used to try once and
   * give up, leaving the HUD on "Reconnecting microphone…" for good: a failed
   * re-open handed back a detector that looked healthy to every check, so
   * nothing ever tried again. After a failed pass the next one takes a brand
   * new stream rather than reusing whatever the last one left behind.
   */
  let lastRecoverAt = 0
  let blocked = false
  function recover(reason: string) {
    if (ended || recovering) return
    const now = Date.now()
    if (now - lastRecoverAt < RECOVER_COOLDOWN_MS) return
    recovering = true
    lastRecoverAt = now
    diag.recoveries++
    diag.lastRecovery = `${new Date(now).toISOString()} ${reason}`
    warn(`Voice input stalled (${reason}) — reconnecting the microphone.`)
    void (async () => {
      try {
        for (let attempt = 0; !ended; attempt++) {
          if (attempt) await pause(blocked ? Infinity : backoff(attempt - 1))
          blocked = false
          if (ended) return
          try {
            const trackGone = vad?.health().track !== 'live'
            vad?.stop()
            if (trackGone || attempt > 0) releaseMic()
            await getMic()
            // Rebuilt after a release; a no-op when the analyser still stands.
            await startAnalyser().catch(() => {})
            if (ended) return
            segMode = 'deaf'
            lastMode = 'deaf'
            vad = await startVad(vadHandlers)
            if (!vad.live()) throw new Error('the detector did not start')
            diag.running = true
            diag.lastError = ''
            failStreak = 0
            emptyStreak = 0
            warn('Microphone reconnected.', 3000)
            return
          } catch (err) {
            diag.running = false
            if (err instanceof DOMException && err.name === 'NotAllowedError') {
              // Only a person can grant it; wait for the tap rather than hammer it.
              diag.lastError = 'mic'
              blocked = true
              warn('Microphone access denied — allow it, then tap to reconnect.')
              continue
            }
            diag.lastError = String(err)
            console.warn(`[jarvis] voice: microphone reconnect attempt ${attempt + 1} failed — ${String(err)}`)
          }
        }
      } finally {
        recovering = false
      }
    })()
  }

  let deafSeconds = 0
  let mutedSeconds = 0
  const checkHealth = () => {
    if (ended || recovering || !vad) return
    // A detector that is stopped, or never started, reads as a quiet room to
    // every check below, so it has to be caught first.
    if (!vad.live()) return recover('microphone session lost')
    const hl = vad.health()
    if (hl.track === 'ended') return recover('microphone disconnected')
    if (hl.ctx === 'closed' || hl.notRunningMs > 3000) return recover('audio engine suspended')
    if (hl.stepAgeMs > 3000) return recover('detector froze')
    // The page's own level meter is a second, independent reading of the same
    // stream. Loud there and dead in the detector means the detector is the
    // thing that is broken, not the room.
    const loud = micLevel() > 0.15 && vad.meter().energy < 0.0008
    deafSeconds = loud ? deafSeconds + 1 : 0
    if (deafSeconds >= 3) {
      deafSeconds = 0
      return recover('detector deaf while the mic level shows sound')
    }
    mutedSeconds = hl.muted ? mutedSeconds + 1 : 0
    if (mutedSeconds === 5) warn('The system is muting the microphone — check the input device.', 8000)
  }
  const healthPoll = setInterval(checkHealth, 1000)

  // Sleep, a plugged-in headset, the tab coming back: the stream or the audio
  // engine is likely gone, so look now rather than at the next poll, and skip
  // the cool-down. A tap on "reconnect" does the same and also ends any wait.
  const looksNow = () => {
    if (ended || recovering) return
    lastRecoverAt = 0
    checkHealth()
  }
  const tapped = () => {
    if (ended || recovering || diag.running) return
    lastRecoverAt = 0
    recover('reconnect requested')
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') looksNow()
  }
  const devices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
  devices?.addEventListener?.('devicechange', looksNow)
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible)
  nudges.add(tapped)

  // Raise the trigger bar exactly while he speaks. The mode is polled rather
  // than pushed because nothing in the app pushes phase changes here, and a
  // 200ms lag on the echo gate is imperceptible.
  const guardPoll = setInterval(() => {
    const mode = h.mode()
    vad?.setGuard(mode === 'guard')
    // He has stood down — by Escape, by the idle timeout, or by dropping back
    // to the wake word. Anything half-said belonged to a conversation that is
    // over, and letting the hold expire later would open the next one with a
    // fragment of the last.
    if (!finishing && (mode === 'wake' || mode === 'deaf') && assemble.held()) assemble.cancel()
  }, 200)

  return {
    stop: () => {
      ended = true
      pendingAudio.length = 0
      clearInterval(guardPoll)
      clearInterval(healthPoll)
      devices?.removeEventListener?.('devicechange', looksNow)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible)
      nudges.delete(tapped)
      if (warnTimer) clearTimeout(warnTimer)
      assemble.cancel()
      vad?.stop()
      diag.running = false
    },
    finish: async () => {
      if (finishing) return
      finishing = true
      try {
        // Close the segment being spoken now rather than waiting for a pause,
        // then wait for every segment to come back as words, then send.
        await vad?.cut()
        await drain()
        assemble.flush()
      } finally {
        finishing = false
      }
    },
    live: () => vad?.live() ?? false,
    refresh: checkHealth,
  }
}

/* -------------------------------------------------------------------------- */
/* Browser fallback: SpeechRecognition                                        */
/* -------------------------------------------------------------------------- */

/**
 * The keyless path. Uses the browser's own SpeechRecognition for both detection
 * and transcription, so a student who has configured nothing still gets voice.
 *
 * It is the flakier engine — Chrome throttles it and it can go silent with no
 * event to catch — so a heartbeat watches it and forces a fresh session
 * whenever it stops showing signs of life. That single guard is the difference
 * between "the wake word stopped working halfway through the lesson" and an
 * assistant that keeps listening.
 */
function startBrowserVoice(h: VoiceHandlers): Voice {
  const Ctor =
    (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
  if (!Ctor) {
    h.onError('This browser has no speech recognition — use Chrome or Edge, or add an ElevenLabs key.')
    return { stop: () => {}, finish: async () => {}, live: () => false, refresh: () => {} }
  }

  let stopped = false
  let running = false
  /** Permission refused: nothing to retry until a tap. */
  let blocked = false
  /** Sessions in a row that ended at once without a word, for the backoff. */
  let barren = 0
  let startedAt = 0
  let heardSince = false
  let spinTimer: ReturnType<typeof setTimeout> | null = null
  let rec: any = null
  let started = false
  let lastWake = 0
  let lastAlive = Date.now()
  let silenceTimer: ReturnType<typeof setTimeout> | null = null
  /** Recognition failures in a row with nothing heard between them. */
  let failures = 0
  /** Whether the recogniser has ever actually started, and why not if not. */
  let opened = false
  let startError = ''
  const bornAt = Date.now()

  /**
   * What has already been used.
   *
   * Chrome's continuous recogniser keeps every result of its session, and a
   * result it is still working on comes back in full, longer each time, until
   * it is final. Taking the text and forgetting it is therefore not enough: the
   * next event hands back "most of the" after "most of" was already sent, so
   * every pause became another turn repeating the last one, each a word
   * longer — and each of those cut off the answer to the one before.
   *
   * So the results themselves are the record. Everything before `base` is
   * spent, and so are the first `skip` words of results[base] (a result still
   * in progress when it was used). Nothing is ever read twice.
   */
  let results: any = null
  let base = 0
  let skip = 0
  /** The mode at the last check, to notice the mic starting to count. */
  let lastMode: VoiceMode = 'deaf'

  const listening = (m: VoiceMode) => m === 'command' || m === 'dictate'
  const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean)

  /** Everything recognised and not yet used, interim words included. */
  const pending = (): string => {
    if (!results) return ''
    const out: string[] = []
    for (let i = base; i < results.length; i++) {
      const w = wordsOf(String(results[i][0]?.transcript ?? ''))
      out.push(...(i === base ? w.slice(skip) : w))
    }
    return out.join(' ')
  }

  /** Mark everything recognised so far as used. */
  const consume = () => {
    const n = results?.length ?? 0
    if (!n) {
      base = 0
      skip = 0
      return
    }
    const last = results[n - 1]
    if (last.isFinal) {
      base = n
      skip = 0
    } else {
      base = n - 1
      skip = wordsOf(String(last[0]?.transcript ?? '')).length
    }
  }

  /** The mic has just started counting: what came before was not for us. */
  const noticeMode = (mode: VoiceMode) => {
    if (listening(mode) && !listening(lastMode)) {
      consume()
      started = false
    }
    lastMode = mode
  }

  /** Same assembly rules as the premium path — a pause is not a full stop. */
  const assemble = makeAssembler({
    emit: (text) => {
      diag.dropped = ''
      diag.accepted++
      diag.holding = ''
      h.onUtterance(text)
    },
    partial: (text) => h.onPartial(text),
  })

  const touch = () => {
    lastAlive = Date.now()
  }

  const clearSilence = () => {
    if (silenceTimer) clearTimeout(silenceTimer)
    silenceTimer = null
  }

  /** Take what is pending as one segment and hand it on. */
  const emit = () => {
    clearSilence()
    const text = pending()
    consume()
    started = false
    const mode = h.mode()
    if (!text || mode === 'deaf' || mode === 'wake') return
    const noise = noiseReason(text)
    if (noise) {
      drop(noise)
      return
    }
    if (mode !== 'dictate' && isEcho(text, speakingNow())) {
      drop('echo of his own voice')
      return
    }
    diag.heard = text
    diag.heardAt = Date.now()
    if (mode === 'dictate') {
      assemble.hold(text)
      return
    }
    // The recogniser has already endpointed on its own 900ms gap; the assembler
    // decides whether that gap actually ended the thought. `false` because a
    // result only reaches here once the recogniser has gone quiet.
    assemble.feed(text, false)
  }

  const bumpSilence = () => {
    clearSilence()
    // Endpoint on a short quiet gap; the ElevenLabs path tunes this more
    // finely, but a fixed window is plenty for the fallback.
    silenceTimer = setTimeout(emit, 900)
  }

  const onResult = (e: any) => {
    if (stopped) return
    touch()
    heardSince = true
    failures = 0
    diag.unusable = false
    const mode = h.mode()
    diag.mode = mode
    // Checked against the results as they were before this event, so words
    // that arrive in it are the user's, and words before it are not.
    noticeMode(mode)
    results = e.results

    // Not listening: whatever this is, it is spent.
    if (mode === 'deaf') {
      consume()
      return
    }

    const heard = pending()
    if (!heard) return

    if (mode === 'wake') {
      if (isEcho(heard, speakingNow())) {
        consume()
        return
      }
      // An announcement playing: words over it are Markus, and it stops.
      if (h.talking()) h.onSpeechStart()
      if (WAKE.test(heard) && Date.now() - lastWake > WAKE_DEBOUNCE) {
        lastWake = Date.now()
        diag.wakes++
        diag.heard = heard
        diag.heardAt = Date.now()
        const trailing = afterWake(heard)
        consume()
        h.onWake(trailing)
      } else if (results[results.length - 1]?.isFinal || heard.length > 400) {
        // A finished phrase without his name in it is not for him.
        drop(`heard "${heard.slice(-40)}" — not his name`)
        consume()
      }
      return
    }

    // Push-to-talk: show it, keep it, decide nothing — the key ends the turn.
    if (mode === 'dictate') {
      diag.dropped = ''
      diag.lastSpeechAt = Date.now()
      h.onPartial([assemble.held(), heard].filter(Boolean).join(' '))
      return
    }

    if (mode === 'guard') {
      // He is talking: words that are not his own playback are Markus, and cut
      // him off at once. Not talking (thinking, working), only his name cuts in.
      const over = h.talking() && !isEcho(heard, speakingNow())
      if (over || (WAKE.test(heard) && !nameIsHisOwn(heard, speakingNow()))) {
        diag.lastSpeechAt = Date.now()
        started = true
        h.onSpeechStart()
      } else {
        if (results[results.length - 1]?.isFinal) diag.selfGuarded++
        consume()
        return
      }
    } else {
      if (isEcho(heard, speakingNow())) {
        consume()
        return
      }
      diag.lastSpeechAt = Date.now()

      if (mode === 'command') assemble.extend()
      if (!started) {
        started = true
        h.onSpeechStart()
      }
    }
    diag.dropped = ''
    // Show the whole thought, not just the fragment being spoken now — there
    // may be an earlier half of it held by the assembler.
    const carried = assemble.held()
    h.onPartial(carried ? `${carried} ${heard}` : heard)
    bumpSilence()
  }

  /** One pending start at most, so a tap and a timer cannot race two sessions. */
  const spinLater = (ms: number) => {
    if (spinTimer) clearTimeout(spinTimer)
    spinTimer = setTimeout(() => {
      spinTimer = null
      spin()
    }, ms)
  }

  const spin = () => {
    if (stopped || running || blocked) return
    const me = new Ctor()
    rec = me
    me.continuous = true
    me.interimResults = true
    me.lang = 'en-GB'
    // A session the watchdog aborted still delivers its onend a moment later;
    // that must not tear down the session that replaced it.
    me.onstart = () => {
      if (rec !== me) return
      opened = true
      running = true
      diag.running = true
      diag.sessions++
      startedAt = Date.now()
      heardSince = false
      touch()
    }
    me.onresult = (e: any) => {
      if (rec === me) onResult(e)
    }
    me.onerror = (ev: any) => {
      if (rec !== me) return
      const code = String(ev.error ?? '')
      diag.lastError = code
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        blocked = true
        diag.lastError = 'mic'
        diag.running = false
        diag.unusable = true
        h.onWarn?.(`Microphone access was refused — allow it, then tap to reconnect. ${HEAR_HELP}`)
        return
      }
      // A window that can't do speech recognition at all — an app's built-in
      // preview, a browser without the speech service — fails like this on
      // every session, for ever, and used to say nothing: he just sat on
      // standby. Three in a row with nothing heard in between is that.
      if (BROKEN_RECOGNITION.has(code) && ++failures === 3) {
        diag.unusable = true
        h.onError(`I can't hear you in this window: its speech recognition isn't working (${code}). ${HEAR_HELP}`)
      }
    }
    me.onend = () => {
      if (rec !== me) return
      running = false
      diag.running = false
      touch()
      rec = null
      // A session ending is an endpoint: whatever it heard and nobody has used
      // yet goes now, before its results are gone with it.
      if (pending() && !stopped) {
        const mode = h.mode()
        if (mode === 'dictate') {
          const text = pending()
          if (text) assemble.hold(text)
        } else if (mode === 'command' || mode === 'guard') {
          emit()
        }
      }
      results = null
      base = 0
      skip = 0
      // A session that dies at once with nothing heard (device gone, service
      // unreachable) is retried on a growing wait, not in a tight loop; one
      // that worked for a while is simply restarted.
      const worked = heardSince || (startedAt > 0 && Date.now() - startedAt > 3000)
      barren = worked ? 0 : barren + 1
      if (worked && diag.lastError !== 'mic') diag.lastError = ''
      if (!stopped && !blocked) spinLater(barren > 1 ? backoff(barren - 2) : 80)
    }
    try {
      me.start()
    } catch (err) {
      startError = String((err as Error)?.message ?? err)
      running = false
      rec = null
      spinLater(250)
    }
  }

  spin()

  // A tap on "reconnect" (or the tab coming back) starts a session now.
  const retry = () => {
    if (stopped || running) return
    blocked = false
    barren = 0
    if (diag.lastError === 'mic') diag.lastError = ''
    diag.unusable = false
    h.onWarn?.(null)
    spinLater(0)
  }
  nudges.add(retry)
  const onVisible = () => {
    if (document.visibilityState === 'visible') retry()
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible)

  // Mode changes happen between results too — pressing Space, Escape, the
  // answer ending. Noticing them here means nothing from before the mic
  // started counting can ride along with the first words after it.
  const modeWatch = setInterval(() => {
    const mode = h.mode()
    noticeMode(mode)
    if ((mode === 'wake' || mode === 'deaf') && assemble.held()) assemble.cancel()
  }, 100)

  // The heartbeat. If nothing has been heard from the engine for a while it has
  // gone quiet on us — tear it down and build a fresh one.
  const health = setInterval(() => {
    if (stopped || blocked) return
    // Never started at all: it throws on start, or starts without ever saying
    // so. The screen used to read "Reconnecting microphone…" for ever while it
    // retried in silence, which is the "stuck on standby" this ends.
    if (!opened && !diag.unusable && Date.now() - bornAt > 12000) {
      diag.unusable = true
      h.onError(`I can't hear you in this window: speech recognition never started${startError ? ` (${startError})` : ''}. ${HEAR_HELP}`)
    }
    const idle = Date.now() - lastAlive
    diag.idleMs = idle
    if (idle < 15000) return
    diag.restarts++
    try {
      rec?.abort()
    } catch {
      /* already gone */
    }
    rec = null
    running = false
    diag.running = false
    touch()
    spin()
  }, 5000)

  return {
    stop: () => {
      stopped = true
      nudges.delete(retry)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible)
      if (spinTimer) clearTimeout(spinTimer)
      clearInterval(health)
      clearInterval(modeWatch)
      clearSilence()
      assemble.cancel()
      diag.running = false
      try {
        rec?.abort()
      } catch {
        /* noop */
      }
    },
    finish: async () => {
      // Everything recognised so far, including words still being recognised,
      // is the whole thought. Taken directly rather than through emit(): the
      // app may already have moved on to thinking, where the mode says deaf.
      clearSilence()
      const text = pending()
      consume()
      started = false
      if (text) {
        diag.heard = text
        diag.heardAt = Date.now()
        assemble.hold(text)
      }
      assemble.flush()
    },
    live: () => running,
    refresh: () => {},
  }
}
