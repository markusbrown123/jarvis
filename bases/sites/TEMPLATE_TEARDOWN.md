# Template teardown: a ranked pattern library for the premium generator

2026-12-07. Built on `RESEARCH_PREMIUM.md` (not repeated here) and the new reference work in `references/teardowns/NOTES.md`
(11 Lovable template previews screenshotted at 1440 and 390, 10 more 21st.dev results, 8 GitHub repos, 6 Reddit threads). Screenshots live in
`references/teardowns/<template>/{hero,mid,end,full,mobile}.png` and stay local (57 MB, git-ignored).

**Nothing was copied.** This document and `NOTES.md` record structure only: section order, grid shape, type scale, colour roles, motion technique and which
ideas are reusable. No template's code, copy or imagery was taken; every pattern below is re-implemented from scratch in our own markup, with our own
copy rules (no claims we cannot back), our own palettes and our own drawn scenery. Templates, repos and components keep their own licences.

How the teardown was done: this run had no `chrome_*` tools, so the previews were opened with Playwright Chromium (same engine, same screenshots, DOM and computed
styles read with `page.evaluate`). Lovable's gallery has only two real estate and one plumbing/HVAC template; the rest of the 11 are adjacent service sites picked for structure.

## What the references agree on (the short version)

1. No Lovable preview loads GSAP, Lenis or CSS `animation-timeline`: the premium feel is **type scale (96 to 190 px display), photography, restraint, a single accent and
   alternating bands**, with IntersectionObserver fade-ups, CSS marquees and the odd sticky stage. A static generator can match that with no library.
2. The strongest ideas are cheap: a sticky title block beside numbered cards, a hero price or offer line, a status ticker, a pinned category stage, giant step numerals,
   a statement paragraph whose words brighten, hairline rules.
3. What nobody in the trades or real estate set does: a **scroll-scrubbed hero that tells the job as a story**, a **living background**, a **HUD language**. That is the gap the generator now fills.

## How to read the recipes

Each pattern: **Status** (IMPLEMENTED = in the generator, with the module/file; RECIPE = documented, not built), **Fits**, **Recipe** (plain HTML/CSS/JS), **Reveal-safe fallback**.
Libraries are free and self-hosted (the Content-Security-Policy stays `'self'`):

| Library | Licence | Use it for | When |
|---|---|---|---|
| CSS scroll-driven animations (`animation-timeline: view() / scroll()`) | web standard | reveals, progress bars, parallax | progressive layer on top; Chrome/Edge 115, Safari 26, Firefox 159 (per `RESEARCH_PREMIUM.md`) |
| Our `cinematic.js` (`sitegen/fx/runtime.js`, 16 KB raw / 5.2 KB gzip, no deps) | ours | everything below marked IMPLEMENTED | default for every generated site |
| Lenis 1.3.x (MIT, 6.3 KB gz) | MIT | smooth wheel scroll for real estate directions | optional; `new Lenis({anchors:true})`; skip on trades |
| GSAP 3.15 core + ScrollTrigger (GSAP "Standard" licence, free incl. commercial) | free, read the text once before shipping an editor feature | pinned horizontal galleries, timelines that need scrub easing | only when the CSS/JS above cannot do it |
| Spline viewer | Spline terms | one premium 3D object | premium tier only, lazy-loaded behind an image poster |

The common shell for every scroll effect:

```html
<!-- 1. content is ordinary and visible -->
<section class="x" data-rv="up">...</section>
<script src="/assets/cinematic.js" defer></script>
```
```css
/* 2. the hidden state exists only once the script has started, and never under reduced motion */
html.fx:not(.still) [data-rv]:not(.in){opacity:0;transform:translate3d(0,28px,0)}
html.fx:not(.still) [data-rv]{transition:opacity .9s var(--ease),transform 1s var(--ease)}
```
```js
// 3. reveal anything on screen OR already scrolled past, so a jump to the bottom never leaves a hole
if (rect.top < innerHeight * 0.94) el.classList.add('in')
// 4. any exception: remove html.fx and the page is the plain page
try { /* init */ } catch (e) { document.documentElement.classList.remove('fx', 'fx-init') }
```

---

## 1. Hero variants (ranked)

