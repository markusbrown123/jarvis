# True portrait clips (9:16 made by the model) vs the sliding window

Status 2026-12-08: built and quoted, NOT bought. It needs Markus's verdict that the sliding
window reads weak on his phone, plus a yes and a cap. Nothing here spends anything unless
`--go` is passed.

## The two ways to get a vertical cut

| | Sliding window (done, free) | True portrait clips (this file) |
|---|---|---|
| What it is | The 16:9 Kling clip, cropped to 9:16; the crop window slides across it (`edit.py`, `plan_pans`) | Portrait start and end stills, then Kling start/end-frame at `aspect_ratio 9:16`, so the model plans the camera move for a tall frame |
| Cost per pair | 0 | 1.5 + 1.5 credits for the two stills (shared where pairs chain) + 6.25 for the clip |
| What the viewer sees | About 32% of the width (9:16 / 16:9 = 0.316); the move is a pan over what was already shot | The whole vertical frame is the model's own view: ceiling, floor and depth composed for the tall shape |
| Risk | None, the clip is already approved | The new stills can drift from the landscape ones (furniture moved, a door added); new Kling clips can break like several landscape ones did (see the pair checks in `out/demo-property/listing.json`) |

## What was built (all free, tested)

- `transitions.py --aspect 9:16`: asks Kling (`kling_o3_flf`, CLI param `--aspect_ratio`, values 16:9, 9:16, 1:1, from `higgsfield model get kling_o3_flf`) for a portrait clip. The default 16:9 leaves the command line byte-identical to before (test). Output goes to `<out>-9x16`; the free crossfade control is portrait-sized too.
- `portrait.py plan | stills | sheet | compare`:
  - `plan`: free quote for the chosen pairs (stills and clips).
  - `stills --go --max-credits N`: PAID. Recomposes each landscape still as a 9:16 still of the same view with Nano Banana 2.1 (the landscape still is passed as the image reference; the prompt says same camera position, same objects and light, extend up and down, add nothing). Resumable; every job is logged to `spend.jsonl` the moment it exists; it stops before a still that would pass the cap. Output: `out/<listing>/portrait/stills/`.
  - `sheet`: free contact sheet, landscape still beside its portrait still, to check "same view" before any clip is bought.
  - `compare`: free, phone-sized side-by-side per pair: left the sliding-window cut of the landscape clip, right the true portrait clip; the AI label is burned into both halves.
- `tests/test_portrait.py` (7 tests, stand-in CLI, no spend): stills needed, plan buys nothing, dry run buys nothing, cap and ledger, resume does not rebuy, 9:16 flag present and 16:9 unchanged, sheet and compare produce a 1080x960 file.

## Price, quoted free on 2026-12-08 (`higgsfield generate cost`)

| Item | Credits | Dollars (at $0.049) |
|---|---|---|
| Portrait still, nano_banana_2_1, 1k, 9:16, with a reference image | 1.5 each | 0.07 |
| Kling clip, pro, 5 s, 9:16, sound off | 6.25 each (same as 16:9) | 0.31 |

Recommended first test, the two best-scoring demo pairs (t-02 porch to entry hall, audit score 7; t-03 entry hall to living room, score 8). They chain, so the entry-hall still is shared:

- 3 portrait stills = 4.5 credits, 2 clips = 12.5 credits, **17 credits = $0.83** with no retries.
- Suggested cap: **$1.00 (about 20 credits)**, which leaves room for one re-roll of a still.
- All seven clips of the finished demo cut would be about 54 credits (about $2.65), but only the pairs that pass the pair gate are offered, so do not buy past the test until it reads better than the slide.

## Steps once Markus says yes and a cap

```
cd /Users/markus/jarvis/bases/realestate
python3 portrait.py stills  --listing out/demo-property/listing.json --stills out/demo-property/stills --pairs 2,3 --max-credits 5 --go
python3 portrait.py sheet   --listing out/demo-property/listing.json --stills out/demo-property/stills --pairs 2,3
#   look at out/demo-property/portrait/sheet.jpg: same room, same furniture? If a still drifted, redo only that one.
python3 transitions.py run  --listing out/demo-property/listing.json --photos out/demo-property/portrait/stills --aspect 9:16 --only 2,3 --max-credits 13 --go
python3 portrait.py compare --listing out/demo-property/listing.json --stills out/demo-property/stills \
        --clips out/demo-property/transitions/kling_o3_flf --portrait-clips out/demo-property/transitions-9x16/kling_o3_flf --pairs 2,3
```

Then `open -a "QuickTime Player" out/demo-property/transitions-9x16/compare/t-03-slide-left-portrait-right.mp4`
(Markus cannot press play on a blade; QuickTime on the Mac is where it plays).

## How to judge the result

Count it as better only if all three hold, watched on the phone-sized file:
1. The right-hand clip is the same room as the left (the sheet check passed: no new furniture or doors).
2. The camera move has travel (the room opens, the doorway is passed) rather than a push-in; judge it frame by frame as in `out/demo-property/TRANSITION_AUDIT.md`.
3. It does not break where the landscape clip held up (no smears, no object-count changes).

If it is not clearly better, keep the sliding window: it costs nothing and is already built in.

## Decisions made without Markus

- The pair gate is not bypassed: portrait pairs use the landscape listing, whose `pair_checks` for t-02 and t-03 are audited-good. The gate still refuses the pairs that failed audit, so those are not offered.
- Nano Banana recompose rather than outpaint for the stills: outpaint extends the sides of an existing frame, and here the frame must grow up and down while the sides narrow. The CLI has `outpaint` and `flux_2_pro_outpaint`; neither was priced. Worth a free quote if the recompose drifts.
- The compare files carry the AI-generated sample label; the portrait stills are raw inputs and stay internal like the landscape ones.
