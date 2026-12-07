# Design teardowns: scroll-driven and template-gallery sites

Date of capture: 2026-12-07. Read-only study for the Automaton site generator.

**Nothing here was copied.** This file records structure only (section order, grid shape, type scale, colour roles, motion technique, which parts are reusable ideas). No template code, copy text or images were taken; screenshots are for internal reference and stay local. Every template, repo and component named below carries its own licence and its own stock-photo licences, and Lovable previews are the original authors' work. Re-implement the IDEAS in our own generator with our own markup, copy, colours and photography.

Sources used: Lovable template gallery previews (Playwright Chromium at 1440x900 and 390x844), 21st.dev via the free `search` tool (no `get_component`), `gh api` / `gh search repos`, Arctic Shift Reddit archive. Already-known material in `../../RESEARCH_PREMIUM.md` (sections 3, 4, 5) is not repeated; ids from its section 4 are skipped.

Method note for Lovable: each gallery page embeds the live preview in an iframe (`*.lovable.app`). I opened the preview directly, scrolled in 500px steps with 380ms pauses so reveals fire, then took hero / mid / end viewport shots, a full-page shot (capped 12000px tall, all were shorter) and a 390x844 shot at 2x. A floating "Edit with Lovable" badge appears in every shot; ignore it. Palettes are read from computed styles (area-weighted backgrounds, text colours, button fill and the CSS variables), converted to hex.

## 0. Coverage and honest gaps

- 11 Lovable previews reached, 0 unreachable (no bot wall, no login). Screenshots: `hero.png`, `mid.png`, `end.png`, `full.png`, `mobile.png` in each folder below.
- The Lovable gallery is thin for our verticals. The sitemap lists 156 website templates (`https://lovable.dev/sitemap/en.xml`). A keyword scan for real estate, plumbing, HVAC, roofing, electric, construction, cleaning, landscaping, handyman found only: 2 real estate (`real-estate-agent-site`, `real-estate-website`), 1 plumbing/HVAC (`aquafix-template`) and 1 construction lead tool (`buildright-...-cost-estimator-template`). The brief asked for at least 3 and 3; **the gallery does not contain them**. I filled the set with adjacent service sites that have strong structure: architecture x2, law firm, car dealership, barbershop, pet resort, telehealth.
- All 11 previews share one stack signature: React + Tailwind + shadcn (keyframes `accordion-up`, `sonner-*`, `swipe-out-*`, `enter`/`exit`). **None loads GSAP, ScrollTrigger, Lenis, Locomotive or AOS, and none uses CSS `animation-timeline`** (my first pass flagged three as true; it was a false positive on an empty menu rule, rechecked and corrected). Motion is IntersectionObserver or framer-motion style fade-ups, CSS marquees, one video settle zoom, and a few sticky stages. The premium feel comes from type scale, photography and restraint, not libraries. That is good news for a static generator.
- Per-template CSS variables often read `--radius:0px` (square corners) on the newest, most editorial ones.

---

## 1. Lovable: real estate

### 1.1 Real Estate Agent Site (personal-brand agent)
- **Source URL:** gallery https://lovable.dev/templates/websites/services/real-estate-agent-site ; preview https://real-estate-agent-site-7683b2ed.lovable.app/
- **Screenshot paths:** `lovable-real-estate-agent/hero.png`, `mid.png`, `end.png`, `full.png` (1440x5112), `mobile.png`
- **Section order:** Hero (agent name) > intro "Valued in person" (offset text + tall photo) > statement "Twelve years selling homes..." > "Homes for sale" > feature story "Selling our first flat..." > contact statement > one-line footer. Only 5 to 6 blocks, 5112px.
- **Layout grid:** Hero 100vh single column, centred. Intro is a 2-col split with the copy block pushed to a left offset and a tall portrait photo on the right edge. Listings are 3 equal columns, 20px gap, full-width container (~1380px), photo tall 4:5 with a large serif address under it. Story band is a 50/50 full-bleed split (text left on sand, photo right, edge to edge).
- **Type pairing:** Fraunces (h1 100px, weight 300, -2px tracking, 95px line height; h2 66px/300) + DM Sans body 16px. Small "kicker" labels in DM Sans, wide-tracked uppercase for "ESTATE AGENT".
- **Palette:** bg #faf8f4, sand #e9dfd1, surface #efebe3, ink #161614, near-black #1b1b1b, video black #000000. No accent colour at all: warm paper + photography.
- **Motion pattern:** autoplaying muted hero video with a slow `video-hero-settle` scale (1.134 to 1.08); 8 IntersectionObserver reveals; smooth anchor scroll; no scroll-linked JS. Pill buttons (9999px) against square cards.
- **Hero treatment:** full-bleed video, dark scrim, giant light serif name centred, wide-tracked role under it, bottom-left "Featured / address / price / arrow" ticker line with an underline. Transparent three-zone nav (links left, wordmark centre, contact right).
- **Photo layout:** uniform 3-col listing row; one tall offset portrait; one half-page bleed.
- **Reusable ideas (our own build):** (a) "the featured listing line" in the hero: one live offer in a single underlined row, for us a "next available slot / current price" line; (b) a hero whose only content is the name and the role, letting the footage carry it; (c) sparse, 5-block page with a statement paragraph in display serif as its own section; (d) settle-zoom on the hero video (CSS only, a slow ease-out scale; duration not measured).
- **Do not copy:** the layout composition as a whole, the headline wording, the photos and film, the exact serif + sand pairing combined with this section order.

