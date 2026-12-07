# Outbound caller: design and cost

Status: first piece built, text only. **Nothing dials, nothing is sent, no paid calls.** Voice, streaming and live dialing are later pieces, after Markus has read simulator transcripts and the gate.

## What exists now (`bridge/caller/`)

| File | What it does |
|---|---|
| `compliance.mjs` | The gate: do-not-call, calling hours in the lead's own time zone, daily cap, one-yes batch approval, recording notice. Pure, tested (`bridge/test/caller-compliance.test.mjs`). |
| `simulator.mjs` | Text-only call simulator. Claude plays the caller; a pre-call brief; short human turns; a normal friendly opening; outcome as the `leads_outcome` tool's own arguments, plus the transcript and a drafted follow-up. |
| `simulate.mjs` | CLI. Offline canned demo by default (free). `--live` plays both sides with Claude Haiku (needs `ANTHROPIC_API_KEY`, a few cents a call). Writes `~/.jarvis/caller-sims/*.md` for Markus to read. |
| `lessons.md` | One line per lesson. Read fresh into the caller's prompt before every call. |
| `needs.mjs` | The one Needs item listing the six keys and where each comes from. |

Run it: `node bridge/caller/simulate.mjs --persona curious-yes`. Personas: `busy-owner`, `curious-yes`, `robot-skeptic`, `hard-no`, `callback`.

## How the caller sounds

The opening is a plain friendly line from a person at Automaton: *"Hey, is this Rivera Roofing? It's Sam over at Automaton."* It does not announce itself as an AI. After that: one or two short sentences a turn, everyday words, fillers ("uh", "yeah", "oh sure") now and then, one question at a time, no corporate phrasing. The goal is one thing: a yes to getting a link to a rough site idea, by text or email, wherever they pick. The caller never sends anything; Markus does, after reading the transcript.

Two behaviours are enforced in code, not left to the prompt, because a prompt can drift:

- **"Don't call me again" (any phrasing) ends the call at once**, adds the number to the do-not-call list, and records `do_not_call`. No model is asked.
- **A sincere "is this a robot / real person?" gets the truthful answer** ("Honest answer, I'm an AI assistant calling on behalf of Automaton…"). A model line that claims to be human is replaced with that answer. This is the one place the caller departs from "sounds like a person": it never denies what it is when asked.

## The gate (every call, no exceptions)

A call may start only if all of these hold. The do-not-call check runs first and alone blocks a listed number.

1. **Do-not-call.** Matched across number formats; the engine's own `dnc` set and lead stage count; honoured the instant it is added.
2. **Hours.** The call sheet's windows in the lead's own zone from its state: Mon-Fri 8am-6pm, Sat 9am-1pm, never Sunday. A lead with no state is not callable.
3. **Daily cap.** Default 10 calls per New York day.
4. **One yes on Needs.** A Needs item "Approve calling batch N" covers the batch's leads; the yes expires after 24 hours and can be revoked.
5. **Recording.** If a call is recorded, the notice is spoken first. Version one does not record audio.

## The voice build (later piece)

```
Twilio (outbound call, Media Streams websocket)
   -> voice-activity detection
   -> Whisper (speech to text)
   -> Claude (streams the next short line)
   -> ElevenLabs (streaming text to speech)
   -> back down the same Twilio stream
```

Target: about 1.2-2 seconds from the lead stopping to the caller starting. Barge-in: if the lead speaks over the caller, stop speaking at once. Whisper's API is not streaming, so the speech-to-text hop is the slowest; a streaming recognizer is the fallback if latency is poor. ElevenLabs also sells a bundled agent (speech to text, model, voice, telephony in one); `bridge/hub/voicecall.mjs` already uses it to ring Markus. Outbound to leads should stay a separate path behind the gate above, on its own Twilio number.

The caller runs the same gate and the same do-not-call and truthfulness rules as the simulator; the simulator is the test bed for the voice build's prompt.

## Cost per call-minute

Claude prices are from the cached price table (Anthropic first-party, per million tokens). Twilio, Whisper and ElevenLabs are approximate list prices; **verify each on its pricing page before relying on them.**

| Piece | Per call-minute | Assumption |
|---|---|---|
| Twilio voice (outbound US) + Media Streams | about $0.018 | $0.014 + $0.004. Number about $1.15 a month. Recording would add about $0.0025 (not used). |
| Whisper | about $0.006 | Whole call transcribed; less if only the lead's speech is sent. |
| ElevenLabs voice | $0.02-$0.07 | The caller speaks about 45% of the minute, about 400 characters; plan and model tier set the per-character rate. Plan fee extra. |
| Claude | see below | 6 caller turns a minute; about 1,300 input tokens and 45 output tokens a turn. |

| Claude model | Input / output / cache read ($ per M) | Per call-minute, no cache | With prompt cache |
|---|---|---|---|
| Haiku 4.5 | $1 / $5 / $0.10 | $0.009 | not cacheable at this size (needs a 4,096-token prefix) |
| Sonnet 5 | $3 / $15 / $0.30 | $0.027 | $0.011 |
| Opus 5 | $5 / $25 / $0.50 | $0.046 | $0.019 |
| Fable 5 | $10 / $50 / $1.00 | $0.092 | $0.038 |

Sonnet 5's introductory price ended 2026-08-31, so the standard rate applies. The cached column assumes the roughly 1,000-token prompt prefix is cached (Sonnet 5 needs at least 1,024 tokens, Opus 5 and Fable 5 512).

**All-in, with ElevenLabs at the middle of its range ($0.05):**

| Claude model | Per call-minute | A 90-second call |
|---|---|---|
| Haiku 4.5 | about $0.083 | about $0.12 |
| Sonnet 5 | about $0.085-$0.10 | about $0.13-$0.15 |
| Opus 5 | about $0.093-$0.12 | about $0.14-$0.18 |
| Fable 5 | about $0.11-$0.17 | about $0.17-$0.25 |

At the daily cap (10 calls of 90 seconds) that is roughly $1.25-$2.50 a day, plus the Twilio number and the ElevenLabs plan fee. Voice and telephony are most of the cost (about 90% on Haiku, about 60% on Opus 5). Start on Haiku or Sonnet 5; Opus 5 or Fable 5 are not worth it for a short, scripted-goal call unless transcripts show the cheaper model missing real objections.

## Keys

One Needs item ("Outbound caller: add 6 keys…") lists them: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` (Whisper), `ELEVENLABS_API_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `CALLER_FROM_NUMBER`. Each is stored with `jarvis-secret set NAME` (macOS Keychain), never in a file, git or chat. The Twilio and ElevenLabs ones may already be stored for the call that rings Markus.

## Before the first live dial: decide these

1. **Legal read.** Calls with an AI-generated voice are treated by the FCC as "artificial" voice calls under the telemarketing consent rules, which can require prior written consent when the number is a cell phone (small-business owners often list a cell). Some states also require disclosing an automated or AI caller. This is not legal advice; have a lawyer confirm for the states being called before anything dials.
2. **Recording.** Version one records nothing. Transcripts from speech-to-text are still a record; decide how long they are kept and whether the notice is spoken anyway.
3. **Caller name.** The simulator uses "Sam". Pick the real name, or none.
4. **Daily cap and hours.** Defaults are 10 a day and the call sheet windows.

## Next pieces (not started)

1. Read simulator transcripts across the five personas, add lessons, tune the prompt.
2. Voice loop on a test number that calls only Markus's own phone.
3. Wire the gate and the batch-approval Needs item into the lead engine.
4. Live dialing, only after the legal read and one explicit go from Markus.
