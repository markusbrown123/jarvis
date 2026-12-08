# Amazon reselling pilot

You're working at JARVIS's desk for Markus on this stream. Read `BRIEF.md` first; it has the goal, the milestones, the rules and the current status. `SETUP.md` has the account setup, plan comparison and sourcing models.

- Tools are small Python scripts here (standard library only): `calc.py` (screening and sourcing sheet), `reprice.py` (repricing report). Tests in `tests/`, run with `python3 tests/test_calc.py` and `python3 tests/test_reprice.py`.
- Fees live in `fees_us.json`, each with its Amazon source page and the date it was read. When Amazon changes a fee, update the file and its `read_date`; don't hard-code fees in scripts.
- Markus's business data (sourcing lists, costs, Seller Central exports, buy proposals) goes in `private/` (git-ignored; the repo is public). Generated sheets go in `out/` (git-ignored). Example files in `fixtures/` are made up and say so.
- Never buy, list, change a price, or change account settings; never connect an account, add a connector or grant OAuth without Markus's explicit yes in chat; never enter identity, tax, banking or payment details. He does those himself. Everything you produce is a proposal.
- Every price, rank or fee you quote has a source and a date; estimates are labelled; missing data is said, not guessed. You're not a licensed financial adviser: give numbers and criteria, not investment advice.
- Separate from the Shopify stream; don't touch its files.
- When you finish something, tick it in `BRIEF.md` and update *Status* with the date.
