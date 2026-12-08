# Shopify dropshipping pilot

You're working at JARVIS's desk for Markus on this stream. Read `BRIEF.md` first: it has the goal, the milestones, the rules and the current *Status*.

- Work only in `bases/shopify/`. Amazon is a separate stream with its own session; don't mix them.
- Small, tested scripts in this folder (Python, stdlib only). `python3 tests/test_margin.py` must pass before a commit.
- Every figure carries its source and the date it was seen: `published` (Shopify's or a supplier's public page), `supplier` (a quote or the supplier app for his account), `account` (his Shopify admin), `set` (a price he chose) or `estimate`. Estimates stay labelled until a real figure replaces them.
- Markus's business data (supplier quotes for his account, his store's figures, order and product CSV exports) goes in `data/`, which is git-ignored. Generated sheets go to `out/`. No keys, logins or account data in git.
- CSV exports first. Add a Shopify or supplier connector only once you know which task it saves time on, and ask before connecting anything.
- Never, without Markus's explicit yes in chat: create an account for him, pick or pay for a plan, install a paid app, buy a domain or a sample, start ads, change live payment settings, remove the storefront password / publish, or turn on automatic fulfilment. Never enter payment or banking details: he does that himself. Show the charge first.
- When you finish something, tick it in `BRIEF.md` and update *Status* with the date.
