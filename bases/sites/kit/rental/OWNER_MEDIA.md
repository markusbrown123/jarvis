# Rental fleet pictures: what renters see, what owners supply

Two parts. **Today** is what the viewer does now (local, in this repo). **Next phase** is the owner's
phone flow, designed here and not built.

## Today: the viewer

- Every car has the same named angles. Outside: Front ¾, Profile, Rear ¾ and Detail. Inside: Cockpit,
  Driver's seat, Rear seats and Cargo. The list is `SHOTS` in `lib/rental.mjs`, and the page gets it
  from the API.
- A car's pictures are its `media` list in the company file. Each item has `view`, `kind`
  (exterior or interior), `src`, `width`/`sizes` (the responsive copies), `source`, `approved`,
  `representative` and `focus` (the `object-position` for desktop and for a portrait phone). Only
  approved items reach the public page (`publicCompany`). An item marked `representative` is
  labelled "Representative image, not this exact car" wherever it shows.
- The 3D view fits every angle to the part of the screen the panel (desktop) or the sheet (phone)
  leaves free. Where a wall or the next car stops the camera backing off, it switches to a wider
  lens, so bumpers and wheels stay in frame. On a phone, the collapsed sheet holds the rate, the
  dates and Reserve.
- Exterior and Interior switch without losing the car or the dates. The dates in the panel are
  carried into Reserve, and Reserve opens on the car being looked at. With reduced motion, the
  camera cuts to each view instead of flying.
- The details dialog is a keyboard-operable gallery of the approved pictures (arrow keys move
  between them). Photo mode (`?lite=1`, Save-Data, no WebGL) keeps its photo cards.

### The demo fleet's pictures

| Car | Exterior (4 angles) | Cabin |
|---|---|---|
| Urus S, Cullinan, G 63, S 580, Range Rover Sport, Escalade | Renders of the AI sample 3D model in the garage (`node tools/rental-capture.mjs stills`), marked representative | None. The page says cabin photos are on their way and offers a video walk-round |

The sample models bake their source photo's reflections onto the glass as grey patches.
`tools/glb_glass.py` paints those out. It ran on the Urus and the G 63 (automatic pass, then
patches picked by their UV coordinates). Faint outlines remain where the patches met the glass.
It is not safe on grey or silver paint, or on chrome wheels (the Escalade).

### What each owner needs to supply

For every car, from the owner's own vehicle, in even light, parked:

1. Front ¾: from headlamp height, the whole car with both bumpers and wheels.
2. Profile: full side, level, bumper to bumper.
3. Rear ¾: from the other side, the whole car.
4. Detail: the front corner close up (wheel, brake, headlamp).
5. Cockpit: from just outside the open passenger door at eye height, across the dashboard to the
   steering wheel.
6. Driver's seat: the whole steering wheel, the instruments, the centre screen switched on.
7. Rear seats through the open rear door, or the cargo space with the tailgate open (both for the
   SUVs: the Cullinan, G 63, Range Rover Sport and Escalade).

The demo has none of these from a real owner: all six cars need all seven. `missingShots(vehicle)`
in `lib/rental.mjs` gives the list for any car.

## Next phase: the owner's phone flow (design only, not built)

1. **Add vehicle.** The dashboard's fleet editor creates a draft with a stable id. The owner enters
   year, make, model, trim, actual paint and interior, rates and availability rules. The draft is
   `hidden`, so renters don't see it.
2. **Capture.** A checklist of the seven shots above, each with an example picture and the one-line
   instruction from `SHOTS[].ask`, and progress shown as exterior, dashboard, seats and cargo.
   Photos alone are enough to list a car. A guided walk-round or 3D scan is optional and comes
   after. The cabin is its own step. Each upload goes through the existing `upload` action and
   lands as a media item with `approved: false`. An interrupted upload resumes, and retaking one
   angle replaces only that item.
3. **Review.** Each picture sits on its shot. The flow flags blur, glare and reflections that hide
   the glass or the paint, and gaps in the list. The owner can retake one angle, or replace
   it from the camera roll. The owner sets the crop for desktop and for a phone (`focus`) and sees
   the exact listing in both sizes before publishing. The original files are kept to check
   proportions, equipment and condition.
4. **Publish.** On the owner's approval, the reviewed items turn `approved: true` and the car's
   `hidden` comes off. The same vehicle id goes into the reservation flow. A later upload stays in
   draft until it is approved. A retried upload or publish updates the same vehicle once: the
   media item is keyed by car and view.

What this needs in code: per-item approve and replace in `netlify/functions/rental-admin.mjs` (today
the fleet editor saves the whole vehicle), a checklist screen in `public/rental/admin/` built from
`SHOTS` and `missingShots`, and simple blur and glare checks on upload.
