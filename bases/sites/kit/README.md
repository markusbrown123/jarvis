# Automaton site kit

The backend and the drop-in widget that make a premium site sell for its owner: an assistant
that answers visitors from the business's own facts, calls booked straight into the calendar
(Cal.com), every lead kept, and a feed JARVIS reads to draft the follow-up for Markus to approve.
Nothing is ever emailed or texted from here.

| Path | What |
|---|---|
| `netlify/functions/chat.mjs` | `POST /api/chat` — the assistant (Claude Opus 5.5, low effort, server-side fallbacks on). Daily caps per visitor and per site. |
| `netlify/functions/lead.mjs` | `POST /api/lead` — a visitor's details (email or phone), with the chat that led to it. Hidden trap field for bots. |
| `netlify/functions/booking.mjs` | `POST /api/booking?site=…` — Cal.com's webhook (booked, rescheduled, cancelled), signature checked, kept once per booking. |
| `netlify/functions/feed.mjs` | `GET /api/feed?since=…` — what's come in, for JARVIS. Needs `KIT_ADMIN_KEY`. |
| `netlify/functions/site.mjs` | `GET /api/site?site=…` — what the widget shows (never the assistant's instructions). |
| `netlify/functions/close.mjs` | `/c/<token>` — a client's agreement (accept with their name → Stripe Checkout), then `/c/<token>/start`, the intake form. Plain HTML, no scripts. |
| `netlify/functions/stripe.mjs` | `POST /api/stripe` — Stripe's webhook, signature checked; records the payment once. |
| `netlify/functions/admin.mjs` | `/api/admin/clients` — JARVIS creates and updates clients (`KIT_ADMIN_KEY`). Price can't change once agreed. |
| `lib/drafts.mjs`, `lib/mail.mjs`, `netlify/functions/draft.mjs`, `netlify/functions/followup-sweep.mjs` | Follow-up for a client's owner: the reply, confirmation and reminder are drafted here and emailed to the owner as a private link `/d/<token>` where they edit and send it themselves (`tools/draft-browser-check.mjs` drives it in Chrome). The kit never writes to a customer. Route per client: `followupTo` `owner` (default) or `markus`; see `../PACKAGES.md`. |
| `lib/textback.mjs`, `netlify/functions/missed-call.mjs` | Missed-call text-back, a stub: Twilio's call-status webhook `POST /api/missed-call?site=<client id>` (signature checked with `TWILIO_AUTH_TOKEN`; without it the endpoint says it is not set up). A missed call is kept, put on JARVIS's feed (`missed_call`), and a short text to the caller is drafted on the owner's private approve page to send from their own phone. Nothing is sent from the kit: texting strangers automatically needs the number registered for US texting (A2P 10DLC). Switch `textback` per client (`bot` and `followup` packages). |
| `lib/reminders.mjs`, `tools/reminders.mjs` | The day-before reminder for each booked call: when it falls due (09:00 owner time, `KIT_OWNER_TZ`, default America/New_York), and the note drafted from the site's `reminder` block. `node tools/reminders.mjs` prints what's due from the live feed (`KIT_URL`, `KIT_ADMIN_KEY`) or `--file feed.json`. Sends nothing. |
| `tools/check-booking.mjs` | The test for the first real Cal.com booking: checks the join link and attendee time zone arrive, and shows the reminder it would draft. `--payload body.json`, `--file feed.json`, or the live feed. Steps in `../MEETINGS.md`. |
| `bridge-patch/reminders.patch` | JARVIS's side: puts each due reminder on the Needs list. Apply once: `git -C ~/jarvis apply bases/sites/kit/bridge-patch/reminders.patch`, then restart the bridge. |
| `lib/agreement.mjs`, `lib/clients.mjs` | The website services agreement (versioned by hash), and client records in Blobs. |
| `../sitegen/` quote page | Every built site has `/quote/`: pick the job, timing, town, contact; it posts to `/api/lead` as a `QUOTE REQUEST`. Three layouts (`steps`, `panel`, `ladder`) chosen per business with its palette and type. It shows a price range only if the owner gave one (`quote.ranges` in the business record). A site with no booking link of its own ships with Markus's discovery call (`DEFAULT_BOOKING_URL` in `sitegen/kitconfig.mjs`) until the client has a Cal.com. |
| `sites/*.mjs` | One file per site: its facts, greeting, suggestions, allowed origins. The assistant answers only from `facts`. |
| `public/kit/widget.js` | The widget. One script tag on any allowed site. |
| `public/index.html` | Automaton Premium's page. |
| `public/walkthroughs/` | The listing walkthrough page for agents (its sample tour is made from illustrations, `tools/rooms.py`). |
| `public/explorer/` | The premium property explorer: scroll a tower, hover a floor, cutaway plan, room views, all from `property.json`. Demo: Calder Tower (fictional). The Calder explorer's Walk this residence opens it (`walk/tower.mjs`). `tools/walk.mjs scaffold|plan|stage` swaps in real photos and Kling clips (`plan` writes a tour's Kling pair list and quote commands). See `../EXPLORER.md`. |
| `public/explorer/tower/` | The tower website: a cinematic scroll landing page for any tower file (`?p=aurelle`), climb, floor hover cards, plans, ledger, rooms, walk, booking. With `site.mode: "tour"` (Aurelle) it is the five-chapter architectural tour instead (`tour.mjs` markup and checks, `tourplay.mjs` the scroll camera and the selection, `tour.css`; `test/tour.test.mjs`). `tools/tower-site.mjs check|build`, `tools/tower-browser-check.mjs`, `tools/tower-journey-check.mjs`. See `../EXPLORER.md`. |
| `public/shared/` | What the tower site and the client template share, and nothing else: the inquiry form (`inquiry.mjs`: markup, checks, the `/api/lead` payload, sending, error and success states), the responsive menu (`nav.mjs`), the gallery lightbox (`gallery.mjs`) and their structural CSS (`parts.css`, styled by the host page's variables). `test/shared.test.mjs`. |
| `public/studio/`, `studio/` | The premium client template: home, services, project index, case studies, contact, all from one `site.json` (brand, palette, fonts, nav, copy, images, projects, inquiry destination). Sample: Hollis Ward (fictional, `studio/sample/site.json`, kit site `studio-sample`). `node tools/studio-site.mjs check|build [--data …] [--out …]`, `test/studio.test.mjs`, `node tools/studio-journey-check.mjs` (Chromium at 1440 and 390 against `dev.mjs`). See `../TEMPLATE.md`. |
| `public/explorer/walk/` | Walk mode: floors, then room to room with arrow keys or WASD, from `walk/tours.json`. `tools/walk.mjs stage|check`, `tools/walk-browser-check.mjs`. See `../EXPLORER.md`. |
| `tools/explorer.mjs`, `tools/explorer-placeholders.mjs` | `check`, `slots`, `placeholders` for an explorer's data and images. No key needed. |
| `sites/calder.mjs`, `lib/explorer-facts.mjs` | The demo's assistant, its facts written out of the explorer's `property.json`. |
| `public/rental/`, `lib/rental.mjs`, `rental/companies/*.mjs`, `netlify/functions/rental.mjs`, `netlify/functions/rental-admin.mjs` | White-label exotic car rental. `/rental/?c=<company>`: a night rooftop photo hero (`brand.heroImage`), then scroll down the ramp into a 3D underground garage (three.js, vendored; red-and-white pillars, tube lights, glossy floor via the vendored Reflector, off on touch or `?nomirror`), each car in a numbered bay 11 m apart so a full 360° orbit works (pillars ghost out of the camera's way), car to car tour, front/side/rear/¾ views, an "After hours" lighting state, and an interior 360 viewer when a car has `interior360`; named angles (Exterior: Front ¾, Profile, Rear ¾, Detail; Interior: the car's approved cabin photos), each fitted to the screen the panel or phone sheet leaves free, arrow keys along a group; per-car `media` (view, source, approved, representative, desktop/phone crop; `SHOTS` and `missingShots` in `lib/rental.mjs`, owner shot list and next-phase owner flow in `rental/OWNER_MEDIA.md`), exterior stills with `node tools/rental-capture.mjs stills`; dates in the panel carried into Reserve; "In the garage" photo cards, side-by-side Compare (two cars, better spec in gold) and "What a trip costs" (days, miles, delivery, protection; `quote` with `estimate: true` skips the address and prices miles past the allowance at `policies.extraMileRate`); panel with rates and specs; a four-step reservation request priced on the server (`/api/rental`: quote, availability, reserve, status; holds stop double bookings; Stripe reservation fee only with `RENTAL_STRIPE_KEY_<ID>`); photo mode on `?lite=1`, Save-Data, low memory or no WebGL (posters in `public/rental/posters/`, re-render with `node tools/rental-capture.mjs posters`; `node tools/rental-capture.mjs turntable <car> [--night]` makes a 4K 360° clip in `out/rental/`). Staff dashboard `/rental/admin/` (key `RENTAL_ADMIN_KEY_<ID>`, 24+ chars, or `KIT_ADMIN_KEY`): confirm or decline, analytics, fleet with photo, GLB and interior 360 uploads, branding and pricing. One file per company in `rental/companies/`; `demo` (Meridian Exotics) is sample data and says so. `node --test test/rental.test.mjs`; try it with `RENTAL_ADMIN_KEY_DEMO=<any 24+ chars> KIT_FAKE_MODEL=1 PORT=8899 node dev.mjs` → http://localhost:8899/rental/ |
| `dev.mjs` | Local preview: the pages and the real handlers, leads kept in memory. |

## Try it locally

```bash
cd bases/sites/kit
npm install
KIT_FAKE_MODEL=1 node dev.mjs           # canned answers, no key, no cost → http://localhost:8888
ANTHROPIC_API_KEY=… node dev.mjs         # the real assistant
npm test                                 # the API, end to end, against a stand-in model; and the explorer
node tools/ship-browser-check.mjs        # a shipped client site end to end in real Chrome, desktop and phone width (below)
node tools/live-check.mjs --origin https://<site>.netlify.app --kit $KIT_URL --client <id> --booking <cal link> --name "<business>"   # the same drive against a published client (real model, one test lead; admin key from the Keychain)
# the explorer demo: http://localhost:8888/explorer/   ·   node tools/explorer.mjs check|slots|placeholders
node tools/tower-journey-check.mjs --base http://localhost:8888    # the tower website's visitor journey (headless; test leads stay in dev memory)
node tools/studio-site.mjs build && node tools/studio-journey-check.mjs --base http://localhost:8888   # the client template: rebuild, then its journey
```

## Put it live (Markus, at the Mac)

1. **Netlify site.** From this folder: `npx netlify-cli login`, `npx netlify-cli init` (a new
   site; build command none, publish `public`, functions `netlify/functions`). Netlify Blobs needs
   no setup. Check `automaton-/NETLIFY_COST_GUARDRAILS.md` against the plan first.
2. **Its settings** (Site configuration → Environment variables, or `npx netlify-cli env:set NAME value`):

   | Variable | |
   |---|---|
   | `ANTHROPIC_API_KEY` | the assistant's key (console.anthropic.com). Without it the widget still takes details. Keep it in the Keychain (`jarvis-secret set ANTHROPIC_API_KEY`) and pass it on without showing it: `npx netlify-cli env:set ANTHROPIC_API_KEY "$(jarvis-secret get ANTHROPIC_API_KEY)"` |
   | `KIT_ADMIN_KEY` | a long random string (`openssl rand -hex 24`); JARVIS uses it to read the feed |
   | `CAL_WEBHOOK_SECRET` | the secret you give Cal.com's webhook (`openssl rand -hex 24`) |
   | `BOOKING_URL_AUTOMATON` | the Cal.com link for a discovery call, e.g. `https://cal.com/automaton/discovery` |
   | `TWILIO_AUTH_TOKEN` | only for missed-call text-back: Twilio console → Account → Auth token; then point the number's call-status webhook at `<kit>/api/missed-call?site=<client id>` |
   | `BOOKING_URL_WALKTHROUGHS` | the Cal.com link for a walkthrough demo |
   | `KIT_SALT` | optional: any random string, for hashing visitors' addresses |
   | `KIT_CHAT_PER_VISITOR`, `KIT_CHAT_PER_DAY` | optional caps on assistant replies (40 a visitor, 400 a site, a day) |

3. **Deploy:** `npx netlify-cli deploy --prod`. Note the site's address (`https://<name>.netlify.app`, or a domain).
4. **Cal.com** (see `../MEETINGS.md` for why Cal.com): two event types, "Discovery call" and
   "Walkthrough demo", 15 minutes, connected to your calendar. On each, Webhooks → new webhook:
   URL `https://<kit>/api/booking?site=automaton` (or `site=walkthroughs`), triggers Booking
   created, rescheduled and cancelled, secret = `CAL_WEBHOOK_SECRET`.
5. **JARVIS**: give him the kit's address and key (Keychain service names `KIT_URL` and
   `KIT_ADMIN_KEY`, or the same environment variables). He reads the feed every few minutes,
   drafts a reply to each new lead and booking, and puts it on your Needs list to approve.
