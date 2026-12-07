# The walkthrough playbook (rewritten 2026-12-07 after the Ridge Rd "just zooms" verdict)

A walkthrough is ONE camera that physically travels through the property:
forward through doors, down halls, around corners, out to the view. It is made
from real camera-travel clips between genuinely different viewpoints, never
from zooms, pans, push-ins or crossfades on stills. Ken Burns and crossfade
drafts are internal previews only and must never be shown as "the walkthrough".

Nothing in this file has been paid for yet. All credit figures below are free
quotes from `higgsfield generate cost` taken 2026-12-07 (1 credit = $0.049,
Higgsfield Plus; balance 473.55 credits when quoted).

---------------------------------------------------------------------------
## 1. What Markus gave me, and the exact instructions in it

Full texts are saved in `sources/`. Nothing else was found: no video files,
and the reference images in `bases/sites/references` (IMG_3474-3477) are for
the building explorer, not for walkthroughs. The Downloads screenshots from
Dec 6 are unrelated (a phone error screen, a shopping video).

### A. Nano Banana + Kling 01 tutorial (`sources/nano-banana-kling-tutorial-prompts.txt`)
Stated aim: "structure your prompts, keep visual consistency across scenes, and
convert still images into smooth camera movements that feel like a real
architectural walkthrough ... building the base interior scene with Nano Banana,
generating variations like top-down layouts and detail shots, and then
stitching everything together using Kling 01 to create seamless motion
transitions."

Step by step, as the tutorial does it:
1. Make a base scene still with the image model (prompts 1-2: model villa on a desk, then "camera physically inside the room, eye-level perspective").
2. Make VARIATIONS of the same house from NEW camera positions (prompts 3-5: top-down, living room, close detail). Each new still is generated with the previous still uploaded as the reference, and the prompt says "preserve the identity of the same home" then describes only the new camera position and focal subject.
3. Ten-still template: 1 front exterior, 2 living reveal, 3 wide open plan, 4 dining and stairs, 5 kitchen straight-on, 6 kitchen island close and angled, 7 wide living from behind the sofa, 8 covered patio, 9 rear lawn wide, 10 aerial with pool. The prompts use a negative list ("different house, distorted windows, CGI look") and end "ultra-realistic luxury real estate photography, realistic shadows, no people, no text, no logos".
4. Each transition clip uses still N as START frame and still N+1 as END frame plus ONE short camera line (prompts 6-9, verbatim): forward "The camera moves forward into the space, revealing the interior, smooth motion, stable camera, seamless blend between frames"; right "The camera moves to the right, maintaining smooth motion and stable framing, seamless blend"; up "The camera moves upward, smoothly revealing the next perspective, stable and cinematic"; turn "The camera turns while transitioning to the next frame, maintaining smooth motion and continuity".
5. Stitch the clips in order.

The key thing the tutorial does that my earlier runs did not: every still is a
NEW viewpoint 2-6 m along one believable path from the last one, and where the
real house has no picture of that spot, it generates one.

### B. Lovart AI tour transcript (`sources/lovart-ai-tour-transcript.txt`)
1. Exterior render as the START frame, a generated interior render (same style, via Nano Banana or GPT image) as the END frame, one video, 9:16, 10 s, Seedance 2.0: a smooth transition from outside into the interior.
2. Fix furniture with a "move object" edit and get new angles with a "multi-angle" tool (rotate a 3D cube, get a new render of the room from that viewpoint), then use the updated render as the next input.
3. Chain a 10 s video per step (agent walks upstairs), then brand kit and a property website from the assets.

Takeaway: the exterior-to-interior move is ONE clip from a doorstep-level start
frame to an inside end frame; new viewpoints are generated, not hoped for.

### C. Markus's own rules (BRIEF.md, From Markus)
Only real Higgsfield Kling camera moves, no zooms, no crossfades; drive
Higgsfield with typed prompts; review frame by frame and score honestly, never
show under his 7 out of 10; price first, log every call, no spend above his
approved cap.

---------------------------------------------------------------------------
## 2. Why the Ridge Rd walkthrough read as zooms (diagnosis, from the frames)

Files looked at: the three Ridge Rd cuts, the 10 bought clips `out/ridge-rd/transitions/kling_o3_flf/t-01..10.mp4`
(v1) and the 3 door-aware retries `out/ridge-rd/v2/kling_o3_flf/t-01..03.mp4` (v2).
Five frames pulled from every clip and looked at one by one.