### 1.1 Pinned zoom-through film. IMPLEMENTED (`film`, `heroFilm` in `fx/modules.mjs`, `film()` in `fx/runtime.js`)
**Fits:** real estate towers, any dark trade direction (noir, forge, voltage, coldheat). **Seen in:** nothing in the 11 Lovable previews; Forge Automotive, ERA Residence (Awwwards, see `RESEARCH_PREMIUM.md`).
**Recipe:** a tall runway (`height: 430svh`; 360 on phones) holding one `position: sticky; height: 100svh` stage. The script turns scroll into one number `p` (0..1) and every layer reads it:
```js
const p = clamp(-runway.getBoundingClientRect().top / (runway.offsetHeight - innerHeight))
const zt = clamp((p - .5) / .4)                       // zoom window
near.style.transform = `scale(${Math.exp(Math.log(70) * zt)})` // exponential: reads as a camera move
flood.style.opacity = smooth((p - .74) / .12)         // the lit window floods the screen, then the page continues
beat.style.setProperty('--v', smooth((p - w0) / .05)) // headline lines slide through masks: translateY((1 - v) * 112%)
```
Layers: sky gradient, aurora canvas, stars, far/mid/near SVG (seeded, drawn in `fx/scenes.mjs`), particle canvas, glow, scrim, flood, grain, vignette, optional 2.39:1 letterbox bars, HUD (chapter `01 / 04`, percent, rail).
A scrim (left on desktop, bottom on phones) sits under the copy so text never rides on bright windows (the first build failed the contrast sweep without it).
**Reveal-safe fallback:** without `html.fx` (no JS, blocked script, error) or with `.still` (reduced motion) the runway is `height:auto`, the stage is a normal 100svh block showing only beat 1 (the real `<h1>`, lead, call button), and beats 2 to 4 appear as a plain text list below (`.film-text`). The call button also lives in the fixed header and the mobile call bar, outside every transformed layer.
**GSAP equivalent** (if scrub easing is wanted): `gsap.timeline({scrollTrigger:{trigger:'.film',start:'top top',end:'bottom bottom',scrub:.6,pin:'.film-stage'}})`. Not needed; the plain version passes every check.

### 1.2 Iris: a second world revealed through a growing circle. IMPLEMENTED (`iris`, `heroIris`)
**Fits:** before/after stories: cold house to warm house (HVAC), storm to clear sky (roofing), day to night (real estate). **Seen in:** 21st "Hero Scroll Video Pin Reveal" (25482) idea; ERA day/night.
**Recipe:** two full-bleed worlds stacked in a sticky stage; the top world is `clip-path: circle(var(--ir) at 50% 68%)` and the script sets `--ir` from progress (`0 → 140vmax`). Both worlds `<use>` the same SVG scene; the second world only swaps CSS custom properties (`--accent`↔`--accent2`, sky, bg), so one drawing gives two moods for free. Copy A fades out as the circle grows (`--ca`), copy B fades in once the circle covers the screen (`--cb`), and each world gets `visibility:hidden` when it is not on screen so hidden buttons are never focusable.
**CSS-only variant:** `@supports (animation-timeline: view()) { .ir-b { animation: iris linear both; animation-timeline: scroll(); } @keyframes iris { from { clip-path: circle(0vmax at 50% 68%) } to { clip-path: circle(140vmax at 50% 68%) } } }`.
**Reveal-safe fallback:** no `html.fx`: both worlds are plain stacked 100svh blocks, world B fully visible, no clip.

### 1.3 Arch: editorial type, offset plates, parallax. IMPLEMENTED (`arch`, `heroArch`)
**Fits:** boutique agents, heritage and remodeling, light directions (editorial, coastal). **Seen in:** Lovable "Real Estate Agent Site" and "Lintel" (type-led hero, wide image band, hairlines), Wrenfield (arch-cropped portraits).
**Recipe:** two columns (copy / media), the headline as mask lines (`<span class="ln"><span>line</span></span>` with `overflow:hidden`; the inner span rises `translateY(112% → 0)` when `.in` is added), one arch-cropped plate (`border-radius: 999px 999px 0 0`), one small round plate overlapping its corner, both with a different `data-par` factor so they drift against each other.
**Fallback:** mask lines are only offset under `html.fx:not(.still)`; plates are static images otherwise.

