# Photo sources beyond Zillow

`python3 photosource.py "<address>" [--json] [--offline] [--out DIR] [--probe-portals] [--page URL] [--download]`
prints this table for one address and fills in what it can get legitimately. Offline mode makes no network calls.
Tests: `python3 -m unittest tests.test_photosource` (offline, mocked).

Claim status: **verified <url>** = I read the sentence on that page; **partly** = secondary source or only part read; **unverified** = general rule, not read at the source.
Listing photos are owned by the photographer / listing broker. Nothing here is legal advice.

## Recommended order for a real client job

1. **The listing agent sends their own MLS/photographer originals** (full size, 25-60 photos), with a one-line email OK to make a derivative walkthrough. This is the product's default path.
2. Brokerage / agent site page for the address, only with the agent's OK (`--page URL` reads its og:image).
3. Portals (Redfin, Realtor.com, Zillow, Homes.com, Trulia): Markus looks by hand in his signed-in browser to see what exists and to tell the agent what is missing. Do not download for reuse without the agent's OK.
4. Filler/context only, no permission problem: **USGS NAIP aerial** (public domain), county tax/GIS facts for the script, Wikimedia Commons if there is a landmark nearby.
5. Do not put Google imagery (Street View, satellite, screenshots) into a delivered video.

## Sources

