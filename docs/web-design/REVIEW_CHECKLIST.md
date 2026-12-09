# Website review checklist

Check the actual routes in the review build. Mark each item as passed, failed, or pending, with the route and device used. Keep the desktop and mobile captures next to the review summary.

## Visual review

- [ ] The first screen identifies the property or client, shows an approved image, and gives one primary action.
- [ ] Headings, captions, and calls to action use project-specific words. Remove every repeated eyebrow, filler badge, empty benefit statement, and duplicate heading uncovered in review.
- [ ] Photography has a deliberate crop and a consistent treatment. At small widths the tower entrance, floor-plan labels, and key parts of client imagery are still visible. Each project context uses the right approved asset.
- [ ] Display type, body type, spacing, and contrast hold across the first two scrolls and the full case study. Cards are reserved for items users can browse or compare.
- [ ] **Effects** (`EFFECTS_STANDARD.md`). Every effect kept has its record in the client's brief (reference, borrowed detail, surface, touch, reduced motion, route). Decorative layers pass pointer input through and are hidden from assistive technology. Contrast holds over the effect's brightest frame.
- [ ] The tower movement reveals a clearer view or a useful control. It settles before visitors need to read or select something. Direct navigation, reduced motion, and missing or slow media leave the content and primary actions usable.

## User flows

- [ ] **Tower.** Open the landing page and find a residence. Check keyboard and touch selection, floor-plan readability, and the selected residence in the inquiry flow.
- [ ] **Return to tour.** Enter the explorer from a tour chapter and use both Close and Back to tower. Confirm return context and browser Back. Test the explorer URL opened directly.
- [ ] **Brochure.** With an approved PDF configured, verify the link and document on desktop and mobile. With the PDF pending, verify the inquiry path.
- [ ] **Client kit.** Navigate homepage → selected project → case study → inquiry. Check form focus, clear validation, success, and error handling in the test environment. Record the local-versus-production state.
- [ ] **Effects review.** An independent reviewer (not the builder) completes the main customer action at desktop 1440x900 and a portrait phone 390x844 with the effect on, off and under reduced motion. Record frame pacing and interaction response on vs off on the same device. If the effect hides detail, moves a tap target, slows booking or hurts reading, fix it and run the same route again. Deliver the desktop and portrait recordings and the reduced-motion result.
- [ ] **Product proof** (`EFFECTS_STANDARD.md`, Markus 2026-12-08; software variant proven on one route, parts and photo variants CANDIDATE). For a tech product, the variant matches the material: documented parts separate by native scroll along their mounting axes with body, camera and lighting fixed, and reverse scroll reassembles them; photos alone reveal one real detail; software shows one actual interaction. On one local page at 320, 390 and 1440 px, scroll down, reverse halfway, then reach the main action by keyboard. Run it normally, with reduced motion (assembled or labelled, nothing moves) and with media blocked (the page still makes sense). 3D work has a small local proof beside the best existing still before any paid generation is proposed. Record the variant, result and evidence path in `bases/sites/website-library/LESSONS.md`.
- [ ] **Content.** Check the displayed prices, availability, floor plans, project outcomes, and images against the approved sources. List sample content and missing approvals that block client launch.

## Test coverage and handoff

- [ ] Run the repository’s build, typecheck, and applicable tests. Record the commands and results.
- [ ] Check desktop and a narrow mobile viewport, keyboard navigation, focus visibility, reduced motion, and at least one slow media load. Compare load and interaction behavior with the baseline using the same settings.
- [ ] Run Firefox and WebKit if available. Record real Safari, real-phone, and screen-reader checks as separate results. List any checks still pending. Use existing accessibility and performance tooling if the site-audit skill is unavailable and report what ran.
- [ ] Capture the tower hero, explorer, client homepage, and case study at desktop and mobile widths. Include preview routes, the branch diff, any unresolved content or integration dependency, and the exact changes awaiting push or deploy approval.

## Launch standard (published premium sites)

Markus, 2026-12-08: a published premium site is polished, findable, collects real reviews and links to the client's Google Business Profile. Applies to live builds only; previews and samples stay noindex and are exempt. `node bases/sites/playbook/launch-check.mjs <built-site> <business.json>` checks 1 to 5 and prints what is missing; it must say `LAUNCH CHECK: PASS` without `--dummy` before a launch.

- [ ] **1 Images.** Photos ship as `<business>-<subject>-<city>.jpg` (give each local photo a `file` and a `subject`); never `IMG_4382.jpg` or a role name. Alt text says what is actually in the photo, with the place where true, and no keyword lists.
- [ ] **2 Google Business Profile.** `google.url` (profile or Maps link), `google.reviewUrl` (write-a-review link from the place ID) and `google.listing` (name, phone, address as Google shows them) are in the record. "Find us on Google" is in every footer and on the contact page; the schema has `sameAs` and `hasMap`. Name, phone and address match the listing exactly. Handoff: the owner sets the profile's Website button to the live address (we never sign in to their profile).
- [ ] **3 Real reviews only.** The real Google rating shows as a linked fact. No `aggregateRating` or `Review` markup about the business itself, no invented or unsourced testimonials. The post-job review request (`POST /api/admin/review-request` in the kit) goes to the owner as a draft; every customer is asked the same way, with nothing offered and no review written or edited for them (FTC 2024 rule, Google policy).
- [ ] **4 Analytics.** GA4 loads only with the client's own `analytics.ga4` ID: the policy, the script and the privacy page change together. No ID means no script and the "no analytics" privacy text. Optional `analytics.searchConsole` adds the verification meta tag; submit `sitemap.xml` once verified.
- [ ] **5 Search and AI answers.** Every page states who, what, where, hours and phone in text (the footer facts line). `robots.txt` allows Googlebot, Bingbot, OAI-SearchBot and PerplexityBot and points to `sitemap.xml`, which lists every page. Business schema and any FAQPage are complete and agree with the page.