### 1.2 Real Estate Website (editorial brokerage, "Lintel")
- **Source URL:** gallery https://lovable.dev/templates/websites/services/real-estate-website ; preview https://real-estate-website-712a771f.lovable.app/
- **Screenshot paths:** `lovable-real-estate-editorial/hero.png`, `mid.png`, `end.png`, `full.png` (1440x7463), `mobile.png`
- **Section order:** ticker strip + sticky header with ruled nav row > headline + wide image band > featured listing ("A glass house above...") > "New to <brand>" 4-up > "How we sell" > "Rare houses, from $1.5 million" 4-up > "What is your home worth?" band > "Recently sold" 4-up > "From the journal" > "Come and see it for yourself" (form + contact) > photo + footer.
- **Layout grid:** 12-col grid, container 1440, hairline rules between every block (feels like a printed table). 4 equal columns for listing cards with tiny uppercase spec rows; 2-col splits with a sticky title block (3 sticky elements, 238px tall, `top:142px` under the 142px header).
- **Type pairing:** Instrument Serif (h1 96px/400, h2 56px/400, -1% tracking) + Instrument Sans body 12.8px; labels set in a mono-looking uppercase 10 to 11px.
- **Palette:** bg #f0eee6, ink #1f3a2e (deep green), accent #2e6b4e, near-black #1b1b1b, plus hairlines. Three colours total.
- **Motion pattern:** CSS marquee ticker (`text-marquee-drift`, translate -50%, linear infinite), hairline draw-in (`ruled-measure-draw`, scaleX 0 to 1, with a fade companion), video settle, sticky header and sticky block titles, slanted clip-path menu wipe (`menu-wipe-in`). No JS animation libraries.
- **Hero treatment:** text-first: two-line serif headline on paper, then a very wide cinematic video/image band beneath, not behind.
- **Photo layout:** equal-card 4-col rows; one oversized offset photo per 2-col split; journal as two unequal cards.
- **Reusable ideas:** (a) status ticker above the header ("open Saturdays, 3 viewings left") as a CSS marquee; (b) hairline-ruled section dividers that draw in with `scaleX`; (c) sticky left title block while a long right column scrolls; (d) green full-width "valuation" band as the mid-page conversion moment; (e) SOLD / FOR SALE tag chips as proof (for trades: "Job done" with date and town).
- **Do not copy:** the ticker/nav arrangement as-is, the listing card anatomy, the green and cream combination with these proportions, all copy and imagery.

---

## 2. Lovable: trades and home services

### 2.1 Aquafix (plumbing / HVAC)
- **Source URL:** gallery https://lovable.dev/templates/websites/services/aquafix-template ; preview https://aquafix-flow.lovable.app/
- **Screenshot paths:** `lovable-aquafix-plumbing-hvac/hero.png`, `mid.png`, `end.png`, `full.png` (1440x8504), `mobile.png`
- **Section order:** Hero > "With years of industry experience..." statement + photo + 3 counters > "Ensuring reliable plumbing solutions" (numbered services) > "Featured completed works" (blue band) > "Trusted plumbing experts since 1996" > "Plumbing solutions for your every need" > testimonial marquee rows > "Read updated journal" > "Let's discuss the details" CTA > footer.
- **Layout grid:** container 1280. Hero 2-col, 48px gap. Services block 2-col, 64px gap, with a **sticky left heading** and six numbered white cards stacked on the right. Trust blocks 2-col, 112px gap, photo with a smaller inset photo overlapping its corner, mirrored on the next block. Counters in a row of three.
- **Type pairing:** system UI sans only (no web font); h1 72px/700/-1.8px, h2 48px/700, body 16px.
- **Palette:** royal blue #00378f, deep navy #0c133b, lime #a8f000 (single accent), light grey #f3f3f6, grey #ebebeb, white.
- **Motion pattern:** about 52 IntersectionObservers driving a `fade-up` (30px rise + fade) on nearly everything; four CSS marquee keyframes (up, down, left, right); `float`; sticky service heading; blurred nav.
- **Hero treatment:** split. Left: headline with the last line in lime, two pill CTAs (filled lime, outline), avatar stack with "4,300+ clients". Right: two vertical columns of round and rounded-square worker portraits scrolling in opposite directions (marquee-up and marquee-down), clipped at the hero edge.
- **Photo layout:** counter-scrolling vertical photo columns; overlapping main + inset pair; portfolio band with three panels (one expanded, two narrow: hover-expand accordion); testimonial cards in two counter-moving rows.
- **Reusable ideas:** (a) counter-scrolling photo columns as a hero right side, built with two CSS marquee tracks and a mask fade; (b) sticky heading + numbered service cards `01..06`; (c) three experience counters directly under the first statement; (d) overlap collage (big photo + small inset) as the trust image; (e) one named person + direct phone number card in the final CTA (a face for the call).
- **Do not copy:** the lime-on-blue pairing with this block order, the portrait set, the exact headline structure.

