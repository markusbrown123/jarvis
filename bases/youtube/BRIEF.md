# YouTube faceless automation channel

## What
A channel without a presenter, run mostly by a pipeline: topic, script, voice, visuals, edit, thumbnail, and an upload held for review.

## Goal
Pick the niche, publish one pilot video made end to end by the pipeline, then a weekly rhythm. Watch what the numbers say before making it faster.

## How it works
1. **Niche**: five candidates, scored — evergreen, enough real source material, ad-friendly, a gap Markus can fill, easy to automate without becoming samey.
2. **Topic and script**: researched with sources kept; a structure that holds attention (hook, payoff, what's next).
3. **Voice**: ElevenLabs, key in the Keychain.
4. **Visuals**: generated or licensed footage, stills with motion, diagrams, screen captures — whatever fits the niche.
5. **Edit**: `ffmpeg` or a scripted editor: captions, music (licensed or generated), pacing.
6. **Thumbnail and title**: a few options each; one is chosen.
7. **Upload**: private or scheduled, for Markus to approve. JARVIS doesn't publish.
8. **Learn**: views, watch time, retention — what to do more of.

## First milestones
- [x] Niche shortlist of five, with the reasoning — `NICHES.md` (2026-10-25); Markus picks
- [x] Channel name and look — `BRAND.md` + `brand/brand.json` + `tools/make_brand.py` (2026-10-25); Markus picks the name from the five
- [x] Script template — `SCRIPT.md` + `templates/script.md` + `tools/new_script.py` / `script_lint.py` (2026-10-26); the lint output feeds the voice and visuals stages
- [x] One pilot video, end to end — `scripts/brain-rot-origin/` (script, `FACTCHECK.md`), rendered to `out/pilot/brain-rot-origin/` (3:44 video, 3 thumbnails, captions, description with sources, `UPLOAD_CHECKLIST.md`); private upload left for Markus (2026-11-11)
- [x] Brainrot-style faceless channel research: 15 comparables, 3 niches scored, 10 names checked, channel brief — `CHANNEL_BRIEF.md` + `/Users/markus/research/youtube-niche-report.md` (2026-11-10); Markus decides direction, niche and name
- [x] Read YouTube's own Help pages on AI disclosure and inauthentic content and corrected `SCRIPT.md`'s Disclosure section (2026-11-11; pages 14328491 and 1311392)
- [ ] Markus watches the pilot with sound and decides: explainer direction, name, topic, voice, and whether to upload it private — answer sheet ready in `DECISIONS.md` (eight tick-box decisions with recommendations) (waiting on Markus)
- [x] Pilot 2, etymology half: the 1854-to-2007 search that fills the pilot's gap — `scripts/brain-rot-before-the-internet/` (`ETYMOLOGY_SEARCH.md`, `tools/etym_search.py`, script linted with 0 errors, `FACTCHECK.md`; 937 Archive pages read down to 14 finds, earliest 1898); not yet voiced or rendered (2026-11-12)
- [ ] Voice and render video 02 (`brain-rot-before-the-internet`) with the pilot pipeline, once Markus approves the explainer direction
- [ ] Pilot 3: "Twenty years of Oxford Word of the Year" (the NEXT card) — research the 2004-2024 winners from Oxford's own pages (waiting on Markus' direction)
- [ ] A weekly check of the numbers
- [ ] Check the handle is free and re-render the look under the chosen name (one field in `brand/brand.json`)
- [ ] Channel trailer: 45 seconds, the same look, what the channel is and what turns up weekly
- [ ] Series plan: how the build logs and the website redesigns alternate week to week

## Rules
- Each video has real value of its own: researched, with a point of view. YouTube's rules on repetitive, mass-produced content apply.
- Realistic synthetic or altered content is disclosed with YouTube's setting for it.
- Footage, images and music are original, licensed or generated; nothing ripped.
- Facts are checked, and the sources are in the description.
- Channel logins never go in a file.

## Status
Decision sheet `DECISIONS.md` is ready and the pilot files are in place (checked 2026-12-06); nothing moves until Markus watches `out/pilot/brain-rot-origin/video.mp4` and ticks D1–D8. Video 02, pilot 3, trailer and the name/handle check all wait on his answers; nothing uploaded.
