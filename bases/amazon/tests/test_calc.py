#!/usr/bin/env python3
"""calc.py: every cost line, the -10% scenario, the lowest price meeting targets, and Pass/Hold/Reject.

    python3 tests/test_calc.py

The fee table here is made up for the tests (round numbers that are easy to
check by hand); the real one is fees_us.json.
"""
from __future__ import annotations

import csv
import datetime as dt
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import calc as C  # noqa: E402

TODAY = dt.date(2026, 12, 7)

FEES = {
    "marketplace": "TEST", "read_date": "2026-12-07",
    "plan": {"individual_per_item": 0.99, "professional_monthly": 39.99},
    "referral": {"min_fee": 0.30, "categories": {
        "kitchen": {"mode": "whole", "tiers": [{"pct": 0.15}]},
        "beauty": {"mode": "whole", "tiers": [{"max_price": 10.0, "pct": 0.08}, {"pct": 0.15}]},
        "electronics_acc": {"mode": "marginal", "tiers": [{"up_to": 100.0, "pct": 0.15}, {"pct": 0.08}]},
    }},
    "fba": {
        "dim_divisor": 139,
        "size_tiers": [
            {"name": "small_standard", "max_weight_lb": 1.0, "max_dims_in": [15, 12, 0.75], "uses_dim_weight": False},
            {"name": "large_standard", "max_weight_lb": 20.0, "max_dims_in": [18, 14, 8], "uses_dim_weight": True},
        ],
        "fulfillment": {
            "small_standard": [
                {"price_below": 10, "rows": [{"max_oz": 8, "fee": 2.00}, {"max_oz": 16, "fee": 2.50}]},
                {"price_max": 50, "rows": [{"max_oz": 8, "fee": 3.00}, {"max_oz": 16, "fee": 3.50}]},
                {"rows": [{"max_oz": 8, "fee": 3.25}, {"max_oz": 16, "fee": 3.75}]},
            ],
            "large_standard": [
                {"price_below": 10, "rows": [{"max_oz": 16, "fee": 3.00}, {"max_oz": 48, "fee": 4.00},
                                             {"max_oz": 320, "fee": 5.00, "from_oz": 48, "step_oz": 4, "per_step": 0.10}]},
                {"rows": [{"max_oz": 16, "fee": 4.00}, {"max_oz": 48, "fee": 5.00},
                          {"max_oz": 320, "fee": 6.00, "from_oz": 48, "step_oz": 4, "per_step": 0.10}]},
            ],
        },
        "storage_per_cuft": {"jan_sep": 1.00, "oct_dec": 3.00},
        "inbound_placement_per_unit": {"small_standard": 0.20, "large_standard": 0.30},
    },
    "defaults": {"prep_per_unit": 0.50, "inbound_ship_per_lb": 1.00, "return_rate": 0.0, "unsellable_share": 0.5,
                 "refund_admin_pct": 0.2, "refund_admin_max": 5.0, "storage_months": 1},
}

OPTS = {"min_profit": 5.0, "min_roi": 0.30, "plan": "individual", "monthly_units": 40, "storage_months": 1,
        "start_month": 6, "max_price_age": 14, "today": TODAY, "fees_path": "test"}

# 12 x 8.64 x 2 in = 207.36 in^3 = exactly 0.12 cu ft; 1.5 lb -> large standard (2 in > 0.75)
ROW = {
    "id": "c1", "name": "Test pan", "asin": "B000TEST01", "brand": "Acme", "variant": "10 in", "pack_count": "1",
    "category": "kitchen", "fulfillment": "fba", "sell_price": "40", "price_source": "amazon.com buy box",
    "price_date": "2026-12-06", "buy_cost": "12", "buy_source": "test", "units": "5",
    "weight_lb": "1.5", "length_in": "12", "width_in": "8.64", "height_in": "2",
    "can_list": "yes", "authenticity": "invoice", "match_confirmed": "yes",
}


def cand(**over):
    row = dict(ROW)
    row.update({k: str(v) for k, v in over.items()})
    return C.parse_candidate(row)


