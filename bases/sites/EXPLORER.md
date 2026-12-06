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
| `tools/explorer.mjs`, `tools/explorer-placeholders.mjs` | `check`, `slots`, `placeholders`. Send nothing, need no key. |
| `sites/calder.mjs`, `lib/explorer-facts.mjs` | The demo's assistant and bookings. Its facts are written out of `property.json`, so the page and the assistant cannot disagree. |
| `test/explorer.test.mjs` | The data checks, formatting, hotspot maths, placeholder pipeline and assistant facts. |

## Run it

```bash
cd bases/sites/kit
KIT_FAKE_MODEL=1 node dev.mjs          # http://localhost:8888/explorer/   (canned assistant, no key, no cost)
node tools/explorer.mjs check          # the data file: errors, warnings, what the page will say about its imagery
node tools/explorer.mjs slots          # every image slot, its state, and a Higgsfield prompt for each (out/explorer/slots.md)
node tools/explorer.mjs placeholders   # draw a placeholder for every missing .svg slot (add --force to redraw ours)
npm test
```

`?debug` on the page outlines the tower's hover zone, which is how you tune `hero.tower` to a real render.
Deep links work: `#/u/21A` opens a residence's cutaway, `#/u/21A/primary` its primary bedroom.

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

1. Intake: plans, unit schedule, prices and availability, brand, photos or renders they own, who answers the calls.
2. Copy `public/explorer/` into the client's own site folder; replace `property.json` (types, plates, floors) and clear `img/`.
3. Set `theme`, `copy`, `disclosure`, `booking.site`; change the `<title>` and description in `index.html` (`check` warns if the title lacks the name).
4. Add `sites/<id>.mjs` (copy `calder.mjs`) and a line in `lib/sites.mjs`; set `BOOKING_URL_<ID>`; add the client's origin.
5. `check`, then `placeholders`: the client sees a working explorer straight away, at no render cost.
6. Render the slots, drop them in, set `hero.tower` and any hotspots with `?debug`, set `disclosure.imagery`, `check` again.
7. Render at phone, tablet and desktop widths and look at each state. Then Markus deploys; JARVIS never does.

## What is not done, or not verified

- Checked in Chromium by script at 390, 820, 1024 and 1440 widths (touch and mouse): scroll, hover, tap, cutaway, level switcher, room views, back stack, deep links, ft/m, the assistant opening with the unit, Book a Call with a stubbed link. **Not** in Safari or Firefox, on a real phone, or with a screen reader.
- `playwright-cli` and the `website-standards` / `site-audit` skills (`~/auto/.claude/skills/`) are not on this Mac, so the loop was run with the Playwright library and by eye, and `site-audit` has not been run. Run it before a client sees a build.
- Book a Call's `?notes=` prefill follows Cal.com's documented parameter; it has not been tried against a live Cal.com account.
- The demo's images are drawn placeholders, not AI renders: the page says so. The label "Concept demo, AI-generated imagery" appears once `disclosure.imagery` is `ai-generated`.
- The page builds from JSON in the browser, so a search engine that does not run scripts sees little. A client who needs search traffic for the building needs a prerendered page (not built); the Residences table is real HTML once rendered and is the accessible alternative to hovering the tower.
- Availability is whatever is in the file. A live feed from a client's system is not built.
- The scroll hero uses a still image and a camera move. Scroll-scrubbed video is not built.
