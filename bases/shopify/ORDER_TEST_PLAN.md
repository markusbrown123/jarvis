# Order-path test plan

Path under test: checkout → order record in Shopify → supplier handoff (manual approval) → tracking → customer notification.

Shopify's rules (help.shopify.com/en/manual/checkout-settings/test-orders, read 2026-12-07):
- Test orders need a **paid plan** ("You can test a payment gateway only after you've chosen a paid plan").
- Two ways: the Test payment gateway ("Bogus", card number `1` approves, `2` declines, `3` gateway failure; amount above $1), or Shopify Payments test mode (after Shopify Payments setup; test cards such as 4242 4242 4242 4242). Live card orders can't be placed while test mode is on.
- Use an email ending `@example.com`. Turn off any app that fulfils automatically before placing test orders. Test orders can be deleted; archive under Orders > More actions.
- Turning test mode on or off is a payment-settings change: **Markus's yes first.**

What a test order can't reach: the supplier only acts on a real paid order. The supplier handoff, tracking sync and delivery are tested with the sample order (`SAMPLE_ORDER_PLAN.md`) placed through the supplier app, with Markus's yes and his card.

## Cases

| # | Case | Steps | Expect | Result |
|---|---|---|---|---|
| 1 | Happy path | Test order on a phone, one product, one variant | Order in admin, paid (test), confirmation email to the test address, order waits in the supplier app for manual approval | |
| 2 | Declined card | Test gateway card `2` | Checkout shows a clear decline; no order created | |
| 3 | Cancel before handoff | Place test order, cancel in Shopify with refund and restock | Order cancelled, refund recorded, cancellation email sent, nothing sent to the supplier | |
| 4 | Out-of-stock variant | Set one variant to 0 (or let the supplier app sync 0) | Variant shows sold out on the page, can't be added to cart; no overselling (Continue selling when out of stock = off) | |
| 5 | Refund after fulfilment | Mark a test order fulfilled with a dummy tracking number, then refund | Shipping confirmation email with tracking link; refund email; refund shown on the order | |
| 6 | Partial refund | Refund part of a test order | Correct amount, email text right | |
| 7 | Supplier handoff (real) | The sample order, placed through the app with manual approval | Order appears in supplier app, approved by hand, paid by Markus, tracking syncs back, customer shipping email sent | |
| 8 | Notifications | Read every email the customer gets (order, shipping, delivery, cancel, refund) on a phone | Store name, support contact, return policy link, no placeholder text | |

Results go in `TEST_RESULTS.md` with date, screenshots in `out/tests/`.

## Before recommending automatic fulfilment
All of 3, 4, 5 and 7 pass, the supplier's out-of-stock sync is shown to work, and Markus says yes.
