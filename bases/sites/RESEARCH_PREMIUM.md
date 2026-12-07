# Premium look for the Automaton site generator: movie / video-game feel

Research of 2026-12-07 (eight parallel research passes + one hands-on proof page). Read-only on the Automaton repos; nothing spent, sent, posted, published or deployed. Raw notes with every source and snippet are in `out/research-notes/01..08-*.md` (git-ignored, kept on disk). The proof page is `proof-cinematic-hero.html` (open it in a browser; screenshots are in `out/research-notes/shots/`).

Tags used: **VERIFIED** = opened or fetched today (page, registry or `gh api`); **UNVERIFIED** = seen only in a snippet, summary or from memory; **HEURISTIC** = my design judgment, not a published standard. Reddit blocks every tool I had, so thread data comes from the public Arctic Shift archive (scores may be lower than live).

---

## 0. The diagnosis in six lines

1. The audit of the current generators (screenshots viewed, code read) says: `builder.html` and `sitegen` both produce a navy-and-orange brochure: nav, hero, 3-4 equal cards, numbered list, FAQ, CTA band, form, footer. `signatures.json` counts "10 distinct signatures", but visually the pages read as one template.
2. Visible defects sit under the effects: a "Service area" block that is mostly empty dark space, an orphan 4th service card, and a blank or grey-tile hero when there is no photo. `scoreHighEndQuality` (`builder.html` L43593) only checks text and honesty, so a score of 100 says nothing about looks.
3. No scroll storytelling, no smooth scroll, no text reveals, no cinematic hero, no living background. The ~28 motion names are class-triggered fades and hovers; **none scrub with scroll**. The Spline slot (`SPLINE_POOL` L3308) has four entries, all with an empty `sceneUrl`, so only a CSS orb renders. The only cinematic thing in the codebase is the kit explorer (`kit/public/explorer/explorer.js` L169-225), hand-built with placeholder skyline art.
4. `sitegen` ships a strict CSP (`default-src 'self'; img-src 'self' data:; style-src 'self'`) and system fonts only. That is the single biggest reason it feels generic: five system stacks that render differently per OS. Fix = self-hosted woff2 fonts and one self-hosted runtime; CSP stays strict.
5. The market reality works in our favour: Awwwards contractor entries score about 6.1 to 6.8 and are mostly WordPress with parallax; the "best HVAC site" roundups praise CTAs, mascots and 5-star ratings, not motion. **A cinematic, trust-first trade site would stand out in its category.** I found no award-level HVAC/roofing/plumbing/electrical HUD site (UNVERIFIED that none exists).
6. What Reddit says about AI-built sites (r/web_design, 2026): the tells are mixed fonts and random sizes, vague copy, "Inter + purple gradient + 3-card grid + fade-in on scroll", and jank. One strong moment beats five effects. Trade and real-estate buyers want proof (photos, before/after, reviews, floor plans, prices) before spectacle. Threads in section 10.

---

## 1. Ranked techniques (impact / (effort + risk) for a static-HTML generator)

Audience: **RE** = real estate agents and buildings (slow, luxurious, immersive). **TR** = trades (fast, trust, call button always one tap away).

| # | Technique | Impact | Effort | Risk | RE | TR | Notes |
|---|---|---|---|---|---|---|---|
| 1 | **Style-direction presets**: off-black or rich palette + self-hosted display and body type + image grading + grain, as one bundle (section 5) | Very high | M (12 h) | Low | yes | yes | Fixes "looks like the last one" more than any effect. Needs the CSP rule relaxed to self-hosted fonts. |
| 2 | **Cinematic overlay stack** (aurora, light leak, SVG grain, vignette, optional 2.39:1 letterbox) | High | S | Low | yes | yes | 1.2 KB gzip, zero JS, zero requests (tested). Code in note 04, snippet 3. |
| 3 | **CSS scroll-driven reveals**: `animation-timeline: view()/scroll()` for reveals, clip-path unmask, progress bar, number counters | High | S | Low | yes | yes | Baseline now: Chrome/Edge 115, Safari and iOS 26, Firefox 159 (shipped 2026-10-27), per MDN browser-compat data. Gate with `@supports` + `prefers-reduced-motion`. Content visible by default. |
| 4 | **Pinned scroll-scrubbed hero ("the film")**: one sticky stage, one scroll-progress number driving every layer; exponential zoom-through into a lit window; mask-line headline reveals | Very high | M (8-10 h) | Low-med | yes | yes (short) | Built and screenshot-tested in `proof-cinematic-hero.html`: 32 KB raw / 11.9 KB gzip, no libraries, no requests. Trades: 3 fast beats. RE: 4-6 slow beats. |
| 5 | **Sticky pinned chapter scenes**, CSS only | High | S | Low | yes | yes | Note 03 snippet 2: "Call, Crew, Fixed" (TR) or "Arrive, Walk, Live" (RE). Stacks normally when `animation-timeline` or motion is unavailable. |
| 6 | **Walkthrough-clip scrub** (video `currentTime` or canvas image sequence) | Very high for RE | M-L (12-16 h) | Med | **signature** | below the fold only | Uses our real Higgsfield/Kling clips. `ffmpeg -g 12` mp4 (all-intra `-g 1` was 2.7x bigger on a synthetic clip; real clip sizes UNVERIFIED). Real `<img>` poster = LCP and no-JS fallback. iOS needs muted + `playsinline`. |
| 7 | **Living gradient background**, own WebGL (domain-warped noise, 4-colour palette from data attributes) | High | S-M | Med | yes (slow) | yes (dark presets) | 1.6 KB gzip, 30 fps cap, DPR 1, pauses off-screen and on hidden tab. **Must have a fallback when the context is lost**: the proof page hit exactly that in headless Chromium, and the fixed `.stage.nogl` fallback is in the file. |
| 8 | **Ambient particles per trade** (canvas): dust motes, embers, frost, drops, sparks, arcs | Med-high | S | Low | dust only | yes | 1.6 KB gzip, six presets in note 04. Never embers on roofing (reads as house fire), no leak imagery on plumbing, arcs rare (WCAG 2.3.1) and away from phone and form. |
| 9 | **Headline line-mask reveals** | Med-high | S | Low | yes | yes | Pure CSS mask + `--v` variable works (proof page). GSAP SplitText is the alternative (free, ~3.7 KB gzip). |
| 10 | **HUD UI language** (corner brackets, mono readouts, chapter numbers "01 / 04", status chips, numbered "mission" services, glow CTAs) | High for "game feel" | S | Low | hairline version | full | Nearly all CSS. Keep the phone number one tap away. |
| 11 | **Day/night (or cold/heat) toggle** that re-themes a whole section | High | S | Low | yes | yes (HVAC) | ERA Residence (Site of the Month Aug 2026) uses day/night; 21st "Elsewhere" hero (32829) is zero-dependency. |
| 12 | **Before/after slider** | High for TR | S | Low | staging | **core** | Zero-dependency options 35803, 45490 (21st), or `sneas/img-comparison-slider` (MIT, 883 stars). |
| 13 | **Lenis smooth scroll** | Med | S | Med | yes | no | 1.3.30, MIT, 6.3 KB gzip + 0.25 KB css; honours reduced motion by default; anchor links break unless `anchors:true`. Skip on trades. |
| 14 | **Cross-document view transitions** (`@view-transition`) | Med | S | Low | yes | optional | 88% support (caniuse); Firefox stable lacks it (arrives in 162). Not browser-tested by us. |
| 15 | **Spline or three.js hero object** | High wow | L (4-6 h slot + ~10 h per scene set) | High (weight) | premium tier | premium tier | `spline-viewer.js` is 3.63 MB unpacked (VERIFIED); lazy-load behind an AVIF poster. Hobby plan ($12/mo yearly) needed to drop the watermark. Details in section 6. |
| 16 | **Paper Design mesh gradient** | Med | M | Med | alt to 7 | alt to 7 | Apache-2.0, 0.0.84. CDN delivery is unusable (about 30 sibling modules); bundle ourselves with esbuild to 7.2 KB gzip. |