The three biggest causes:
1. **What he watched had no model video in it.** `~/RealEstate/Inbox/ridge-rd/walkthrough/walkthrough-16x9.mp4` (33 s) is eleven 3 s Ken Burns push-ins on stills; the `-draft` beside it (49 s) is ten ffmpeg crossfades. The real Kling clips lived only in `out/ridge-rd/cut-kling*` folders. So the verdict "just zooms" was literally correct for the file shown.
2. **Most photo pairs could not become a walk.** Of 10 clips: 3 are real room-to-room moves (t-01 lawn to hall, t-04 hall to study, t-09 family room to sitting room); 4 are the SAME room from another angle (t-02, t-03, t-05, t-08), which can only turn or push in, and t-02 is a 180 degree turn (photo-02 faces the front door, photo-03 faces the opposite way); 3 join rooms that do not touch (t-06, t-07, t-10), so the model dissolves through a wall: t-06 ghosts the desk into the tiles, t-07 peels the tiled wall like a curtain, t-10 ghost-fades mid-clip. With 11 sparse photos there was never an in-between viewpoint, and the tutorial's fix (generate the in-between still) was never used.
3. **Weak prompts and short clips, then bad seams.** Every clip got the tutorial's one-line move ("moves forward into the space, revealing the interior...") plus a suffix telling the model to "keep the same room and the same furniture", which fights a room-to-room move. Nothing named the path, the doorway, what the camera passes, or the parallax; every clip was 5 s for 3-10 m of travel (the model smears or dissolves when the distance is too big for the time). Clips also end 0.70-0.84 SSIM away from their end photo and the next clip opens on the real photo, so every join pops (t-01 to t-02 0.59, t-03 to t-04 0.62, t-02 to t-03 0.71; good joins only 0.94-0.97).

Smaller causes: v2 t-01 still smears a pillar into a blob at 75 % and the v1 t-01 frame at 75 % has a motion-smeared plant; v2 t-02 smears the whole frame mid-turn; the Furman St listing file lists every photo twice (`p01.jpg` and `p01.webp`, same image to within 1/255), so every other pair was "start frame = end frame" with no travel possible. Fixed 2026-12-07 in `walkthrough.py` (`photos_in` drops a .webp that has a same-name .jpg/.png); Furman now reads 17 photos instead of 34.

What was NOT the problem: the clips themselves move smoothly (jump 1.2-2.2x, 24 fps, 5.04 s, 1764x1176 pro). v2 t-03 (hall glide) is a genuine forward travel with parallax and is reused below.

---------------------------------------------------------------------------
## 3. Options on Higgsfield today (listing and free quotes, 2026-12-07)

All per 5 s clip with a start and an end image unless noted.

| Model | Start/end | Credits (5 s) | Use |
|---|---|---|---|
| `kling_o3_flf` Kling 3.0 Omni Frames, mode std | yes | 5 (1.0/s) | cheap tests of a prompt |
| same, mode pro | yes | 6.25 (1.25/s; 8 s = 10, 10 s = 12.5) | the workhorse, already proven on this house |
| same, mode 4k | yes | 30 | native 4K, only for a final shot with no upscale route |
| `kling3_0` Kling v3.0 | yes | 8.75 | alternative, not tested |
| `kling4_0` Kling 4.0, 1080p | yes (`--mode image-to-video`) | 18.75 (8 s = 30) | A/B on the hardest move only |
| `seedance_2_0` / `seedance_2_5` 1080p | yes (`omni_reference`) | 60 / 80 | too dear for per-room moves |
| `realtor_studio_video_lite` | yes, 1080p | 12.5 | not recommended: twice pro's price, untested on this method |
| `kling_o3_image_reference` | refs, no frames | n/q | consistency refs, not travel |
| Genjutsu / `kling3_0_motion_control` | copies a reference video's camera move | not quoted | upgrade path: if the agent sends a phone walk-through, copy its real camera path |
| Cinema Studio 4.0 (`cinematic_studio_video_4_0`) | start/end via omni reference | not quoted | camera presets and lens settings; third-party notes list Dolly In/Out/Left/Right, Through Object In/Out, Crane Down, Robo Arm; unverified here |
| Property Studio | floor plan only, not photos | 1,500-2,000 per tour (about $73-98) | not for real listings: it builds a synthetic furnished model |
| stills: `nano_banana_2_1` | | 1.5 (1k), 2 (2k) | bridge stills |
| stills: `nano_banana_pro` / `gpt_image_2_6` | | 2 / 0.75 | alternate bridge candidates |
| `3d_jutsu_angles` | new angle of a room from one image | 2.5 (quote with a ref image) | Higgsfield's multi-angle; untested, try as a second bridge candidate |
| `video_upscale` | | 2 (quoted on a 5 s v2 clip) | finish approved clips; CONFIRM output size on one clip before relying on it |

