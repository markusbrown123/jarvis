/**
 * JARVIS phones Markus.
 *
 * An outbound voice call from the bridge to Markus's own number and nobody
 * else's: the number is one value in ~/.jarvis/projects.json (`voicecall.number`, default in config.mjs)
 * and no caller can pass another. He is rung when a Needs item is flagged
 * urgent, when a job he asked to hear about finishes or fails, or when JARVIS
 * decides he must come back (the phone_call tool). The call says one or two
 * short sentences and takes one short spoken answer (yes, no, later, or a short
 * instruction), and what came of it — answered, voicemail, no answer — lands
 * on the activity feed.
 *
 * Provider: an ElevenLabs agent over a Twilio number (it can listen, so the
 * answer comes back), or plain Twilio (it can only speak, so no answer).
 * Secrets come from the Keychain or the environment, as for the phone link.
 *
 * Hard rules, enforced here and not left to the caller: only his number; none
 * from 11pm to 8am New York unless urgent; a few a day at most; nothing that
 * looks like a secret is ever put into speech. A call that is held or missed
 * falls back to phone.notify, and an urgent one is retried once.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as hub from './store.mjs'
import { loadConfig } from './config.mjs'
import { secret } from './phone.mjs'

const FILE = join(hub.DATA_DIR, 'voicecall.json')
const ELEVEN = process.env.ELEVENLABS_API_BASE ?? 'https://api.elevenlabs.io'
const TWILIO = process.env.TWILIO_API_BASE ?? 'https://api.twilio.com'
const SETUP_ID = 'voicecall:setup'
const TZ = 'America/New_York'

const QUIET = { start: '23:00', end: '08:00' }

/** The system prompt for the ElevenLabs agent; its first message is `{{jarvis_message}}`. */
export const AGENT_PROMPT = `You are JARVIS, Markus's assistant, ringing him on his own phone. Your first message is already set; after you have said it, stop and listen.
Listen for one short answer: yes, no, later, or a short instruction. Then confirm it back in one short sentence ("Understood, sir.") and end the call with the end_call tool.
If you hear a voicemail greeting or a recorded message, end the call at once without leaving a message.
If he asks you to repeat, repeat the first message once. If he asks about anything else, say you will send the details to his messages, and end the call.
You rang about: {{jarvis_reason}}. Say nothing else. Never read out a password, key, token, code or link. Every turn is under two sentences. Calm, dry and polite; no exclamation marks.`

// ---------------------------------------------------------------- pure rules

const minutesOf = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number)
  return (h % 24) * 60 + (m % 60)
}

/** The New York clock for an instant: { day: 'YYYY-MM-DD', minute: minutes since midnight }. */
export function nyClock(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) }
}

/** 11pm to 8am New York by default: no calls then unless urgent. */
export function inQuietHours(ms, quiet = QUIET) {
  const t = nyClock(ms).minute
  const a = minutesOf(quiet.start)
  const b = minutesOf(quiet.end)
  return a <= b ? t >= a && t < b : t >= a || t < b
}

