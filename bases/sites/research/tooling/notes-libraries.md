# Libraries and CSS features: extension of RESEARCH_PREMIUM.md section 2

Date: 2026-12-07. Extends (does not repeat) `/Users/markus/jarvis/bases/sites/RESEARCH_PREMIUM.md` sections 2 and 3 (GSAP, ScrollTrigger, SplitText, Lenis, Spline, Paper shaders, licence traps react-bits/ogl/shadergradient/SplitType stay as written there).

Legend: VERIFIED = fetched or measured today (source/command given). UNVERIFIED = from memory or inferred; do not rely on it.
Gzip numbers = `gzip -9c | wc -c` of the jsDelivr file (CDN `https://cdn.jsdelivr.net/npm/<pkg>@<ver>/<path>`) or of an esbuild `--bundle --minify --format=iife` of a tree-shaken import (stated per row). Files in /tmp/nl (not kept in the repo).

## 0. Ranked verdict (for a static-HTML generator, strict CSP `'self'`, no third-party requests)

| Rank | Item | Verdict | One-line reason |
|---|---|---|---|
| 1 | CSS scroll-driven animations (`animation-timeline: view()`) | ADOPT | Baseline "newly" since 2026-10-27; 0 KB; degrades to visible content (recipe 2). |
| 2 | `@starting-style` + `transition-behavior`, `animation-range` | ADOPT | Supported in all three engines since mid-2024 / with scroll-driven. |
| 3 | View Transitions (same-document + `@view-transition`) | ADOPT as progressive enhancement | Chrome 126, Safari 18.2; Firefox same-doc 144, cross-doc not yet released (162 is beta). |
| 4 | Motion (vanilla, mini build) | TRY LATER | MIT; 3.7 KB (mini animate) / 4.6 KB (scroll+inView); only needed if CSS is not enough. |
| 5 | `<model-viewer>` | TRY LATER (vehicle/product GLB only) | Apache-2.0, 289 KB gz bundled; must override gstatic decoder URLs. |
| 6 | three.js (pre-bundled by us) | TRY LATER | MIT; 134.5 KB gz minimal scene; needs a bundling step at generation time. |
| 7 | Magic UI (free, MIT) | ADOPT AS CSS/IDEA SOURCE, do not ship React | MIT is verified; many effects are pure CSS (marquee etc.) and portable by hand. Skip Pro. |
| 8 | Lottie via `lottie_light` | TRY LATER (tiny icon animations) | 46.5 KB gz, no eval; full build contains `eval(`. |
| 9 | `interpolate-size` / `calc-size` | ADOPT as pure enhancement only | Chromium-only today; falls back to instant open (acceptable). |
| 10 | dotLottie (`dotlottie-web`) | SKIP | 31 KB JS + 492 KB gz wasm, needs `wasm-unsafe-eval`. |
| 11 | Locomotive Scroll v5 | SKIP | It is a Lenis wrapper (dep `lenis@1.3.27`), 10.4 KB gz; use Lenis directly. |
| 12 | Aceternity UI | SKIP (free source may be copied per their page; Pro forbids redistributing source) | Generator would emit their source into every client site. |
| 13 | shadcn/ui blocks | SKIP at runtime | MIT, but React + Radix + Tailwind; ideas only. |
| 14 | @react-three/fiber | SKIP | Needs React `>=19 <19.4` + build. Does not fit plain HTML. |
| 15 | Rive | SKIP | Free-plan exports play a Rive splash screen; wasm 376-993 KB gz; needs `wasm-unsafe-eval`. |

## 1. Per-item detail