What the research says (third-party sources, cited at the bottom):
- Start/end frames "interpolate a camera path ... which reads like a real walkthrough move" (michydev), but only if the two frames are a believable move apart; match perspective and camera height, and do not make the frames too similar (Kling 3.0 guides, visualizee).
- One camera instruction plus one atmosphere detail; never re-describe the furniture; one primary move per clip; stacked moves ("dolly in while orbiting") give motion that does not match the words (michydev, atlascloud, OSideMedia).
- Three failures AI repeats in interiors: vertical distortion of wall edges and door frames, parallax inversion (foreground must move faster than background), light-temperature drift (aivideobootcamp). So the prompts name parallax and rigid walls.
- Duration: "a 10 second AI clip starts to expose artifacts; a 4 second clip almost never does" (michydev). Plan 4-6 s per move and add a waypoint still instead of lengthening; the only 8 s clip in the Ridge plan is the exterior approach.
- Reference-driven motion (a real 5 s camera move copied onto your start frame) removes prompt-only path planning errors (aivideobootcamp on Seedance; Higgsfield Genjutsu/Kling motion control is the on-platform equivalent).

---------------------------------------------------------------------------
## 4. The playbook (steps, in order)

Step 0. Intake. Real listing photos in `~/RealEstate/Inbox/<id>/`, outside git. Drop duplicates (jpg+webp). Never invent rooms. Remember: the listing agent owns the photos; sample use is internal until the agent says yes.

Step 1. Map the property (free). Run `python3 layout.py` for rooms and openings (Ridge Rd output: `out/ridge-rd/layout/floorplan.png`). Read a floor plan if the listing has one (Furman has p12). Write the walking route as a list: room A, opening, room B, opening, ...

Step 2. Choose pairs that are one physical move apart. A pair passes only if ALL are true:
- the camera travels 2-6 m along a clear path (through an opening it can really pass through);
- the turn between the two views is under about 60 degrees (more: add a bridge still or hard cut);
- at least a third of the end frame is new content not visible in the start frame (so something has to be revealed, not zoomed to);
- same camera height (about 1.5 m, eye level) and the same light.
Anything else: insert a bridge still (step 4) or make a HARD CUT (free). Never ask the model to cross a wall, never ask for a 180 degree turn.

Step 3. Pick a role for every photo. Walk shots (the chain), feature shots (a room with a single photo: one sideways glide past a foreground object so parallax shows depth; never a forward push into the photo), reuse (already bought and passed review), left out (no path, or not the unit).

Step 4. Make bridge stills where the real house has no picture of the in-between spot. Nano Banana 2.1 at 2k (2 credits), with BOTH neighbouring real photos as image references, two candidates per bridge. Template:
"Using the reference images, create a photorealistic [3:2] interior photo of this exact house, from a camera standing [in the archway between the entry hall and the family room] at eye level (1.5 m), looking [into the family room]. This is the in-between viewpoint on the walking path from reference 1 to reference 2. Preserve exactly the same architecture, ceiling height, window style, floor, wall colour, furniture, art and lighting as in the references; add nothing. Ultra-realistic real estate photography, no people, no text, no logos, no watermark. Negative: different house, redesigned room, extra furniture, warped door frame, CGI look."
A bridge is an AI-made viewpoint of a real room: label it so to the agent and wherever the platform or MLS requires it (BRIEF.md rules). Review it against the photos before any clip uses it; reject it if it adds, moves or restyles anything.

Step 5. Write the clip prompt from a template (section 5). Rules: one primary move; name the path and what the camera passes; say "parallax"; say rigid straight walls; say eye level; no "zoom", "push-in", "orbit while", "dolly in" (transitions.py rejects zoom words and requires a travel word); do not describe the furniture; add the KEEP line (done automatically).

Step 6. Price, then a cheap test. Run `python3 transitions.py plan` (free quote). Generate each hard move once at pro (6.25 for 5 s). Only if a prompt is in doubt, test the idea at std first (5). Log every call in `spend.jsonl`. Never run without Markus's yes and a stated cap.

Step 7. Review every clip yourself (section 7) before anything else. Extract 8 frames per clip (`ffmpeg -i clip.mp4 -vf "select=not(mod(n\,15))" -vsync vfr fr-%02d.jpg`), look at all of them, and compute the QC numbers (`python3 transitions.py qc`). Fail: re-prompt once with a more specific path, then change the pair (add a bridge or cut). Do not buy a third try on the same pair.

