# The walkthrough method (what Markus wants)

A walkthrough is NOT a zoom on each photo. It is one continuous camera that
travels from room to room. Method, from the Nano Banana + Kling tutorial Markus
supplied (2026-12-06):

1. Stills first. A set of consistent still images of the SAME property, each from
   a new camera position (exterior, living, open plan, dining, kitchen, kitchen
   detail, wide living, patio, rear lawn, aerial).
2. Transitions between neighbouring stills. Each clip uses still N as the START
   frame and still N+1 as the END frame, with a short camera-move prompt. The
   model invents the travel between them, so the move reads as one flowing walk.
3. Stitch the clips in order (ffmpeg). Cut on matching motion, not on a dissolve.

## Two sources of stills

- Real listing: the agent's own photos, in walking order. Never invent rooms.
  Pair them by adjacency (exterior > entry > living > kitchen ...). Where two
  photos are not neighbours, hard cut instead of forcing a transition.
- Demo / outreach sample: AI-generated property (no rights problem). Label it AI.
  Generate with Nano Banana, feeding the previous image as the reference so the
  house stays the same house. Prompt per image: preserve the same design identity,
  then describe the NEW camera position and the focal subject, ending with
  "ultra-realistic luxury real estate photography, realistic shadows, no people,
  no text, no logos, no watermark", plus a negative prompt naming what must not
  appear (the previous room as main subject, distorted windows, CGI look).

## Camera-move prompts for the transition clips (verbatim from the tutorial)

- Forward: "The camera moves forward into the space, revealing the interior,
  smooth motion, stable camera, seamless blend between frames."
- Right: "The camera moves to the right, maintaining smooth motion and stable
  framing, seamless blend."
- Up: "The camera moves upward, smoothly revealing the next perspective, stable
  and cinematic."
- Turn: "The camera turns while transitioning to the next frame, maintaining
  smooth motion and continuity."

## Image sequence template (10 stills, 9:16 or 16:9)

1 front exterior arrival, 2 main living reveal, 3 wide open plan, 4 dining and
stairs, 5 kitchen straight-on hero, 6 kitchen island detail (closer, angled),
7 wide living from behind the sofa, 8 covered patio, 9 rear lawn wide, 10 aerial
with pool. Each uses the previous (or the named earlier) image as the reference.

## Money (Higgsfield Plus, monthly, 1 credit about 4.9 cents; checked 2026-12-06)

Model `kling_o3_flf` (Kling 3.0 Omni Frames; `--start-image`, `--end-image`):
- std 5s: 5 credits, about 0.25 dollars
- pro 5s: 6.25 credits, about 0.31 dollars
- 4k 5s: 30 credits, about 1.47 dollars
Stills: `nano_banana_2_1` 1.5 credits, `nano_banana_pro` 2 credits.

Efficient route: make the stills, run every transition at pro, watch the whole
cut, and re-render ONLY approved transitions at 4k. Ten stills = nine transitions:
about 56 credits (2.75 dollars) at pro, about 270 credits (13 dollars) all in 4k.
Check `higgsfield generate cost` before every call; log every paid call.
