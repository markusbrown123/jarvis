# Galleries, Reddit, YouTube and screenshot references (checked 2026-12-07)

Method: headless Playwright (Chromium, desktop Chrome UA, 1440x900), curl, WebFetch, WebSearch. Nothing opened on screen.
All 10 sites below are NEW (none from RESEARCH_PREMIUM.md section 10).

## 1. Gallery access (what opened, what blocked)

| Gallery | Playwright headless + desktop UA | WebFetch | Note |
|---|---|---|---|
| land-book.com | OPENS (200, full grid, search + links readable) | 403 | Earlier "not opened" was the fetch tool, not the site |
| lapa.ninja | OPENS (categories: Real Estate 81, 3D Websites 156, Furniture & Interiors 139). Cloudflare 5xx page after ~3 quick requests, so go slow | 403 | /category/real-estate/, /category/3d-websites/ |
| dribbble.com | Search page returns 202 but renders text; lists shots, no useful scrape | empty body | low value, skip |
| tympanus.net/codrops | OPENS (200) | not tried | Codrops 2026-05-28 "Never Ending Story" (GSAP+Lenis, plain HTML/CSS/JS) |
| awwwards.com category pages | 403 in Playwright | OPENS (real-estate page read OK) | Use WebFetch/WebSearch for Awwwards |
| godly.website | OPENS (200, lands on recent.design) | not tried | |
| siteinspire, mobbin, onepagelove, saaspo, saaslandingpage, httpster | all OPEN (200) | not tried | httpster shows 3116 sites, has architect category entries |