### 1.4 Poster: type-led hero with a stage card. IMPLEMENTED (`poster`, `heroPoster`)
**Fits:** roofing, paving, electrical, anything blue-collar and loud. **Seen in:** TrimSync (giant condensed headline), Muro idea (stage timeline card, `RESEARCH_PREMIUM.md`).
**Recipe:** 110 px-class condensed display headline (size drops with headline length: `.long`), a chamfered plate (`clip-path: polygon(0 0, calc(100% - 2.2rem) 0, 100% 2.2rem, 100% 100%, 2.2rem 100%, 0 calc(100% - 2.2rem))`), a four-cell "how a job runs" card (`01 The problem`, `02 The call`...), perspective-free grid background with a mask fade, ember or spark canvas behind.
**Fallback:** static; reveals follow the shell above.

### 1.5 Video hero with a slow settle zoom. RECIPE
**Fits:** real estate once we hold a real walkthrough clip. **Seen in:** both Lovable real-estate templates (muted autoplay video, `video-hero-settle` scale 1.134 → 1.08).
```html
<section class="vhero"><video autoplay muted loop playsinline preload="metadata" poster="/assets/hero.jpg"><source src="/assets/hero.mp4" type="video/mp4"></video><h1>...</h1></section>
```
```css
.vhero video{width:100%;height:100svh;object-fit:cover;animation:settle 6s var(--ease) both}
@keyframes settle{from{transform:scale(1.13)}to{transform:scale(1.06)}}
@media (prefers-reduced-motion:reduce),(max-width:47.99rem){.vhero video{display:none}.vhero{background:url(/assets/hero.jpg) center/cover}}
```
**Fallback:** the poster image is the LCP and the no-JS, reduced-motion and phone version. Clips come from Higgsfield/Kling per job (paid, Markus decides each spend).

### 1.6 Offer line inside the hero. RECIPE
**Seen in:** agent site ("Featured / address / price" ticker line), TrimSync (price menu over the photo), BuildRight (the output of the service, a priced quote card, instead of a stock photo).
`<a class="offer" href="/quote/"><span>Next opening</span><b>Tuesday, 9 am</b><span>Book</span></a>` as one underlined row at the bottom of the hero. Only render it from a real record (`m.offer = {label, value}` supplied by the owner); never invent a price or a slot.

### 1.7 Counter-scrolling photo columns as the hero's right side. RECIPE
**Seen in:** Aquafix. Two columns of tiles each in a CSS marquee track, one `translateY(0 → -50%)`, the other `(-50% → 0)`, a `mask-image: linear-gradient(transparent, #000 15%, #000 85%, transparent)`. Needs 6+ real photos; reduced motion: a static 2×3 grid.

---

## 2. Scroll storytelling

### 2.1 Sticky story: text steps left, plate swap right. IMPLEMENTED (`story`, `servicesStory`)
**Fits:** services (4 to 6), process. **Seen in:** Aquafix (sticky heading + numbered cards), 21st Scroll 01 (18041, the most-used sticky pattern), Sticky Content Wrapper (26064), Scrollama.
**Recipe:** grid `minmax(0,.9fr) minmax(0,1.1fr)`; left items are `min-height: 58svh` and flex-centred; right is `position: sticky; top: 12svh; height: 76svh` holding stacked plates. The script picks the item nearest the viewport centre and toggles `.on` on that item and on the matching `[data-plate]`:
```js
items.forEach((it, i) => { const r = it.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - innerHeight * .5); if (d < best) { best = d; idx = i } })
```
**Fallback:** below 60 rem the sticky column is not rendered and each item carries its own inline plate; with no JS the first plate shows and every item is fully visible (`opacity:1`).

### 2.2 Word-by-word statement. IMPLEMENTED (`statement`)
**Seen in:** Wrenfield (words brighten with scroll), Lovable agent ("Twelve years selling homes..." statement section).
**Recipe:** the owner's own `about` text (first 1 to 2 sentences, max 230 chars) as one large paragraph, each word a `<span class="w">`; the script lights the first `p * N * 1.25` words as the section crosses the screen. **Fallback:** all words at full opacity unless `html.fx:not(.still)`; once the section is above the fold all words are lit. Skipped when there is no `about`.

