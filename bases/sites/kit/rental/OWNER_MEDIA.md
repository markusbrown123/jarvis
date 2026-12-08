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
- **Controls, by purpose.** Back to fleet and "3 of 6" sit at the viewer's top edge (which car).
  Exterior / Interior, one `View` chooser naming the current angle, and `View options` (zoom, after
  hours) sit under the car (how to look at it). The booking panel holds the rate, availability on the
  renter's dates, the dates, the security deposit and included mileage, then Request reservation;
  power, transmission, seats and colour open under Vehicle details.
- **Product shot.** A car marked `studio: true` in the company file (the G 63 today) gets a light curved
  backdrop, a soft ceiling, broad soft reflections and a contact shadow under each tyre when chosen.
  The pillars inside it step aside, and the shot is taken at headlamp height. It fades out when the
  visitor leaves the car or goes inside, and cuts under reduced motion.

### The demo fleet's pictures

| Car | Exterior (4 angles) | Cabin |
|---|---|---|
| Urus S, Cullinan, G 63, S 580, Range Rover Sport, Escalade | Renders of the AI sample 3D model in the garage (`node tools/rental-capture.mjs stills`), marked representative | None. The page says cabin photos are on their way and offers a video walk-round |

The sample models bake their source photo's reflections onto the glass as grey patches.
`tools/glb_glass.py` paints those out. It ran on the Urus and the G 63 (automatic pass, then
patches picked by their UV coordinates). Faint outlines remain where the patches met the glass.
It is not safe on grey or silver paint, or on chrome wheels (the Escalade).

### The G 63 sample model, checked (2026-12-07)

- The mesh is one closed shell: 120,000 triangles, one connected piece, no open or non-manifold edges.
  There are no floating specks or holes to cut. The windscreen streaks and ragged window edges are in
  its normal map and texture, which are near-black everywhere, so texture alone cannot separate glass
  from paint.
- **Glass.** `tools/glb_glass_panels.py` adds modelled glass panels (windscreen, side windows, rear),
  fitted to the window recesses measured from the mesh, as a separate "glass" material. The outlines
  are in `rental/glass/amg-g63.json`. They were measured from depth maps of the mesh: the glass sits
  1 cm or more behind the pillars, so each window is the region behind its frame, with a plane fitted
  to it and lifted just clear of the ripples. The streaks are gone and the glass reads as glass.
- **Doors.** The doors' lumps are in the mesh, not the textures: the normal map is flat there, but
  the faces tilt a median 16 to 18° off the side. `tools/glb_flat_panels.py` fits one plane per side
  to the panel between the sill and the belt line, clear of the arches, and points those faces'
  normals along it. Handles, shut lines and arch lips keep their own. The outline is unchanged.
  Reflections now run straight across the doors. With the studio's soft boxes at door height the
  doors still read charcoal (door median 56 out of 255 at front ¾, against 10.6 in the press photo),
  because a flat door reflects one head-on. The soft boxes now sit at the shoulder line, as in a car
  photographer's studio, so the doors reflect the dark room: 26 at front ¾ and 14 in profile, with
  the handles, shut lines and shoulder line still visible.
- **Wheels: a stand-in.** The model's wheels are matte black twin-spokes on thick tyres. The real
  G 63 runs multi-spoke wheels with a machined face on low-profile tyres. They can't be brought
  close without new geometry, so the sample's wheels are a stand-in until the owner's photos or a
  better model replace them. The model also sits higher and squarer at the rear quarter than the car.
- **No cabin.** The model has no interior behind the glass (it was generated from one exterior
  photo), so there is no dashboard or headrest depth to check. The cabin is shown with photos only,
  and the page says cabin photos are on their way until the owner's are approved.

### Where real pictures could come from (checked 2026-12-07)

Dealer listings and stock libraries searched for each car's year, model and paint (the inventory has
no trim, wheel or upholstery records, so those are unknown). Listings change daily. **None of these
grants Meridian any right to reuse the pictures;** each is a reference or a lead for a licence.

