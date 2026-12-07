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

- **Customer:** the form sends the request to that business's queue. It offers that business's open times. Picking one reserves it on the server, and only then does the customer see **Booked**. With no time picked, the request is **Request received**. Afterwards a link opens `samples/status.html`, which shows the status the staff set and refreshes every 10 seconds.
- **Staff:** the server prints one staff link per business when it starts (`samples/staff.html?biz=…#key=…`). Each queue lists only that business's requests. Staff can reserve a time (which books it), release it, mark it done or cancel it. A key for one business is refused by the other's queue.
- **Rules:** a time can be reserved once. Taken, made-up or past times are refused, and **Booked** is set only by the reserve step (`service/core.mjs`). Times are each business's local hours (Rochester and Denver).
- **Data:** requests and staff keys live in `docs/website/.data/` (git-ignored). The service listens on 127.0.0.1 only and sends nothing: no email, no texts.
- **Tests:** `node --test docs/website/service/test.mjs` covers the rules. `node docs/website/service/e2e.mjs` drives a phone customer and both staff queues in Chromium on a throwaway store, and writes screenshots and a phone video to `service/out/` (git-ignored).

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
