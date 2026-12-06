# Who to contact first, and how they are ranked (2026-12-06)

Markus makes every call and email himself. Nothing here contacts anyone. `ranked.csv` (this folder, never in git) is the output;
`rank.mjs` makes it; `rank.test.mjs` checks the formula.

```
node bases/sites/leads/rank.mjs --legacy ~/research/merged-leads.csv --states NJ,PA,FL,TX --check 400
# also reads the lead engine's own store (~/.jarvis/leads) once the Google key is in; options at the top of rank.mjs
node --test bases/sites/leads/rank.test.mjs
```

## 1. What was done before, and what happened

| Piece | What it did | Worked | Did not |
|---|---|---|---|
| Lead database (Supabase `leads`) | 40,858 rows (live count, per `~/research/lead-swap-report.md`, 24 Oct) | Imported from 7 CSVs: 88,742 rows in, 48,838 unique phones after dedupe (`~/research/_report.json`) | Almost no website data: only 3,119 of 48,838 have a Website value, 4 have an email. An empty Website means "never checked", not "no website". Most files (`30k.csv`, the `dfs` rows, 27,534) have no website column at all. |
| Scanner priority score (`netlify-deploy/scanner.html`, ported in `~/research/merge.mjs`) | Authenticity, reachability, locality, opportunity, review strength, fake-risk | Good at throwing out junk: 680 rows flagged fake risk 40+, phone-format and area-code checks, duplicate phones | Ranks by review count, not by fit. The top 10 were a pawn shop, auto-repair and tyre shops (reviews 927 to 2,968). The "top 300" had almost no trades. Businesses with 1,000+ reviews are the ones least likely to need us. |
| `score_lead()` SQL (`20260507_lead_engine.sql`) | Phone +18, high-intent trade +22, no website +22, small review bonuses | Trade words and phone presence are sensible | Website is null for nearly everyone, so the +22 almost never fires; review tiers stop at 50. |
| Lead engine (`bases/sites/engine`, run by `bridge/hub/leadengine.mjs`) | Places search, own-website check, score with reasons, shortlist 25, call batches of 2-3 | The design is the right one: real website check, chain/DNC/contacted filters, reasons in words, request cap with logged cost, 9 tests pass | **Never run.** `~/.jarvis/leads/leads.json` is `{}`: the Google Places key was never added (Needs item `leads:key`). Its score is need-heavy, has no years-in-business or owner signal, and treats every trade the same beyond ticket size. |
| Old CSV data quality (trade rows only) | 7,062 rows in the 5 trades present (electricians 1,891, plumbers 1,698, landscapers 1,426, HVAC 1,200, roofers 847); median 15 reviews | Plenty of trade rows in NJ/PA/FL/TX | **Zero paving or sealcoating rows.** Listings are about Apr 2026, so some are closed. The same name in 3+ cities (e.g. "Garcia Brothers Roofers LLC") and generic names ("Heating & Air Conditioning", 21 rows) are networks or duplicates. |

I did not open automaton.llc's manager or caller pages: the repo and the CSVs answered the question.

## 2. Better prospecting: what the research found

Reddit could not be read: the fetch tool refuses reddit.com and searches returned no threads (same as `RESEARCH.md`). No Reddit figure is quoted below.
If Markus pastes a thread (r/agency, r/smallbusiness, r/webdev, r/Entrepreneur), it can be folded in. Searches to try there:
"cold call contractors website", "no website HVAC", "web design local trades pricing".

**How many have no website (the market is real, but a blank field is not proof).**
- Clutch survey, 5 Aug 2025: 17% of small businesses have no website (self-reported). clutch.co/resources/state-of-small-business-websites-2025
- Google Maps listings with an empty website field: 35.9% of 2.78M listings (Leadity, Q3 2026); 42.9% of 18.4M US listings (CUFinder, Sep 2026); 41.9% of 28M US listings (Primavera, Nov 2026), **but only 21.6% among businesses with 5+ reviews**, and 51.8% in rural counties against 40% in metros. All via dev.to/maptosite "Five sources say 17% to 43%". Vendor numbers; they count a blank field, which includes Facebook-only businesses.
- Meaning for us: roughly 1 in 5 established trade businesses has no site. Reviews filter out dead listings, so the review floor in the formula is right.

**Free or cheap sources beyond Google Places.**
| Source | What it gives | Limit |
|---|---|---|
| Texas TDLR files (`Lteecele.csv` electricians, `ltairref.csv` A/C), daily CSV, free | Business phone on 14,058 of 14,072 electrical contractors | **0 of 20,478 A/C contractors have a phone or address** (third-party count, nearbyhome.pro) |
| Florida DBPR `CONSTRUCTIONLICENSE_1.csv`, weekly, free | Name, DBA, address, **original licensure date** (gives years in business), expiry | No phone or email (aridalia.com, jaymountconsulting.com). Join to Places by name and city. |
| NJ (DCA, `13VH` home-improvement numbers) and PA (Attorney General HIC registry) | Look-up of one business | I found no bulk download for either; PA has no state HVAC licence (gettradebridge.com) |
| Meta Ad Library (facebook.com/ads/library) and Google Ads Transparency Center (adstransparency.google.com) | Whether a business runs ads, by name or domain, no login | One business at a time; check only the top 50. A business paying for clicks to a weak page is the best pitch. `rank.mjs --ads file.csv` takes `phone,ads_active`. |
| Own-website check (engine `sitecheck.mjs`, free) | none / Facebook-only / parked / weak / ok | `--check N` runs it. It cannot tell bot-blocking from broken: in a 12-site sample, 7 of the ones it called "broken" were up (4 answered 403/429). Treated as unknown. |
| City permit portals (Miami-Dade open data, OpenDataPhilly L&I, NYC DOB via Socrata) | New-construction and multifamily permits: developer prospects | Owner and applicant fields vary by portal; not tested. |
| Texas TREC `trecfile.zip` (agents, free) | Every licensed agent and broker | Whether it holds phone or email is unconfirmed. FL DBPR real-estate files carry no phone for most boards. |