Step 8. Seams. If a clip's last frame is under 0.85 SSIM of its end photo, build the next clip from that clip's ACTUAL last frame as its start (`ffmpeg -sseof -0.12 -i t-03.mp4 -frames:v 1 last.png`), keeping the real photo as the end. Cut between clips on motion, forward into forward, never a dissolve. A hard cut between rooms is only allowed where the plan marks one, and should land on a similar composition (match cut).

Step 9. Finish only approved shots. `video_upscale` (2 credits per 5 s clip quoted) on clips that scored 7 or more, then check one upscaled clip frame against the original for detail and no new artifacts. Native `mode 4k` costs 30 per 5 s, so use it only if the upscale looks worse.

Step 10. Assemble and score the whole cut (section 7), 16:9 master first. 9:16 needs its own framing (a centre crop of a walk loses the sides of every doorway); do it as a separate pass after the 16:9 passes.

Step 11. Only then does Markus see it, through the review page, with the score sheet.

---------------------------------------------------------------------------
## 5. Prompt templates per move

Always: eye level (about 1.5 m, "steadicam", "walking pace"), ONE primary move, the path in plain words, what the camera passes, "clear parallax", "walls and door frames stay straight and rigid", "fixed focal length, no cut, no dissolve". The KEEP line is appended by `transitions.py`. Replace the [brackets].

**A. Room to room through a doorway** (the hardest; use a bridge if the doorway is not in the start photo)
"Eye-level steadicam walk at walking pace. The camera moves forward toward the [arched opening on the right], passes through it without stopping and keeps travelling until the [family room] opens ahead with [the fireplace wall and the French windows]. The opening's edge slides past the lens with clear parallax between the near [arch] and the far [sofas]; walls and door frames stay straight and rigid. One continuous move, fixed focal length, no cut, no dissolve."

**B. Glide down a hallway / along a room**
"Eye-level steadicam glide at walking pace, moving forward along the [hall] past the [bench] and the [painting] on the left while the [staircase] falls away on the right, until the [archway] at the far end is level with the camera. The painting wall slides across the frame much faster than the far rooms. One continuous move, fixed focal length, no cut, no dissolve."

**C. Reveal of the view / a feature room with one photo (lateral slide, never a push-in)**
"The camera glides slowly to the [right] at eye level, about two metres, past the [glass table and chairs] in the foreground; the foreground moves across the frame faster than the [windows and the view] behind, so the depth of the room is clear. Steady gimbal, fixed focal length, no cut, no dissolve."

**D. Exterior approach into the house (8 s, one clip)**
"Eye-level steadicam walk, about 1.5 metres high, one continuous forward move at walking pace. The camera advances along the [drive] toward the [house], walks up the [front steps], passes between the [porch columns], goes through the open front door and keeps travelling into the [entry hall] until the [staircase and painting] fill the sides of the frame. The door frame and columns slide past the lens edges with clear parallax; walls, columns and stairs stay straight and rigid. Fixed focal length, no cut, no dissolve."

**E. Corner turn into a side room** (turn under 60 degrees, otherwise bridge)
"Eye-level steadicam walk at walking pace. The camera walks forward and turns gently [left] through the [door] into the [study], passing the door frame, until the [desk and the large artwork] are ahead. The door frame slides past the lens with clear parallax; walls stay straight and rigid. One continuous move, fixed focal length, no cut, no dissolve."

**F. Same-room second angle (avoid; use only if it scores 7)**
"The camera glides [left to right] at chest height around the [desk], keeping the [artwork] in view, so the near edge of the desk crosses the frame faster than the far wall. One continuous move, fixed focal length, no cut, no dissolve."

Words to avoid, because the model does what they say: "zoom", "push in", "punch in", "reveal the interior" with no path, "seamless blend between frames" (it invites a dissolve), "keep the same room" on a room-to-room move.

---------------------------------------------------------------------------
## 6. Shot lists, redone (machine-readable: `shotlists/ridge-rd-v3.json`, `shotlists/furman-st-v3.json`)

Prices are free quotes. Bridge stills: Nano Banana 2.1 at 2k, 2 credits each, two candidates per bridge.

### Ridge Rd, Rumson NJ (11 real photos; the plan uses 9)
Route: lawn, front door, entry hall, hall far end, arch, family room, then feature rooms by hard cut.

