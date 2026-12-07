# Phase two: JARVIS in a meeting for Markus (design note, not built)

Status: a proposal. Nothing here exists, and none of it is built or switched on without Markus's separate approval.

## What it would be

Markus cannot attend a call, and JARVIS joins it for him: listens, takes notes, answers only what Markus has already decided, and sends him a summary with every open question. Phase one (`bridge/hub/voicecall.mjs`) only rings Markus; this would speak to other people, which is a different class of risk.

## Shape

- **Join:** an ElevenLabs conversational agent dialled into the meeting's phone bridge (the dial-in number and PIN from the invite), or a meeting-bot service for Zoom, Meet or Teams links. The dial-in route reuses the phase-one ElevenLabs and Twilio setup; a bot service is a new account.
- **Brief:** Markus writes, per meeting, a one-page brief: goal, what JARVIS may say, what it may agree to (nothing by default), and what it must never say. JARVIS passes it to the agent as dynamic variables, as phase one does with `jarvis_message`.
- **Listen and note:** live transcript to `~/.jarvis/meetings/<id>/`, kept on his Mac. Decisions, numbers and promises are pulled into a summary texted to him afterwards.
- **Speak:** only to read the brief's statements, to ask someone to repeat, or to say "I'll get back to you on that". It never commits money, dates, prices or contracts, and never reveals keys, client data or other clients.
- **Escalate:** a question outside the brief puts the caller on hold with a stock line and rings or texts Markus (phase one) for a one-word answer, within a time limit, otherwise "he'll reply by email".

## Rules to approve first

1. **Disclosure.** JARVIS says at the start that it is Markus's AI assistant. Some places require everyone's consent to a recorded or transcribed call, so the agent asks and leaves if refused. No covert attendance.
2. **Scope.** Named meetings only, each switched on by Markus; never a client or lead call, never a call with a stranger. Internal and friendly calls first.
3. **No commitments.** Read-only on money and agreements. Any "yes" on his behalf needs his live answer.
4. **Data.** Transcripts stay local; nothing is sent to a third party beyond the voice provider; deleted after the summary on request.
5. **Kill switch.** One word from Markus (text or call) makes JARVIS leave the meeting at once.

## What Markus would need to decide or set up

- Whether to use the dial-in route (no new account) or a meeting-bot service (a new account and about a monthly fee, to be priced then).
- Which meetings, and the consent wording.
- A dedicated voice and agent for meetings, separate from the one that rings him.

## Build steps if approved

1. Brief format and a dry run that joins nothing and prints what JARVIS would say to a recorded sample.
2. Listen-only attendance of one internal meeting, summary text.
3. Brief-bound speaking, with escalation by phone call.