6. **On automaton.llc** (a change to the `automaton-` repo, so on a branch and through its task
   board): `<script src="https://<kit>/kit/widget.js" data-site="automaton" defer></script>`
   before `</body>`. A client site gets its own `sites/<client>.mjs` and its own `data-site`.

## Closing and client sites (Markus, once)

| Variable | |
|---|---|
| `STRIPE_SECRET_KEY` | a **restricted** key (Stripe → Developers → API keys → Create restricted key) with only Checkout Sessions: write. Never the full secret key. |
| `STRIPE_WEBHOOK_SECRET` | Stripe → Developers → Webhooks → Add endpoint `https://<kit>/api/stripe`, event `checkout.session.completed`; copy its signing secret (`whsec_…`). |
| `RESEND_API_KEY`, `KIT_NOTIFY_FROM` | to email each client's owner their enquiries and the replies to approve (resend.com, a verified sending domain, e.g. `Automaton <leads@automaton.llc>`; free plan 3,000 emails a month). Without them a client's drafts go to your Needs list through JARVIS. |
| `KIT_COPY_TO` | optional: blind-copied on every email to an owner, e.g. the business Gmail, so you see what went out. |
| `KIT_PUBLIC_URL` | optional: the address in the owner's links when it is not the Netlify `URL`. |
| `KIT_LEGAL_NAME`, `KIT_GOVERNING_STATE` | Automaton's legal name and state, as they should appear in the agreement. |

