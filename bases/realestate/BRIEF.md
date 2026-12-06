# Real estate AI video walkthroughs

## What
Turn a listing's photos (and floor plan) into a smooth video walkthrough with a voiceover, for real estate agents: a clip they can put on the listing, on Instagram and on YouTube. Sold per listing, or monthly to a busy agent.

## Goal
One paying agent. Before that: three test listings, and a delivery time of under a day per listing. Price is set after the tests, once the real cost per listing is known.

## How it works
1. **Intake**: photos, address, the listing's own facts (beds, baths, size, features), the agent's branding.
2. **Shot plan**: the order of rooms, and a camera move for each photo.
3. **Motion**: each photo becomes a few seconds of camera movement — an image-to-video model, tried on the same photos side by side first (cost per clip, realism, whether rooms stay the same room).
4. **Edit**: stitch, colour, captions, the agent's branding, music (licensed or generated only) — `ffmpeg`.
5. **Voiceover**: a script from the verified facts only; ElevenLabs, whose key stays in the Keychain.
6. **Deliver**: 16:9 and 9:16 cuts and a thumbnail, to the agent for approval. Nothing is posted before they've approved it.

## First milestones
- [x] 10 photos of one property → a 30-second clip, from two or three models, compared — harness built and run; the free control clip is rendered, the three paid models are costed but need a key (see `MODELS.md`, `out/demo-001/scorecard.md`)
- [x] Higgsfield as a provider in the harness — from its official API docs (docs.higgsfield.ai; keys from cloud.higgsfield.ai; write-ups disagree on its auth and endpoints, so go by the docs), add it to `compare.py` and `MODELS.md` beside the others — its own DoP model, and Kling or Seedance through it if its catalogue has them, which could let one Higgsfield key stand in for the fal and Runway keys — costed per 30 s listing, and dry-run tested; no paid call until Markus has put the key in the Keychain and said go. Done 2026-10-26 from its official SDKs (MODELS.md): `higgsfield:dop-turbo` / `dop-standard`, tested against a stand-in server; the price per clip is `HF_USD_PER_CLIP` from his plan, and with it unset nothing is sent
- [ ] Re-run `compare.py` on real photos with a second model and fill in the quality half of the scorecard — 2026-12-06: Runway Gen-4 Turbo is done on Penfield shots 1/3/4 (opening SSIM 0.86-0.92 vs 0.99 control, nothing flagged, $0.75 spent; marks in `RESULTS.md`); Higgsfield now runs from its logged-in CLI as `hf:<model>` backends with free credit quotes (`MODELS.md`: Kling 3.0 Turbo 13.5 credits for the 3-shot trial, 45 for 30 s, of the 554.8 on the account), spend ledger `spend.jsonl` and job-id resume are in; what's left is the Higgsfield trial itself (needs Markus's go and `HF_USD_PER_CREDIT`) and his eyes on the clips (waiting on Markus)
- [x] Snap shot durations to whole seconds — ten 3s shots bill 30s not 35s: Kling $3.92 → $3.36, Runway $1.75 → $1.50 (Seedance's 4s minimum means fewer, longer shots instead) — done: `shotplan.py` plans whole seconds, and Seedance gets a seven-shot plan ($7.26, was $9.68)
- [x] Run the three-shot capped trial on Runway (done, $0.75 spent incl. two lost clips; see ledger). Same trial on Higgsfield, `python3 compare.py --listing listings/penfield-test.json --photos photos/penfield --backends kenburns hf:kling3_0_turbo hf:grok_video_v15_lite --shots 1 3 4 --max-spend 1` (23 credits, about $1.10 at $0.049/credit; needs Markus's yes) — original line: (`preflight.py` prints the command; about $0.45 Runway, $1.01 Kling, $3.39 Seedance; Higgsfield at `HF_USD_PER_CLIP` per clip) — also the first proof the paid requests are accepted
- [ ] Render the 9:16 cut with its own camera move instead of centre-cropping the 16:9 one (`motion.py --portrait` already does this; `edit.py` doesn't use it yet)
- [x] `walkthrough` script: a folder of photos in, an MP4 out — `walkthrough.py`, with a review page
- [x] Automated delivery: a listing's photos dropped in its folder → shot plan, motion, edit and QC run on their own → a review page for Markus to approve before anything goes to the agent — `inbox.py`, run by JARVIS every five minutes from ~/RealEstate/Inbox, onto his Needs list
- [ ] Voiceover: a script from the listing's verified facts only, read by ElevenLabs (key in the Keychain), mixed into both cuts
- [ ] A sample reel for outreach, from photos Markus has the right to use
- [ ] Interactive property tours on a website (Markus, 2026-12-06): clients look through a full building in the browser, built on his Higgsfield connection (MCP link, as in his Holopoint work); first write down what the connection can generate (stills/video per room, walkable or click-through) and a click-through tour page in the site kit from the Penfield set — needs the Higgsfield link/account details and his reference images
- [ ] Lead scanning: a repeatable way to find agents/listings that would pay for a walkthrough (new listings with few photos or no video, in one town), output as a list for Markus to contact
- [ ] Eyes-on `review.py` strips for the Penfield control (Runway strips marked provisionally by JARVIS 2026-12-06; Markus to confirm on the mp4s) (`out/penfield-test/review/`) once a model clip exists beside it
- [ ] A list of 20 local agents (Markus does the contacting)
- [ ] Price and terms
- [x] Agent booking page: the sample, what's included, and a 15-minute demo call booked through the same scheduler as the Automaton site — built in the site kit (`bases/sites/kit/public/walkthroughs/`); its sample is made from illustrations until the reel exists, the price goes on once it's set; live when Markus puts the kit up
- [x] Agent question bot on that page: price, turnaround and what to send, answered from the price sheet, handing off to a booking — the site kit's assistant, from `bases/sites/kit/sites/walkthroughs.mjs`
- [ ] Outreach drafts: a short personalised first email for each agent on the list, held for Markus (never sent)

## Rules
- Facts come from the listing and the agent. No invented sizes, features, views or neighbourhood claims.
- The property is shown as it is: no added rooms, no hidden defects. Anything virtually staged or AI-made is said to be, to the agent and wherever the platform or MLS requires it.
- Client photos and details stay out of git (a client folder outside the repo).
- Nothing is sent to an agent or posted without Markus.

## Status
2026-12-06 — Runway trial scored on real photos (clean, $0.75 incl. two lost clips); Higgsfield CLI wired as `hf:` backends with free credit quotes, spend ledger and resume-by-job-id added; next is the Higgsfield trial (23 credits) on Markus's go, and his eyes on the clips.

2026-10-26 — Higgsfield wired in (its official SDKs' protocol, tested against a stand-in), one command from photos to both cuts, and an inbox JARVIS renders on his own; the agents' page and its assistant built in the site kit. Waiting on Markus: the Higgsfield key and per-clip price, photos he has the right to use, and putting the kit live.

## From Markus
- 2026-12-06: 2026-12-06 Markus confirmed: Higgsfield Plus, monthly billing, 59 dollars a month for 1200 credits, so one credit costs about 4.9 cents. Use this as HF_USD_PER_CREDIT when costing Higgsfield clips; price each model as credits from `higgsfield generate cost` times 0.049. Runway is one cent a credit. Compare cost per finished listing across both and prefer the cheaper model that passes QC. Use the Higgsfield credits already paid for first, since the subscription is a sunk monthly cost.
- 2026-12-06: 2026-12-06 Markus: BE SMART WITH MONEY. Work toward real clients and reusable assets; track and log ALL spend; learn and save what makes 4K high-quality videos, walkthroughs, renders and websites cheaper. State now: Runway key valid (4925 credits, one cent each); Penfield trial done (Gen-4 Turbo, 3 shots, clean, opening SSIM 0.86-0.92 vs 0.99 control); actual spend 0.75 dollars vs 0.45 planned because an interrupted run billed two clips that were never saved. Higgsfield is now a logged-in CLI (~/.npm-global/bin/higgsfield, Plus plan, 554.8 credits, Private workspace) with no API key, so wire it as a CLI backend (higgsfield generate cost for the price before each call, generate create, generate wait). It also has video_upscale and bytedance_video_upscale for 4K. Python SSL fixed via SSL_CERT_FILE=certifi. DO NEXT, free work only unless noted: (1) spend ledger: every paid call appends a line to bases/realestate/spend.jsonl (date, vendor, model, shot, estimated cost, actual credits, job i
- 2026-12-06: Markus Dec 6: keep building continuously. Only text him when a Terminal command, a sign-in or an API key is unavoidable, with exact steps. Free-tier work only until he provides a key.
- 2026-12-06: Markus Dec 6 gave two Zillow listings to use as practice and sample photos (he says fine, finished work goes back to the client): 90 Furman St APT 1010 Brooklyn NY 11201 (zpid 2079500609) and 117 Ridge Rd Rumson NJ 07760 (zpid 39365240). Zillow blocked plain fetch before, so get the photos through his signed-in Chrome if possible, save to ~/RealEstate/Inbox, and build free-tier walkthrough and explorer samples, no paid calls.
- 2026-12-06: 2026-12-06 Markus's reference images are in bases/sites/references (IMG_3474-3477): interactive building sites, hover a floor, isometric cutaway floor plans with unit pins, room photo views, Book a Call, made with Higgsfield. A product tier beyond the video walkthrough: an interactive property/building explorer page. Details in the automaton brief.
- 2026-12-06: 2026-12-06: Markus wants real-estate clients to be able to look through full buildings on a website (interactive property tours), built on the Higgsfield connection he has used in his Holopoint game work (an MCP link), and he will upload reference images he likes. He wants focus on real clients, outreach and lead scanning, not on how JARVIS looks. Nothing sent without his yes.
- 2026-11-10: Nov 10: Markus supplied a test listing: 117 Ridge Rd, Rumson NJ 07760 (Zillow zpid 39365240; off market, 5 bd, 7 ba, 6,048 sqft, built 2006, 2.06 acres, 38 photos, source MoreMLS). Use its photos for INTERNAL comparison tests only, kept in a client folder outside git; not for outreach or posting, since the photos belong to the listing agent/photographer. Facts for any voiceover come from the listing only.
- 2026-11-10: Nov 10: Markus wants the Higgsfield video walkthrough implementation finished and deliverable to real estate clients. Build the full walkthrough pipeline (folder of photos in, MP4 out) as far as possible without paid keys; flag precisely what keys or photos are needed from him.
- 2026-10-26: Use Higgsfield for the walkthrough videos. Focus on real estate and premium client websites, with setting up bots, meetings and automation.