| Car | Closest listing found | Exterior spin | Interior panorama | Rights | Gap |
|---|---|---|---|---|---|
| Urus S, Giallo Auge | duPont Registry archive (sold), VIN ZPBUB3ZL9RLA28880 | No | No | None | No 2024 Giallo Auge Urus S listed; not in EVOX stock |
| Cullinan, Arctic White | O'Gara Coach Beverly Hills, VIN SLATV4C01RU225803, 36 photos | No | No | None; Rolls-Royce press is editorial only | No spin anywhere; not in EVOX stock |
| G 63, Obsidian Black | Autotrader 784789981 (Bakersfield), VIN W1NYC7HJ4RX513054 | No (the "360°" badge opens a video) | No | None | EVOX spin and panorama exist in white only; Obsidian stills exist |
| S 580 4MATIC, Selenite Grey | Ray Catena Freehold, VIN W1K6G7GB4RA278452 | Yes (dealer's lot) | No | None | Interior; EVOX has stills only |
| Range Rover Sport, Charente Grey | Land Rover Cary, VIN SAL1L9FU9RA169248, 35 photos | No | No | None; JLR media needs a separate licence | Any spin in Charente; EVOX spin is white |
| Escalade, Black Raven | Autotrader 794284778 (Crest Cadillac), VIN 1GYS4DKL4RR305063 | Yes (dealer's lot) | Yes (left-hand drive) | None | A licence from the dealer; EVOX spin is white |

- A "360 camera" or "Surround View" in an equipment list is a parking camera, not photography. Autotrader's
  "360°" badge sometimes opens only a video.
- EVOX Images licenses spins and panoramas by contract, with no public prices. Its public catalogue shows
  no Urus or Rolls-Royce. It says 2022-on models come in every factory colour, behind an account.
- Manufacturer press sites (Mercedes-AMG, Lamborghini, Rolls-Royce, JLR, Cadillac) are for reference and
  editorial use; they are not a source for the listing.
- The full notes, with the URLs, are kept outside the repo with the session notes
  (`meridian-photo-sources.md`).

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

### The G 63's windscreen and the photo it needs (checked 2026-12-08)

- **No cabin behind the glass.** Rays cast inward through every window of the model (windscreen,
  front door glass, rear window) meet the body shell's own window surface 1 to 4 cm behind the
  modelled glass, and then only the far side of the shell from inside, 1.3 to 4.5 m away: no
  dashboard, steering wheel or seats in between. The shell behind the glass is opaque, so a
  clearer glass material can't show a cabin; it would show the inside of an empty shell. The
  glass stays dark and tinted, and the 3D view stays an illustrative preview of the model.
- **The photo that replaces it** (shot 1 above, made exact for this view). The viewer's front ¾
  camera sits 35° off the nose on the car's left side, 7.7 m from the car, 1.13 m above the ground,
  with a vertical field of view of 38° on a desktop screen (about a 35 mm lens on full frame).
  - Side: the car's left side, the same side as the viewer's view, whichever side the steering
    wheel is on. If the car is right-hand drive, say so: the dashboard then shows on the far side.
  - Position: 35 to 45° off the nose, 6 to 8 m from the car, the lens 1.0 to 1.2 m above the ground.
  - Lens: 35 to 50 mm on a full-frame camera, or a phone's main 1x camera (not the wide one).
  - Frame: landscape 3:2, the whole car with both bumpers and both visible wheels, with room to
    crop a 4:5 portrait. Front wheels straight.
  - Light: even daylight or open shade, no sun on the glass or the paint. To see through the
    windscreen, use a circular polariser (a clip-on one on a phone) turned until the dashboard
    shows. Without one, shoot in open shade and move a step left or right until the sky's
    reflection leaves the windscreen.
  - Exposure: keep detail in the black paint and the tyres. Nothing crushed to pure black, no
    blown highlights on the chrome. The largest file the camera makes (at least 4000 px wide),
    JPEG or HEIC, unedited apart from straightening.
  - The car: as rented, with its own wheels, doors closed, sun visors up, nothing on the
    dashboard or seats, no dealer plates or stickers. The number plate is fine (the page can
    blur it). No photographer or phone reflected in the paint.
  - Passes when: the steering wheel rim, the top of the dashboard and the rear-view mirror can be
    seen through the windscreen, with no glare over them, and the whole car is sharp.
  - Plus shot 4 with the front wheel straight on, filling a third of the frame. A three-quarter
    view foreshortens the wheel face, so this is the photo that verifies the wheel design.
- **Before the page presents the wheels or the cabin as this car's,** the owner's photos must show
  them: shot 4 for the wheel design (the sample model's dark wheels with red calipers are a stand-in
  for the real car's two-tone machined ones), shots 5 and 6 for the cabin. Until then the 3D view
  carries the label "Illustrative 3D model, not this exact car" beside its controls, its renders say
  "Representative image, not this exact car", and the cabin view says the photos are on their way.
- **Two separate checks (2026-12-08).** The owner's photos verify the actual car's equipment: what
  the listing may say about its wheels, paint and cabin. They do not by themselves verify the 3D
  model. The label comes off (`model3dVerified: true` on the car) only after someone has compared
  the model on screen with those photos and found it matches, wheels included, and any cabin it
  shows. The G 63 carries `model3dVerified: false` until then: its stand-in wheels differ from the
  real car's and it has no cabin behind the glass.
- **When the approved photos arrive, the real front three-quarter photo leads.** The gallery puts
  the owner's photos of the actual car before every representative render, in shot-list order, so
  shot 1 comes first (`mediaOf` in `public/rental/ui.mjs`). Add them to the car's `media` with
  `representative: false` and `approved: true`.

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