Have a lawyer read `lib/agreement.mjs` and the client-site privacy policy and terms (`../sitegen/copy.mjs`) once before the first real client: they're careful plain-language templates, not legal advice.

## Shipping a client site with the assistant, booking and follow-up

A client's site needs no code in the kit: its package, the assistant's facts and its booking link live on its client record, so a new client never means a new deploy. The three packages are `site` (form only), `bot` (assistant and booking) and `followup` (those, and JARVIS drafts the replies and reminders); `PACKAGES.md` says what each is, prices are Markus's.

```
node tools/ship.mjs --business tools/example-business.json --package bot --kit https://<kit>.netlify.app --client <client-id> --booking https://cal.com/<their-user>/<event>
```

That writes `out/ship/<client-id>/site/` (the live site, one widget script on every page when the package has the assistant, a booking link that opens in a new tab, a Content-Security-Policy that allows that one script from the kit and nothing else, a privacy page that says what the assistant and Cal.com do with what visitors type) and `admin.json`: the body to POST to `/api/admin/clients` with the admin key (`features` and `site`, which holds the facts written out of the same business record, the greeting, the booking link and the reminder wording). Nothing is sent. `bot` and `followup` need the client's own Cal.com event link, one Cal.com account per client; the build refuses without it.

- The kit stops answering for a package that lacks it: `/api/chat` and `/api/site` say 404 without the assistant, and no booking link is offered without booking. Changing a client's package is one admin call; the page picks up the assistant and its look from `/api/site`, but the booking link in the page itself and the Content-Security-Policy are built in, so adding the assistant or booking to a live site means rebuilding it with `ship.mjs`.
- Each client's Cal.com webhook posts to `/api/booking?site=<client-id>` and signs with a secret worked out from `CAL_WEBHOOK_SECRET` (`webhookSecretFor` in `lib/sites.mjs`), so every client's calendar has its own secret and none is stored.
- The feed tags every lead and booking with the site's name, its switches and its reminder wording, so JARVIS drafts follow-up only for sites whose package includes it, in that business's voice and signed by it (`../../../bridge/hub/sitekit.mjs`, patch in `bridge-patch/clientsites.patch`). A site without follow-up shows only as a line in the activity log.
- JARVIS's close flow (`bridge/hub/closing.mjs`) builds the live site with whatever package is on the client's kit record.
- Where the drafts go: a client's owner approves them on `/d/<token>` from an email, as long as the client has a `notifyEmail` and the kit has Resend set; otherwise (or with `followupTo: 'markus'`) they come to Markus's Needs list as before. Three failed emails put the draft on Markus's list as a P1. The Telegram channel is not built.

