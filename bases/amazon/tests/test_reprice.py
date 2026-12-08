#!/usr/bin/env python3
"""reprice.py: never below the minimum profitable price, match the buy box when it is above it, explain every row.

    python3 tests/test_reprice.py
"""
from __future__ import annotations

import csv
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE / "tests"))
import calc as C  # noqa: E402
import reprice as R  # noqa: E402
from test_calc import FEES, OPTS  # noqa: E402

OPTS_R = dict(OPTS, aged_days=90, max_price_age=2)

ROW = {"sku": "S1", "asin": "B000TEST01", "name": "Test pan", "category": "kitchen", "fulfillment": "fba",
       "current_price": "40", "unit_cost": "12", "weight_lb": "1.5", "length_in": "12", "width_in": "8.64",
       "height_in": "2", "buybox_price": "", "lowest_fba_price": "", "holds_buybox": "no", "age_days": "30",
       "price_date": "2026-12-06"}


def run(**over):
    row = dict(ROW)
    row.update({k: str(v) for k, v in over.items()})
    return R.propose(row, FEES, OPTS_R)


def floor():
    c, _ = R.to_candidate(ROW)
    return C.lowest_price(c, FEES, OPTS_R, 5.0, 0.30, 120)


class Reprice(unittest.TestCase):
    def test_matches_buy_box_above_minimum(self):
        r = run(buybox_price="37.50")
        self.assertEqual(r["proposed_price"], 37.50)
        self.assertEqual(r["change"], -2.50)
        self.assertEqual(r["min_profitable_price"], floor())
        self.assertIn("match the buy box", r["reason"])
        self.assertEqual(r["status"], "pending Markus's approval")

    def test_raises_to_buy_box_when_cheaper_than_it(self):
        self.assertEqual(run(buybox_price="44")["proposed_price"], 44.00)

    def test_never_follows_below_minimum(self):
        r = run(buybox_price="20")
        self.assertEqual(r["proposed_price"], 40.00)
        self.assertEqual(r["status"], "no change")
        self.assertIn("don't follow", r["reason"])

    def test_aged_stock_drops_to_minimum_not_lower(self):
        r = run(buybox_price="20", age_days="120")
        self.assertEqual(r["proposed_price"], floor())
        self.assertIn("break-even", r["reason"])

    def test_below_minimum_is_raised(self):
        r = run(current_price="25", buybox_price="24")
        self.assertEqual(r["proposed_price"], floor())

    def test_below_minimum_with_cheaper_buy_box_warns(self):
        r = run(current_price="25", buybox_price="20")
        self.assertEqual(r["proposed_price"], floor())
        self.assertIn("likely won't sell", r["reason"])

    def test_holding_buy_box_keeps_price(self):
        r = run(holds_buybox="yes", buybox_price="40", lowest_fba_price="39")
        self.assertEqual(r["status"], "no change")

    def test_stale_competitor_price_is_flagged(self):
        self.assertIn("days old", run(buybox_price="37.5", price_date="2026-11-20")["reason"])

    def test_missing_cost_needs_data(self):
        r = run(unit_cost="")
        self.assertEqual(r["status"], "needs data")

    def test_proposals_always_meet_targets(self):
        for bb in ("20", "30", "37.5", "44"):
            for age in ("10", "200"):
                r = run(buybox_price=bb, age_days=age)
                self.assertGreaterEqual(r["profit_at_proposed"], 5.0, (bb, age))
                self.assertGreaterEqual(r["roi_at_proposed"], 0.30, (bb, age))

    def test_command_line(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / "fees.json").write_text(json.dumps(FEES))
            with open(d / "inv.csv", "w", newline="") as f:
                w = csv.DictWriter(f, fieldnames=list(ROW))
                w.writeheader()
                w.writerow(dict(ROW, buybox_price="37.50"))
                w.writerow(dict(ROW, sku="S2", buybox_price="20"))
            p = subprocess.run([sys.executable, str(HERE / "reprice.py"), str(d / "inv.csv"), "--fees",
                                str(d / "fees.json"), "--out", str(d / "rep"), "--today", "2026-12-07",
                                "--start-month", "6", "--storage-months", "1"], capture_output=True, text=True,
                               cwd=HERE)
            self.assertEqual(p.returncode, 0, p.stderr)
            self.assertIn("1 proposed changes (none applied)", p.stdout)
            self.assertIn("Nothing has been changed on Amazon", (d / "rep.md").read_text())


if __name__ == "__main__":
    unittest.main()
