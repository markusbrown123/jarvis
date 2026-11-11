# Script template

Written 2026-10-26. This is the shape every video script takes, the rules a script is checked
against, and the tools that check it and hand it to the next stages. The format is built for
niche 1 in `NICHES.md` ("I built X with AI" build logs) and the website before-and-after series
that runs inside it; the look and voice come from `BRAND.md`.

## Use it

```
python3 tools/new_script.py plumber-site --series redesign --number 01 --title "A plumber's site, rebuilt"
#  -> scripts/plumber-site/script.md   (every blank is marked TODO)
python3 tools/script_lint.py scripts/plumber-site/script.md           # report
python3 tools/script_lint.py scripts/plumber-site/script.md --emit    # + out/scripts/plumber-site/
python3 tools/test_script_lint.py                                      # checks the checker
```

`--emit` only writes once there are no errors. It produces, in git-ignored `out/scripts/<slug>/`:

| File | For which stage |
|---|---|
| `voice.txt` | Voice: narration only, source tags removed, one paragraph per beat. Goes to ElevenLabs as is. |
| `shots.json` | Visuals and edit: every shot with its beat, the picture wanted, the voice line, sources, estimated start and length, and the lower-third text for each step. |
| `description.txt` | Upload: title, estimated chapters, standing footer, sources, tools, disclosure. The one-line `SUMMARY:` is written by hand after the edit. |

Timings are estimates from word count. The voice stage should re-time `shots.json` from the real
audio, and the chapters in the description must be re-checked after the edit.

Scripts live in `scripts/<slug>/script.md` and are committed; `tools/fixtures/ok.md` is an
invented example that exists only so the linter has something that must pass.

## The shape

One narrator, first person, about the build. Six beats; the middle one repeats.

| Beat | Job | Budget | Checked |
|---|---|---|---|
| **HOOK** | Show the finished result in the first second. One concrete number (hours, files, cost). What was at stake. No greeting. | at most 20 s, aim 15; at most 45 words, aim 35 | error over the limits; warning if no number |
| **PROMISE** | What was built, the one rule it was built under, what you will see. | under 25 s | warning |
| **STEP 1..n** (3 to 6) | One stage of the build each: what was asked or done, and what happened. Each gets a lower-third, so the video has visible structure. The heading must carry a name: `## STEP 2: First draft`. | one picture change about every 10 s | warning above 28 words on one picture |
| **THE BREAK** | What actually went wrong, at real speed, how it was found, how it was fixed. This is the content; a scripted AI channel can't fake it. Required. | at least a tenth of the runtime | missing = error; under 8% = warning |
| **PAYOFF** | The result with what it cost, how long it took, and what is still not right. | | |
| **NEXT** | One sentence on the next real build. Only promise what is already planned. | under 20 s | warning |

Order is enforced. For the `redesign` series, put the "before" shot in the HOOK and the "after" in
the PAYOFF, and use the steps for the three or four changes that made the difference.

### Script format

Markdown with a small front matter. Inside each `## ` beat, a shot starts with `SCREEN:` and then
has `VO:` (what the voice says, wrapped lines continue it), optional `ON-SCREEN:` (text drawn on
the picture) and `DUR:` seconds (for shots without voice, such as a sped-up build, or to hold a
shot longer than its voice line). `NOTE:` lines and `<!-- -->` comments are ignored. Every fact in
a `VO:` line carries a tag like `[S1]`, defined under `## SOURCES`:

```
S1: first-party | where it lives: repo path, commit, log, session note
S2: https://example.com/page | page title | accessed 2026-10-26
```

First-party sources are Markus's own work: they count as a source and they go in the description
as "My own work".

## What is checked, and why

**Hard rules (errors; nothing is emitted until they pass)**
- Beats present and in order; at least two steps; steps named. Structure is what keeps videos
  from becoming near-identical, and the break is what makes each one different.
- Every line of narration has a picture above it. A voice over nothing is the "slideshow"
  look; and it forces `shots.json` to be complete for the visuals stage.
- Every `[S#]` resolves; every source is `first-party | pointer` or an https URL with a title and
  access date. The brief's rule: facts checked, sources in the description.
- No leftover `TODO` / `TBD` / `[...]`, so an unfinished template can never be voiced.
- Banned words and openers from `BRAND.md` ("insane", "game-changer", "in today's video",
  "welcome back" and similar filler), and a hook that starts with a greeting.
