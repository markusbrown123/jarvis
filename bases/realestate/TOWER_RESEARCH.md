# Tower explorer: what is left to do, and who can help (research, 2026-12-07)

Research only. Nothing bought, generated, sent, posted or deployed. The only Higgsfield calls were free reads (model list, 3D Jutsu instructions, one cost quote that submits nothing). No source files changed except this one.

## Summary (read this first)

**State today.** The explorer is a working, tested premium page: scroll hero, hover floor card with price, isometric cutaway with room hotspots, room views, level switcher, ft/m, booking and assistant, two themed demos (Calder, Aurelle full-floor), and a Street-View-style walk with arrow keys or WASD between room stills and Kling clips, with a room graph and the real Furman St floor plan pinned. **But every image is a drawn placeholder, no client or real building is on it, nothing is deployed, and there is no real 3D interior** (no free-roam, no collision, no scan path). A procedural 3D tower (`building.mjs`, `building3d.mjs`, vendored Three) was written but is untracked, imported by nothing and has no tests.

**Ranked next moves** (details in section 3):
1. **Render one sellable Miami concept demo** with real AI images (hero, cutaway per plan, room views, view-from-floor stills). About $2 to $10, 1 to 2 days. Needs Markus's yes and a cap.
2. **Furman St (NYC) 3D dollhouse plus first-person walk from the real floor plan.** Free, 3 to 5 days.
3. **Data and filters upgrade** to what buyers see on 432 Park and One UN Park (exposure, elevation, price per sq ft, charges, taxes, delivery date, filters, sun and view by floor). Free, 3 to 4 days.
4. **Finish or drop the procedural 3D tower hero.** Free, 1 to 2 days, but judge it by eye first.
5. **Scan pilot (go or no-go on splats).** $0 to about $50, 1 to 2 days, needs an apartment Markus may scan.

**Best outside help:** CloudAI-X/threejs-skills (MIT, 4.9k stars, targets three r186) for Claude Code; three-mesh-bvh (MIT) for collision; Spark and splat-transform (both MIT) for any splat work; Blender MCP and Higgsfield's free hosted 3D scene tool for modelling; Higgsfield (already connected) for imagery. Free-credit app builders (Lovable, Bolt, v0) do not fit this vanilla-JS kit; use them only for one-off look experiments.

**Honest limits.** (a) **Reddit was unreachable**: the search tool blocks reddit.com, the fetch tool refuses it, curl got a block page, and the Reddit archive (Pullpush) is behind Cloudflare. So there are no Reddit findings below, and none are invented. Section 5 lists search strings for Markus to paste himself. (b) Hacker News, newsletters, GitHub and vendor blogs stood in. (c) YouTube cannot be fetched, so videos are listed from search-result descriptions only; none were watched. (d) A lot of the market numbers come from vendor blogs and are marked.

**Markus's decisions** are the checkbox list in section 6. The biggest: who Signature is for (a building, not one listing), and a yes plus a cap for the demo renders.

---

## 1. Built versus missing

Sources: `bases/sites/EXPLORER.md`, `BRIEF.md` (realestate and sites), `RESEARCH_TOWER_EXPLORER.md` (earlier today), and the code in `bases/sites/kit/public/explorer/`. I re-checked the 3D tower wiring with grep today.