| # | Move | From to | Type | Credits | Status |
|---|---|---|---|---|---|
| R1 | lawn, steps, door, into hall | photo-01 to photo-03 | D, 8 s pro | 10 | new (v1/v2 went to photo-02 and needed a 180 degree turn; photo-03 faces inward, so the whole walk is forward) |
| R2 | hall glide | photo-03 to photo-04 | B | 0 | reuse v2 t-03 (genuine forward travel); rerun 6.25 only if review fails |
| B2 | bridge: stand in the arch, look into the family room | refs photo-04 and photo-08 | image | 4 | new, 2 candidates |
| R3 | hall to the arch | photo-04 to bridge-02 | A, 5 s pro | 6.25 | new |
| R4 | arch into the family room | bridge-02 to photo-08 | B, 5 s pro | 6.25 | new |
| R5 | turn to the fireplace wall | photo-08 to photo-09 | same room | 6.25 | optional, drop unless 7+ |
| R6 | sunroom feature | photo-10 (hard cut in) | C, 5 s pro | 6.25 | new; no verified opening to this room, so cut |
| R7 | billiard feature | photo-11 (hard cut in) | C, 5 s pro | 6.25 | new, same reason |
| Study (extended cut) | hall to study, desk arc | photo-04 to 05 to 06 | E, F | 0 | reuse v1 t-04 (real move) and t-05 (keep only if it scores 7) |

Left out: photo-02 (faces the door), photo-07 (powder room, no path). Coverage the listing lacks: kitchen, dining room, bedrooms (5 beds, 7 baths listed, none photographed); ask the agent.

Quote, Ridge Rd redo:
- Core walk, R1 + R3 + R4 + bridge: 10 + 6.25 + 6.25 + 4 = **26.5 credits ($1.30)**
- Plus feature rooms R6, R7: +12.5 = 39 ($1.91). Plus optional R5: 45.25 credits (**$2.22**), all 6 new clips + bridge, R2 and study reused.
- Finish approved clips with `video_upscale` (about 2-2.5 each, 7 clips): about 17.5 credits ($0.86). Full finished 16:9 cut: about **63 credits ($3.07)**.
- Retries: allow 5 reruns at 6.25 = 31 credits ($1.53).
- One A/B on the hardest move (R3) at `kling4_0` 1080p 5 s = 18.75 credits ($0.92), to see if the 3x price is worth it.
- **Proposed cap 120 credits ($5.88)** for everything above; expected spend 45-65 credits ($2.20-$3.20). Balance 473.55 leaves over 350.

### Furman St, 90 Furman St Apt 1010 (17 real photos; the main reel uses 8, the lower-level reel 4 more)
Layout is a hypothesis from the photos: read the floor plan (p12) first. Hard cuts between areas.
- Open plan: p01 (dining and stair) to p13 (living, double height) to p14 (kitchen and living) to p02 (kitchen counter wall): three glides, B and A types, 3 x 6.25 = 18.75.
- Primary suite: p15 (bedroom) to bridge (the bath door is not in p15) to p17 (bath): two clips 12.5 + bridge 4 = 16.5.
- Terrace finale: p08 to p09 (a lateral reveal of the skyline, type C) = 6.25.
- Total new: **41.5 credits ($2.03)**; with upscale of 6 clips about 15 more = 56.5 credits ($2.77). Suggested cap 90 credits ($4.41) incl. retries.
- Lower level (p16 media room, p05 bedroom, p06 and p07 baths) = a second reel, not priced. p03, p04, p11, p10 are building amenities, not the unit; left out unless the agent wants an amenities reel.

---------------------------------------------------------------------------
## 7. Self-review checklist (must score 7 out of 10 or better before Markus sees anything)

Score each clip, then the assembled cut. One point each. Write the numbers and
the frame notes into `review/<listing>-score.md`.

1. The camera actually changes position: foreground objects move faster than the background (parallax) in most of the clip.
2. It does not read as a zoom or pan: new content enters from the sides or through the opening, the frame is not just scaling.
3. Straight geometry: door frames, walls, stairs and window edges stay straight and rigid; nothing melts or swims.
4. No wall crossing, ghost, dissolve, curtain-peel or blob at any frame.
5. Faithful: furniture, art, finishes, colours, window views match the photos; nothing added, removed or restyled.
6. Lands on its end frame (closing SSIM 0.85 or better, or the next clip is chained from its last frame).
7. Seams: the join to the next clip has no visible pop (SSIM across the join 0.85 or better, or a clean match cut on motion).
8. Pace: steady walking speed, no jerks (QC jump ratio under 2.5x), no sudden slow-down.
9. Honest: no invented rooms or features, bridges are real-room viewpoints and are labelled AI.
10. Would an agent post this? A stranger watching it understands the layout of the house.

Hard caps: any dissolve/ghost/wall crossing (4), any invented or changed feature (5), or a clip that reads as a zoom (2) limits that clip to 6 no matter the other points. Fail: fix or cut the clip; a cut with fewer clips beats a cut with a bad one. The whole cut needs 7 or more AND no clip below 6. I score first, then Markus watches. Only genuine Kling camera moves go in the shown cut.

