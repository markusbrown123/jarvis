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

## Products: motion that explains the client's own product or service

Markus, 2026-12-08 (this wording replaces the earlier candidate rule of the same day):

> Choose motion that helps the visitor understand the actual client's product or service. Use an exploded view when the client has documented parts, a close-up when they have detail photography, or a real interaction for software. Preserve native scrolling, readable phone layouts and reduced motion.

What it asks of a build:

- **Apply it when a relevant client site is already being built.** It is a design rule for that build, not a reason to start a demo. Record the choice in the kickoff checklist (`docs/client-quality/CLIENT_SITE_RULES.md`, section 1) with the material it rests on.
- **Pick the treatment from what the client actually has.**
  - Documented parts (a parts list, exploded drawing or CAD from the maker or owner) get the exploded view: the assembled product, then the parts separated along the axes they mount on.
  - Detail photography gets a close-up of one real detail.
  - Software gets one real interaction with the working product.
  - A fused or generated model has no documented parts, so it gets the close-up or the interaction, not an invented teardown.
- **Composition for an exploded view.** This follows Markus's reference pair, a generation-prompt reference only: `~/Downloads/IMG_3630.PNG` and `IMG_3631.PNG`.
  - The camera is level and straight on.
  - The studio is seamless, matte and light grey, with soft even light and one soft shadow beneath.
  - The body keeps its place and size, and the parts spread evenly along one axis.
  - Labels are page text.
  - Check every part against the client's documentation before it ships.
- **Native scrolling.** Scroll position drives the motion, with no hijack, so scrolling back reverses it.
- **Readable phone layouts.** At phone width the product, its labels and the main action stay on screen and readable.
- **Reduced motion** shows a still: the assembled product with labelled parts, the close-up, or the interaction's result. Nothing moves.
- **Checks** are the site's normal review (`docs/web-design/REVIEW_CHECKLIST.md`) at phone and desktop width, with reduced motion. They are not a separate proof page.
- **Only start a separate demo, render or proof when Markus explicitly asks for one.** No paid generation without his approval of a quote.
- **Status.**
  - The software version was tested on one page, the Automaton Premium page (`bases/sites/out/learning/product-proof/`, commits 99b9b57, 89221a2, 7b27bfd).
  - The hardware version (exploded view) is applied when an actual client project has suitable assets.
  - The hardware and photo versions stay candidates until then.
  - A Framework Laptop 13 Input Cover proof was cancelled on Markus's instruction on 2026-12-08, with its files kept (`bases/sites/out/learning/product-proof/framework/CLOSED.md`). It is not evidence either way.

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