## Turning the owner email on

Checked 2026-12-08: `RESEND_API_KEY`, `KIT_NOTIFY_FROM` and `KIT_COPY_TO` are **not** set on the kit's Netlify site, so every client's drafts still go to Markus's Needs list.

1. resend.com: sign up, Domains, Add Domain. Resend recommends a subdomain (e.g. `mail.automaton.llc`) over the root domain; it gives DKIM and SPF records (`TXT` plus `MX` or `CNAME`) to add at the DNS host, normally verified within 15 minutes (up to 72 hours to propagate). automaton.llc's nameservers are NS1 (`dnsN.p04.nsone.net`), which is Netlify DNS, so the records go in Netlify, Domains, DNS. (resend.com/docs/add-a-domain)
2. Resend, API Keys: create one with **Sending access**, restricted to that domain.
3. `/Users/markus/jarvis/bin/jarvis-secret set RESEND_API_KEY` (hidden prompt).
4. `node tools/owner-mail-setup.mjs --from "Automaton <leads@mail.automaton.llc>" --copy-to markusbrown.automaton@gmail.com` is a dry run; add `--go` to set them on Netlify from the Keychain. Functions read new values from the next deploy, so redeploy.
5. `node tools/owner-route-check.mjs --owner <test address>`: turns the owner route on for the sample client with that address, sends one test enquiry, confirms from the feed that the kit chose the owner route, and restores the sample client as it was. Open the test inbox, copy the "Review and send" link from the email, then `node tools/owner-route-check.mjs --link <link>` checks the approve page (private, nothing sent, "I sent it" sticks). Remove the test enquiry with `node tools/sample-teardown.mjs --lead --go`. The same flow runs in process in `test/ownerroute.test.mjs`.