| # | Source | How the script gets it | Gives | Cost / key | Use allowed | Claim |
|---|---|---|---|---|---|---|
| 1 | Listing agent / seller | manual (ask) | full-res originals, 25-60 | free | Best. Written OK from the agent that we may make a derivative video; fine for their walkthrough, outreach samples need explicit OK | unverified (practice) |
| 2 | Brokerage / agent site | manual link; `--page URL` reads og:image/JSON-LD if robots.txt allows | usually the full MLS gallery | free | MLS/IDX terms: only with the listing agent's permission; not for outreach samples | unverified |
| 3 | Redfin | manual (no stable address URL) | ~50 large photos | free | ToS: no automated crawl/query "for any purpose"; personal, non-commercial; no redistribution | **verified https://www.redfin.com/about/terms-of-use** |
| 4 | Realtor.com | manual; probe refused (robots.txt legal notice) | ~50 large photos | free | robots.txt notice: scraping unauthorised without written permission from Move Sales, Inc. | verified https://www.realtor.com/robots.txt (terms page itself: unverified, fetch blocked) |
| 5 | Zillow | manual; probe refused (robots.txt disallows the address path) | ~50 large photos, bot-walled | free | ToU: no automated queries/scraping/captcha bypass; copying only by hand and personal use | partly: ToU wording via search summary of https://www.zillow.com/z/corp/terms/ (direct fetch 403); robots verified https://www.zillow.com/robots.txt |
| 6 | Homes.com | manual; bot wall (403 even on robots.txt) | large gallery | free | assume listing-photo rule; do not automate | unverified (terms 403); wall observed on https://www.homes.com/robots.txt |
| 7 | Trulia | manual | same feed as Zillow | free | assume same as Zillow | unverified (terms 403) |
| 8 | Monmouth-Ocean MLS (MOREMLS) | manual | source of truth; members only | n/a | only the agent can pull originals | partly: exists, owned by Monmouth Ocean Regional REALTORS (https://monmouthoceanrealtors.com/); consumer-search URL/terms unverified. **moremls.com is a Missouri MLS, not NJ** |
| 9 | GSMLS public site | manual | gallery, northern NJ counties only; likely nothing for Rumson | free | MLS rule; mlsnj.com robots.txt is `Disallow: /` | partly (coverage from search of https://www.gsmls.com/; robots verified by fetch) |
| 10 | Google Street View Static API | **needs key** `GOOGLE_MAPS_API_KEY`; never called by the script | 640x640 exterior, one angle per call | key from https://console.cloud.google.com/google/maps-apis; billing-enabled project; free 10,000/mo, then $7.00 per 1,000 | **Do not use in deliverables.** ToS: no scraping/storing/rehosting/bulk download outside the Services | partly: price https://developers.google.com/maps/billing-and-pricing/pricing; clause 3.2.3 via search summary of https://cloud.google.com/maps-platform/terms |
| 11 | Google Maps Static satellite | **needs key** (same); never called | 640x640 (scale 2: 1280) aerial | free 10,000/mo, then $2.00 per 1,000 | same: do not reuse; no derived content | partly: same pages + https://www.google.com/intl/en_us/help/terms_maps/ ("mass download", "redistribute") |
| 12 | Mapillary | **needs key** `MAPILLARY_TOKEN` (called only if set) | 0 to a few dozen street frames, <=2048 px | key from https://www.mapillary.com/dashboard/developers; free-ness unverified | CC BY-SA, attribute the contributor; ShareAlike may attach to derivatives, get advice | verified https://www.mapillary.com/terms (CC BY-SA); free key unverified |
| 13 | USGS NAIP aerial (TNM ImageServer) | **fetched, no key** (exportImage URL from the geocoded point) | ~0.6 m/px orthophoto; context shot | free | Public domain; credit "U.S. Geological Survey" requested | partly: https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits (USGS-authored data public domain; NAIP not named on that page) |
| 14 | USGS EarthExplorer | manual (download needs a login; the script never logs in) | NAIP + historic aerials | free account | public domain as above | partly (login requirement unverified) |
| 15 | OpenStreetMap / Esri World Imagery | manual link | OSM: map only. Esri: recent aerial | free to view | OSM ODbL, tile server forbids bulk/offline use, needs real User-Agent. Esri imagery is not public domain: view only | OSM verified https://operations.osmfoundation.org/policies/tiles/; Esri unverified |
| 16 | Wikimedia Commons geosearch | **fetched, no key** | files near the point (landmarks); usually 0 for a house | free | free-licensed or public domain per file; read each file page and credit as it says | verified https://commons.wikimedia.org/wiki/Commons:Licensing |
| 17 | Monmouth County Tax Board (OPRS) | manual | MOD-IV facts, tax map | free | public records, facts; no photos | partly (portal exists; terms unverified) |
| 18 | Monmouth County Property Viewer | manual | parcel outline + facts | free | open-data hub; licence not read | partly |
| 19 | Rumson Assessor / construction office | manual | property card, maybe sketch/photo; permit plans by request | free / OPRA | public record; copies of plans may be architect-copyrighted | partly (office page exists; contents unverified) |
| 20 | Web image search | manual link | thumbnails, finds hosting pages | free | results not licensed; find the owner, ask them; do not scrape | unverified |
| 21 | Google Maps in a browser | manual link | look at the street | free | look only, no screenshots into deliverables | partly (https://www.google.com/intl/en_us/help/terms_maps/) |

## Script rules (all enforced in `photosource.py`)

- No paid calls. Google is never called, even if a key exists. Mapillary is called only if `MAPILLARY_TOKEN` is in the environment or Keychain; keys are never printed or written (the output shows `YOUR_...` placeholders).
- robots.txt is read per host (wildcards supported); 401/403 on robots.txt counts as no access; a legal notice inside robots.txt is honoured too. Page fetches (`--page`, `--probe-portals`) are single, never retried; 403/429/captcha is recorded as blocked and we move on.
- Documented machine APIs (Census geocoder, Wikimedia API, USGS ArcGIS REST, Mapillary Graph) are called without the robots check because their robots.txt files are written for page crawlers (Wikimedia's disallows `/w/`, USGS's returns an error page); they get the clear User-Agent, a 1.5 s per-host gap and one request each. Wikimedia API etiquette: verified https://www.mediawiki.org/wiki/API:Etiquette.
- Gaps / caveats: the Census point is interpolated along the street, so the NAIP frame centres on the road, not the roof (see the live run). NAIP's first render of an area can take ~25 s.
- Output under `out/` is git-ignored. Client photos never go into git.
