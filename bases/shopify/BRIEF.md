# Shopify dropshipping pilot

## What
A small Shopify store selling to the United States, stocked by one dropshipping supplier: one customer problem, one to three products that fit together. A pilot to prove that one product can be checked, sold, shipped and tracked properly before anything grows.

## Goal
First milestone: **one checked product, one working checkout, one order tracked through fulfilment.** Not a big imported catalog. After that, a decision on whether ads are worth testing, from the margin sheet's break-even CAC.

## Markus's answers (2026-12-07)
- Market: **United States**.
- Budget, month one before ads: **under $100** (Shopify plan, apps, sample orders). Ads are approved separately later.
- Niche: JARVIS suggested three; Markus picked **carry-on packing** (packing cubes + toiletry bag + cable pouch, as one kit).
- Store: **none yet**. Markus creates the Shopify account himself.

## How it works
1. **Problem and products**: one customer problem, one to three products that solve it together (light, not fragile, few or no sizes, low return risk, no regulated claims, no trademarks).
2. **Supplier**: compare suppliers for that problem (`SUPPLIERS.md`), Zendrop only if it fits. Verify product and shipping cost to the US, stock, delivery estimate, tracking, packaging, returns and permission to use the product images.
3. **Margin sheet**: `margin.py` gives contribution per order after supplier cost, shipping, payment fees, discounts and expected returns; break-even CAC; orders to cover the monthly Shopify and app costs. Figures from Shopify and the supplier for his account replace the estimates as they come in.
4. **Sample order**: Markus orders a sample to his own address (`SAMPLE_ORDER_PLAN.md`) to check quality, package contents, delivery time and tracking.
5. **Draft store**: an existing free theme, product page built for a phone (real details, variant/size guidance, believable delivery estimate, returns, support, one clear checkout button), approved media and verified claims only. Storefront stays password-protected (private mode) until Markus approves publishing.
6. **Order path test**: checkout → order record → supplier handoff (manual approval) → tracking → customer notification; then a cancelled order, an out-of-stock variant and a refund (`ORDER_TEST_PLAN.md`). Test orders through Shopify's test gateway or Shopify Payments test mode, which need a paid plan.
7. **Launch checklist**: `LAUNCH_CHECKLIST.md`, every item that costs money or goes public flagged for Markus's yes.

## Milestones
- [x] Opening questions answered (2026-12-07)
- [x] Margin calculator built and tested: `margin.py`, 11 tests, Shopify's published US fees dated 2026-12-07 in `shopify_fees.json`
- [x] Supplier checklist, sample-order plan, order-path test plan and launch checklist written
- [x] Three customer problems proposed with rough US costs (travel packing, pet hair, desk cables); Markus picked carry-on packing (2026-12-07)
- [x] Supplier comparison from public pages (`SUPPLIERS.md`, full research in `research/suppliers-2026-12-07.md`): CJdropshipping leads (free app, US warehouses, manual review by default); DSers backup; Zendrop, Spocket, Syncee, AutoDS don't fit the under-$100 month
- [ ] Real kit costs from the supplier for his account: three items from ONE US warehouse in one parcel (CJ pages are behind a human check JARVIS doesn't complete); then one supplier and the products chosen
- [ ] Margin sheet filled with the supplier's real figures for his account (`data/pilot.json`)
- [ ] Sample order: charge shown, Markus's yes, ordered, checked on arrival
- [ ] Markus creates the Shopify account; plan choice and its charge shown to him before he picks it
- [ ] Draft store in preview (password on): free theme, one product page checked on a phone
- [ ] Order path tested: test order, manual supplier handoff, tracking, notification; cancel, out-of-stock and refund cases. Results in `TEST_RESULTS.md`
- [ ] Launch checklist complete; Markus approves publishing

## Rules
- Nothing published, bought, subscribed, connected or switched on without Markus's yes in chat: store publishing, Shopify plan, paid apps, domain, sample orders, ads, live payment settings, automatic fulfilment, OAuth or app connections. Show the charge first.
- Markus enters every payment and banking detail himself.
- Any trial or discount (including Shopify's "$1/month" offer and anything seen in a video) is unconfirmed until it appears in his own checkout. The margin sheet uses full prices until then.
- Product claims only from the supplier's spec sheet and what the sample shows. Product photos only if the supplier's terms allow it, or our own photos of the sample.
- Manual supplier approval first. Automatic fulfilment only after the cancel, out-of-stock and refund tests pass, and only with his yes.
- Figures are dated and sourced; estimates are labelled.
- His business data and exports stay in `data/` (git-ignored). No keys or logins in git.
- Kept separate from the Amazon stream.

## Status
2026-12-07: Stream set up. Markus: US market, under $100 for month one before ads, wants three niche options, no store yet. Shopify's published US figures (seen 2026-12-07, shopify.com/pricing): Basic $39/month ($29 billed yearly), Shopify Payments online 2.9% + 30c, 2% extra on a third-party gateway; trial page says 3 days free, pricing page says "then $1/month for 3 months" (unconfirmed until it appears in his checkout). Shopify's test-order page says test orders need a paid plan, so the test order comes after he picks one. Margin calculator built and tested on illustrative figures; supplier research for three candidate problems is under way.

2026-12-07 (later): Markus picked carry-on packing. Supplier comparison written from public pages: CJdropshipping is the lead (free app, US warehouses, review-and-pay each order by default, custom packaging from one unit); gaps are its prices (behind a "verify you are human" page), its image licence and its exact damage-claim window. DSers/AliExpress is the backup, but a three-item kit there would come from three sellers in three parcels. Zendrop doesn't fit month one ($29/mo to link products, samples only on paid plans). Kit margin on cost brackets (estimates, `fixtures/travel-kit-scenarios.json`): at $39 the kit leaves about $21 / $15 / $9 per order at $13 / $19 / $25 landed cost; at $25 landed, $45 brings it back to about $14. Next: real CJ figures, then the Shopify trial (only 3 days free, so start it once the supplier figures hold up).
