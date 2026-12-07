# Aurelle Tower: design brief

Concept demo for the premium tower explorer (Signature tier). **Fictional building**: the name, the
site (Meridian Quay), the developer and every number are invented. Written 2026-12-07.

This brief pulls together what already exists:

- the tower website and its data: `bases/sites/kit/public/explorer/aurelle/property.json` and `../tower/`
- the Blender kit: `bases/realestate/blender/aurelle/`
- the review and render plan: `bases/sites/research/tower-review.md`
- the market research: `bases/realestate/TOWER_RESEARCH.md`
- the target Markus set, the Solenne reels: `bases/sites/references/IMG_3474-3477.PNG`

It adds a ground-floor plan, a lobby render and the material link to the Station. Nothing here changes
the website or its data.

## The building in one paragraph

A slender 29-level residential tower on a harbour quay with one residence on every floor. A travertine
podium holds the lobby (L1) and the Residents' Club (L2). Levels 3 to 28 are full-floor homes, and a
glass sky terrace sits at the crown (L29). The tower is a calm glass slab: thin, light floor edges,
bronze-dark frames and glass balconies on the short ends. It steps in twice at the top. At blue hour,
warm rooms sit behind cool glass and the lit podium doubles in the water. That picture, `01-exterior-hero.jpg`,
is the one the website opens on.

## Programme (from property.json)

| Levels | What | Plate |
|---|---|---|
| 1 | Lobby and arrival: concierge, motor court, two lounges | podium 130 × 56 ft |
| 2 | Residents' Club: lounge and bar, fitness studio, private dining with kitchen | podium |
| 3–14 | The Quay Residence (A): 3 bed, 3 bath, 3,460 sf, faces east over the quay | 92 × 40 ft |
| 15–26 | The Meridian Residence (B): 4 bed, 3 bath, 4,100 sf, faces south-east | 104 × 42 ft |
| 27–28 | The Crown Penthouse (P): 4 bed, 4 bath, 5,100 sf, terrace on three sides | 118 × 46 ft |
| 29 | Sky Terrace: residents' lounge and terrace | 74 × 32 ft, set back |

Heights (Blender kit): L1 5.0 m, L2 4.2 m, levels 3–28 at 3.4 m, L29 4.4 m. The roof is about 102 m
above the quay. Every residence is reached by its own lift into a private lift lobby (plan A: 46–58 ft
along the plate, 24–40 ft back from the glass). So the core sits at the back, centre, on every floor,
and the ground-floor plan follows from that.

## Ground floor (`ground-floor-plan.svg`)

- **Arrival** is on the quay side, the side the hero shows. A two-lane drive comes off Meridian Quay
  Road into a circular motor court with a planted island. The drop-off strip runs along the podium
  under a 4.6 m travertine canopy. On foot, the way in is the quay promenade. Both meet at one
  revolving door, with a swing door each side, in the tall centre bay. The entry is level, with no steps.
- **Lobby**: a 5 m lobby running the full 130 ft of glass, opening to 9.2 m (through L2) in the
  centre bay. The concierge desk faces the door. Lounges sit either side, looking at the harbour.
  A walnut wall closes the back, with the lift recess cut into it beside the desk.
- **Circulation**: two residents' lifts and a service lift in the centre of the back strip. Stair A
  and Stair B sit either side of them, and both exit straight to the service lane.
- **Service**: a corridor runs the length of the back wall. The van comes up the service lane to a
  roller door at the loading and refuse room, then goes along the corridor to the service lift.
  Parcels come in at the back and residents collect them from the lobby side. Electrical and water,
  a manager's office and staff room, and a refuse chute room sit off the same corridor.
  **Service never crosses the lobby.** The car park ramp drops off the service lane, and the lifts
  run down to it.

## Look and materials

The Aurelle look is already set by the hero, entrance and lounge images: pale travertine, dark bronze
frames, walnut, cream boucle and alabaster, warm light at blue hour over water. The Station (`src/station/`)
is the same family, and most of it carries straight over.

| Station (where) | Tower (where) | Status |
|---|---|---|
| Travertine floors (the house, `lair.tsx`, `tools/blender/lair.py`) | Lobby and club floors; the podium cladding | In all three renders |
| Black frames on the curved glass wall (the house) | Bronze-dark mullions on the podium and tower glass | In all three renders |
| Warm baked light: cove ring, few downlights, nothing bright overhead (`houselight.ts`, the ceiling handover) | Ceiling coves, under-desk glow, walnut wall washed from above, uplit palms and planters. 2700 K. No downlight grids | In all three renders |
| Brushed steel (the console, `console.py`) | Brushed bronze lift doors, the bronze edge on the desk, the pendant rods | In the lobby render |
| Black marble (the stage) | Option for the concierge desk if pale stone reads too soft | Not used yet |
| Board-formed dark concrete (garage, `garageroom.tsx`, `garagemats.ts`) | Car park, service corridor, stairs: the back of house | Plan only. No render shows these spaces |
| Curved glass (the house's 180° wall) | **Not in the tower today.** The Station's strongest idea. The natural place is the L29 sky terrace or the crown's corners: curved glass ends on a straight slab | Open: Markus to decide (below) |
| Blue hour over water, warm inside, cool outside (sky and sea) | The whole tower set: hero, entrance, lobby, lounge | In all images |

What not to carry over: the Station's game and HUD elements, RGB lighting and anything branded.

## Reference set

| Image | What it fixes | Source |
|---|---|---|
| `01-exterior-hero.jpg` | Massing, crown, podium, palms, harbour, blue hour | Higgsfield `gpt_image_2_6`, job `2d30f313`, tower cap (the live site hero) |
| `02-street-entrance.jpg` | Podium face, canopy, centre bay, planters, forecourt paving | Higgsfield, job `fadc1386…`, tower cap, made by the tower-site session |
| `03-lobby.jpg` | Lobby interior, desk, walnut wall, lifts, lounges, pendant | Higgsfield, job `62e00bdf`, 2 credits, this package |
| `bases/sites/kit/public/explorer/aurelle/img/lounge.jpg` | Residents' Club (L2) lounge and bar | Higgsfield, tower cap, tower-site session |
| `bases/sites/references/IMG_3474-3477.PNG` | The target (Solenne reels): hero with floor card, rendered isometric cutaway, room views | Markus |
| `docs/renders/house-garage/`, `docs/renders/single-level/` | The Station's own concept renders, for material matching | Station sessions |

## Rules for the next images

- Same camera language: eye level, 24 mm, verticals straight, symmetric where the architecture is.
- Blue hour, warm 2700 K inside. No people, text or logos.
- Pass `01-exterior-hero.jpg` and `02-street-entrance.jpg` as references so the stone, bronze and
  light stay the same, and quote first. Prices, from the quotes: 2k high is 2 credits (about $0.10);
  4k high is 3.25 credits.
- Label every image a concept, AI-generated, as `property.json` `disclosure` does.

## Open decisions for Markus

1. **Curved glass:** add it at the sky terrace and crown corners to tie the tower to the Station, or
   keep the straight slab already in the hero. Changing it means a new hero, and the floor bands
   would need calibrating again.
2. **End glazing:** the lobby render shows glass at the lounge ends. The plan keeps the podium's
   north and south ends solid travertine. Glaze the ends to match the render, or keep them solid.
3. **Desk stone:** pale veined stone (as rendered) or the Station's black marble.
4. **Name:** "Aurelle" is also used by a public GitHub project (`TOWER_RESEARCH.md`). Rename before
   the demo is shown to anyone.