### 2.2 BuildRight (construction cost estimator, lead tool)
- **Source URL:** gallery https://lovable.dev/templates/websites/landing-page/buildright-interactive-construction-cost-estimator-template ; preview https://swift-build-cost.lovable.app/
- **Screenshot paths:** `lovable-buildright-construction/hero.png`, `mid.png`, `end.png`, `full.png` (1440x2585), `mobile.png`
- **Section order:** Hero (offer + calculator mock) > "How it works" (4 steps) > "What contractors say" (dark, 3 cards) > FAQ accordion > footer.
- **Layout grid:** hero 2-col, 48px gap, container 1280 with a faint grid-paper background; steps 4-col 32px gap in 1152 container; testimonials 3-col; FAQ single 768 column.
- **Type pairing:** Inter throughout; h1 48px/700 with the second line in amber; h2 36px/700; body 18px.
- **Palette:** bg #f8fafc, white, navy #0f1729, tint #f0f6ff, amber #fbbd23 (CTA), blue #3b82f6 (accent var).
- **Motion pattern:** framer-motion style reveals (13 Web Animations calls, inline opacity/transform); accordion; nothing scroll-linked.
- **Hero treatment:** text-first on grid paper; the right side is a fake browser card showing an estimate with progress bars (an interface mock, no photo).
- **Photo layout:** none (icon + number cards only). Weakest of the set visually; the idea is the structure.
- **Reusable ideas:** (a) hero that shows the OUTPUT of the service (a priced quote card with a range and a materials/labour split) instead of a stock photo, usable for roofing/HVAC quote previews; (b) 4 numbered amber circles as the process; (c) FAQ as the last section before the footer.
- **Do not copy:** card copy, the exact estimate widget design.

### 2.3 Architecture and interior design studio portfolio (video hero)
- **Source URL:** gallery https://lovable.dev/templates/websites/portfolio/architecture-interior-design-studio-portfolio ; preview https://architecture-and-interior-design-ed798653.lovable.app/
- **Screenshot paths:** `lovable-architecture-interior/hero.png`, `mid.png`, `end.png`, `full.png` (1440x3060), `mobile.png`
- **Section order:** Hero video > project index (8 titled cells) > footer. Three blocks.
- **Layout grid:** projects are a 2-col black grid with 1px hairline borders, each cell roughly 400px tall and holding only a two-line title: white first line, a gradient-clipped second line (project name).
- **Type pairing:** system sans, heavy tight display (~64px, bold), white on black.
- **Palette:** #000000, #1b1b1b, #ffffff, #666666 captions, #09090b ink; per-project gradient colours (orange, blue, mauve) appear only on the clipped text.
- **Motion pattern:** autoplaying hero video; `card-mask-pan` keyframes on the gradient text (background-position pan, background-clip text); 1 canvas element present; very low JS.
- **Hero treatment:** full-bleed video, centred bold headline, right-aligned text nav, no overlay box.
- **Photo layout:** none in the index (typography-as-thumbnail); images likely appear on hover or detail pages (not captured).
- **Reusable ideas:** (a) a type-only project index where each job is a two-line title and a colour-swept project name, good for a fast "Recent jobs" list that costs no photos; (b) `background-clip:text` pan as hover; (c) hairline cell grid on black.
- **Do not copy:** the title/name gradient treatment as one-to-one.

### 2.4 Architect portfolio (ARCH STUDIO, minimal monochrome)
- **Source URL:** gallery https://lovable.dev/templates/websites/portfolio/architect-portfolio-1 ; preview https://stark-architect-showcase.lovable.app/
- **Screenshot paths:** `lovable-architect-portfolio/hero.png`, `mid.png`, `end.png`, `full.png` (1440x5791), `mobile.png`
- **Section order:** Hero > Services ("What We Do", 2x2 numbered) > About ("Design Philosophy" + approach list + 2 stats) > Selected work (stacked full-width images) > Contact.
- **Layout grid:** container 1400; services 2-col, 80px gap, items numbered `01..04`; about 2-col with a left-ruled approach list; work is single column, each item = wide 16:9 image + caption row (title and city/year left, one-line description right in a second column).
- **Type pairing:** system sans; h1 128px weight 300 with -2% tracking, uppercase; section labels 12px uppercase; body 24px lead.
- **Palette:** #ffffff, #f5f5f5, #000000, #333333, #1b1b1b, translucent white nav (backdrop blur).
- **Motion pattern:** a `reveal` keyframe on entry; blurred sticky nav; no JS libs.
- **Hero treatment:** full-bleed black-and-white photo, dark overlay, two-line oversized light uppercase headline, small sub line.
- **Photo layout:** one-image-per-row editorial stack, captioned like a gallery wall.
- **Reusable ideas:** (a) the caption row (title/location/year left, description right) under every project photo; (b) light-weight 128px uppercase headline over a desaturated photo; (c) services as a quiet numbered 2x2 list rather than icon cards.
- **Do not copy:** the greyscale photo set, copy, exact proportions.

---

## 3. Lovable: adjacent service sites (structure sources)

### 3.1 Apex Injury Advocates (law firm)
- **Source URL:** gallery https://lovable.dev/templates/websites/services/apex-personal-injury-law-firm-template ; preview https://amiable-arc-archive.lovable.app/
- **Screenshot paths:** `lovable-apex-law-firm/hero.png`, `mid.png`, `end.png`, `full.png` (1440x3982), `mobile.png`
- **Section order:** thin trust bar (state-bar badge, star rating, language) > header > hero (headline, 3 checks, CTA, portrait collage) > "Why a ... lawyer?" (illustration + text) > "Need Help?" 4x2 illustrated practice areas > "We fight for your future" (text + framed photo) > "Stay informed" 3 articles > "Tell us your story" contact footer.
- **Layout grid:** container 1400. Hero 2-col, 64px gap; practice grid 4 columns, 24px gap, 8 tiles; news 3 columns, 40px gap. Photo frame has a solid offset violet shadow block behind it.
- **Type pairing:** Playfair Display (h1 60px/700, h2 48px/700, with an italic coloured emphasis word) + Inter body.
- **Palette:** white, lavender #f7f5ff, #e8e6f4, violet #8279e6, slate #2e405c, navy #0c1f40; ink #1a212d.
- **Motion pattern:** `fadeInUp`, `logoFade`, smooth scroll; zero IntersectionObservers, near static.
- **Hero treatment:** split with a stacked collage of three portraits at staggered heights.
- **Photo layout:** staggered 3-photo collage; flat vector illustrations for categories.
- **Reusable ideas:** (a) italic accent word inside a serif heading ("lawyer?", "future", "story") as a repeatable pattern; (b) top trust bar with rating + licence badge; (c) a grid of spot illustrations for services (we can generate simple SVG trade glyphs); (d) offset solid-colour shadow frame behind one photo.
- **Do not copy:** the illustration set, the violet palette with this layout.