**Avoid** (all with evidence in the notes): ScrollSmoother (breaks `position:fixed`), scroll-jacking, custom cursors on trade sites, hiding content before JS runs, more than one WebGL canvas per section, the Stripe gradient code (no licence stated), dotLottie for one animation (about 520 KB gzip vs 46 KB for `lottie_light`), Vanta (about 156 KB gzip) and tsParticles slim (47 KB gzip) when our 1.6 KB snippets do the job, Motion's CDN bundle (70 KB gzip without a bundler).

**Rules for every effect** (from notes 03 and 04, and the audit's "reveal-safe" trap):
1. Default state = fully visible and readable. Hide-then-reveal only after JS has initialised and the element is below the fold. (The audit found un-revealed `.v3-reveal` blocks leaving 1800 px blank voids in full-page captures.)
2. Gate motion behind `@supports (animation-timeline: view())` **and** `prefers-reduced-motion: no-preference`; JS effects also behind a width check and `navigator.connection.saveData`.
3. The call button lives outside every pinned or transformed wrapper.
4. One signature moment per page, not five (r/web_design, 2026-09-30).
5. Pause loops that run over 5 s off-screen, on hidden tab, and give a visible pause control (WCAG 2.2.2).
6. Lighthouse mobile + a throttled-CPU Playwright trace on the first built page before shipping any effect. **I did not run Lighthouse or test a real iPhone/Firefox/Safari**; all effects were tested in headless Chromium 148 only.

---

## 2. Exact libraries

All versions checked against the npm registry on 2026-12-07; CDN URLs returned HTTP 200 (curl). Generated client sites must not hot-link: **self-host the files** (CSP stays `'self'`).

| Library | Version | Licence | Size (gzip) | Use | Exact URL (for fetching at build time) |
|---|---|---|---|---|---|
| GSAP core | 3.15.1 | GSAP Standard "no charge" licence, commercial use allowed incl. SplitText/ScrollTrigger (gsap.com/standard-license, effective 2025-04-30). Only restriction: tools that let users build visual animations without code and compete with Webflow. AI-generated code using GSAP is explicitly allowed. Generator emits code, so likely fine; **read the text once before shipping any animation-editor feature** | 28.5 KB | timelines | `https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/gsap.min.js` |
| ScrollTrigger | 3.15.1 | same | 18 KB | pin/scrub | `https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/ScrollTrigger.min.js` |
| SplitText | 3.15.1 | same | 3.7 KB | line/word reveals | `https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/SplitText.min.js` |
| Lenis | 1.3.30 | MIT | 6.3 KB + 0.25 KB css | smooth scroll (RE) | `https://cdn.jsdelivr.net/npm/lenis@1.3.30/dist/lenis.min.js` |
| Spline viewer | 2.0.229 | Spline terms; community scenes CC BY 4.0 | 3.63 MB unpacked (compressed size UNVERIFIED) | 3D hero | `https://unpkg.com/@splinetool/viewer@2.0.229/build/spline-viewer.js` |
| Paper Design shaders | 0.0.84 | Apache-2.0 | 7.2 KB if bundled by us | mesh gradient | npm `@paper-design/shaders` (pin; 0.0.x breaks) |
| three.js | 0.187.0 (UNVERIFIED CDN paths) | MIT | about 135 KB minimal | custom 3D | via ES module |
| `img-comparison-slider` | current | MIT | small | before/after web component | https://github.com/sneas/img-comparison-slider |

Our own zero-dependency code, already tested in Chromium (note 04): living gradient 1.6 KB gzip, particles 1.6 KB gzip, CSS cinematic stack 1.2 KB gzip. The proof page contains working versions of the first two.

**Licence traps found**: `react-bits` is MIT + Commons Clause (do not bundle into a product we sell); `oframe/ogl`, `ruucm/shadergradient`, `lukePeavey/SplitType` have no licence file (all rights reserved); 21st.dev templates carry their own licences (Lumera: one production site, no redistribution); Fontshare fonts must be self-hosted **unmodified** (no subsetting or conversion; the licence text itself was not readable, so read https://www.fontshare.com/faq once); Spline's terms (effective 2026-10-29) let Spline derive de-identified data from content and use it commercially including AI training, so check that is acceptable for client-branded scenes.

---

## 3. GitHub repos worth reusing

Stars, push date and licence from `gh api` on 2026-12-07. Nothing cloned.

| # | Repo | Stars | Last push | Licence | What to reuse |
|---|---|---:|---|---|---|
| 1 | https://github.com/nateherkai/scroll-craft | 5,786 | 2026-09-30 | MIT | **Best find.** Vanilla zero-dependency scroll runtime (`engine/scrollcraft.js` 62 KB + `.css` 20 KB): `data-sc-act="scrub\|pin\|pan\|flow"`, publishes `--sc-p` progress per act. Same idea as our proof page, packaged. Also `references/hero-depth.md`, `feel.md`, `taste.md`, `uniqueness.md`, `verify.md`, `scripts/shoot.mjs` to mine. Young (created 2026-08-22): test on mobile before adopting. |
| 2 | https://github.com/scrolltide/ai-studio-skill | 725 | 2026-12-03 | MIT for skill/patterns/scripts; library builds may NOT be redistributed as templates | `patterns/*.md` (frame-sequence film, layers, type, reveals, video-hero); `scripts/scrollshot.mjs` flags pinned stages that stop moving (good QA). |
| 3 | https://github.com/darkroomengineering/lenis | 17,677 | 2026-12-03 | MIT | Smooth scroll; pair with ScrollTrigger via `lenis.on('scroll', ScrollTrigger.update)`. |
| 4 | https://github.com/greensock/GSAP | 31,949 | 2026-11-04 | GSAP Standard licence | ScrollTrigger / SplitText / Flip. |
| 5 | https://github.com/paper-design/shaders | 4,117 | 2026-12-02 | Apache-2.0 | Zero-dependency canvas shaders (MeshGradient etc.). |
| 6 | https://github.com/singhharsh1708/scrollcraft | 139 | 2026-11-27 | MIT | Canvas frame-scrub engine, separate desktop/portrait frame sets, plain-HTML export. Small: read the code first. |
| 7 | https://github.com/dimeloper/motion-site-kit | 1 | 2026-11-30 | MIT | Frame-sequence scrub with a **CI frame-weight budget gate** and a 3-width responsive ladder: exactly what keeps a scroll-film mobile-safe. Demo: https://dimeloper.github.io/motion-site-kit/ |
| 8 | https://github.com/Moh4696/open-3d-skills | 683 | 2026-11-30 | MIT | exploded-view recipe, scroll-scrubbed films, transparent video that plays in Safari. |
| 9 | https://github.com/juliobsz/skills (`/awwwards`, `/jury`) | 1,826 | 2026-12-06 | MIT | `/jury` rubric as a pre-ship scoring gate. |
| 10 | https://github.com/INSANE0777/Awwwards-mcp | 1,137 | 2026-12-06 | MIT | Research tool (design DNA, motion census); personal/non-commercial for its awards endpoints. |
| 11 | https://github.com/sneas/img-comparison-slider | 883 | 2026-11-04 | MIT | Before/after web component for trades. |
| 12 | https://github.com/oil-oil/oil-motion | 3,254 | 2026-12-05 | MIT | AI-video to scroll-driven asset pipeline (needs paid video generation: out of scope while spend is zero). |
| 13 | https://github.com/codrops/ScrollBasedLayoutAnimations, https://github.com/codrops/ScrollAnimationsGrid | 342 / 121 | 2026-10/11 | MIT | Reference implementations (older Codrops repos show licence "none"). |
| 14 | https://github.com/arthelokyo/astrowind | 6,168 | 2026-09-12 | MIT | Section vocabulary only (Astro). |

Gaps: no reusable HVAC/roofing/plumbing/electrical template exists on GitHub (only 0-1 star hobby repos); no real-estate template worth reusing; **no interactive floor-plan or tower explorer found**, so the explorer stays our own SVG floor selector plus the existing kit explorer.

---

## 4. 21st.dev: what to look at, by section

Searched about 40 queries across hero, nav, pricing, features, gallery, footer, testimonials, CTA, FAQ, stats, process, map, themes and templates; thumbnails viewed. Search is free; the free tier allows 2 `get_component` fetches a day (two used: 25482, 12244). **Use 21st as a structure and motion reference and rebuild in vanilla JS**; do not install the React components. "A" = already vanilla/zero-dependency, "B" = easy port, "C" = needs GSAP work.

| Section | Best picks (id, author, port class) | Why |
|---|---|---|
| Hero, cinematic | **Hero Scroll Video Pin Reveal** (25482, ajith66310, B: sticky stage + one CSS variable; code read), **PrismaHero** (12200, rahil1202), **Hero Scrub** (12213, jean.duthil13, canvas frame-scrub), **Elsewhere Day/Night** (32829, gughigug, A) | Circle clip-path grows over pinned video; looping video + giant wordmark; scrubbed image sequence; zero-dependency day/night. |
| Hero, real estate / trades | Editorial heroes by felipemenezes098 (19075, 19077, 19080, 26796); **Facts Hero** (46734, sajad, trust hero with digit reels); Real Estate 3D Hero (46794, three.js, concept only) | Facts Hero is the best trust hero for trades. |
| Nav | Floating Glassmorphic Navbar (45733, themeocean), Elevate Navbar (26786, hyperiux, text-swap hover is pure CSS), Directional mega menu (36476) | Floating glass pill with scroll-spy. |
| Features / bento | Bento Mini UI (46737), Kokonut Bento (622, 1,335 uses), Sticky Scroll Reveal (952, Aceternity), **Holographic Interface** (8016, A, game-HUD feel), Tilt Card (12244, 40 lines, A) | |
| Gallery / before-after | Before/after 35803 and 45490 (A), 31523 (dark cinematic, "GRADE / RAW"); 3D Parallax Unfurling Gallery (20039); Portfolio Scroll Grid (31720, pure CSS sticky); Image Gallery with lightbox (47219) | |
| Pricing | Dark Bento Pricing (46891, gold accent: HVAC "Basic / Comfort Club / Premier"), Dark Matrix table (29260) | |
| Social proof | Testimonials marquee (19852, A), Number Ticker (21511, A), logo marquee (21470) | |
| Process | Scroll animated timeline (35029, ibrandify, A), Product Timeline (26930), How It Works (26902) | "Call, Inspect, Quote, Install, Warranty". |
| CTA / footer | Tron CTA Banner (19341, thegridcn, HUD brackets + scanlines), Light Beam Giant Wordmark Footer (35251, kedhareswer, A), Dithered Footer (33290) | "Movie credits" footer. |
| HUD pieces | targeting reticle (7489, isaiahbjork), status badge (2549), HUD video player (19339) | |

Templates: **Kv Freight** (https://21st.dev/community/templates/kv-freight, id 1705, $29) is the best blueprint, a whole premium site as one plain HTML/CSS/JS file (canvas globe, glitch headline, scroll-scrubbed sections). **Muro** (1571, $49) has a build-stage timeline and a "STAGE 02 / 40% complete" HUD card that maps to roofing/HVAC job stages. **Forma** (1366, free, Astro) has a section list equal to ours. **Lumera** (1149, $39) is a real-estate template (Next, GSAP, Lenis, video hero). No HVAC, roofing or plumbing templates exist there.

Themes (free via `get_theme`): THURAY Gold Void (#050505 / #F4F2EA / #C9A227, 0 radius), Darkmatter dark (#121113 / #e78a53 / #5f8787), Orange Dark (#0c0a08 / #ffcc00 / #f58c24 / #1faab7; its `:root` is the dark set), Golden Linen dark (#090909 / #ffd81f).

Recurring strong authors: kedhareswer (zero-dependency, MIT templates), hyperiux (GSAP craft), shadcnspace (zero-dependency blocks), Aceternity (classics), felipemenezes098 (editorial heroes), gughigug, dhileepkumargm, thegridcn (HUD/Tron kit).

---

## 5. Six style directions (the variety system's top layer)

Palettes below are hand-tuned, with WCAG contrast computed (note 05). Font names are real Google Fonts or Fontshare families whose CSS was fetched and read back (self-host the woff2; Fontshare files unmodified). Motion numbers are HEURISTIC starting points. Every direction keeps the phone number one tap away and must pass the contrast gate.

| | Audience | Palette (bg / surface / ink / accent / accent2 / signal) | Type (display + body) | Motion kit | Living background | Imagery and shape | HUD level |
|---|---|---|---|---|---|---|---|
| **1. Noir Cinematic** | RE: luxury towers, penthouses, new builds | `#070B14 / #0E1524 / #E8EDF5 / #F2C14E / #7CC6E8 / #FF6B5E` (ink 16.7:1, accent 11.7:1) | Bodoni Moda (opsz, use at 40 px and up) + Figtree | Pinned zoom-through hero (proof page), SplitText-style line masks, Lenis, 4-6 slow chapters, ease `cubic-bezier(.22,1,.36,1)` 0.9-1.2 s | WebGL warm gradient (slow, 30 fps) + dust motes | 2.39:1 letterbox, grain .085, vignette; 0 radius, hairline borders | hairline brackets, mono coordinates |
| **2. Editorial Luxe** | RE: family and heritage homes, boutique agents | Adobe `#F5EBDD / #FFF8EE / #2B1B12 / #A8431F / #5E6B36 / #1F5F5B` (ink 14:1, accent 5.1:1) | Fraunces (opsz) + Work Sans | CSS `view()` reveals, clip-path unmask, pinned horizontal gallery, no smooth scroll | Paper grain + faint CSS aurora, no canvas | Offset editorial photo grid, 3:4 arch masks, natural colour (no duotone) | none |
| **3. Coastal Glass** | RE: waterfront, modern condos, agents who want bright | Sea Glass `#F6F9FA / #FFFFFF / #0F2A3A / #0B6E78 / #8F5E14 / #C23B4E` (ink 14:1, accent 5.65:1) | Clash Display + Switzer (Fontshare, unmodified) | Day/night section toggle, floating glass pill nav, soft parallax, view transitions between pages | CSS aurora in cool tones | Bento photo board, 20 px radius, frosted cards | none |
| **4. Industrial Forge** | TR: roofing, paving, concrete, restoration | Slate + safety orange `#14181C / #1E242A / #F2F4F5 / #FF6A13 / #8FA3B0 / #FFC21A` (ink 16.2:1; **orange needs dark text, white on it is 2.87:1**) | Big Shoulders Display (or Anton) + Barlow / Inter | Pinned 3-beat "storm, crew, done"; counters; stage-timeline HUD card (Muro idea); sticky call bar | Embers canvas only on steel/fabrication, otherwise dust; never fire imagery on roofing | Chamfered `clip-path` corners, high-contrast job photos, before/after slider, grain .12 | full: brackets, mono readouts, numbered "missions" |
| **5. Cold-Heat Tech** | TR: HVAC; plumbing via the teal-copper palette on the same chassis | HVAC `#0A1118 / #111C27 / #EAF2F8 / #3CC8F0 / #FF7A29 / #FFD23F` (cold = accent, heat = accent2; ink 16.8:1). Plumbing variant: `#08262B / #0F3339 / #EAF4F2 / #D98A52 / #4FD1C5 / #FFB84D` | Chakra Petch + Space Grotesk (HVAC); Bricolage Grotesque + Hanken Grotesk (plumbing, friendlier) | **Temperature knob**: a drag/scroll control that crossfades the whole page cold to warm (palette via CSS variables); stat bars | Frost particles (cooling) or embers (heating), never both; plumbing: slow drops over teal, no flood imagery | Duotone cold/heat on photos, 8 px radius | mono readouts "SET 70 F", status chips |
| **6. Voltage Arcade** | TR: electrical, security, smart-home | Black + volt `#08090A / #131517 / #F4F5F0 / #D7FF1F / #FFC700 / #FF3D2E` (accent 17.3:1 on bg). **Yellow `#FFD400` on a light page is 1.31:1: fill only, never text** | Oxanium + JetBrains Mono labels (body: Inter) | Game-menu nav with `>` caret, rare spark arcs (2-7 s apart, WCAG 2.3.1), glitch-in title, scanlines on hero only (opacity .04 or less) | Dark navy WebGL gradient, a few sparks away from phone and form | Hard angles, neon glow edge on CTAs, grain .14 | full + scanlines |

Rules between directions (clash prevention, from note 05): HUD fonts (Orbitron, Chakra Petch, Oxanium) are label/numeral layer on dark trade sites, never body, never real estate; condensed poster faces never below 40 px; Bodoni only above 40 px; light pages route a high-luminance accent to fills only and use ink for text and links (`colour.mjs` `ensure()` already hill-climbs contrast and stays as the last gate; OKLCH generation for brand-colour overrides is the recommended replacement for HSL).

### 5.1 More type pairings tested (all verified to exist, see note 05 section 2 for the full 21)
Instrument Serif + Hanken Grotesk (modern luxury); Cormorant Garamond + Jost; DM Serif Display + DM Sans (warm); Newsreader + Manrope (heritage); Bebas Neue / Barlow Condensed + Barlow (cinematic condensed); Oswald + Inter (existing industrial family in `builder.html`); Cabinet Grotesk + Satoshi, Boska + General Sans, Zodiak, Sentient (Fontshare); Young Serif + Work Sans (rural/heritage trades). Fluid scale `--t-hero: clamp(3rem, 1rem + 10vw, 9.5rem)`; tracking: display -0.02 to -0.03em, uppercase labels +0.14 to +0.22em, never letterspace lowercase body; max 2 families + 1 mono, max 3 weights per family.

### 5.2 Variety engine (so no two sites look alike)
Treat a site as a point in an axis space; a seeded hash of the business name picks one module per axis, clash rules prune, and a distance check against recent sites forces a re-roll. Axes (6-10 options each, listed in note 05 section 4): **direction (above), hero type, nav style, section-order recipe, photo layout, type pair, palette, motion kit, imagery treatment, shape language, CTA style, HUD level**. Today `sitegen/look.mjs` has hue, spark, theme, type (5 system stacks), hero (4), services (4), process, flip, motif and voice; it lacks nav, section order, shape, CTA, motion, texture, real fonts and HUD. `builder.html` has 12 `DESIGN_FAMILIES`, 12 layout families and about 13 variance axes, but no motion-kit axis and no screenshot-hash gate. Sameness measure: structure signature + dHash on screenshots + colour grid + DOM n-gram Jaccard (thresholds are heuristics, calibrate on real output).

### 5.3 Photo layout modules (CSS in note 05 section 1)
Establishing Shot (full-bleed graded), Diptych (split), Bento Board, Offset Editorial, Filmstrip (scroll-snap), Before/After; sticky-stack and masonry (CSS `display: grid-lanes` is Safari-only, about 10% support). Fallback ladder by photo count and quality ends in type-led or shader heroes, so a client with no photos never gets a blank card (the audit's most visible defect). Image treatments: duotone, grain data-URI, arch/chamfer masks, 2.39:1 crop.

---

## 6. Spline and 3D heroes

- **Spline MCP status: not usable in this session.** Every `3d_load_skill` and `2d_load_skill` call failed with "No two editor is connected. Open the document in the editor, enable the AI bridge, then retry." So I did not read the DSL guides and built no scene. The notes use public docs only. **To use the MCP, someone must open a Spline document and enable the AI bridge**; tool-call caps found in a search snippet (UNVERIFIED): Free 20, Hobby 100, Pro 200, Max 400 per day. The 2D `export_html` returns HTML/CSS only, not live 3D.
- **Embed** (VERIFIED against the viewer README): `<script type="module" src="https://unpkg.com/@splinetool/viewer@2.0.229/build/spline-viewer.js">` then `<spline-viewer url="...scene.splinecode" loading="lazy" events-target="global">`. Scroll events and global mouse-follow only work in the viewer, not in an iframe. The viewer also pulls wasm files separately (physics 1.57 MB, hana-ui 3 MB), so pin and self-host. A dev.to case study took Lighthouse from 30 to 90 by lazy-loading the embed (search snippet, not opened). I found no documented reduced-motion support, so gate it ourselves and show the poster only on reduced-motion, Save-Data or small touch screens.
- **Plans** (VERIFIED on spline.design/pricing, page contradicts itself): Free = Spline logo on exports; Hobby $15/mo or $12/mo yearly likely removes it for 3D web exports (confirm in the dashboard); code export needs Pro ($30/mo, $25 yearly). Community scenes: CC BY 4.0 (Spline docs) vs "Standard Commercial License" (Terms): assume CC BY and credit the author.
- **Hero recipes**: RE = glass tower with a floor-by-floor reveal, or a house/key orb (strongest on mobile) with AVIF poster as the LCP, viewer injected on idle; TR = exploded HVAC unit, roof-layers cutaway, or pipe/wire flow, driven by `Assembled`/`Exploded` states on scroll, scene unloaded after the hero. Community scenes found (CC BY 4.0): Island House https://community.spline.design/file/fcf86970-87aa-49e0-bbdd-93e0544469d5, Evening Coffee (780 KB, a size benchmark) https://community.spline.design/file/e65429c9-8ba8-41e9-9288-6abfee8153c7, Cute Room, Wood Lamp. **No HVAC/roof/pipe scenes exist**: they would be built from scratch.
- **Honest verdict**: Spline is a premium-tier add-on, not the default. Weight (MBs) and licence/plan friction are real; the deterministic CSS/canvas "film" in the proof page gets most of the cinematic feel at 12 KB gzip. Use plain three.js or `<model-viewer>` where per-lead determinism matters.

---

## 7. Per-section recipe the generator can follow

Same section order logic as today; each section gets a **cinematic treatment chosen by direction** plus a **safe fallback**. Proposed data-attribute API for one shared runtime (`cinematic.js` + `cinematic.css`, ~3-6 KB): `data-pin` (sticky stage), `data-scrub` (publishes `--p`), `data-reveal`, `data-split`, `data-count`, `data-fx="dust|embers|frost|drops|sparks|arcs"`, `data-bg="aurora|warp|grain"`. (scroll-craft's `--sc-p` model is the closest published design.)

| Section | Real estate recipe | Trades recipe | Technique / fallback | 21st ref |
|---|---|---|---|---|
| **Nav** | Wordmark left, one "Enquire" pill, hides on scroll down; floating glass pill on Coastal Glass | Logo + sticky **call bar** (phone number always visible, outside any transform) + "Get quote"; Voltage direction: game-menu nav | `position:fixed`, backdrop-filter glass; focus rings kept | 45733, 26786 |
| **Hero** | Pinned zoom-through film (proof page) or walkthrough-clip scrub; letterbox; chapter HUD; title as 2-line mask reveal | Short 3-beat pinned story ("Storm at 2 a.m. / Crew by 7 / One day") or Facts Hero with digit reels; embers/frost per trade; photo with graded overlay | `.js:not(.still)` pins; no-JS or reduced motion = single still frame + text version below (as built); real `<img>` poster is the LCP | 25482, 12213, 46734 |
| **Trust strip** | Mono readouts (MLS, sqft, coordinates), hairline brackets | Licence, years, rating, response time as HUD chips; number tickers on view | CSS `view()` counters; static final number as default | 21511, 46734 |
| **Services / features** | Sticky-scroll story: text steps left, media swaps right | Numbered "mission" bento cards; spotlight/tilt on hover; **never leave an orphan card** (balance by count) | CSS sticky; stack on mobile | 952, 46737, 8016, 12244 |
| **Process** | 4-6 pinned chapters "Arrive, Walk, Live" | Scroll-drawn timeline "Call, Inspect, Quote, Install, Warranty" | `animation-timeline: view()`; plain ordered list default | 35029 |
| **Proof / gallery** | Offset editorial grid, horizontal pinned filmstrip; staging before/after | **Before/after slider** per project with scope, budget, timeline (r/web_design: credibility beats fancy design) | `<input type=range>` accessible base | 35803, 31523, 20039, 31720 |
| **Reviews** | Large pull-quote, one at a time; real reviews only (the audit flagged an invented "Jordan M.") | Dated reviews with owner replies; marquee only if 8+ real reviews | honesty gate keeps real data only | 19852 |
| **Pricing / plans** | Dark bento (RE agents: service tiers) | HVAC maintenance plans (Basic / Comfort Club / Premier) | `<table>` fallback | 46891 |
| **Service area** | Large coordinates + map graphic, **never an empty block** | City list + real map; fix the audit's 300 px void | min-height rules + gate | 21987 |
| **CTA band** | Letterboxed title card "Book a private tour" | HUD brackets + glow CTA with phone number; second call button | tel: link; dark text on safety orange | 19341 |
| **Footer** | Giant cropped wordmark with a light beam | Wordmark footer + licence line + sticky call bar on mobile | CSS only | 35251, 33290 |

Honesty rules stay: no invented reviews, years or badges; flourish comes from layout, type, motion and grading, not fabricated claims. Photos are the client's real photos or Higgsfield clips of their real listings; stock images are not used.

---

## 8. Other AI site / coding tools with free credits (checked 2026-12-07, vendor pages unless noted)

Nothing here was signed up for or paid for. Figures can change; 3RD-PARTY = not on a vendor page I could open.

| Tool | Free allowance | Client-work terms | Best for |
|---|---|---|---|
| **Your Claude subscription (Claude Code)** | Needs Pro or higher (not on the Free plan) | yours | Final premium markup: the only reliably strong option |
| v0 (Vercel) | 7 messages/day | Vercel Hobby terms say personal / non-commercial | Quick UI ideas only |
| Bolt.new | 300K tokens/day, 1M/month | code usable commercially (3RD-PARTY) | Throwaway prospect demos |
| Lovable | 5 build credits/day, capped at 30/month | docs: commercial use allowed on Free | Prospect demos |
| Figma Make | 150 credits/day, 500/month | not checked | React/Tailwind design exploration |
| Google Stitch / Jules | about 350 + 50 generations/month; 15 tasks/day (3RD-PARTY, not Google) | not checked | HTML/CSS mockups; repo chores |
| Framer | 500 AI credits/month | Free plan "ideal for non-commercial use" | Study its gallery (real-estate category); don't deliver on Free |
| Spline | watermarked exports, no AI credits, 20 MCP calls/day | Hobby $12/mo yearly removes logo | The one custom 3D hero scene |
| 21st.dev | 2 component fetches/day; search free; Builder $6/mo yearly lifts the cap | per-template licences | Structure reference; spend fetches only on shortlisted items |
| Unicorn Studio | Free: personal and non-commercial, logo, 8 publishes; Legend $20/mo | **not for client work on Free** | Mockups only |
| Higgsfield | Free: 0 monthly credits; Starter $19/mo for 270 credits | Free has no commercial use (3RD-PARTY) | Walkthrough clips (paid, Markus decides each spend) |
| Gemini API free tier (Flash) | scriptable key | free tier uses prompts for product improvement: **no client private data** | Bulk copy and draft markup |
| OpenRouter `:free` models | 20 requests/min, 50/day (1,000/day after one $10 purchase) | n/a | Fallback drafts |
| Kiro / Copilot Free | 50 credits/month; 2,000 completions/month | n/a | Minor |
| Cloudflare static assets | free, unlimited static requests | no non-commercial wording seen | Hosting client sites (we use Netlify today; Netlify free has a 300-credit hard cap) |
| Vercel Hobby | n/a | **explicitly non-commercial** | Avoid for paid work |

Tool landscape changes found: Cursor now redirects to Grok Build (plans from $8); Windsurf is now Devin Desktop; Firebase Studio shuts down 2027-03-22; Gemini CLI stopped serving free accounts 2026-06-18 (moved to Antigravity CLI).

**Best for what**: hero 3D = Spline (own scene, paid Hobby for no watermark) or the 21st Real Estate 3D Hero as code reference; section components = 21st search (free) + our vanilla port; design exploration = Stitch, Figma Make, Magic Patterns; bulk code = Claude first, Gemini free for drafts; hosting = what we have (Netlify) with Cloudflare as the free alternative; images and video = nothing strong is free for commercial use, so Higgsfield stays a per-job paid decision. None of the prompt-to-site tools matches the deterministic quality of our own generator, so use them for prospect demos and ideas, not delivery.

---

## 9. The 5 highest-impact changes to the generator, in order

Estimates are from the code audit (note 08, with file and line anchors); `builder.html` is one 45k-line file guarded by a V3 byte-identity test and a verifier that greps exact `@media` strings, so `sitegen` (clean modular ESM) is the easier first target. Total about 60 hours.

| # | Change | Where | Effort | Why first |
|---|---|---|---|---|
| 1 | **Fix the base output**: collapse the empty "Service area" block, balance or remove the orphan card, replace the blank/grey-tile hero with a real-photo, typographic or shader hero fallback | `renderV3Sections` L23220, `renderV3Hero` L22954, `sitegen/art.mjs` | ~8 h | Effects on a broken page don't help; this is the most visible flaw. |
| 2 | **Style-direction presets** (six in section 5): palette + self-hosted display/body woff2 + grading + grain + background preset + motion preset as one bundle; relax the sitegen CSP rule to "self-hosted fonts and one self-hosted runtime, no third parties" | new `STYLE_DIRECTIONS` feeding `DESIGN_FAMILIES` L25082 and `runSmartFableDesignEngine` L25651; `sitegen/look.mjs`; 8-10 woff2 files ~2 h | ~12 h (+4 h sitegen) | Biggest jump in "does not look like the last one"; unlocks type. **Needs Markus's yes on the CSP change.** |
| 3 | **Shared cinematic runtime** (`cinematic.js` + `.css`, data-attribute API, content visible with no JS, static under reduced motion): the proof page's progress-variable engine + CSS `view()` reveals; Lenis added only for RE directions | extend `motionScript` L24771 and add `injectCinematicRuntime` beside `injectNexusMotionLayer` L34159 (call after L41690); sitegen `site.js` L181 | ~14 h (both generators) | One runtime, written once, used by every direction. |
| 4 | **Pinned scroll-story section + CSS/SVG living-background layer** (aurora, grain, vignette, letterbox first; WebGL gradient later) | new section type in `renderV3Sections` + a slot in `_V3_BODY_PATTERN_PACKS` L22459; `injectNexusDepthCss` L34303; reuse explorer sticky-track math (`explorer.js` L169-225) | ~16 h | This is the "movie" part. |
| 5 | **Screenshot "looks premium" gate** in `qa/`: non-flat hero (colour variance), no empty block over ~280 px, orphan-card detection, all reveals visible after a scroll-through, perceptual-hash distance from sibling builds, CLS/LCP via tracing | `qa/premium-look-check.mjs` extending `qa/high-end-check.mjs` (Playwright is in `qa/node_modules`) | ~10 h (+4 h hash, +4 h vision judge with API spend) | So every later change is measured; replaces a score that only checks text. |

Later, once real photos or clips exist: walkthrough-clip scrub hero 12-16 h (needs clips: spend is Markus's call), making the Spline/three slot real 4-6 h (+10 h to author scenes), shared WebGL shader canvas about 8 h.

---

## 10. References

**Live sites (Awwwards pages opened; live URLs returned 200 on 2026-12-07)**: ERA Residence https://www.era-residence.com/ (Site of the Month Aug 2026; day/night toggle, horizontal scroll, preloader); PDA Architecture https://pda.archi/en (SOTD 2026-12-05; before/after component, modal morph, page transitions); Casa Momo https://www.casamomo.at/ (SOTD 2026-12-02; video tunnel parallax, filterable gallery); Huxley Saga https://www.huxleysaga.com/ (SOTD 2026-11-26; title sequence, cinematic video cards, by the makers of Lenis); SANTAL https://santalarch.com (SOTD 2026-11-15; WebGL + GSAP); Forge Automotive https://forgeautomotive.co.uk/ (SOTD 2026-10-25; scroll-scrubbed intro, clip-path menu, pointer-light fake-3D footer; best match to garage/trade energy); Terminal Industries https://terminal-industries.com (SOTM Sep 2025; industrial scroll storytelling); ZZDP Architects https://www.zzdp.nl/ (two-colour discipline); Haven Constructions https://www.havenconstructions.com.au/ (luxury builder, footer reveal); Night Drive https://www.threejspunk.com/ (HUD/game UI language, SOTD 2026-11-21). Source lists opened: awwwards.com category pages, httpster.net, siteinspire.com, onepagelove.com; `godly.website` redirects to recent.design. **Not opened** (403 or empty): land-book, Lapa Ninja, Dribbble, Codrops.

**Reddit (via the Arctic Shift archive; reddit.com itself blocked)**: https://reddit.com/r/web_design/comments/1wu1yvk/what_makes_an_aigenerated_website_feel_generic/ (2026-09-30: fonts/sizes, vague copy, "one distinctive interaction is enough"); https://reddit.com/r/web_design/comments/1yavvmf/questions_on_seemingly_aigenerated_websites/ (2026-12-02: typography gives AI sites away); https://reddit.com/r/webdev/comments/1u67iua/ (2026-06-15: the Awwwards toolkit is GSAP + ScrollTrigger + Lenis + SplitText); https://reddit.com/r/webdev/comments/1xe7bly/made_a_cssonly_scroll_animation_library_34_moves/ (2026-10-24, 153 pts: demo janky on mobile, "incompatible with Firefox is a no go", "each time the page feels janky I know it's vibe coded"; Firefox now ships `animation-timeline`); https://reddit.com/r/threejs/comments/1xksa2d/ (2026-11-01: detail polish separates from slop); https://reddit.com/r/web_design/comments/1rs5g6a/first_time_doing_a_construction_contractor/ (credibility, project photos, before/after, visible quote button); https://reddit.com/r/smallbusiness/comments/1wpcb68/contractor_company_website/ (Google profile and reviews first); https://reddit.com/r/web_design/comments/1j4acvf/website_design_for_realestate_company_passion/ (floor plans and prices easy to find, readable text over images). Gaps: r/HVAC, r/roofing, r/Plumbing website threads and the Spline-performance threads could not be read.

**Other sources**: BrightLocal and Whitespark surveys already summarised in `RESEARCH.md` (reviews, Google profile outrank the website); MDN browser-compat data 8.1.12 (scroll-driven animations); caniuse (view transitions); web.dev CLS/INP; gsap.com/standard-license; Tailwind v4 colours, Radix 12-step scale, Realtime Colors, Open Color for palette work (links in note 05).

---

## 11. Proof page: what it is and what was tested

`proof-cinematic-hero.html` (same folder). Open it by double-click; not deployed. One pinned stage about 5.8 screens tall, one scroll-progress number driving everything:

- 0%: title card, 19%-tall letterbox bars retract, "01 / 04 Arrival" chapter HUD, REC timecode, corner brackets, Scroll hint.
- 1-62%: three beats of mask-line headlines slide in and out; skyline layers parallax; a single window glows.
- 50-90%: exponential camera zoom (x70) into that window, the page floods with warm light, the last headline "Step inside." switches to dark ink on the flood (the first build had white text on cream; fixed and re-shot).
- After the film: a plain-text version of the same story (the no-JS and reduced-motion carrier), then normal scroll.
- Bottom-left buttons switch **three demo styles** (real estate / roofing / HVAC): palette, type, skyline, particles (dust / embers / frost) and copy all change on the same engine, which is the variety idea in miniature. Hash `#roof` or `#hvac` opens a style directly.
- Built with: sticky stage, `--v`/`--x`/`--f` CSS variables, WebGL domain-warped gradient with a CSS fallback, canvas particles, SVG-turbulence grain, vignette. 32 KB raw / 11.9 KB gzip, zero libraries, zero network requests (only the SVG namespace string appears as a URL). Names and copy are fictional placeholders and say so on screen.
- **Tested** in headless Chromium 148 (Playwright): scroll positions 0/12/32/55/78/92/100% for estate and HVAC, roofing at 390x844 mobile, estate with `prefers-reduced-motion` (collapses to one still frame, no pin, no hint), no page errors. Found and fixed in testing: a stray variable (`last` vs `lastP`), white-on-cream final headline, nav text unreadable on the flood, an opaque dead WebGL canvas hiding its own CSS fallback (specificity bug), mobile nav crowding, scroll hint shown under reduced motion.
- **Not tested**: real GPU performance, battery, Lighthouse score, iOS Safari, Firefox, Safari. The proof page uses JS-set variables rather than `animation-timeline`, so it works in every browser without the Firefox/Safari support question; the CSS-only reveals in section 1 are the progressive layer on top.
- Fonts are system stacks on the proof page so it works offline; the real generator would self-host the pairs in section 5.

---

## 12. Open items, and what the next research pass should do

1. Run Lighthouse mobile and a throttled-CPU trace on the proof page, and test it on a real iPhone and in Firefox and Safari (the biggest unknown).
2. Read the Fontshare licence text and the GSAP standard licence once; confirm Spline Hobby removes the watermark in the dashboard before promising it.
3. Open a Spline document with the AI bridge enabled so the MCP tools can load their skills; then build and size-test one house-orb or glass-tower scene (target under about 1 MB, UNVERIFIED target).
4. Encode a real Kling/Higgsfield clip with the `-g 12` recipe and measure the size and scrub smoothness (all numbers so far come from a synthetic clip).
5. Read the scroll-craft engine on mobile and decide adopt-or-own for the runtime.
6. Find readable sources for r/HVAC, r/roofing, r/Plumbing website threads; open land-book, Lapa Ninja, Dribbble and Codrops through another route.
7. Build the screenshot gate first (change 5) so the other four are measurable.

Decisions that are Markus's: (a) relax the sitegen CSP rule to self-hosted fonts and one self-hosted runtime; (b) which of the six directions to build first (suggest Noir Cinematic for real estate, Industrial Forge for roofing); (c) whether Spline Hobby ($12/mo yearly) is worth paying for the premium tier; (d) any paid walkthrough clips (price first, log, cap).
