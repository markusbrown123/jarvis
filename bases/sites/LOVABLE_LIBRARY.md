# Lovable template idea library

Studied 2026-12-07. 22 public Lovable website templates, opened live, scrolled, screenshotted and measured, kept as an idea library for future premium client sites (real estate agents and buildings first, then blue-collar trades).

> **RULE, read first: structure and patterns only.** Nothing here is copied from the templates. No code, no copy text, no images. Every recipe below is an original written for our own sites. The screenshots in `references/lovable/` are third-party renders kept as a **private study reference**: never ship them, never use them in a client deliverable, never publish them. Names like "Mara Lindqvist" or "Lintel" are only used to identify which template an observation belongs to.

Everything here is observed from the public previews, with no logins and nothing paid. Measured values (fonts, hex, sizes, contrast) come from computed styles in the live page. Claims taken from the Lovable listing text and **not** seen in the preview are marked *(listing)*.

## How this was captured, and what to know about it

- The `chrome_*` tools were not available in this background session. Substitute used: headless Chromium through Playwright (`~/automaton-premium/qa/node_modules/playwright`), opening each template page, reading the embedded live preview (`*.lovable.app`) and opening it directly. No login was needed anywhere, nothing was blocked, no retries.
- Per template in `references/lovable/<slug>/`: `hero-1440.jpg`, `mid1-1440.jpg`, `mid2-1440.jpg`, `footer-1440.jpg` (viewport shots at 1440x900 after scrolling the page once to trigger reveals), `hero-390.jpg`, `mid-390.jpg` (390x844 phone, 2x), `sheet.jpg` (all six on one sheet, the fast way to review), and `capture.json` (measured sections, fonts, palette, CSS variables, motion signals, image sizes, internal routes).
- Ten templates got a second pass because the home was one screen, thin, or behind a popup (prompt-frame, bellanova, prism, velvet-dark-band, void, solaris, resonance, mirage, velvet-beauty, daily-neighbor). They also have `clean-hero-1440.jpg` (popups dismissed), `hover-1440.jpg` where a hover target existed, `route-*.jpg` (inner pages, up to four) and `sheet2-routes.jpg`. Bellanova and Solaris also have a `routeProbe` entry in `capture.json` recording the 404s.
- Another job tore down a separate set of Lovable templates in `references/teardowns/` (agent, plumbing/HVAC, construction, law, barber, medical and others). This library is the 22 listed here; use both when picking ideas.

### Coverage: 22 of 22 opened and captured

