# Prompt: draft repricing recommendations

Paste this into a Claude Code session in `bases/amazon/`. For products I already sell. Nothing is repriced automatically: I approve each change and make it in Seller Central myself.

---

Draft repricing recommendations for my Amazon listings. Read `BRIEF.md` first; this is a report only, and you don't change any price.

1. Build `private/inventory.csv` (columns as in `fixtures/example_inventory.csv`) from the newest exports in `private/exports/` and my costs in `private/costs.csv`: current price, buy box (featured offer) price, lowest FBA offer, whether I hold the buy box, units available, age in days, and the date the prices were exported. Tell me which exports are missing or older than 2 days; don't fill gaps with guesses.
2. Run `python3 reprice.py private/inventory.csv` (my targets are $5 profit per unit and 30% ROI unless I give others; `--aged-days` defaults to 90).
3. Show me the report: SKU, current price, **proposed price**, **minimum profitable price**, break-even price, profit and ROI at the proposed price, and the **reason** for each change. Rules the script follows: never below the minimum profitable price; match the buy box when it's above the minimum; don't chase a buy box below the minimum; only aged stock drops to the minimum, and anything below that (down to break-even) is my call.
4. Add what the script can't see: a competitor who looks like a one-off low offer (merchant-fulfilled with long shipping, poor rating), Amazon itself on the listing, a price that has been falling for weeks (from a dated price-history page), or seasonality.
5. End with the list of changes for me to approve, as "SKU: $old → $new". I'll make them myself and tell you which ones I made.
