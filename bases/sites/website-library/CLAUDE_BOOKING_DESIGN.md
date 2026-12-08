# Build premium mobile booking for Brightwater and Tallpine

Implement this in the current website checkout. Read the latest branch and open both working routes before editing. The reviewed sample layouts were committed in `a3e4dc6`. Use that as context and build on the latest working booking implementation. Preserve the approved desktop heroes and the existing phone, service, scheduling, and staff-queue behavior. Capture the current mobile booking and status pages as the baseline.

## Required design rule

Every customer-facing step needs the same design care as the homepage. This includes service selection, booking, review, validation, unavailable times, submission, confirmation, and return to status. A generic white form and status card with different logos and accent colors fails design review. Reuse the controls, data model, and scheduling logic. Design each business’s screen hierarchy, surfaces, and presentation of the next action around what its customers are trying to do.

Build a phone-first layout with deliberate widths, type, spacing, imagery, and reading order. Restore usable navigation below 960 px where it is currently absent. Give primary controls at least 44 px of clickable height. Keep labels, input values, errors, and focus clear. Check that the soft keyboard and any fixed bar leave fields and submit actions reachable. Give short forms a short path. Use a transition when it clarifies a state change, keep native scrolling, and use immediate updates with reduced motion.

## Brightwater Climate Co.

Use navy, pale blue, and one quiet frosted surface for the selected service or visit summary. Keep field surfaces mostly opaque and readable, with a solid fallback to the translucent treatment. Give the problem selector a clear handoff into booking and carry the selected issue through. Keep the verified urgent call option immediately available. For planned work, show real appointment windows grouped by day where available, with callback as a clearly separate choice.

Give a successful reservation a distinct appointment view. Lead with the actual date and time window, then the service, reference, and one useful action. For callback requests, lead with who will follow up and how. Keep the working status link and make returning to it feel like checking a service appointment, with current status and relevant details at the top.

## Tallpine Roofing & Exteriors

Carry the inspection report’s visual language into booking. Use warm paper, dark green, ruled sections, and a compact condensed heading. Present the selected concern with the property details first. Let the customer request an inspection, with photos optional where approved private uploads already exist. Show available inspection slots only when backed by the schedule. If time is arranged by staff, ask for a preference and explain the callback.

Design confirmation as an inspection receipt, with the property or concern, reference, status, and next step. Use a scheduled time only when one has been reserved or confirmed. Give a published report or estimate a clear place in the return view if the workflow supports it. Use a compact vertical history when there are meaningful updates. Keep the receipt’s layout recognizably different from Brightwater’s appointment summary.

## Preserve the transaction

- Carry the service from the homepage through to the saved record. Preserve entries when the customer goes back, gets a validation error, or retries.
- Use **Request received** after a saved callback or inspection request. Use **Booked** only after confirming a real saved reservation. Keep confirmation associated with the submission that produced it, including when form inputs change afterward.
- Verify that the staff queue receives the record for the correct business and that the customer’s private status link shows the same state. Keep local demo behavior explicitly labeled. Use the configured test environment for notifications and delivery checks.

## Run separate agent passes on each site

1. **Visual design.** Review full-size phone captures at 320, 390, and 430 px. Compare both booking journeys with logos and accent colors hidden. Require visibly different layouts and status hierarchy. Review at normal zoom with the keyboard open and with a field error visible.
2. **Interaction and accessibility.** Test service preselection, mobile navigation, tapping and keyboard focus, reduced motion, validation, duplicate taps, back navigation, empty availability, and retry behavior. Record browser and device. Use iPhone Safari and Android Chrome where available and mark actual-device or assistive-technology checks as pending when untested.
3. **Booking and status.** In the test environment, run one callback-only request and one slot reservation where supported. Check saved appointment time, business ownership, the staff queue, and the status link after reload. Verify that a callback never produces a reservation confirmation. Report missing calendar or message delivery as pending.
4. **Independent recheck.** Send each failure to the builder with the route, viewport, expected result, and evidence. Recheck the revised build and mark each pass **Pass**, **Fail**, or **Pending** for each business. Confirm the reviewed desktop layouts still work.

Deliver full-size mobile captures of booking and status for both sites, one short recording per site from selecting the service through confirmation, and a brief list of verified behavior and remaining dependencies. Keep the work local for review before push or deployment.