### 3.2 Car dealership (Larkfield-style)
- **Source URL:** gallery https://lovable.dev/templates/websites/services/car-dealership-website ; preview https://car-dealership-website-460b5bdb.lovable.app/
- **Screenshot paths:** `lovable-car-dealership/hero.png`, `mid.png`, `end.png`, `full.png` (1440x10485; the pinned stage renders black in a stitched full-page shot, use `mid.png` for it), `mobile.png`
- **Section order:** Hero > pinned category stage ("Find your kind of car", 4 steps) > "Why buy from..." horizontal card rail > "Five stars from 2,400 drivers" > "We keep it running" (service, 3 photo cards) > "Where to next" 4 quick-action chips > "Family run since 1987" full-bleed > "Every car here, keys ready" visit strip > footer.
- **Layout grid:** pinned stage is a 3600px parent holding a 900px sticky full-bleed child (4 x 900 of scroll for 4 categories); rail is an overflow-x row of tall rounded cards with arrow buttons; service trio is 3 columns, 20px gap; chips 4 columns, 20px gap.
- **Type pairing:** Apfel Grotezk (h1 128px/500/-2.5% tracking) + IBM Plex Sans body 24px lead; section h2 14px label-size kickers.
- **Palette:** bg #f5f6f8, black #000000, blue-grey #c6d0dc, navy #0f1b2d, lime #d7f54a, warm off-white #f5f1e8.
- **Motion pattern:** sticky stage that swaps photo + title per category as you scroll (swap behaviour inferred from the screenshots and the 3600/900 geometry; the driving script was not read); 18 IntersectionObservers; slanted clip-path menu wipe; `card-overlay-in` fade; smooth scroll.
- **Hero treatment:** full-bleed photo with dark overlay, huge lime centred headline, two pill CTAs (filled lime + white), minimal nav.
- **Photo layout:** pinned full-bleed stage; horizontal card rail; trio with captions below; quick-action chip row.
- **Reusable ideas:** (a) the pinned category stage, for us a pinned "What we fix" stage (Roofing / Gutters / Siding) with one full-bleed photo per service; implement with `position:sticky` inside a tall parent and an IntersectionObserver or `--p` progress variable; (b) one neon accent used only for CTAs and the hero word; (c) "Where to next" chips as the pre-footer router; (d) horizontal rail of proof cards.
- **Do not copy:** lime/navy pairing, card copy, car photography.

### 3.3 TrimSync (barbershop, dark and gold)
- **Source URL:** gallery https://lovable.dev/templates/websites/services/trimsync-premium-barbershop-booking-template ; preview https://trim-tune-appointments.lovable.app/
- **Screenshot paths:** `lovable-trimsync-barbershop/hero.png`, `mid.png`, `end.png`, `full.png` (1440x5393), `mobile.png`
- **Section order:** Hero with price menu > "Our services" 3x2 > "Book your appointment" stepper + calendar > "Our work" 4x2 photo grid > "What they say" review rail > "Find us" > footer.
- **Layout grid:** container 1400; services is a 3x2 hairline grid (1px gap showing the border colour) with name, price, duration, "Book"; booking panel narrow (800px); gallery 4x2 with 4px gaps; bands alternate #1a1a1a and #e9e9e7.
- **Type pairing:** Bebas Neue (h1 192px, -2.5% tracking, h2 72px) + Inter body 16px.
- **Palette:** #1a1a1a, #e9e9e7, #f8f8f7, gold #c1a05c, grey #737373, #2e2e2e.
- **Motion pattern:** CSS `marquee` on review cards, `fade-in`; Google Maps scripts loaded for Find us; essentially no scroll motion.
- **Hero treatment:** full-bleed dark photo, right-aligned stacked condensed headline, and the **price list as a hairline table over the photo** with one gold CTA under it.
- **Photo layout:** tight 4x2 mosaic with 4px gutters.
- **Reusable ideas:** (a) price menu living inside the hero (service, price rows, one button), perfect for trades "Common jobs from $X"; (b) hairline-gap card grid; (c) dark/light band alternation as the entire rhythm; (d) booking panel in-page.
- **Do not copy:** the all-caps condensed + gold identity, copy, photos.

### 3.4 Pawington (premium pet resort)
- **Source URL:** gallery https://lovable.dev/templates/websites/services/pawington-premium-pet-resort-landing-page-template ; preview https://wagging-whiskers-haven.lovable.app/
- **Screenshot paths:** `lovable-pawington-pet-resort/hero.png`, `mid.png`, `end.png`, `full.png` (1440x4531), `mobile.png`
- **Section order:** Hero > 4 trust cards (overlapping hero) > "Our services" 4-up > "Choose your pet's perfect suite" 3-tier pricing > "Happy pet parents" dark carousel > CTA card > footer.
- **Layout grid:** container 1400; trust row 4 col 24px gap pulled up over the hero edge; services 4 col 32px; pricing 3 col, centre card raised with a "Most popular" tab.
- **Type pairing:** Fredoka (rounded, h1 72px/700) + Inter 20px; last words of headings in the accent colour.
- **Palette:** cream #fffcfa, charcoal #1a1a1a, #2e2e2e, gold #d2a056, grey #6b6b6b, white.
- **Motion pattern:** 24 Web Animations calls (stagger reveals), `bounce-soft`, `wiggle-strong`, `pulse-grow` accents; blurred nav; carousel dots.
- **Hero treatment:** full-bleed photo with a dark gradient and a **wavy SVG bottom edge** into the page; stars + review count above the headline.
- **Photo layout:** photo-top cards; no other gallery.
- **Reusable ideas:** (a) trust cards that overlap the hero's lower edge; (b) wavy/diagonal hero cut instead of a straight line; (c) 3-tier pricing with a raised "most popular" centre (for HVAC care plans); (d) coloured last words in headings.
- **Do not copy:** rounded-playful type and the paw-themed voice.