---------------------------------------------------------------------------
## 8. Money rules (unchanged)

Price before every call (`higgsfield generate cost` is free). Log every paid call to `spend.jsonl`. No paid call without Markus's yes and a stated cap; the Ridge Rd cap of $4 he gave earlier is spent (v1 10 clips 62.5 credits and v2 3 clips 18.75 = 81.25 credits, $3.98) and does not carry to a redo or to Furman St. Upscale only approved shots. Keep Ken Burns for internal previews only.

---------------------------------------------------------------------------
## 9. Sources

Markus's: `sources/nano-banana-kling-tutorial-prompts.txt`, `sources/lovart-ai-tour-transcript.txt`, BRIEF.md "From Markus".
Web (read 2026-12-07; third-party unless noted):
- Higgsfield (first party), How to Create AI Real Estate Videos from Photos: https://higgsfield.ai/blog/ai-real-estate-videos-from-photos (one gentle move per clip, test at 720p, compare each clip with the source photos)
- Higgsfield (first party), Property Studio: https://higgsfield.ai/blog/higgsfield-property-studio (floor plan only, 1,500-2,000 credits, beta)
- michydev, AI Real Estate Video Tours workflow: https://www.michydev.com/ai-real-estate-video-tours-my-exact-workflow/ (two-frame interpolation, one camera instruction plus one atmosphere detail, 4 s clips rarely show artifacts)
- AI Video Bootcamp, Kling vs Veo vs Seedance for tours: https://aivideobootcamp.com/blog/ai-video-tours-real-estate-kling-veo-seedance/ (CRAFT prompt frame, vertical distortion / parallax inversion / light drift, reference-driven motion)
- Atlas Cloud, Kling 3.0 production guide: https://www.atlascloud.ai/blog/guides/advanced-kling-3-cinematic-video-tutorial (one camera movement per prompt)
- OSideMedia higgsfield-camera skill (community): https://github.com/OSideMedia/higgsfield-ai-prompt-skill/blob/main/skills/higgsfield-camera/SKILL.md (preset names, one primary move)
- Visualizee Kling 3.0 notes: https://visualizee.ai/blog/kling-3-0-ai-video-generation (match perspective and camera height, do not make frames too similar)
- Higgsfield CLI model list and parameters, and `generate cost` quotes (first party, run 2026-12-07).

Honest gaps: I did not generate anything, so the prompts and bridge idea are
untested; the only evidence is the 13 clips already bought (v2 t-03 proves a
forward hall glide works; t-06/07/10 prove walls get dissolved through). The
Cinema Studio presets are from a community skill and unverified in the CLI.
The `video_upscale` quote is per 5 s clip and its output size is not stated by
the CLI.

---------------------------------------------------------------------------
## 12. Demo property (an AI house that has no rights problem), 2026-12-07