class Fees(unittest.TestCase):
    def test_referral_whole_rate_and_minimum(self):
        self.assertEqual(C.referral_fee(40, "kitchen", FEES), 6.00)
        self.assertEqual(C.referral_fee(1.00, "kitchen", FEES), 0.30)  # minimum fee

    def test_referral_rate_chosen_by_price(self):
        self.assertEqual(C.referral_fee(10.00, "beauty", FEES), 0.80)
        self.assertEqual(C.referral_fee(10.01, "beauty", FEES), 1.50)

    def test_referral_marginal_bands(self):
        self.assertEqual(C.referral_fee(150, "electronics_acc", FEES), 19.00)  # 15 + 50 * 8 %

    def test_unknown_category_is_an_error(self):
        with self.assertRaises(KeyError):
            C.referral_fee(10, "nope", FEES)

    def test_size_tier(self):
        self.assertEqual(C.size_tier(0.5, [10, 6, 0.5], FEES), "small_standard")
        self.assertEqual(C.size_tier(0.5, [10, 6, 1.0], FEES), "large_standard")
        self.assertEqual(C.size_tier(25, [10, 6, 1.0], FEES), "oversize")

    def test_dim_weight_for_large_standard(self):
        # 10 x 10 x 7 = 700 / 139 = 5.04 lb dim weight beats 1 lb actual
        oz = C.shipping_weight_oz(1.0, [10, 10, 7], "large_standard", FEES)
        self.assertAlmostEqual(oz, 700 / 139 * 16, places=6)

    def test_fba_price_bands(self):
        dims = [10, 6, 0.5]
        self.assertEqual(C.fba_fee(9.99, 0.4, dims, FEES)[0], 2.00)
        self.assertEqual(C.fba_fee(10.00, 0.4, dims, FEES)[0], 3.00)
        self.assertEqual(C.fba_fee(50.00, 0.4, dims, FEES)[0], 3.00)
        self.assertEqual(C.fba_fee(50.01, 0.4, dims, FEES)[0], 3.25)

    def test_fba_per_step_above_3_lb(self):
        # 4 lb actual, small box: 64 oz -> 16 oz over 48 = 4 steps of 4 oz
        fee, tier, _ = C.fba_fee(20, 4.0, [10, 5, 3], FEES)
        self.assertEqual(tier, "large_standard")
        self.assertEqual(fee, 6.40)

    def test_storage_crosses_into_january(self):
        # 0.12 cu ft: December at $3, January at $1
        self.assertEqual(C.storage_fee([12, 8.64, 2], 2, 12, FEES), 0.48)
        self.assertEqual(C.storage_fee([12, 8.64, 2], 0.5, 6, FEES), 0.06)

    def test_fuel_surcharge_on_fulfilment_fee(self):
        fees = json.loads(json.dumps(FEES))
        fees["fba"]["fuel_surcharge_pct"] = 0.035
        self.assertEqual(C.fba_fee(20, 0.4, [10, 6, 0.5], fees)[0], 3.11)  # 3.00 x 1.035 = 3.105, rounded half up

    def test_low_price_rates_withheld_from_some_categories(self):
        fees = json.loads(json.dumps(FEES))
        fees["fba"]["low_price_excluded"] = ["automotive"]
        self.assertEqual(C.fba_fee(8, 0.4, [10, 6, 0.5], fees, "kitchen")[0], 2.00)
        self.assertEqual(C.fba_fee(8, 0.4, [10, 6, 0.5], fees, "automotive")[0], 3.00)

    def test_placement_by_weight(self):
        fees = json.loads(json.dumps(FEES))
        fees["fba"]["inbound_placement_per_unit"]["large_standard"] = [{"max_oz": 12, "fee": 0.40},
                                                                       {"max_oz": 24, "fee": 0.50}]
        self.assertEqual(C.placement_fee("large_standard", 12, fees), 0.40)
        self.assertEqual(C.placement_fee("large_standard", 12.5, fees), 0.50)

    def test_closing_fee_for_media(self):
        fees = json.loads(json.dumps(FEES))
        fees["referral"]["categories"]["kitchen"]["closing_fee"] = 1.80
        c, _ = cand()
        e = C.unit_economics(40, c, fees, OPTS)
        self.assertEqual(e["closing"], 1.80)
        self.assertEqual(e["profit"], 13.59 - 1.80)

    def test_plan_fee(self):
        self.assertEqual(C.plan_fee_per_unit(FEES, "individual", 10), 0.99)
        self.assertEqual(C.plan_fee_per_unit(FEES, "professional", 40), 1.00)