### 1.1 Magic UI (magicui.design)
- Licence: **MIT**, "Copyright (c) Magic UI". VERIFIED: `gh api repos/magicuidesign/magicui/contents/LICENSE.md` (full MIT text); README line 42 "Licensed under the MIT license"; repo 24,067 stars, pushed 2026-12-07 (`gh api repos/magicuidesign/magicui`).
- Pro ($199 one-time, 50+ blocks/templates) is a separate, restrictive licence. VERIFIED https://pro.magicui.design/license (WebFetch): may use for "landing pages or other digital products for personal or commercial use in their business"; "may not redistribute, resell, share, or otherwise transfer the Products"; may not compete with Magic UI "including but not limited to selling similar templates"; liquidated damages "$10,000 USD per instance". Verdict: **never put Pro code into generator output** (we sell sites built from templates).
- Free components are React 19 + Tailwind 4 + `motion ^12` (cobe for the globe): VERIFIED from `apps/www/package.json` in the repo. Files in `apps/www/registry/magicui/*.tsx` (e.g. marquee, blur-fade, number-ticker, border-beam, shimmer-button, meteors, ripple, particles, text-reveal, word-rotate, dock, globe, orbiting-circles, animated-gradient-text) VERIFIED present.
- Portability: `marquee.tsx` is only a flex row repeated 4 times plus Tailwind `animate-marquee` (CSS keyframe translate), so it ports to plain CSS in minutes (VERIFIED by reading the file). Components that use `motion` hooks (blur-fade, number-ticker, dock, text-reveal) need a rewrite to CSS scroll-driven animation or small vanilla JS. MIT requires keeping the copyright notice in copies: put a one-line comment `/* Adapted from Magic UI, MIT, (c) Magic UI */` in the shared CSS.
- No build-free runtime: it is a registry of source, not a script. Browser support = whatever CSS we write.
- Verdict: **ADOPT as a pattern/CSS source, not as a dependency.**

### 1.2 Aceternity UI
- Free tier: pricing page says "Access to all 100+ free components" and "Free for personal and commercial projects". VERIFIED https://ui.aceternity.com/pricing (WebFetch summary).
- Paid (All-Access): $169 one year, $199 lifetime, $1,590 Team (10 members). Terms quoted: "Create unlimited end products for yourself or your clients, such as websites, web apps and mobile apps, and you may sell or distribute those end products"; "You cannot resell or redistribute the source files, or use them to make themes, templates or component libraries for sale on a marketplace". VERIFIED same page. Licence page https://ui.aceternity.com/licence (WebFetch): cannot "re-distribute the Item as a stock image or its source files, regardless of modifications"; "cannot create themes, templates, or derivative products to sell on any marketplace". Some items embed separately licensed third-party parts.
- No open-source licence file found on the author's public GitHub (`gh api users/aceternity/repos`: nextjs-boilerplate, saasternity, vibrant-plugin MIT/1 star): so the free component source has no MIT grant, only the website's wording. UNVERIFIED whether that wording is legally enough for a code generator that emits their source into 100s of sites.
- Stack: React, Next.js, Tailwind, Motion (per licence page).
- Verdict: **SKIP.** Our generator is a template system; copying their source into it is the exact grey zone the clause forbids. Look at demos for ideas only and write our own CSS.

### 1.3 shadcn/ui blocks
- Licence **MIT**, "Copyright (c) 2023 shadcn" (VERIFIED `gh api repos/shadcn-ui/ui/contents/LICENSE.md`; 130,158 stars; npm `shadcn@4.24.1` MIT). Blocks are React + Radix + Tailwind source copied via CLI.
- Plain-script fit: none (JSX). Layout/section structure can inspire our section vocabulary only.
- Verdict: **SKIP at runtime; ideas only.**

### 1.4 Motion (motion.dev, formerly Framer Motion)
- npm `motion@15.0.1`, MIT, modified 2026-12-04 (VERIFIED `npm view motion`; repo motiondivision/motion MIT, 36,170 stars). Depends on `framer-motion 15.0.1`.
- Vanilla API: `animate()`, `scroll()`, `inView()`, `stagger()`, `spring` (VERIFIED by esbuild-importing them from `"motion"` today).
- Sizes, measured with esbuild minify + gzip (VERIFIED, /tmp/nl/b):

| Import | gzip |
|---|---|
| `animate` from `motion/mini` (WAAPI only) | **3.7 KB** |
| `scroll, inView` only | **4.6 KB** |
| `animate, scroll, inView` | 34.7 KB |
| `animate, scroll, inView, stagger, spring` | 35.0 KB |
| Prebuilt UMD `dist/motion.js` (everything) | 70.2 KB (205 KB raw) |

- Plain script with no build: only the 70 KB UMD works as a drop-in (`https://cdn.jsdelivr.net/npm/motion@15.0.1/dist/motion.js`, VERIFIED exists). Getting the 4 KB builds needs one esbuild run at generation time (we can pre-bundle once and commit the file; no build step per site).
- Browser support: UNVERIFIED but WAAPI-based, evergreen.
- Verdict: **TRY LATER.** Only worth it if a section needs spring physics or JS-driven stagger that CSS cannot do; for plain reveals recipe 2 is better (0 KB, off main thread).

