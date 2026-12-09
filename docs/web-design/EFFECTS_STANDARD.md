# Effects standard: art direction and effects for every client build

Part of the shared website starter's design rules, with `DESIGN_BRIEF.md`, `REFERENCE_PLAYBOOK.md` and `REVIEW_CHECKLIST.md` in this folder. It applies to every site: the Aurelle tower, the studio template, sitegen client sites (Tallpine Roofing, Brightwater HVAC, Palmetto Pine), the Meridian rental demo and Automaton builder output. Markus set it on 2026-12-07.

## The standing rule

> For every website, document the client's visual reference, the material or detail borrowed from it, the exact surface where it appears, and how the treatment behaves on touch and with reduced motion. Prove it on the primary customer journey at desktop and phone size. Fix or remove treatments that reduce clarity, responsiveness or ease of use.

## The library

Eight effects, used deliberately. Pick from the client's actual material, photography and customer task. A building, a printed brochure and a roofing inspection each give light and motion a different job.

| Effect | Good application and limit |
| --- | --- |
| Grainy gradient | Gives a large area of flat colour the feel of a paper stock, plaster finish or dusk sky. Use a small static texture and inspect it at normal size. Keep body copy, vehicle paint samples and photographs clean enough to judge accurately. |
| Prism | A narrow, directional glint that follows the edge of glass or polished metal. Mask it to that surface. On a car photograph it travels along a trim edge and ends there. |
| 3D parallax | Real foreground and background layers for a small sense of depth. Keep the horizon steady. Annotations stay attached to the same pixels as their object, and the scene settles before anything can be selected. Touch users get a deliberate static framing or a bounded scroll movement. |
| Background text | An existing wordmark or meaningful title as part of the composition, partly behind the subject where that works. Essential copy stays independently readable. Decorative duplicates are hidden from assistive technology. |
| 3D bend | A paper-like image or portfolio sheet bends as the visitor turns it, then settles flat. Text inputs, labels, floor plans and physical architecture stay geometrically stable. |
| Brush stroke | A short, authored mark from the brand, such as a roofer circling actual flashing damage. The stroke is tied to the photographed detail and paired with a readable caption. |
| Clouds | Soft atmospheric depth behind an outdoor subject, only when the weather and light in the source support it. Preserve the silhouette. Never on indoor photography. |
| God rays | A restrained shaft of light from a visible window or credible opening, at the angle and colour of the shadows already in the image. Faces, finishes, controls and text stay clearly visible. |

## Choosing and building

