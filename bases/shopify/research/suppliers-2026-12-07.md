# Shopify dropshipping pilot: supplier and product-cost research

Seen 2026-12-07. Research only: no sign-ups, no accounts, no purchases, no forms.

Scope: US buyers, month-one budget under $100 before ads, one supplier, 1-3 products, manual order approval first.

## Labels used

- **[V]**: verified on an official page I opened today (URL given).
- **[V-x]**: the official page exists (URL given), but I only saw its text through a search-engine excerpt. I didn't open it, or it was blocked. It's very likely right, but check it before you rely on it.
- **[3P]**: third-party claim (blog, review site, community thread).
- **[NF]**: not found on official pages.

Prices and plans change often, so every figure below is as seen on 2026-12-07.

---

## Part A: Supplier comparison

### A0. Summary table

| | Zendrop | CJdropshipping | DSers (AliExpress) | Spocket | Syncee | AutoDS |
|---|---|---|---|---|---|---|
| Cheapest way to fulfil real orders | $29/mo Beginner (Shopify listing). The free plan allows no linked products | Free app; pay per order | Free Basic plan | Starter $39.99/mo (7-day trial) | Basic $39.99/mo (3-day trial, then $1 for 30 days) | Import 200 at $26.90/mo, plus the $9.90/mo order add-on and credits |
| US stock | Yes, US suppliers (3-5 business days) | Yes, US warehouses (CJ says 3-6 or 3-7 days) | Some AliExpress sellers ship from the US (listing shows "Ship from United States") | US/EU suppliers; times vary by product | Depends on the supplier | Through supported suppliers with US regions |
| Tracking pushed to Shopify | Yes [V] | Yes, where supported [V] | Yes, on the free plan too (7-day sync window on Basic) [V] | Customers are notified through Shopify; the push-back mechanism isn't stated [V] | Yes [V] | Yes, with the add-on [V] |
| Manual approval | Default is manual "Fulfill Order" [V] | Default: review and pay each order [V] | Default: you place orders. Auto-place has rules [V] | Manual checkout only [V] | Manual checkout; Auto Order is optional [V] | "Semi-automation" holds orders as Pending [V-x] |
| Supplier payment | Card or bank top-up credits [V] | CJ Wallet, card, PayPal, Stripe, Payoneer [V] | On AliExpress (method [NF] officially) | Credit card (no prepaid) [V] | PayPal or card, depending on the supplier's gateway [V] | Prepaid wallet: card or PayPal +5%, Payoneer +3% [V] |
| Samples | Paid plans only, at wholesale + shipping, non-refundable [V] | Sample option exists [V-x] | Buy on AliExpress yourself | Up to 5 per order, "discounted" (no figure given) [V] | [NF] | [NF] |
| Order CSV export | Yes (export field reference) [V-x] | CSV order upload yes; export [NF] | [NF] | Yes, "Download all order history CSV" [V] | [NF] | [NF] |

### A1. Zendrop

**Shopify app plans**
- [V] Official pricing page, https://www.zendrop.com/pricing:
  - Free $0 ("Limited access"; lists "Unlimited Orders" and "$100 in Order Credits").
  - Pro $49/mo or $399/yr.
  - Plus $79/mo or $549/yr.
  - Auto-fulfilment is listed for Pro and Plus, not Free.
  - No trial length is stated.
  - A Cyber Monday promo offers 3 months of Plus for $99, which is limited-time.
- [V] Shopify App Store listing, https://apps.shopify.com/zendrop:
  - Free: "No linked products allowed".
  - Beginner $29/mo: 1-20 linked products.
  - Pro $49/mo: 21-100.
  - Plus $79/mo: 101+.
  - No Zendrop trial is listed.
- **Conflict:** the website shows no $29 tier and suggests the free plan can take orders. The Shopify listing says the free plan can't link products. For a Shopify store, plan on **$29/mo minimum**.

**US warehouse stock**
- [V] US suppliers ship domestically: 1-3 business days processing (up to 5 in peak season), then US-to-US delivery in 3-5 business days. China-to-US is 10-15 days. The dashboard's 8.5-day average mixes the two.
- [V] US suppliers ship to US addresses only.
- [V] Carriers are assigned by Zendrop; you can't choose one.
- [V] US suppliers don't offer custom branding.
- [V] Source: https://support.zendrop.com/en/articles/14792358-u-s-suppliers-on-zendrop-what-they-are-what-ships-from-them-and-how-fast (updated 2026-04-29).
- [V] Shipping-times page: US warehouse 3-5 business days, China 10-15 business days (updated 2026-11-30). https://support.zendrop.com/en/articles/8487356-zendrop-shipping-times-by-country
- [V-x] Shipping is charged per unit, based on weight and destination, and shown on each product page. Multi-unit discounts mainly apply to Zendrop Fulfillment items. For China-to-US orders, tariffs are included in the shown shipping cost. Zendrop rates aren't synced to Shopify, so you set Shopify shipping rates by hand. https://support.zendrop.com/en/articles/14471996-how-zendrop-calculates-shipping-costs
- **No published dollar figure for US shipping** [NF]. The cost only shows inside the logged-in catalog.

