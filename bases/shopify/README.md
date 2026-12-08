# Shopify pilot: how to run it

```bash
python3 tests/test_margin.py                                   # 11 tests, offline
python3 margin.py fixtures/example-pilot.json                  # sheet for the illustrative example
python3 margin.py data/pilot.json --cac 8 12 15 --out out/margin   # the real sheet: margin.md + margin.csv
```

| File | What |
|---|---|
| `margin.py` | Contribution per order, break-even CAC and ROAS, orders to cover the month's fixed costs; lists every figure still an estimate. |
| `shopify_fees.json` | Shopify's published US plan prices and card rates, dated. Swap in his account's figures once the store exists. |
| `fixtures/example-pilot.json` | Input format, with made-up numbers. Copy to `data/pilot.json` (git-ignored) for the real one. |
| `SUPPLIERS.md` | What to verify for each supplier, and the comparison. |
| `SAMPLE_ORDER_PLAN.md` | Sample order: what to buy, what to check when it arrives. |
| `ORDER_TEST_PLAN.md` | Checkout to delivery test, plus cancel, out-of-stock and refund cases. |
| `LAUNCH_CHECKLIST.md` | Before the password comes off; every paid or public step flagged. |

`data/` (his quotes, exports, account figures) and `out/` are git-ignored.
