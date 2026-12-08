# Website reference playbook

Use the references to make specific decisions about hierarchy, motion, and navigation. Build the sites around our property and client content. The notes describe patterns observed in the linked pages and highlights.

| Reference | Pattern to study | Apply it here |
| --- | --- | --- |
| **Creative Intelligence 2026** | The chapter opener moves from an illustrated scene into readable content and interactive data. A final visual transition leads to the report action. | On Aurelle, settle the moving tower into a stable floor selector. On client case studies, follow the opening image with the evidence that answers the visitor’s next question. [Report](https://contralabs.com/creative-intelligence-report-2026) · [Data highlight](https://www.awwwards.com/inspiration/interactive-data-visualizations-creative-intelligence-2026-1) · [Editorial highlight](https://www.awwwards.com/inspiration/editorial-report-layout-creative-intelligence-2026) · [Download highlight](https://www.awwwards.com/inspiration/full-report-download-cta-creative-intelligence-2026) |
| **Venus Aurelia 105** | The same subject stays recognizable while the camera advances through distinct views, with one focal point per stop. | Use approved tower views and one camera beat at a time. Keep the building’s orientation and the street approach legible as the view rises. [Scroll-driven voyage](https://www.awwwards.com/inspiration/scroll-driven-3d-voyage-one-hotspot-per-beat-venus-aurelia-105) |
| **111 West 57th Street** | The property site gives architecture, residences, availability, and inquiry distinct roles in the navigation. | Keep direct paths to residences and inquiry even when the landing page is a visual tour. Use actual plans and building details to help someone choose. [Property website](https://111w57.com/) |
| **Instrument Work** | Case-study entries pair a named client and a one-line description of the work with an image and a route to the full story. | Replace generic project cards with real names, a specific description, and a useful hero image. End a case study with a relevant inquiry action. [Work index](https://www.instrument.com/work) |
| **Lovable templates** | The library groups portfolio, services, landing-page, and editorial patterns by use. | Start with the project’s existing template. Check a library example only for a specific gap, such as a clearer portfolio index or contact section. Carry across the layout pattern and build the client’s own visual system. [Template library](https://lovable.dev/templates) |

## Use the shortlist

- For the tower, start with **Venus for camera pacing**, **Contra for the transition into information**, and **111 West 57th for the property navigation**. Those three cover the main design decisions.
- For the client kit, start with **Instrument for how projects are presented** and **one relevant Lovable pattern** for page structure. Decide the art direction from the client’s approved work.
- Before importing a template, buying an asset, or generating a new sequence, identify the screen it improves and what becomes easier for the visitor. Try the existing assets first. Capture the change in the working site at desktop and mobile widths. Keep the version that communicates the property or client’s work more clearly.

## Named effects for client sites

An AI builder doesn't add any of these unless the brief names them. Name an effect only when it does a job the client needs. On every client site it has to work on a phone without slowing the first view, stop completely under reduced motion, stay out of the way of the call and book buttons, and use real or clearly labelled photos.

| Effect | Use it when | Built |
| --- | --- | --- |
| **Before/after hero** (drag slider) | The trade's result is visible: roofing, siding, painting, landscaping, cleaning, remodels. It needs a matched pair: the same view, same framing, before and after. | `docs/website/effects/before-after.{css,js}`. It uses a native range input, so drag, tap, arrow keys and screen readers all work. |
| **Image accordion** | A business has 3–5 services or projects, each with a strong photo. On desktop the hovered panel widens; phones keep stacked cards. | `docs/website/effects/accordion.{css,js}`, live on Brightwater's services. |
| **Exploded view** | The product has parts worth explaining (HVAC units, equipment, devices). It needs a 3D model or a layered illustration. | Not yet |
| **3D parallax** | Real layers of one scene shift at different rates as it scrolls past, for portfolio or real-estate heroes. Keep it subtle. | `docs/website/effects/parallax.css`, with the other seven effects in `EFFECTS_STANDARD.md`. All eight are shown on `docs/website/effects/index.html`. |
| **Liquid distortion, venom button, spiral gallery, particle portrait, ASCII animation, dither explosion** | Only on Automaton's own studio pages or a client who asks for a showpiece brand. Never on a service business's booking path. | Not built |

Start each new client with the effect that sells their result. For a trade, that's usually the before/after slider over their own job photos.
