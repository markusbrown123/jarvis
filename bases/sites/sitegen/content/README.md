# Content step of the sitegen formula

Runs between "facts in" and "site out". For every niche (HVAC, roofing, plumbing, electrical, real estate agent) it turns what customers
actually say into the site's words, and gives the site real photography with its licences recorded.

```
research/<niche>.md|json   what customers praise, fear, ask and say, with sources → a content pack
imagery.mjs                free-licence stock photos (Pexels; Unsplash with a key) → assets/photos + credits.json
build-researched.mjs       sitegen build + stock photos + enrich.mjs (the pack becomes pages)
verify.mjs                 1440 / 768 / 390 renders and checks (blank gaps, stretched or low-res images, contrast, avatars, lorem)
```

## 1. Research a niche (read only)
- Sources: public Google Maps reviews of the top local competitors in two or three markets (`gmaps-read.mjs "<trade> <city>" --tag <niche>`),
  Reddit threads, public Facebook/Instagram pages where they load without a login, and sourced industry material for facts.
- Raw reads go to `out/research-raw/<niche>/` (not in git). Site copy is written from themes, never from the reviews themselves.
- Output: `research/<niche>.md` (insights, sources read and blocked, what is weak) and `research/<niche>.json` (the pack: hero promises,
  trust strip, how-it-works, FAQ, per-service detail, emergency or booking flow, proof themes, seasonal lines, objections).
- Rerun per niche about every quarter, or when a client's market differs a lot (hail belt vs snow belt, Miami vs Charleston).

## 2. Imagery
- `node sitegen/content/imagery.mjs search <slug> "<query>" ...` reads Pexels (headless, signed out), reads each photo's own JSON-LD for the exact
  pixel size, photographer and licence, drops anything under 2400 px wide, portrait, watermark/logo/illustration keywords or generic-face
  descriptions, then writes `out/imagery/<slug>/contact.png`. A person looks at it and writes `picks.json` (the last gate is taste).
- `node sitegen/content/imagery.mjs fetch <slug> picks.json out/imagery/<slug>` downloads the picks at 2000 px, checks the real width,
  and writes `credits.json` (photographer, page URL, licence) beside the photos and into `sitegen/content/sites/<slug>/credits.json`.
- Samples use stock only. For a real prospect, the business's own Google Places photos may be used in the preview (the finished site is given
  back to that business); that goes through the lead engine's capped, logged Places call, never from here.
- Unsplash: pages sit behind an anti-bot challenge a headless browser cannot pass. Set `UNSPLASH_ACCESS_KEY` (free, https://unsplash.com/developers)
  and `search` queries the API as well.

## 3. Wire it in
`sitegen/content/sites/<slug>/{business.json,cfg.json}` + `research/<niche>.json` + `credits.json` →
`node sitegen/content/build-researched.mjs <slug>` → `out/samples-researched/<slug>/`.
`enrich.mjs` swaps the hero promise, adds the trust strip, how-it-works, proof block (sample only: rating figures and themes, labelled as
illustrative), FAQ and fast-help band to the home page, and writes `/services/<slug>/`, `/faq/`, `/emergency/` (or `/book/`) and `/credits/`.
It never touches sitegen itself and shows everything without JavaScript.

## 4. Verify
`node sitegen/content/verify.mjs out/samples-researched/<slug> out/samples-researched/<slug>-shots` then `node --test sitegen/content/*.test.mjs`.
