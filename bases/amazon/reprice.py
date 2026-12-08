#!/usr/bin/env python3
"""Repricing report for products Markus already sells: proposed price, minimum profitable price, reason.

    python3 reprice.py private/inventory.csv                       # -> out/repricing-report.csv/.md
    python3 reprice.py private/inventory.csv --min-profit 4 --aged-days 60

The input is one row per SKU, made from Seller Central exports (active listings,
FBA inventory, buy box / featured offer prices) joined with his own unit costs:
see fixtures/example_inventory.csv for the columns. Nothing is changed on
Amazon: every proposal waits for Markus's yes, and he changes the price himself.

Rules, in order:
  1. Never propose below the lowest price that meets the targets ($5 profit and
     30% ROI by default, as in calc.py).
  2. If the current price is under that minimum, propose the minimum.
  3. If he already holds the buy box, keep the price.
  4. If the buy box (or lowest FBA offer) is at or above the minimum, match it.
  5. If it is below the minimum, don't follow; for stock older than --aged-days,
     propose the minimum to sell through, and name the break-even price as the
     floor for a clearance decision he makes himself.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import pathlib
import sys

import calc as C

HERE = pathlib.Path(__file__).resolve().parent


def to_candidate(row: dict) -> tuple[dict, list[str]]:
    r = dict(row)
    r["id"] = row.get("sku", "")
    r["sell_price"] = row.get("current_price", "")
    r["buy_cost"] = row.get("unit_cost", "")
    return C.parse_candidate(r)


def propose(row: dict, fees: dict, opts: dict) -> dict:
    c, missing = to_candidate(row)
    out = {"sku": row.get("sku", ""), "asin": row.get("asin", ""), "name": row.get("name", ""),
           "current_price": c["sell_price"], "proposed_price": "", "change": "",
           "min_profitable_price": "", "breakeven_price": "", "profit_at_proposed": "", "roi_at_proposed": "",
           "reason": "", "status": "pending Markus's approval"}
    if missing:
        out["reason"] = "can't price: missing " + ", ".join(missing)
        out["status"] = "needs data"
        return out
    ceiling = max(3 * c["sell_price"], 100.0)
    floor = C.lowest_price(c, fees, opts, opts["min_profit"], opts["min_roi"], ceiling)
    breakeven = C.lowest_price(c, fees, opts, 0.0, -10.0, ceiling)
    out["min_profitable_price"] = floor if floor is not None else ""
    out["breakeven_price"] = breakeven if breakeven is not None else ""

    buybox = C.num(row, "buybox_price")
    lowest_fba = C.num(row, "lowest_fba_price")
    holds = (row.get("holds_buybox") or "").strip().lower() == "yes"
    age = C.num(row, "age_days", 0) or 0
    current = c["sell_price"]
    notes = []

    price_date = (row.get("price_date") or "").strip()
    if price_date:
        days = (opts["today"] - dt.date.fromisoformat(price_date)).days
        if days > opts["max_price_age"]:
            notes.append(f"competitor prices are {days} days old: re-export before acting")
    else:
        notes.append("competitor prices undated: re-export before acting")

    comp = buybox if (buybox is not None and not holds) else lowest_fba
    if floor is None:
        proposed, why = current, (f"no price up to ${ceiling:.2f} meets the targets: review the cost or "
                                  "stop restocking")
    elif current < floor:
        proposed, why = floor, f"current price is below the minimum profitable price ${floor:.2f}"
        if comp is not None and comp < floor:
            why += (f", but the buy box is ${comp:.2f}, so at the minimum it likely won't sell: your call to hold"
                    f" at the minimum, sell at a loss (break-even ${breakeven:.2f}), or remove; stop restocking")
    elif holds:
        proposed, why = current, "you hold the buy box"
    elif comp is None:
        proposed, why = current, "no buy box or competitor price in the export"
    elif comp >= floor:
        proposed = comp
        why = (f"match the buy box ${comp:.2f} (your minimum is ${floor:.2f})" if comp != current
               else "already at the buy box price")
    elif age >= opts["aged_days"]:
        proposed = floor
        why = (f"buy box ${comp:.2f} is below your minimum ${floor:.2f}; stock is {age:.0f} days old, so "
               f"drop to the minimum to sell through (break-even is ${breakeven:.2f} if you choose to clear it)")
    else:
        proposed, why = current, f"buy box ${comp:.2f} is below your minimum ${floor:.2f}: don't follow"

    e = C.unit_economics(proposed, c, fees, opts)
    out.update(proposed_price=C.money(proposed), change=C.money(proposed - current),
               profit_at_proposed=e["profit"], roi_at_proposed=e["roi"],
               reason="; ".join([why] + notes))
    if out["change"] == 0:
        out["status"] = "no change"
    return out


COLUMNS = ["sku", "asin", "name", "current_price", "proposed_price", "change", "min_profitable_price",
           "breakeven_price", "profit_at_proposed", "roi_at_proposed", "reason", "status"]


def write_report(rows: list[dict], base: pathlib.Path, opts: dict, source: str) -> None:
    with open(base.with_suffix(".csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(rows)
    m = lambda x: "—" if x in ("", None) else f"${x:,.2f}"  # noqa: E731
    L = [f"# Repricing report — {opts['today'].isoformat()}", "",
         f"From `{source}`. Minimum profitable price = lowest price with profit at least ${opts['min_profit']:.2f} "
         f"and ROI at least {opts['min_roi']:.0%}. **Nothing has been changed on Amazon**: each row waits for "
         "Markus's yes, and he changes the price in Seller Central himself.", "",
         "| SKU | Product | Current | Proposed | Change | Min profitable | Break-even | Profit at proposed "
         "| ROI | Reason | Status |", "|---|---|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        roi = "—" if r["roi_at_proposed"] == "" else f"{r['roi_at_proposed']:.0%}"
        L.append(f"| {r['sku']} | {r['name']} | {m(r['current_price'])} | {m(r['proposed_price'])} "
                 f"| {m(r['change'])} | {m(r['min_profitable_price'])} | {m(r['breakeven_price'])} "
                 f"| {m(r['profit_at_proposed'])} | {roi} | {r['reason']} | {r['status']} |")
    base.with_suffix(".md").write_text("\n".join(L) + "\n")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inventory")
    ap.add_argument("--out", default=str(HERE / "out" / "repricing-report"), help="output path without extension")
    ap.add_argument("--aged-days", type=int, default=90, help="stock this old may drop to the minimum")
    C.add_common(ap)
    ap.set_defaults(max_price_age=2)  # competitor prices go stale fast
    a = ap.parse_args(argv)
    fees = C.load_fees(pathlib.Path(a.fees))
    opts = C.make_opts(a, fees)
    opts["aged_days"] = a.aged_days
    rows = [propose(r, fees, opts) for r in C.read_candidates(pathlib.Path(a.inventory))]
    out = pathlib.Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    write_report(rows, out, opts, a.inventory)
    changes = sum(r["status"] == "pending Markus's approval" for r in rows)
    print(f"{len(rows)} SKUs, {changes} proposed changes (none applied)")
    print(f"-> {out.with_suffix('.csv')}\n-> {out.with_suffix('.md')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