### 2.3 Scroll-drawn timeline. IMPLEMENTED (`process`, `.tl`)
**Seen in:** 21st Growth Story Timeline (28273), Aquafix numbered process. Centre rail on desktop, left rail on phones; `--p` set from scroll drives `transform: scaleY(var(--p))` on an accent line; step dots are static. **Fallback:** `--p: 1` by default (fully drawn), `0` only under `html.fx:not(.still)`.
**CSS-only variant:** `.tl::after{animation:draw linear both;animation-timeline:view();animation-range:entry 20% cover 70%}@keyframes draw{from{transform:scaleY(0)}}` inside `@supports (animation-timeline:view())`.

### 2.4 Scroll progress bar. IMPLEMENTED (`.sp-bar`)
`position:fixed; transform: scaleX(var(--sp))`, `--sp` from `scrollY / (scrollHeight - innerHeight)`. CSS-only: `animation: grow linear both; animation-timeline: scroll(root)`. Hidden without JS.

### 2.5 Stacked sticky panels (services as layers). RECIPE
**Seen in:** 21st Sticky Services Stack (46692), Services Stack (33309). Each service is `position: sticky; top: 0; min-height: 100svh`; as the next panel slides over, the previous scales to `.94` and dims. With one JS number: `panel.style.setProperty('--d', clamp((nextTop ...)))` and `transform: scale(calc(1 - var(--d) * .06)); filter: brightness(calc(1 - var(--d) * .4))`. Fallback: panels stack normally (no sticky, no scale) under reduced motion or below 48 rem.

### 2.6 Pinned category stage with one full-bleed photo per service. RECIPE
**Seen in:** car dealership template (3600 px parent, 900 px sticky child, four categories) and Scrollama. Same math as 2.1 but full-bleed; needs real photos. Mobile: stacked list with inline photos.

### 2.7 Zoom-parallax mosaic. RECIPE
**Seen in:** 21st Zoom Parallax (5967). One sticky stage, 6 tiles around a centre tile, each `transform: scale(calc(1 + var(--p) * k))` with a different `k`, the centre one reaching full-bleed, then handing over. Needs real photos. Fallback: plain grid.

### 2.8 Pinned horizontal gallery. RECIPE (GSAP free)
`gsap.to('.track', {x: () => -(track.scrollWidth - innerWidth), ease: 'none', scrollTrigger: {trigger: '.gallery', pin: true, scrub: 1, end: () => '+=' + track.scrollWidth}})`. The implemented `filmstrip` (native `overflow-x:auto; scroll-snap-type:x mandatory`) is the safe version and is what ships.

---

## 3. Photo layouts

All layouts take real photos (`m.photos`) first and show labelled drawn stand-ins only on previews and samples; a live site without photos gets **no gallery** (no grey boxes). Plates carry a film-grain layer and a bottom scrim; captions sit on a dark chip so they pass contrast.

| Layout | Status | Recipe in one line | Seen in |
|---|---|---|---|
| Bento | IMPLEMENTED `bento` | `grid-template-columns:repeat(6,1fr); grid-auto-rows:13rem`; one 4×2 lead, then 2/2/3/3/6 spans so the last row is always full | TrimSync mosaic, Aquafix, 21st Bento |
| Offset editorial | IMPLEMENTED `offset` | 12-col grid, plates start at columns 1/8/2/6 with `margin-top` of 0/6/-3/2 rem, aspect ratios 5:4, 3:4, 4:3, 16:9 | agent site (offset portrait), architect |
| Filmstrip | IMPLEMENTED `filmstrip` | `display:flex; overflow-x:auto; scroll-snap-type:x mandatory`, items `min(78vw,30rem)`, focusable region with an `aria-label` | car rail, 21st 31720 |
| Before / after | IMPLEMENTED `diptych` (`.cmp`) | two same-framed plates, top one `clip-path: inset(0 0 0 var(--c))`, an `<input type=range>` over it (opacity 0, full size) sets `--c`; works by keyboard, touch and mouse | 21st 35803, 45490, Side By Side Slide (18095) |
| Caption row under each plate | RECIPE | `<figcaption>` as a 2-column grid: title/place/year left, one line right | architect portfolio |
| Overlap collage | RECIPE | big plate + a smaller inset overlapping a corner, mirrored in the next block | Aquafix, Apex |
| Drifting columns | RECIPE | three columns, outer two `translateY(var(--p) * 40px)`, middle the opposite; off on touch | 21st Parallax Grid Scroll (1224), Locomotive's "off on mobile" rule |