| # | Slug | Category | What the live preview shows |
|---|---|---|---|
| 1 | real-estate-agent-site | services | Full site home, 5,112px |
| 2 | real-estate-website | services | Full site home, 7,463px |
| 3 | prompt-frame-portfolio | portfolio | One-screen home + /work /about /contact |
| 4 | parallax-artist-portfolio | portfolio | Full home, 7,932px |
| 5 | wildhaven-template | services | Full home, 4,552px |
| 6 | obsidian-premium-audio-product-showcase-template | ecommerce | **Slug is stale: the preview is a single ceramic teapot product page ("Soil & Spirit"), not audio.** 6,266px |
| 7 | bellanova-template | services | **Placeholder only: the listing says Italian restaurant, the preview is a one-screen "coming soon" gallery page. /menu /about /contact /story /dish/1 all 404.** |
| 8 | prism-product-launch-landing-page-template | landing-page | One-screen waitlist page |
| 9 | cineverse-film-review-criticism-blog-template | blog | Poster wall home, 5,294px |
| 10 | pet-sitter-booking-platform-template | services | Full home, 5,094px |
| 11 | daily-neighbor-hyperlocal-community-news-platform-template | editorial | News home + /article/1 |
| 12 | tribune-editorial-newspaper-magazine-theme-template | editorial | News home, 3,136px |
| 13 | ember-electronic-music-artist-one-pager-template | music | One-pager, 3,654px |
| 14 | resonance-music-artist-portfolio-template | music | Masonry home + /music /videos /tour /news |
| 15 | velvet-dark-band-music-portfolio-template | music | One-screen home + /music /merch /videos /tour |
| 16 | mirage-band-artist-website-template | music | Home + /tour /merch /music /videos |
| 17 | velvet-beauty-wellness-booking-platform-template | services | Service grid + service detail with booking |
| 18 | raw-goods-shopify-storefront | ecommerce | Full storefront home, 4,009px |
| 19 | coffee-shop-order-page | ecommerce | Full home, 3,056px |
| 20 | maison-artisan-home-lifestyle-store-template | ecommerce | Full home, 7,223px |
| 21 | void-brutalist-shopify-storefront-template | ecommerce | Home behind a region popup + /products /product/* /account |
| 22 | solaris-dj-music-artist-website-template | music | **One-screen pre-save page only. /music /releases /tour /merch /videos /about all 404.** |

Dead ends worth knowing: Void showed a region picker and a cookie banner on first load (the first capture was blocked by them; popups were dismissed in a second pass). Bellanova, Prism and Solaris are single screens, so their "section order" is one section. Only the observed screen is described for them; their listing features are marked *(listing)*.

### Three things this study showed

1. **Almost none of it is library-driven.** Of 22 previews, Lenis was detected on one (Void), a JS animation library is likely on one (the Parallax portfolio, probably Framer Motion), GSAP on none. The motion is plain CSS keyframes, hover transitions, sticky positioning and reveal-on-scroll. One (Lintel) uses CSS scroll-driven animation for hairline drawing. So "premium" here comes from type scale, restraint, photo quality and spacing, not from heavy JS. That matches our kit rule: no libraries, no network.
2. **The premium real-estate ones are two opposite recipes.** Mara: warm, light serif, video hero, big quiet statements. Lintel: ruled hairline grid, mono caps, ticker strip. Both are good; they should never be offered to the same city.
3. **Common failure in the set: small, low-contrast text and reveal-gated content.** Measured: Wild Haven muted text 3.85:1, Prism white on orange 3.0:1, PawStay white on teal 2.0:1, Raw Goods yellow text on cream 1.25:1 (the yellow only works as a fill under dark text, 14.4:1). Several templates hide 20+ elements until a script reveals them (Maison 23, Parallax 18, Resonance 14), so a failed script means blank sections. Our versions fix both (see recipe 2).

---

## Part 1. Template by template

Field order: preview state, section order, hero, grid, type, palette, motion, photos, signature element, weak points, best fit. Hex values are measured. "svh" heroes are full-viewport.

### 1. real-estate-agent-site (services), "Mara Lindqvist, estate agent"  *(258 remixes)*
- **Section order:** fixed nav, video hero, about intro (2-col, photo block), big statement, homes for sale (3-col portrait cards), client story band (tinted, 2-col), contact statement with portrait, footer.
- **Hero:** 100svh looping video on black, light-weight serif name centred in white (100px, tracking -2px) with a letter-spaced "ESTATE AGENT" line, and a single underlined "featured listing" strip pinned bottom-left (label, address, price, arrow). No button. Video scales in from a slight zoom on load (`video-hero-settle`).
- **Grid:** one centred column of statements, 2-col photo/text blocks, 3-col listing grid inside a 1,263px container; generous section padding (about 60px desktop, more between blocks).
- **Type:** Fraunces 300 for headings (100 / 66 / 65px, tracking -0.02em, line height 0.95), DM Sans 400/500 for body (16px) and nav.
- **Palette:** paper `#faf8f4`, ink `#161614` (17.1:1), sand band `#e9dfd1`, linen `#efebe3`, hero black `#000000`.
- **Motion:** video settle on load, scroll reveals (4 hidden-until elements), a parallax-style video block in the about section *(listing)*. Fixed 56px nav. No libraries.
- **Photos:** portrait 3:4 for listings (447x596), 3:4 large (680x907) in story blocks, one big 1555x1361 block; 330x440 portrait in contact.
- **Signature:** the "featured listing" strip riding the bottom of the hero video, a hero that sells one house instead of a button.
- **Weak:** only three nav links and no phone or booking button in the header; no testimonials or numbers; footer links to X / Discord / Reddit are wrong for a local agent; the only CTA is a text link; hero relies on the video staying dark enough behind white text.
- **Best for:** solo real estate agent first; luxury listing agent; interior designer; premium remodeler.

### 2. real-estate-website (services), "Lintel, Hudson Valley"  *(141 remixes)*
- **Section order:** green ticker strip, header (logo, location label, outlined "book a viewing" button), 6-cell ruled nav bar, H1 with full-bleed video band, featured listing split, "new" thumbnail row (4-col), how-we-sell split (sticky copy beside photo), rare-houses card row, green valuation band, valuation form row, recently sold (4-col with SOLD bars), journal (2 posts), contact with hours, full-width photo, green footer.
- **Hero:** left-aligned two-line serif H1 on paper with the right half left empty, then a 1440x840 video band edge to edge. Header block is tall (142px with ticker).
- **Grid:** 12-col with hairline rules everywhere; the nav is a 6-cell bar with vertical dividers; listing cards are outlined boxes with a coloured FOR SALE / SOLD label bar across the top and a sq-ft chip on the photo.
- **Type:** Instrument Serif 400 (96 / 56 / 24px, tracking -0.01em), Courier Prime 12.8px uppercase with 0.08em tracking for nav and labels, Instrument Sans 14px for buttons.
- **Palette:** paper `#f0eee6`, deep green ink `#1f3a2e` (10.6:1), green `#2e6b4e` (5.4:1 on paper), muted `#4a5e54`. One accent only.
- **Motion:** looping text marquee (top strip plus a second strip mid-page, with a pause control), hairlines that draw in via CSS scroll-driven animation (`ruled-measure-draw`), video settle, wipe-in mobile menu, sticky copy columns. Measured about 0.8x parallax on the hero media.
- **Photos:** 3:2 thumbs (327x218), 4:5 portrait (839x1049), full-bleed 1440x840 video band.
- **Signature:** ruled "ledger" layout: ticker plus 6-cell nav bar plus hairline-bounded boxes. It reads as a serious brokerage, not a template.
- **Weak:** header takes about 16% of a 900px viewport; 12.8px mono body is small; whole page is one hue; heavy boxing can feel like a spreadsheet; the empty right half of the hero.
- **Best for:** brokerage or team; architect; high-end remodeler; electrical or other "precision" trades wanting a technical, no-nonsense feel.

### 3. prompt-frame-portfolio (portfolio), "Jordan Studio"
- **Section order:** home is one screen only. Inner pages: /work (project list), /about, /contact. Giant outlined handle marquee as footer on every page.
- **Hero:** 100vh wall of eight 3:4 tiles (4x2) at low brightness with a 128px bold geometric wordmark across the middle and a small bio bottom-left.
- **Grid:** 4-col tile wall on home; list rows (name left, tag chips and year right) on /work; 2-col text/photo on /contact.
- **Type:** Syne 700 display (tracking -0.025em), Inter 400 body, 12px tracked caps for nav.
- **Palette:** `#000000`, `#ffffff`, greys; zero radius everywhere; dark/light toggle *(listing)*.
- **Motion:** fade-in and fade-in-up on page load, slide-in-right, footer marquee, and on /work a fixed 320x427 preview image that follows the hovered row (six fixed preview elements). Auto-hiding header *(listing)*.
- **Photos:** 3:4 portrait tiles (258x344), 320x427 hover previews, one 3:4 hero on /contact.
- **Signature:** hover-reveal image on a text list. It makes a plain list feel curated.
- **Weak:** the bio paragraph overlaps image tiles on the home (legibility); home has no call to action; nav 12px caps at low contrast; one-screen home gives search engines almost nothing.
- **Best for:** photographers, designers, architects; for trades, a "projects" index (landscaping, remodeling, roofing) where rows replace a gallery.

### 4. parallax-artist-portfolio (portfolio), "A.S."  *(837 remixes, the most-copied of the set)*
- **Section order:** fixed header (monogram plus hamburger to fullscreen overlay), hero with drifting blurred images, pinned stage, masonry gallery (25 images), footer. Artwork detail pages with enquiry form *(listing)*.
- **Hero:** light paper, 72px uppercase grotesk heading centred, thin divider, one-line subtitle, outlined pill button, "SCROLL" cue, blurred images floating behind.
- **Grid:** 3-column masonry (342px wide columns, mixed 2:3 and 1.44:1) with staggered offsets; the page is 15,301px on a phone because it collapses to one column.
- **Type:** Host Grotesk 500 uppercase (72px, +0.02em); everything else system sans.
- **Palette:** off-white page, ink `#09090b`/`#121211`; colour comes entirely from the artwork.
- **Motion:** inline `will-change` transforms typical of a JS animation library (probably Framer Motion; not confirmed); a `sticky h-screen` pinned stage; 18 elements hidden until they reveal on scroll.
- **Photos:** portrait-heavy, no captions, no borders.
- **Signature:** images drifting at different speeds so the gallery feels three-dimensional.
- **Weak:** no copy beyond the title; hamburger-only nav; very long on phones; no headings after the H1; a motion library for an effect plain CSS can do.
- **Best for:** photographers and designers; landscaping or remodeling project galleries; real estate "recent sales" wall.

### 5. wildhaven-template (services), "Wild Haven" glamping booking  *(listing says seven pages, admin, auth)*
- **Section order:** fixed blur nav, hero slideshow with segmented progress, featured spots (3 cards), simplicity/benefits band (tinted, video items), booking stepper (tinted), dark footer.
- **Hero:** 100vh full-bleed photo slides (the four videos on the page sit in the benefits band, not the hero), 60px light grotesk two-line heading bottom-left, white pill "Book now" button, four thin segmented progress bars along the bottom that fill as each slide plays.
- **Grid:** centred max-width 1,400px, 3 cards that fan with slight offsets, 2-col booking block (form left, calendar right).
- **Type:** DM Sans only: 300 for display (60px, -0.025em) and body (14px), 11px uppercase tracked for labels and buttons.
- **Palette:** `#fcfcfc` page, `#333333` ink, sage `#a7beb2` (from `hsl(150 15% 70%)`), mint tint `#f0f5f2`, grey band `#f5f5f5`, footer `#333333`.
- **Motion:** nav `blur(16px)`, hero slide progress bars, video on card hover *(listing)*, review carousel *(listing)*. No libraries.
- **Photos:** 16:9 video/photo stage, 3:2 cards (about 330x214).
- **Signature:** the 3-step booking stepper with a month calendar and a "continue" button that stays disabled until the step is valid.
- **Weak:** muted text `#808080` on `#fcfcfc` is 3.85:1 (fails AA for small text); 11px uppercase labels; weight 300 body is thin; plain footer.
- **Best for:** landscaping, outdoor and hospitality; a quote-request stepper for HVAC, plumbing, roofing; beauty appointments.

### 6. obsidian-premium-audio-product-showcase-template (ecommerce), preview is "Soil & Spirit", single teapot product  *(462 remixes)*
- **Section order:** sticky blur header (wordmark, shop, about, cart), giant title over hero product, five alternating story sections (statement plus image), buy-now button, email list, small legal footer.
- **Hero:** 256px Playfair headline (tracking -0.025em) overlapping a product photo that fades into a pure black background through a soft vignette.
- **Grid:** one centred column; each story section is about 1,100-1,245px tall with a bold 28px centred paragraph and an 852x540 image.
- **Type:** Playfair Display 500 (display) with Inter 700 for the centred statements and Inter 14px caps for nav.
- **Palette:** `#000000`, `#ffffff`, copper `#b67135` (5.4:1 on black), greys `#8c8c8c` (6.3:1) and `#b3b3b3`.
- **Motion:** sections fade in on scroll, images transition from blurred to sharp, hover image zoom *(listing)*, sticky info sidebar on product pages *(listing)*.
- **Photos:** one hero product, then single images with soft radial masks.
- **Signature:** the single-product cinematic scroll: one object, one idea per screen, the buy button only at the end.
- **Weak:** large empty black between sections means the buy button is about 5,900px down; 28px bold centred paragraphs are tiring; the blur transition looks muddy mid-way; no price above the fold; legal text very small.
- **Best for:** a single flagship offer: a signature property or "one building" landing page, ceramic-coating and detailing studios, custom home builders. Strong fit for the building-explorer landing before the explorer opens.

### 7. bellanova-template (services), Italian restaurant template; preview is a placeholder  *(409 remixes)*
- **Preview shows:** one screen. Full-bleed dark gallery-room photo with a vignette; centred two-line serif "coming soon" headline (96px Playfair, 400) with a one-line sentence; address block left and contact block right in small tracked caps. No nav, no routes (all probed routes 404).
- **Listing says:** category-filtered menu with dietary labels, dish detail pages, chef bio, contact cards, inquiry form *(listing, not seen)*.
- **Type:** Playfair Display 400 plus system sans.
- **Palette:** black and white over a grey-brown photo.
- **Motion:** none observed.
- **Weak:** side text blocks overlap the artwork at the image edges; tiny low-contrast labels; no call to action; nothing to learn about the actual restaurant layout.
- **Best for:** a pre-opening or "grand opening" holding page for any new business, restaurant first; mood reference only.

### 8. prism-product-launch-landing-page-template (landing-page), waitlist  *(398 remixes)*
- **Preview shows:** one screen. Left column: orange "coming soon" line, bold black headline, paragraph, small grey note, label, email field and orange "Notify me" button. Right panel: laptop plus phone mockup on `#fafafa`, bleeding off the right edge. Stacks on phones with the mockup above.
- **Type:** SF Pro Display/Text system stack; headline 40px bold, tracking -0.03em.
- **Palette:** `#fafafa`, `#111111`, orange `#ed712c` (white on it is 3.0:1, fails AA for 15px text).
- **Motion:** none.
- **Weak:** low-contrast button; mockup cropped at the edge; nothing beyond the form.
- **Best for:** pre-construction or "new location opening" waitlists; email capture for a new development. Low priority for trades.

### 9. cineverse-film-review-criticism-blog-template (blog), film critic wall  *(149 remixes)*
- **Section order:** sticky 92px white header (name, two links, three social icons), edge-to-edge 3-column poster wall, footer with two links. Review pages *(listing)*.
- **Hero:** none. The poster wall is the hero.
- **Grid:** 3 columns of 2:3 posters (479x718) with 2px gaps, columns offset so rows never line up; 2 columns on phone.
- **Type:** Inter only (14px nav, 16px body).
- **Palette:** `#ffffff`, `#1a1a1a`, grey `#737373`.
- **Motion:** hover transition on each poster (cursor-pointer, transition class); skeleton loading *(listing)*.
- **Weak:** no H1 or any heading on the home (bad for search and screen readers); no filters or labels; poster art is third-party.
- **Best for:** a "recent projects" wall for roofing, landscaping, remodeling; a "just sold" wall for an agent; photographers.

### 10. pet-sitter-booking-platform-template (services), "PawStay"  *(151 remixes)*
- **Section order:** fixed header (7 links, outlined Contact, teal "Book now"), photo hero with wavy bottom edge, intro with round avatar, mint trust strip, services (2x2 cards with from-prices), "where they stay" (3 photos on a blush band), testimonials (3 cards, stars), availability week strip, booking CTA band, dark footer.
- **Hero:** photo behind a 96px handwriting-style headline in white, a small eyebrow, and a bone-shaped teal button; a curved SVG wave cuts into the next section.
- **Grid:** centred 1,400px container; 2x2 service cards; 3-up photo and review rows; a 7-day availability strip.
- **Type:** Caveat (hand script) for the hero and quotes, Playfair Display 700 for headings, DM Sans for body. Three families.
- **Palette:** page `#fefcfb`, ink `#2e2e2e`, teal `#83c3bd`, mint `#e9f7f5`, blush `#fcf0ed`, sage `#a5c5a5`, grey band `#f4f2f1`.
- **Motion:** float, sparkle, pulse and wiggle keyframes on decorations (56 inline SVGs), pill button hover. Booking wizard, filterable reviews, FAQ search *(listing)*.
- **Photos:** 4:3 cards (288x224), round avatar (160x160), full-bleed hero.
- **Signature:** the availability strip (a row of dates with open/closed state), which answers "when can you come" without a form.
- **Weak:** white on teal `#83c3bd` is 2.0:1; three type families plus many decorations feel busy; 9 links in the header; white script over a bright photo.
- **Best for:** friendly residential trades (plumbing, HVAC, cleaning, pest), groomers, childcare. Take the availability strip, service cards with "from" prices and the trust strip. Leave the cutesy decorations.

### 11. daily-neighbor-hyperlocal-community-news-platform-template (editorial), "Local News"  *(174 remixes)*
- **Section order:** sticky blur header (logo, neighbourhood selector, search, bell, Subscribe), slim skyline banner, lead story plus sidebar (weather, events, trending), latest stories (2-col), footer. Article pages with reading progress *(listing)*.
- **Hero:** a 60px skyline strip with the neighbourhood name highlighted in the accent, then a big lead-story card with headline over the photo.
- **Grid:** 3-col with a 2fr/1fr split; sidebar cards stacked; story cards with coloured category chips.
- **Type:** Outfit 700/600 for headings (30 / 20 / 16px), Switzer for buttons.
- **Palette:** white neutral, ink near-black, teal `#30b0c7` accent, tinted category chips (orange, purple, green, blue).
- **Motion:** header `blur(12px)`; scroll-spy nav and a reading progress bar *(listing)*.
- **Weak:** dense and busy; not premium; 20px semi-bold card body; weather widget is a gimmick.
- **Best for:** an "area guide" page for a real estate agent (neighbourhood selector, upcoming local events, market snapshot); an alert banner for storm season on roofing and HVAC sites.

### 12. tribune-editorial-newspaper-magazine-theme-template (editorial), "The Tribune"  *(85 remixes)*
- **Section order:** static masthead (date, utility links, centred 48px caps logotype, category nav with search), lead story plus "daily feed" list, two-up stories, featured news row (3-col), newsletter band, 5-col link footer.
- **Grid:** 12-col inside a 1,280px container; lead story image 821x616 with gradient and white headline.
- **Type:** Playfair Display 900/700 for headlines (caps, tracking 0.15em on the logotype), Source Sans 3 for body at 12px.
- **Palette:** `#ffffff`, `#000000`, grey `#737373` (4.7:1). No accent.
- **Motion:** hover zoom on the lead image (inferred from class names, not triggered); search overlay *(listing)*; dark mode *(listing)*.
- **Weak:** 12px body is small and dense; header is static (not sticky) and 189px tall; stock sports/food photos; looks dated, not premium.
- **Best for:** low priority. A journal or market-insights index for an agent; consultants and law.

### 13. ember-electronic-music-artist-one-pager-template (music), "Hot Ashes"  *(69 remixes)*
- **Section order:** 720px photo hero with huge title, two-button split bar ("on tour" / "recordings"), tour list plus recordings list (2-col), bio (2-col text and framed photo), 70vh video band with ghost lettering and play button, releases band, bookings card, black footer.
- **Hero:** 1440x720 photo with a 208px Barlow Condensed 700 uppercase title (-0.025em) overlapping the bottom, an eyebrow above, and a two-tab bar underneath with a coloured left edge on the first tab.
- **Grid:** 2-col lists (date in mono caps, venue, 80x80 thumbs), 2-col bio, one centred card for bookings.
- **Type:** Barlow Condensed 700 uppercase (208 / 24 / 13px), Barlow 12px tracked caps for body.
- **Palette:** `#141110` page, `#ebe6e0` text, muted `#9a8b7e` (5.7:1), brown card `#4f2c17`, near-blacks `#0d0804` and `#0a0704`.
- **Motion:** scroll reveals (5 elements hidden until fired), mix-blend (2), blur (1); audio player and slide-out mobile menu *(listing)*.
- **Weak:** the 208px title collides with faces in the photo; several sections were blank at capture time until their reveal fired; 12px tracked caps body.
- **Best for:** electrical, security, auto, concrete or any trade wanting an edgy dark look; a "Residential / Commercial" switch bar in place of the tour/recordings tabs.

### 14. resonance-music-artist-portfolio-template (music), "Masonry Music Portfolio"
- **Section order:** fixed left rail (logo glyph, vertical nav, social icons, user icon), edge-to-edge masonry of grayscale photos with one large tile; inner pages /music (3-up covers), /videos (stills masonry), /tour (mono date list with ticket pills), /news (centred posts under a big photo), /bio.
- **Grid:** 5-column masonry with a 2x2 feature tile; 2px gaps; 2 columns on phone with a top bar and hamburger.
- **Type:** IBM Plex Mono only: 10px caps tracked 0.15em for nav and meta, 14px/600 for titles.
- **Palette:** `#ffffff`, `#121212`, greys `#434343` / `#666666`; all photography is monochrome.
- **Motion:** 14 elements reveal on scroll; grayscale-to-colour effects *(listing)*; newsletter modal, comments, auth *(listing)*.
- **Weak:** 10px type; icon-only rail; no headline on the home; all-grey kills brand colour.
- **Best for:** before-and-after or project walls for roofing, landscaping and remodeling; photographers.

### 15. velvet-dark-band-music-portfolio-template (music), "Velvet Ruins"  *(236 remixes)*
- **Section order:** home is one screen: fixed header (monogram, five caps links, white pill "Buy tickets"), crowd-photo hero, bottom row of three glass "quick cards". Inner pages /music (3-col covers), /merch (3-col with category badges and prices), /videos (3 thumbs with play and duration), /tour (stacked rows, date block, city, venue, status pill).
- **Hero:** full-bleed smoke-and-crowd photo, 128px bold two-line title with the second line at half opacity and a tiny waveform between, tracked caps tagline.
- **Grid:** 3-up cards everywhere; tour rows are full-width with the status pill right.
- **Type:** system-ui 700 for the title (tracking -0.05em), 12px caps with 0.15em tracking for nav and labels.
- **Palette:** `#000000`, `#ffffff`, status pills in white (tickets), red (sold out), amber (presale).
- **Motion:** header blur; waveform equalizer, grain overlay, sticky two-column detail pages *(listing)*.
- **Signature:** the three quick cards at the bottom of the hero (side label, thumbnail, title, chevron): a hero that is also a menu of the three things a visitor wants.
- **Weak:** system fonts feel default; small 10px card text; the one-screen home has nothing to scroll.
- **Best for:** trades. Quick cards = "Call now / Get a quote / See our work"; status pills = "Emergency slots today / Booking this week / Fully booked". Electrical, auto, security.

### 16. mirage-band-artist-website-template (music), "Desert Highway"  *(135 remixes)*
- **Section order:** fixed header with a pill-shaped centre logo and links on both sides, 100vh stage-photo hero with a mini audio player, "latest additions" 4-col square covers (type label, title, meta line), inner pages /tour /merch /music /videos.
- **Hero:** light 128px headline centred over a concert photo, a small player pill, shuffle / previous / play / next controls and a "now streaming" line.
- **Grid:** 4-col covers on the home, 3-col on inner pages; tour rows with date block and status pills.
- **Type:** system sans (`-apple-system`) at weight 300 for the title, 12px caps tracked 0.2em for nav.
- **Palette:** `#000000`, `#ffffff`, `#a6a6a6` meta (8.6:1); the warm amber photography supplies the colour.
- **Motion:** staggered fade-ins *(listing)*, glass surfaces *(listing)*; the player is decorative.
- **Signature:** the player controls in the hero. Easy to repurpose.
- **Weak:** system fonts; light 300 headline over a busy photo; 10-12px meta.
- **Best for:** real estate walkthroughs. A hero "player" (play, previous room, next room) is a natural frame for Markus's room-to-room clips. Also bars, venues, restaurants.

### 17. velvet-beauty-wellness-booking-platform-template (services), "MyPlace"  *(357 remixes)*
- **Section order:** sticky header (logo, services menu, search, cart, account), category pills with count and sort, 4-col service grid, saturated blue footer. Service page: date strip (Mon-Sat), time slots, details panel.
- **Grid:** 4-col cards (3:4 photo, name, "from" price); 3-col at laptop width.
- **Type:** Inter 600/500 (36 / 24 / 14px).
- **Palette:** page `#f6f7f9`, ink `#181b20`, blue `#2478ff` (white on it is 4.0:1), border `#e5e7eb`.
- **Motion:** none beyond hover; real-time availability, multi-service cart, reschedule *(listing)*.
- **Weak:** looks like a generic marketplace, not a premium salon; no brand story, no team, no hero; saturated blue footer.
- **Best for:** function reference only (date strip, slot picker, service detail). Do not borrow the look for beauty clients.

### 18. raw-goods-shopify-storefront (ecommerce), "Raw Goods"  *(274 remixes)*
- **Section order:** tall header (giant caps title left, small caption right, thick rule), nav row with search and cart, black ticker bar, collection filter chips, 6-col product masonry, featured-set index with big black-and-white photo, best-seller feature, collections (8 numbered cells), 4-col trust row, customer quotes (4 cards), numbered FAQ (2-col), giant black wordmark band, newsletter row, footer.
- **Hero:** the 112px Anton title is the hero; products start under about 390px.
- **Grid:** 12-col with hairlines and thick rules; masonry columns with 2px gaps; ghost numerals 01-08 behind collection cells.
- **Type:** Anton 400 uppercase (112 / 48px, tracking -0.03em), Inter 12px/500 tracked caps for nav and captions.
- **Palette:** paper `#f8f6f2`, ink `#0d0d0d`, yellow `#ffdd00` (a fill with dark text is 14.4:1; as text on paper it is 1.25:1), red `#ef4444` (small accents).
- **Motion:** CSS marquee on the ticker bar, hover states on product tiles, 8 reveal elements; Shopify checkout, search modal *(listing)*.
- **Signature:** the 4-col trust row and the numbered FAQ, both plain, both effective; the huge wordmark band above the footer.
- **Weak:** extremely dense; 11px captions; a heading wrap glitch ("BRUTALISTLIVING ROOM"); yellow is unusable as text.
- **Best for:** blue-collar trades. Roofing, electrical, concrete, paving, HVAC. Heavy type, a yellow or orange fill colour, trust row, numbered FAQ.

### 19. coffee-shop-order-page (ecommerce), "Groundwork Coffee"  *(434 remixes)*
- **Section order:** sticky dark header (three links, wordmark, cart), photo bands interleaved with big marquee words, horizontally scrolling menu cards, regulars' quotes (3 cards), footer with newsletter.
- **Hero:** a 380px photo band (coffee close-up) followed by a 100px marquee of single words; there is no conventional hero headline (the H1 is 16px).
- **Grid:** full-bleed bands at 3.6:1 and 7.2:1, a draggable row of 320px square product cards with name, price and a pale-blue "Order now" pill, 3-up quote cards.
- **Type:** Fredoka (rounded) 400-600 (h2 32px, -0.04em) with Lato; marquee words are bold caps.
- **Palette:** dark brown `oklch(0.264 0.017 30)`, card brown `oklch(0.321 0.019 39)`, cream `oklch(0.971 0.01 82)`, pale-blue button.
- **Motion:** CSS marquee bands, grab-cursor drag scroller, sticky header colour transition. Cart and pickup scheduling *(listing)*.
- **Weak:** heroless; scroller gives no arrows so items hide off-screen; rounded type reads casual; the photo-band crop is extreme.
- **Best for:** restaurants, cafes, bakeries; for loud-tone trades (plumbing, HVAC) the marquee words between photo bands are a cheap way to add energy.

### 20. maison-artisan-home-lifestyle-store-template (ecommerce), "Maison"
- **Section order:** sticky blur header (serif wordmark, collections menu, shop all, about, wishlist, bag), 100svh photo hero with slow zoom, featured collection split (image left, text right), latest products (4-col, linen band), collections (asymmetric 12-col, 2,505px tall), manifesto text band, social strip (6 squares), dark footer with email field.
- **Hero:** full-bleed interior photo (1535x1152) with a ken-burns zoom, bottom-left tiny caps eyebrow, a 128px light serif headline with the second line in italic, one sentence, one terracotta button, scroll cue.
- **Grid:** 4:5 product cards that swap to a second image on hover *(listing)*; 4-col, asymmetric collection blocks, 6-col square strip.
- **Type:** Cormorant Garamond 500 (128 / 60 / 20px, tracking -0.025em), Inter 11-12px 500/600 caps with 0.15-0.3em tracking.
- **Palette:** ivory `#faf8f5`, espresso `#2a2622`, linen `#f2eee9`, terracotta `#a65e3f` (4.6:1), muted `#7c736a` (4.4:1, just under AA), grey `#e8e6e3`.
- **Motion:** ken-burns, stagger-fade-in, slow-reveal, float, marquee keyframes; 23 elements reveal on scroll; header blur(12px); persistent cart and wishlist *(listing)*.
- **Weak:** 23 reveal-gated elements risk blank sections if the script fails; the 11px eyebrow; the collections section is very long; muted text just misses AA.
- **Best for:** the best non-video premium hero in the set. Luxury real estate, staging, interior design, beauty and spa, premium remodelers, landscape design.

### 21. void-brutalist-shopify-storefront-template (ecommerce), "void"  *(771 remixes)*
- **Section order:** fixed header (menu, wordmark, search, account, cart), region and currency popup plus cookie banner on first paint, hero product carousel, then /products (4-col grid with NEW badges and filter drawer), /product/:slug (three-column sticky layout), /account.
- **Hero:** a horizontal carousel of product cutouts on near-white (centre 384x512, flanks 192x256) with the name and price under it and a black "shop all" button; draggable.
- **Grid:** product page is three columns: sticky info and accordion on the left (details, sizing, shop the look, delivery), a large image stack in the middle, a sticky purchase column on the right (colour swatch, size select, add-to-bag).
- **Type:** Roboto Mono only, 12px uppercase.
- **Palette:** `#ffffff`, `#141414`, greys; black buttons; zero radius.
- **Motion:** Lenis smooth scroll (the only library hit besides Framer), slide-in/out drawers, fades, header blur(4px); image lightbox, live search *(listing)*.
- **Signature:** the three-column sticky product layout.
- **Weak:** the region popup plus cookie banner cover the hero on first paint (conversion friction); tiny monospace; grey products on a grey stage have little impact.
- **Best for:** unit or listing detail pages for the building explorer (specs left, media centre, enquire sticky right); product-line trades.

### 22. solaris-dj-music-artist-website-template (music), "Maren Vael Vol 2" pre-save  *(129 remixes)*
- **Preview shows:** one screen. Full-bleed photo (three men in cream suits on a couch), a glass pill header (three streaming links at low opacity left, name centred, white "Pre-Save" pill right), a tracked "coming soon" tag at the top, a 96px Outfit 900 uppercase title near the bottom, an underlined email field with a "subscribe" button and a tiny caption. All inner routes 404.
- **Type:** Outfit 900 uppercase (tracking -0.05em), Space Grotesk 12-14px.
- **Palette:** near-black `#0d1110`, cream `#faf7eb`, sage grey `#818e7b` (5.5:1), tint `#f0ecdb`.
- **Motion:** none observed; release pages, tour, merch, video gallery *(listing)*.
- **Weak:** single screen; header links tiny and faint; caption tiny.
- **Best for:** teaser or grand-opening page for a new development, a new location or a new trade business.

---

## Part 2. Patterns worth borrowing

### Ranking
Ranked by client impact times fit for our client types (real estate first, then trades) times reliability. All recipes are original, plain HTML, CSS and a little JS, no network, and none hides content unless a script has proven it will run. Tools named per recipe: **CSS**, **IntersectionObserver (IO)**, **CSS scroll-driven animation** (`animation-timeline`), **GSAP + ScrollTrigger** (free; use only on hand-built or Signature pages), **Lenis** (free, MIT; same limit).

| Rank | Pattern | Seen in | Tool |
|---|---|---|---|
| 1 | Reveal-safe scroll reveal | Maison, Parallax, Mara, Resonance | IO |
| 2 | Video hero with settle plus featured strip | Mara, Lintel | CSS |
| 3 | Quote or booking stepper | Wild Haven, MyPlace, PawStay | CSS + tiny JS |
| 4 | Big light-serif statement type | Mara, Lintel, Maison | CSS |
| 5 | Marquee ticker with pause | Lintel, Coffee, Raw Goods, Prompt Frame | CSS |
| 6 | Sticky split section | Lintel, Void | CSS |
| 7 | Ruled editorial grid and 6-cell nav | Lintel | CSS |
| 8 | Trust row plus numbered FAQ | Raw Goods | CSS |
| 9 | Portrait listing cards grouped by area, with SOLD strip | Mara, Lintel | CSS |
| 10 | Condensing blur header | Wild Haven, Maison, Local News | IO + CSS |
| 11 | Tinted section rhythm | Wild Haven, Mara | CSS |
| 12 | Edge-to-edge masonry wall | Cineverse, Resonance, Parallax | CSS |
| 13 | Hover-reveal image list | Prompt Frame | CSS + tiny JS |
| 14 | Scroll-driven parallax (CSS first, GSAP and Lenis optional) | Lintel, Parallax | CSS / GSAP / Lenis |
| 15 | Hero slideshow with segmented progress | Wild Haven | CSS + tiny JS |

Shared tokens used by every recipe (swap per client; the sitegen `look.mjs` palettes already do this):

```css
:root{--ink:#14110f;--paper:#f7f4ee;--rule:#14110f33;--accent:#1f5d46;--hdr:64px;
  --ease:cubic-bezier(.2,.7,.2,1);--serif:Georgia,"Times New Roman",serif;--mono:ui-monospace,Menlo,Consolas,monospace}
```

### 1. Reveal-safe scroll reveal
**Why:** the best template detail and the most common failure. Content must be visible with no script, with reduced motion, and if the observer never fires. Sitegen already ships the same idea as `data-rv` in `fx/runtime.js` (up, left, mask, scale); this recipe is the spec for hand-built pages and the test the sitegen version must keep passing.
```html
<script>/* in <head>, before first paint */
(function(){var d=document.documentElement;
 if(!('IntersectionObserver'in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 d.classList.add('rv-on');var alive=false;
 addEventListener('DOMContentLoaded',function(){
  var els=[].slice.call(document.querySelectorAll('[data-rv]'));
  var io=new IntersectionObserver(function(es){alive=true;es.forEach(function(e){
    if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},
    {rootMargin:'0px 0px -8% 0px',threshold:.08});
  els.forEach(function(el,i){el.style.setProperty('--d',(i%4)*70+'ms');io.observe(el)});
  setTimeout(function(){if(!alive)els.forEach(function(el){el.classList.add('in')})},1500)})})();
</script>
```
```css
.rv-on [data-rv]{opacity:0;transform:translateY(18px);
  transition:opacity .7s var(--ease) var(--d,0ms),transform .7s var(--ease) var(--d,0ms)}
.rv-on [data-rv].in{opacity:1;transform:none}
@media print{[data-rv]{opacity:1!important;transform:none!important}}
```
**Fallback:** the hidden state only exists under `html.rv-on`, which the script adds only if it can run. If the observer is missing, motion is reduced, or no observer callback arrives within 1.5 seconds, everything shows. A tool that screenshots a full page also sees everything after the first callback pass.
**Fits:** every site. Put `data-rv` on blocks, never on the hero headline or the phone number.

### 2. Video hero with settle plus featured strip
**Why:** Mara's hero sells one house with a quiet strip instead of a button. For us the video can be a Higgsfield walkthrough clip, a drone clip for roofing, or a shop-floor clip.
```html
<section class="hero">
  <video class="hero__v" autoplay muted loop playsinline preload="metadata" poster="/img/hero.jpg">
    <source src="/video/hero.mp4" type="video/mp4"></video>
  <div class="hero__in"><p class="eyebrow">Estate agent · Harbourside</p><h1>Name of the Agent</h1></div>
  <a class="hero__feat" href="#featured"><span>Featured</span><b>14 Example Street</b><i>£000,000</i><em aria-hidden="true">→</em></a>
</section>
```
```css
.hero{position:relative;min-height:100svh;display:grid;place-items:center;color:#fff;overflow:hidden;
  background:#111 url(/img/hero.jpg) center/cover}
.hero__v{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:settle 2.4s var(--ease) both}
.hero::after{content:"";position:absolute;inset:0;
  background:linear-gradient(to top,rgb(0 0 0/.6),rgb(0 0 0/.15) 45%,rgb(0 0 0/.35))}
.hero__in,.hero__feat{position:relative;z-index:1}
.hero__feat{position:absolute;left:clamp(1rem,3vw,2rem);bottom:1.5rem;display:flex;gap:1rem;align-items:baseline;
  padding-bottom:.5rem;border-bottom:1px solid #fff9;color:#fff;text-decoration:none}
@keyframes settle{from{transform:scale(1.07)}to{transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.hero__v{animation:none}}
```
```js
const v=document.querySelector('.hero__v');
if(v&&(matchMedia('(prefers-reduced-motion: reduce)').matches||navigator.connection?.saveData)){v.removeAttribute('autoplay');v.pause()}
```
**Fallback:** the section background is the poster photo, so if the video is blocked, slow or paused you see a full-bleed photo with the same overlay. The gradient keeps white text above 4.5:1 on bright footage. Keep the clip under about 6 MB and give the phone a smaller file with a `media` attribute on a second `<source>`.
**Fits:** real estate agent, luxury listing, roofing and landscaping (drone), restaurants.

### 3. Quote or booking stepper
**Why:** Wild Haven's three-step bar converts a long form into three small decisions. Works for "get a quote" (HVAC, roofing, plumbing) and "book a viewing".
```html
<form class="quote" data-steps action="/api/quote" method="post">
  <ol class="quote__bar" aria-hidden="true"><li class="on"></li><li></li><li></li></ol>
  <fieldset data-step><legend>1. What do you need?</legend><!-- radios --></fieldset>
  <fieldset data-step><legend>2. Where and when?</legend><!-- address, date --></fieldset>
  <fieldset data-step><legend>3. How do we reach you?</legend><!-- name, phone --><button>Send request</button></fieldset>
  <div class="quote__nav"><button type="button" data-prev>Back</button><button type="button" data-next>Continue</button></div>
</form>
```
```css
.quote [hidden]{display:none!important}   /* author display rules beat [hidden], so force it */
.quote__nav{display:none}.quote.is-steps .quote__nav{display:flex;justify-content:space-between}
.quote__bar{display:flex;gap:.4rem;list-style:none;padding:0;margin:0 0 1.5rem}
.quote__bar li{flex:1;height:3px;background:var(--rule)}.quote__bar li.on{background:var(--accent)}
```
```js
document.querySelectorAll('form[data-steps]').forEach(f=>{
 const steps=[...f.querySelectorAll('[data-step]')],dots=[...f.querySelectorAll('.quote__bar li')];let i=0;
 const prev=f.querySelector('[data-prev]'),next=f.querySelector('[data-next]');f.classList.add('is-steps');
 const show=n=>{i=n;steps.forEach((s,k)=>s.hidden=k!==n);dots.forEach((d,k)=>d.classList.toggle('on',k<=n));
  prev.hidden=n===0;next.hidden=n===steps.length-1;steps[n].querySelector('input,select,textarea')?.focus({preventScroll:true})};
 next.onclick=()=>{const bad=steps[i].querySelector(':invalid');if(bad){bad.reportValidity();return}show(i+1)};
 prev.onclick=()=>show(i-1);show(0)});
```
**Fallback:** with no script every fieldset is visible and the form is an ordinary single-page form that posts normally. The script only adds the stepping. Native validation drives the "continue" gate. Test that the last step's submit button is reachable on a phone.
**Fits:** HVAC, roofing, plumbing, electrical (emergency vs scheduled), beauty, agent valuation requests.

### 4. Big light-serif statement type
**Why:** Mara and Lintel earn "premium" with scale, not decoration: one huge light serif line, tight tracking, one paragraph at 60-65px that states a claim in the first person.
```css
.display{font:300 clamp(3rem,8.2vw,6.25rem)/.95 var(--serif);letter-spacing:-.02em;text-wrap:balance;max-width:14ch}
.statement{font:300 clamp(1.75rem,4.4vw,4rem)/1.04 var(--serif);letter-spacing:-.015em;text-wrap:pretty;max-width:24ch}
.eyebrow{font:500 .75rem/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;opacity:.72}
```
**Fallback:** `clamp()` keeps it readable from phone to 4K; the font stack ends in a system serif so a failed font load keeps the layout. Self-host the font file (sitegen already ships `fx/fonts`), preload only the display weight, `font-display:swap`. Do not set body text in a 300 weight below 18px.
**Fits:** real estate (all), architects, remodelers, landscape design, beauty.

### 5. Marquee ticker with pause
**Why:** Lintel's top strip carries hours, "new this week" and "free valuations" without taking vertical space; Coffee and Raw Goods use big words to break up photos. For trades: "24/7 emergency · Free quotes · Licensed and insured".
```html
<div class="mq" data-marquee role="group" aria-label="Open 24/7 · Free quotes · Licensed and insured">
  <div class="mq__track">
    <p class="mq__g">Open 24/7 · Free quotes · Licensed and insured ·</p>
    <p class="mq__g" aria-hidden="true">Open 24/7 · Free quotes · Licensed and insured ·</p>
  </div>
  <button class="mq__pause" type="button" aria-pressed="false">Pause</button>
</div>
```
```css
.mq{position:relative;overflow:hidden;background:var(--accent);color:var(--paper);font:500 .75rem/1 var(--mono);letter-spacing:.1em;text-transform:uppercase}
.mq__track{display:flex;width:max-content;animation:mq 30s linear infinite}
.mq__g{margin:0;padding:.7rem 2rem .7rem 0;white-space:nowrap}
.mq[data-paused] .mq__track{animation-play-state:paused}
.mq__pause{position:absolute;right:.5rem;top:50%;transform:translateY(-50%);font:inherit;background:var(--accent);color:inherit;border:1px solid currentColor;padding:.25rem .5rem}
@keyframes mq{to{transform:translateX(-50%)}}
@media (prefers-reduced-motion:reduce){.mq__track{animation:none;width:auto}.mq__g[aria-hidden]{display:none}.mq__g{white-space:normal}.mq__pause{display:none}}
```
```js
document.querySelectorAll('[data-marquee]').forEach(m=>m.querySelector('.mq__pause').onclick=e=>{
 const p=m.toggleAttribute('data-paused');e.currentTarget.setAttribute('aria-pressed',p);e.currentTarget.textContent=p?'Play':'Pause'});
```
**Fallback:** reduced motion shows one static wrapped line; without CSS animation support the strip is simply static text. The pause button meets the "moving content over 5 seconds can be paused" rule. Sitegen's runtime already has `[data-pause]` for its marquee.
**Fits:** HVAC and plumbing emergency strip, agent "open Saturdays", any "new this week".

### 6. Sticky split section
**Why:** Lintel's "how we sell" and Void's product page keep the claim in view while photos scroll past. Reads as editorial and costs only CSS.
```css
.split{display:grid;grid-template-columns:5fr 7fr}
.split__copy{position:sticky;top:var(--hdr);align-self:start;min-height:calc(100svh - var(--hdr));padding:clamp(1.5rem,4vw,3rem)}
.split__media img{display:block;width:100%}
@media (max-width:800px){.split{grid-template-columns:1fr}.split__copy{position:static;min-height:0}}
```
**Fallback:** if sticky is unsupported or any ancestor has `overflow:hidden` (the classic breaker, so check ancestors), the copy just sits at the top of its column. Always stack on phones. For a stepped version (image changes per step) use the sitegen `data-story` module.
**Fits:** "how it works", "our process", building explorer unit pages (specs left, media centre).

### 7. Ruled editorial grid and 6-cell nav
**Why:** Lintel's ledger look: hairline rules, mono caps, bordered cells. It signals precision, good for electrical, architects, brokerage. Use it for at most one site per market.
```css
.ruled{border-top:1px solid var(--ink)}.ruled>*{border-bottom:1px solid var(--ink)}
.ruled-nav{display:grid;grid-template-columns:repeat(6,1fr)}
.ruled-nav a{padding:.8rem 1.5rem;border-left:1px solid var(--ink);color:inherit;text-decoration:none;
  font:500 .75rem/1 var(--mono);letter-spacing:.08em;text-transform:uppercase}
.ruled-nav a:first-child{border-left:0}.ruled-nav a:hover{background:var(--ink);color:var(--paper)}
@media (max-width:700px){.ruled-nav{grid-template-columns:repeat(2,1fr)}}
```
**Fallback:** pure CSS; a single-column list on phones. Draw hairlines in with the CSS scroll-driven animation from recipe 14 as an enhancement only. Keep a visible 2px focus outline on cells. Body text stays 16px (Lintel's 12.8px mono body is too small).
**Fits:** brokerage, architect, electrical, engineering-style trades.

### 8. Trust row plus numbered FAQ
**Why:** Raw Goods' plainest sections are its most useful. A four-cell trust row and a numbered, accordion FAQ answer a homeowner's doubts and feed search.
```html
<ul class="trust"><li><b>Licensed and insured</b><span>State licence number shown</span></li><!-- x4 --></ul>
<section class="faq"><h2>Questions</h2>
  <details name="faq"><summary>How fast can you come out?</summary><p>…</p></details><!-- x6 --></section>
```
```css
.trust{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));list-style:none;margin:0;padding:0;border:1px solid var(--rule)}
.trust li{padding:1.25rem 1.5rem;border-left:1px solid var(--rule)}.trust li:first-child{border-left:0}
.faq{counter-reset:q}.faq summary{counter-increment:q;display:flex;gap:1rem;padding:1rem 0;cursor:pointer;list-style:none;border-bottom:1px solid var(--rule)}
.faq summary::-webkit-details-marker{display:none}
.faq summary::before{content:counter(q,decimal-leading-zero);font:500 .75rem var(--mono);opacity:.6}
```
**Fallback:** `<details>` needs no script. The `name` attribute makes it one-open-at-a-time where supported; elsewhere several can stay open, which is fine. Add `FAQPage` JSON-LD for the same questions for search results.
**Fits:** all trades, agents (selling process), beauty.

### 9. Portrait listing cards grouped by area, with SOLD strip
**Why:** Mara groups homes by area on 3:4 portrait cards with the name large and the facts small; Lintel adds a coloured label bar (FOR SALE / SOLD). Portrait photos feel like a magazine, not a portal.
```html
<section class="area"><h3>Harbourside <a href="/homes?area=harbourside">All 9 homes →</a></h3>
 <div class="cards"><a class="card" href="/homes/14-example-street"><span class="tag tag--sold">Sold</span>
  <img src="/img/14.jpg" alt="Front of 14 Example Street" width="600" height="800" loading="lazy">
  <b>14 Example Street</b><small>3 bed · £000,000</small></a></div></section>
```
```css
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr));gap:1.25rem}
.card{position:relative;display:block;color:inherit;text-decoration:none}
.card img{display:block;width:100%;aspect-ratio:3/4;object-fit:cover;transition:transform .6s var(--ease)}
.card:hover img{transform:scale(1.03)}
.card{overflow:hidden}.card b{display:block;margin-top:.6rem;font:300 1.75rem/1.1 var(--serif)}
.tag{position:absolute;inset:0 0 auto 0;z-index:1;padding:.35rem .75rem;background:var(--accent);color:#fff;font:500 .7rem var(--mono);letter-spacing:.1em;text-transform:uppercase}
```
**Fallback:** `aspect-ratio` plus explicit `width`/`height` attributes avoid layout shift; without grid support cards stack. Hover is an enhancement; the whole card is one link with a clear text name.
**Fits:** real estate; for trades a "recent jobs" card (before/after pair, town, job type).

### 10. Condensing blur header
**Why:** Wild Haven, Maison and Local News start with a clear or solid header that gains a frosted background after you scroll, keeping nav visible without covering content.
```html
<div id="top-sentinel" aria-hidden="true" style="position:absolute;top:0;left:0;width:1px;height:1px"></div>
<header class="hdr">…</header>
```
```css
.hdr{position:sticky;top:0;z-index:50;height:var(--hdr);display:flex;align-items:center;background:var(--paper);transition:height .3s var(--ease),background .3s}
.hdr.is-scrolled{height:calc(var(--hdr) - 12px)}
@supports (backdrop-filter:blur(1px)) and (background:color-mix(in srgb,red,blue)){
 .hdr.is-scrolled{background:color-mix(in srgb,var(--paper) 78%,transparent);backdrop-filter:blur(12px) saturate(1.2)}}
```
```js
const h=document.querySelector('.hdr'),s=document.getElementById('top-sentinel');
if(h&&s&&'IntersectionObserver'in window)new IntersectionObserver(([e])=>h.classList.toggle('is-scrolled',!e.isIntersecting)).observe(s);
```
**Fallback:** the header is always a solid paper bar; the frosted state is only added where both `backdrop-filter` and `color-mix` work. Put the phone number and primary button inside the header, since Mara's header lacks them.
**Fits:** all.

### 11. Tinted section rhythm
**Why:** Wild Haven and Mara alternate paper, a soft tint and a dark close so a long page has rhythm without extra photos. Cheap, and it is the first thing a seed-varied generator can change.
```css
.band{background:var(--band,var(--paper));color:var(--band-ink,var(--ink));padding-block:clamp(4rem,9vw,8rem)}
.band--sand{--band:#efe7da}.band--sage{--band:#e7eee9}.band--ink{--band:#15130f;--band-ink:#f4efe6}
```
Rule: never two identical bands in a row, at most three tints plus one dark, and the last band before the footer is the dark one. Check every ink/band pair is 4.5:1 or better before shipping.
**Fallback:** pure CSS; custom properties fall back to the paper background if unset.
**Fits:** all.

### 12. Edge-to-edge masonry wall
**Why:** Cineverse and Resonance let the pictures be the page, with 2px gaps and columns that never line up. For roofing, landscaping and remodeling this is the proof wall.
```css
.wall{columns:3 280px;column-gap:2px}
.wall img{display:block;width:100%;height:auto;margin:0 0 2px;break-inside:avoid}
@media (max-width:700px){.wall{columns:2}}
```
```html
<div class="wall"><img src="/img/a.jpg" width="800" height="1200" alt="Standing-seam roof, finished, south elevation" loading="lazy"> …</div>
```
**Fallback:** CSS columns, no JS; `width`/`height` attributes stop jumping; real alt text on every image. Cineverse has no headings at all, so always add an H1 and a one-line intro above the wall. Cap the phone wall (the Parallax portfolio runs to 15,301px on a phone); show 12 images plus a "see all" link.
**Fits:** roofing, landscaping, remodeling, concrete, agents' "recent sales".

### 13. Hover-reveal image list
**Why:** Prompt Frame's project list shows the image only when you point at the row. A text list becomes a gallery without the weight.
```html
<ul class="plist"><li><a href="/projects/a" data-peek-img="/img/a.jpg"><span>Project name</span><em>Roofing · 2025</em>
 <img src="/img/a.jpg" alt="" width="96" height="128" loading="lazy"></a></li></ul><div class="peek" aria-hidden="true"></div>
```
```css
.plist{list-style:none;margin:0;padding:0}.plist a{display:flex;gap:1rem;align-items:center;justify-content:space-between;padding:1rem 0;border-bottom:1px solid var(--rule);color:inherit;text-decoration:none}
.plist img{width:96px;height:auto}
@media (hover:hover) and (pointer:fine){.plist img{display:none}
 .peek{position:fixed;left:0;top:0;width:320px;aspect-ratio:3/4;background:center/cover;pointer-events:none;opacity:0;z-index:40;
  transform:translate3d(var(--x,0),var(--y,0),0);transition:opacity .25s}.peek.on{opacity:1}}
```
```js
const peek=document.querySelector('.peek');
if(peek&&matchMedia('(hover:hover) and (pointer:fine)').matches)document.querySelectorAll('[data-peek-img]').forEach(a=>{
 const on=()=>{peek.style.backgroundImage=`url(${a.dataset.peekImg})`;peek.classList.add('on')},off=()=>peek.classList.remove('on');
 a.addEventListener('pointerenter',on);a.addEventListener('pointerleave',off);
 a.addEventListener('pointermove',e=>{peek.style.setProperty('--x',e.clientX+32+'px');peek.style.setProperty('--y',e.clientY-140+'px')});
 a.addEventListener('focus',()=>{peek.style.setProperty('--x','60vw');peek.style.setProperty('--y','20vh');on()});a.addEventListener('blur',off)});
```
**Fallback:** on touch devices (no hover) the row shows its own small thumbnail inline, so no information is lost; keyboard focus shows the preview at a fixed spot.
**Fits:** projects index for remodelers, architects, landscape designers; services index for trades.

### 14. Scroll-driven parallax: CSS first, GSAP and Lenis optional
**Why:** Lintel's hero media drifts about 0.8x of scroll; the Parallax portfolio drifts whole columns. Gentle depth is a premium cue; strong parallax is a nausea cue.
**CSS only (preferred, no JS):**
```css
.px{position:relative;overflow:hidden;aspect-ratio:16/9}
.px img{display:block;width:100%;height:100%;object-fit:cover;transform:scale(1.12)}
@supports (animation-timeline:view()){
 .px img{animation:drift linear both;animation-timeline:view();animation-range:cover 0% cover 100%}
 @keyframes drift{from{transform:translateY(-5%) scale(1.12)}to{transform:translateY(5%) scale(1.12)}}}
@media (prefers-reduced-motion:reduce){.px img{animation:none}}
```
**GSAP free + ScrollTrigger (hand-built or Signature pages only, for browsers without CSS scroll timelines or when you need pinning):**
```js
gsap.registerPlugin(ScrollTrigger);
if(!CSS.supports('animation-timeline:view()')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
 document.querySelectorAll('.px img').forEach(img=>gsap.fromTo(img,{yPercent:-5},{yPercent:5,ease:'none',
  scrollTrigger:{trigger:img.parentElement,start:'top bottom',end:'bottom top',scrub:true}}));
```
**Optional Lenis smooth scrolling, synced to GSAP (Lenis only on long showcase pages, never on trade lead pages):**
```js
const lenis=new Lenis({lerp:.1});lenis.on('scroll',ScrollTrigger.update);
gsap.ticker.add(t=>lenis.raf(t*1000));gsap.ticker.lagSmoothing(0);
if(matchMedia('(prefers-reduced-motion: reduce)').matches)lenis.destroy();
```
**Fallback:** with neither CSS support nor the library the image is simply a static, slightly scaled photo. Self-host `gsap`, `ScrollTrigger` and `lenis` from `kit/` vendor files (npm packages `gsap`, `lenis`) so pages stay off third-party CDNs. Check the current GSAP license page before the first client ship (it became free to use, but confirm terms). Sitegen's `data-par` already does a library-free JS version.
**Fits:** hero and section photos for real estate; project photos for landscaping and remodeling.

### 15. Hero slideshow with segmented progress and a pause button
**Why:** Wild Haven's four thin bars tell you how many scenes there are and how long each runs. Good for "room-to-room" sequences and before/after job photos.
```html
<section class="slides" data-slides>
 <figure class="slide on"><img src="/img/1.jpg" alt="Kitchen, east light"></figure>
 <figure class="slide"><img src="/img/2.jpg" alt="Living room"></figure><figure class="slide"><img src="/img/3.jpg" alt="Garden terrace"></figure>
 <div class="slides__bar"><i></i><i></i><i></i></div><button class="slides__pause" type="button" aria-pressed="false">Pause</button>
</section>
```
```css
.slides{position:relative;min-height:100svh;overflow:hidden;background:#111}
.slide{position:absolute;inset:0;margin:0;opacity:0;transition:opacity 1s}.slide.on{opacity:1}
.slide img{width:100%;height:100%;object-fit:cover}
.slides__bar{position:absolute;left:1.5rem;right:1.5rem;bottom:1.25rem;display:none;gap:.4rem}
.slides.live .slides__bar{display:flex}
.slides__bar i{flex:1;height:2px;background:#fff5;position:relative;overflow:hidden}
.slides__bar i.on::after{content:"";position:absolute;inset:0;background:#fff;transform-origin:left;animation:fill 6s linear forwards}
.slides[data-paused] i.on::after{animation-play-state:paused}
@keyframes fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
```
```js
document.querySelectorAll('[data-slides]').forEach(r=>{
 const s=[...r.querySelectorAll('.slide')],b=[...r.querySelectorAll('.slides__bar i')];
 if(s.length<2||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const go=n=>{const i=n%s.length;s.forEach((x,k)=>x.classList.toggle('on',k===i));b.forEach((x,k)=>x.classList.toggle('on',k===i))};
 r.classList.add('live');b.forEach((x,k)=>x.addEventListener('animationend',()=>go(k+1)));
 r.querySelector('.slides__pause').onclick=e=>{const p=r.toggleAttribute('data-paused');e.currentTarget.setAttribute('aria-pressed',p)};go(0)});
```
**Fallback:** without script, or with reduced motion, slide one is simply a full-bleed photo and the bars never show. The bars drive the timing through `animationend`, so pausing the CSS animation pauses the slideshow with no timers to clean up.
**Fits:** walkthrough stills for agents, before/after for remodelers and landscapers.

---

## Part 3. Trade and client type to templates

Pick the first template for the overall recipe, the others for specific parts. Where two templates would clash in one city, pick the look by seed rather than the client's taste alone.

| Client type | Borrow from (best first) | Take | Leave |
|---|---|---|---|
| Real estate agent, solo | **1 Mara**, **20 Maison**, 16 Mirage | Video hero plus featured strip; portrait listing cards by area; Maison's ken-burns hero when there is no video; a hero "player" that steps room to room | Mara's off-brand social links |
| Real estate brokerage or team | **2 Lintel**, 1 Mara, 11 Local News | Ruled grid, ticker, SOLD strip, valuation band; area-guide sidebar | Lintel's 142px header and 12.8px mono body |
| Luxury building or development (Signature explorer) | **6 Soil & Spirit**, 21 Void, 8 Prism | One-object cinematic scroll; three-column sticky unit page; waitlist before launch | Soil & Spirit's empty 1,200px gaps |
| HVAC | **10 PawStay**, 18 Raw Goods, 5 Wild Haven | Availability strip, service cards with "from" prices, trust row, quote stepper | PawStay's decorations and low-contrast teal buttons |
| Roofing | **18 Raw Goods**, 9 Cineverse, 1 Mara | Heavy type with a fill colour, project wall, drone video hero | Raw Goods' density |
| Plumbing | **10 PawStay**, 19 Coffee, 5 Wild Haven | Friendly cards and availability, marquee emergency strip, stepper | Rounded type if the client is a premium-only shop |
| Electrical | **18 Raw Goods**, 15 Velvet Ruins, 13 Hot Ashes | Dark or industrial look, status pills, quick-card hero row | 12px tracked body text |
| Landscaping | **5 Wild Haven**, 20 Maison, 4 Parallax | Nature video hero, tinted bands, project wall, slideshow bars | Parallax's long phone page |
| Remodeling or custom builder | **20 Maison**, 3 Prompt Frame, 2 Lintel | Editorial type, project index with hover images, ruled grid | Maison's long collections block |
| Beauty, salon, spa | **20 Maison**, 5 Wild Haven, 17 MyPlace (function only) | Soft editorial look, stepper booking, date strip and slots | MyPlace's generic marketplace look |
| Restaurant, cafe, bar | **19 Coffee**, 7 Bellanova (mood), 16 Mirage | Marquee words between photo bands, menu scroller (add arrows), dark moody hero | Coffee's heroless top |
| Cleaning, pest, other home services | **10 PawStay**, 19 Coffee, 8 Prism | Trust strip, availability, friendly CTA band | Cutesy decoration for premium clients |
| Photographer or studio | **3 Prompt Frame**, 14 Resonance, 4 Parallax | Hover list, monochrome wall, drifting gallery | Tiny 10px type |
| Pre-launch or grand-opening page | **22 Solaris**, 8 Prism, 7 Bellanova | Full-bleed photo plus email capture | Faint tiny nav links, low-contrast buttons |

---

## Part 4. Wiring into sitegen (next step)

State of `sitegen/fx/` when checked (another job is rebuilding it; recheck before starting): `runtime.js` already provides reveal (`data-rv`: up, left, mask, scale), count-up, pinned film and iris, sticky story swap (`data-story`), scroll-drawn line, parallax (`data-par`), pointer spotlight, marquee pause (`[data-pause]`), before/after compare, reduced-motion and save-data handling, all with no libraries and no network. `directions.mjs` and `look.mjs` choose type, palette and layouts per trade by seed.

So recipes 1, 5, 6 and 14 (JS version) are **already covered**. Gaps to build, in order of value:
1. **Video hero with settle and featured strip** (recipe 2): sitegen heroes are film, iris, arch, poster, none driven by a `<video>`. Add a `video` hero that takes a Higgsfield walkthrough clip, with the poster as the guaranteed fallback.
2. **Quote stepper** (recipe 3) as a module, with the no-script single-form fallback and the `[hidden]` override.
3. **Trust row plus numbered FAQ** (recipe 8) with FAQPage JSON-LD generated from the same data.
4. **Ruled editorial skin** (recipe 7 with the ticker): one new direction in `directions.mjs`, so some real estate and electrical sites look nothing like the warm-serif ones.
5. **Portrait listing cards by area with SOLD strip** (recipe 9) for real estate and a "recent jobs" variant for trades.
6. Then hover-reveal list (13), condensing header (10), masonry wall (12), tinted bands (11), slideshow bars (15) as optional modules chosen by seed.

Method: add one `fx/patterns.mjs` of pure functions returning `{html, css, js}`, keyed by data attributes in the same style as `runtime.js`; test each with the existing `*.test.mjs` pattern (including a no-script render and a reduced-motion render, because reveal-gated blank sections were this set's most common failure); run the browser check on the phone width. Keep Lenis and GSAP out of the base tier (system fonts, no libraries, no network): reserve them for hand-built Signature pages, self-hosted. Wait for the teardown and generator job to finish before touching `sitegen/`, to avoid conflicts.
