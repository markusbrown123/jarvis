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
