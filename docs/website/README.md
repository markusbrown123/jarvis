# Automaton studio site: design mockups

This is a redesign concept for automaton.llc, the site that sells to clients. It is static HTML, CSS and JS with no libraries, and it is not published or deployed. To view it, open `index.html` in a browser. No server is needed.

| Page | File |
|---|---|
| Home | `index.html` |
| Project index | `work.html` |
| Case study (Aurelle Tower explorer) | `work/aurelle.html` |
| Book a call | `contact.html` |
| Sample site: Tallpine Roofing (fictional, Denver) | `samples/tallpine/index.html` |
| Sample site: Brightwater Climate (fictional, Rochester HVAC) | `samples/brightwater/index.html` |
| Customer request status, staff queue (served by the local service) | `samples/status.html`, `samples/staff.html` |

**Path to an inquiry.** From Home, either "See the work" or the Aurelle card leads to the case study, then "Book a call" leads to Contact, with the package preselected. A Book a call button is also in the header and on every page's closing section.

## Service flow for the samples (local only)

Opened from disk, the sample forms only confirm on the page. Served by the local service, they work end to end:

```bash
node docs/website/service/server.mjs   # http://127.0.0.1:8787/samples/brightwater/ and /samples/tallpine/
```

- **Brightwater (appointment):**
  - The service chosen in the problem selector, a service card or `?issue=` carries into a frosted visit summary. No heat puts the 24/7 call first.
  - The customer either picks a real arrival window, grouped by day, or chooses "Call me to arrange it".
  - The confirmation is an appointment view: the date and window first, then service, reference and one action. A callback leads with who will be in touch and how.
- **Tallpine (inspection receipt):**
  - The request is a ruled sheet in the report's style: property and concern first (carried from `a[data-concern]` links or `?concern=`), then an open inspection time or "Let us arrange it" with a preferred time, then contact.
  - The confirmation is a receipt: property, concern, reference, status, the time only once reserved, the next step, and a short history on the status page.
  - **Signature effect** (record per `docs/web-design/EFFECTS_STANDARD.md`):
    - Treatment: a brush stroke from the library. A roofer circles what they found, and this page's job is to show the evidence.
    - Reference: the sample inspection photo (`media/samples/tallpine-inspection.jpg`), whose chalk circles on the hail hits are the inspector's own marks.
    - Borrowed: the hand-drawn circle, in the brand lime so it reads as ours, not the chalk.
    - Surface: the report section photo, around the open gap in the chimney flashing (pin 1), with a note "The leak: flashing pulled away from the brick". It draws once when the photo is half in view, and again when finding 1 is picked from the pin or the list.
    - Touch: the stroke is about 7px on a phone against 5px on desktop. The ring opens 1.3x around its centre so pin 1's selected glow stays clear of it. The note moves under the photo so it never sits on a pin. The stroke and note pass taps through, and pin 1 stays the hit target. Pins take a 44px tap.
    - Reduced motion: the stroke is already drawn, with no animation.
    - Off switch: `?fx=off`. Without JS, the stroke shows drawn.
    - Route: open the report, pick finding 1, then "Request an inspection" through to the receipt.
    - Review, 2026-12-07, round 1 (independent agent; recordings and measurements in `bases/sites/out/effects-review/tallpine/`): passed on contrast, tap targets, reduced motion, booking timing (on and off the same) and frame pacing (16.7 ms median, no drops). It failed on phone: the stroke cleared pin 1 by 2px, so the selected glow merged into a double ring, and the stroke was thinner on phone than on desktop.
      - Fixed: the ring opens on phone (about 10px clear) and the phone stroke is thicker.
      - Also fixed on the same route: picking the leak used to send "hail" into the request, and the phone pins were under 44px to tap.
      - Round 2, 2026-12-07: passed all 8 checks in all 6 conditions.
        - Phone: the ring clears pin 1 with a visible gap, and 64 of 64 off-centre taps hit the intended pin.
        - Each finding carries its own concern through to the receipt.
        - Booking is the same with the effect on and off (530 vs 531 ms desktop, 680 vs 681 ms phone), and frame pacing shows no drops.
        - Recordings: `route-desktop-on-r2.mp4` and `route-phone-on-r2.mp4`.
- **Status:**
  - **Booked** appears only after the server has reserved a real slot (`reserve()` in `service/core.mjs`). Otherwise the status is **Request received**.
  - Each confirmation comes from the saved record, so it doesn't change if form inputs change afterwards. It survives a reload and back navigation.
  - The private status link (`samples/status.html#t=…`) draws the business's own view and refreshes every 10 seconds.
- **Staff:**
  - The server prints one staff link per business (`samples/staff.html?biz=…#key=…`). Each queue lists only its own business's requests.
  - Staff can reserve a time (which books it), release it, mark it done or cancel.