### 3.5 Wrenfield Health (telehealth landing)
- **Source URL:** gallery https://lovable.dev/templates/websites/services/medical-landing-page ; preview https://medical-landing-page-48d80f5f.lovable.app/
- **Screenshot paths:** `lovable-medical-landing/hero.png`, `mid.png`, `end.png`, `full.png` (1440x6796), `mobile.png`
- **Section order:** Hero (cobalt) with 4 topic chips > curved-text ribbon > scroll-faded statement paragraph > "What we treat" numbered rows > "Three steps, no waiting room" > "Doctors you can trust" > "Real people, real care" > "Better health, sorted" chip close > footer.
- **Layout grid:** hero 2-col (headline left, tall rounded photo right) with a 4-up chip row overlapping the base; treat list is 2-col (rows with arrow buttons + a photo); steps use giant numerals 1 2 3 in a 2-col; doctors in a 2x2 card block flanked by arch-cropped portraits; testimonials as 3 cards staggered at different vertical offsets over a full-bleed photo.
- **Type pairing:** Bricolage Grotesque (h1 107px/800, h2 68px/800, -2.5% tracking) + IBM Plex Sans 20px.
- **Palette:** cream #f1efe9, cobalt #2c75da, deeper blue #225baa, white, ink #212529, #1b1b1b.
- **Motion pattern:** 39 IntersectionObservers with inline opacity/transform; marquee text drift on a curved baseline (`text-marquee-drift`); a sticky paragraph (285px inside a 512px parent) whose text appears to brighten as you scroll (scroll-linked colour reveal by JS, no CSS timeline); slanted menu wipe.
- **Hero treatment:** split on a saturated colour field, photo as a rounded rectangle, heartbeat line as a divider.
- **Photo layout:** arch/pill crops for portraits; staggered cards over a bleed.
- **Reusable ideas:** (a) a "statement paragraph" whose words fade from 25% to 100% opacity with scroll (word-by-word reveal) as the section break; (b) giant numerals for the 3-step process; (c) staggered-height testimonial cards over a photo; (d) a marquee ribbon of benefits right under the hero; (e) arch-cropped portrait shapes (border-radius 999px 999px 0 0).
- **Do not copy:** the telehealth wording, blue palette with these proportions.

---

## 4. 21st.dev (free `search` only; thumbnails viewed, nothing fetched)

Skipped everything already listed in RESEARCH_PREMIUM section 4. Port class: A = zero dependency, B = easy to port to vanilla, C = needs GSAP-style work. Palette and layout read from the thumbnail and description, so treat them as appearance notes.

