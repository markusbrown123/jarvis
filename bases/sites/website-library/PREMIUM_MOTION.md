# Premium motion: a standing requirement for every client website

Markus, 2026-12-10. This applies to every client build. Linked from the kickoff checklist
(`docs/client-quality/CLIENT_SITE_RULES.md`, section 1) and the review checklist (`docs/web-design/REVIEW_CHECKLIST.md`, User flows).

## The requirement

Every client website has purposeful motion, visual depth, meaningful interaction and a premium finish.

- **Pick one important customer action and design the experience around it.** For example:
  - A rental customer selects a car and inspects its cabin.
  - A property buyer selects a floor and enters the residence.
  - A service customer chooses a concern and sees the relevant visit and booking options.
- **Use the visual treatment that fits the business.** The motion follows the client's own material: their vehicles, their
  building, their documented work. `docs/web-design/EFFECTS_STANDARD.md` still governs the effects used to deliver it.
- **Verify on phone and desktop:** touch, keyboard and reduced motion.
- **The same customer action stays available when motion is reduced.** The same content, controls and focus order;
  immediate updates or a simple dissolve.
- **Record in the client's brief:** the action, the start and end states, the media it rests on, the fallback for slow or missing
  media, and the routes tested.

## Meridian: the door-to-cabin move (the first worked example)

The aim is the simplest workflow that repeats. The client uploads one phone walkthrough of their actual car, up to 60 seconds.

1. **Two finished stills from the client's media.**
   - **A:** a sharp front three-quarter exterior with the relevant doorway visible.
   - **B:** a sharp view through that same doorway into the cabin.
   - Use frames from the client's footage wherever they hold up.
   - Check the wheels, paint, trim, seats and dash against the source.
   - If a necessary angle is missing, ask the client for that one shot.
   - Both stills must have enough room to read on a phone.
2. **One short transition, A → B.** Use a Higgsfield mode that accepts both a start and an end image, and begin with one short
   preview.
   - Prompt: a slow, stabilised camera push toward the open door; the near door frame passes the edge of the shot; the seat and
     dash separate in depth; the car stays parked; every visible feature is preserved; the move settles on B.
   - Inspect the middle frame at full size before approving the shot. If the middle bends the door, changes the wheels or invents
     cabin details, shorten the move, or cut as the door frame fills the view.
   - Paid credits need Markus's yes, with the cost stated first. Log the actual spend in `docs/higgsfield_spend.jsonl`.
3. **Connected to the real booking flow.**
   - From the overhead garage, tapping a car brings up A with that vehicle selected.
   - **Explore cabin** plays the move and settles on B.
   - Exterior and Cabin stay directly selectable.
   - Pricing and dates stay readable throughout.
   - If the clip is slow or unavailable, the stills show immediately and booking stays usable.
   - The footage, stills, transition and reservation are all bound to the same individual vehicle ID.
4. **Prove one car and file the recipe** below:
   - Show the source clip, A, the middle frame, B, and the live phone and desktop journey.
   - Record the reference filenames and timecodes, the working Higgsfield model and prompt, and the actual export resolution.
   - Once the first real car passes, reuse the workflow for each client's own vehicle.

### Recipe (filled in when the first real car passes)

| Item | Value |
|---|---|
| Vehicle ID and source clip (file, duration, device) | pending: the client's real walkthrough |
| A: source timecode, crop, export size | pending |
| B: source timecode, crop, export size | pending |
| Higgsfield model (start + end frame), settings, prompt | pending: chosen and costed before any spend |
| Middle-frame check (full size): door, wheels, cabin | pending |
| Export resolution and web encodes | pending |
| Phone and desktop journey recordings | pending |

## Meridian: the garage approach (camera guide vs two stills, Markus 2026-12-10)

Two ways to make the approach from a car's bay to the resting front three-quarter view, tested on the same G 63 shot.
The one that passes makes the approach. Exterior and Cabin inspection always use the operator's footage, never a
generated clip.

