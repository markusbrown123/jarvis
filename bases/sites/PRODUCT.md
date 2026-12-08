# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences for every site:
- **The client:** a small business, agent, developer or rental operator. They buy a website from Automaton (Markus's web studio, automaton.llc) and judge it by whether it brings them calls, bookings and inquiries.
- **The client's visitors:** people doing one job on a phone or a desktop:
  - homeowners after storm damage or a leak, requesting an inspection or service;
  - buyers and renters choosing a residence and asking for a tour;
  - drivers choosing a car and requesting a reservation.

Most arrive on a phone with one task and little patience.

## Product Purpose

Custom, high-end websites for clients, made by the Automaton pipeline and finished by hand. Every site is built around one main customer action: booking an inspection, requesting an appointment, asking for a private tour, or requesting a reservation. Success means a visitor finishes that action and the client gets a real lead, without Markus chasing it.

All client sites are covered here, at every tier on Markus's ladder (`TIERS.md`):
- the generated base site for trades (about $300);
- the walkthrough video for real-estate agents ($500 to $1,500);
- the premium property explorer for developers and leasing teams ($1,000 to $5,000+);
- the white-label exotic car rental site.

## Positioning

Premium sites that come with the selling built in:
- a bot that answers and qualifies visitors from the client's own facts;
- meetings and requests booked straight from the site;
- the follow-up drafted automatically, for the owner to approve.

A visitor becomes a call or a booking without anyone chasing them. The design serves that path. It doesn't replace it.

## Operating Context

- Sites are built in this folder:
  - `sitegen/` is the generator, seeded per business;
  - `kit/` holds the assistant, booking, admin, the explorer and rental templates, served as Netlify functions;
  - `../../docs/website/` holds the samples and the effects library.
- Leads come from the lead engine. Markus makes every contact himself.
- A client approves a preview before paying. The kit's agreement and Stripe Checkout take payment.
- Design rules:
  - `docs/web-design/DESIGN_BRIEF.md`, `REFERENCE_PLAYBOOK.md`, `REVIEW_CHECKLIST.md`;
  - `EFFECTS_STANDARD.md`: one signature treatment per key scene, with an independent on/off/reduced-motion review at desktop and phone.

## Capabilities and Constraints

- **Capabilities:**
  - assistant and lead capture;
  - booking with real slots, plus a "Request received" status until a slot is reserved;
  - follow-up drafts to the owner's approve page;
  - a property explorer with floors, cutaways, room views and a walk;
  - rental with a 3D garage, car views and a priced reservation request.
- **Never sent automatically:** nothing is emailed, texted, deployed or charged without Markus. A follow-up is a draft until someone approves it.
- **Copy:** claims only what the client's own listing or materials support. No invented speed, awards, years or reviews.
- **Keys:** API keys live in server functions only, never in front-end code.
- **Not decided yet:**
  - one reconciled price ladder across the closer, the manager panel and the public page;
  - owner email going live, which needs Markus's Resend key;
  - Telegram as a second channel.

## Evidence on Hand

- **Samples**, all fictional and labelled on every page:
  - Tallpine Roofing, Brightwater HVAC and Palmetto & Pine (`docs/website/samples/`);
  - Harbor Line Heating & Air, live as a sample on the kit and kept out of search.
- **Concept demos**, all fictional:
  - the Aurelle tower and the Calder tower (`kit/public/explorer/`);
  - the Meridian rental (`kit/public/rental/`).
- **Sample photos** are AI-generated and labelled. Real client photos replace them when supplied.
- **Absent, never to be fabricated:**
  - real client testimonials;
  - case studies with measured results;
  - any client approved to be shown as "client work" (the approved list in `docs/website/check.mjs` is empty).
- Markus's own homes and the Station never appear on any client or public page.

## Product Principles

1. **One main action per site.** Every scene and effect earns its place by helping a visitor finish it, on a phone first.
2. **The client's real material comes first.** Inspection photos, floor plans, real cars, real service areas. Nothing is borrowed from a reference site.
3. **Honest by default.** Fictional work is labelled, statuses say only what is true ("Booked" only once a slot is reserved), and there are no fake claims.
4. **Every client looks like itself.** Seeded and art-directed per business, never stamped from a template.
5. **The selling is built in, and a person approves anything that leaves the site.**

## Accessibility & Inclusion

- **Standard:** WCAG 2.2 AA.
  - Text contrast at the brightest frame of any effect.
  - 44px tap targets on phone.
  - Visible keyboard focus.
- **Motion:** every effect has a static reduced-motion version and a `?fx=off` switch. Decorative layers take no input and are hidden from screen readers.
- **Without motion:** forms, calls and booking work fully without motion or JavaScript effects.
