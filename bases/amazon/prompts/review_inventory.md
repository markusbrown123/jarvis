# Prompt: review inventory

Paste this into a Claude Code session in `bases/amazon/` after dropping fresh Seller Central exports into `private/exports/` (git-ignored). For products I already sell.

---

Review my Amazon inventory. Read `BRIEF.md` first; research and reports only, nothing changed in Seller Central.

Exports in `private/exports/` (say which ones are missing or older than 2 days):
- **FBA Inventory** report (Inventory → Inventory Planning / Manage FBA Inventory → export): available, inbound, reserved, unfulfillable, age, days of supply, storage fees.
- **Inventory Age** / aged inventory surcharge columns, if separate.
- **Business Report → Detail Page Sales and Traffic by Child Item** for the last 30 days: units ordered, sessions, featured-offer (buy box) percentage.
- **All Listings Report**: SKU, ASIN, price, status.
- My unit costs: `private/costs.csv` (sku, unit_cost incl. prep and inbound).

For each SKU, tell me:
1. Units available, inbound and unfulfillable; days of supply at the last 30 days' sales rate; days until it runs out.
2. **Restock**: reorder or not, and how many, so I hold roughly 30–45 days of stock (or the figure I give), only if the SKU still meets my targets at today's buy box price (run `calc.py` on it). Show the cash the reorder needs. A reorder is a proposal; I buy.
3. **Aged stock**: units approaching the next aged-inventory surcharge threshold, with the fee they'd add and the date it starts. Options: lower the price (to no less than the break-even price from `reprice.py`), create a removal order, or wait — cost of each.
4. **Problems**: listings that are inactive, suppressed, stranded or missing their buy box; unfulfillable units; any listing whose title, brand, size or pack count changed since I last checked (compare to `private/candidates.csv`).
5. Which SKUs to stop restocking, and why.

Output `out/inventory-review-YYYY-MM-DD.md`: a table first (SKU, available, days of supply, buy box %, 30-day units, action, cash), then the reasons. Mark every number from an export with the export's date, and any estimate as an estimate.
