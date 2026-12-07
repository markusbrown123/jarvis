# AI virtual influencer

## What
A made-up character with her own look, voice and storyline, run as a brand on Instagram and labelled as AI: in the bio and with the platform's AI label on her posts. Lifestyle and fashion content that stays within Instagram's rules.

## Not this
Not presented as a real person, and not adult or explicit content: neither is something JARVIS builds. Not built from a real person's face or likeness.

## Goal
A character people follow because she's good: nine posts that look like one person, a steady calendar, then brand partnerships and affiliate income.

## How it works
1. **Character bible**: name, adult age, personality, voice, interests, style, a backstory that gives posts something to say.
2. **Look**: a reference sheet and a workflow that keeps her face and body the same across images; a 20-image consistency test before anything is posted.
3. **Calendar**: three or four posts a week plus stories; the themes; a grid that reads well.
4. **Captions**: written in her voice, with the AI disclosure in place.
5. **Engagement**: replies and DMs are Markus's to approve or send.
6. **Income**: brand deals and affiliate links, then subscriptions on platforms whose rules allow AI personas (each checked on its own).

## First milestones
- [x] Character bible (CHARACTER_BIBLE.md, character.json, DISCLOSURE.md, tools/caption_lint.py; name is a placeholder)
- [x] Look: a 20-image consistency test, and the tools that got there (tools built and tested free: tools/look_shots.py, look_gen.py, look_review.py, LOOK.md; no real image yet)
- [ ] Name and handle check (Markus): done on JARVIS's side, see NAMES.md (recommend Noa Aldrin / `noaaldrin`); Markus picks the name and tries the handle in Instagram signup (waiting on Markus; rechecked 2026-12-06, Noa Aldrin unchanged, web search found no person or brand of that name; 3-minute test steps added to NAMES.md)
- [ ] Look, run it: fix the Runway key (Keychain `RUNWAYML_API_SECRET` is 128 chars, needs 132) and OK ~$2.50 (cap $3), then `look_gen.py anchor --go` -> pick -> `sheet --go` -> `test --go` -> `look_review.py pages/score` (see LOOK.md) (waiting on Markus: rechecked 2026-11-12, key still 128 chars, Runway still rejects it; no spend OK yet)
- [ ] Reverse-image-search the chosen anchor face (Google Lens / TinEye) so it does not resemble a real person (Markus or JARVIS)
- [ ] First nine posts, held for Markus
- [ ] Posting calendar for a month
- [ ] Markus reads CHARACTER_BIBLE.md: confirm the voice/angle and the open questions in section 12
- [ ] Recheck Meta's own help pages for the AI-generated profile label when the account is created

## Rules
- Always disclosed as AI. Instagram's community guidelines and its AI labelling are followed.
- No real person's likeness, no face swaps of real people or celebrities.
- No bought followers, no engagement bots.
- JARVIS never posts, comments or messages from the account; Markus owns it and does that.
- Account logins never go in a file.

2026-12-06: Name check rechecked again, unchanged (noaaldrin free?, no namesake found); waiting on Markus's name pick and signup test. Look run waits on Runway key and spend OK. Next runnable milestone: posting calendar.

## From Markus
- 2026-12-07: noop