Useful gallery finds:
- Awwwards real estate list (WebFetch): Casa Momo SOTD 2026-12-02 (old), ZZDP HM 2026-11-11 (old), STILL / FORM HM 2026-11-01, Pyzhevsky HM 2026-10-31, Stellar Management HM 2026-10-30, NAKAGAWA HM, SANWA KAIHATSU, Vensa One.
- Awwwards via search: Son Daven (SOTD + SOTM June 2026), Hubtown (SOTD June 2026, by Unseen Studio), 111 West 57th (SOTD May 2025), United Carriers (shows "Site of the Day" badge live).
- Lapa Ninja Real Estate list: PDA (old), Huts, Elevate, THE1, 111 West 57th, The Garage, Discovery Builders, Base Habitation, Perch Houses, Landa, Casa Eminente. Furniture list: Desourdy (construction, by Locomotive), Standard Equipment, Metalworks.
- Not yet mined (next pass): lapa.ninja/category/3d-websites (Sutera, Dirt, DADA Projects, Josh Taylor), land-book "motion" tab (https://land-book.com/motion), Siteinspire architecture filter.

## 2. Reddit (via Arctic Shift API; old.reddit .json = 302 redirect/blocked, pullpush = Cloudflare challenge, Arctic Shift works but 422/429 under load, retry with sleeps)

Eight most useful 2026 threads (none duplicate the section 10 list):

1. https://reddit.com/r/web_design/comments/1xyibu0/ (2026-11-17, 67 pts, 48 comments) "Are websites becoming too focused on animation?". Top replies: scroll hijacking is the line (breaks trackpad momentum, find-in-page, anchors); animate only transform/opacity; "if an animation makes the user wait, kill it"; Awwwards sites are showcases for agencies.
2. https://reddit.com/r/web_design/comments/1uipon6/ (2026-06-29, 66 pts, 30 comments) "Award-winning sites, my eyes are exhausted". Real business sites are clean and sparing with motion; purposeless animation loses sales. Keep motion purposeful and calm.
3. https://reddit.com/r/electricians/comments/1q83sck/ (2026-01-09, 9 pts, 19 comments) "Is paying for a website actually worth it?". Electrician owner: what converts is clear services, service area, license/insurance, real photos of work, a way to contact; $500-2000 for 4-5 pages; copy beats design.
4. https://reddit.com/r/Plumbing/comments/1sv1nrq/ (2026-04-25, 0 pts, 8 comments). A customer picked a plumber because his site was not "corporate" and had authentic reviews; others: Google profile may be enough, but visitors bounce if services, areas, reviews, phone are not instant. (Also r/Plumbing 1tfpwp3: many plumbers hostile to site pitches, say it brings tire-kickers; sell on quote requests, not looks.)
5. https://reddit.com/r/Frontend/comments/1rkqg9p/ (2026-03-04, 8 pts, 21 comments) Apple MacBook Neo scroll technique. Answer: bind scroll to video seek / image sequence; one dev serves a no-animation mode on mobile or weak devices. This is our plain-JS movie scroll recipe.
6. https://reddit.com/r/realtors/comments/1y1tu5q/ (2026-11-21, 1 pt, 11 comments) IDX website worth it? Agents say IDX sites do not generate leads without paid traffic; a simple personal-brand site with Buyer / Seller / Neighborhood pages is enough. Realtors value brand + neighborhood pages over search tech.
7. https://reddit.com/r/smallbusiness/comments/1ydpgus/ (2026-12-05, 0 pts, 18 comments) Boat-tour site review. Visitors want a "from EUR X" price anchor on cards; copy-paste template errors (a "7h sunset tour") destroy trust; WhatsApp and departure point in the header are strong trust signals. Applies to our generated copy.
8. https://reddit.com/r/webdev/comments/1xgwm9o/ (2026-10-27, 0 pts, 8 comments) Scrollytelling site backlash: "one of the worst scrolling behaviors", janky on mobile, "no one wants scroll-triggered animation except dev portfolios". Pair with r/webdev 1xw35sd (2026-11-14) Infinity Castle three.js: "very bad performance on iPhone 17 Pro Max". Cinematic scroll must degrade on phones.

Extras read: r/threejs 1wbc64s (2026-09-09) 2017 store rebuilt as 3D scroll site in ~15h: scene = pure function of one scroll value 0..1; commenters call it "soulless", motion too fast/dense. r/web_design 1x0n9fa (2026-10-08, 56 pts) Prague Metro 3D (Metroskop): praised for restrained UI around the 3D. r/Frontend 1sy7y9b (2026-04-28, 56 pts) Josh Comeau on scroll-driven animations. r/webdev 1x0elgz: "for scrubbing use image sequence in custom embed; hand over code and fallback notes".
Removed/unreadable: r/webdev 1xw0bg8 "cinematic scroll-scrubbed websites for local trades (GSAP + Lenis, one HTML file)" (exactly our niche, [removed]); r/HVAC 1uco6j6; r/Frontend 1t38tyh scroll-controlled road construction. r/HVAC and r/roofing returned only promo posts (free website offers, roast threads), no usable demand-side threads.

## 3. YouTube (title / channel / views / date from watch-page metadata)

1. "This 3D Scroll Animation Makes Your Product Page Feel Alive (GSAP & Three.js)" / Codegrid / 81,061 / 2025-06-15 / 19 min. Scroll value drives camera and model. Needs three.js; the scroll-to-timeline idea is plain JS.
2. "Create a 3D Scroll Animation for Beginners - Spline + Framer Tutorial" / Spline / 35,545 / 2025-03-30 / 12 min. Spline scene scrubbed by scroll. Framer-specific; shows what Spline scroll looks like, not directly reusable.
3. "ScrollTrigger Took My Text and Stretched It Into the Void (Scroll Animation)" / Codegrid / 7,875 / 2025-08-17 / 17 min. Plain HTML/CSS/JS + GSAP ScrollTrigger. USABLE.
4. "Awwwards Flowing Images in 3D Using GSAP & Scrolltrigger" / HankTheTank / 1,287 / 2026-01-11 / 20 min. CSS 3D transforms driven by ScrollTrigger, no WebGL. USABLE (also his "Every Developer Needs to Know This Scroll Trick (GSAP + Lenis)", 1,438 views, 2026-02-15).
5. "CSS Only Scroll Animations Are AMAZING!" / CSS {de}Coder / 8,611 / 2024-02-03 / 8 min. animation-timeline: scroll()/view(), zero JS. USABLE and lightest.
Also: "Build a 3D Scroll Website with GSAP + Three.js (Full Project)" / APPROX Coding / 1,578 / 2026-05-06 / 3h20m; Spline embed guides are thin (under 40 views), Spline performance advice only found in text (under ~50k triangles for background 3D, export MP4/WebP for non-interactive heroes).

## 4. The 10 reference sites (shots in research/tooling/shots/NN-name-hero.png and -scroll.png)

Trades / real estate / architecture / builders: 01, 02, 03, 04, 05, 06.

01 Son Daven https://sondaven.com/ (SOTD+SOTM June 2026, real estate / hotel under construction). Hero: finished render with sunset/mist, pixel-weave display font, KPI numbers over the sky; scroll shot swaps to an aerial render full-bleed (photo cross-dissolve). Needs ~8s: the preloader (pixel sheep) shows first, shot taken after it. COPY: full-bleed pinned photo that swaps to the next render on scroll (two stacked images, opacity driven by scroll progress, sticky container).
02 Hubtown https://hubtown.co.in/ (SOTD June 2026, Indian developer). Living dark water scene with a glowing 3D cube, HUD frame, left progress rail (FUTURE/INNOVATION/...). Heavy WebGL; scroll shot did not advance in headless (pinned scene, wheel events ignored), so only hero is informative. COPY: HUD frame border + side progress rail of section names as a fixed overlay with IntersectionObserver highlighting.
03 Desourdy https://www.constructiondesourdy.com/en/ (custom home builder, Quebec, by Locomotive). Edge-to-edge giant wordmark above a rounded video with a PLAY pill; scroll shot shows big-type intro paragraph and staggered photo grid with captions (project name + number). Honest note: static-looking in shots, motion is subtle. COPY: oversized wordmark that fills the viewport width via font-size: 15.5vw, plus offset two-column photo grid with numbered captions. Directly usable for a contractor.
04 111 West 57th https://111w57.com/ (SOTD May 2025, tower). Looping cloud/sunset video of the spire, stacked numerals in a thin serif, "Watch the film" link; scroll shot is serif pull quote under a photo grid. COPY: full-viewport muted autoplay loop + tall serif title; quote typography at 80px weight 300 for luxury feel.
05 Discovery Builders https://discoverybuildersllc.com/ (luxury builder). Hero landscape photo with mist and serif headline with italic accent word; scroll shot shows the photo parallax-sliding up under the headline and the next dark-green section with topographic line pattern and a paragraph whose letters light up as you scroll. COPY: scroll-linked text fill (split text into spans, set opacity by scroll progress) and a faint SVG topographic contour background. Strong fit for roofing/builders.
06 Base Habitation https://basehabitation.com/en/ (modular homes). Full-bleed photoreal render hero (cabin by a lake) with low-left headline; scroll shot: hero compresses and the headline fades into a calm white section. COPY: hero that is 100svh image with a headline anchored bottom-left and a clip/scale-out on scroll; simple and cheap.

Cinematic / living-background technique references:

07 (file 08) Apple MacBook Neo https://www.apple.com/uk/macbook-neo/ (the Reddit-discussed image-sequence scroll). Hero is plain light product on grey; scroll shot shows a horizontally sliding card carousel with progress pill. NOTE: first attempt captured only the grey Apple preloader; this shot is after a 9s wait. COPY: canvas/video seek bound to scroll (see Reddit 1rkqg9p) with a no-animation fallback on mobile.
08 (file 09) Garcon Studios showroom https://garcon-studios.ch/showroom/ (agency demo room, German). Hero is a light grid with a browser mock; scroll shot flips to a dark pinned scene with 3D-tilted screen, big "Handwerk. Kein Baukasten." type, side step rail (Auftakt/Form/Rino/Break/Ausblick) and green status dot. COPY: pinned dark "scene" per step with a right-hand step rail; the page checks viewport/device and swaps to a no-animation mode on mobile.
09 (file 10) Metroskop https://metroskop.cz/ (3D Prague metro, r/web_design 56 pts). Hero shot taken after clicking Start: dark map, glowing coloured lines, left station list, floating toolbar. No scroll shot (WebGL screenshot timed out after interaction). COPY: restrained dark UI around a 3D hero, labelled markers with tiny chips; use as the "map of service area" idea for contractors.
10 (file 11) United Carriers https://unitedcarriers.com/ (SOTD, freight). Hero: dotted globe with orange/blue atmosphere glow, route arcs, giant sans headline; scroll shot shows headline text fading in as the globe rotates. The first screenshot was a black preloader (world map + counter), retaken after 9s. COPY: a canvas dot-grid globe/map with glowing rim (radial-gradient rim light) behind big type; for us a service-area map of dots works in plain canvas.

Dropped after viewing: Huts (huts.com) hero was a flat green block with no photo at capture time.

Honest caveats: scroll shots depend on smooth-scroll libs reacting to wheel events in headless; Hubtown and Son Daven pinned scenes may look different on a real GPU. File numbering: 01-06, 08-11 (07 removed).
