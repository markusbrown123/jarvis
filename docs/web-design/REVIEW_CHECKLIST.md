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
- [ ] **Content.** Check the displayed prices, availability, floor plans, project outcomes, and images against the approved sources. List sample content and missing approvals that block client launch.

## Test coverage and handoff

- [ ] Run the repository’s build, typecheck, and applicable tests. Record the commands and results.
- [ ] Check desktop and a narrow mobile viewport, keyboard navigation, focus visibility, reduced motion, and at least one slow media load. Compare load and interaction behavior with the baseline using the same settings.
- [ ] Run Firefox and WebKit if available. Record real Safari, real-phone, and screen-reader checks as separate results. List any checks still pending. Use existing accessibility and performance tooling if the site-audit skill is unavailable and report what ran.
- [ ] Capture the tower hero, explorer, client homepage, and case study at desktop and mobile widths. Include preview routes, the branch diff, any unresolved content or integration dependency, and the exact changes awaiting push or deploy approval.
