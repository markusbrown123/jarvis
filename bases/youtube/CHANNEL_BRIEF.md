# Channel brief: internet culture, decoded (fast-cut, faceless)

Written 2026-11-10 from `/Users/markus/research/youtube-niche-report.md` (evidence, comparables, scores, name checks). **Proposal only**: Markus has not approved the direction, the niche or the name (see "Decisions" at the end). It sits beside `NICHES.md` and `BRAND.md`, which cover the earlier build-log direction and are unchanged.

## Niche
Sourced origin stories of memes, slang and viral trends: where it came from, who made it, what the common story gets wrong. Loud, fast, caption-heavy presentation (the "brainrot" feel is the style), with a research spine so each video is different enough to monetise. Scored 14/20 against 13 (weird-but-true facts) and 11 (original absurd AI-character shorts); the plain Reddit-over-parkour template was not proposed.

Closest comparable: Lessons in Meme Culture (2.27M subs, about 3-minute daily). The gap to aim at is sourced origin stories at 3–8 minutes with sources in every description.

## Name shortlist (check the handle yourself before choosing)
Top 3: **Feed Fossils** (@feedfossils), **Screenshot Dept** (@screenshotdept), **Viral Taxidermy** (@viraltaxidermy; mildly echoes the Chuck Testa meme).
Also free on YouTube and without a close collision: Lore Excavator, Cache Archaeology, Algorithm Anthropologist, Dead Tabs. Medium collision risk: Timeline Autopsy, Pixel Paleontology. Avoid: Comment Section Museum (close to a Daily Wire show). None contains "rot".
The 404 on each handle is a signal, not proof; Instagram and TikTok weren't checkable.

## Format
- One 5–7 minute video a week, plus two Shorts (9:16, 45–60 s) cut from it. Start slower than the volume-first channels; the data says daily volume without a point of view gets 0.1–3% of subscribers per video.
- Fast cuts (a new picture about every 2–3 s), animated type and captions, timelines and maps, generated or original art. No ripped clips or other people's footage.
- One consistent narrator voice. Voice: ElevenLabs (key in the Keychain). Music: licensed or original; **AI-generated music has to be disclosed** to YouTube.
- Every video ends with sources in the description (`SCRIPT.md` already does this).
- Audience: teens and adults. Not "made for kids".

## The six-beat shape (from `SCRIPT.md`, mapped to an explainer)
| Beat | Job here |
|---|---|
| **HOOK** (≤20 s, ≤45 words) | The strangest concrete thing first: a date, a number, an artifact on screen in the first second. No greeting. |
| **PROMISE** (<25 s) | What you'll find out, and the one rule: every claim is sourced and the sources are in the description. |
| **STEP 1..n** (3–6) | One stage of the timeline each: origin, spread, mutation, peak. Lower-third per step. |
| **THE BREAK** (≥10% of runtime) | Where the popular story is wrong, thin or contested, and how that was checked. This is the part a template can't fake. |
| **PAYOFF** | What it says about the internet now, and what is still unknown. |
| **NEXT** (<20 s) | One sentence on the next planned video. |

Tooling gap: `tools/script_lint.py` only accepts `series: build-log | redesign`, and `templates/script.md` is written about "the build". Explainer scripts need a new series value and wording before the linter can check them. Not done yet; it's decision 9 in the report.

## First five video topics
1. **Where "brain rot" came from, 1854 to 2024.** Thoreau's first use, the spread among Gen Z and Gen Alpha, Oxford's 2024 Word of the Year (announced 2 December 2024, 37,000+ votes, usage up 230%). Facts already sourced from OUP; the pilot.
2. **Every Oxford Word of the Year since 2004, and what each says about the internet.** Source: Oxford University Press announcements.
3. **How the "Italian brainrot" trend spread in 2025.** Explain the trend and its mechanics without using any of its characters. Needs sourcing beyond Wikipedia.
4. **The first viral video.** From early internet clips to today; needs sourcing.
5. **How the vertical feed took over.** The history of the swipe; needs sourcing.

Only topic 1 has any sourcing so far. The rest are ideas until researched.

## Risks
- **Inauthentic and reused content (monetisation).** YouTube's Help text lists templated storylines, slideshows and "AI-generated content made with generic or unoriginal templates" as not allowed to monetise; reused content is a separate check. Answer: a different topic and script every video, a visible sourced "break", original visuals.
- **Meme images, clips and real people.** Memes are other people's work and many feature private individuals. Use original or recreated visuals and short quotations with attribution, avoid private individuals, no harassment. Not legal advice.
- **AI disclosure.** Required for realistic content and for AI music; not for clearly animated content, scripts, thumbnails, captions or cloning your own voice. Re-check at upload.
- **Game footage.** Minecraft allows monetised videos that add enough of your own content; Subway Surfers (SYBO) terms could not be opened, so unverified: avoid.
- **Policy drift.** The Help Center's monetisation update log shows nothing after 15 July 2025; a claim of tighter July 2026 rules could not be confirmed.
- **Competition.** An incumbent with 2.27M subs in the same pace; the sourced-origin angle is a hypothesis to test with the first four videos, not a proven gap.
- **Demand is inferred**, from comparables and the Oxford word, not measured for this exact niche. Partner Program: 1,000 subs plus 4,000 watch hours, or 1,000 subs plus 10M Shorts views in 90 days.

## Decisions Markus must make
See section 7 of the research report. Short version: direction (replace, add, or keep build logs), niche, name, voice, music, cadence, audience setting, pilot topic, the linter change, third-party game footage.