Honesty rule for the before/after on samples: both sides are the same drawing in two lighting worlds, labelled "Illustration"; on a live site the slider appears only when the owner supplies two photos.

---

## 4. Living backgrounds

### 4.1 Aurora canvas. IMPLEMENTED (`canvas[data-bg=aurora]`)
Low-resolution 2D canvas (`clientWidth / 5`), 4 drifting radial gradients blended with `lighter`, colours derived from the direction (mixed toward the page background so text stays legible), 24 fps cap, paused off screen and on hidden tab, one still frame under reduced motion or Save-Data. No WebGL, so no context-loss failure mode (the research proof page needed a CSS fallback for that).

### 4.2 Particles per trade. IMPLEMENTED (`canvas[data-fx]`: dust, embers, frost, drops, sparks)
Roofing and paving get dust (never embers, they read as fire), HVAC frost, plumbing drops, electrical rare sparks (WCAG 2.3.1: few, short, away from the form). Half the count on phones, `lighter` compositing, off under reduced motion.

### 4.3 Grid, grain and vignette. IMPLEMENTED
CSS only: a masked 56 px line grid (`mask-image: linear-gradient(#000 30%, transparent 95%)`), an SVG-turbulence grain as a data-URI background at `opacity: var(--grain)` (0.03 to 0.14 per direction), a radial vignette.

### 4.4 WebGL domain-warped gradient. RECIPE (proof page)
`proof-cinematic-hero.html` holds a tested 1.6 KB-gzip fragment shader. Use only where the 2D aurora is not enough, and keep the `webglcontextlost` fallback.

### 4.5 Spline hero object. RECIPE (premium tier)
```html
<spline-viewer url="/assets/scene.splinecode" loading="lazy" events-target="global"></spline-viewer>
<script type="module" src="/assets/spline-viewer.js"></script>   <!-- self-hosted, injected on idle -->
```
Show an AVIF poster as the LCP; inject the module in `requestIdleCallback`; skip on `saveData`, reduced motion and small touch screens; unload after the hero. The Spline MCP could not be used in this session (editor bridge not connected), so no scene was built.

---

## 5. Micro-interactions

| Pattern | Status | Recipe |
|---|---|---|
| Mask-line headline reveal | IMPLEMENTED (`maskLines`, `[data-rv=mask]`) | each line `overflow:hidden`, inner span `translateY(112%)` until `.in`; per-line delay classes `.k1/.k2/.k3` (no inline style) |
| Pointer spotlight on cards | IMPLEMENTED (`data-spot`) | `pointermove` sets `--mx/--my`; `radial-gradient(22rem circle at var(--mx) var(--my), accent 22%, transparent)` |
| HUD corner brackets, mono readouts, chapter counter | IMPLEMENTED (`hud`) | four `border` corners + `font: 600 .7rem var(--mono)`; levels 0/1/2 per direction |
| Chamfered corners | IMPLEMENTED (forge, voltage) | `clip-path: polygon(...)` on buttons, cards, plates |
| Marquee with pause | IMPLEMENTED (`marquee`) | duplicated track, `translateX(-50%)` loop, a visible Pause button (WCAG 2.2.2), wraps static under reduced motion |
| Number counters | IMPLEMENTED (`stats`) | final value in the markup; JS counts up once when it first scrolls in; only values from the record (service count, towns, days open, a real rating) |
| Floating pill / HUD / bar navigation | IMPLEMENTED (`nav-*`) | same markup, three skins; menu `<details>` below 64 rem (72 rem for the HUD nav) |
| Cross-document view transitions | IMPLEMENTED | `@view-transition{navigation:auto}` (ignored where unsupported) |
| Oversized footer wordmark | IMPLEMENTED (`.foot-mark`) | brand name at 17vw, 8 % ink, clipped by the footer |
| Hairline draw-in rules | RECIPE | `::after{transform:scaleX(0)}` → `scaleX(1)` on `.in` |
| Slanted menu wipe | RECIPE | `clip-path: polygon(...)` transition on the open panel |
| Scroll-driven reveal in pure CSS | RECIPE | inside `@supports (animation-timeline:view())`: `animation: rise linear both; animation-timeline: view(); animation-range: entry 0% entry 55%` and keyframes that start at `opacity:0`, so unsupported browsers just show the content (the model the `dolly` repo uses) |
| Per-service looping line drawing | RECIPE | inline SVG path, `stroke-dasharray: 1; stroke-dashoffset: 1 → 0`, in sync with a highlighted chip (21st 33309, `svg-scroll-draw`) |

