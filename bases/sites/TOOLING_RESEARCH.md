# Tooling research: what to add to the premium-site formula (2026-12-07)

Scope: tools, skills, libraries and reference sources that make the generated sites look like designed products. Extends, and does not repeat, `RESEARCH_PREMIUM.md` (techniques, GSAP/Lenis/Spline basics, repos, six directions), `PLAYBOOK.md` (the bar and the loop) and `ADDONS_RESEARCH.md` (add-ons). Raw notes with every source: `research/tooling/notes-skills-mcps.md`, `notes-libraries.md`, `notes-galleries.md`. Nothing installed globally, nothing paid, sent or deployed.

Tags: **VERIFIED** = fetched, measured or run today. **UNVERIFIED** = not confirmed; do not rely on it.

## 0. What happened, in six lines

1. **21st.dev**: 14 focused searches, thumbnails viewed, 21 shortlisted (section 2). **Code fetches left today: 0 of 2** (the earlier pass used both), so no code was fetched; everything is search metadata plus thumbnails. Quota resets daily (reset time UNVERIFIED).
2. **Spline MCP: still cannot build.** Three different tools (`3d_load_skill`, `3d_create_file`, `3d_get_scene_mcp`) all return "No two editor is connected. Open the document in the editor, enable the AI bridge, then retry." No scene created, no free-tier limits learned from the tool. I measured the viewer instead (section 3).
3. **Best finds**: Impeccable's deterministic `detect` (ran it on a built sample, 87 findings), CSS scroll-driven animations are now in all three engines (Firefox 159, 2026-10-27), and a clean MIT/free licence map for the animation libraries.
4. **Wired and tested**: a photo lightbox module in sitegen (native `<dialog>`, 1.4 KB gzip script + 0.8 KB gzip CSS, 7 browser tests pass). Section 7.
5. **Gap in the existing premium layer** (another job's `sitegen/fx/`): it already has reveals, counters, pinned film/iris, sticky story, parallax, aurora, particles, marquee, before/after and view transitions. It has no lightbox, no scroll-driven CSS (reveals are JS), no reduced-motion guard on `@view-transition`, and no automated "looks like AI slop" gate.
6. **Reddit via Chrome was not possible**: no `chrome_*` tools exist in this session. Reddit data comes through archive APIs (section 6).

## 1. Ranked adopt list: top 10 for this week

Order = design gain per unit of effort and risk. "Proof" is what was run today.

| # | Add | What it does for us | Install or recipe | Cost | Licence | Proof |
|---|---|---|---|---|---|---|
| 1 | **Photo lightbox module** (built, wired) | Real photos in work grids open in a full-screen viewer (keys, swipe, backdrop, focus return). Strong photo layouts need it; clients' real jobs are the product. | Already in `sitegen/fx/lightbox.{js,mjs}`; hook is 4 lines in `sitegen.mjs` (`research/tooling/lightbox-hook.md`) | $0, 2.2 KB gzip | Ours | 7/7 tests, `shots/lightbox-open.png`, `shots/lightbox-grid.png` |
| 2 | **Impeccable `detect`** as the slop gate | 62 deterministic design rules (contrast, glow shadows, overused fonts, side-tab borders, marquee, kicker-above-heading), no LLM, no key, exit code 2 on findings | `npx impeccable detect --json <site-dir>` (do not run the installer yet; it offers a hook and downloads a binary) | $0 | Apache-2.0, 123k stars, pushed today | Ran on the Brightwater HVAC sample: **87 findings**, 34 glow-shadow hits, 10 overused-font hits, 10 side-tab borders, 9 marquee hits, 9 low-contrast hits. All 9 low-contrast hits at 1.2:1 are the intentional decorative footer wordmark (aria-hidden, 8% ink): a false positive to allowlist, so the gate needs an `aria-hidden` exception and a human triage of the rest. `research/tooling/impeccable-detect-brightwater.json`. Ran with an isolated HOME and npm cache; nothing written outside `/tmp` |
| 3 | **CSS scroll-driven reveal** (replace the JS reveals where possible) | Off-main-thread, 0 KB, content visible when unsupported or reduced-motion | Recipe in `notes-libraries.md` section 2 (12 lines): `@supports (animation-timeline: view())` inside `prefers-reduced-motion: no-preference`, `animation-range: entry 0% entry 60%`, opacity + translate only. Never on first-viewport elements | $0 | n/a (web platform) | Chromium 148: opacity 0 offscreen, 0.83 mid-entry, 1 in view; unsupported branch and reduced-motion both show content. Support: Chrome 115, Safari 26, Firefox 159 (BCD 8.1.12 + webstatus, VERIFIED) |
| 4 | **Guard the view transition** | Existing CSS has `@view-transition{navigation:auto}` with no reduced-motion rule; add one | `@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}`, keep the header out with `view-transition-name`. One-line edit in `fx/css.mjs` (other job's file, so not touched) | $0 | n/a | Support VERIFIED (Chrome 126, Safari 18.2; Firefox cross-document still beta); snippet not run in a browser |
| 5 | **Playwright `toHaveScreenshot` + pixelmatch** | Visual-regression per section; pixelmatch also scores "do two leads look alike" | `npm i -D @playwright/test pixelmatch pngjs` (project-local) | $0 | Apache-2.0 / ISC | Not run today; the harness (`playbook/fx-check.mjs`) already shows the Playwright path works. Baselines are OS-specific |
| 6 | **Lighthouse CI + axe-core** budgets | Pass/fail on built static output for performance and accessibility (CTA-band contrast is the known weak spot) | `npx @lhci/cli autorun --collect.staticDistDir=./out`; `npm i -D @axe-core/playwright` | $0 | Apache-2.0 / MPL-2.0 (dev only, never bundle) | Not run today (verified licences and activity only) |
| 7 | **Playwright MCP** (or Chrome DevTools MCP, not both at first) | Claude screenshots its own build at 390/768/1440 and fixes, loop | `claude mcp add playwright --scope project -- npx @playwright/mcp@latest` (pin a version). DevTools: add `--no-usage-statistics --no-performance-crux` | $0 | Apache-2.0 | Verified repos active today; not installed. Use on local files only (prompt-injection surface) |
| 8 | **Magic UI free tier as a CSS idea source** | Marquee, border-beam, shimmer button, blur-fade, number-ticker, meteors, ripple: many are plain CSS | Port by hand, keep a one-line credit comment `/* Adapted from Magic UI, MIT, (c) Magic UI */`. Never use Pro | $0 | MIT (VERIFIED). **Pro forbids redistribution, $10,000 per instance** | `marquee.tsx` read: flex row + one keyframe, ports in minutes |
| 9 | **21st.dev shortlist as structure references** | Layouts and motion to rebuild in vanilla (section 2). Top picks: Aperture Scroll Hero, Sticky Content Wrapper, Editorial Image Hero, Time Slot Picker, FAQ smooth | Rebuild, do not install the React code | $0 (search is free) | Per author, not shown in search results: UNVERIFIED, so treat as reference only | 21 thumbnails viewed |
| 10 | **FAQ and mobile-menu polish with `@starting-style` and the grid-rows trick** | Smooth open/close with no JS height animation | Recipe 2 and 4 in `notes-libraries.md`; 21st "FAQ smooth" (44638) uses `grid-template-rows` 0fr→1fr | $0 | n/a | Support VERIFIED (Chrome 117 / Safari 17.5 / Firefox 129); snippets not run in a browser |

**The top 5 adoptions:** (1) lightbox module, (2) Impeccable detect gate, (3) CSS scroll-driven reveals, (4) Playwright screenshot + Lighthouse CI + axe as the local QA loop, (5) Playwright MCP for the look-fix loop.

## 2. 21st.dev shortlist (21) and quota

Searched: living-background heroes, scroll storytelling and sticky sections, bento, marquee/testimonials, gallery and lightbox, floor-plan/map/tower UI, booking widget, navbar, wordmark footer, before/after, FAQ, editorial real-estate heroes, pinned frame-scrub heroes, trades templates (0 results). **Quota: free tier, 2 retrievals a day, 0 left (all used by the previous pass today). No code fetched this run.** The "best 5" fetch was therefore not possible; the first picks to fetch tomorrow are marked ★. Licence is not in the search metadata for any of these: UNVERIFIED, so rebuild rather than copy.

"Fit" = how it lands in our plain HTML/CSS/JS kit: **A** already dependency-free (port in minutes), **B** easy vanilla port, **C** needs GSAP-style work, **ref** idea only.

| id | Name, author | Why it matters | Fit |
|---|---|---|---|
| ★48978 | Aperture Scroll Hero, deliverwebsite | Headline splits, a window between the halves grows to fill the screen: sticky stage + one `clip-path`. Same family as our iris, a good second hero | B |
| ★26064 | Sticky Content Wrapper, hyperiux (282 takers/30d) | Split-screen sticky: copy steps through while the image scales and swaps; mobile stack fallback | B/C |
| ★19077 | Editorial Image Hero, felipemenezes098 (603 retrievals/30d, most used) | Full-width landscape photo above, serif headline and CTAs below; the clean "real photo hero" for realtors and builders. Siblings 19075, 19080 | B |
| ★43217 | Time Slot Picker, klyv-ui (340 retrievals/30d) | Day strip + time slots as two keyboard radio groups, no dependencies: the booking widget shape | A |
| ★44638 | FAQ smooth, hari7261 | `grid-template-rows` accordion, no JS animation; description says exactly why | A |
| 29786 | Hero With Pixel Background, scrollxui | Pixel-dissolve living background + scrubbable text reveal | B |
| 5241 | AI Hero Background, blacksmith301 | three.js instanced mesh + bloom background; heavy, idea only | ref |
| 48877 | Multiplane Scroll Hero, automateflows | A photo split into depth planes flies through, then peels apart: strong for a real-estate exterior if we get layered renders | C |
| 12213 | Hero Scrub, jean.duthil13 | Canvas frame-sequence hero, mobile-aware, reduced-motion aware: the shape for a Kling walkthrough hero once clips exist | C |
| 46794 | Real Estate 3D Hero, wrapcoders | three.js floating villa with hotspots; concept for a tower or house hero, too heavy as is | ref |
| 18041 | Scroll 01, felipemenezes098 (233 takers/30d) | Sticky media swaps as text scrolls | B |
| 30118 | Scroll Gallery, soralabs | Pinned full-viewport wipe between full-bleed photos with title swap | C |
| 46692 | Sticky Services Stack, abushaidislam7 | Stacked service layers with depth dimming; pure CSS sticky is enough | B |
| 9594 | bento grid 01, avanishverma4 (331 installs) | Dark animated bento for the services grid | B |
| 622 | Kokonut Bento, kokonutd (1,335 installs) | Bento with hover and shadow, no animation library | A |
| 19852 | Testimonials Marquee, shadcnspace | Two-row marquee with edge fades, no dependencies; ours must only show real reviews | A |
| 35803 | Image Compare, 0xuser64bit | Before/after, pointer + touch + range input; ours exists (`data-compare`), this is the check list | A |
| 27428 | Morphing Scroll Navbar, laziekiki | Full-width header morphs into a blurred floating capsule, compacts on scroll down, shows reading progress; no dependencies | A |
| 35508 | Giant Wordmark Footer, kedhareswer | Huge brand wordmark footer, SVG, no dependencies (fits our `foot-mark`) | A |
| 46389 | Table Floor, vovalopuh13 | Floor-plan with per-time-slot availability: the interaction model for a floor selector or unit availability | ref |
| 47010 | Warehouse Floor, aashirzayd | Isometric live floor with inspector panel, no dependencies: a model for the tower explorer's floor view | ref |

Earlier-pass picks (still valid, not repeated): 25482, 12244, 12200, 32829, 46734, 45733, 35803/45490, 46891, 35029, 19341, 35251, plus templates Kv Freight, Muro, Forma, Lumera.

## 3. Spline test result

- **Could not create a scene.** The MCP needs an open Spline editor document with the AI bridge enabled; without it every call fails identically. Someone has to open Spline (signed in on the free plan), open a new 3D file, and turn the AI bridge on. After that: load `authoring-guide` 1 to 3, build one small scene (house or glass tower, under about 1 MB), then `3d_publish_export` (only when Markus asks to publish).
- **Measured today** (`curl`, VERIFIED): `@splinetool/viewer@2.0.229/build/spline-viewer.js` is **3,630,752 bytes raw, 1,002,086 bytes gzip (about 1.0 MB)** before any scene file or the wasm files the earlier pass found (physics 1.57 MB, hana-ui 3 MB, not re-measured). That is the load weight of the runtime alone; the proof page that already gets most of the cinematic feel is 11.9 KB gzip.
- **Not measurable without a scene**: scene file size, mobile frame rate, battery. The earlier note's "780 KB" for the Evening Coffee community scene was not re-checked (its community page is client-rendered, so no scene URL could be extracted).
- **No-JS fallback recipe** (design, not tested with Spline): a poster `<img>` (AVIF/WebP, sized, this is the LCP) is the markup; a tiny script swaps in `<spline-viewer>` only on `requestIdleCallback`/IntersectionObserver, and never under `prefers-reduced-motion`, `Save-Data`, or small touch screens. No JS or no WebGL = the poster stays. Self-host the viewer to keep the CSP at `'self'`.
- **Limits**: tool-call caps from the earlier pass (Free 20, Hobby 100, Pro 200, Max 400 per day) remain UNVERIFIED. Free exports carry the Spline logo; code export needs Pro (earlier pass, VERIFIED on the pricing page).
- **Verdict**: Spline stays a Signature-tier add-on. For a light 3D hero on the other tiers, `<model-viewer>` with the GLBs the garage job already makes (289 KB gzip, Apache-2.0, needs the gstatic decoder URLs overridden) or a pre-bundled three.js scene (134.5 KB gzip) is cheaper than Spline's 1 MB runtime.

## 4. Skills, MCPs and loops: the 10 worth adding

Full detail, stars, dates and risks: `research/tooling/notes-skills-mcps.md`. Already installed, so not on the list: Anthropic's `frontend-design` plugin, `superpowers`, the Spline, 21st and tripo MCPs, and the local `better-*`, `design-critique`, `audit-ai-design-slop`, `emil-design-eng`, `animation-performance` skills. Install commands were not run.

| # | Item | Does | Install | Risk |
|---|---|---|---|---|
| 1 | Impeccable (`pbakaus/impeccable`) | 62-rule deterministic design/slop detector + 24 commands | `npx impeccable detect --json <dir>` (installer: `npx impeccable install --providers=claude --scope=project`, say no to the hook) | Installer downloads an engine binary to `~/.impeccable/bin`; overlaps our slop audit, so use `detect` first |
| 2 | Playwright Test `toHaveScreenshot` | Per-section visual regression | `npm i -D @playwright/test` | Baselines are per-OS |
| 3 | Playwright MCP | Claude looks at and fixes its own page | `claude mcp add playwright --scope project -- npx @playwright/mcp@latest` | Unpinned `@latest`; browser reads page text, so local files only |
| 4 | Chrome DevTools MCP | Traces, LCP/CLS, console, network | `claude mcp add chrome-devtools --scope project -- npx -y chrome-devtools-mcp@latest --no-usage-statistics --no-performance-crux` | Telemetry on by default; full browser control; overlaps #3 |
| 5 | Lighthouse CI | Performance/a11y budget gate | `npx @lhci/cli autorun --collect.staticDistDir=./out` | Noisy; never enable public upload |
| 6 | axe-core via `@axe-core/playwright` | Contrast, labels, landmarks | `npm i -D @axe-core/playwright` | MPL-2.0: dev only, do not bundle |
| 7 | `web-design-guidelines` (vercel-labs/agent-skills) | 100+ rule review, `file:line` output | Copy the skill folder by hand after reading it (the `npx skills add` syntax is UNVERIFIED) | **No licence file**: use locally, never redistribute |
| 8 | pixelmatch | Screenshot diff, cross-lead similarity score | `npm i -D pixelmatch pngjs` | None material (ISC) |
| 9 | `juliobsz/skills` `/jury` | Awwwards-style rubric as a pre-ship score | Read the repo first | LLM self-grading inflates; pair with 1, 2, 5 |
| 10 | `nateherkai/scroll-craft` | References + `shoot.mjs` for scroll builds | Clone to scratch, read | Young repo; runtime not mobile-tested by us |

Skip: shadcn MCP, Magic UI MCP, `21st-dev/magic-mcp` (React-oriented or stale; hosted 21st already connected), Figma MCP (no Figma step; capped on Starter), `reg-suit` (needs cloud storage), `lost-pixel` (archived), `ui-ux-pro-max-skill` (overlaps our engine, not read in depth), the awesome lists (discovery only, prompt-injection risk if installed blindly).

## 5. Libraries and sources: licence for client sites, weight, fit

Full measurements and sources: `research/tooling/notes-libraries.md`. Already covered in `RESEARCH_PREMIUM.md` section 2 and not repeated: GSAP 3.15.1 + ScrollTrigger + SplitText (free, commercial), Lenis 1.3.30 (MIT), Spline viewer, Paper shaders, licence traps.

| Library | Licence for sold client sites | Weight (gzip, measured) | Fit | Verdict |
|---|---|---|---|---|
| CSS scroll-driven animations | n/a | 0 KB | Chrome 115, Safari 26, Firefox 159 | **Adopt** |
| `@starting-style`, `animation-range` | n/a | 0 KB | Chrome 117, Safari 17.5, Firefox 129 | **Adopt** |
| View Transitions | n/a | 0 KB | Cross-document: Chrome 126, Safari 18.2; Firefox not yet | **Adopt as enhancement** |
| Magic UI (free) | MIT; Pro forbids redistribution | source registry, no runtime | React 19 + Tailwind 4 + motion; port the CSS | **Idea source** |
| Motion 15.0.1 | MIT | 3.7 KB (`animate` mini), 4.6 KB (`scroll`+`inView`), 70 KB prebuilt UMD | needs one esbuild run for the small builds | Try later |
| `<model-viewer>` 4.4.0 | Apache-2.0 | 289 KB (bundled), 144 KB (module, three version mismatch risk) | plain script; decoders default to gstatic (override) | Try later (GLB products) |
| three.js 0.187.0 | MIT | 134.5 KB bundled minimal; about 420 KB with a plain CDN module import | needs a bundling step at generation time | Try later |
| `lottie_light` 5.13 | MIT | 46.5 KB; full build contains `eval(` | strict CSP: light build only | Try later |
| `interpolate-size` | n/a | 0 KB | Chromium only | Enhancement only |
| Locomotive Scroll 5.1.2 | MIT | 10.4 KB, wraps Lenis | duplicate of Lenis | Skip |
| Aceternity UI | Free "personal and commercial"; paid forbids reselling or redistributing source; no OSS licence file found | n/a | generator would embed their source in every site | Skip (ideas only) |
| shadcn/ui blocks | MIT | n/a | React/Radix/Tailwind | Skip at runtime |
| @react-three/fiber 9.8.2 | MIT | needs React `>=19 <19.4` | does not fit plain HTML | Skip |
| Rive | Runtime MIT; **free exports show a Rive splash screen**, paid seat from $9/mo | 505 KB to 1.15 MB, needs `wasm-unsafe-eval` | breaks strict CSP | Skip |
| dotLottie | MIT | 31 KB + 492 KB wasm | needs `wasm-unsafe-eval` | Skip |

Two traps worth keeping: (a) with `script-src 'self'`, `WebAssembly.instantiate` is blocked in Chromium 148, which rules out Rive and dotLottie; (b) a Playwright `fullPage` screenshot renders scroll-driven `.reveal` blocks blank unless the context uses `reducedMotion: 'reduce'` or scrolls through first, so our QA harness must do one of those or it will report empty sections that are not empty.

## 6. Galleries, Reddit and YouTube

Full notes with every URL, date and score: `research/tooling/notes-galleries.md`. Screenshots: `research/tooling/shots/` (hero and scrolled shot per site, 1440x900, headless Chromium; three first captures were preloaders and were retaken after a 9 s wait; spot-checked by viewing, they show the real pages).

**Gallery access.** Open to headless Chromium with a desktop user agent: land-book, Lapa Ninja (go slowly, Cloudflare errors after about 3 quick requests; categories Real Estate 81, 3D Websites 156), Codrops, godly (lands on recent.design), siteinspire, mobbin, onepagelove, saaspo, saaslandingpage, httpster. Dribbble renders text only (low value). Awwwards returns 403 to Playwright but opens through WebFetch. land-book and Lapa Ninja return 403 to WebFetch, so the earlier "not opened" was the fetch tool, not the site. Not yet mined: `lapa.ninja/category/3d-websites`, land-book `/motion`, the siteinspire architecture filter.

**The 10 reference sites** (all new versus `RESEARCH_PREMIUM.md` section 10). Trades, real estate, builders first.

| # | Site | What makes it feel designed | Copy in plain HTML/CSS/JS | Shot |
|---|---|---|---|---|
| 1 | Son Daven, sondaven.com (SOTD + SOTM June 2026, resort under construction) | Sunset render hero, pixel-weave display type, KPI numbers over the sky; scroll cross-dissolves to an aerial render | Two stacked full-bleed images in a sticky container, opacity driven by scroll progress | `01-sondaven-*` |
| 2 | Hubtown, hubtown.co.in (SOTD June 2026) | Living dark-water scene with a glowing cube, HUD frame, left progress rail | Fixed HUD border plus a side rail of section names highlighted with IntersectionObserver. Pinned scroll did not advance headless: hero only is informative | `02-hubtown-*` |
| 3 | Desourdy, constructiondesourdy.com (custom home builder, Quebec) | Edge-to-edge wordmark over rounded video with a PLAY pill; staggered photo grid with project name and number captions. Motion is subtle: static-looking in shots | Wordmark sized `15.5vw`; offset two-column grid with numbered captions. Most directly usable for a contractor | `03-desourdy-*` |
| 4 | 111 West 57th, 111w57.com (SOTD May 2025, tower) | Looping spire video, stacked thin-serif numerals, "Watch the film" link | Muted autoplay loop at 100svh, tall light serif title | `04-111w57-*` |
| 5 | Discovery Builders, discoverybuildersllc.com | Mist landscape hero with serif headline and one italic word; next section has a topographic contour pattern and text whose letters light up on scroll | Scroll-linked text fill (split to spans, opacity by progress) + faint SVG contour background. Strong fit for roofing and builders | `05-discoverybuilders-*` |
| 6 | Base Habitation, basehabitation.com | Full-bleed photoreal render, low-left headline, hero compresses into a calm white section | 100svh image, headline anchored bottom-left, clip/scale-out on scroll: simple and cheap | `06-basehabitation-*` |
| 7 | Apple MacBook Neo, apple.com/uk/macbook-neo | Scroll-bound image sequence (the technique discussed on r/Frontend) | Canvas or video seek tied to scroll, with a no-animation fallback on mobile | `08-macbook-neo-*` |
| 8 | Garcon Studios showroom, garcon-studios.ch/showroom | Pinned dark scene per step with a right-hand step rail and status dot; detects device and swaps to a no-animation mode on mobile | One pinned scene per step + step rail; the mobile swap is the part to copy | `09-garcon-showroom-*` |
| 9 | Metroskop, metroskop.cz (3D Prague metro, r/web_design 56 pts) | Restrained dark UI around a 3D scene: station list, labelled markers, floating toolbar | Idea for a service-area map for contractors. Hero only: the WebGL scroll capture timed out | `10-metroskop-*` |
| 10 | United Carriers, unitedcarriers.com (SOTD, freight) | Dot-grid globe with a glowing rim behind giant sans type, headline fades in as the globe turns | A canvas dot-grid map with radial-gradient rim light behind big type: a service-area map in plain canvas | `11-unitedcarriers-*` |

(File numbers skip 07; the agent removed Huts, whose hero was a flat green block at capture time.)

**Reddit** (archive API only; `old.reddit.com` JSON redirects, pullpush is behind a Cloudflare challenge, Arctic Shift works but throttles). What the 2026 threads say, in order of how much it should change the build:
- **Scrolljacking is the line** (r/web_design 1xyibu0, 2026-11-17, 67 pts): breaking trackpad momentum, find-in-page and anchors is what people hate; animate transform and opacity only; "if an animation makes the user wait, kill it".
- **Real business sites are calm** (r/web_design 1uipon6, 66 pts): award sites tire people; purposeless motion loses sales.
- **Scrollytelling backlash** (r/webdev 1xgwm9o) and a three.js site "very bad performance on iPhone 17 Pro Max" (r/webdev 1xw35sd): cinematic scroll must degrade on phones. This matches the Garcon mobile swap.
- **What trades want** (r/electricians 1q83sck, r/Plumbing 1sv1nrq): clear services, service area, licence and insurance, real photos, instant phone and contact, authentic reviews; "not corporate" won a customer; copy beats design; many plumbers are hostile to site pitches, so sell on quote requests, not looks.
- **Realtors** (r/realtors 1y1tu5q): IDX sites do not generate leads without paid traffic; buyer / seller / neighbourhood pages on a personal brand are enough.
- **Trust leaks** (r/smallbusiness 1ydpgus, 2026-12-05): a "from X" price anchor on cards, no copy-paste template errors (a "7h sunset tour" ruined one), phone/WhatsApp and the start point in the header.
- **Scroll-scrubbed video technique** (r/Frontend 1rkqg9p): bind scroll to video seek or an image sequence, serve a no-animation mode on weak devices.
- Removed or unreadable: r/webdev 1xw0bg8 "cinematic scroll-scrubbed websites for local trades (GSAP + Lenis, one HTML file)" is exactly our niche and is `[removed]`; r/HVAC and r/roofing returned only promo posts.

**YouTube** (usable in plain HTML/CSS/JS): Codegrid, "ScrollTrigger Took My Text and Stretched It Into the Void" (7,875 views, 2025-08, GSAP ScrollTrigger); HankTheTank, "Awwwards Flowing Images in 3D Using GSAP & Scrolltrigger" (1,287 views, 2026-01, CSS 3D transforms, no WebGL) and his GSAP + Lenis scroll trick (2026-02); CSS {de}Coder, "CSS Only Scroll Animations Are AMAZING!" (8,611 views, 2024-02, `animation-timeline`, the lightest). Needs three.js or Framer, so reference only: Codegrid "3D Scroll Animation ... GSAP & Three.js" (81,061 views), Spline's own "3D Scroll Animation for Beginners" (35,545 views). Spline embed guides are thin; performance advice found only as text (under about 50k triangles for background 3D, export MP4/WebP for non-interactive heroes: UNVERIFIED).

**What to take from this pass:** photo-led heroes with one distinctive move beat effect stacks; the best trades/builder references (Desourdy, Discovery, Base Habitation) are calm, photo-first and typographic, not WebGL; every cinematic reference needs a phone fallback; and no tool pass found a trades-specific award-level site, which still leaves that lane open.

## 7. The module wired into sitegen: photo lightbox

**Why this one:** it fills a real gap in the premium layer, it is a progressive enhancement (photos stay in place with no JS), it has no dependencies, it does not touch the visual direction, and a real client's job photos are the product, so opening them large matters more for a realtor or a roofer than another effect. Lowest risk of the candidates.

**Files (committed):** `sitegen/fx/lightbox.js` (3.4 KB raw, 1.4 KB gzip), `sitegen/fx/lightbox.mjs` (`wantsLightbox(m)`, `lightboxCss()`, 0.8 KB gzip), `sitegen/fx/lightbox.test.mjs`. **Hook (not committed, see below):** four lines in `sitegen/sitegen.mjs`.

**Behaviour:** only on sites with real photos (`m.fx && m.photos.length`); sites with drawn stand-ins get nothing. Upgrades `<img>` inside `.work` and `.photos` to a native `<dialog>`: Enter/Space/click opens, Esc closes, Arrow keys and swipe navigate (wraps), backdrop click closes, focus returns to the photo, page scroll locks, caption = alt text, preloads the next photo, reduced-motion = no animation, print = hidden. Photos inside the before/after slider (`.cmp`) and `aria-hidden` areas are never touched.

**Tests (`node --test sitegen/fx/lightbox.test.mjs`, 7 pass, headless Chromium 148, served under the site's own CSP):** ships only with real photos; open/next/prev/wrap/Esc/focus return/backdrop close with no console or CSP errors; phone (390 px) tap + swipe, no horizontal overflow, photo inside the viewport; JS off keeps the photos visible; drawn-only site untouched; reduced motion has no animation; before/after photos never taken over. `node --test sitegen/options.test.mjs` still passes (9/9).

**Bug the test caught:** the first run failed on the before/after layout (the range input sits over the photos, so a click could never reach the image) and on backdrop clicks (the full-screen figure covered the dialog). Both fixed.

**Commit note:** `sitegen/sitegen.mjs` also holds the other job's uncommitted premium-generator edits, so I committed only my new files and the research. The four hook lines are applied in the working tree and written out in `research/tooling/lightbox-hook.md`; they go in with whoever commits `sitegen.mjs`. Until then a fresh checkout has the module files but nothing calls them (safe, inert).

## 8. Try later, and skip

**Try later:** Motion mini (only if CSS cannot do a stagger or spring); `<model-viewer>` for product/vehicle GLBs (the garage job already produces web GLBs); a pre-bundled three.js 3D hero family (lazy, poster first); `lottie_light` for one or two tiny icon animations; Hero Scrub style frame-sequence hero once real Kling clips exist; Chrome DevTools MCP (after Playwright MCP); `scroll-craft` runtime after a mobile test; Spline viewer for the Signature tier once someone opens the editor bridge; the screenshot-gate described in `RESEARCH_PREMIUM.md` section 9 item 5 (now concrete: Playwright + pixelmatch + Impeccable detect + axe).

**Skip:** Aceternity source (redistribution clause), Magic UI Pro (redistribution, $10,000 per instance), Locomotive Scroll, @react-three/fiber, Rive, dotLottie, shadcn/Magic UI/21st-magic MCPs, Figma MCP, reg-suit, lost-pixel (archived), `ui-ux-pro-max-skill`, awesome lists as install sources, Spline as a default hero.

## 9. Open items and the single next step

- Open: someone opens a Spline document with the AI bridge on (then the scene test can run); 21st quota resets, then fetch the five ★ picks; read the Aceternity licence text and the GSAP standard licence once; Lighthouse and a real-device check of the proof page are still open from `RESEARCH_PREMIUM.md`.
- Another job owns `sitegen/fx/css.mjs`, `modules.mjs`, `runtime.js`: item 4 (reduced-motion guard on `@view-transition`) and item 3 (scroll-driven reveals) need an edit there, so I left them as recipes.
- **Single next step:** add `npx impeccable detect` to `playbook/fx-check.mjs` as a failing gate on the built samples, allowlist the decorative `aria-hidden` footer wordmark (it accounts for all nine 1.2:1 contrast hits), then triage the remaining hits: the glow shadows and overused fonts are design choices to decide, not automatic defects.
