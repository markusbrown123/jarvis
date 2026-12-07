# Ridge Rd walkthrough: what was wrong, what changes (one page for Markus)

Written 2026-12-07. Nothing was paid for, nothing sent. Full playbook: `WALKTHROUGH_METHOD.md`.

## You were right
The file you watched, `~/RealEstate/Inbox/ridge-rd/walkthrough/walkthrough-16x9.mp4`, contains no AI video at all: eleven 3-second zooms on still photos. The crossfade "draft" next to it is also just stills. The real Kling clips sat in separate folders under `bases/realestate/out/ridge-rd/`, and even those were weak.

## The three biggest causes
1. **Most photo pairs could not make a walk.** Of 10 Kling clips only 3 were true room-to-room moves. 4 were the same room from another angle (the model can only turn or push in), one needed a 180 degree turn, and 3 joined rooms that do not touch, so the model dissolved through a wall (the powder-room wall peels like a curtain, the sitting room ghost-fades into the billiard room). With 11 photos there was no in-between view, and the tutorial's fix, making that missing view with Nano Banana, was never done.
2. **Weak prompts, too little time.** Every clip got the tutorial's one generic line plus "keep the same room and the same furniture", which fights a move into another room. Nothing named the path, the doorway or the parallax, and 5 seconds had to cover 3-10 metres.
3. **Bad seams, and the wrong file shown.** Clips end 0.70-0.84 similarity away from their end photo, then the next clip starts on the real photo, so every join pops. On top of that, the Furman listing contained every photo twice, so half its clips would start and end on the identical image (fixed).

## What changes
- Only pairs one real walking move apart (2-6 m, through a real opening, under 60 degrees of turn). Otherwise a generated bridge still (Nano Banana, 2 credits, labelled AI) or a free hard cut.
- Prompt templates per move (doorway, hallway glide, view reveal, exterior approach), each with path, "clear parallax", "rigid straight walls", eye level, no zoom words. All new prompts are written and checked (`shotlists/ridge-rd-v3.json`, `furman-st-v3.json`).
- The exterior walk is one 8 s clip ending on photo-03, which faces into the house, so there is no 180 degree turn.
- Clips are chained from the previous clip's last frame when the seam is off; no dissolves.
- Reuse what is already bought: the hall glide (v2 t-03, a real forward move) and the study moves.
- I score every clip out of 10 (checklist in the playbook), and you see nothing under 7.

## Cost of the Ridge Rd redo (free quotes, 1 credit = $0.049)
| Part | Credits | USD |
|---|---|---|
| Core walk: exterior to hall (8 s), hall to arch, arch into family room, plus 2 bridge candidates | 26.5 | 1.30 |
| Feature rooms (sunroom, billiard room) and one optional turn | 18.75 | 0.92 |
| Upscale 7 approved clips | about 17.5 | 0.86 |
| **Expected total** | **about 63** | **about 3.07** |
| Reruns (5 allowed) | 31 | 1.53 |
| One test of Kling 4.0 on the hardest move | 18.75 | 0.92 |

**Proposed cap: 120 credits ($5.88).** Balance is 473.55 credits. Your earlier $4 cap on Ridge Rd is used up (81.25 credits, $3.98), so this needs a fresh yes. Furman St redo would be about 56 credits ($2.77) with its own cap of 90.

## Honest limits
- The new prompts and bridge stills are untested until you approve the spend. Same-room photos still cannot become a walk; kitchen, dining and bedrooms have no photos, so ask the agent for them (a 30-second phone walk-through would let us copy a real camera path).
- Photos belong to the listing agent: sample use only, not for outreach.

## Needs you
One yes with a cap (suggest 120 credits) to run the Ridge Rd redo.