- **Safety:**
  - Entries survive errors, retries and back navigation, kept in a session draft.
  - One request id per submission means a double tap or a retry after a lost reply saves one record.
  - A time can be held once. Taken, made-up or past times are refused.
  - The service listens on 127.0.0.1 only, keeps data in `docs/website/.data/` (git-ignored), and sends nothing: no email, texts or calendar invites.
- **Below 960px** both sites have a Menu button for the header's links.
- **Tests:**
  - `node --test docs/website/service/test.mjs` checks the rules.
  - `node docs/website/service/e2e.mjs` runs both phone journeys, the staff queues, a window taken meanwhile, an empty schedule, a lost reply and reduced motion. It writes screenshots and one phone recording per site to `service/out/`.
  - `node docs/website/service/captures.mjs` writes full-size phone captures at 320, 390 and 430 (booking, error, keyboard open, booked, callback, status), plus logo-free grayscale copies, to `service/out/captures/`.
  - `service/out/` is git-ignored.

## Before every screenshot or commit

```bash
node docs/website/check.mjs --shots
```

It fails before taking any screenshot if any of these is true:
- **Private material appears:** Ridge Rd, Furman St, `bases/realestate`, the Station or `station-art`. Those are Markus's own homes and his private room, and they never go on this site.
- **A project is unlabelled,** or something is labelled "client work" with no approved client listed in `check.mjs`.
- **A price is off the ladder in `kit/sites/automaton.mjs`.** The ladder is $1,200 + $79/mo, $3,500 + $149/mo and $7,500 + $299/mo.
- **A local link, image or video path is broken.**
- **A sample photo in `media/samples/` hasn't been reviewed.** Each one must be listed in `media/samples/REVIEWED.json` with what was checked. The photo must look like a real job photo, and its only readable text may be our own fictional brand names: no real company names, phone numbers or license plates.
- **A real-browser check fails** at 1440 or 390 wide: console errors, horizontal overflow, clipped text, an image that failed to load, or a font that failed to load.

Full-page screenshots go to `shots/<page>-<1440|390>.png`. They are taken with reduced motion, so the whole layout shows.

## Media (`media/`, rebuilt by `build-media.sh`; the .mp4 films are git-ignored, so run it once after a fresh checkout)
Everything here is fictional and labelled on the page:
- **Aurelle Tower renders and the 16-second hero film** (slow push-ins on the renders). These are AI-generated concept images of a fictional building, and the case study says so.
- **Screen recordings of our own builds** (`record.mjs`): the Aurelle explorer and the Palmetto & Pine and Brightwater sample sites. The recordings come from `bases/sites`, served from disk through Playwright, with no server and no network.
- **Photos for the Tallpine and Brightwater samples** (`media/samples/`). These are AI-generated on Higgsfield in a plain phone-photo style, so they read like a real contractor's Google and Instagram posts. Each one is labelled on the page, and the spend is logged in `docs/higgsfield_spend.jsonl`.
  - The Tallpine hero layers three things: the photo, the giant company name, and a background-removed cutout of the roofer on top, so he sits in front of the word.
  - Both businesses are fictional, with 555 phone numbers. No real company's photos, logos or details are used.
- **Stills and scroll films of the samples:** `record.mjs` makes the `sample-*.jpg` stills and the `rec-*.mp4` films. Palmetto & Pine still comes from `bases/sites/out/premium-samples`.

## Effects (`fx.js`)
Every effect switches off under reduced motion or when JS fails, and the page then shows its plain layout:
- A preloader that draws the logo, shown once per visit.
- A pinned film hero: the video shrinks into a framed card as you scroll, and the wordmark rises letter by letter.
- A statement whose words light up as you read.
- A pinned package scene: a step rail with a progress bar, each image wiping in, and the copy swapping.
- A marquee and a horizontal pinned work gallery, with video previews that play on hover and a cursor label.
- Parallax figures and a case-study film that grows to full width.
- On the project index, an image that follows the cursor, plus filters.
- A header that hides as you scroll down, a scroll progress bar, and buttons that lean toward the cursor.

On phones, the pinned scenes become stacked sections and the gallery becomes a native swipe row.

## Naming
A real-estate client's site carries the building's own name and logo (for example Aurelle). Automaton appears only on this studio site and as a footer credit. Trade samples carry their own brand and logo too.

## Placeholders (dashed amber boxes)
- **Client work:** there isn't any to show yet. Once a client agrees, add their slug to `CLIENTS` in `check.mjs`.
- **Case studies:** Palmetto & Pine doesn't have one yet. Brightwater and Tallpine link to their full sample sites instead.
- **Booking:** the Cal.com link, once the account exists.

Type: Big Shoulders Display, Bodoni Moda, Geist and IBM Plex Mono, all OFL and self-hosted in `fonts/`. Logo: an "A" drawn as a tower with one lit window (inline SVG).
