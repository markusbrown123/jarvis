# Client site rules

## 1. Decide what the customer needs

Record these choices in the project brief before editing a page. Answer from the client’s materials and existing customer flow. Mark unknowns as pending and use truthful copy that works with the facts available.

| Question | Record for each project |
| --- | --- |
| Who comes to the site, and what prompts the visit? | The highest-priority customer and their situation. For home services, distinguish an urgent failure from planned work. |
| What should they do first? | The main action and its real destination. Record the mobile path and when a phone call belongs ahead of a form. |
| What do they need to decide? | The top two questions they need answered before taking that action. Give each a section, answer, or control where it matters. |
| What can the client prove? | Approved job photos, documented outcomes, service areas, credentials, hours, guarantees, and real review sources. Record which inputs are still missing. |
| What gives this business a distinct look? | One photo direction, a type hierarchy, a palette driven by the brand or imagery, and one layout idea tied to the work. |
| Which interaction earns its place? | One useful customer action, such as choosing a service or inspecting a project detail. Describe the result and what the visitor can do next. |
| Which live site in the same trade does one thing better? (Markus 2026-12-08, every build) | One strong live site in the client's trade, the route studied on it (source URL and date), and the single improvement taken from it that helps a real customer finish their task. Implement it on our site and test that route on phone and desktop before calling the build done. |
| Which customer action carries the premium motion? (Markus 2026-12-10, [PREMIUM_MOTION.md](../../bases/sites/website-library/PREMIUM_MOTION.md)) | The one important customer action the experience is built around (select a car and inspect its cabin, select a floor and enter the residence, choose a concern and see the visit and booking options), the media it rests on, and its reduced-motion version. The same action must remain available when motion is reduced. |
| Does motion explain the product or service? (Markus 2026-12-08, `docs/web-design/EFFECTS_STANDARD.md`) | Which treatment the client's own material supports: an exploded view for documented parts, a close-up for detail photography, a real interaction for software, or none. Name the material it rests on. Native scrolling, a readable phone layout and reduced motion are kept. No separate demo, render or proof unless Markus asks for one. |

## 2. Reuse the functionality and design the page for this client

Reuse mature navigation, responsive primitives, image handling, accessible controls, forms, analytics hooks, and content configuration. Choose the below-hero section order, composition, proof, and call to action for each client. A template is a starting point for an individual component or journey.

Before implementing the next client, compare their first three sections below the hero with the most similar finished site. Require clear differences in all three of these areas:

1. **Sequence.** The first useful section and the order of the main supporting sections follow this client’s customer decisions.
2. **Composition.** At least two of the first three sections use visibly different layouts. Compare full-page screenshots with the hero and logo cropped out. Color, typography, and photo swaps count as branding choices. Count changes to the actual arrangement, such as a service selector, an annotated single job, a project index, or a full-width inspection sequence, as structural differences.
3. **Proof and action.** Show a proof format tied to this trade or business and a clear action that fits the customer's moment. Avoid using the same review row and same booking composition as a default.

On Brightwater, design around a homeowner deciding what to do about their system. On Tallpine, design around a homeowner getting a roof inspected and understanding what an inspection shows. Preserve the existing hero direction on both.

## 3. Make the whole page feel designed

- Give each section one job. Write headings that name a service, answer a question, or describe actual work. Remove repeated trust strips, generic category tiles, slogan-like filler, and multiple sections that tell the same story.
- Use flat layouts, editorial image crops, and typography where they fit. Reserve cards for distinct choices or items someone can compare. Give each page a hierarchy that is obvious from a full-page view, including where it slows down for proof and where it gives the next action.
- Put the strongest proof near the claim it supports. Use one clear featured project with useful captions where that answers more than a collage. Give job photos accurate context and a crop that keeps the work visible. Place each image once on the homepage unless a different crop adds new information. A social strip earns space when it adds distinct, usable content.
- Use genuine reviews and verified business details on client sites. Clearly label the fictional business and illustrative images in the sample sites. Replace sample review stars and quotes with a truthful proof format for production whenever approved reviews are pending. Verify every promise about pricing, response time, licensing, and availability.
- Give the primary action recognizable wording and placement. A local customer should see the service, area, urgency path, and expected next step without reading a long page. Ask for the information needed to route the request. Make explicit which choices are booking requests and which reflect real confirmed times.

## 4. Define transitions by the interaction

Pick one signature interaction and one transition language per site. Prefer transitions that show a change a visitor just made, such as a service selection updating a panel or an inspection photo revealing a finding. Document the trigger, outgoing state, incoming state, duration, and reduced-motion behavior in the build notes.

Use roughly **160–240 ms** for control feedback and **250–450 ms** for one intentional content transition. These are starting ranges. Check the actual interaction at slow and fast input, keep the primary reading order visible, and prevent scroll hijacking, repeated entrance animations, and layout jumps. Reduced motion uses the same content, controls, and focus order with immediate updates or a simple dissolve. Keep desktop and mobile flows equivalent.

## 5. Prove the changes before calling the site ready

Use `QUALITY_GATE.md` on the running site. Compare the current and revised pages at the same viewport. Record the source and behavior for every significant claim and control. Route reviewers’ findings back to the implementer, fix launch blockers, and retest the affected journeys. Carry approved pricing, form destinations, and client copy through the existing data model and deployment process.
