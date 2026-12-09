# The property explorer (Premium tier)

A building or listing as a website: scroll a cinematic tower, hover or tap a floor to see its
residences, step into an isometric cutaway of the floor with numbered hotspots, then into a room.
Private Tour and Book a Call are wired to the site kit's assistant and booking. It is built from
the references in `references/` (IMG_3474 to IMG_3477) and priced as the top tier in `TIERS.md`.

Where it lives, all inside `kit/`:

| Path | What |
|---|---|
| `public/explorer/property.json` | **All the property's data.** Swap this and `img/` and you have another building. |
| `public/explorer/index.html`, `explorer.css`, `explorer.js` | The page. No build step, no dependencies, no third-party requests. |
| `public/explorer/model.mjs`, `iso.mjs` | Resolving, checking and formatting the data, and the isometric projection. Shared by the page, the tools and the tests. |
| `public/explorer/themes/*.json` | Theme overlays for previewing: `?theme=linen`, `?theme=slate`. |
| `public/explorer/img/` | The demo's placeholder images (drawn by the tool, below). |
| `public/explorer/aurelle/` | **The full-floor demo** (Aurelle Tower, fictional): its own `property.json` and `img/`. Open it with `?p=aurelle`. |
| `tools/explorer.mjs`, `tools/explorer-placeholders.mjs` | `check`, `slots`, `placeholders`. Send nothing, need no key. |
| `sites/calder.mjs`, `sites/aurelle.mjs`, `lib/explorer-facts.mjs` | Each demo's assistant and bookings. Its facts are written out of `property.json`, so the page and the assistant cannot disagree. |
| `test/explorer.test.mjs` | The data checks, formatting, hotspot maths, placeholder pipeline, assistant facts and the full-floor mode. |
| `tools/explorer-browser-check.mjs` | A real Chrome pass over the full-floor demo (1440 and 390 wide) and Calder as a regression; needs Playwright. |

## Run it

```bash
cd bases/sites/kit
KIT_FAKE_MODEL=1 node dev.mjs          # http://localhost:8888/explorer/   (canned assistant, no key, no cost)
node tools/explorer-browser-check.mjs  # Chrome: full-floor demo at 1440 and 390, Calder regression, screenshots to /tmp/explorerqa
node tools/explorer.mjs check          # the data file: errors, warnings, what the page will say about its imagery (add --data public/explorer/aurelle/property.json)
node tools/explorer.mjs slots          # every image slot, its state, and a Higgsfield prompt for each (out/explorer/slots.md)
node tools/explorer.mjs placeholders   # draw a placeholder for every missing .svg slot (add --force to redraw ours)
npm test
```