- One signature treatment per key scene. Add a supporting texture only when it contributes something visible.
- Start with existing CSS, assets and rendering tools (the site's own three.js, `sitegen/fx`, plain CSS and SVG). No new dependency for an effect.
- The technique is reused across clients. Its subject, location and behaviour are art-directed for each one.
- Decorative layers take no pointer input (`pointer-events: none`) and are hidden from assistive technology (`aria-hidden="true"`). They never sit over a form field, a tap target or text the visitor has to read.
- `prefers-reduced-motion: reduce` gets a static version that keeps the meaning: the glint as a still highlight, the stroke drawn already. Touch gets a deliberate static framing or a bounded scroll-linked move, never a hover-only effect.
- Where the device cannot sustain smooth movement (low graphics tier, Save-Data, frame pacing worse than with the effect off), use the lighter or static treatment.
- Reusable rules belong here and in the starter. Client-specific decisions belong in the client's brief (see the record below).

## Products: assembled, then taken apart by scroll (software variant proven on one route; parts and photo variants CANDIDATE)

Markus, 2026-12-08:

> For tech products with documented parts, show the assembled product, keep its body, camera and lighting fixed, and let native scroll separate the parts along their mounting axes. Reverse scroll reassembles them. With photos alone, reveal one real detail. For software, show one actual interaction.
> Reuse existing media and passing evidence. Check one suitable local page at 320, 390 and 1440 px. Reverse halfway, then reach the main action by keyboard, with reduced motion and with media blocked. Keep the rule a candidate until tested.
> For 3D work, compare one small local proof against the best existing still before proposing paid generation. Return changed files, proof and any decision Markus needs to make.

What it asks of a build:

- **Pick the variant from what the client actually has.** Documented parts (a parts list, exploded drawing or CAD from the maker or owner) get the separation. A product known only from photographs gets one real detail revealed on a real photo. Software gets one actual interaction with the working product, at true size. A fused or generated model has no documented parts: it gets the photo or software variant, not an invented teardown.
- **Composition** (Markus's reference pair, 2026-12-08: a camera shown assembled, "start", then as a teardown, "frame"; screenshots `~/Downloads/IMG_3630.PNG` and `IMG_3631.PNG`, a generation-prompt reference only). A straight-on view from a perfectly level camera, a seamless matte light-grey studio, soft even light and one soft shadow directly beneath. The assembled product sits dead centre, small enough to leave generous space on every side for the parts. In the separated state the core body keeps the exact centre and size, and the casing and major components spread out evenly along one axis like a technical teardown. No text in the image, no hands, props or watermark; labels are page text. A generated teardown invents parts unless it is matched to the documented ones, so check every part against the client's documentation before it ships.
- **The separation.** The body, camera and lights stay where they are; only the parts move, each along the axis it is mounted on. Scroll position drives it (native scroll, no hijack, no pinned scroll lock), so reversing reassembles exactly, and halfway back shows the half-assembled state. Labels stay attached to their parts.
- **Reduced motion** shows the assembled product with its parts labelled, or the separated state as a still. Nothing moves. **Media blocked** still leaves the product name, the parts or detail in text, and the main action.
- **Proof** on one local page at 320, 390 and 1440 px: scroll down, reverse halfway, then reach the main action by keyboard, in three runs (normal, `prefers-reduced-motion: reduce`, media blocked). Screenshots and a short capture per width go under `bases/sites/out/`, and the result goes in `website-library/LESSONS.md`.
- **3D.** Before proposing any paid generation, build one small local proof from the assets already here and put it side by side with the best existing still. Quote the generation for Markus; don't run it.
- Status (2026-12-08): the software variant passed on the Automaton Premium page (`kit/public/index.html`) at 320, 390 and 1440 px, normal, reduced motion and media blocked, after fixes 99b9b57 and 89221a2, with an independent review PASS WITH NOTES (`bases/sites/out/learning/product-proof/`). The documented-parts and photo variants stay CANDIDATE: no local page has a product with documented parts. Each stays a candidate until its own proof passes, recorded in `website-library/LESSONS.md`.

## The record (one per client, in the client's brief)

Write it before building, update it after review:

| Field | What to write |
| --- | --- |
| Treatment | Which effect from the library, and why it belongs to this client |
| Reference | The client's own visual source (photo, render, material, brochure) |
| Borrowed | The material or detail taken from it (curved glass, black paint, lead flashing) |
| Surface | The exact place it appears (route, scene, element or pixel region) |
| Touch | What a phone visitor sees and does |
| Reduced motion | The static version |
| Route | The primary customer journey it was proved on |
| Review | Date, reviewer, result, recordings |

For sitegen client sites the record is the `signature` object in the business JSON (`sitegen/samples/<client>.json`). For the studio template it lives beside `site.json`. For the tower and the rental demo it goes in their brief or `BRIEF.md` entry.

## Current decisions

| Client | Treatment | Surface and behaviour |
| --- | --- | --- |
| Aurelle (tower) | Prism glint | A glint follows the exact curved window band the visitor selected, stays attached to that bay through the camera move, and ends as the camera enters the room. The selected-floor-to-room camera move is preserved. |
| Meridian (rental demo) | Prism, broad reflection | A controlled, broad reflection sweeps the door and shoulder of a black SUV. Booking fields and confirmation details stay steady. |
| Tallpine Roofing (sample) | Brush stroke | An authored stroke circles the damaged flashing in an actual inspection photo, with a readable caption. Booking fields stay steady. |

## Review

An independent reviewer, someone other than the builder (a separate session or agent), runs the main customer action:

1. At desktop (1440x900) and at a full-size portrait phone (390x844, touch), with the effect **on**, **off** and under **reduced motion**: the same route each time.
2. Contrast over the effect's brightest frame, moving hotspots, keyboard focus, normal touch scrolling, quick navigation, and pointer input passing through decorative layers.
3. Frame pacing and interaction response compared on the same device with the effect on and off.
4. If the treatment hides detail, moves a tap target, slows booking or makes the page harder to read: fix it, then run the same route again.

Deliver one desktop recording, one portrait recording and the reduced-motion result, plus the route and the reason for every effect kept. Record failures and their fixes in the client's brief.
