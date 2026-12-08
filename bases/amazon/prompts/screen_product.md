# Prompt: screen a product

Paste this into a Claude Code session in `bases/amazon/`, with the product filled in. Up to 10 products at a time.

---

Screen these products for my Amazon US reselling pilot. Read `BRIEF.md` first and follow its rules: research only, nothing bought, listed or priced.

Products (one per line: link or name, where I'd buy it, my cost per unit incl. tax and shipping, how many I'd buy):
- …

For each one:
1. **Match the exact listing.** Find the ASIN whose brand, model/part number, size, colour/variant and pack count are the same as what I'd buy. Say what proves the match (UPC, model number, photos of the pack). If you can't prove it, mark the match unconfirmed.
2. **Can I list it?** Check the category and brand for restrictions, approval ("ungating") requirements, hazmat/meltable/expiry rules and seasonal limits for new sellers. If my account exists, tell me where in Seller Central I check eligibility myself (Add a Product → search the ASIN → "Listing limitations apply" / "Request approval"); don't log in for me. Can I document authenticity: supplier invoice, or only a retail receipt? Flag any brand that's known to file complaints against resellers, and anything still unresolved.
3. **Price and demand, dated.** The featured-offer (buy box) price now and who holds it, the number of offers, whether Amazon itself sells it, Best Sellers Rank and category, the "bought in past month" badge if shown, and the 90-day price range from a price-history page if one is readable. Every figure gets its source and today's date; label estimates and say what's missing.
4. **Numbers.** Add the product as a row in `private/candidates.csv` (columns as in `fixtures/example_candidates.csv`; list estimated inputs in `estimates`) and run `python3 calc.py screen private/candidates.csv`. Use FBA unless I say merchant-fulfilled. Report profit per unit, ROI, cash required, and the same at a 10% lower price.
5. **Verdict.** Pass, Hold or Reject against my targets ($5 profit per unit and 30% ROI unless I give others), with the reason in one line, and what would turn a Hold into a Pass.

Give me the sourcing sheet (`out/sourcing-sheet.md`) and a short table: product, ASIN, verdict, profit, ROI, profit at -10%, cash, main risk.
