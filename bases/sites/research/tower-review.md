# Tower website review (Aurelle Tower, Signature tier)

Reviewed 2026-12-07 against `PLAYBOOK.md`, `LOVABLE_LIBRARY.md` and the Solenne reels (`references/IMG_3474-3477.PNG`). `SCROLL_BAR.md` does not exist yet (only `references/scroll-bar/` screenshots), so it was not used. Page served from `kit/dev.mjs`, driven with Playwright Chromium at 1440, 768 and 390, scrolled the whole page in 80%-viewport beats, plus hover, wheel, reduced-motion and scripts-off runs. Scripts to repeat it: `research/tower-review/shoot.mjs`, `hover.mjs`, `seam.mjs`, `misc.mjs`, `sheet.py`. Screenshots are in `research/tower-review/img/`.

## Score

Ten criteria, 0 to 1 each: imagery realism, hero, type, scroll story, floor card, spacing, contrast, interaction polish, gaps/cropping, responsive.

| | Before | After (3 passes) |
|---|---|---|
| My own scoring (the most lenient grader, treat with caution) | 5.9 | 8.0 |
| Three independent art-director agents, stills only, no knowledge of my score | 4.1, 3.8, 4.8 | 6.4, 6.35, 6.15 |

The independent number is the one to trust. **The page did not reach 8/10.** It stopped after three passes. About 1.5 points are held down by things that need the render batch (illustrated rooms and plans under a photoreal tower), which is not approved to run. Motion cannot be judged from stills, so every score is for what is visible.

## Findings before the fix, ranked

1. **Drawn imagery looks fake.** The tower was a vector with random lit rectangles and blurred window blobs, scaled up to 1.9x in the climb. The skyline boxes and the rooms are flat vectors. This is the whole page's credibility. ![before hero](tower-review/img/before-hero.jpg) ![before climb](tower-review/img/before-climb.jpg) FIXED for the exterior (one AI render, see test image below). OPEN for the rooms, plans, amenities (render plan).
2. **Weak hero.** The 10vw headline ran across the tower, the tower sat dim at left of centre under a dark scrim, the crown went under the nav, the type was a Didot / Avenir fallback so it looked different on every machine. FIXED: two-line Instrument Serif headline left, tower right, word-by-word rise-in, tower given headroom under the nav.
3. **No hand-off.** Hero, a stat band and the climb were three separate pictures with hard cuts, and the climb was a zoom on one flat image. FIXED: the hero is now pinned and dollies from the whole tower to the lobby while the headline lifts away, and dissolves into the identical frame the climb starts on (`after-seam.jpg`). The facts band moved after the tower (`SECTIONS` order changed, test updated). Still a dolly plus scan line plus level counter, not a floor-by-floor light-up, so "scrubbed reveal" is only partly met.
4. **Floor card is plain.** Price only for available floors, no link to the floor, no plan preview. A reserved floor said only "Reserved". FIXED: leader line from the highlighted floor to the card, plan thumbnail, elevation, large accent price; a reserved or sold floor now says what that plan costs on the cheapest open floor (true to the data, never invents a price). OPEN: the band is a flat rectangle 14% wider than the facade.
5. **Generic and machine-dependent type.** FIXED: Instrument Serif (display) with Geist (body), both SIL OFL, self-hosted Latin woff2 in `aurelle/fonts/` (59 KB total), preloaded, with licence note. Also now inlined in the prerendered static page.
6. **Dead and weak hover states.** Ledger rows, amenity rows, scrolling felt native and abrupt. FIXED: row number slide and arrow nudge, amenity slide and accent, inertial wheel scroll (`tower/smooth.mjs`, about 90 lines, no library). Reduced-motion, touch, and scripts-off all stay native; inner scrollers (chat panel, wide tables) are not hijacked; anchors animate.
7. **Spacing.** Section padding of up to 130px both sides left 260px dead bands, and a 26-row ledger runs about three screens. Padding cut to 76px max. OPEN: the ledger is still long and has no tie back to the tower.
8. **Contrast.** The climb title and lede sat on the lit lower sky, the level label and elevation were 13px muted. FIXED partly: left scrim under the title, brighter HUD labels, room captions get a stronger gradient. OPEN: the lede is still weak where the sky is pale pink.
9. **Responsive.** At 768 the floor card landed on top of the tower and swallowed the click; at 390 the climb card hid a third of the facade and the hint pill was clipped by the chat pill. FIXED: card docks to the bottom when there is no room beside the tower, chapter card capped at three lines, hint pill wraps, concept tag hidden on phones (the imagery line carries the same words). OPEN: nav has no menu below 1000px (Book a Call only).
10. **Reveal safety (strength, kept).** Nothing was hidden before JS ran and 0 reveal blocks stay hidden after a full scroll at all three widths, reduced motion shows everything, scripts-off prerender is complete. Checked again after the changes.

## Still open after three passes

