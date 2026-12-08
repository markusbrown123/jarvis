# Amazon reselling pilot

## What
A small test of reselling on amazon.com: buy products below their Amazon price, sell them through FBA, and learn what really clears a profit before putting more money in. This is separate from the Shopify stream.

## Goal
One small first buy where every product passes the screen, sells through, and earns at least the targets per unit: $5 profit and 30% ROI. ROI here is profit ÷ landed cost. Only then grow it, toward repeatable stock from a wholesale supplier.

## Markus's answers (2026-12-07)
- **Marketplace:** US (amazon.com).
- **Seller Central:** no account yet.
- **Budget:** a small first test; the figure is kept in `private/`.
- **Sourcing model:** not decided. Suggestion in `SETUP.md`: online arbitrage for the test, looking for a wholesale supplier in parallel.
- **Candidates:** JARVIS researches them; Markus's own list replaces or joins them later.

## How it works
1. **Source.** Candidates come from a supplier catalogue, a sourcing list, or JARVIS's research. They go in `private/candidates.csv`.
2. **Screen.** `calc.py` works out the full cost per unit, profit, ROI, cash, the -10% price scenario, break-even and the lowest price meeting the targets, then marks each candidate Pass, Hold or Reject (`prompts/screen_product.md`). The fees in `fees_us.json` come from Amazon's published pages and are dated.
3. **Propose.** A first-buy proposal from Pass items only. Markus checks eligibility in Seller Central, approves item by item, and buys himself.
4. **Sell and watch.** For products he already sells, from Seller Central exports:
   - an inventory review (`prompts/review_inventory.md`)
   - a repricing report with the proposed price, minimum profitable price and reason (`reprice.py`, `prompts/draft_repricing.md`)

   He makes every change himself.
5. **Connector, only when it pays.** CSV exports come first. A read-only official connector is added only once a task shows it saves time, and only with his yes (`SETUP.md` §4).

## Milestones
- [x] Opening questions answered: marketplace, budget, account, sourcing model
- [x] Calculator with tests: every cost line, -10% scenario, Pass/Hold/Reject at $5 / 30%, both configurable (`calc.py`, `tests/test_calc.py`)
- [x] US fee table from Amazon's pages, dated 2026-12-07 (`fees_us.json`)
- [x] Repricing report with tests (`reprice.py`, `tests/test_reprice.py`)
- [x] Three reusable prompts (`prompts/`)
- [x] Registration walkthrough, plan comparison, sourcing models, connector plan, dropshipping rules (`SETUP.md`)
- [x] First 10 candidates screened, sourcing sheet and first-buy proposal (`out/sourcing-sheet-2026-12-07.md`, `private/first-buy-proposal-2026-12-07.md`)
- [ ] Markus registers on Seller Central (he enters identity, tax and bank details himself)
- [ ] Second sourcing round: light items selling for $40–60 on Amazon, bought at no more than about 40% of that, with live Amazon checks
- [ ] First buy: Pass items only, approved by Markus
- [ ] First sales; inventory review and repricing report run on real exports
- [ ] Decide: grow (wholesale supplier, Professional plan, connector) or stop

## Rules
- Never buy, list, change a price, or change account settings. Never connect an account, add a connector or grant OAuth without Markus's explicit yes in chat. Never enter identity, tax, banking or payment details. Everything is a proposal.
- His data (candidates, costs, receipts, exports, proposals) stays in `private/`, which is git-ignored; the repo is public. No keys or account data in any file.
- Every price, rank and fee has a source and a date; estimates are labelled; missing data is said, not guessed.
- Numbers and criteria, not investment advice.
- If a supplier ever ships Amazon orders, check the seller-of-record and packaging rules first (`SETUP.md` §5).

## Status
2026-12-07 — Set up and first screen done; nothing bought, listed or connected.
- **Fees:** `fees_us.json` holds the 2027 non-peak FBA rates (sales from Jan 15, 2027), the 3.5% fuel surcharge, storage, placement and referral fees, all from Amazon's own pages read today.
- **Tests:** calculator 34, repricing 11, all passing.
- **Screen:** 10 online-arbitrage leads, from Walmart and Office Depot clearance. 0 Pass, 4 Hold, 6 Reject. The best, a TI-30XIIS calculator, makes $2.03 a unit (17% ROI).
- **Why so few:** amazon.com, Target, Home Depot, Lowe's and Kohl's all blocked automated reading. So the Amazon prices are dated camelcamelcamel proxies, and sales rank is missing.
- **Lesson:** at $20–25 Amazon fees take $9–11 a unit. To pass at today's price and at -10%, an item needs to sell for about $40–60 and be bought at no more than about 40% of that.
- **Proposal:** buy nothing yet.
- **Next:** Markus registers (Individual plan suggested); a second sourcing round with live Amazon checks after that.
