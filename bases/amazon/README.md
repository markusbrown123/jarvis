# Amazon pilot — how to run it

Python 3, standard library only. Run from this folder.

```bash
python3 calc.py screen private/candidates.csv                 # sourcing sheet -> out/sourcing-sheet.csv and .md
python3 calc.py screen fixtures/example_candidates.csv        # the same on made-up example rows
python3 calc.py screen private/candidates.csv --min-profit 4 --min-roi 0.25   # other targets
python3 calc.py screen private/candidates.csv --plan professional --monthly-units 60
python3 reprice.py private/inventory.csv                      # repricing report -> out/repricing-report.csv and .md
python3 tests/test_calc.py && python3 tests/test_reprice.py   # tests (made-up fee table, no network)
```

| File | What |
|---|---|
| `calc.py` | Candidates CSV → sourcing sheet. For each unit it adds product cost, prep, inbound shipping, the placement fee, referral and closing fees, the FBA or merchant fulfilment fee, storage, the plan fee and a returns allowance. It reports profit, ROI (profit ÷ landed cost), cash for the planned units, the same at −10% price, the break-even price, the lowest price meeting the targets, and Pass / Hold / Reject with reasons. |
| `reprice.py` | Inventory CSV (from Seller Central exports plus your costs) → proposed price, minimum profitable price, break-even price and the reason. Report only. |
| `fees_us.json` | US fees from Amazon's published pages, each with its source and the read date. It holds 2027 non-peak FBA rates (sales from 2027-01-15) plus the 3.5% fuel surcharge. Estimates (prep, inbound shipping, returns, months in storage) are under `defaults` and say so. |
| `fixtures/` | Example input files. Every row is made up and says so. |
| `prompts/` | Three reusable prompts: `screen_product.md`, `review_inventory.md`, `draft_repricing.md`. |
| `SETUP.md` | Registration steps, plan comparison, sourcing models, connector plan, dropshipping rules. |
| `private/` | **Git-ignored.** Markus's candidates, costs, receipts, exports and buy proposals. |
| `out/` | **Git-ignored.** Generated sheets and reports. |

Candidate columns (blank cells mean unknown; `estimates` lists the inputs that are estimates, separated by `;`):
- **Product:** `id, name, asin, brand, variant, pack_count, category`. `category` is a key under `referral.categories` in `fees_us.json`.
- **Fulfilment:** `fulfillment` is `fba` or `fbm`.
- **Prices:** `sell_price, price_source, price_date, buy_cost, buy_source, units`.
- **Size:** `weight_lb, length_in, width_in, height_in`.
- **Optional overrides:** `prep_cost, inbound_cost, fbm_ship_cost, return_rate`.
- **Checks:** `demand`, `can_list` (`yes`/`no`/`approval`/`unknown`), `authenticity` (`invoice`/`receipt`/`none`/`unknown`), `match_confirmed` (`yes`/`no`), `risks`, `blockers`, `estimates`. Any text in `blockers` means Reject.