class Economics(unittest.TestCase):
    def test_every_line_by_hand(self):
        c, _ = cand()
        e = C.unit_economics(40, c, FEES, OPTS)
        # large standard, 1.5 lb actual vs 207.36/139 = 1.49 lb dim -> 24 oz -> $5.00
        self.assertEqual(e["size_tier"], "large_standard")
        self.assertEqual(e["referral"], 6.00)
        self.assertEqual(e["fulfilment"], 5.00)
        self.assertEqual(e["inbound_ship"], 1.50)
        self.assertEqual(e["placement"], 0.30)
        self.assertEqual(e["storage"], 0.12)
        self.assertEqual(e["prep"], 0.50)
        self.assertEqual(e["plan_fee"], 0.99)
        self.assertEqual(e["returns"], 0.00)
        self.assertEqual(e["landed_cost"], 14.30)
        # 12 + .5 + 1.5 + .3 + 6 + 5 + .12 + .99 = 26.41
        self.assertEqual(e["total_cost"], 26.41)
        self.assertEqual(e["profit"], 13.59)
        self.assertAlmostEqual(e["roi"], 13.59 / 14.30, places=4)

    def test_returns_allowance(self):
        c, _ = cand(return_rate="0.10")
        e = C.unit_economics(40, c, FEES, OPTS)
        # 10 % x (fulfilment 5 + admin min(5, 1.20) + half of landed 14.30) = 0.1 x 13.35
        self.assertEqual(e["returns"], 1.34)

    def test_minus_10_recomputes_referral(self):
        c, _ = cand()
        e = C.unit_economics(36, c, FEES, OPTS)
        self.assertEqual(e["referral"], 5.40)

    def test_merchant_fulfilled(self):
        c, _ = cand(fulfillment="fbm", fbm_ship_cost="4.25")
        e = C.unit_economics(40, c, FEES, OPTS)
        self.assertEqual(e["fulfilment"], 4.25)
        self.assertEqual((e["storage"], e["placement"], e["prep"]), (0.0, 0.0, 0.0))

    def test_merchant_needs_postage(self):
        c, _ = cand(fulfillment="fbm")
        with self.assertRaises(ValueError):
            C.unit_economics(40, c, FEES, OPTS)

    def test_lowest_price_is_the_first_that_meets(self):
        c, _ = cand()
        p = C.lowest_price(c, FEES, OPTS, 5.0, 0.30, 100)
        self.assertTrue(C.meets(C.unit_economics(p, c, FEES, OPTS), 5.0, 0.30))
        self.assertFalse(C.meets(C.unit_economics(p - 0.01, c, FEES, OPTS), 5.0, 0.30))