| Area | Built | Missing or weak |
|---|---|---|
| Tower hero | Scroll-scrubbed still image with hover zones per floor, leader line and card with price (`explorer.js`, `explorer.css`) | Still image only; no scroll-scrubbed video, no day to night shift, no real 3D. **`building.mjs` (531 lines) and `building3d.mjs` (833 lines) exist, untracked, referenced by nothing (grep), no `hero.model` in either `property.json`, no tests** |
| Floor and unit | Plates, slots, units, status, price; full-floor mode (Aurelle); isometric cutaway with numbered hotspots from room rectangles; level switcher; ft/m; bedroom filter; deep links | Cutaway is a drawn SVG, not a lit 3D dollhouse you can orbit; filters are beds only |
| Room views | Per-room image, tabs, A/D and arrow keys | Room images are plain perspective boxes today; no real renders anywhere |
| Walk (Street View style) | Arrow keys or WASD between room nodes, on-screen pad, route map, Kling clip playback, plan panel (`P`), room graph with evidence per connection, tower to walk link (`walk/tower.mjs`), Furman St tour (17 photos, real plan) | Stills only: no 360 panoramas, no free-roam, no collision, no swipe, no joystick, "look around" is a parallax drift. Furman St Kling run is on hold (Markus: scan or enough images and confirmed connections first; 3 of the planned 10 clips cross a wall) |
| Data | One `property.json`: types, plates, floors, units, status, price, amenities, theme, copy; assistant facts are written out of it | No exposure, elevation in feet, price per sq ft, balcony area, common charges, taxes, deposit schedule, delivery date, view-by-floor imagery, sun by time of day; no compare; no live availability feed |
| Look | Theme overlay (palette, fonts, shape, case, voice), per-client placeholder style, scroll reveal with no blank gaps, reduced-motion | Only three looks proven (Calder, Aurelle, Marlowe test) |
| Booking and leads | Cal.com link with unit and room in the note, assistant opens already asking about the unit, leads reach JARVIS | `?notes=` prefill not tried against a live Cal.com |
| Quality | 93 kit tests; Chrome check at 1440 and 390 | Not Safari, Firefox, a real phone or a screen reader; no prerender, so search engines see little; **not deployed**; `site-audit` never run |
| Real content | Furman St photos and plan (listing agent's, internal sample only) | No client, no real building, no scan, no AI renders; the page labels itself "concept" or "placeholder" |
| Pricing docs | `PACKAGES.md`, `sites/BRIEF.md` Dec 7: Signature $7,500 + $299/mo | `TIERS.md` still shows the older "$1,000 to $5,000+" and `sites/BRIEF.md` has a second Dec 7 line ("Premium lane by quote from $2,500"). Needs one source of truth (decision in section 6) |

One naming point: a public GitHub repo, `cybrixhub/dubai-real-estate`, is also called "Aurelle" (R3F, GSAP, Lenis, floor selector, first-person walk). Our fictional Aurelle Tower demo shares the name. Rename ours before it is shown to anyone.

## 2. What the market pays for (claims marked)

Reddit could not be read, so "what agents actually pay for" rests on price lists and vendor pages. Treat every figure as indicative.

| Buyer | What they pay for | Figure | Source and status |
|---|---|---|---|
| Single-listing agents | Photographer 3D or 360 tour | Matterport shoot about $149 to $350 on most price lists (a second source says $350 to $1,000 per shoot, over $2,000 for luxury); 360 about $50 to $150 | Price roundups by R2U, Splat Tour, Panoee and others via search summaries. **Vendor-written** |
| Freelance splat work | Photoreal splat property tour | $300 to $1,500 per property | SplatMart blog (**vendor claim**, [page](https://www.splatmart.com/blog/become-a-splatter-for-hire)); another summary says $300 to $800 |
| Studio splat service | Same, premium | $2,250 to $5,000 per property | Splat Tour (**vendor**) |
| Developers and leasing teams | Interactive 3D unit selector and view by floor | R2U from about $2,700 (**vendor**); website about $12,000 and full presale stack $40,000 to $120,000 (Fortes.Vision, **vendor**); view-from-each-unit models $30,000 to $150,000 (ArchiCGI, via earlier note, unverified) | See sources |
| Developers (cheap end) | Interactive stacking plan only | Planpoint $69 to $99 to $159 per project per month on one list; $149 to $299 on another (the two lists conflict) | Planpoint pricing search summary, [viewer pricing page](https://www.planpoint.io/viewer/pricing) |
| Big platforms | Splats inside Zillow | Zillow SkyTour (July 2025) makes a browser 3D flyover from drone footage, i.e. exteriors, on Showcase listings | [Zillow](https://www.zillow.com/news/skytour-is-pushing-the-tech-boundaries-of-real-estate-visualization/), [GeekWire](https://www.geekwire.com/2025/zillow-uses-drone-imagery-for-new-exterior-3d-tour-feature/) |

What this means for Signature ($7,500 + $299/mo):
- **A single agent listing will not pay $7,500** when tours cost $150 to $500. Signature fits a *building*: a developer, leasing team or brokerage with many units. A single listing is the Premium package ($3,500 + $149/mo).
- $299/mo equals the top (unlimited-unit) Planpoint tier on the newer list, so a stacking plan alone is cheap. The case for $7,500 has to be the cinematic scroll, real room views, the walk, the booking and the assistant, which Planpoint does not sell. (Planpoint: out of stealth Oct 2026, [Commercial Observer](https://commercialobserver.com/2026/10/floor-plans-platform-planpoint/).)
- Anchors that make $7,500 look reasonable: R2U from about $2,700 and sites from about $12,000 (both vendor lists), with presale stacks far above.

## 3. The five best next moves, ranked

Time is agent working time (my estimate). Money is out of pocket. Anything paid needs Markus's yes and a stated cap, priced first, logged.

### 1. Render one sellable Miami concept demo with real AI images
- **Why first:** every demo today is drawn placeholders, so nothing can be shown to a developer. The Solenne reel Markus references sells on imagery, and the data, theme, cutaway tool and `slots` prompts already exist.
- **What it needs:** hero (16:9), one cutaway per plan, 3 room views per plan, plus a "view from floor" set (6 height bands × 3 times of day = 18 stills) so the buyer sees the window view. Use the existing `node tools/explorer.mjs slots` prompts and feed the drawn placeholder as the structure reference. Higgsfield MCP is already connected. Label as "concept, AI-generated" (the kit's `disclosure` handles it).
- **Cost:** about 30 to 40 images. From earlier notes `nano_banana_2_1` is 1.5 credits at 1k and 2 at 2k, and earlier notes put a credit near $0.05 (derived, unverified), so about 45 to 80 credits, **$2 to $4, call it $10 with retries**. Quote each batch free first (`higgsfield generate cost`).
- **Time:** 1 to 2 days (the work is consistency and hotspot placement with `?debug`, not the render).
- **Risk:** AI cutaways drift from the plan so hotspots miss; rooms across a plan look like different apartments; an AI building is an impression, so any real client must approve each image and match approved plans.
- **Markus's decision:** yes plus a cap (suggest $10); which look (Miami water and gold like Solenne, or a different palette so it is not a copy); whether this demo also becomes the outreach preview.

### 2. Furman St 3D dollhouse plus first-person walk from the real floor plan
- **Why:** Markus wants a Sims-style 3D layout and a WASD walk for NYC. The Furman St duplex has a real dimensioned plan (three levels, rooms in feet), so walls can be built exactly, with no scan and no spend.
- **Evidence it works:** a 2026 write-up gave Claude a floor plan and Blender MCP, got a furnished walkthrough in about 2 days, with the rule "the plan is the source of truth, flag conflicts" and a screenshot-verify loop ([Sidharth Satapathy](https://www.sidharthsatapathy.com/blog/claude-blender-mcp-floor-plan-to-3d-house/)). Another workflow had Claude extrude walls from the plan in browser code and walk it in first person ([ChatPRD, Felix Rieseberg](https://www.chatprd.ai/how-i-ai/workflows/how-to-create-an-interactive-3d-house-model-from-a-floor-plan-using-ai)). A small open example does WASD plus capsule collision with three-mesh-bvh from a Blender glb ([house-walk](https://github.com/Rydell85/house-walk), no licence, 0 stars: ideas only).
- **What it needs:** extend `walk/tower.mjs` or add a plan-to-mesh step (walls from the room rectangles already in `furman-st.rooms.json`), orbit view with a level switcher, then first-person controls with three-mesh-bvh collision, mouse look and a joystick on phones. Show the real photos as hotspots at the matching rooms so the look is photographic where it exists. Free tools: three-mesh-bvh (MIT, pushed 2026-12-06), vendored Three.
- **Cost:** $0. **Time:** 3 to 5 days.
- **Risk:** untextured boxes look cheap (the earlier research already notes plain-box room views are the weakest layer); the plan's header and total area are cropped; some connections are low confidence, and per Markus we only link rooms that truly connect; the photos and plan belong to the listing's agent and photographer, so this stays an internal sample, never public.
- **Markus's decision:** OK to show the Furman St build internally only; whether a first-person walk beats the node walk for sales (my view: keep both, node walk is the phone default).

### 3. Data and filters upgrade, so it matches what buyers expect
- **Why:** the best NYC data pages show columns the explorer lacks: 432 Park lists interior sq ft, beds, baths, exposure, price, common charges, taxes and elevation in feet ([availability](https://www.432parkavenue.com/availability/)); One UN Park filters by beds, baths, size, price, exposure and view ([page](https://oneunpark.com/availability)). Condo-tech vendors sell the real view by floor, sunlight and finish choice (R2U, **vendor**). Nobody I found combines that with good motion and a walk.
- **What it needs:** new optional fields in `property.json` and `model.mjs` (exposure, elevation ft, price per sq ft computed, balcony sq ft, charges, taxes, deposit, delivery date, view per floor band), `check` rules, filter UI beyond beds, a compare-two-units panel, a sun and time-of-day slider on the room view (sun maths from lat, long, date with the free MIT `suncalc` library, my knowledge), and the hardening list: prerender the Residences table for search, test in Safari and Firefox and on a real phone, run `site-audit`.
- **Cost:** $0. **Time:** 3 to 4 days. **Risk:** low; keep the "nothing about a building is in code" rule and keep availability honest (it is whatever is in the file).
- **Markus's decision:** Miami copy shows delivery date and deposit schedule and NYC shows charges and taxes (earlier research section 5): confirm that split.

### 4. Finish the procedural 3D tower hero, or drop it
- **Why:** it would give every client a different tower for $0 and let the scroll shift dusk to night with lit windows, and the hover bands come from the same camera maths (`heroLayout`).
- **Status:** written but untracked, not imported, untested. Vendored Three is 366 KB + 385 KB minified.
- **What it needs:** wire in when `hero.model` is set, tests, Chrome check at 390 and 1440, a poster fallback for weak devices, lazy load. Skills: CloudAI-X/threejs-skills (loaders, performance, asset-pipeline). Design-quality check by eye against the Solenne frame; the Dubai "Aurelle" repo states a device-tier plan (full, reduced, poster only, about 137 KB gz before 3D) worth copying as an idea.
- **Cost:** $0. **Time:** 1 to 2 days. **Risk:** medium: procedural towers can look like a game prop next to a photoreal AI hero; mobile frame rate; maintenance of a second renderer.
- **Markus's decision:** per client, procedural hero (free, unique, looks CG) or AI-photo hero (move 1, looks photoreal, costs a few dollars). I would keep both options and let the client pick after seeing each.

### 5. Scan pilot: go or no-go on splats and true free-roam
- **Why:** it is the only route to a photoreal walkable interior, and the web side is now cheap: Spark (MIT, 4.0k stars, pushed 2026-12-03) has LOD, a mobile-joystick example and SPZ/SOG loading; PlayCanvas `splat-transform` (MIT) converts and writes voxel and collision data, with `--voxel-external-fill` for interiors; SuperSplat (MIT, 10.8k stars) cleans floaters. Splats have no walls and handle glass poorly, so collision must be generated ([Utsubo guide](https://www.utsubo.com/blog/gaussian-splatting-guide), [PlayCanvas blog](https://blog.playcanvas.com/turning-a-gaussian-splat-into-a-videogame/)). Tutorials show the full chain: render with Spark, make a collision mesh and navmesh, add a first-person controller.
- **What it needs:** Markus (or a hired splatter) scans one apartment he is allowed to scan, 20 to 40 minutes, with Scaniverse (free tier; commercial rights come with Pro $50/mo per RadianceFields) or Polycam. I convert, test size and phone frame rate (budgets: 15 to 30 MB phone, 50 to 100 MB desktop per Utsubo), go or no-go.
- **Cost:** $0 to about $50 (one month of Pro if rights are needed); hiring a splatter is $300 to $800 per property per the search summary (vendor-ish). **Time:** 1 to 2 days after the scan.
- **Risk:** high-rise interiors are glass and white walls, the hardest for scans; file weight on phones; permission to scan other people's units (not researched; US state rules not checked); World Labs, which maintains Spark, is closing Marble on 2027-01-08, so fork Spark before depending on it.
- **Markus's decision:** access to an apartment and who scans; Pro $50 only if a client job needs it.

**Why not Google 3D Tiles for window views:** it can show the real skyline at real elevation with NASA's 3d-tiles-renderer, but Google's billing page says root tileset requests are billable under the Enterprise SKU with a 10,000-per-day cap, while a search summary quotes $6 per 1,000 after 1,000 free (the two disagree), and its terms were not readable. Use AI stills (move 1) first; revisit only with a client.

## 4. Best outside help, by area

| Area | Best help | Why, cost, licence | Status of the claim |
|---|---|---|---|
| Three.js code quality in Claude Code | **CloudAI-X/threejs-skills** (`npx skills add cloudai-x/threejs-skills`) | MIT, 4.9k stars, pushed 2026-10-19, targets three r186 and lists the API changes models get wrong; skills for loaders, interaction (raycasting, controls), performance, asset pipeline (gltf-transform) | GitHub README read directly |
| Three.js docs lookup | Three.js Resources MCP (`claude mcp add --transport http threejsresources https://threejsresources.com/api/mcp`) | Free, read-only, 16 tools including version-checked guides | **Vendor claim** (their own blog) |
| Skills not worth it | `mintdotgg/mint-threejs-skills` (128 stars, built for Mint MCP), `cesartevisual/threejs-skills` (32 stars) | Small, tied to other products | GitHub |
| Modelling in Blender from plans | **Blender MCP** (repo now `ahujasid/mcp-for-blender`, 37.6k stars, GPL-3.0, pushed 2026-12-04): `execute_blender_code` plus viewport screenshot | Use as a tool only; do not bundle the add-on into a product. Two sources disagree on the package name (`blender-mcp` vs `mcp-for-blender`): check the README before running | Repo read; install line from a vendor page |
| Floor-plan to 3D without Blender | Write it directly in Three.js from `rooms.json` (best fit) | Zero dependency, already tested data | My judgement |
| Floor-plan AI tools | Extruda (Pro plan, 14-day trial, exports glb/blend/obj/ifc) | Can give a first draft in minutes | **Vendor claim**; `FloorplanToBlender3d` is GPL-3.0, last push 2024-10: do not copy |
| Free hosted 3D scene | **Higgsfield 3D Jutsu** (already connected): hosted Blender (bpy 5.2) scene, free to build and render, GLB export, catalog assets only, cannot import our own mesh | Good for a free furnished blockout of a unit; AI image or video from a render costs credits; Blender Studio on a rented GPU bills by the second | From the tool's own instructions |
| Props from an image | Higgsfield `generate_3d`: Tripo H3.1 and P2, Meshy 7, Hunyuan3D v3, SAM 3 3D | One free quote: Tripo P2 image to 3D, textured, **34 credits** (about $1.70 at the derived $0.05 per credit). Not needed for a furnished unit unless a signature piece is wanted | Quote read today, nothing submitted |
| Imagery | Higgsfield `generate_image` (`nano_banana_2_1`, `gpt_image_2_6`) | Prices in move 1; quote free first | Earlier notes |
| Collision and walking | `three-mesh-bvh` (MIT, 3.6k stars) | 500 rays against 80,000 polygons at 60 fps per its README | Its README, via earlier note |
| Splat render | **Spark** (MIT) with `splat-transform` (MIT), SuperSplat (MIT), SPZ (MIT) | See move 5; fork Spark | GitHub read |
| Capture | Scaniverse, Polycam, Apple RoomPlan (earlier note), hired splatter | See move 5 | Earlier note plus search |
| 360 skies or panoramas | Blockade Labs Skybox AI: $24 to $60/mo; API from Standard | Could make 360 window views; unproven for interiors | Review sites, **unverified** |
| Splat worlds from photos | World Labs Atlas (opened Nov 16 2026, "Splats to Mesh") | Avoid for client work: a blog title says its terms give World Labs rights over free users' outputs; I did not read the terms. Marble and its API end Jan 8 2027 (plan changes end Dec 8) | Search summaries, **unverified**; [World Labs notice](https://radiancefields.com/world-labs-will-discontinue-marble-on-january-8-2027) |
| UI parts (nav, tabs, cards) | 21st.dev MCP (connected; search is free, installs need `API_KEY_21ST`) | Good for chrome, not for the 3D. One result, "Real Estate 3D Hero" (3 installs), is a floating-villa hero: low trust | Searched today |
| Motion | GSAP + ScrollTrigger (free for commercial use since Apr 2025) | Only for a pinned multi-scene timeline; hand-written scroll maths stays the base | Earlier note |
| Hero experiments | Spline MCP (connected): `3d_run_code`, `3d_publish_export` (code export for three or R3F), `3d_generate_3d_model` (costs credits) | Use for a one-off hero look, not for data-driven floors | Tool list read |
| QA | Playwright (kit already has `tools/explorer-browser-check.mjs`) | Extend to Safari WebKit and Firefox builds | Existing |
| Free-credit app builders | Lovable (5 credits a day, about 30 a month), Bolt (about 300K tokens a day), v0 (7 messages a day, $5 one-time), Google AI Studio (free Gemini API tier), Base44 (25 credits a month) | They generate React or Next apps; the explorer is vanilla JS and JSON with no build step, so output would need porting. Best use: one-off look experiments | Search summaries, change often, **unverified** |

Open-source prior art to read for feature ideas only (none has a licence, so all rights reserved: do not copy code): `tejas298/RealEstate-Demo` (Three and Vite: click a floor, 2D plan or 3D cutaway, walk furnished rooms), `Milos1996/homeme` (R3F, marks dimensions "verified" or "estimated", a good honesty idea), `cybrixhub/dubai-real-estate` (R3F, GSAP, Lenis, device tiers), `therarecompanyin-cmyk/3drs` (floor isolation selector). All have 0 stars and were pushed in the last two months.

## 5. Short lists to use

**Claude Code skills and MCPs, in order of use:** CloudAI-X/threejs-skills; Blender MCP (modelling, tool only); Higgsfield MCP (imagery, hosted 3D scene, free quotes); Playwright (QA); 21st.dev (UI parts); Spline MCP (hero experiments only); Three.js Resources MCP (optional docs).

**Videos (not watched; YouTube pages cannot be fetched, descriptions are from search results):**
- [Learn How to Build a Gaussian Splat Game with World Labs, Three.js & Spark](https://www.youtube.com/watch?v=TiLRhSdGsqY): per the summary covers LOD rendering, collision mesh and navmesh generation and a first-person controller. Best for move 5; the author's X post names three.js + Spark + crashcat + navcat.
- [Turn World Labs splats into a first-person game with Spark and Three.js](https://www.youtube.com/watch?v=d96QVyOjwZs)
- [Spark 2.0: stream 100M+ Gaussian splats in the browser](https://www.youtube.com/watch?v=BpzKZnV0MQc)
- [Floor Plan to 3D House With Claude Code (Free Master Prompt)](https://www.youtube.com/watch?v=DDtnX39n7iM): a 3D house website walked by scrolling. Best for move 2.
- [Turn a floor plan into a 3D house you can walk through with Claude](https://www.youtube.com/watch?v=pKHOq0HiEQU); short: [Claude turned this floor plan into a full home walkthrough](https://www.youtube.com/shorts/R_YvhinGFYk)
- [3D Gaussian Splatting full tutorial: crop, mesh, import, collision (UE5)](https://www.youtube.com/watch?v=fCtOUtUCSmM): Unreal-specific, useful only for the collision idea.

**Written guides:** [Utsubo Gaussian splatting guide](https://www.utsubo.com/blog/gaussian-splatting-guide); [PlayCanvas: splat to videogame](https://blog.playcanvas.com/turning-a-gaussian-splat-into-a-videogame/); [Make a Gaussian splat game with Blender 5.3](https://gamesbyai.win/blog/gaussian-splatting-game-with-blender/) (collision mesh decimated to about 6,000 triangles, a 72 KB glb; Blender 5.3 cannot export splats natively, so the author wrote a PLY exporter); [Three.js with Claude](https://threejsresources.com/blog/three-js-with-claude).

**Subreddits (could not read; open these yourself).** Search strings to paste:
- r/threejs: `real estate`, `apartment walkthrough`, `floor selector`, `first person collision`
- r/proptech: `3D tour`, `agents pay`, `Matterport alternative`, `interactive stacking plan`
- r/realestateinvesting: `virtual tour`, `3D tour worth it`
- r/blender: `floor plan to 3D`, `Blender MCP`
- r/webdev: `scroll animation real estate`, `GSAP ScrollTrigger`
- r/gamedev: `walkthrough collision web`, `splat`
- r/StableDiffusion and r/aivideo: `interior consistency`, `Kling start end frame`, `architecture render`
- Also r/GaussianSplatting (from my own knowledge, not checked) for splat capture and web viewers.

Practitioner threads that could be read: [Show HN: Maps and Splats](https://news.ycombinator.com/item?id=40223510) (87 points, 19 comments, May 2024; splats mixed with mesh tiles, open source). A Blind thread, "what technology or framework to create real estate 3d walkthrough like matterport", appeared in search but returned HTTP 402, so its answers are unread.

## 6. Decisions that are Markus's

- [ ] **Who is Signature for?** (a) A building: developer, leasing team or brokerage. (b) One listing for an agent. My view: (a); agents get Premium ($3,500 + $149/mo), because tour price lists show $150 to $500 per listing.
- [ ] **Price lines to keep.** Signature $7,500 + $299/mo (Dec 7) versus "Premium lane by quote from $2,500" versus the older $1,000 to $5,000+ in `TIERS.md`. Pick one so the docs, closer and public page agree.
- [ ] **Demo render budget (move 1).** Yes with a cap of $____ (suggest $10), after a free quote per batch.
- [ ] **Look of the Miami demo.** Water and gold like the Solenne reel, or a distinct palette so it is not a copy.
- [ ] **Hero route (move 4).** Procedural 3D (free, unique, CG) or AI photo (photoreal, costs a few dollars), or offer both.
- [ ] **Furman St scope (move 2).** Internal sample only; the Kling run stays on hold until the connections are confirmed, as you set.
- [ ] **Scan access (move 5).** Which apartment, who scans, and whether to pay $50 for commercial rights if a client needs it.
- [ ] **Rename the Aurelle Tower demo** to avoid the clash with the Dubai repo of the same name.
- [ ] **Deploy.** Nothing is public; deploy stays Markus's.

## 7. What I could not verify

All of Reddit; YouTube video contents; the Blind thread (402); Matterport's own pricing (earlier note: official page 404); the Planpoint list conflict ($69 to $159 versus $149 to $299); the Google 3D Tiles free quota (two sources disagree) and its terms; World Labs Atlas terms; whether the Blender MCP package is `blender-mcp` or `mcp-for-blender`; whether Scaniverse free exports are commercial-use; any claim sourced only to a vendor blog (R2U, Splat Tour, SplatMart, Fortes, ArchiCGI, Extruda, Three.js Resources, Skybox reviews); the free-credit limits of Lovable, Bolt, v0, Base44 and Spline (search summaries that change often); the look of the procedural 3D tower (not rendered here).

## Sources

[Zillow SkyTour](https://www.zillow.com/news/skytour-is-pushing-the-tech-boundaries-of-real-estate-visualization/) · [GeekWire on SkyTour](https://www.geekwire.com/2025/zillow-uses-drone-imagery-for-new-exterior-3d-tour-feature/) · [SplatMart: splatter for hire](https://www.splatmart.com/blog/become-a-splatter-for-hire) · [Splat Tour cost guide](https://splattour.com/en/virtual-tour-cost) · [R2U 360 tour cost](https://r2u.io/en/blog/360-virtual-tour-cost-real-estate-2026/) · [R2U condo marketing stack](https://r2u.io/en/blog/condo-developer-marketing-technology/) · [Planpoint pricing](https://www.planpoint.io/viewer/pricing) · [Planpoint, Commercial Observer](https://commercialobserver.com/2026/10/floor-plans-platform-planpoint/) · [Floor plan to 3D with Blender MCP](https://www.sidharthsatapathy.com/blog/claude-blender-mcp-floor-plan-to-3d-house/) · [ChatPRD floor-plan workflow](https://www.chatprd.ai/how-i-ai/workflows/how-to-create-an-interactive-3d-house-model-from-a-floor-plan-using-ai) · [Extruda](https://extruda.ai/blog/floor-plan-to-blender) · [Three.js with Claude](https://threejsresources.com/blog/three-js-with-claude) · [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) · [mcp-for-blender](https://github.com/ahujasid/blender-mcp) · [Spark](https://github.com/sparkjsdev/spark) · [splat-transform](https://github.com/playcanvas/splat-transform) · [SuperSplat](https://github.com/playcanvas/supersplat) · [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) · [Utsubo splat guide](https://www.utsubo.com/blog/gaussian-splatting-guide) · [PlayCanvas splat to game](https://blog.playcanvas.com/turning-a-gaussian-splat-into-a-videogame/) · [Blender 5.3 splat game](https://gamesbyai.win/blog/gaussian-splatting-game-with-blender/) · [RadianceFields Nov 2026](https://radiancefields.substack.com/p/gaussian-splatting-in-november-2026) · [World Labs Marble end](https://radiancefields.com/world-labs-will-discontinue-marble-on-january-8-2027) · [World Labs Atlas](https://radiancefields.com/world-labs-opens-atlas-world-model-to-everyone) · [Google 3D Tiles billing](https://developers.google.com/maps/documentation/tile/usage-and-billing) · [Show HN: Maps and Splats](https://news.ycombinator.com/item?id=40223510) · [432 Park availability](https://www.432parkavenue.com/availability/) · [One UN Park availability](https://oneunpark.com/availability) · GitHub repos: tejas298/RealEstate-Demo, Milos1996/homeme, cybrixhub/dubai-real-estate, therarecompanyin-cmyk/3drs, Rydell85/house-walk, grebtsew/FloorplanToBlender3d · Higgsfield MCP (model list, 3D Jutsu instructions, one free cost quote) · Internal: `bases/sites/EXPLORER.md`, `bases/sites/BRIEF.md`, `bases/realestate/BRIEF.md`, `RESEARCH_TOWER_EXPLORER.md`, code in `bases/sites/kit/public/explorer/`
