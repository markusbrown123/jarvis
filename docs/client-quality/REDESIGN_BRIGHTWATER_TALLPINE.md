# Brightwater and Tallpine redesigns

The screenshots show two distinct heroes over nearly identical homepages. Both drop into a claim strip and fact row, a six-card service grid, the same large-plus-two gallery, four process steps, review cards, repeated photos in a social strip, and the same split form. Copy that describes future integrations makes the mockups read as unfinished. Change the order and purpose of the sections below each hero. Use the existing heroes as the visual starting point.

## Brightwater Climate Co. | Start with the problem

**Customer intent.** A homeowner with no heat or cooling wants a clear next action. A homeowner planning a replacement wants to understand their options and the visit before booking. Separate these paths immediately below the hero without forcing a page change.

**Art direction.** Extend the hero’s daylight blue into an off-white reading surface, navy text, and blue actions. Use a comfortable, mixed-case sans serif and fine rules. Use images of technicians, equipment, and completed jobs at household scale. On desktop, give the large headings room to breathe and pair prose with one useful photo per section. On mobile, keep the booking route close to the decision that starts it.

| Order | Section | Layout and content |
| --- | --- | --- |
| 1 | What do you need help with? | Start with a shallow, full-width service strip. Set **No heat**, **No cooling**, **Replace a system**, and **Maintenance** in one row on desktop and two rows on a narrow phone. Put the selected next step on one shared line beneath the choices, with its relevant call or booking action. Fold useful contact detail into this strip and remove the duplicate facts row. |
| 2 | Repair, replacement, and maintenance | Use three text-led service rows with brief differences, a service link, and one relevant equipment or work photo where available. Route detailed questions to existing service pages or anchors. Retire the six identical icon cards. |
| 3 | What happens on a visit | Use a modest single-photo visit story. Pair a captioned job photo with a compact account of diagnosis, the approved scope or estimate, and testing. Use real job details when the client can confirm them. The photo carries the proof for this section, so the repeated social gallery can go. |
| 4 | Schedule a visit | Put verified service areas, business hours, and the phone route beside a short form. Carry the selected issue into the form. Ask for a name, a contact method, and the problem. Ask for ZIP or address when the dispatch workflow needs that information. Place an approved quote or review here only when it answers a specific booking concern. |

**Signature interaction.** The service selector updates one result and carries a named issue value to the booking form. Use native links to a usable form as the fallback. In the enhanced UI, expose which option is selected and announce the updated result after explicit activation. Keep keyboard focus on the option until the visitor chooses the booking link. Display the phone route next to urgent choices when the contact and availability are verified. The selector routes requests. It leaves diagnosis to the technician.

## Tallpine Roofing | Show the inspection evidence

**Customer intent.** A homeowner needs to see what was found, what the proposed work includes, and whether the crew serves their area. Use visible project evidence near the top and make **Request an inspection** the next step after it.

**Art direction.** Keep the large condensed display type for headlines and short labels, with a highly readable sans serif for findings and forms. Use ink green, a warm paper surface, and lime for specific actions. Favor rooflines and material details over portraits. The page should have a large annotated photograph, a compact index, and a clear inspection request. The composition should still read as roofing when viewed in grayscale.

| Order | Section | Layout and content |
| --- | --- | --- |
| 1 | Open an inspection report | Lead with one wide roof photo. On desktop, pair a 7-column photo with a 5-column findings panel. Use labeled points such as **Flashing** or **Roof edge** only when the image supports them. On mobile, follow the photo with a numbered findings list so the evidence can be read without touching the image. Use a labeled sample if the client has yet to provide a real inspection. |
| 2 | Repair, replacement, or storm inspection | Use a text-first index of outcomes, with simple descriptions of what an inspection may uncover and how the company determines the scope. Expand the available details inline or link to existing routes. Retire the matching six-card grid and the generic horizontal process strip. |
| 3 | A roof job, documented | Run a wide establishing photograph across the content width. Below it, place a smaller detail image or approved report excerpt alongside the issue, approved work, and observed result. If available, add a narrow list of nearby projects below it. Use a before-and-after comparison when the paired photos describe the same job from comparable positions. |
| 4 | Request an inspection | Put the request section on a dark-green field or in a strongly ruled editorial layout with clear labels. Show confirmed service coverage and the response process. Collect name, contact, ZIP or property address as needed, and the concern. Include additional fields or uploads when the existing follow-up workflow uses them. Add a real approved review near the request when it supports the decision. |

**Signature interaction.** Selecting a finding highlights its image point and updates a single explanation panel. Give each point a descriptive label and provide equivalent numbered text below the image. Use DOM controls that work with touch and keyboard. Keep the image still and preserve the dimensions of the explanation container while switching. If client evidence is incomplete, ship a static project photo and caption first.

## Transition rules

- **Below the Brightwater hero:** give the first section a light service-desk layout. Let the daylight blue carry into the selector’s active border and phone action. Start with a readable question and visible options. Use the selection itself to trigger the first animation.
- **Below the Tallpine hero:** continue the dark green at the fold into a short inspection heading and a full-width roof photo before the findings panel. Carry the roofline through the composition with a straight photo edge and ruled findings. Keep the photo and findings available in reading order as visitors scroll into them.
- **Brightwater:** update the selector result with a 160 ms opacity transition and up to 6 px of upward movement. Keep the old result readable until the new state is ready. Reserve enough space for the longest result or let it reflow normally on small screens.
- **Tallpine:** on explicit finding selection, change the point’s outline and fade in the new annotation over 180 ms. Keep the photograph fixed. The current finding must also be readable in text.
- Use native scrolling. If content enters with motion, use a single fade of up to 200 ms per section while keeping content in the normal layout. Give anchors and keyboard focus access immediately. A fresh selection cancels the previous transition and the displayed content follows the latest choice. With `prefers-reduced-motion: reduce`, switch to immediate state changes and ordinary anchor navigation.

## Delivery check

Walk from each unchanged hero to its primary action on desktop and mobile. Brightwater should offer a problem choice first. Tallpine should show inspection evidence first. Compare both below-hero pages side by side to confirm the first section, image layout, and interaction differ even without logos or color. Use real client photos, project facts, reviews, licenses, and promises only when approved. Keep sample disclosures visible for demo imagery and use an explicit demo confirmation where the form has no submission destination.