`?debug` on the page outlines the tower's hover zone, which is how you tune `hero.tower` to a real render.
Deep links work: `#/u/21A` opens a residence's cutaway, `#/u/21A/primary` its primary bedroom. `?p=aurelle` opens the full-floor demo
(`#/u/21` is floor 21's whole residence). A client's own build just ships its own `property.json` beside the page and needs no `?p=`.

## The data file

Everything on the page is read from `property.json`; nothing about a building is in the code. Prices,
sizes, beds, baths, availability, room names and copy are the file's and nothing else. `check` fails on
the mistakes a swap makes (duplicate unit ids, a unit on a slot that does not exist, a room outside its
residence, an available unit with no price, an image path that leaves the folder, a colour that is not a
colour).

```
property     id, name, tagline, location, developer, currency, locale, units ("ft" or "m" to start in)
disclosure   imagery: placeholder | ai-generated | renders | photographs; concept: true; note; label (optional)
booking      site: the kit site id (holds the Cal.com link and the assistant); kit: the kit's address if not same-origin
theme        palette {bg surface ink muted line accent accentInk}, fonts {display body files[]},
             shape sharp|soft|pill, caps upper|none, placeholder {sky[2] glass glow}  (colours for drawn placeholders)
copy         every UI string, with {name} {unit} {level} style tokens: this is the client's voice
hero         image, alt, size [w,h], tower {x:[l,r], y:[top,bottom], edges?}   fractions of the image
types        Residence A... : name beds baths area(sq ft) footprint [w,d](ft) view blurb rooms[]
               room: id name label? kind(living|bed|bath|laundry|other) rect [x,y,w,d](ft, inside the footprint)
                     image alt blurb   (a room with an image gets a numbered hotspot and a room view)
plates       typical, penthouse...: image alt footprint [w,d] slots{ A:{type origin[x,y] pin? hotspots?} }
floors       level, plus either  name blurb (an amenity floor)  or  plate, cutaway?{image alt}, units[{id slot status price?}]
amenities    name level blurb
```

How it fits together: a floor points at a **plate** (the floor layout), a plate has **slots** where residence
**types** sit, a unit is one slot on one floor with its own status and price. So a 30-floor tower is about
74 short lines of units, and the types and rooms are written once.

Hotspots: by default they are computed from each room's `rect` by the same isometric projection that draws
the placeholder cutaway. With a real render, place them by eye: give the slot
`"hotspots": {"living": {"x": 31.2, "y": 40.5}}` (percent of the image) and, if you want the unit outlined,
`"pin"`. Hero floors are evenly spaced between `tower.y`; for a podium or uneven floors give
`tower.edges` (rising y fractions, top of the top floor to bottom of the lowest).

Units and money: sizes are stored in square feet and feet; the ft/m toggle converts on the page. Prices are
formatted for `locale` and `currency`.

## Theming: every build looks different

One file sets the look and the voice, so a client's build is a data change:

- **Palette and type** (`theme.palette`, `theme.fonts`; self-hosted font files go in `theme.fonts.files`, woff2, relative path).
- **Shape and case** (`sharp` square cards and buttons with tracked capitals, to `pill` with sentence case).
- **Voice** (`copy`: hero line, hints, button words, table headings, the question a Private Tour sends the assistant).
- **Placeholders follow the palette** (`theme.placeholder`), so even the stand-in images change per client.

Checked: the demo (verdigris and brass, sharp, capitals), `?theme=slate` (charcoal and orange, condensed type)
and a full second build, "Marlowe House" (light linen, sage, pill buttons, sentence case, its own placeholders),
made by changing only `property.json`.

Rule for builds: no two clients in the same market share a palette family, type pairing and shape. The look is
chosen with the client's own brand and building, never copied from a reference.

## Image slots (for Higgsfield renders)

`node tools/explorer.mjs slots` lists every slot for a property file with a prompt written from its data. The spec:

| Slot | Count | Size and shape | What it must show |
|---|---|---|---|
| **Hero** `hero.image` | 1 | 16:9, at least 2880×1620 | The whole building, centred, crown to base in frame, dusk or golden hour, lit windows, no people, no text. The page dollies from its base up to its crown, so keep the sky above the crown and water or ground below the base. After rendering, set `hero.tower` to where the tower actually sits (use `?debug`). |
| **Floor cutaway** `plates.<p>.image`, and optionally `floors[].cutaway.image` | 1 per plate (minimum); 1 per floor if floors really differ | 16:10, 2400×1500 | An isometric cutaway of the whole floor plate: far walls full height, near walls cut at knee height, furnished, every residence on the floor visible. Use the placeholder (open the SVG, save as PNG) as the structure reference image so rooms land where the hotspots are. |
| **Room view** `types.<t>.rooms[].image` | 1 per viewable room per type | 16:10, 2400×1500 | The room at eye height, wide lens, the actual finishes and view. Living and Kitchen, Primary Bedroom and Primary Bath are the reference set; add rooms freely. |

Delivery: JPEG or WebP, under 500 KB each, saved at the path the file names. A slot whose path ends `.svg` and
whose file is missing gets a placeholder; a missing `.jpg` is reported by `slots`, not faked. Alt text for every
image is required by `check`.

**Placeholder pipeline (no paid keys).** `placeholders` draws the hero (a dusk tower and skyline), a furnished
isometric cutaway per plate and a perspective room view per room, all from the data file and the theme's colours.
The explorer works end to end on them: the demo is made from nothing else. Real renders replace them one at a time
by changing the path in the file (`img/hero.svg` to `img/hero.jpg`); a real file is never overwritten, and `check`
refuses to publish "AI-generated" wording while any slot is still a placeholder.

**Honest labelling.** `disclosure.imagery` decides what the page says about its pictures: placeholder, "Concept demo,
AI-generated imagery" (once every slot is a generated render), renders, or photographs. Samples are always labelled
as concept and fictional. For a real client's building, AI renders are impressions, not the building: the client
approves each image, rooms must match the approved plans, and the wording follows their marketing and any local
rules (have it checked; this is not legal advice).

## Booking and the assistant

Private Tour opens the kit's assistant already asking about the exact unit ("I'd like a private tour of Residence A
on floor 21 (unit 21A) at Calder Tower"); the assistant answers only from the facts written out of `property.json`.
Book a Call goes to the site's Cal.com link (`BOOKING_URL_<SITE>`, the notes field filled with the unit) once there
is one, and falls back to the assistant and its lead form until then. Leads and bookings reach JARVIS through the
existing feed; nothing is sent from here. In the browser the page loads the kit's `widget.js` with `data-site` from
`booking.site`; no key is in the page.

## Making a client's build

1. Intake: plans, unit schedule, prices and availability, brand, photos or renders they own, who answers the calls, and the visual reference for the signature effect (its record per `docs/web-design/EFFECTS_STANDARD.md`).
2. Copy `public/explorer/` into the client's own site folder; replace `property.json` (types, plates, floors) and clear `img/`.
3. Set `theme`, `copy`, `disclosure`, `booking.site`; change the `<title>` and description in `index.html` (`check` warns if the title lacks the name).
4. Add `sites/<id>.mjs` (copy `calder.mjs`) and a line in `lib/sites.mjs`; set `BOOKING_URL_<ID>`; add the client's origin.
5. `check`, then `placeholders`: the client sees a working explorer straight away, at no render cost.
6. Render the slots, drop them in, set `hero.tower` and any hotspots with `?debug`, set `disclosure.imagery`, `check` again.
7. Render at phone, tablet and desktop widths and look at each state. Then Markus deploys; JARVIS never does.

## Full-floor buildings (every floor is the whole residence)

For a tower where each floor is one apartment or penthouse, set `"fullFloor": true` in `property`. The file is then shorter, and
the page behaves the way the reference reels sell it: scroll the tower, hover a floor for its residence card, click and you are
in that floor's cutaway with its room hotspots, then room views, then Walk this residence. Demo: **Aurelle Tower** (fictional,
26 residences on floors 3 to 28, three whole-floor plans, `?p=aurelle`).

```
property     ... plus "fullFloor": true
types        A, B, P: the whole floor. name beds baths area footprint[w,d] view blurb rooms[], and the floor's own cutaway:
               image, alt            (one image per floor plan, 16:10; the placeholder tool draws it)
               (optional) pin, hotspots   placed by eye over a real render, as for a plate
floors       a residence floor: level, plan ("A"), status, price? , and if it differs from the type's: view, name, blurb, id
             an amenity floor:  level, name, blurb
```

No `plates`, `slots` or `units`: `normalizeFullFloor` (`model.mjs`) turns each type into a plate and each floor into one unit
(its id is the floor number, `#/u/21`), so the checks, the walk, the assistant facts and the placeholder tool all keep working.
`check` refuses `plan` mixed with `plate` or `units`, a `plan` that is not a type, a type with no cutaway `image` or `alt`, a
duplicate id, and an available floor with no price, like the rest.

What changes on the page when it is on:
- **Hover card** (desktop) is one residence: floor number, name, beds, baths, size, **Faces** (the view direction, per floor if
  it differs), the price or its status, and a Step inside button. With a mouse a click on the floor goes straight into the
  cutaway; on a phone the first tap shows the card and Step inside (or a second tap) opens it.
- **Cutaway** has no other-unit pins or tabs (there is one residence), the room hotspots, the level switcher over every residence
  floor (ArrowUp and ArrowDown also change floor), the panel with Entire floor, price, view, Walk this residence, Private Tour and Book a Call, and
  the ft/m toggle. Room views and A/D or arrow keys work as before.
- **Residences** shows each plan's cutaway as the card's picture, then a table by floor with the view.
- The page title is set from the file; the walk (`walk/#/aurelle-21/primary`) builds a tour for any floor, reading its images from the
  property's own folder (`towers[].assets` in `walk/tours.json`, and `back` carries `?p=aurelle` so Back to the floor plan returns to it).

**A real client supplies:** the one JSON (`property.json` with their theme and copy), a floor plan image or render per plan, a render per room
view, and the hero. Draw every missing image with `node tools/explorer.mjs placeholders --data <their property.json>` so they see a
working explorer straight away; copy `sites/aurelle.mjs` to `sites/<id>.mjs` and add the line in `lib/sites.mjs` for the assistant.

**Different from a template, by data:** the demo uses a Didot-style display face, Avenir/Helvetica body, rose-copper on blue-hour navy,
pill buttons and sentence case, against Calder's Palatino, brass on verdigris and tracked capitals. `theme.placeholder` also takes
`crown: "setback"` (a stepped top instead of a mast) and `cols` (window columns) so even the stand-in hero is not the same tower. The
scroll-reveal on the sections below the hero only hides a block until it arrives and always shows it (blocks above the view are
revealed at once, reduced-motion skips it), so no gap is left blank.