Real listing photos belong to the listing agent, so they cannot go in an outreach sample. `demo_property.py` makes ten stills of one FICTIONAL house with Nano Banana 2.1 so the sample is ours.
- Spec: `fixtures/demo-property.json` (tracked). One shared house + interior description is repeated in every prompt and the previous still(s) go in as image references, so the house stays the same (the tutorial's method). The ten stills are a continuous walk, not the tutorial's template order: front, porch and door, entry hall, living room, open plan, kitchen, dining and glass doors, covered patio, pool and lawn, rear aerial. Each pair is 2-6 m of travel under 60 degrees, so `transitions.py` can turn it into Kling clips. The spec also carries the camera-move prompt into every still (they pass `transitions.prompt_problems`).
- Cost, free quote: 1.5 credits each at 1k, 2 at 2k; ten stills 15 credits ($0.73) at 1k, 20 ($0.98) at 2k. Retries are 1.5 each. The Kling pass over the nine pairs is about 56-60 credits more (quote it with `transitions.py plan` once the stills exist).
- `python3 demo_property.py plan` (free), `run --max-credits N --go` (PAID, in order, stops at the cap, logs every job to `spend.jsonl`, resumes by job id), `label` (writes AI-labelled JPG copies with a visible "AI-generated sample home - not a real property" tag, an EXIF note and a manifest with the job ids and prompts), `sheet` (contact sheet for review).
- Raw stills (`out/demo-property/stills`) go to the video model; only `labelled/` copies are shown to anyone. The video cut still needs the same label burned in (see BRIEF).
- Review before any clip is bought: same house in every still (roof, cladding, floor, fireplace, island, patio ceiling), straight door frames, no people, no text; regenerate a bad one with `--only N` (the old file is kept as `.prev-<job>`). Reject anything that shows a real brand, plate, street sign or address.
- Never offered as a listing and never given a price, address or size: the only facts are what the pictures show, and the label says so.

### 12b. Demo house Kling run, 2026-12-07 (what happened)
- `python3 demo_property.py listing` writes `out/demo-property/listing.json` (the spec's camera prompts for `transitions.py`); copy it into the stills folder as `listing.json` so `walkthrough.py` and the paid-job gate use listing id `demo-property`.
- Quote 56.25 credits ($2.76, pro 5 s); nine clips bought, plus one re-roll of t-09 (6.25), 62.5 credits ($3.06) total, all in `spend.jsonl`. The account balance moves for other reasons too (other jobs), so count from the ledger, not the balance.
- Review (frames of every clip, plus seam SSIM): t-02, t-03, t-04, t-06, t-07, t-08 are real room-to-room travel with parallax. t-01 is a straight approach (reads close to a push-in). t-05 smears for about half a second mid-clip. Seams between clips: 0.88-0.99 except t-01 to t-02 (0.78).
- The rise from the pool terrace to the aerial passes a porch post that Kling smears into a grey blob for about 0.3 s, with both the crane prompt and a "clear of the posts" prompt. Not worth a third buy: the post covers the lens at that moment, so the clip is cut there with a hard wipe (keep 0-1.57 s and 1.83 s on, `t-09.raw.mp4` kept). Rule: when a path passes a near post or door frame, cut on the frame where it covers the lens rather than re-rolling.

---------------------------------------------------------------------------
## 13. Compatible pairs only, and whips instead of dissolves (2026-12-07, after the pool-terrace rejection)

Markus rejected the covered-patio to pool-terrace transition (file `t-08.mp4`, 0:37 to 0:38 of the cut): the model invented a path between two stills that do not share geometry, so a ceiling, a wall and the pool melted into others and lounge chairs appeared. The full frame-by-frame audit is `out/demo-property/TRANSITION_AUDIT.md` (local, `out/` is git-ignored). His rules: nothing may spawn, vanish or morph; every moment is one real camera in one real space; joins are motion-blur whips or match cuts, never an AI-looking dissolve.

What is built (all free, tested in `tests/test_pair_gate.py`):
- **Pair gate** (`transitions.pair_compat`, used by `transitions.py plan/run` and `shotplan.plan_joins`): a Kling start/end pair is bought only when the two stills are one camera move apart: same space or two spaces joined by a confirmed opening, turn under 45 degrees (under 60 through one doorway), travel under 6 m, camera height within 1 m, at least 3 shared landmarks AND either the end still was derived from the start still (`derived_from`) or someone compared the two images and set `pair_checks[n].verified` true. Missing geometry means unverified, never bought without `--allow-unverified`; an incompatible pair is never bought. Listings carry `geo` per shot (pose, space, landmarks), `links` and `pair_checks` (the demo's are in `fixtures/demo-property-geo.json`, estimated).
- **Whip / match joins** (`joins.py`, `edit.build_cutplan`, `edit.py --cutplan`): the cut is a list of audited windows of the bought clips (each needs an audit score of 7 or more, or the build stops), joined by a directional motion-blur whip (blur and slide along the swing, speed ramp by skipping frames) or a forward match join (speed ramp and radial zoom blur). Frames are never averaged or blended, and the join kinds are only `whip`, `match` or a plain `cut`; a dissolve is refused. The label is burned in last, so it stays crisp on every frame.
- **Audit tool** (`audit_transitions.py`): frame grabs, SSIM to start, end and previous frame, contact sheets.

How to get compatible pairs cheaply (free quotes from `higgsfield generate cost`, 2026-12-07, one 16:9 still from the covered-patio still with a "same patio, camera walked 3 m forward" prompt; nothing generated):

| Way to make the end still from the start still | Credits per still | USD | Nine derived stills | Plus nine Kling pro 5 s clips (56.25) |
|---|---|---|---|---|
| `gpt_image_2_6` (image edit with the start still as reference) | 0.75 | $0.04 | 6.75 | 63.0 credits, $3.09 |
| `seedream_v4_5` | 1.0 | $0.05 | 9.0 | 65.25, $3.20 |
| `nano_banana_2_1` 1k | 1.5 | $0.07 | 13.5 | 69.75, $3.42 |
| `flux_kontext` | 1.5 | $0.07 | 13.5 | 69.75, $3.42 |
| `nano_banana_2_1` 2k | 2.0 | $0.10 | 18.0 | 74.25, $3.64 |
| `nano_banana_pro` | 2.0 | $0.10 | 18.0 | 74.25, $3.64 |
| `3d_jutsu_angles` (Higgsfield multi-angle) | 2.5 | $0.12 | 22.5 | 78.75, $3.86 |
| the Kling clip itself, `kling_o3_flf` pro 5 s | 6.25 | $0.31 | | |

Today's walk cost 15 credits of stills plus 62.5 of clips, and only three pairs scored 7. The cheapest plan: derive every end still from the previous still (the tutorial's method: "preserve the identity of the same home", describe only the new camera position), with two candidates per still, and refuse to buy a Kling clip until the pair passes the gate AND an image-to-image check against the start still (same objects in the same places). Expect 1 to 2 retries in 10, so budget about 25 percent over the table. The demo's own failure shows why the check cannot be skipped: still 09 was made with stills 08 and 01 as references and still disagreed with 08, so a reference alone does not guarantee consistency.
Suggested next paid step (needs Markus's yes and a cap): rebuild only the rejected pair. Derive still 09 from still 08 with three candidates (gpt_image_2_6 0.75, seedream_v4_5 1.0, nano_banana_2_1 1k 1.5 = 3.25 credits, $0.16), pick the one that keeps the patio, wing and pool, then one Kling pro clip (6.25) = 9.5 credits ($0.47). Cap suggestion 12 credits ($0.59). Only if the derived pair clears the gate and looks right image to image. The multi-angle tool in the Higgsfield MCP (`scene_builder_3d_generate_angles`) was not quoted.

---------------------------------------------------------------------------
## 14. Two reviewers, one list: Claude + Codex in the frame review (`review_loop.py`, 2026-12-07)

Step 7's frame review now has a second pair of eyes. Everything below is free; the only thing that can spend is the later `transitions.py run --go`, which still needs Markus's yes and a stated cap.

1. **Frames** (free): `python3 review_loop.py frames --listing L.json --photos DIR --clips DIR --work W` runs `audit_transitions.py` into `W/audit` (contact sheet and per-frame SSIM per clip).
2. **Claude's list**: look at every sheet and write `W/claude.json` (format and a real example: `fixtures/review-demo-claude.json`). Per transition: `verdict`, `score`, `prompt`, `tries`, `pair_status`, optional `template` and `slots`, and `issues` with `kind` (spawn, vanish, morph, layout_jump, smear, zoom_read, light_drift, seam_pop), time, severity and the `objects` involved.
3. **Codex's list** (`review_loop.py codex --work W`): Codex (the same read-only CLI as `consult_chatgpt`, Markus's ChatGPT sign-in, trimmed environment so no key goes in, scratch folder, text answer only) gets the contact sheet, the per-frame numbers, the pair facts and Claude's list. It first lists its own issues, then gives agree, disagree or unsure on each Claude id, then a verdict. Sheets are attached only when `claude.json` says `"synthetic": true` (the AI demo house) or with `--images yes`; real listing photos belong to the agent, so by default Codex gets numbers and text only. `--dry-run` writes the prompts to `W/codex/` without calling Codex. If Codex is missing or signed out, the loop carries on with Claude alone and says so; the sign-in is `codex login`, which only Markus runs.
4. **Merge** (`review_loop.py merge`): `W/combined.json` and `combined.md`. Every issue from either reviewer counts and the worst verdict wins. Each issue carries who found it (`both`, `claude`, `codex`, `disputed`); Codex-only and disputed issues of medium or higher severity are flagged `needs look`, so look at the fine frames before spending on them. Any spawn, vanish, morph, layout jump or smear at medium or higher caps the clip at 6 (the section 7 rule).
5. **Rewrite** (`review_loop.py rewrite --work W [--listing L.json]`): per transition, the action and the next prompt. `reprompt` fills a template from `prompt_templates.json` (A to F of section 5, named slots) or keeps the previous prompt, then appends one fix sentence per issue kind, naming the objects from the combined list. A pair that fails the gate gets `whip_or_cut`, a second failed try gets `change_pair` (no third try), a seam-only fault gets `reseed_start`. Every prompt is checked with `transitions.prompt_problems`. The result is `W/next-prompts.json` (with the clean window to keep, credits and USD from the price table) and, with `--listing`, a copy `W/listing-next.json` carrying the new prompts. It is a dry run: it quotes, it never buys.
6. **Spend**: confirm the price with the free `transitions.py plan --listing W/listing-next.json ...`, put the figure to Markus, and only after his yes and a cap run `transitions.py run ... --max-credits CAP --cap-usd CAP --go`.

Tests: `python3 tests/test_review_loop.py` (25 tests, no network; the Codex call path is checked against a fake `codex` that records its arguments and environment).