**Cold calling numbers (vendor blogs, not independent; treat as rough).** About 2.7% of dials end in a meeting or opportunity; a live person is reached on about 5.4% of dials; home services connect about 4 to 5% off-season. One lead-tool vendor says a web agency needs 150 to 300 qualified leads a month for 5 to 10 clients (3 to 5% close from pre-qualified no-website prospects) (getmapleads.io, a seller of leads: biased). Practical meaning: a call list of 100 good names is about one day of calls, and 1 to 3 clients per 100 is a fair planning number until Markus has his own.

**Pitch angle from the existing research (`bases/sites/RESEARCH.md`):** in a ProRemodeler study of 450+ home-service companies, 95% did not answer a web lead within five minutes. Owners pay for the phone ringing, not for the site.

## 3. The formula (0-100)

A person gets a score only if they pass the filters; then six parts add up.

| Part | Max | Rule | Why |
|---|---|---|---|
| Need | 35 | No website 35; Facebook/directory only 32; parked 30; weak site 12 + 5 per problem (max 28); **site not checked 14**; has a site, unchecked 8; checker could not load 14; good site 3 | The biggest lever, but only when verified. Unknown must not score like "none", or the old mistake repeats. |
| Value | 25 | Reviews: 40-149 = 19, 15-39 or 150-399 = 15, 5-14 = 9, 1-4 = 4, 400+ = 8, none = 0. Rating: 4.5+ = +6, 4.0-4.4 = +3, under 3.8 = -8 | Real and busy but not big. 400+ reviews usually means someone already runs their marketing. |
| Trade | 10 | High-ticket (roofing, HVAC, plumbing, electrical, paving) 10; landscaping 6 | One extra job pays for the site. |
| Years | 8 | 3+ years 8; 1-2 years 4; under 1 year 1; **unknown 4** | Needs the licence join (FL `Original Licensure Date`); engine field `yearsInBusiness` is read when present. |
| Reachable | 17 | Valid phone 8; name looks owner-run ("'s", "& Sons", "Brothers", "Family") +3; owner name on record +4; email +2 | Owner on the phone shortens the call. |
| Ads | 5 | Running ads and the page is weak or missing | Money already spent on clicks that go nowhere. |

Taken off: the same name on 3+ listings -12 (a network, not one owner).
**Left out entirely:** closed, no phone, toll-free, on the Do-Not-Call list, already called, chain or franchise (engine list), old scanner fake risk 40+, outside the US, generic listing names, trades outside the first six (HVAC, roofing, plumbing, electrical, landscaping, paving) unless `--all-categories`.

**Tiers:** A 70+ (website verified missing or weak: call first); B 55-69 (good business, website unverified: check, then call); C below.
Nothing unverified can reach A, because the best unverified score is about 64.

## 4. Result of the first run (legacy CSV, NJ/PA/FL/TX, 400 websites checked)

Of 48,838 rows, 1,311 are real candidates in the six trades and four states; the 500 best are in `ranked.csv`: **34 tier A, 466 tier B**. The 34 are mostly Facebook-only trades (43 Facebook-only in the top 500, e.g. Stan's Plumbing in Plainfield NJ, 146 reviews). Of the top 100: TX 51, FL 27, NJ 13, PA 9, a spread across plumbing, electrical, landscaping, roofing and HVAC. 427 of the 500 still have an unknown website, so most of B is "good business, go and look first": each row says what to verify.

## 5. Not done / needs Markus

- **Google Places key is still missing.** Nothing new is searched until he adds it (Needs item `leads:key`). The weekly cap is 30 requests; by Google's price list (Text Search Enterprise $35 per 1,000 after 1,000 free a month; Pro $32 per 1,000 after 5,000 free: developers.google.com/maps/billing-and-pricing/pricing) that is about 130 requests a month, inside the free 1,000, so it should cost close to $0. I could not check his billing account. No Google money was spent.
- Paving is missing from the old data: the engine needs the key to find it.
- Licence-file join (years in business, owner name) is described, not built.
- Real-estate agents and developers: the same filters apply, but the score would change (active listings and weak or template personal site replace need; listing-photo quality supports the walkthrough pitch). Sketched here only; no agent or developer data was ranked.
- Outside the six trades, ranking needs `--all-categories`.
- Before calling out of New Jersey, check that state's business-line calling rules (engine README); the file lists the state in every row.
