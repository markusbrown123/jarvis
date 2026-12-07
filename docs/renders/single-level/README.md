# JARVIS Station: single-level redesign (concept)

Current version: v3. Earlier passes are kept in `v1/` and `v2/`.

The plan is drawn to scale (`00-plan-drawn.svg`/`.png`, made by `plan.py`, 20 px = 1 m, ocean at the top).
The gallery keeps the station's current size (r = 15 m, as `HOUSE` in `src/station/layout.ts`).
The house and garage are on one level (+0.00); the only change of level is the outdoor stair to the dock.

## Plan
- **Gallery:** a circle of r 15 m on the ocean side.
  - The four-screen console sits at the centre under a warm 5 m ceiling ring, with a 3.6 m walk-round ring.
  - Lounge on the west perimeter, bar on the east, artwork on the curved back walls, four statues on
    plinths, rugs under the console ring and the lounge. All of it is clear of the main path.
  - One sliding door at the centre of the seaward glass.
- **Terrace (r 15 to 24 m):** one open overlook, entered straight from the sliding door.
  - A guardrail runs along the whole exposed edge, with marked view points along the front.
  - The infinity pool runs along the front-left cliff edge (r 19.6 to 23.2 m, 100 to 152 deg).
  - A 4.6 m dry deck between the pool and the house joins the rest of the terrace.
- **To the dock:** the terrace stays open on the right (48 to 60 deg) into a stair landing.
  - From the landing, an outdoor stair follows the rock down to a small dock on the sheltered east side.
  - A bench and a low light sit at the end of the dock.
  - Route: sliding door → open terrace → landing → stairs → dock (orange in the plan).
- **Passage:** 8 m wide and 3.4 m long, from the gallery's back wall into the garage's north wall.
- **Garage:** a 32 x 32 m square directly landward of the gallery.
  - **Tumbler:** on a 7.2 m flush turntable in a recess (NW corner), off the end of the aisle.
  - **Armour:** in its own wall niche west of the passage mouth, beside the walking path, out of both
    paths.
  - **Walking path:** 2.4 m, painted, running the length of the aisle on its west side.
  - **Work bay (NE, 9 x 9 m):**
    - An empty two-post lift and tool cabinets on the east wall.
    - The gun locker at the north end of the cabinets.
    - The arcade machine against the north wall beside the gun locker, with a standing spot in front.
    - A kerb line keeps the standing spot clear of the lift. The lift sits in its own clearance, off
      both paths.
  - **Bikes:** the R1 and the Honda supermoto park just south of the work bay.
  - **Bays:** six bays of 4.5 x 7 m, three per side, nose-in to one straight 9.4 m drive aisle.
    - West, north to south: Porsche 911, Koenigsegg CC850, Ferrari 812.
    - East, north to south: BMW M5 CS, Range Rover, Hennessey TRX.
  - **TRX:** in the bay nearest the door, so it turns on the 5.5 m apron and the full-width aisle
    without passing the other cars.
  - **Rock:** a 3 m strip of exposed rock behind each row of bays.
  - **Door and driveway:** a 10 m garage door in the landward wall, on the aisle's centre line, with the
    driveway leading away to the coast road.
- **Walking route:** console → passage → walking path → any bay (green in the plan). It never crosses
  the lift or runs between cars.

## For the app
- Build these as separate pieces on simple floor and wall shapes: house shell, gallery interior,
  terrace and pool, dock stair and dock, passage, garage shell, bays, work bay, vehicles and props.
- Repeat the glass panels, ceiling panels and bays.
- Keep the detailed rock to the garage's back strips, the stair's cliff and the coastline.

## Renders (gpt_image_2_6, 2 credits each)
| File | Job | Matches the plan? |
|---|---|---|
| 00-plan-drawn.png / .svg | (drawn, free) | This is the plan; `plan.py` draws it. |
| 00-plan-render.jpg | a3f3790d-3fba-4b73-8fe0-61aa787d8ea6 | Yes: open terrace, landing, stairs, dock, both routes, the arcade beside the gun locker, six cars, the Tumbler and both bikes. |

The eye-level views have not been redone for v3. Of the earlier ones, `v2/03-exterior.jpg` is the
closest (round house, off-centre pool, garage door on the aisle line), but it shows the garage as a
low front wall rather than the 32 m square. The safety filter blocked the gallery and garage views
(see `docs/higgsfield_spend.jsonl`).
