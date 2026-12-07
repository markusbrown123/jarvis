# Client website production kit

Use this with the existing Brightwater and Tallpine pages. The screenshots show strong, distinct heroes followed by nearly the same page: benefit strip, six service cards, a three-photo collage, four process steps, three review cards, a second photo row, and a two-column form. A color and font change leaves that structure recognizable. The first repair is below the hero.

## Files

- `CLIENT_SITE_RULES.md` sets the rules for every client build and defines the choices the team makes for each customer.
- `REDESIGN_BRIGHTWATER_TALLPINE.md` gives Claude two distinct lower-page designs to implement in the current sites.
- `REFERENCE_METHOD.md` shows which outside examples to inspect and which patterns to adapt.
- `QUALITY_GATE.md` defines the review roles, minimum quality bar, and fix-and-retest loop.

## Give this to Claude Code

Put the files together in `docs/client-quality/` in the checkout that contains the two sites. From that checkout, paste:

> Read the four supporting files in `docs/client-quality/` and open the current Brightwater and Tallpine routes. Capture the current desktop and mobile pages. Preserve the approved heroes and existing working phone, booking, and form behavior. Implement both below-hero designs in the existing stack. Use the reference, implementation, and independent review passes in `QUALITY_GATE.md`. Fix failures on the same branch, capture the result again, and report a pass or a specific blocker for each gate. Show both full pages side by side at desktop and mobile widths before requesting approval to push or publish.

Use the same system for the next client. Fill in the questions in `CLIENT_SITE_RULES.md`, choose a different post-hero sequence based on what their customers need, then apply the same review. The preview handoff should include the actual routes, screenshots, what was tested, and the original client assets still needed for launch.