## Checked end to end in a browser (2026-12-07)

`node tools/ship-browser-check.mjs` (Playwright from `~/automaton-premium/qa/`, system Chrome; stand-in model, no key, no cost, Cal.com stubbed in the browser; shots in `/tmp/shipqa`) does what a real client goes through, without a deploy: creates a client through the admin function, runs `ship.mjs` against it for the `bot`, `followup` and `site` packages, posts the `admin.json` it wrote, serves the built site on its own address with the generated `_headers` (the Content-Security-Policy included) and the kit on another, then drives the site in Chrome at 1440 and 390 wide. 52 checks pass: the launcher is on the page, inside the viewport and 44px or more; the panel opens and fits (full screen on a phone); a question is answered through `/api/chat`; the booking button and the page's own booking link both go to the client's Cal.com address in a new tab; a lead sent from the widget reaches the feed tagged with the client; no sideways scroll on the home, services, contact and privacy pages; no Content-Security-Policy refusals or console errors; the form-only package shows no widget or booking link and `/api/chat` says 404 for it.

Local differences from live: the client's origin is written straight to its record because the admin call takes only `https://` origins, and Strict-Transport-Security is dropped because it is `http://localhost`. The kit itself is already live at https://automaton-kit-markus.netlify.app (read-only probes 2026-12-07: `/kit/widget.js` 200 with CORS open, `/api/site?site=automaton` answers, `/api/feed` and `/api/admin/clients` 401 without the key, an unknown site 404). A client site on a real address still needs that address in the admin call's `origins` and a deploy of the built `site/` folder, both Markus's.

## What it costs to run

The assistant is Claude Opus 5.5 at low effort ($4 per million input tokens, $20 per million
output). A reply reads about 1,500 tokens (the facts and the chat so far) and writes a few hundred,
so roughly 1 to 2 cents a reply; the default caps hold a site to 400 replies a day. Refusals
are re-run on another model server-side (`fallbacks: "default"`), so a visitor isn't left
without an answer. Netlify Functions and Blobs fit the free tier at small-business traffic;
check the plan's limits before a busy client goes live.

## Rules it keeps

- Answers only from the site's `facts`; a price or promise that isn't written there, it won't make.
- Never sends anything: leads and bookings wait for Markus, through JARVIS.
- No key or secret in the page; the functions hold them.
- Visitors are told it's an AI assistant. Their address is stored only as a salted hash.