---

## 6. The variety engine (so no two sites look alike)

`sitegen/fx/directions.mjs` turns the business id into one point in this space (an avalanche hash, so near-identical ids still diverge), and `b.fx = {direction, hero, bg, photos, services, nav, recipe, pair}` can force any choice:

| Axis | Options |
|---|---|
| Direction (palette, shape, grain, HUD level, motion) | Noir Cinematic, Editorial Luxe, Coastal Glass, Industrial Forge, Cold-Heat Tech (+ aqua variant for plumbing), Voltage Arcade |
| Type pair (self-hosted OFL) | Bodoni Moda + Figtree, Instrument Serif + Figtree, Fraunces + Work Sans, Instrument Serif + Work Sans, Bricolage + Hanken, Big Shoulders + Barlow, Big Shoulders + Hanken, Chakra Petch + Space Grotesk, Oxanium + Space Grotesk |
| Hero | film, iris, arch, poster |
| Services | story, missions (HUD bento), rows |
| Photo layout | bento, filmstrip, offset, diptych |
| Background | aurora, particles per trade, grid, paper |
| Navigation | HUD, floating pill, bar |
| Section order | recipes A, B, C (hero, marquee/stats, statement, services/work, process, reviews, closing) |
| Closing | letterbox title, HUD brackets, plain band |
| Accent | seeded ±7° hue shift per business; the owner's brand colour wins |

A 12-trade matrix (one business per trade) produced six directions, four heroes and all four photo layouts; 30 roofers give at least 10 distinct signatures (tested in `engine/test/fx.test.mjs`).

## 7. Where it lives and how it is checked

| What | Where |
|---|---|
| Directions, palettes, font pairs, seeded choice | `sitegen/fx/directions.mjs` |
| Module markup and section recipes | `sitegen/fx/modules.mjs` |
| Stylesheet for the layer (all hidden/pinned states guarded) | `sitegen/fx/css.mjs` |
| Browser runtime (`data-*` API) | `sitegen/fx/runtime.js` → `assets/cinematic.js` |
| Seeded SVG scenery | `sitegen/fx/scenes.mjs` |
| Self-hosted fonts (OFL, latin subset, unmodified) | `sitegen/fx/fonts/` |
| Three labelled sample sites | `sitegen/samples/*.json`, `node sitegen/samples/build-samples.mjs` → `out/premium-samples/` |
| Render check at 1440 / 768 / 390 | `node playbook/fx-check.mjs <site-dir> <out-dir>` |
| Unit tests | `node --test engine/test/*.test.mjs kit/test/*.test.mjs` |

`fx-check.mjs` serves the build with its own CSP and fails on: blank reveal gaps (after a full scroll **and** after an instant jump to the bottom), horizontal overflow, faint text (contrast measured from pixels with the text hidden, 15th-percentile, 3:1 large / 4.5:1 small), empty circles and placeholder avatars, console and CSP errors, missing fonts, normal-flow sections with a hole taller than 440 px, a pinned stage that shows no headline at a checked progress point, and anything other than exactly one `<h1>`.
Lessons the checker taught while building: header text on the light flood section, ghost buttons inheriting a light colour onto a cream flood, bright windows behind body copy, a nav that wrapped at 768 px, and a fixed call bar covering text (all fixed; the tablet nav now collapses to the menu below 64 rem).

## 8. Backlog from the references, in order

1. Real photos in every module (needs the client's own; the modules already prefer them).
2. Video hero (1.5) once a Higgsfield walkthrough exists; encode with `ffmpeg -g 12`, poster as LCP.
3. Hero offer line (1.6) and drifting photo columns (1.7).
4. Per-service line drawings (5) and stacked sticky panels (2.5).
5. Lenis for the real-estate directions only (`anchors:true`), after testing on a real iPhone.
6. A before/after pair uploader in the builder so the slider is real on live sites.
