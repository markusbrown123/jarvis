# Client website quality gate

Use this on the working site after the hero. The goal is a page customers can use and recognize as belonging to this business. Review the finished route at full viewport size and compare it with the nearest existing site in the kit.

## Initial audit from the supplied screenshots

- Both heroes already give the businesses distinct identities. Brightwater uses a bright outdoor service image and conversational headline. Tallpine uses an oversized wordmark and a darker roof scene.
- Below the heroes, both pages follow the same visible sequence: four fact columns, six icon cards, the same one-large/two-small photo arrangement, a four-step process, three starred review cards, a four-photo strip, and the same split booking form. The trade, palette, and type change, while the page composition repeats.
- The photo strips repeat images from the work sections. Several sections describe a future client integration in copy that is visible to customers. Fictional reviews and generated photos are identified as samples. A client-ready route needs verified proof or an alternate section useful to the customer.
- The screenshots establish visual repetition only. Mobile behavior, load time, motion, keyboard access, and form delivery remain unverified.

## Release checks

| Area | What passes |
| --- | --- |
| Customer intent | From the homepage, a reviewer can identify the service area, find the right service, understand what happens next, and reach the correct contact action. Use the business’s real offer. For Brightwater, test urgent heat help and planned heat-pump service. For Tallpine, test getting an inspection and finding evidence of comparable work. Carry service selection into the inquiry when the site offers it. |
| Distinct page design | Hide both heroes and logos, use the same viewport, and compare with the nearest sibling. The first useful section serves a different customer decision, at least two of the first three sections have visibly different compositions, and the proof format and primary action fit this business’s buying process. Shared controls and data contracts can stay common. |
| Evidence and images | Match every published price, availability claim, credential, review, job photo, and result to approved material. Review main photos at desktop and mobile crop sizes for distorted equipment, warped structures, invented branding, and repeated images. Keep illustrative demo assets clearly labeled and use unverified items only as explicit samples. Hide a production section whose claim or proof is still missing. Give each photo a clear role in the customer journey. |
| Typography and composition | Read the whole page at normal zoom. Each section has one clear heading, a consistent alignment, a clear next step where appropriate, and enough contrast to read. Cut duplicate facts, decorative grids, fake interface labels, and copy that explains the template. Check at 390 px and at 320 px for readable wrapped text and no horizontal overflow. Give primary mobile actions at least 44 px of clickable height. |
| Motion | Record a forward and reverse scroll through the body. Motion guides attention between states, ends in a stable layout, and preserves normal scrolling. Content stays usable during load and with reduced motion. Test rapid reversal, direct navigation, and keyboard focus. Remove any transition that clips text, creates blank panels, blocks an action, or shifts a settled layout. |
| Working actions | Check the real phone link, navigation, form labels and validation, success and failure states, and the configured test submission path. Test keyboard through the main route and controls, including visible focus. Confirm production delivery separately when deployment is approved. |
| Build and load | Run the existing build, typecheck, and relevant tests. Check desktop and mobile with a slow-network preset using the same conditions as the baseline. Fix visible late layout shifts and delayed primary actions introduced by the change. Record the browser and any manual or real-device checks still pending. |

## Agent review and fix loop

1. **Reference reviewer.** Pick the closest sibling and up to three outside references that answer specific design questions. Record the pattern, the screen it changes, and the customer task it improves.
2. **Builder.** Implement the distinct below-hero sequence using the existing kit. Before handoff, provide routes, a desktop and mobile capture, and one mobile customer journey from service choice to inquiry. Use separate work areas for overlapping edits.
3. **Independent reviewer.** Open the running route at approximately 1440 and 390 px, test the release checks, and log each failure with its section, viewport, expected result, and observed result. A screenshot-only check cannot verify an interaction.
4. **Builder and reviewer.** Fix the biggest customer-facing failures first, then rerun the affected checks with fresh captures. The reviewer marks each item **Pass**, **Fail**, or **Pending** and links its evidence. Stop when all applicable release checks pass, or hand back a clearly named dependency blocking a check. Pending proof, forms, or customer-path checks keep the site out of client-ready status. Keep optional polish separate from the release decision.

Use this format for findings: `Gate | route and viewport | expected | observed | evidence | status after retest`.

## Booking routes (rental, reservations, appointments)

The vehicle or service, the dates, availability, validation and confirmation get the same design care as the hero. Each client keeps its own typefaces and palette, set in its company or site file; this procedure is shared.

- **Reading order.** In the selected-item view a reviewer finds, without scrolling or opening anything, the item name, the primary price, availability for the chosen dates, the dates, the charges that decide the booking (deposit, included mileage or equivalent) and one primary action. Specifications open on demand. The action's wording says what it does: "Request reservation" when the team confirms later, "Book" only when a slot is actually reserved.
- **Type and controls.** Measure computed sizes on the live page after fonts load, against the site's real root size. Functional text is sentence case with normal tracking. Inputs are 16 px. Touch targets are at least 44 px tall at 390 and 320 px. Prices and dates use aligned (tabular) figures.
- **Controls by purpose.** Switching the item is separate from changing how it is shown. Camera or gallery views use one labelled chooser that names the current view. The selected state shows as a border or underline, and the brand accent is kept for the booking action. Everything works by keyboard, and focus stays put when a view changes.
- **Phone.** Compose it on its own: the item first, its view controls directly beneath, then a single-column sheet with the name, price, availability, dates and the action. Fields may stack at narrow widths. With the date picker or keyboard open, the fields, validation and action stay reachable.
- **The trip.** On desktop (1440) and a portrait phone (390), change the dates, change the view, open the interior or detail view, go back, and complete a test booking. The same item and dates must reach review and confirmation. Errors, review and confirmation use the same type and price hierarchy as the panel. Sample data and sample availability stay labelled.
- **Edge checks.** 320 px, 200% zoom (a 720 × 450 viewport), keyboard only, reduced motion, and the photo-only or no-WebGL path. Record each as Pass, Fail or Pending in the findings format above.