### 4.1 Scroll 01 (id 18041, felipemenezes098)
- **Source URL:** https://21st.dev/@felipemenezes098/components/scroll-01
- **Screenshot paths:** none (thumbnail only, https://cdn.21st.dev/felipemenezes098/scroll-01/default/preview.1784433059937-09f3b5a5-a5bd-4e03-a683-ee2234529ce1.png)
- **Section order:** one split feature section.
- **Layout grid:** two columns; left sticky rounded photo, right a list of three headings that dim to grey except the active one.
- **Type pairing:** neutral sans, medium headings, grey body.
- **Palette:** white, black text, 40% and 20% grey for inactive items; photo supplies colour.
- **Motion pattern:** sticky media swaps image as each text block crosses the centre; active item highlights (framer `motion`). 386 retrievals in 30 days, the most used sticky pattern.
- **Hero treatment:** none (section pattern).
- **Photo layout:** one sticky photo crossfading between several.
- **Reusable ideas:** for "Our process" or "What we fix": one sticky photo, N text steps, active step full contrast, others at low opacity; do it with IntersectionObserver + class toggle (class B).
- **Do not copy:** component code (MIT status not checked).

### 4.2 Sticky Content Wrapper (id 26064, hyperiux, GSAP)
- **Source URL:** https://21st.dev/@hyperiux/components/sticky-content-wrapper
- **Screenshot paths:** none
- **Section order:** repeated split-screen steps.
- **Layout grid:** two halves; one side steps through heading, copy and CTA, the other holds an image that scales and swaps; mobile stacks (stated in description).
- **Type pairing / palette:** theme-aware light/dark; large dark heading, small grey body.
- **Motion pattern:** GSAP ScrollTrigger pin, scroll-snap aware, image scale on swap.
- **Reusable ideas:** make the mobile fallback explicit: below 768px render the same steps as a stacked list with no pin. Add `scroll-snap-type: y proximity` on the desktop stage so each step lands cleanly.

### 4.3 Sticky Services Stack (id 46692, abushaidislam7, framer-motion)
- **Source URL:** https://21st.dev/@abushaidislam7/components/sticky-services-stack
- **Screenshot paths:** none
- **Section order:** 5 capability layers (services) one after another.
- **Layout grid:** each layer is a sticky full-height panel; the next slides over the previous.
- **Type pairing / palette:** editorial, huge numerals and headings, masked text reveals; mostly black/white.
- **Motion pattern:** spring-smoothed depth dimming (previous layers scale down and dim), masked typography reveals.
- **Reusable ideas:** stacked service panels for 4 to 6 services: `position:sticky; top:0` panels, previous panel scaled to 0.94 and dimmed via a progress custom property. No library needed.

### 4.4 Services Stack (id 33309, ivarunchaudhary, deps only clsx and tailwind-merge)
- **Source URL:** https://21st.dev/@ivarunchaudhary/components/services-stack
- **Screenshot paths:** none
- **Section order:** one stacked services section.
- **Layout grid:** sticky full-height panels; cards shrink and fade as the next slides over; chips list capabilities.
- **Type pairing / palette:** description mentions film grain over a cross-fading photo background; dark, photographic.
- **Motion pattern:** looping line-drawing per service that "acts out" the capability while its matching chip lights up; cross-fading photo bg.
- **Reusable ideas:** per-service looping SVG line drawing (a wrench turning a valve, a roof ridge being capped) animated by stroke-dashoffset, with the service chip highlighted in sync. Highest fit for trades.

### 4.5 Zoom Parallax (id 5967, shaban / Efferd, framer-motion)
- **Source URL:** https://21st.dev/@shaban/components/zoom-parallax
- **Screenshot paths:** none
- **Section order:** one cinematic gallery section.
- **Layout grid:** a central image surrounded by 6 to 7 others at different sizes/offsets; all scale up as you scroll, at different rates, until the centre fills the screen.
- **Motion pattern:** scroll-linked scale per layer (different multipliers).
- **Reusable ideas:** a "project mosaic" that zooms into the final photo then hands over to the next section; one sticky stage with CSS `transform: scale(calc(1 + var(--p) * k))` per tile. 1,274 installs, the most-installed parallax.

### 4.6 Parallax Scrolling (id 4775, osmosupply / Osmo, GSAP + Lenis)
- **Source URL:** https://21st.dev/@osmosupply/components/parallax-scrolling
- **Screenshot paths:** none
- **Layout grid:** full-viewport hero with 3 to 4 stacked image layers (sky, mountain, foreground figure) and a huge title between layers.
- **Motion pattern:** layers translate at different speeds on scroll; title scales/fades.
- **Reusable ideas:** layered hero: background photo plate, mid element, foreground cut-out (house roofline, truck) with a title sandwiched between plate and cutout. Needs real cut-outs, so only when a clean image exists.

### 4.7 Growth Story Timeline (id 28273, shadcnspace, zero dependencies)
- **Source URL:** https://21st.dev/@shadcnspace/components/timeline-01
- **Screenshot paths:** none
- **Layout grid:** centre rail; cards alternate left and right with a photo on the opposite side; dot nodes on the rail.
- **Motion pattern:** the progress line fills as you scroll; cards reveal on entry.
- **Reusable ideas:** "Our process / Our story" with alternating text and photo and a filling centre line; a CSS-only variant uses a `--p` variable set from scroll position. Class A.

### 4.8 Parallax Grid Scroll (id 1224, manuarora700 / Aceternity, framer-motion)
- **Source URL:** https://21st.dev/@manuarora700/components/parallax-scroll
- **Screenshot paths:** none
- **Layout grid:** masonry-like 3-column image grid; outer columns move at opposite speeds/directions.
- **Reusable ideas:** a project-photo wall where columns drift against each other (translateY driven by one progress variable, columns 1 and 3 positive, column 2 negative). Good for a "Recent work" wall with 9 to 12 photos.

### 4.9 Side By Side Slide (id 18095, unlumen, motion)
- **Source URL:** https://21st.dev/@unlumen/components/side-by-side-slide
- **Screenshot paths:** none
- **Layout grid:** one wide rounded image frame; the thumbnail shows a modern villa as colour photo on the left and the same villa as a line sketch on the right, with a round handle.
- **Motion pattern:** the divider follows the cursor on hover with a spring; no drag required.
- **Reusable ideas:** before/after where the divider tracks the pointer (desktop) and drags on touch; for real estate use "photo vs floor plan/sketch" and for trades "before vs after". Complements the already-listed 35803 and 45490.

### 4.10 3D Flip Card + Property Preview Card (ids 28229 and 28203, shadcnspace, zero dependencies besides icons)
- **Source URLs:** https://21st.dev/@shadcnspace/components/card-14 and https://21st.dev/@shadcnspace/components/card-02
- **Screenshot paths:** none
- **Layout grid:** single portrait card: photo top, price pill overlapping the image/body seam, address, a three-cell stats row (beds, baths, area) with hairline separators; the flip variant reveals specs and a CTA on the back.
- **Reusable ideas:** listing card anatomy: photo, floating price badge, address line, 3-cell spec row; hover reveals a short summary with an arrow. For trades, rename the spec row to "Time on site / Warranty / Price from".

Other notes from the same searches (not in the 10): 12461 "Story scroll" (boudjadjasamira, GSAP typographic scroll story), 27697 "Infinite Marquee" (wensity, zero-dependency, edge fade), 18932 "Growth Plans" (billing toggle with animated number), 28540 "Pricing Tiers List" (felipemenezes098, stacked row pricing, zero dependencies), 49102 "Cloud Ledge Hero" (kedhareswer; one huge italic word between painted layers, pointer parallax, honours reduced motion). The query "contractor roofing hvac services landing hero" returned only generic SaaS heroes; 21st has no trades-specific components.

---

## 5. GitHub: scroll-driven repos not in RESEARCH_PREMIUM section 3

Verified with `gh api repos/<repo>` on 2026-12-07 (stars, last push, SPDX licence). Nothing cloned.

| # | Repo | Stars | Last push | Licence | Pattern to learn |
|---|---|---:|---|---|---|
| 1 | https://github.com/eakbulut/dolly | 34 | 2026-10-31 | MIT | **Scroll motion in plain CSS**: `data-dolly="tilt-up"` style attributes, 34 entrances and 13 exits on `animation-timeline: view()` over `entry 0% cover 35%`; custom properties (`--dolly-range`) tune it. Hides content only inside `@keyframes`, so if the browser lacks scroll timelines the page just shows everything. Exactly the fail-safe model we should copy. |
| 2 | https://github.com/btahir/react-kino | 220 | 2026-09-26 | MIT | Scroll stories as a **portable JSON document** (scenes, layers, timing) plus six recipes (launch, editorial essay, case study, before/after, feature chapters, portfolio) and a storyboard editor. Learn the data model, not the React. |
| 3 | https://github.com/gongnyang/awesome-html-scrolline-deck | 125 | 2026-10-08 | MIT | Scrolline v2: one stage, one master timeline, "link moves" that carry one element into the next beat, and six named concept packs each with its own motion grammar so decks stop looking identical. Direct parallel to our variety engine. |
| 4 | https://github.com/DhruvilChauahan0210/ink-scroll (package `svg-scroll-draw`) | 14 | 2026-12-04 | MIT | SVG line drawing on scroll, with a **native CSS `view-timeline` fast path and automatic JS fallback**, reduced-motion respected live, 11.9 KB for everything. Matches the "loop line drawing per service" idea. Very young (14 stars): read the code before relying on it. |
| 5 | https://github.com/petekp/tw-fade | 120 | 2026-12-06 | MIT | Scroll-edge fade masks in pure CSS (`fade-y`), plus GPU backdrop-filter edge blur: for horizontal rails and overflow panels so cards fade at the edges instead of hard-clipping. |
| 6 | https://github.com/russellsamora/scrollama | 6,018 | 2025-11-13 | MIT | The classic scrollytelling method: IntersectionObserver per step plus CSS `position: sticky` for the stage; v2+ dropped container events in favour of sticky. This is the same sticky-stage + step-observer shape as the car-dealership stage above. |
| 7 | https://github.com/locomotivemtl/locomotive-scroll | 8,903 | 2026-12-03 | MIT | v5 rebuilt on Lenis; `data-scroll data-scroll-speed="0.5"` declarative parallax, dual IntersectionObservers, **parallax auto-disabled on touch**, 9.9 kB. Learn the declarative attribute API and the "off on mobile" rule. |
| 8 | https://github.com/magicuidesign/magicui | 24,067 | 2026-12-07 | MIT | Verified source files: `marquee.tsx`, `text-reveal.tsx`, `number-ticker.tsx`, `scroll-progress.tsx`, `bento-grid.tsx`, `blur-fade.tsx`, `video-text.tsx`. Use as a pattern catalogue for scroll-progress bar, word-by-word text reveal and number ticker; rebuild in vanilla. |

Extras checked but not ranked: https://github.com/alexfoxy/lax.js (10,449 stars, MIT, **archived**, last push 2025-05-21, declarative scroll-driven presets); https://github.com/basementstudio/scrollytelling (1,704 stars, licence NOASSERTION, last push 2024-02-22: stale and unclear licence, avoid); https://github.com/14islands/r3f-scroll-rig (995, MIT, 2025-12-17, syncs 3D meshes to DOM, only relevant if we ever do WebGL).

---

## 6. Reddit via Arctic Shift (reddit.com itself is blocked)

Data source: `https://arctic-shift.photon-reddit.com/api/posts/search` and `/api/comments/search` (responded after retries; occasionally returns "Timeout"). I read post bodies and top comments from the archive. The reddit.com permalinks themselves were NOT opened (blocked): label them UNVERIFIED as live pages. Scores are as archived. `r/web_design` returned no results for "scroll", "parallax" or "animation", so it contributes nothing here.

1. **r/webdev `1sy4uwv`, "Scroll-Driven Animations" (score 77, 10 comments).** Links to https://www.joshwcomeau.com/animation/scroll-driven-animations/ (verified HTTP 200). Lesson: `animation-timeline: view()` behaves like an IntersectionObserver for an element, `scroll()` follows scroller progress; comments warn that Firefox support lagged (behind a flag at the time of the thread; check current status before betting on it, UNVERIFIED as of today). Takeaway: ship CSS timelines as progressive enhancement with a safe default.
2. **r/webdev `1nfr64f`, "Recreated this mask reveal scrollTrigger animation ... using GSAP" (32, 17 comments).** Top push-back: CSS scroll-driven animations do this "in 3 to 6 lines, no JS"; a second comment objects to GSAP's licence terms (non-open-source, restrictions on competing products); another argues heavy animation signals a weak static design. Takeaway: build the static layout to stand alone, add mask reveals in CSS, avoid a library dependency.
3. **r/webdev `1t4i7xl`, "LF a modern way to implement parallax with CSS/Sass" (2, 7 comments).** Answers: use a CSS scroll timeline (a codepen was linked, not opened); or the classic perspective trick; or `background-attachment: fixed` / transform with `will-change`; "check how it behaves on slower devices." Takeaway: parallax is a transform on a compositor-friendly layer, with a no-parallax fallback.
4. **r/webdev `1oe9llx`, "How can I get this 'infinite parallax' effect to work on mobile?" (0, 8 comments).** Root cause stated by several commenters: `background-attachment: fixed` is not supported on iOS. Workaround quoted: set the background to scroll and move the element opposite to scroll with a small amount of JS/GSAP. Takeaway: never rely on fixed backgrounds; our proof-of-concept must use transforms and a static photo on mobile.
5. **r/webdev `1oaza6t`, "Does parallax scrolling work good on mobile or No?" (0, 7 comments).** Community consensus: use sparingly and tastefully ("in 99% of cases it doesn't work well"), but it can work on mobile if built properly. The author's reason (a thin single-page site needing visual interest) drew the reply that content, not effects, should fix that. Takeaway: motion budget rule, parallax only on hero and one gallery.
6. **r/threejs `1x6p55s`, "Scroll-driven 3D gallery ... images ride a helix" (10, 1 comment).** The author lists the recipe: images are textured planes placed along a curve and rotated to the tangent; GSAP ScrollTrigger scrubs position along the curve so it holds still when you stop; Lenis smooths wheel input into a glide; the oversized headline is two halves drifting in opposite directions and realigning at rest; textures upload to the GPU once. Takeaway: the "split headline that parts and re-closes" is a cheap, CSS-capable cinematic move.

Two more useful items from the same crawl: **r/threejs `1y2hqic`, Popfold (9, 1)**: a scroll-driven 3D engine whose author captures one headless-Chrome still per scroll beat, keeps a still only when two shots agree (visual regression test), and serves the same HTML with stills and story text as a no-WebGL page for SEO and screen readers. **r/threejs `1xksa2d`, "Scroll from the center of the Earth to a black hole" (31, 16)**: author reports 10+ seconds of shader compile on first visit and "built for desktop, phones not really tested", a clear warning for heavy WebGL on client sites. Two relevant r/webdev posts were removed by the bot (titles only, no content, so no lessons claimed): `1xw0bg8` "cinematic, scroll-scrubbed websites for local trades (GSAP + Lenis, one HTML file)" and `1tihlws` "GSAP ScrollTrigger video scrub issues on mobile (video disappears + jittering elements)". The second title alone confirms the mobile scrub risk already noted in RESEARCH_PREMIUM.

---

## 7. Patterns seen across references, ranked by how often they appear

Counts are out of the 11 Lovable previews plus the 21st and repo references where noted.

1. Full-bleed hero photo or video with a dark scrim and an oversized headline: 7 of 11 Lovable (agent, arch-interior, architect, car, trimsync, pawington, editorial band) plus 21st heroes.
2. Fade-up reveal on enter via IntersectionObserver or framer-style inline opacity/transform, no animation library: 7 of 11 (agent, aquafix, buildright, car, medical, pawington, arch-interior); the dominant "motion" of these templates.
3. Alternating light/dark (or paper/colour) bands as the page rhythm: 8 of 11.
4. Display type at 96px or more with tight tracking (-1% to -2.5%): 6 of 11 (agent 100, editorial 96, medical 107, architect 128, car 128, trimsync 192).
5. Single accent colour reserved for CTAs and one headline word (lime, gold, amber, violet, green): 7 of 11.
6. Asymmetric 2-col photo/text splits with an offset or overlapping second photo: 6 of 11, with 5 of 10 21st sticky-scroll results using the same split.
7. Marquee or ticker (CSS translate loop): 5 of 11 (aquafix photo columns + reviews, editorial ticker, medical ribbon, trimsync reviews, arch none) plus 5 of 5 21st marquee results.
8. Sticky/pinned element during scroll (stage, title block, stacked panels): 5 of 11 (car stage, aquafix heading, editorial titles, medical paragraph, editorial header) plus 6 of 10 21st sticky results and scrollama.
9. Numbered lists `01..0N` for services or steps: 5 of 11 (aquafix, architect, medical, buildright, editorial).
10. Uniform 3 or 4 column listing/service/photo grids with a large caption: 6 of 11.
11. Testimonial or proof as a horizontal rail or 3 cards (not a lone quote): 6 of 11.
12. Trust strip or counters near the top (rating, licence, years, clients): 5 of 11.
13. Hairline rules, 1px grids and thin borders instead of shadows: 3 of 11 (editorial, trimsync, arch-interior), a clear "premium editorial" tell.
14. Italic or colour-swapped word inside a serif/display headline: 4 of 11 (apex, aquafix, pawington, medical "sorted").
15. Scroll-linked effects built with CSS timelines or tiny JS rather than GSAP: 0 of 11 use GSAP; repos (dolly, svg-scroll-draw, tw-fade) and Reddit threads push the same direction; the heavy GSAP/WebGL cases appear only in the 21st and Reddit showcase pieces.

Mobile check: none of the 11 previews overflows horizontally at 390px (verified with `scrollWidth > innerWidth`); the pinned stage and counter-scrolling photo columns are the elements to inspect first in `mobile.png` before we port them.

---

## 8. Eight most reusable patterns (for the generator backlog)

1. Hero price/menu panel over the photo (TrimSync) plus the "featured offer line" (agent): conversion above the fold.
2. Pinned category stage with one full-bleed photo per service (car dealership, scrollama pattern), with a stacked-list mobile fallback.
3. Sticky title block + long right column of numbered cards (aquafix, editorial).
4. Counter-scrolling photo columns as hero right side (aquafix).
5. Hairline-ruled editorial layout with a status ticker and hairline draw-in (editorial).
6. Word-by-word brightening statement paragraph, giant numerals for steps (medical).
7. CSS-only scroll reveals via `animation-timeline` with a visible-by-default fallback (dolly) instead of GSAP.
8. Per-service looping SVG line drawing synced to a highlighted chip (21st 33309, svg-scroll-draw).