## Walk mode (Street View for a property)

`kit/public/explorer/walk/` (open `http://localhost:8888/explorer/walk/`): click a floor, see its rooms, then walk room to room with
the arrow keys or WASD, or the on-screen pad and the route map. Moving forward pushes into the next room, left and right slide,
back pulls out; the still also drifts slightly with the mouse. `V` plays a transition video between two rooms where one exists
(any key skips it), `M` hides the map. Deep links work: `#/ridge-rd/study`. Everything is in `walk/tours.json`: levels (the
floors), nodes (a room: image, alt, blurb, `links` to neighbours by direction, `at` for the map) and `clips` (a video for one
`from>to` move). Links are written as a route and also walk back; S always retraces your steps. `nav.mjs` holds the graph and
keys and is covered by `test/walk.test.mjs`.

```bash
cd bases/sites/kit
node tools/walk.mjs stage           # copy the Ridge Rd photos and draft clips from ~/RealEstate/Inbox into walk/media/ (git-ignored)
node tools/walk.mjs check           # validate tours.json and report which images and clips are on disk
node tools/walk-browser-check.mjs   # drive the page in Chrome: floors, keys, clip, deep link, the whole Furman route and floors, phone width (needs Playwright)
```

Two tours: **117 Ridge Rd** (Rumson NJ; 11 of Markus's listing photos, a house, so two floors: Grounds and Inside) and **90 Furman St,
Apt 1010** (Brooklyn; the Zillow photos could not be downloaded, so it shows drawn placeholders, labelled as such, until they arrive).
Rights: the Ridge Rd photos belong to the listing's agent and photographer, so they never enter git (`walk/media/` is ignored), the page
labels itself an internal practice sample, and it is not deployed. A fresh clone shows a "photos not on this machine" card until `stage` is run.

What is honest and what is not: the Ridge Rd route follows the photo order and there was no floor plan, so it is indicative, not the
real layout. The Ridge Rd video transitions are now the real Kling start/end-frame clips (8 of 8, staged 2026-12-06; the run was Markus's, capped
at $4, $2.45 billed for the 8), and the Furman St ones are free crossfade drafts until its Kling run is approved. No paid call is made
by anything in this kit.

**The tower leads into the walk (floor, residence, room, then walk).** In the Calder explorer, the floor plan's panel has
Walk this residence, and each room view has one too (it opens the walk standing in that very room). The walk page builds the
residence's tour on demand from `property.json` (`walk/tower.mjs`, address `walk/#/calder-21A/primary`): the rooms that have a
view, in plan order, each link written by which way the plan turns (living to the bedroom to its east is forward, the bath south
of that is a right turn). Its Floors panel becomes the residence, and Back to the floor plan returns to the same residence and
room. The Calder Tower tab opens the cheapest residence still on sale. `towers` in `tours.json` lists which property files to
read. All 74 residences make a valid tour; each has three rooms with views today, because the placeholder set draws three per type.
Video transitions for a residence go in `property.json` as `"walk": {"clips": {"A": {"living>primary": "walk/media/calder/A-1.mp4"}}}`
(path from the explorer folder, per residence type); nothing else changes.

**Swapping in the real thing, when it exists.**
- Kling clips (paid, needs Markus's yes and a cap; the run is `bases/realestate/transitions.py run --go`, never started from here):
  once they are in `bases/realestate/out/<listing id>/transitions/kling_o3_flf/t-NN.mp4`, `node tools/walk.mjs stage` copies those
  over the free drafts (it says how many of each) and rewrites the tour's disclosure note to say Kling (all, or "N of M"). `node tools/walk.mjs status`
  (free) shows, per tour, the photos and Kling clips on disk and prints the exact paid command. Ridge Rd: the listing json is
  `~/RealEstate/Inbox/ridge-rd/walkthrough/listing.json`, listing id `ridge-rd` so clips land where `stage` looks; `transitions.py plan`
  quotes 10 transitions, 62.5 credits, about $3.06 (inside his $4 cap), though the tour only uses 8 of them (no t-06, t-07).
  All 8 the tour uses (t-01 to t-05, t-08 to t-10) came back from the run Markus approved and are staged; the disclosure note now says
  "The video transitions are Kling start/end-frame clips (Higgsfield)". Frames looked at: continuous camera moves (porch to door to
  hall; hall past the stair into the next room), not zooms. Their QC flags some clips as ending off-photo (SSIM 0.7 to 0.9), which is
  the model's own drift at the end frame; judged by eye, they land on the right room.
- Furman St clips: its tour is a graph of rooms, not a photo sequence, so `node tools/walk.mjs plan furman-st` chains each room's
  `forward` link (the continuous walk; left, right and up stay cuts) into a clean `kling-listing.json` beside the photos, sets the
  tour's `clips` to the exact `t-NN.mp4` names `transitions.py` will write, and prints three commands: the free quote, the free
  crossfade drafts and the paid run. Quote (free, from the Higgsfield CLI): 10 transitions, 62.5 credits, about $3.06. The free
  crossfade drafts are made (`transitions.py control`, into `out/furman-st/transitions/crossfade-control/`), staged, and the note now
  says so; the paid run needs Markus's yes and a cap (it is the same price as Ridge Rd's).
- Furman St photos: put them in `~/RealEstate/Inbox/furman-st/`, run `node tools/walk.mjs scaffold furman-st` (one room per photo,
  in file order, replaces the drawn placeholders) then `stage`; look at each photo and write its name, alt text and blurb; the
  check warns until the `needsNaming` flags are gone. The folder is empty today, and Zillow blocks the download, so this needs his
  signed-in Chrome or the photos by hand.

Not done: only checked in Chrome at 1440 and 390 wide, not Safari, Firefox or a screen reader; no true 360 panoramas (stills only, so
"look around" is a parallax drift, not a turn); no swipe gestures.

## Room graph, plan pins and Book a Call (walk mode and tower)

Each tour reads a **room graph** (`kit/public/explorer/walk/rooms/<tour>.rooms.json`, schema `roomgraph/1`, logic in `walk/rooms.mjs`):
rooms (id, name, `kind`, level, plan size, pin or schematic rectangle), the **views** each room has (the tour node and photo, `facing`: the
direction that view looks, and which one is `best`), and **connections** between rooms (`via` door, arch, open, opening, french-door, glass-door,
stair or adjacent; `evidence` seen in a photo, on the floor plan, inferred or a guess; a `note`). Rooms nobody photographed are in the graph with
no views, so a hall's dining-room opening shows as "no photo" rather than disappearing. A tower residence gets the same shape built from its
plan (`tower.mjs` `unitGraph`: every plan room, a connection wherever two rectangles share a wall of 2 ft or more, evidence "plan", via "adjacent").

- **Ridge Rd** (`ridge-rd.rooms.json`): 10 rooms and 11 openings from the 11 photos, carried over from `bases/realestate/layouts/ridge-rd.layout.json` with a facing for every view. No floor plan exists, so its plan is a labelled schematic.
- **Furman St** (`furman-st.rooms.json`): 17 rooms and 15 connections from the 17 photos **and the listing's own floor plan (photo 12, unit N-1010)**. Names and sizes are the plan's own (kitchen 16' 0" x 16' 9", roof terrace 32' 0" x 62' 6"), levels follow the plan, pins sit on the plan at the room each photo shows. Doubtful matches say so (`confidence: low`: the den is matched to p16 by the cushions that also sit on the living room sofa in p13; the bedroom and the small bath are one of several on the plan). The plan header is cropped in the source, so no total area is claimed.

What the walk page does with it: a kind and level chip and the plan's room size under the room title; "Looking <facing>" with a "Best view of this room" link when you stand on a side angle; a **Connects to** list (jump to that room's best view, how the opening is known; no-photo rooms are listed but not links); a **Plan** button (key `P`, Escape closes) showing the listing's own floor plan for the level with numbered pins and a legend (click to walk there), or a labelled schematic of the room shapes where there is no plan (Ridge Rd, and every tower residence, to scale in feet). **Book a Call** is in the top bar on every view of every tour: the site's Cal.com link with a note naming the room (`Looking at 90 Furman St, Apt 1010, Kitchen.`, or the unit and room for a tower residence), else the assistant opens already asking. The listings book through the `walkthroughs` site (`booking` in `tours.json`), the tower through `calder` (from `property.json`).

In the tower explorer itself the room view now has **Book a Call** beside Private Tour (it stays on a phone, where Private Tour is hidden), and **A / D** step between rooms like the arrow keys; Walk this residence opens the WASD walk.

`node tools/walk.mjs rooms [tour id]` (free) prints each tour's graph and sorts every planned clip into a reframe (same room, reads as a pan), a move through an opening (through an unphotographed indoor room counts; the weakest evidence on the way is named) or a cut (the rooms do not touch, so the model dissolves through a wall) and prices the cuts: **Ridge Rd's 8 clips reproduce the eyes-on audit** (the sitting room to billiard room clip crosses a wall); **Furman St's planned 10 include 3 across a wall** (living room to primary bedroom, bedroom to bath, gym to playroom): 18.75 credits, about $0.92, better as hard cuts before anything is paid for. `check` validates every graph (every photo in exactly one room, one best view each, connections between real rooms, pins inside their crop). `stage` also copies each level's plan image (`p12.jpg`) from the inbox into `walk/media/` (ignored, like the photos).

## The tower website (the sellable page around the explorer)

`kit/public/explorer/tower/` (open `http://localhost:8888/explorer/tower/`, `?p=<tower>` for another property file) is the Signature-tier landing
page: one long cinematic page that sells a tower and hands every click to the explorer and the walk. Same one `property.json`, plus a `site` block.

| What | Where |
|---|---|
| Page, no build step | `tower/index.html`, `tower.css`, `tower.mjs` (browser), `landing.mjs` (model, markup, checks; pure, runs in Node too) |
| Data | the tower's `property.json`: `theme` (palette, type, shape, case), `copy` (voice), and `site` (below) |
| Tools | `node tools/tower-site.mjs check [--data …]` (data checks plus the `site` block), `node tools/tower-site.mjs build [--data …] [--out dir]` (a complete static `index.html` for search engines and no-script visitors; the script adopts it) |
| Checks | `test/tower.test.mjs` (12), `node tools/tower-browser-check.mjs` (Chrome at 1440, 768 and 390; screenshots to `/tmp/towerqa`) |

What the visitor gets, in order: hero (name, line, Climb the tower, Private Tour) → facts band computed from the file (residences, levels, priced
from, size range) → **the climb**: the page pins a tower render and scrolls from the lobby to the crown, a level and elevation readout rises and one
chapter card per band of floors fades in; at the top it settles and **hovering a floor** (tap on a phone) shows that floor's residence card with beds,
baths, size, view and price or status, and clicking goes to that floor's cutaway in the explorer (`../?p=aurelle#/u/15`) → the three plans as cards
with their cutaway → a floor-by-floor availability ledger with plan filter → room views by plan (each opens the explorer's room view) → Walk this
residence (W A S D) → amenities → Private Tour and Book a Call → the concept note. The header's ft/m toggle re-renders every size; Private Tour and Book
a Call use the kit exactly as the explorer does.

The `site` block (all optional; `validateSite` reports mistakes):

```
site.sections   order and choice of: hero architecture facts tower residences ledger rooms walk amenities neighbourhood visit inquiry
                (a client can drop or reorder them; a section whose data is missing is left out)
site.architecture   {title, body ({floors} filled in), image {src, small, alt}, materials [{name, text}]}: the eye-level entrance and facade
site.amenityImage   {src, small, alt}: a picture beside the amenities list
site.neighbourhood  {title, body, image, places [{name, text}]}
                with `inquiry` in sections the header's Book a Call becomes Inquire, plan cards and ledger rows get Inquire and Details (a residence
                sheet), the form lists every unsold residence with its price or "Price on request", and phones get a Residences / Inquire bar
site.facts      which numbers open the page: residences floors available from area beds top
site.chapters   [{levels:[3,14], eyebrow, title, body}] one per band of floors; {plan.A.name} {plan.A.area} {plan.A.beds} {plan.A.view} {from} {top} are
                filled from the same file, so copy and data cannot disagree; check warns when floors have no chapter
site.copy       the page's own words (heroCta, towerTitle, ledgerTitle, roomsTitle, walkTitle, visitEyebrow...); everything else uses `copy` and defaults
site.walk       {level} which residence the walk band opens
site.seo        title and description; site.heroPosition: CSS object-position for the hero picture
```

**Different per client by data:** type, palette, shape and case come from `theme` (`?theme=slate` and `?theme=linen` preview two other looks and two other
voices without touching the page); section order, chapters and wording from `site`. The hero and the tower are night scenes whatever the theme (they keep a
dark scope so text over the picture always reads); everything below them follows the theme.

**Reveal-safe:** nothing is hidden until the script has run; blocks in or above the view show at once, the rest as they arrive, a scroll sweep backs up
the observer, print and reduced motion show everything, and reduced motion drops the pinned climb for a plain tower you can still hover. The browser
check scrolls the whole page at all three widths and fails on any block left hidden, any blank viewport, sideways scroll, broken image or console error.

**Making one for a client:** copy the Aurelle folder, replace `property.json` (types, floors, theme, copy, `site`), run `tools/explorer.mjs placeholders --data …`
so they see a working site at no render cost, `tools/tower-site.mjs check`, then replace the placeholder images with approved renders (see Image slots). Set
`disclosure` honestly; `tower-site.mjs build` omits `noindex` and adds `ApartmentComplex` data only when `disclosure.concept` is false.

**Aurelle as an architectural editorial (2026-12-07):** hero (Explore residences) → architecture (entrance render, materials) → facts → the climb →
plans with Inquire → ledger with Details and Price on request → rooms → walk → amenities with the lounge → neighbourhood (the quay) → the inquiry form,
which posts to the kit's `/api/lead` as site `aurelle` with the chosen residence first in the message. Scrolling is native (the eased scroll is off).
The hero holds the lobby frame while the architecture section slides over it. `node tools/tower-journey-check.mjs` drives it: 34 checks at 1440 and
390, reduced motion and scripts off. Calder keeps its original page (its file has no `site.sections`).

**Aurelle as one connected tour (`site.mode: "tour"`, 2026-12-07):** five chapters, each a tall block with a sticky stage whose camera is a pure
function of scroll, so scrolling stays native and going back up replays it in reverse.

1. **Arrival** (`#top`): street-level quay, the camera moves toward the entry and crossfades to the entrance and the lobby; Explore residences is on
   screen from the first frame.
2. **Architecture** (`#architecture`): the camera rises up the facade and settles on a material detail; four short material notes open in place.
3. **Residences** (`#residences`), the signature beat: the photographed tower dims and the drawn elevation takes its place on the same floor edges,
   then settles beside a panel. Pick a floor (click, or arrow keys, Home and End on the floor buttons) for its plan, beds, baths, area, outdoor space
   and price or "Price on request"; Floor plan and details opens the residence sheet; a compare table of the available residences sorts by beds, area
   and outdoor space. Under 1000px wide the same choices are a plain list of cards with Details and Inquire.
4. **Inside** (`#inside`): the chosen residence's own room pictures.
5. **Visit** (`#visit`): the view from a residence window resolves into a card with the location and **Request a viewing**; **Download brochure**
   appears only when `site.brochure.href` names an approved PDF (none yet; `check` warns).

The selection follows the visitor: the inquiry form's topic is set to the chosen residence (unless they changed it themselves) and Request a viewing
and every Inquire land on the form with it. The header has Architecture, Residences, Inside, Visit, Contact and Inquire throughout; phones keep the
Residences / Inquire bar. Phones get the same chapters with half the zoom and shorter scenes; reduced motion, scripts off and narrow residences show
each chapter as a still with its panel, every action still there. Data: `site.mode`, `site.tour` (`images`, `arrival.frames` with camera keys
`{at, z, s}` and captions, `architecture.frames`, `residences` copy, `inside`, `visit.image`), `site.architecture.materials[].text`, `types.*.outdoor
{kind, area}`, `site.brochure`. `validateTour` checks images, chapters and floor edges. Checks: `test/tour.test.mjs` (7), `tower.test.mjs` (17; the
classic page is still tested with `mode` removed), `node tools/tower-journey-check.mjs` (42 at 1440 and 390, reduced motion, scripts off, slow media).
Screens: `out/tower-tour/`, `out/tower-site/journey/` (before: `out/tower-site/journey-classic/`). Two new AI images (facade detail, window view; 4
credits) plus the tower-design session's lobby. A tower file without `mode: "tour"` keeps the classic page.

Not done: a cutaway's Close and Back to tower go to the explorer's own hero, not back to this page; no real renders yet (every image is a drawn placeholder,
labelled Illustrative on the page); Chrome only; the prerendered page is not deployed anywhere.

### The zoom, photo cutaways and the way back to the tour (2026-12-07)

- **One continuous move.** Choosing a floor on the tower leans the tower in on that floor (scale 2.4, dimmed and blurred) while the cutaway
  grows out of the floor's band; a room pin flies the cutaway in on that pin (scale 3.2) and the room photo fades up; Back plays each move in
  reverse. Web Animations only (`zoomIn`, `zoomOut`, `zoomToRoom` in `explorer.js`); reduced motion gets a plain fade, a deep link opens
  without the zoom.
- **Photo cutaways.** A type's `image` may be a photo (`img/plates/A.jpg`); it gets a soft edge fade (`img.photo`) and its room pins come from
  `hotspots` (`{room: {x, y}}` in %), with `pin` set so no outline is drawn. Aurelle: A, B and P are AI-generated cutaways; the Great Room
  and Primary Bedroom are photos, the kitchen, bath and library are still drawn. The label says so.
- **From the tour.** The tour's selection has **Enter the 3D floor** (`enterHref` in `tower/tour.mjs`), which opens
  `explorer/?p=aurelle&from=tour#/u/17`; there the back button reads **Back to the tour** and Close returns to
  `tower/?p=aurelle&sel=17#residences` with that floor still selected and the inquiry topic set. The prerendered tour reads its property key
  from `data-property` so its links keep `?p=`.
- Checked by script in Chromium at 1440 and 390 (26 checks: hover, zoom in, pins, room photo, tabs, back, zoom out, tour round trip,
  reduced motion); `explorer-browser-check.mjs`, `tower-journey-check.mjs` 42/42 and 157 kit tests pass. Not in Safari or Firefox.

### Aurelle as an original Miami tower, and a light luxury theme (2026-12-07)

- **New tower.** The blue-hour glass tower looked like towers seen elsewhere, so Aurelle is now an original white tower on Biscayne Bay:
  balconies that flow in soft waves, sea-glass windows, an open sail crown, a palm-ringed podium, at sunset (`img/hero.jpg`, with the
  arrival court, bay walk and balcony detail made from it). The data follows the picture: 22 residences (A 3–14, B 15–22, the Crown
  Penthouse 23–24) and the sky terrace at 25; `hero.tower.edges` were measured on the image so each band sits on its slab.
- **Light theme.** Ivory `bg`, sea-ink `ink`, one terracotta `accent`, `shape: sharp`, `caps: upper`, Instrument Serif and Geist. The
  explorer sets `data-scheme` from the background, and a light scheme drops the milky vignette and uses a warmer floor band; the tour's
  residences chapter now takes its colours from the theme too, so dark themes (Calder) are unchanged.
- **Floating cutaways.** The three plates are transparent WebPs (`img/plates/A.webp` …, backdrop keyed out from the border inwards), so
  the 3D floor sits on any theme; P was redone fully in frame and its pins re-placed.

### Signature effect: the prism glint (record, per `docs/web-design/EFFECTS_STANDARD.md`)

| Field | Aurelle |
| --- | --- |
| Treatment | Prism: a narrow, directional glint. Aurelle is sold on its curved glass, so the light belongs on the glass the visitor chose. |
| Reference | The tower's own opening photograph (`aurelle/img/hero.jpg`, `hero-wide.jpg`, `hero-phone.jpg`): the white wave balconies and their continuous window bands at sunset. |
| Borrowed | The curved window band of one floor, traced from the photographed slab edges (`site.tour.hero.tower.edges`/`slabs`), with a warm-white core and a faint cool fringe like sunset on low-iron glass. |
| Surface | The tour's opening (`/explorer/tower/`, `.t-hpick`), on the selected floor's band only, in the band's own fractional placement and clipped to the glass: the band's outline less the white slab along its top (0.38 of a storey) and the rail cap along its bottom (`band().glass` in `tour.mjs`). It is laid inside the photograph's world (`.t-world`), so the camera move carries it frame for frame. It travels from just off the band's left edge to the centre bay the camera aims at, then fades as the camera passes the balcony door (gone by 0.8 of the push). It is never on other floors, the sky or any text. It also runs on the residences scene's elevation route (same code, that band's full outline). It runs only on floors with a `floors[].enter` room (today Floor 12): the rest open their residence directly, with no move and no glint. The reviewer confirmed it follows Floor 18's band correctly when 18 is given an enter block; making more entry rooms is render work and has not been done. `pointer-events: none`, `aria-hidden`. Code: `tower/enter.mjs` `glint()`, `tour.css` `.t-glint`. |
| Touch | Since 2026-12-08 a phone (760 px wide or less) opens the residence directly when a floor is tapped, so neither the move nor the glint plays there. Back to tower is direct too, with Floor 12 still chosen and highlighted. On a touch screen wider than that it plays on the tap that enters, the same as a click; there is no hover dependency and no hover preview. The 15% streak rule for screens under 760 px is kept but no longer shows. The floor bands on a phone are only 14–19 px tall; the 44 px alternative is the floor list (Explore residences, then All floors on the caption sheet: rows 60 px tall, every residence with level, name, beds, area and price). Lighter version: a still lit bay with no travel, on Save-Data, 2 cores or fewer, or frames dropping by more than 60 ms in the first quarter second. |
| Reduced motion | No camera move (the link opens the room directly). The chosen floor is written to the tour's own entry (`?sel=`), so Back to tower finds it chosen, and while a floor is picked its band holds a still highlight on the glass at the centre bay (`.t-hglint`, its own screened layer, after the band's label so the band's focus ring and hover rules still reach the label). |
| Route | Tour opening → Floor 12 (click / tap) → The Quay Residence, Great Room → doorway → Back to tower. Desktop 1440×900 and phone 390×844 touch. `?fx=off` leaves the glint out for comparison. |
| Review | 2026-12-07, builder's own pass (Claude). The independent reviewer is pending. Frame pacing and click-to-room, effect on vs off (median of 5): desktop 2207 vs 2193 ms, p95 frame 16.7 vs 16.6 ms, no frames over 33 ms; phone at 4× CPU 2475 vs 2540 ms, identical frames. Recordings: `out/f12-journey/glint-desktop/`, `glint-phone/` (with quarter-speed crossings), stills in `out/f12-journey/glint/` (on, off, reduced). The real façade clip is not in use yet: when one is, the glint ends at the handoff to the clip (it is not tracked inside the footage). Independent review of 5495f09 (2026-12-07, `out/effects-review/aurelle/REVIEW.md`): 5 of 6 conditions passed, phone reduced motion failed. It found: the band's focus ring was lost (the still layer sat between the band and its label), the chosen floor was not remembered under reduced motion, the glint box drifted up to 1.6 px, the streak crossed the white slab and rail, and the streak was too thin on phones. All five fixed by the builder: a focused band shows its ring again; Back under reduced motion keeps Floor 12 chosen with its still highlight, on phone and desktop; the drift is 0.00 px at 0.8 of the push; the streak is on the glass only and wider on phones (`out/f12-journey/glint-fix/`). Also fixed: during the move a resting pointer no longer lights a neighbouring floor. Independent re-check of 9ed93bf (2026-12-08, `out/effects-review/aurelle/r2/REVIEW.md`): **PASS on all 7 checks**, phone reduced motion included. The focus ring is back, the light stays on the glass, drift is 0.000 px, timing with the effect on and off is the same within noise, and the phone floor list has 22 rows at 60 px. Its one minor finding was that the caption sheet's Enter residence and All floors were 42 px tall on the phone, because `.btn.small` in `tower.css` won over the phone rule. That is fixed: both now measure 48 px on an iPhone 13. |

**Re-review of 9ed93bf (2026-12-07, Markus's two paths; existing test results reused: 175 unit tests, journey 45/45, 24 edge cases, 5 fix checks).** Evidence in `out/f12-journey/rereview-9ed93bf/`.

| Path | Steps | Result |
| --- | --- | --- |
| Phone (iPhone 13, touch), reduced motion | Tap Floor 12 on the façade → the Great Room opens (`#/u/12/living`) → tap Back to tower | **Pass.** After Back: `?sel=12`, Floor 12 is selected and the picker is open. Its still highlight is shown, clipped to the glass outline (not the band's full outline). No animated push: no animation ran on the opening, the photograph's world has no transform, and the frames at 0 ms and 1200 ms after the return are identical. No script errors. |
| Desktop 1440×900, keyboard only | Tab ×8 → Explore residences → Enter → a floor band has focus → ArrowUp | **Pass, with a contrast finding.** Enter focuses Floor 12 (`:focus-visible`) and draws a 2 px ivory ring (offset 2 px) around its row. ArrowUp moves focus and selection together to Floor 13. The ring is visible, and it is a different mark from the selected floor's terracotta fill (an outline versus a fill, in a different colour), so the two are distinguishable. The ring's contrast against the façade around it is 1.37–14.4:1 (median 2.56): 41% of its edge reaches 3:1, and it falls short where it crosses the white slab and the pink sky. If 3:1 is the bar (WCAG non-text contrast), this step fails on contrast: give the ring a dark inner line under the ivory one. Not changed in this review. |

**Floor 12 façade clips (2026-12-08): tested locally, kept out of the tour.** Two Hailuo clips (10 + 10 credits, Markus's 20-credit cap reached, logged in `docs/higgsfield_spend.jsonl`), each from the façade frame at the handoff (Floor 12's band centred, 0.74 of the push) to the Great Room's own framing. The roof stays out of both. Raw files and contact sheets: `out/f12-journey/clips/`. Evidence: `out/f12-journey/clip-test/`.

| Test | Result |
| --- | --- |
| Landscape clip, first frame on the live façade | Matches: same framing and storeys (SSIM 0.83 against the live capture, softer and warmer). |
| Landscape clip, does the camera stay on Floor 12? | **Fails; kept out of the tour.** Tracking the slabs either side of the frame centre: in the first second the camera rises half a storey, so the centre sits on the slab line instead of the window, from 1.0 to 1.5 s. Between 1.9 and 2.4 s the footage dissolves: the storey height jumps from 126 to 160 px in one eighth of a second, and the curved balconies become a straight-slab façade. After that the centre is in the storey above. The last 2 s (the glass, the room behind it, the settle on sofa and kitchen) are continuous. |
| Phone, a portrait crop of the landscape clip at the centre | **Not used; phone keeps direct room entry.** It inherits the storey drift above. The crop is 608 px wide, upscaled about 1.9× on a 3× phone, so it is soft. At the handoff its sofa, kitchen and horizon line up with the phone room view, but the clip is darker than the room photograph. |
| Portrait clip | **Kept out.** The camera descends to the podium beneath the lowest balcony, by the palms, and a white slab fills the screen at about 4 s. |

`tower/enter.mjs` can now take `floors[].enter.clip` as `{ wide, tall }`, falling back from either to the other. The clip takes over from the push at 0.74 of it, with a 140 ms fade, at its own shape and cover. It is used only if it is loaded within 400 ms of the photograph; otherwise the photograph is used. No clip is configured, so the tour is unchanged.

**Desktop prototype using the clip's usable tail (2026-12-08, no credits): closed, current tour kept.** This was a local-only build behind `?proto=f12`. The push was held on the middle of the selected pane, between its two balcony edges. It slowed to the clip's own speed (1.06 per second in log-zoom, measured from its storeys) and handed over at 2.70 s into the clip, where the storey heights match. The tail was graded to the façade's exposure at the join and to the room photograph's at its end (luma 104.5 against 104.2, then 113.3 against 113.6). Evidence: `out/f12-journey/proto/`. That folder holds both takes, the join sheets, the graded tail and the code as `proto-f12-enter.patch`.

| Join | Result |
| --- | --- |
| Façade photograph → clip | **Fails.** The push already ends at 7× the photograph, and the panes are soft there. No scale or shift lines the clip's tail up with the façade: the match score is 0.02, against 0.76 at the room end. The clip's façade has straight slabs, regular columns and blue dusk. The photograph has curved balconies, no columns and a pink sunset. The 200 ms cross-fade shows both façades at once. |
| Clip → interactive Great Room | **Passes.** The last frame lies on the room photograph at scale 1.00 with no shift. The sofa back, counter and upper window line hold at 0 px from the clip's last frames through the controls appearing. The darkening that follows is the room view's own shade under its controls. |

The independent reviewer (motion reviewer, normal speed, then frame by frame at 1920×1080 and 1440×900) agreed:
- Façade join: fails at 4.20–4.48 s. The photograph goes soft before the join, and the clip reads as a cut to another building.
- Room join: passes, with no furniture movement.
- Smaller findings: a one-frame tone step at the swap to the room view, and five repeated frames inside the clip.

The closing condition ("the exterior runs out of detail before the glass lines up") is met, so the prototype is removed and the tour is as it was before: no clip, and the photograph's push into the room on desktop.

**Floor 12 closed out (2026-12-08).**
- **Phone:** a tap opens the Great Room directly. This is the same path reduced motion uses (`tower/enter.mjs`, `phone` with `reduced`). Because the explorer no longer hands the tour the room to paint first (`explorer.js`, `tour-return`), Back to tower is direct as well.
- **Measured at 390×844 with ordinary motion:** the tap reached the room page in 22 ms, with no push and no `explorer-enter` handover. Back gives `?sel=12`, Floor 12 chosen and highlighted, the picker open, and no camera animation. Evidence: `out/f12-journey/phone-direct/`.
- **Unchanged:** the desktop push (2.2 s, `ph` handed over) and reduced motion.
- **Final checks, output saved in the same folder:** `tower-browser-check` 43 PASS and "all checks passed", exit 0; journey 45/45; explorer "all checks passed"; unit tests 175/175.
- **The two generated clips** (20 credits, job ids in `docs/higgsfield_spend.jsonl`) are archived, not served, in `out/f12-journey/clips/`. No credits were spent after that.

**Floor 12 walkthrough in 3D (2026-12-08).** The supplied walkthrough (`~/Downloads/Aurelle-Tower-Web-Claude`, its
`START-HERE.md` and `site/world.js`) is now the way into Floor 12, at `/explorer/tower/walkthrough/` (`index.html`, `world.mjs`,
`walkthrough.css`). It replaces the phone direct entry and the desktop photo push for Floor 12 only.

- **Route.** Tower → Floor 12 (band, caption sheet or floor list) → the walkthrough opens on Closer view of Floor 12. One camera moves
  through the floor's curved bay, past the railing posts, the sliding-door mullions and the stone threshold, into the Great Room. Back to
  tower plays the same shot reversed, out through the same bay to Closer view, then opens `/explorer/tower/?sel=12`. From the penthouse
  it opens `?sel=23`. `floors[].enter.walk3d` in `property.json` turns this on for a floor; today that is Floor 12 only.
- **Inside.** Drag to look, arrows or W A S D to step, and Walk to with the project's own room names (Great Room, Kitchen & Dining,
  Primary Bedroom, Primary Bath). There is a Cutaway and Eye level, a seated Sofa view and a standing Terrace view (the skyline turn),
  plus one-tap Penthouse: out through the bay, up the façade, in through the penthouse bay, and on to its library. Inquire opens the
  tower's form with the residence chosen (`?inquire=<unit>#inquiry`, handled in `tower.mjs`).
- **Project data.** Floor list, names, beds, area, prices and availability come from `aurelle/property.json`. The tap target is the
  floor's own curved slab, extruded through one storey. Only the chosen floor's glazing is lit.
- **Edits to the package scene.** The sofa now faces the water, with its table and rug moved in front. The bay gained a threshold,
  terrace paving, a sliding-door frame, tracks, a curtain pocket and two glazed side panes. A threshold node on the bay's centre line
  stops the path clipping the mullions. The Library viewpoint now stands back from the shelves. The package's Three.js copy is not
  used: the scene runs on the kit's r185 module.
- **Fallbacks.** Reduced motion enters and leaves directly. Without WebGL the tower link keeps the photo room view; the walkthrough
  page itself shows the Great Room photograph with Open the residence. With no script, a link to the photograph.
- **Labels.** "Concept view · illustrative layout" inside; "Illustrative view · not verified" on the Sofa and Terrace views. The
  panel note says one illustrative interior is shared and the skyline is not a verified view.
- **Media.** Wood, marble and environment textures are from Poly Haven (CC0). The façade texture is the package's Aurelle still. They
  live in `tower/walkthrough/media/`, so the client-site packer leaves them out (`tourpack.mjs` skips `media`). Per the package's
  licence note, confirm clearance before any public distribution.
- **Checks.** Chromium (SwiftShader) by script at 390×844 touch and 1440×900, ordinary and reduced motion, plus no-WebGL. Floor
  selection, balcony crossing, every room, cutaway, sofa and terrace views, penthouse entry, Back with the same floor (12, and 23 from
  the penthouse), and the Inquire hand-off all pass with no script errors. Kit tests 175/175; tower browser check 43 PASS; journey
  check 45/45; explorer check passed. The commit was also run on its own in a clean worktree: 175/175, and phone and desktop routes
  passed. Evidence: `out/walk3d/`.
- **Fidelity gaps.** The tower page (a photograph) and the walkthrough (a 3D model) are separate pages, so the hand-over is a cut,
  not one continuous camera. The 3D tower is the package's procedural model, close to the photograph but not matched to it band for
  band. The interior is one illustrative layout, not Plan A's dimensioned plan. Finishes are simple (no stone vein alignment, no
  recessed pulls). The skyline is generic massing, not view photography. The penthouse arrives through a bay, not a private lift
  lobby. Not tried on a real phone, in Safari or with a screen reader.
- **Review pass (2026-12-08, after the 41 s phone film).** The tower page now hands the walkthrough its photograph and the chosen
  band's position (`walk-enter` in sessionStorage, written by `enter.mjs`), so the walkthrough opens on the same picture with the
  camera matched to that band and dissolves it into the model mid-crossing; Back dissolves the photograph in again before the page
  swap. Moving is continuous (hold the arrows or W A S D, tap the floor to walk there, drag to look with momentum), Pause stops any
  move and Back reverses from wherever it stopped. One destination label replaces "Camera moving" ("Entering Floor 12 · The Quay
  Residence", "Walking to …", "Ascending to the Crown Penthouse"); residence name, room title and the selected room change together on
  arrival. Phone: a compact bar with Rooms and Inquire, Visit the Crown Penthouse under it, arrows and Cutaway under View controls;
  picking a room scrolls the stage back into view. Inquire opens the shared inquiry form in a dialog with the residence shown
  preselected (Floor 12 from the Quay rooms, 23 from the library); closing it leaves the same view. Scene: woven fabric and piping on
  the sofa, a thicker island top with an eased edge and waterfall ends, a task spot and under-cabinet light in place of the ceiling
  hotspot, the sofa and terrace views both turned to the same tower on the skyline with the rail and balcony edge in frame, and a
  library with varied books, a reading chair, side table and lamp. The canvas now redraws at once on a resize (the phone stage
  changes height on entering, which left one blank frame). Checks: the route (pause mid-crossing, Back, every Floor 12 room, Quay
  inquiry, penthouse ascent and library, penthouse inquiry against a stubbed `/api/lead`, Back to `?sel=23`) at 320×568, 390×844 and
  1440×900 with no script errors; reduced motion reaches the same places directly; kit tests 187/187, tower browser check passed,
  journey 45/45, explorer check passed. Evidence: `out/walk3d/states-*`, `out/walk3d/compare/`. Still waiting on owner material:
  a dimensioned Plan A and finish schedule (room sizes, stone and timber), view photography from Floor 12 (the skyline is massing),
  and the penthouse lift lobby (the ascent still enters through a bay).
- **Motion reference for the tower route (2026-12-08, Markus).** The buyer points at the floor they chose and follows it all the way
  inside: the highlight stays anchored to the selected balcony, the camera carries through that bay and lands on the approved Great
  Room view; Back returns to the same floor with its selection intact. Keep the approved phone framing (db68a01) and the direct
  reduced-motion entry. If rendered clips are ever joined, the exact last frame of one is the first frame of the next, and camera
  direction, speed, horizon and light match across the join; watch a window mullion or the balcony rail through the transition,
  which must pass naturally without jumping or bending. Checked against the current route (no new render): the chosen floor's
  bay opens and glows while the camera crosses into it, the entry lands on the approved view at 390×844 and 1440×900, Back from
  mid-crossing returns to `?sel=12`, reduced motion enters directly, no script errors. The route joins no rendered clips today
  (the Floor 12 façade clips stay archived), so the clip-join rule applies only if clips come back.

## What is not done, or not verified

- Full-floor mode: checked by script in Chrome at 1440 and 390 wide (hover, click-through, cutaway, level switcher, keys, rooms, Book a Call
  with a stubbed Cal.com, the assistant, the walk, reveal, no sideways scroll). Not in Safari, Firefox, on a real phone or with a screen
  reader. Its images are drawn placeholders (the room views are the weakest, plain boxes in perspective), so nothing about it looks like
  a finished sale until real renders replace them; the page says so. No real floor plan, photos or client yet.

- Checked in Chromium by script at 390, 820, 1024 and 1440 widths (touch and mouse): scroll, hover, tap, cutaway, level switcher, room views, back stack, deep links, ft/m, the assistant opening with the unit, Book a Call with a stubbed link. **Not** in Safari or Firefox, on a real phone, or with a screen reader.
- `playwright-cli` and the `website-standards` / `site-audit` skills (`~/auto/.claude/skills/`) are not on this Mac, so the loop was run with the Playwright library and by eye, and `site-audit` has not been run. Run it before a client sees a build.
- Book a Call's `?notes=` prefill follows Cal.com's documented parameter; it has not been tried against a live Cal.com account.
- The demo's images are drawn placeholders, not AI renders: the page says so. The label "Concept demo, AI-generated imagery" appears once `disclosure.imagery` is `ai-generated`.
- The page builds from JSON in the browser, so a search engine that does not run scripts sees little. A client who needs search traffic for the building needs a prerendered page (not built); the Residences table is real HTML once rendered and is the accessible alternative to hovering the tower.
- Availability is whatever is in the file. A live feed from a client's system is not built.
- The scroll hero uses a still image and a camera move. Scroll-scrubbed video is not built.
