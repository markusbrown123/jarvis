# The price ladder

Markus's ladder (2026-12-06, his call; it replaces the closer's $299/$499/$799). The prices are his; what is below
is what each tier includes, how it is made and what it costs us. Figures marked *estimate* are mine; **?** means
nobody has measured it yet. Nothing here is sent or charged by JARVIS.

| | Base site | Walkthrough video | Premium explorer |
|---|---|---|---|
| Price | about $300 | $500 to $1,500 | $1,000 to $5,000+ |
| For | Trades in many states, sold in volume by outreach | Real estate agents, from their own listing photos | Developers, leasing teams, agents with a building or a big listing |
| Made by | The site generator, one per business, from a formula | The walkthrough pipeline, per listing | The explorer template, per building, with generated renders |
| Where | `sitegen/` | `../realestate/` | `kit/public/explorer/`, `EXPLORER.md` |

Not reconciled yet: the closer, the manager's pitch panel and the public page in `automaton-` still show the old
prices and a monthly plan (`STATE.md`, change 3). That change is in another repo and goes through its branch and
task board; this file is the source for it.

## 1. Base site, about $300

**Includes.** A website made for the one business: mobile-first, click-to-call, contact form, copy written from what
its own listing shows (nothing claimed that the listing does not: no "fast", "best", years or awards), local-search
markup, privacy and terms, hosting and SSL on the client's own domain, unlimited revisions before launch, and
payment only after they approve the preview. The kit's assistant and booking are an add-on, not part of $300.

**Cheap, replicable, never the same twice.** The generator makes every site from a formula, so these rules keep each
one looking designed rather than stamped:

1. The look is seeded by the business, not chosen by hand: the same business always gets the same site; two roofers never do (`sitegen/look.mjs`).
2. Every build varies on five axes: colour family, type pairing, hero layout, services layout, light or dusk theme; plus one of three voices.
3. Within a trade and a state, no two live sites may share colour family, type pairing and hero layout (a rule for whoever publishes; the generator does not check it yet).
4. Colours are built to pass contrast; type is system fonts only; nothing loads from anywhere else.
5. Illustrations are drawn in the business's palette and labelled as illustrations; the client's own photographs replace them as soon as they send any.
6. One thing about the business goes on the page that no other site has: its trade's real services, its own town, its listing facts.
7. Nothing from a reference site is copied.

**How it is made.** Lead engine (`engine/`) finds and scores businesses; the generator builds a rough preview; Markus
calls (he makes every contact himself); on a yes the kit's agreement and Stripe Checkout take the payment, the
intake form collects their details, the site is finished, audited and published.

**What it costs us.** Generation is free. Finding leads is about 3 to 3.5 cents per 20 businesses
(Google Places, after the free 1,000 requests a month; capped per run). Stripe takes its standard US card fee,
about 2.9% plus 30 cents (check the account), roughly $9 on $300. Hosting fits Netlify's free tier at small-business
traffic (check the plan first). Markus's time is the calls; mine is the finishing pass and the audit. **?** how many
calls it takes per sale, which decides whether volume pays at this price.

## 2. Walkthrough video, $500 to $1,500

**Includes.** A video walkthrough made from the agent's listing photos, one steady camera move per photo, room by
room with captions: a 16:9 cut for the listing and YouTube, a 9:16 cut for Reels, TikTok and Stories, and a thumbnail.
The agent approves it before it is used. Nothing is added, removed or restyled: the camera moves, the rooms do not.
Anything AI-made is said to be, wherever the platform or the MLS asks.

**What moves the price.** Number of photos and shots, a package of several listings, branding and a music bed,
a walkthrough page on the agent's own site (`kit/public/walkthroughs/`), rush. The assistant and booking can sit on
that page as an add-on.

**How it is made.** `bases/realestate/`: photos in, a shot plan, one image-to-video clip per shot (Higgsfield DoP,
Runway, Seedance or Kling through the harness, compared and capped by `--max-spend`), cut and captioned, two cuts out.
Photos from a client's own listings are fine for practice and samples because the finished work is given back to
that client (Markus's decision, 2026-12-06).

**What it costs us.** Clips are the cost. At the prices checked on 2026-10-25 (`../realestate/MODELS.md`): Runway
Gen-4 Turbo is $0.01 a credit and 5 credits a second, so $0.25 a 5-second clip, about $5 for 20 shots, double with a
retake each; Seedance is $0.2419 a second, about $1.20 a clip, $24 for 20; Kling about $0.112 a second (not verified).
Higgsfield bills credits and nobody has set what one costs on Markus's plan, so it is **?** until `HF_USD_PER_CLIP` is
set. Add my review time and, if music is used, a licence that covers it. Even at the dearest model the materials are a
small share of $500.

## 3. Premium explorer, $1,000 to $5,000+

**Includes.** The whole `EXPLORER.md` build for one property: a cinematic scroll hero of the building; hover or tap
a floor for its residences (beds, baths, size, availability, price from); an isometric cutaway of each floor with
numbered hotspots, a level switcher and a ft/m toggle; room views; Private Tour and Book a Call wired to the lead
assistant and Cal.com; a Residences table as the plain alternative; the client's palette, type and voice; one data
file they can hand us updates in. Hosting included; follow-up to JARVIS's Needs list as in the other tiers.

**What moves the price** (my suggestion, yours to set). About $1,000 to $1,800: one low-rise or a large single
listing, up to three residence types and about eight room views. About $2,000 to $3,500: the demo's size, a tower of
around 30 floors, four types, a dozen room views, two plates. $4,000 to $5,000 and over: several buildings or
phases, per-floor renders, many types, a custom domain and integration work. Features that are **not built** are not
sold as included: live availability from the client's system, a prerendered page for search, scroll-scrubbed video,
other languages.

**How it is made.** Intake (plans, schedule, prices, brand, and the visual reference for the signature effect per `docs/web-design/EFFECTS_STANDARD.md`), fill `property.json`, `check`, draw the placeholders so
the client sees a working explorer in the first sitting at no render cost, agree the layout, then render the slots in
Higgsfield (hero, a cutaway per plate, a room view per room, using the placeholder cutaway as the structure reference),
tune hotspots, label the imagery truthfully, test at phone, tablet and desktop widths, and Markus deploys. The
reference reels claim 30 minutes for the render pass from a Revit model; we have not tested that.

**What it costs us.** Images are the cost. The demo size is 15 slots (hero, 2 cutaways, 12 rooms); each keeper
takes several generations (*estimate* 3 to 5), so about 45 to 75 generations at a Higgsfield credit price that is
**?** here. The assistant costs about 1 to 2 cents a reply (Claude Opus 5.5 at low effort, `kit/README.md`), capped at
400 replies a day per site, so at most about $8 a day, usually cents. Hosting is the free tier unless a client's
traffic says otherwise. Stripe about 2.9% plus 30 cents. The real cost is time: Markus on the sales call and the
revision round, mine on the data file, the renders and the checks (*estimate* one working session for a demo-size
building once the plans are in hand; not measured on a real client).

## Upsell path

Base site, then the assistant and booking on it (the kit), then a walkthrough for each listing, then the explorer
when there is a building. The assistant, booking and JARVIS's follow-up come with the explorer.