class Verdicts(unittest.TestCase):
    def verdict(self, **over):
        return C.screen(*cand(**over), FEES, OPTS, TODAY)

    def test_pass(self):
        r = self.verdict()
        self.assertEqual(r["verdict"], "Pass", r["reasons"])
        self.assertEqual(r["cash_required"], 5 * 14.30)

    def test_misses_targets_is_reject(self):
        r = self.verdict(sell_price="22")
        self.assertEqual(r["verdict"], "Reject")
        self.assertIn("misses targets", r["reasons"][0])

    def test_fails_only_at_minus_10_is_hold(self):
        # find a price that meets now but not at -10 %
        c, _ = cand()
        p = C.lowest_price(c, FEES, OPTS, 5.0, 0.30, 100)
        r = self.verdict(sell_price=f"{p:.2f}")
        self.assertEqual(r["verdict"], "Hold")
        self.assertEqual(r["numbers"], "meets now, fails at -10%")

    def test_unchecked_listing_is_hold(self):
        r = self.verdict(can_list="unknown")
        self.assertEqual(r["verdict"], "Hold")
        self.assertTrue(any("eligibility" in x for x in r["reasons"]))

    def test_approval_needed_is_hold(self):
        self.assertEqual(self.verdict(can_list="approval")["verdict"], "Hold")

    def test_cannot_list_is_reject(self):
        self.assertEqual(self.verdict(can_list="no")["verdict"], "Reject")

    def test_blocker_is_reject(self):
        self.assertEqual(self.verdict(blockers="hazmat (aerosol)")["verdict"], "Reject")

    def test_unconfirmed_match_and_no_proof_are_holds(self):
        r = self.verdict(match_confirmed="no", authenticity="none")
        self.assertEqual(r["verdict"], "Hold")
        self.assertEqual(len(r["reasons"]), 2)

    def test_missing_data_is_hold_without_numbers(self):
        r = self.verdict(weight_lb="")
        self.assertEqual(r["verdict"], "Hold")
        self.assertIsNone(r["base"])
        self.assertIn("weight_lb", r["reasons"][0])

    def test_stale_or_undated_price_is_hold(self):
        self.assertEqual(self.verdict(price_date="2026-10-01")["verdict"], "Hold")
        self.assertEqual(self.verdict(price_date="")["verdict"], "Hold")

    def test_targets_are_configurable(self):
        # at $28: profit $3.39, ROI 24 %; at $25.20: profit $1.01, ROI 7 %
        self.assertEqual(self.verdict(sell_price="28")["verdict"], "Reject")
        r = C.screen(*cand(sell_price="28"), FEES, dict(OPTS, min_profit=1.0, min_roi=0.05), TODAY)
        self.assertEqual(r["verdict"], "Pass", r["reasons"])


class CommandLine(unittest.TestCase):
    def test_screen_writes_csv_and_markdown(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / "fees.json").write_text(json.dumps(FEES))
            with open(d / "cands.csv", "w", newline="") as f:
                w = csv.DictWriter(f, fieldnames=list(ROW) + ["estimates"])
                w.writeheader()
                w.writerow(dict(ROW, estimates="weight_lb"))
                w.writerow(dict(ROW, id="c2", sell_price="22"))
            run = subprocess.run([sys.executable, str(HERE / "calc.py"), "screen", str(d / "cands.csv"),
                                  "--fees", str(d / "fees.json"), "--out", str(d / "sheet"), "--today", "2026-12-07",
                                  "--start-month", "6", "--storage-months", "1"],
                                 capture_output=True, text=True)
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertIn("1 Pass, 0 Hold, 1 Reject", run.stdout)
            rows = list(csv.DictReader(open(d / "sheet.csv")))
            self.assertEqual([r["verdict"] for r in rows], ["Pass", "Reject"])
            self.assertEqual(rows[0]["profit"], "13.59")
            md = (d / "sheet.md").read_text()
            self.assertIn("(est.)", md)
            self.assertIn("-10%", md)


class RealFeeTable(unittest.TestCase):
    """fees_us.json is well-formed, dated and sourced, and prices the example candidates."""

    def test_fee_file(self):
        fees = C.load_fees()
        self.assertEqual(fees["marketplace"], "US")
        dt.date.fromisoformat(fees["read_date"])
        self.assertTrue(fees["sources"])
        for cat in fees["referral"]["categories"].values():
            self.assertIn(cat.get("mode", "whole"), ("whole", "marginal"))

    def test_example_candidates_screen(self):
        fees = C.load_fees()
        rows = C.read_candidates(HERE / "fixtures" / "example_candidates.csv")
        self.assertTrue(rows)
        for row in rows:
            r = C.screen(*C.parse_candidate(row), fees, dict(OPTS, start_month=12), TODAY)
            self.assertIn(r["verdict"], ("Pass", "Hold", "Reject"))


if __name__ == "__main__":
    unittest.main()
