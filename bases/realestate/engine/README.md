# Luxury real estate lead engine

Finds luxury real estate agents and brokerages with full-floor or high-end listings and weak
marketing, picks the best 25, builds each a preview pitch page, and hands Markus 2–3 at a time to
call, with a call sheet for each. It is the trade-business engine's sibling (`../../sites/engine`):
same store, capped Places search, shortlist, batches, outcomes and calling hours; its own query,
score, site read and preview. JARVIS runs it (`bridge/hub/reengine.mjs`).

```
discover (Google Places) → read their home page → score → shortlist 25 → preview pages → batch of 2–3 → Markus calls → outcome
```

## Turn it on

Nothing is searched or spent until Markus says so: "Jarvis, set up the real estate leads"
(`leads_setup` with engine `realestate`; towns default to New Jersey, New York, NY and
Philadelphia, PA, or name others). `leads_search_now` (engine `realestate`) runs a search now;
`leads_status` reports both engines. Settings live in `~/.jarvis/leads-realestate/engine.config.json`
(`areas`, `armed`, `maxRequests`, `shortlistSize`, `batchSize`). Uses the same Google Places key.

## What it costs

Only discovery spends: one Places Text Search request per 20 results, about $0.035, capped per
search (default 30 requests, so at most about $1) and logged with its cost in `log.jsonl`. With
the three starting towns and two queries each, a full search is at most 18 requests. Reading
sites, scoring, previews and batches are free.

## The score

Price tier (0–40, from prices on their own home page, else an estimate from the market, capped
at "high") + active listings visible on the home page (0–25) + weak current marketing (site up to
25, no video 15) + a little for fit. A big brokerage is marked down (it has its own marketing
team). Every point has a reason in words; the top ones go on the call sheet.

## The preview

`index.html` plus a copy of the kit's property explorer (the fictional Aurelle Tower, illustrated
placeholders; the booking widget is removed so a preview never calls the kit). The sample
walkthrough is the AI-made demo house, labelled; **until its approved cut is at
`~/RealEstate/Sample/walkthrough-16x9.mp4`** (optional `poster.jpg`; or `RE_SAMPLE_DIR`) the page
says it is on its way, and previews upgrade by themselves when the file appears. Never a zoom or
crossfade draft, and never a listing photo: nothing is taken from their site or any portal, and
the kit's `explorer/walk/` (real listing photos) is never copied.

## Rules it is built around

- A person makes every call. The engine never dials, texts or emails; the preview is sent only by Markus, where they agreed.
- Calls in the business's own hours, Mon–Fri 8–6, Sat 9–1 (shared with the trade engine).
- Do Not Call is recorded at once and goes on both engines' lists, so the number is never shortlisted again.

`npm test` (from this folder) and `node --test bridge/test/reengine.test.mjs`: no network.
