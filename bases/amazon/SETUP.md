# Setup: account, plan, sourcing model, connector

Everything here comes from Amazon's own pages, read 2026-12-07 (sources in `fees_us.json`), unless it says otherwise. Markus enters identity, tax and banking details himself, directly with Amazon; JARVIS never does.

## 1. Register for Seller Central (US)

Start at https://sell.amazon.com/sell → "Sign up". Creating the account is free; you pay the plan you choose. ([registration guide](https://sell.amazon.com/sell/registration-guide))

Have these ready before you start:
- a government ID (passport or driving licence)
- an email address; Amazon suggests one that isn't your shopping account
- an internationally chargeable credit card
- a bank account and routing number for payouts
- a business licence or registration if you have one ("None, I am an individual" is allowed, no LLC needed)
- proof of residential address dated within the last 180 days (a bank or card statement)
- tax information

The five steps:

| Step | What Amazon asks |
|---|---|
| 1. Business information | Location, business type, name, registration number (not the EIN), address, phone |
| 2. Seller information | Legal name, citizenship, date of birth and address as on your ID; whether you're a beneficial owner or legal representative |
| 3. Billing | Bank account and credit card |
| 4. Store and product information | Store name (must be unique), whether you have UPCs, whether you're the brand owner (you're not, as a reseller) |
| 5. Identity verification | Upload the ID and proof of address (colour scans or photos, all four corners, no screenshots), then a photo of your face with the ID **or** a video call with an Amazon associate |

Amazon says registration often takes a few hours and verification usually takes three business days or less. Amazon also asks for a tax interview in Seller Central. Its page only says "tax information"; taxpayer details are required once you pass 50 transactions in a calendar year.

**Before you register, also:**
- Get a resale certificate or sales-tax permit for your state if you want to buy without paying sales tax. Otherwise the tax is part of your buy cost; `calc.py` assumes buy cost includes tax.
- Decide the plan (below). You can switch plans at any time.

## 2. Selling plans for this pilot

| | Individual | Professional |
|---|---|---|
| Fee | $0.99 per item sold | $39.99 a month |
| FBA, merchant fulfilment | yes | yes |
| Featured offer (buy box) | eligible since Sept 2026 (one older Amazon page still lists it as a Professional benefit) | eligible |
| Listing | one at a time | bulk files too |
| Inventory and order reports, spreadsheets | **no** | yes |
| SP-API (the official API, needed for a connector) | **no** | yes |
| Low-inventory-level fee: new-seller exemption for 365 days | not stated | yes |
| Promotions, user permissions, phone support | no | yes |

**Break-even:** Amazon's own figure is "more than 40 sales per month" (40 × $0.99 = $39.60).

At this pilot's size, roughly 25–50 units in the first buy, sold over 1–2 months, that is about 15–30 sales a month:
- **Individual** costs about $15–$30 a month in per-item fees.
- **Professional** costs $39.99.

The calculator defaults to Individual (`--plan professional --monthly-units N` switches it).

**The trade-off:** Individual sellers get no reports and no API. So the "work from Seller Central exports" workflow and any connector both need Professional. You can still read each listing's stock and price on the Manage Inventory page.

**Suggestion (your call):** start on Individual for the test buy. Move to Professional when sales near 40 a month, or when you want the inventory/repricing reports from exports. Amazon refunds up to three months of the Professional fee if you haven't used any Professional tools and you ask within 90 days.

## 3. Sourcing model, with a small first budget and a brand-new account

| | Wholesale | Online arbitrage | Retail arbitrage |
|---|---|---|---|
| What it is | Buy from a brand's authorised distributor | Buy discounted stock from big online retailers | Buy clearance in stores |
| Proof of authenticity | Supplier invoices, which is what Amazon asks for when you request category or brand approval (S26: "invoices from a verifiable supplier") | Retail receipts only; sellers commonly report these are not accepted against an authenticity complaint (third-party reports, not an Amazon page) | Same as online arbitrage |
| Minimum spend | Often an opening order of several hundred dollars per brand, plus a business licence and resale certificate (typical, varies by supplier) | None: buy 3–6 units | None |
| Repeatability | High: same product, restockable | Low: deals end | Low, and time-heavy |
| Fit for a small first budget | Hard: one supplier's minimum can take the whole budget | **Best fit for a test**: small quantities, many products | Possible, but slow and local |
| Main risk | Getting accounts with real distributors | Brand complaints, price wars, deals ending | Same, plus your time |

**Suggestion (criteria, not advice):** test with online arbitrage in categories that are open to new sellers, on brands with no history of reseller complaints. Keep every receipt and order confirmation in `private/receipts/`. Meanwhile, look for one wholesale distributor whose opening order fits the next round. If you'd rather go straight to wholesale, the same calculator works on a supplier's price list.

## 4. A connector, later, and read-only

Plan: CSV exports first. Add a connector only once a task shows it saves time, for example daily buy-box prices for the repricing report. Two official options:

- **Amazon Selling Partner connector** (`sellingpartner-ai.amazon.com`): seen in Claude's connector directory on 2026-12-07. Its tools separate read-only calls from write calls. Not connected. Before using it, confirm three things: which seller account it connected to, which marketplace, and which permissions it actually holds. Use only the read-only calls. Its requirements (plan, roles) are not yet verified.
- **SP-API private app** (Amazon's developer docs): you self-authorise your own app as the account's primary user, and it needs the Professional plan. Amazon's roles are **not** split into read-only and read-write, so read-only would be a rule in our own code. Amazon's page says the planned SP-API fees were cancelled.

Neither works on Individual, and none gets connected without your yes in chat.

## 5. If a supplier ever ships orders for you (dropshipping)

Amazon's drop-shipping policy (Seller Central help 201808410) allows it only if it's "clear to the customer that you are the seller of record". That means:
- You are the only seller named on packing slips, invoices and packaging, and you have an agreement with the supplier that guarantees it.
- Anything that names the supplier or another seller is removed before the order ships.
- Buying from another retailer (or another Amazon seller) and having them ship to your customer is prohibited.
- You handle returns.

Breaking these rules can restrict your merchant-fulfilled selling. FBA avoids the question, because Amazon ships from your inventory.

## 6. Prep for FBA

Amazon stopped offering prep and labelling on 2026-01-01. You (or a prep service) do it yourself:
- put an FNSKU label on each unit
- bag anything loose
- make sure only one barcode can be scanned

Units that arrive without proper prep aren't reimbursed if they're lost or damaged. The calculator assumes $0.50 a unit for labels and bags (an estimate).