**Reference recordings** (Markus's phone screen recordings of third-party showcase reels, in `~/Downloads`; for camera
structure only, nothing copied):

- `ScreenRecording_12-10-2026 17-11-27_1.MP4` (1320×2868, 60 fps, 10.2 s):
  - 0–1 s: an overhead lot of bays with the cars parked.
  - 1–3 s: the camera drops into one car's bay, with the painted stripes sliding past, to a front three-quarter.
  - About 3 s: the detail page opens with its booking panel.
  - 4–10 s, a second site: exterior → open door → cabin ("know what's included") → hero.
- `ScreenRecording_12-10-2026 17-49-24_1.MP4` (1320×2868, 60 fps, 13.0 s): exterior → cabin pairs, one second each.
  Each car's exterior at 0, 2, 4 and 8 s is followed by its cabin at 1, 3, 5–7 and 9–11 s. A thumbnail strip appears
  under the cabin at 7 s and 10–11 s.
- The "train" reference Markus named was not in the message or in `~/Downloads` on 2026-12-10. Add it here when it arrives.

**Method 1: rough camera guide → polished clip.**
1. Blender renders the real move, with the camera, timing and the end frame matching the page's resting view. A bay stripe and one column stay
   visible throughout so the camera can be tracked. Eevee preview, 1280×720, 30 fps, 5.0 s, no burn-in.
2. A video-edit model keeps the guide's motion and polishes its look. Approved stills of the car go in as identity
   references.

**Method 2: two stills.** The guide's first frame and the resting still are the start and end images of an
image-to-video model. The same prompt, duration and aspect ratio are used.

**Models that take a video as a motion or camera guide** (Higgsfield catalogue, checked 2026-12-10):
- Kling 4.0 `video-edit`: the base video plus up to 10 reference images.
- Kling 3.0 Omni Edit: one source video plus up to 4 reference images.
- Seedance 2.5 `video_edit` and `omni_reference`: video references plus start and end images.
- Gemini Omni Flash 1.2 `edit`: one source video of 3–15 s plus up to 7 images.
- Wan 3.0, Cinema Studio 3.5, MiniMax H3: video references.
- Editing Room Camera Move: re-films a clip.

Kling 4.0 runs both methods (`video-edit` and `image-to-video` with start and end images), so the test compares
the method, not two different models.

**Quotes** (2026-12-10, before upload; re-quote with the real inputs before submitting):

| Model and mode | Length and size | Credits |
|---|---|---|
| Kling 4.0, both modes | 5 s, 720p | 12.5 each |
| Seedance 2.5 `video_edit` | 720p | 38 |
| Seedance 2.0, start and end | 5 s, 720p | 22.5 |
| Hailuo 2.3, start and end | 6 s, 768 | 6 |

**Identity references for the G 63.** It is a demo car, so there is no real one. The approved stills are
`public/rental/photos/amg-g63.jpg` (the AI sample photo the fleet card shows and the scan was built from) and
`bases/sites/out/learning/meridian/garage-reference/approved-front34-row-sheet.png`. For a client car, these are
stills from the operator's walkthrough.

**Pass criteria**, checked on the middle frames at full size, with the guide and both results side by side:
- The wheel spokes, grille, headlamp rings and door seams stay the same car throughout.
- The bay lines and the column move past the car naturally: no swimming, bending or popping.
- The last frame lines up with the website's resting view: overlay at 50%, edges within 2 px.
- The approach hands off to the page with no visible jump, proved at 390×844 and 1440×900 before any full render batch.

### Approach recipe (filled in when a method passes)

| Item | Value |
|---|---|
| Winning method, model and mode | pending |
| Prompt | pending |
| Inputs (guide file and revision, start and end stills, identity references) | pending |
| Settings (duration, resolution, aspect, seed) | pending |
| Export specs (master, web encodes, poster) | pending |
| Middle-frame and last-frame checks | pending |
| Phone and desktop handoff recordings | pending |
| Credits spent (logged in `docs/higgsfield_spend.jsonl`) | pending |