- Interiors, plans and amenities are illustrated placeholders (largest gap to the Solenne reel, which has real room views). Needs the render batch.
- The AI tower is about 27 visible floors against 26 residence floors, so floor bands are calibrated by hand (`hero.tower.edges`) and drift by up to about half a floor in places. A real client render needs the same calibration; do it by measuring the image.
- Facade is a soft repeating window grid (AI tell). Prompt for varied balconies and a stronger crown on the batch.
- Highlight band shape, hint pill sits on the lobby, nav menu on small screens, long ledger.

## What changed (code)

All in `kit/public/explorer/tower/` plus the Aurelle data and one test line each in two test files.
- `landing.mjs`: hero markup (pinned stage, word spans, scroll cue), tower scan line and leader line, sky headroom, section order, new copy strings, fonts inlined and preloaded in the static document.
- `tower.mjs`: shared camera, hero dolly and hand-off, card with price, thumbnail and leader, dock fallback, smooth scroll start.
- `tower.css`: hero, hand-off, card, HUD, scan line, scrim, hover states, mobile rules, reduced-motion and print.
- `smooth.mjs` (new): inertial wheel scroll.
- `aurelle/`: `img/hero.jpg` (the test render, 378 KB), `fonts/` (3 woff2 plus `LICENSES.txt`), `property.json` (hero image, tower zone and 30 floor edges, fonts, section order, honest imagery label: "AI-generated exterior, illustrated interiors").
- Tests: `tower.test.mjs` expects the new section order; `explorer.test.mjs` points the placeholder-drawing test at an `.svg` hero path (the demo's real hero is a JPG now).

## Render plan (priced, nothing here run except the one test image)

Credit price: $0.049 (from `docs/higgsfield_spend.jsonl`). Prices below are quotes from `estimate_image_cost`, no generation. Model for every shot: `gpt_image_2_6` (the default photo model, and the one the test used), 16:9.

Quotes taken: 1k medium 1 credit; 1k high 1.25; 2k medium 1.75; 2k high 2; 4k high 3.25. Alternatives at 2k: Cinema Studio 2.5 is 2, Nano Banana Pro is 2 (4k: 4), so no price reason to switch.

| # | Shot | Size and quality | Credits | USD |
|---|---|---|---|---|
| 1 | Hero tower, blue-hour dusk (DONE as test, job `2d30f313`) | 2k high | 2 (spent) | 0.10 |
| 2 | Crown / sky terrace at dusk | 2k high | 2 | 0.10 |
| 3 | Facade and balcony close-up | 2k high | 2 | 0.10 |
| 4 | Stone podium and motor court entrance | 2k high | 2 | 0.10 |
| 5 | Tower and harbor reflection, night | 2k high | 2 | 0.10 |
| 6 | Lobby, double height with concierge desk | 2k high | 2 | 0.10 |
| 7 to 9 | Amenities: Residents' Club, Sky Terrace, Concierge | 2k high, 3 shots | 6 | 0.29 |
| 10 to 22 | Room interiors: Quay A living, kitchen, primary, bath (4); Meridian B same (4); Crown P library, living, kitchen, primary, bath (5) | 2k medium, 13 shots | 22.75 | 1.11 |
| | **New shots (22), one pass** | | **38.75** | **1.90** |
| | Allowance for two re-rolls per shot | | 77.5 | 3.80 |
| | 4K finals for 4 approved shots (3.25 each, only after Markus picks them) | 4k high | 13 | 0.64 |
| | **Worst case total** | | **about 91** | **about $4.50 of the $15 cap** |

Plates (the isometric floor plans) stay as drawings; a real client supplies its plans. Plan to pass each type's approved living room as an `image_references` item for its other rooms so the materials match; quote that first, references can raise the price. After each tower image, measure the tower and floor bands in the picture and update `hero.tower` (x, y, edges) before it goes live. Log every call to `docs/higgsfield_spend.jsonl` (the repo's spend log; there is no `spend.jsonl`).

## Test image result

One image, `gpt_image_2_6`, 16:9, high, 2k, quoted 2 credits first ($0.098, under the $1 limit), logged, job `2d30f313-84b0-417f-a860-4b052094f6d0`, 2688 x 1520. Prompt: straight-on elevation of a slender 29-storey glass tower with a stepped crown on a calm harbor at blue hour, regular floor plates, a few warm windows, lit stone podium with palms, mirror water, violet-to-peach sky, no people, no text.

![test hero](tower-review/img/render-test-hero.jpg)

**It clearly beats the drawn placeholder.** It reads as a photograph at a glance, the lit podium, water reflection and sky grade carry the mood, and it is now the live hero (installed as `aurelle/img/hero.jpg`, 2560 x 1440, 378 KB). Weaknesses: the facade is a soft repeating grid (about 27 floors against the 26 in the data), the crown is simple, and detail softens past 1.5x zoom, which the climb reaches at 1.9x (a 4K final would fix that). The 2688 px original is kept at `/tmp/aurelle-hero-test-2688.png` and is also at the job's Higgsfield URL.