- Front matter complete, including `synthetic` and `studio_ai_toggle`, so disclosure is decided
  at writing time, not at upload.

**House guidelines (warnings; judgement calls the linter can't make)**
- A number in the narration with no source tag. Numbers are where invented detail creeps in.
- Runtime outside ±20% of `target_minutes`, narration filling over 95% of the runtime (work
  should sometimes be shown without commentary), sentences over 28 words, titles over 70
  characters, sources that nothing cites.

## Why these numbers

- **Pace, 150 words per minute.** Professional narration is usually given as 140–160 wpm, with
  150–160 for audiobooks and slower (130–145) for instructional material. 150 is the default in
  the front matter; change `voice_wpm` once the real ElevenLabs voice is picked and measured.
  Sources: [PromptVO](https://www.promptvo.com/blogs/whats-an-average-speaking-rate-how-many-words-per-minute-wpm-is-average-when-reading-an-audiobook-or-giving-a-presentation),
  [Parlixa](https://www.parlixa.com/blog/words-per-minute-voice-over),
  [VoxBooster](https://voxbooster.com/blog/speech-rate-statistics-2026/). These are commercial
  voice-over and speech-coaching sites, so treat it as a sensible default, not a standard.
- **A hook of 15–20 seconds.** YouTube Studio's retention report has an "Intro" figure: the share
  of viewers still watching after 30 seconds. Rule-of-thumb targets seen in creator guides (about
  70% good, 80% exceptional, under 50% at 10–15 s means the hook isn't working) come from vendor
  blogs, not from YouTube, so they are used here as things to *look at* in the first real
  numbers, not as promises. Sources:
  [Teleprompter.com](https://www.teleprompter.com/blog/youtube-audience-retention),
  [TubeAnalytics](https://www.tubeanalytics.net/blog/youtube-video-hook-first-30-seconds).
  The weekly check of numbers (a later milestone) should replace these with the channel's own.
- **The break is a tenth of the runtime, a picture change every ~10 s, 3–6 steps.** These are
  house rules from the brand's "the break is the content" idea, not researched figures. Keep them
  until the retention graph of a real video says otherwise.

## Disclosure

The template makes this a decision in the front matter:

- `synthetic: voice | footage | voice+footage | none` sets the disclosure line in the
  description. The standing footer already says the narration is a synthetic voice.
- `studio_ai_toggle: yes | no` is whether YouTube's "AI use" setting (Studio > Attributes) must be
  ticked at upload. Source: YouTube Help, "Disclosing use of GenAI content"
  (support.google.com/youtube/answer/14328491), read 2026-11-11. The setting is required for
  AI-generated or altered content that seems realistic: a real person made to say or do something
  they didn't, altered footage of a real event or place, a realistic scene that didn't occur, and
  AI-generated music (listed among the "need to disclose" examples; "music that's the main focus"
  among the disclosure triggers). Not required: clearly unrealistic or animated content, minor
  edits, and production help such as AI-written outlines, scripts, titles, thumbnails, infographics
  and captions, audio repair, and cloning your own voice for voice-overs.
- A stock synthetic narrator (not a real person's voice) is not on either list. By the page it does
  not need the toggle; `yes` is harmless (disclosure alone doesn't limit audience or monetisation),
  so when unsure, say `yes`. The linter prints a reminder when it is `yes`.
- Music made by an AI music tool must be disclosed. Music synthesised by our own script (sine
  waves, no model, no samples) is not AI music. Footage, images and music stay original, licensed
  or generated.
- Monetisation is separate: YouTube's channel monetization policies (support.google.com/youtube/answer/1311392,
  read 2026-11-11; renamed "repetitious" to "inauthentic content" on 15 July 2025) expect content that is
  an original creation and not "mass-produced, generic, repetitive, or manipulative"; content that
  "looks like it's made with a template" or feels repetitive after several videos in a row is the
  risk. Similar patterns are allowed if the substance of each video differs. So each video needs its
  own research, source and point of view, and the look may repeat but the content may not.
- The rules move. Re-read the pages if the last read is more than a few months old.

## What the template does not do

- It doesn't write the script. Topic research and drafting are the pilot video's job; this is
  the container and the checks. The pilot should be a real build of Markus's, so every number in
  it is first-party and traceable.
- It doesn't judge whether a claim is true, only that each one is tagged and the tag resolves.
  Someone still has to open the sources.
- Timings are estimates. Don't cut the edit to them.