### 1.5 Locomotive Scroll v5
- npm `locomotive-scroll@5.1.2`, MIT, modified 2026-12-02; depends on `lenis 1.3.27` (VERIFIED `npm view`). Repo 8,903 stars.
- `bundled/locomotive-scroll.min.js` 39,897 B raw / **10,373 B gzip** (VERIFIED), already contains Lenis plus data-attribute parallax/reveal helpers; ES-module `dist/locomotive-scroll.mjs` also exists.
- Works as a plain script (the bundled build). Browser: evergreen, same as Lenis (UNVERIFIED).
- Verdict: **SKIP.** We already list Lenis 1.3.30 (6.3 KB gz). Using Locomotive adds ~4 KB for features CSS now does natively. Note that its Lenis dependency lags (1.3.27 vs 1.3.30).

### 1.6 three.js
- npm `three@0.187.0`, MIT (VERIFIED `npm view`; repo 120,596 stars, pushed today).
- Weight (VERIFIED): `build/three.module.js` 658,900 raw / 129,429 gz BUT it imports `three.core.js` 1,474,799 raw / 290,053 gz, so an untree-shaken ES import is ~420 KB gz. Tree-shaken esbuild bundle of a minimal scene (WebGLRenderer, Scene, PerspectiveCamera, Mesh, BoxGeometry, MeshStandardMaterial, DirectionalLight): **538,541 B raw / 134,555 B gz**. (This corrects the earlier note's "about 135 KB minimal": it holds only with bundling, not with a straight CDN module import.)
- Plain-script fit: ES module only; either an `importmap` for `three` + `three.core` (self-hosted, 420 KB gz) or a one-time esbuild bundle (135 KB gz). WebGL2 baseline support: UNVERIFIED but universal.
- Verdict: **TRY LATER** for a single optional "3D hero" family: lazy load on IntersectionObserver, poster image first, off when `prefers-reduced-motion` or low-end device.

### 1.7 @react-three/fiber
- `@react-three/fiber@9.8.2`, MIT, modified 2026-12-06. Peer deps: `react >=19 <19.4`, `react-dom`, `three >=0.156` (VERIFIED `npm view`). It is a React renderer; it cannot run without React and a bundler.
- Verdict: **SKIP.** Adds React (~45 KB gz, UNVERIFIED) on top of three. For 3D use plain three or `<model-viewer>`.

### 1.8 `<model-viewer>` (Google)
- `@google/model-viewer@4.4.0`, **Apache-2.0** (VERIFIED `npm view` and `gh api repos/google/model-viewer`; 8,379 stars; pushed 2026-12-01). Apache-2.0 requires keeping the licence/NOTICE and stating changes; commercial use fine.
- Weight (VERIFIED): `dist/model-viewer.min.js` 1,069,272 raw / **289,297 gz** (three bundled in); `dist/model-viewer-module.min.js` 475,465 raw / **143,744 gz** (needs `three` peer `^0.183.0`, but latest is 0.187: version mismatch risk).
- Plain script, no build: yes: `<script type="module" src="/js/model-viewer.min.js">` then `<model-viewer src="x.glb" poster="x.webp" camera-controls>`. UMD builds also exist (`model-viewer-umd.min.js`).
- **CSP/third-party trap (VERIFIED by grepping the bundle):** default decoder URLs `https://www.gstatic.com/draco/versioned/decoders/1.5.6/` and `https://www.gstatic.com/basis-universal/versioned/2021-04-15-ba1c3e4/` are baked in, plus a `cdn.jsdelivr.net/npm/three` string. Self-host the decoders and set the location properties (property names `ModelViewerElement.dracoDecoderLocation` / `ktx2TranscoderLocation` per docs: UNVERIFIED today), or ship uncompressed GLB only (no Draco/KTX2), in which case no decoder fetch should occur (UNVERIFIED).
- Verdict: **TRY LATER** for car dealers / product pages with a real GLB; lazy-load on visibility; always give `poster`.

### 1.9 Rive
- Runtime: **MIT** ("The Rive runtimes are open source under the MIT license. You pay no royalties, revenue share, or runtime fees", VERIFIED https://rive.app/pricing; `gh api repos/rive-app/rive-wasm` MIT).
- **Editor trap:** "Free exports play a Rive splash screen. Upgrade to remove it."; cheapest plan without it is Cadet $9/seat/month ("Export .riv files without the splash screen"). VERIFIED https://rive.app/pricing (two WebFetch passes). So client sites need a paid Rive seat or no Rive.
- Weight (VERIFIED, `@rive-app/canvas@2.57.1`): `rive.js` 722,032 raw / 160,208 gz + `rive.wasm` 2,383,297 raw / 993,333 gz = **~1.15 MB gz**. `canvas-lite`: `rive.js` 128,615 gz + `rive.wasm` 376,438 gz = **~505 KB gz** (VERIFIED).
- CSP (VERIFIED in Chromium 148 today): with `script-src 'self'` the call `WebAssembly.instantiate()` is **blocked**; passes only with `script-src 'self' 'wasm-unsafe-eval'`. Default wasm URL points to unpkg/jsDelivr (bundle contains `https://unpkg.com/` and `cdn.jsdelivr.net/npm/`), so self-host and set the wasm URL (API name UNVERIFIED).
- Verdict: **SKIP.**

### 1.10 Lottie
- `lottie-web@5.13.0` MIT, last published 2025-05-21 (VERIFIED `npm view`; repo pushed 2025-09-01, 32,845 stars: slow). Sizes (VERIFIED gzip): `lottie.min.js` 305,704 raw / **76,167 gz**; `lottie_light.min.js` 168,394 raw / **46,511 gz** (SVG renderer, no expressions); `lottie_canvas.min.js` 67,755 gz.
- **CSP:** full `lottie.min.js` contains one `eval(`; `lottie_light` has none (VERIFIED by grep). Use only `lottie_light` under strict CSP.
- dotLottie: `@lottiefiles/dotlottie-web@0.83.2` MIT (VERIFIED): `dist/index.js` 161,008 raw / **31,380 gz** + `dotlottie-player.wasm` 1,225,695 raw / **491,773 gz** (also needs `wasm-unsafe-eval`; bundle references unpkg/jsDelivr for the wasm default). Old `@lottiefiles/dotlottie-player` is 404 on npm (VERIFIED); there is `@lottiefiles/dotlottie-wc@0.12.2` (VERIFIED version/MIT; not measured).
- Asset licence: LottieFiles Simple License allows use "including for commercial purposes", bans compiling files "to replicate or develop a similar or competing service" (VERIFIED https://lottiefiles.com/page/license WebFetch); attribution optional. Individual authors' files on other marketplaces may differ.
- Verdict: `lottie_light` TRY LATER for 1-2 tiny SVG animations (46.5 KB is heavy for what an animated SVG/CSS can often do); dotLottie SKIP.

## 2. CSS features: support as of 2026-12-07

Sources: `@mdn/browser-compat-data@8.1.12` queried via node (`npm i @mdn/browser-compat-data`), plus `https://api.webstatus.dev/v1/features/<id>` (both VERIFIED today). BCD current releases: Chrome 158, Firefox 161, Safari 27.2.

| Feature | Chrome/Edge | Safari | Firefox | webstatus Baseline |
|---|---|---|---|---|
| `animation-timeline: view()/scroll()`, `animation-range`, `scroll-timeline`, `view-timeline`, `ViewTimeline` API | 115 (2023-07-18) | 26 (2025-09-15, also iOS 26) | **159 (2026-10-27)**, Android too | "newly", low date 2026-10-27 |
| `animation-range` named ranges (`entry`, `cover`, ...) | 119 | 26 | 159 | same |
| `@starting-style` | 117 | 17.5 | 129 | newly, 2024-08-06 |
| `transition-behavior: allow-discrete` | 117 | 17.4 | 129 (partial) | n/a |
| `document.startViewTransition()` (same-document) | 111 | 18 | 144 | newly, 2025-10-14 |
| `@view-transition { navigation: auto }` (cross-document) | 126 | 18.2 | **162 per BCD, but 162 is beta (release 2026-12-08)**; webstatus shows no Firefox | limited |
| `view-transition-class` | 125 | 18.2 | 144 | n/a |
| `interpolate-size`, `calc-size()` | 129 | **no** (WebKit "preview", impl url webkit.org/b/295132) | no | limited (Chromium only) |

Implications:
- Scroll-driven animations now reach ~all current browsers, but **users on iOS < 26, Firefox < 159, older Safari still exist**: always wrap in `@supports (animation-timeline: view())` so the unsupported path = content simply visible.
- Cross-document VT: great in Chromium and Safari 18.2+, none on Firefox stable today: pure enhancement.
- `interpolate-size: allow-keywords` (animating `height: auto`) is Chromium-only: details/accordions open instantly elsewhere, which is fine.

### Recipe 1: the single best CSS-only scroll reveal (12 lines, content visible without support)

Tested in Chromium 148 (Chrome for Testing 1223, Playwright) on 2026-12-07 (VERIFIED, /tmp/nl/t/run.mjs). Supported: opacity 0 offscreen, 0.83 mid-entry, 1 in view. Unsupported branch (simulated by replacing the `@supports` test with a bogus function, since no unsupported browser was available): opacity 1, no transform, always. `prefers-reduced-motion: reduce`: opacity 1 always.

```css
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: view()) {
    .reveal {
      animation: reveal linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 60%;
    }
    @keyframes reveal { from { opacity: 0; translate: 0 2rem; } to { opacity: 1; translate: 0 0; } }
  }
}
```

Notes: animate `opacity` + `translate` only (compositor, no layout). Do not put `.reveal` on the hero or anything in the first viewport (LCP, and elements already in view are fine but start partly faded). For staggers inside one block use `animation-range: entry calc(10% * var(--i)) entry calc(60% + 10% * var(--i))` (UNVERIFIED).

**QA trap (VERIFIED today):** a Playwright `fullPage: true` screenshot renders `.reveal` blocks at opacity 0 (pixel at the block was white 255,255,255 instead of red 204,51,51). With `reducedMotion: 'reduce'` in the browser context the same screenshot shows the block (204,51,51). So the proof/QA harness must either emulate `prefers-reduced-motion: reduce` for full-page screenshots or scroll through the page first; otherwise it will "see" blank sections. This is the same class of trap as the existing fullPage and `[class*=badge]` traps in memory.

### Recipe 2: `@starting-style` entry (dialog, mobile menu, banner) (VERIFIED support, snippet not run in a browser: UNVERIFIED)

```css
.menu { transition: opacity .25s, translate .25s, display .25s allow-discrete; }
.menu[hidden]    { opacity: 0; translate: 0 -.5rem; display: none; }
.menu:not([hidden]) { opacity: 1; translate: 0 0; }
@starting-style { .menu:not([hidden]) { opacity: 0; translate: 0 -.5rem; } }
```
Unsupported browsers just switch instantly.

### Recipe 3: cross-document View Transitions (UNVERIFIED in browser; support VERIFIED above)

```css
@view-transition { navigation: auto; }
@media (prefers-reduced-motion: reduce) { @view-transition { navigation: none; } }
::view-transition-old(root), ::view-transition-new(root) { animation-duration: .25s; }
```
Works only for same-origin, multi-page navigations (our static sites are exactly that). Keep the sticky header out of the cross-fade with `header { view-transition-name: site-header; }`. Ignored where unsupported.

### Recipe 4: `interpolate-size` (Chromium-only enhancement; UNVERIFIED in browser)

```css
:root { interpolate-size: allow-keywords; }
details::details-content { block-size: 0; overflow: clip; transition: block-size .3s, content-visibility .3s allow-discrete; }
details[open]::details-content { block-size: auto; }
```
`::details-content` support was not queried today: UNVERIFIED. Safe fallback: instant open.

## 3. Gaps and suggested next checks
- Not measured today: `@lottiefiles/dotlottie-wc`, Motion `inView` in a real page, model-viewer with a Draco GLB offline (does it still call gstatic?), Rive/dotLottie `setWasmUrl` API names.
- Not browser-tested: Recipes 2 to 4 (only recipe 1 was run).
- Re-read https://ui.aceternity.com/licence manually before ever using their source: WebFetch gave a summary, not the raw text, and the free tier's terms were only seen on the pricing page.
- The GSAP licence text (flagged in section 2 of RESEARCH_PREMIUM.md) is still worth reading once; not redone here.