**Tracking**
- [V] Once an order ships, Zendrop syncs the tracking number to your store via API, and your store notifies the customer. No carriers are named. https://support.zendrop.com/en/articles/16685358-order-flow-explained

**Packaging**
- [V-x] Standard packaging is "simple, clean, and discreet", but it varies because Zendrop uses multiple suppliers.
- [V-x] Custom packaging and branded inserts are **only** available through the Private Agent Program (high volume, MOQ, paid upfront). Plus alone doesn't unlock them.
- [V-x] Custom thank-you cards come with paid plans at no extra cost.
- [V-x] Sources: https://support.zendrop.com/en/articles/11942599-what-packaging-does-zendrop-use-when-shipping-my-orders, https://support.zendrop.com/en/articles/8176511-private-labeling-custom-packaging, https://support.zendrop.com/en/articles/8176521-custom-branded-thank-you-cards
- [V] For US suppliers, packaging is supplier-branded (for example, Amazon-labelled boxes for Amazon Products). See the US-suppliers article above.
- "No invoice in parcel" isn't explicitly stated [NF].

**Returns and refunds** ([V] https://support.zendrop.com/en/articles/10454772-refund-replacement-and-return-policy)
- Refunds only when Zendrop is at fault.
- **Damaged items:** refund or replacement if reported within **30 days of delivery**, with photo or video. Packaging-only damage isn't covered.
- **Wrong or missing items:** refund or replacement, with photos of the item, its packaging and the label.
- **Lost items:** you need a carrier non-delivery certificate. If tracking shows "delivered", there's no refund.
- **Delayed orders:** past 45 days from shipping for the US (60 days globally), Zendrop may reship or refund at its discretion.
- **Eligibility:** payment must be within 90 days of the request.
- **Buyer's remorse:** not covered.
- **Returns:** China-supplier items aren't returned. US-supplier items, if Support asks for a return, are returned at the store owner's cost. **Zendrop's US warehouse address can't be used for returns, so you supply your own return address.** [V] The US-suppliers article adds that Zendrop doesn't accept returns at its warehouse.

**Samples**
- [V] Any paid plan. The free plan can't order samples.
- [V] Cost is wholesale price plus shipping. Order credits can't be used, there's no discount, and samples are non-refundable (updated 2026-08-14).
- https://support.zendrop.com/en/articles/8176412-sample-orders-on-zendrop-what-they-are-and-how-they-work

**Product images and trademarks**
- [V] The Terms have **no clause licensing store owners to use product photos or descriptions** [NF for a licence]. Users must not infringe others' IP, and users indemnify Zendrop. https://zendrop.com/terms-and-conditions/
- [V] Authentic branded products (example given: Stanley cups) aren't available through US suppliers. See the US-suppliers article.

**Order handling**
- [V] Manual: open Orders, click Fulfill Order, and your card on file is charged for wholesale plus shipping.
- [V] Auto: either per order, or a daily batch at 7 PM EST. Orders with Shopify payment status "Pending" won't auto-fulfil.
- [V] Payment: credit or debit card, or bank-transfer top-up ("order credits").
- [V] Source: order-flow article above.
- [V] Auto-fulfilment requires Pro or Plus (pricing page).

**CSV export**
- [V-x] There's a "Zendrop Order Export" CSV with a field reference. https://support.zendrop.com/en/articles/12824279-zendrop-order-export-field-reference

### A2. CJdropshipping

**Shopify app plans**
- [V] Free to install; "product fees among other service fees will be charged accordingly". No subscription or trial is listed. Rated 4.9 from 2,996 reviews. https://apps.shopify.com/cucheng
- [V] The integration page says the app is free; you pay product and shipping per order, and optional services cost extra. https://cjdropshipping.com/integrations/shopify
- There's no product or order limit stated for the app [NF].

**US warehouse stock**
- [V] CJ fulfils from US, EU and China warehouses and states delivery "within 3-7 days" (integration page above).
- [V] The Shopify listing claims local-warehouse delivery in "2-3 days". A featured merchant review reports 7-10+ days unshipped. https://apps.shopify.com/cucheng
- [V] CJ blog (2025-07-15): US stock arrives "3-6 days instead of weeks", and CJPacket from China takes "~6-15 days". https://www.cjdropshipping.com/blogs/cj-news/CJdropshipping-5-Must-Know-Tips
- [V] There's **no per-parcel US shipping price on public pages**. The fee page points to a shipping calculator.
- [V] The fee page lists US-warehouse 3PL fees for holding your own stock: outbound $0.50/order up to 1 kg, the first 60 days of storage free, and an MOQ of 10 pcs per variant and 100 pcs total. This is only relevant if you stock inventory, which you don't need for dropshipping CJ-owned US stock. https://cjdropshipping.com/service-fee
- [3P, dated] Old CJ blog posts (2020) give $4.50 for CJPacket versus $5.65 for USPS on a 100 g parcel from China. Not current.

**Tracking**
- [V] Tracking updates go back to Shopify after dispatch "for supported orders", as long as the sync settings stay on. https://cjdropshipping.com/integrations/shopify
- [V] CJ blog (2026-11-20): tracking is sent to the store "where supported". https://cjdropshipping.com/blogs/business-insights/how-to-automate-dropshipping
- [V, CJ blog] Carriers for US stock are USPS or UPS. Carriers per order: [NF].

**Packaging**
- [V] Custom packaging covers logos, inserts and custom boxes, with "500+" packaging types and an MOQ "as low as ONE unit". **Prices aren't published.** https://cjdropshipping.com/customPackaging
- Default packaging (plain, no invoice): [NF].

**Returns and refunds**
- The official policy page https://cjdropshipping.com/dispute-policy.html redirects to a Cloudflare "verify you are human" check. I didn't complete it, so I couldn't read the page.
- [V] Help article 120 shows the title only: "Refund, Resend and Returns Policy", last edited 2026-05-06. https://cjdropshipping.com/article-details/120
- [V-x] Search excerpts of that policy say:
  - Damaged items must be disputed **within 3 days of receipt for ordinary products and 7 days for electronics**.
  - For missing parts, CJ resends rather than refunds.
  - Orders delivered within the maximum delivery time and more than 38 days "COMPLETED" plus 7 days "CLOSED" can no longer be disputed.
  - Disputes must be opened on CJ, or CJ may block the account.
  - Treat these windows as unconfirmed until you read the page yourself.
- [V] User Agreement (effective 2025-10-04): disputes must start on CJ, with photo or video of the damage. Opening a PayPal or Stripe dispute first can get the account suspended. https://cjdropshipping.com/user-agreement/en
- [V] Terms: "Customers will only be charged once for shipping costs (this includes returns)". https://cjdropshipping.com/termsofservice
- Buyer's-remorse returns and a US return address: [NF].

**Samples**
- [V-x] The help center has "How to Place A Wholesale Order on CJ?", which includes a sample option. A CJ article describes choosing the US warehouse, then Sample/Wholesale, then placing the order. https://app.cjdropshipping.com/article-details/19
- Sample discount: [NF].

**Product images and trademarks** ([V] User Agreement above)
- §IV 1.4(1): "Users can list CJ platform products in their authorized stores".
- §XII.1: all text and images are "the property of CJdropshipping or its content suppliers".
- §IX.3(1): no commercial use of platform content without written permission.
- §II.14(3): goods "may infringe on relevant intellectual property rights in your country". The user takes the risk.
- §XII.3: CJ isn't liable for IP complaints.
- **The image licence is ambiguous.** Get written confirmation from CJ before using its photos.

**Order handling**
- [V] Not automatic by default. Orders sync into CJ, then you review, confirm the shipping option and pay before CJ packs. https://cjdropshipping.com/integrations/shopify
- [V] An "Auto Order & Pay" option exists that pays from the CJ Wallet. CJ itself recommends reviewing the first orders manually. https://cjdropshipping.com/blogs/business-insights/how-to-automate-dropshipping
- [V] Payment: "CJ Wallet, credit cards, PayPal, Stripe, Payoneer". Wallet top-ups in USD or EUR. There's a 3% withdrawal fee. User Agreement §III.15 and §VI.

**CSV**
- [V] Orders can be uploaded via CSV templates (User Agreement §IV 1.3).
- Export: [NF].

### A3. DSers (AliExpress)

**Shopify app plans**
- [V] https://www.dsers.com/pricing:
  - **Basic: free.** 3 stores, 3,000 products, 500 imports a day, 1 supplier account, 1 PayPal account. Bulk order processing "Unavailable". Tracking-number sync window 7 days.
  - Advanced: $19.90/mo, tracking sync window 14 days.
  - Pro: $49.90/mo, tracking sync window 21 days.
  - Enterprise: $499.90/mo.
  - 14-day trial on the paid plans.
- [V] Shopify listing: Advanced $190.80/yr and Pro $478.80/yr. The Basic plan lists "Bulk order to AliExpress/1688/Agent" and "Auto-sync tracking ID to store/Paypal". Rated 5.0 from 6,475 reviews. https://apps.shopify.com/dsers
- Note: the pricing page marks bulk orders "Unavailable" on Basic, while the Shopify listing says Basic has bulk ordering. The order cap isn't stated [NF].

**US warehouse stock**
- Depends on the AliExpress seller. [V] Individual listings show "Ship from United States". Examples are in Part B.
- [V] Each listing shows its own commitments: for example "Free shipping over $29.00", "Fastest delivery in 3 days (63.5% ≤ 8 days)", "Refund if no delivery in 20/30 days", "Refund if package lost", "Refund if items damaged".
- [3P] Platform-wide US delivery targets of 5-12 days for Choice items are only reported second-hand.

**Tracking**
- [V] Tracking syncs to the store (and optionally PayPal) after the supplier ships. The sync window depends on the plan (7, 14 or 21 days). No carriers are named. https://www.dsers.com/features/auto-sync-tracking-numbers

**Packaging**
- [NF] officially. [3P] AliExpress parcels are usually blank with no invoice, and DSers can add a standard note to each order asking the supplier for no invoice. https://dodropshipping.com/blind-dropshipping/

**Returns and refunds**
- These are AliExpress Buyer Protection and per-listing commitments, not DSers policy.
- [V] On listings: refund if lost, refund if damaged, refund if no delivery within 20 or 30 days. Examples in Part B.
- [3P] General free-return windows (15 days in most reports, sometimes 90) conflict across sources, and I didn't find an official AliExpress page to confirm them. A US return address isn't guaranteed.

**Samples**
- You simply buy the item on AliExpress yourself. [V] Listings show "Max. 1 pcs/shopper at this price" for new-shopper deals.
- No dropshipper sample discount [NF].

**Product images**
- [NF] for DSers or AliExpress licence terms. [V] AutoDS states in its help center that it "does not grant permission to use supplier product images" (see A6), which is the general caution for marketplace images.

**Order handling**
- [V] Orders wait in "Awaiting Order" until you place them. That's effectively manual approval.
- [V] "Auto-Place Orders" (rules-based) doesn't cover AliExpress; DSers uses Bulk Order Processing for AliExpress. https://www.dsers.com/features/auto-place-orders
- [3P] Payment happens on AliExpress (card or PayPal). https://community.shopify.com/t/how-do-i-obtain-a-customer-tracking-number-from-dsers-or-aliexpress/203748

**CSV**: [NF].

### A4. Spocket

Note: spocket.co returned HTTP 403 to automated fetches. The help center and Shopify listing were readable.

**Shopify app plans**
- [V] https://apps.shopify.com/spocket:
  - Free plan.
  - Starter $39.99/mo: "7+ Million US/EU Products; Unlimited Orders".
  - Pro $59.99/mo or $288/yr: 250 unique products, 25 premium. Branded invoicing is in Pro.
  - Empire $99.99/mo or $684/yr.
  - 7-day trial on the paid plans.
  - Rated 3.5 from 618 reviews. Recent negative reviews mention unexpected charges.
- [V] Plans are Basic (free, "explore Spocket"), Starter, Professional, Empire and Unicorn. Whether the free plan can check out orders isn't stated. https://help.spocket.co/en/articles/3018489-which-subscription-is-the-right-one-for-me

**US warehouse stock**
- US/EU suppliers. [V] Shipping time is set per product, shown in each listing. The example given is 6-10 business days to the US. https://help.spocket.co/en/articles/2622890-how-long-is-the-shipping-time
- US shipping cost: [NF], set per product.

**Tracking**
- [V] Customers are notified through Shopify ("customers are automatically informed... through Shopify"). Exactly how tracking reaches Shopify isn't described. https://help.spocket.co/en/articles/3018476-how-can-i-notify-customers-about-shipped-orders-as-a-dropshipper
- [V] Carriers: DHL, USPS, ePacket, FedEx and local carriers. You can't choose. https://help.spocket.co/en/articles/2655984-which-carriers-do-spocket-s-suppliers-use
- [V] Don't press "Request Fulfilment" or "Mark as Fulfilled" in Shopify; it breaks the sync. https://help.spocket.co/en/articles/2121788-how-do-i-process-an-order-on-spocket

**Packaging**
- [V] Suppliers must use "brand-neutral packaging without any promotional materials". https://help.spocket.co/en/articles/3222481-what-will-my-customer-s-package-look-like
- [V] Branded invoice: contact email and phone for all users; logo and personal note on paid plans. Not available for all suppliers. https://help.spocket.co/en/articles/1603745-what-is-a-branded-invoice
- Custom packaging or insert cost: [NF].

**Returns and refunds** ([V] https://help.spocket.co/en/articles/4193234-how-do-returns-exchanges-and-refunds-for-orders-work-on-spocket)
- Each supplier has its own policy, shown at the bottom right of the listing.
- **Damaged or wrong items:** photo evidence **within 15 days of receipt**. If approved, the supplier pays return shipping and replaces or refunds.
- **Packaging damage only, or delivered-but-missing:** you claim with the carrier.
- **Buyer's remorse:** depends on the supplier.
- **Return address:** the one on the original package, which could be outside the US depending on the supplier.
- A tracking number is required for any refund.

**Samples**
- [V] Up to 5 per order, no bulk samples. Samples are "at a discount", with no figure given. Pay by credit card or bank. Plan requirement isn't stated. https://help.spocket.co/en/articles/2132508-how-can-i-order-a-sample-on-spocket

**Product images**: [NF]. The retailer Terms of Service at https://spocket.co/terms-of-service returned 403.

**Order handling**
- [V] Manual checkout per order: Orders, Checkout, Place Order. Your credit card is charged product plus shipping, plus transaction fees calculated at checkout. Prepaid cards aren't accepted. See the order-processing article above.
- Auto-checkout isn't described. Bulk checkout is for Unicorn [V-x].

**CSV**
- [V] Orders page has a "Download all order history CSV" button. https://help.spocket.co/en/articles/3980849-how-do-i-download-a-summary-of-all-my-orders-on-spocket

### A5. Syncee

**Shopify app plans**
- [V] https://apps.shopify.com/syncee-1:
  - Free: 25 products to import.
  - Basic $39.99/mo: 100 products, 1 import list.
  - Pro $59.99/mo: 250 products.
  - Business $99.99/mo: 10,000 products.
  - Annual: $360, $540 or $900.
  - Trial: 3 days, then $1 for 30 days.
  - Rated 4.2 from 571 reviews.
- [V] https://syncee.com/pricing/: the Free plan is "explore products, see wholesale price"; Basic includes 1 supplier.
- Order limits aren't stated.

**US warehouse stock**
- Depends on the supplier. [V-x] Syncee doesn't handle products or shipping. Shipping figures are exact only for auto-order suppliers. https://help.syncee.com/en/articles/8949214-how-long-does-the-shipping-take

**Tracking**
- [V] For Shopify, Syncee updates order status and tracking after the supplier ships. https://help.syncee.com/en/articles/8929528-order-management

**Packaging**: [NF].

**Returns and refunds**
- [V] Suppliers set their own return and refund policies; Syncee isn't involved. Damage, lost-parcel and time-window rules aren't on the page. https://help.syncee.com/en/articles/8953602-product-returns-and-refunds

**Samples**: [NF].

**Product images**: [NF].

**Order handling**
- [V] Orders sync to Syncee and you pay each one manually, singly or in bulk per supplier. After payment, nothing can be changed.
- [V] Payment by PayPal or credit/debit card, depending on the supplier's gateway, in the supplier's currency (USD, CAD, AUD, GBP, EUR or HUF). Order-management article above.
- [V] "Auto Order" pushes paid orders to the supplier. Payment goes directly from retailer to supplier through PayPal or Stripe. https://help.syncee.com/en/articles/4430204-what-is-auto-order

**CSV**: [NF].

### A6. AutoDS

**Shopify app plans**
- [V] https://apps.shopify.com/autods:
  - Import 200: $26.90/mo or $248.70/yr.
  - Starter 500: $39.90/mo.
  - Advanced 1K: $66.90/mo.
  - 3-day trial.
  - Rated 4.6 from 1,401 reviews.
- [V] https://www.autods.com/pricing/: the trial costs $0.99 or $1 (the page is inconsistent). Plan prices render as placeholders on that page.
- [V] Add-ons on the same pricing page:
  - Auto ordering: **$9.90/mo**.
  - VA access: $14.97.
  - Product finding hub: $14.97.
  - Mentor: $39.97.
- [V] Auto-order credits: about 1 credit per automated order. Packs start at 20 credits for $9.90; 5 free credits for new accounts. https://intercom.help/autods---new/en/articles/12700458-what-are-auto-order-credits-and-how-do-they-work

**US warehouse stock**
- [V] "Fulfilled by AutoDS" works with suppliers that have US regions: Amazon (US only), Walmart, CJ, AliExpress, eBay, Home Depot, Banggood, DHgate, and others.
- [V] There are no FBA-specific US shipping times or costs. Tracking appears 24-48 hours after an order reaches "Ordered".
- Source: https://intercom.help/autods---new/en/articles/12700443-automate-your-orders-with-fulfilled-by-autods-fba
- [V-x] Recommended handling time: at least 5 business days for US suppliers and 10-15 for China. https://intercom.help/autods---new/en/articles/12700454-orders-page-settings-navigation-statuses-edit-filter-and-troubleshoot-missing-orders

**Tracking**
- [V] Automated for most channels.
- [V] Optional "tracking conversion" services replace the supplier's tracking number: BlueCare, QTrack, Tracking Generator. They use extra credits. Make sure any converted tracking still shows real delivery status to customers. FBA article above.

**Packaging**
- [V] Suppliers control packaging. Personalisation, gift additions and custom packaging aren't supported. Invoices can show a custom business name. https://intercom.help/autods---new/en/articles/12699825-fulfilled-by-autods-fba-service-terms-and-conditions

**Returns and refunds** ([V] FBA terms above)
- Up to 30 days after delivery, or the supplier's shorter window.
- Damaged or wrong items need photos or video.
- Lost items need the carrier's proof of non-delivery.
- AutoDS usually provides the return label. Chinese suppliers may make the buyer ship back at their own cost to an address you provide. "Changed my mind" isn't valid for Chinese suppliers.
- Returns are cut off once your returns reach 5% of lifetime FBA orders.
- Refunds go to your AutoDS balance.
- [V] FBA returns require orders over $10. FBA article above.

**Samples**: [NF].

**Product images**
- [V] "AutoDS does not grant permission to use supplier product images"; check image rights with the supplier or marketplace. FBA article above.

**Order handling**
- [V-x] Full automation places all orders with no approval. Semi-automation ("tracking only") keeps orders in Pending for your approval. Manual mode: you place each order. https://intercom.help/autods---new/en/articles/12700517-automate-your-orders-with-auto-order-semi-and-full-automation
- [V] Payment: prepaid USD wallet funded by card (5% fee), PayPal (5% fee) or Payoneer (3% fee). Prepaid and virtual cards aren't accepted. First load $15, then $50 minimum. Unused balance refunds can cost up to 15%. FBA article and terms above.

**CSV**: [NF].

### A7. "One more" supplier

I didn't add one. Zendrop (US suppliers), CJ (US warehouses) and Spocket (US/EU suppliers) already cover US-warehouse stock. A further US-only dropship catalogue such as TopDawg or Doba would need its own check; I didn't research them.

---

## Part B: Product costs, US delivery

### B0. What blocked what

- **CJdropshipping product, search and policy pages** redirect to a Cloudflare "Verify you are human" check (`frontend.cjdropshipping.com/egg/cj/validation.html`), both for automated fetches and in the built-in browser. I didn't complete the check, so **I have no CJ listing prices**. CJ product pages aren't in search-engine indexes either. To get CJ figures, open https://cjdropshipping.com in your own browser, search the products, and use each page's shipping calculator with a US address. Whether prices need a login after the check is unknown.
- **Zendrop:** the catalog is behind the app login (app.zendrop.com), and there are no public product pages. Not checked.
- **Amazon:** the built-in browser refuses amazon.com, and a direct fetch returned HTTP 503. No Amazon figures from Amazon itself.
- **AliExpress US** (aliexpress.us) was readable without login. Its prices come with a big caveat:
  - The browser shows **new-shopper or "early bird" prices**, usually labelled "Max. 1 pcs/shopper at this price", against inflated crossed-out prices.
  - Neither number is your repeat cost as a dropshipper. The real repeat price sits somewhere in between and only shows when you're logged in (DSers or the AliExpress dropshipping center).
  - Treat the figures below as a rough bracket, not as costs.
- Retail prices come from Walmart.com search results. The browser defaulted to ZIP 07701 (NJ).

### B1. Travel packing for carry-on travellers

AliExpress, ship from United States:

| Item | Listing | Price shown | Shipping to US | Delivery | US stock |
|---|---|---|---|---|---|
| 6-set compression packing cubes | https://www.aliexpress.us/item/3256812160956062.html | $2.05 new-shopper (max 1), crossed-out $43.10 | Free over $29; fee under $29 not displayed; "Seller Shipping" | 3-10 days, fastest 3 (69.1% ≤ 7 days) | Yes ("Ship from United States") |
| 8-pc packing cubes | https://www.aliexpress.us/item/3256811859762311.html | $9.09 early-bird (max 1), crossed-out $56.81 | Free over $29 | Fastest 2 days (69% ≤ 5 days); refund if no delivery in 20 days | Yes |
| Clear-window toiletry pouch | https://www.aliexpress.us/item/3256813559026841.html | $4.25 early-bird (max 1), crossed-out $24.61 | Free over $29 | Fastest 3 days (63.5% ≤ 8 days) | Yes |
| Electronics / cable organizer bag | https://www.aliexpress.us/item/3256812924636058.html | $10.39 new-shopper (max 1), crossed-out $46.32; 800+ sold, 4.9 | Free | Fastest 3 days (63.5% ≤ 8 days) | Yes |
| Oxford cable storage bag (small) | https://www.aliexpress.us/item/3256803414966124.html | $7.33 (26% off $9.91), no per-shopper cap shown | Free | Fastest 4 days (60.8% ≤ 7 days); refund if no delivery in 20 days | Yes |

China-origin comparison (AliExpress Choice, no US ship-from shown):
- 6-pc compressed packing cubes with shoe bag: $11.36 (crossed-out $19.86), free shipping, delivery 15-21 Dec (81.7% ≤ 13 days), 2,000+ sold. https://www.aliexpress.us/item/3256808301359358.html

US retail, Walmart, 2026-12-07:
- Packing cubes **about $11.67-$19.99**:
  - Gonex 4-set $16.48: https://www.walmart.com/ip/5284797729
  - Generic 6-set $19.99 (4.3★, 173 reviews): https://www.walmart.com/ip/15063769319
  - 9-pc set $13.29 (4.5★, 1,206 reviews): https://www.walmart.com/ip/14813051109
  - iFLY 3-pc $17.62: https://www.walmart.com/ip/2607370168
- Hanging toiletry bags **about $7.97-$21.99**:
  - HOTOR $9.49: https://www.walmart.com/ip/14131806764
  - BAGSMART $14.99: https://www.walmart.com/ip/2080529297
  - Fintie $18.99: https://www.walmart.com/ip/409749289
- Cable / electronics pouches **about $6.95-$19.94**:
  - Generic $11.59: https://www.walmart.com/ip/5864261932
  - Deago $9.79: https://www.walmart.com/ip/19390861024
  - Ontel Cord Daddy $19.94: https://www.walmart.com/ip/6000282088
- Amazon: no first-hand data. [3P] A press piece reports a Bagail 6-set at about $24 for Prime members.

Risks:
- **Trademarks:** Gonex, Bagail, eBags, BAGSMART and iFLY are brands; don't use their names or photos.
- **"TSA-approved" claims:** avoid them. TSA doesn't approve bags.
- **Batteries:** vacuum-bag kits with rechargeable pumps carry lithium batteries. Shipping is restricted and defects and returns run higher. Skip them for a pilot.
- **Low price ceiling:** heavy price competition.
- **Variant mix-ups:** colour and size mismatches are a common return reason.

### B2. Pet hair on furniture and clothes

AliExpress, ship from United States:

| Item | Listing | Price shown | Shipping | Delivery | US stock |
|---|---|---|---|---|---|
| Self-cleaning pet hair roller (generic) | https://www.aliexpress.us/item/3256813544961202.html | $12.84 early-bird (max 1), crossed-out $64.19 | Free | Fastest 3 days (63.5% ≤ 8 days); refund if no delivery in 30 days | Yes |
| 2-pc reusable roller | https://www.aliexpress.us/item/3256813545630649.html | $12.03 early-bird (max 1), crossed-out $64.15; seller 0.0% positive | Free | Fastest 3 days | Yes |
| Long-handle pet hair brush (rubber/lint) | https://www.aliexpress.us/item/3256812972166046.html | $12.97 new-shopper (max 1), crossed-out $53.96; 1,000+ sold | Free | Fastest 3 days (63.5% ≤ 8 days); refund if lost or damaged | Yes |
| 2-pc grooming / deshedding gloves | https://www.aliexpress.us/item/3256811986664949.html | $1.87 new-shopper (max 1), crossed-out $23.34; 4,000+ sold, 4.9 | Free | Fastest 3 days (64.4% ≤ 7 days) | Yes |
| Grooming glove mitt | https://www.aliexpress.us/item/3256813489848372.html | $4.39 early-bird (max 1), crossed-out $36.56; seller 0.0% positive | Free over $29 | Fastest 3 days | Yes |

China-origin comparison:
- Self-cleaning pet hair roller: $4.65 (crossed-out $9.30), 3,000+ sold, 4.9. The search card showed free shipping and fastest delivery in 6 days. https://www.aliexpress.us/item/3256812807612712.html
- Electrostatic glove with mini roller: $4.05 (crossed-out $8.10), free shipping, fastest 6 days (77.7% ≤ 11 days), 2,000+ sold. https://www.aliexpress.us/item/3256812816142054.html

US retail, Walmart:
- Reusable rollers and rubber brushes **about $6-$16**:
  - BLACK+DECKER reusable roller $15.88 (4.5★, 2,657 reviews): https://www.walmart.com/ip/339091722
  - Evercare duo $6.07: https://www.walmart.com/ip/3831333437
  - O-Cedar Pet Pro $8.97: https://www.walmart.com/ip/19852762995
  - TRINKA $7.99: https://www.walmart.com/ip/20006955482
- Grooming gloves **about $8-$15**:
  - Vibrant Life (Walmart brand) $10.37: https://www.walmart.com/ip/165697707
  - Marchul $7.98: https://www.walmart.com/ip/1807427041
  - Fur Daddy $14.94: https://www.walmart.com/ip/18319300099

Risks:
- **Trademarks:** don't use "ChomChom" or "FURminator" names or look-alike branding. Whether the ChomChom design is patented: **not checked**, so check before picking a near-copy roller.
- **Claims:** "removes 95% of shedding" or allergy and health claims need substantiation under FTC rules. Avoid them.
- **Price pressure:** cheap retail anchors (Walmart own brands at $6-$10).
- **Quality variance:** rollers vary a lot, which risks complaints and returns.

### B3. Home-office cable clutter

AliExpress, ship from United States:

| Item | Listing | Price shown | Shipping | Delivery | US stock |
|---|---|---|---|---|---|
| Cable holders, 20 pcs | https://www.aliexpress.us/item/3256805630346597.html | $0.33 for the default variant (46% off $0.61); the search card showed $1.33 for the set; no per-shopper cap | **$5.71** | Fastest 4 days (60.8% ≤ 7 days); refund if no delivery in 20 days | Yes |
| Adhesive desk cable clips | https://www.aliexpress.us/item/3256813522160648.html | $2.95 early-bird (max 1), crossed-out $8.43 | Free over $29 | Fastest 3 days (60.2% ≤ 6 days) | Yes |
| Clamp-on cable management box / tray | https://www.aliexpress.us/item/3256813413722167.html | $8.40 early-bird (max 1), crossed-out $54.85 | Free over $29 | Fastest 4 days (60.8% ≤ 7 days) | Yes |
| Metal-mesh under-desk tray | https://www.aliexpress.us/item/3256813501756618.html | $45.63 early-bird, crossed-out $243.36; seller 0.0% positive | Free | Fastest 3 days | Yes |

Also seen with US stock: Pyle-branded trays, for example a 2-pack 17" for $14.27 (https://www.aliexpress.us/item/3256813524433076.html). That's a brand name, so avoid it.

The $5.71 on the 20-pc holders was the only explicit US shipping fee shown. Most other listings said "free" or "free over $29".

China-origin comparison:
- No-drill steel under-desk tray: $15.49 (crossed-out $34.24), free shipping, fastest 6 days (77.7% ≤ 11 days), 1,000+ sold. https://www.aliexpress.us/item/3256808061771744.html
- Self-wrapping cable sleeve: $2.34, free shipping, fastest 6 days, 100K+ sold. https://www.aliexpress.us/item/3256812791720475.html

US retail, Walmart:
- Kits **about $3-$21**:
  - onn. 100-pc cable organizer kit $9.88: https://www.walmart.com/ip/18113865077
  - 204-pc kit $16.99: https://www.walmart.com/ip/20271660944
  - 315-pc kit $20.99: https://www.walmart.com/ip/20631553051
  - Hyper Tough 140-pc clips $2.97: https://www.walmart.com/ip/5212591407
- Under-desk trays **about $15-$24 generic**:
  - Pkalq 25" $23.99: https://www.walmart.com/ip/20421260594
  - IRmm $15.99: https://www.walmart.com/ip/9279472211
  - Generic $18.99: https://www.walmart.com/ip/12067574338
- [3P via search excerpt] Branded trays (StarTech, Mount-It!) run about $36-$66 at Staples and CDW.

Risks:
- **Walmart own brands set a low ceiling:** onn and Hyper Tough kits are hard to beat on price.
- **Adhesive failure:** clips that fall off drive complaints and returns.
- **Bulky, heavy trays:** metal trays cost more to ship from China, where shipping is weight-based.
- **Brand names:** Pyle, VIVO and StarTech appear on listings; avoid them.
- **Electrical items:** if you bundle power strips, UL and electrical-safety listing applies. Skip it.

---

## What could not be verified

- **CJ policy text:** the dispute and return policy is behind the Cloudflare human check, so the 3/7-day damage window and 38+7-day cut-off come from search excerpts only.
- **CJ prices:** no listing prices, shipping-calculator output or US-warehouse delivery quotes (same block).
- **Zendrop:** product prices and US shipping costs need a login.
- **Amazon:** no retail prices from Amazon itself (blocked).
- **AliExpress repeat costs:** logged-out pages show one-time new-shopper prices only. Shipping fees under the $29 free-shipping threshold weren't displayed except on one listing ($5.71).
- **AliExpress returns:** the platform-wide return window and free-return rules weren't found on an official page.
- **Spocket:** retailer Terms of Service (image licence) and the pricing page returned 403; plan prices come from the Shopify listing.
- **Not found officially:**
  - Syncee: samples, packaging and CSV export.
  - AutoDS: samples and CSV export.
  - DSers: CSV export and AliExpress payment method.
  - Default "no invoice" packaging for CJ and Zendrop.
- **Image licences:** no supplier gives a clear licence. CJ is ambiguous. AutoDS explicitly grants none. Zendrop, Spocket and Syncee have no clause found.
- **Zendrop plan conflict:** the website shows Free/Pro/Plus, while the Shopify listing shows Free (no linked products)/Beginner $29/Pro/Plus. Confirm in the app before installing.