const WITHHELD = 'something I will not read out'
const SECRET_PATTERNS = [
  /\bBearer\s+\S+/gi,
  /\b(?:password|passcode|passphrase|token|secret|api[ _-]?key|private key|pin|otp|code)\s*(?:is|=|:)\s*\S+/gi,
  /\b(?:sk|pk|rk|xi|ghp|gho|ghs|xox[abp]|AKIA|AIza|whsec|sid)[-_]?[A-Za-z0-9_-]{8,}/g,
  /\b(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{24,}\b/g,
  /\b\d[\d -]{11,}\d\b/g,
]

/** Words to be spoken: links and anything that looks like a secret are replaced. */
export function scrub(text) {
  let out = String(text ?? '').replace(/https?:\/\/\S+/gi, 'a link in your messages')
  for (const re of SECRET_PATTERNS) out = out.replace(re, WITHHELD)
  return out.replace(/[`*_#>]/g, '').replace(/\s+/g, ' ').trim()
}

/** At most two sentences and about three hundred characters, addressed to him. */
export function spoken(text) {
  const clean = scrub(text)
  if (!clean) return ''
  let out = (clean.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? [clean]).slice(0, 2).map((x) => x.trim()).join(' ')
  if (out.length > 300) out = `${out.slice(0, 300).replace(/\s+\S*$/, '').replace(/[,;:\s]+$/, '')}.`
  if (/^sir\b/i.test(out)) return out
  return `Sir, ${/^(the|a|an|your|this|that|it|there|please|say|we|you|my)\b/i.test(out) ? out.charAt(0).toLowerCase() + out.slice(1) : out}`
}

/** His spoken answer as { kind: 'yes' | 'no' | 'later' | 'instruction', text }, or null for nothing. */
export function classifyAnswer(said) {
  const text = String(said ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return null
  const s = text.toLowerCase()
  if (/\b(later|not now|remind me|snooze|tomorrow|in an hour|after lunch)\b/.test(s)) return { kind: 'later', text }
  if (/^(yes|yeah|yep|yup|sure|okay|ok|do it|go ahead|go on|approved?|confirm|please do)\b/.test(s)) return { kind: 'yes', text }
  if (/^(no|nope|nah|don'?t|do not|stop|cancel|leave it)\b/.test(s)) return { kind: 'no', text }
  return { kind: 'instruction', text: text.slice(0, 300) }
}

/** An ElevenLabs conversation → { outcome: 'answered' | 'voicemail' | 'no answer', answer }. */
export function outcomeOfConversation(conv) {
  const turns = Array.isArray(conv?.transcript) ? conv.transcript : []
  const voicemail =
    /voicemail/i.test(String(conv?.metadata?.termination_reason ?? '')) ||
    turns.some((t) => (t.tool_calls ?? []).some((c) => /voicemail/i.test(c.tool_name ?? c.name ?? '')))
  if (voicemail) return { outcome: 'voicemail', answer: null }
  const said = turns.filter((t) => t.role === 'user' && String(t.message ?? '').trim()).map((t) => String(t.message).trim())
  if (!said.length) return { outcome: 'no answer', answer: null }
  return { outcome: 'answered', answer: classifyAnswer(said.at(-1)) }
}

/** A Twilio call resource → the same shape; Twilio only speaks, so there is never an answer. */
export function outcomeOfTwilio(call) {
  if (call?.status !== 'completed') return { outcome: 'no answer', answer: null }
  return { outcome: /^machine|fax/.test(call.answered_by ?? '') ? 'voicemail' : 'answered', answer: null }
}

// ---------------------------------------------------------------- providers

const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms))

const credentials = () => ({
  agentId: secret('ELEVENLABS_AGENT_ID', 'jarvis-call-agent'),
  phoneId: secret('ELEVENLABS_PHONE_NUMBER_ID', 'jarvis-call-phone-id'),
  twilioSid: secret('TWILIO_ACCOUNT_SID', 'jarvis-twilio-sid'),
  twilioToken: secret('TWILIO_AUTH_TOKEN', 'jarvis-twilio-token'),
  twilioFrom: secret('TWILIO_FROM_NUMBER', 'jarvis-twilio-from'),
})

const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The real dialler for the configured provider, or null when it is not set up.
 * `dial` returns { outcome, answer, id } once the call is over (or timed out).
 */
function makeProvider(cfg, { elevenKey, fetch: f = fetch, sleep = sleepMs, pollMs = 5000, giveUpMs = 8 * 60000 }) {
  const c = credentials()
  const poll = async (get, done) => {
    const until = Date.now() + giveUpMs
    for (;;) {
      const r = await get()
      if (done(r) || Date.now() > until) return r
      await sleep(pollMs)
    }
  }

  if (cfg.provider === 'twilio') {
    if (!c.twilioSid || !c.twilioToken || !c.twilioFrom) return null
    const auth = { authorization: `Basic ${Buffer.from(`${c.twilioSid}:${c.twilioToken}`).toString('base64')}` }
    const base = `${TWILIO}/2010-04-01/Accounts/${c.twilioSid}/Calls`
    return {
      name: 'twilio',
      async dial({ to, message }) {
        const twiml = `<Response><Say voice="Polly.Brian-Neural">${xml(message)}</Say><Pause length="1"/><Say voice="Polly.Brian-Neural">The details are in your messages.</Say></Response>`
        const res = await f(`${base}.json`, { method: 'POST', headers: auth, body: new URLSearchParams({ To: to, From: c.twilioFrom, Twiml: twiml, MachineDetection: 'Enable' }), signal: AbortSignal.timeout(20000) })
        const j = await res.json().catch(() => ({}))
        if (!res.ok || !j.sid) throw new Error(j.message ?? `Twilio HTTP ${res.status}`)
        const last = await poll(
          async () => (await f(`${base}/${j.sid}.json`, { headers: auth, signal: AbortSignal.timeout(20000) })).json().catch(() => ({})),
          (r) => ['completed', 'busy', 'failed', 'no-answer', 'canceled'].includes(r.status),
        )
        return { id: j.sid, ...outcomeOfTwilio(last) }
      },
    }
  }

  const key = elevenKey()
  if (!key || !c.agentId || !c.phoneId) return null
  const headers = { 'xi-api-key': key }
  return {
    name: 'elevenlabs',
    async dial({ to, message, reason }) {
      const res = await f(`${ELEVEN}/v1/convai/twilio/outbound-call`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({
          agent_id: c.agentId,
          agent_phone_number_id: c.phoneId,
          to_number: to,
          conversation_initiation_client_data: { dynamic_variables: { jarvis_message: message, jarvis_reason: reason } },
        }),
        signal: AbortSignal.timeout(20000),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || j.success === false || !j.conversation_id) throw new Error(j.message ?? j.detail?.message ?? `ElevenLabs HTTP ${res.status}`)
      const conv = await poll(
        async () => (await f(`${ELEVEN}/v1/convai/conversations/${j.conversation_id}`, { headers, signal: AbortSignal.timeout(20000) })).json().catch(() => ({})),
        (r) => ['done', 'failed'].includes(r.status),
      )
      return { id: j.conversation_id, ...outcomeOfConversation(conv) }
    },
  }
}

// ---------------------------------------------------------------- the caller

const load = (file) => {
  try {
    return { calls: [], handled: [], ...JSON.parse(readFileSync(file, 'utf8')) }
  } catch {
    return { calls: [], handled: [] }
  }
}

/**
 * createVoiceCall({ notify, elevenKey }) — notify is phone.notify, the
 * fallback; elevenKey() reads the ElevenLabs key. The rest is for tests.
 */
export function createVoiceCall({ notify, elevenKey = () => null, provider = null, now = () => Date.now(), schedule = (fn, ms) => setTimeout(fn, ms).unref(), config = () => loadConfig().voicecall, http = {}, file = FILE }) {
  const saved = load(file)
  const save = () => writeFileSync(file, JSON.stringify({ calls: saved.calls.slice(-200), handled: saved.handled.slice(-500) }, null, 2), { mode: 0o600 })
  const log = (title, detail, level = 'info') => hub.activity({ source: 'phone', project: 'jarvis', title, detail, level })
  const text = (args) => notify(args).catch((err) => log(`Phone fallback failed: ${err.message}`, '', 'warn'))
  const isDry = (cfg) => Boolean(cfg.dryRun) || /^(1|true|yes)$/i.test(process.env.JARVIS_CALL_DRY_RUN ?? '')
  const today = (cfg, dry) => saved.calls.filter((c) => Boolean(c.dry) === dry && nyClock(c.ts).day === nyClock(now()).day).length

  /**
   * Ring Markus. Resolves once the call is placed (or held, or refused) with
   * `done`, a promise for the end of the call and whatever follows it.
   */
  async function call({ reason, message, urgent = false, attempt = 1 }) {
    const cfg = config()
    const dry = isDry(cfg)
    const words = spoken(message)
    const why = scrub(reason).slice(0, 160) || 'something that needs you'
    const title = `📞 ${why}`
    const fallback = (note) => text({ title: urgent ? title : why, message: `${note}${scrub(message)}`, urgent, force: true })
    const held = (note, level = 'warn') => {
      log(`Call not placed (${note}): ${why}`, '', level)
      return { placed: false, held: note, done: attempt === 1 ? fallback('I would have rung you. ') : Promise.resolve() }
    }

    if (!words) return { placed: false, held: 'nothing to say', done: Promise.resolve() }
    if (!/^\+[1-9]\d{9,14}$/.test(cfg.number ?? '')) return held('no valid number in the config')
    if (!urgent && inQuietHours(now(), cfg.quiet)) return held('quiet hours, not urgent', 'info')
    if (today(cfg, dry) >= cfg.maxPerDay) return held(`already ${cfg.maxPerDay} calls today`)

    if (dry) {
      saved.calls.push({ ts: now(), dry: true, urgent, reason: why })
      save()
      log(`Dry run: would phone Markus${urgent ? ' (urgent)' : ''}: ${why}`, `Would say: ${words}`)
      return { placed: false, dryRun: true, said: words, done: Promise.resolve() }
    }

    const dialler = provider ?? makeProvider(cfg, { elevenKey, ...http })
    if (!dialler) return held('voice calls are not set up yet; see Needs')

    saved.calls.push({ ts: now(), dry: false, urgent, reason: why })
    save()
    log(`Phoning Markus${urgent ? ' (urgent)' : ''}: ${why}`, `Saying: ${words}`)

    const done = (async () => {
      let result
      try {
        result = await dialler.dial({ to: cfg.number, message: words, reason: why })
      } catch (err) {
        result = { outcome: 'no answer', answer: null, error: err.message }
      }
      log(`Call ${result.outcome === 'answered' ? 'answered' : result.outcome}: ${why}`, result.error ? `Could not place it: ${result.error}` : result.answer ? `He said (${result.answer.kind}): ${result.answer.text}` : '', result.outcome === 'answered' ? 'success' : 'warn')
      if (result.outcome === 'answered') {
        const oneWay = dialler.name === 'twilio'
        await text({ title: why, message: oneWay ? `I rang and you picked up. Reply here with your answer.\n\n${scrub(message)}` : result.answer ? `On the call you said: "${result.answer.text}" (${result.answer.kind}).` : 'You picked up, but I did not catch an answer. Tell me here.', force: true })
        return result
      }
      if (attempt === 1) await fallback(`I rang and got ${result.outcome === 'voicemail' ? 'your voicemail' : 'no answer'}. `)
      if (urgent && attempt === 1) {
        const mins = Math.max(1, Number(cfg.retryMinutes) || 5)
        schedule(() => void call({ reason, message, urgent, attempt: 2 }).then((r) => r.done), mins * 60000)
        log(`Will ring once more in ${mins} minutes: ${why}`, '')
      }
      return result
    })()
    return { placed: true, done }
  }

  // ------------------------------------------------------------ triggers

  const handledOnce = (key) => {
    if (saved.handled.includes(key)) return true
    saved.handled.push(key)
    save()
    return false
  }

  function watch() {
    let primed = false
    hub.subscribe((s) => {
      if (!primed) {
        for (const j of Object.values(s.jobs)) if (['completed', 'failed', 'canceled'].includes(j.state)) handledOnce(`job:${j.id}:${j.state}`)
        for (const i of Object.values(s.items)) if (i.state === 'open') handledOnce(`item:${i.id}`)
        primed = true
        return
      }
      for (const i of Object.values(s.items)) {
        if (i.state !== 'open' || i.urgent !== true || handledOnce(`item:${i.id}`)) continue
        const step = (i.instructions ?? '').replace(/^NEED:\s*/i, '').split(/(?<=[.!?])\s/)[0]
        void call({ reason: `Needs you: ${i.title}`, message: `Sir, you are needed: ${i.title}. ${step || 'The details are in your messages.'}`, urgent: true })
      }
      for (const j of Object.values(s.jobs)) {
        if (j.source !== 'jarvis' || !['call', 'urgent'].includes(j.notify) || !['completed', 'failed'].includes(j.state)) continue
        if (j.notify === 'urgent' && j.state !== 'failed') continue
        if (handledOnce(`job:${j.id}:${j.state}`)) continue
        const ok = j.state === 'completed'
        void call({
          reason: `${j.title} ${ok ? 'finished' : 'failed'}`,
          message: `Sir, the job ${j.title} has ${ok ? 'finished' : 'failed'}. The details are in your messages; tell me what to do next.`,
          urgent: j.notify === 'urgent' && !ok,
        })
      }
    })
  }

  // ------------------------------------------------------------ setup item

  /** Until it works, the one thing Markus has to do goes on his Needs list. */
  function syncSetup() {
    const cfg = config()
    const ready = Boolean(makeProvider(cfg, { elevenKey }))
    if (ready) {
      if (hub.getItem(SETUP_ID)?.state === 'open') hub.upsertItem({ id: SETUP_ID, state: 'resolved' })
      return
    }
    hub.upsertItem({
      id: SETUP_ID,
      source: 'jarvis',
      project: 'jarvis',
      priority: 'P2',
      state: 'open',
      title: 'Set up JARVIS phone calls: a Twilio number and an ElevenLabs agent',
      why: 'JARVIS cannot ring you until it has a number to call from and an agent to speak.',
      instructions: [
        '1. Buy a US number (about $1.15 a month) at https://console.twilio.com/us1/develop/phone-numbers/manage/search and copy the Account SID and Auth Token from https://console.twilio.com.',
        '2. At https://elevenlabs.io/app/agents create a blank agent named "JARVIS call". First message: `{{jarvis_message}}`. System prompt: paste with "Copy the agent prompt". Turn on its Voicemail detection and End call tools. Copy its Agent ID.',
        '3. In ElevenLabs open Agents, Phone numbers, import a Twilio number: paste the number, Account SID and Auth Token (they go into ElevenLabs only), assign the agent, and copy the phone number ID (starts with phnum_).',
        '4. In a terminal run `jarvis setup-phone voice` and paste the Agent ID, then the phone number ID. Your ElevenLabs API key is already in the Keychain. JARVIS picks it up within a minute; no restart.',
      ].join('\n'),
      actions: [
        { kind: 'copy', label: 'Copy the agent prompt', value: AGENT_PROMPT },
        { kind: 'open', label: 'Open ElevenLabs agents', url: 'https://elevenlabs.io/app/agents' },
        { kind: 'open', label: 'Open Twilio numbers', url: 'https://console.twilio.com/us1/develop/phone-numbers/manage/search' },
      ],
    })
  }

  return {
    call,
    watch,
    syncSetup,
    start() {
      syncSetup()
      watch()
      schedule(function again() {
        syncSetup()
        schedule(again, 60000)
      }, 60000)
    },
  }
}

export const startVoiceCall = (deps) => {
  const v = createVoiceCall(deps)
  v.start()
  return v
}
