"""Margin sheet maths, checked against figures worked by hand. Free, offline.
    python3 tests/test_margin.py
"""
import copy, json, pathlib, sys, tempfile, unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import margin  # noqa: E402

FEES = margin.load_fees()
EXAMPLE = json.loads((ROOT / "fixtures" / "example-pilot.json").read_text())


class T(unittest.TestCase):
    def test_fees_file_has_published_basic_rates(self):
        b = FEES["plans"]["basic"]
        self.assertEqual((b["monthly"], b["online_pct"], b["online_fixed"], b["third_party_fee_pct"]), (39, 2.9, 0.30, 2.0))
        self.assertEqual(FEES["seen"], "2026-12-07")

    def test_example_by_hand(self):
        # discount 0.3*10%*29 = 0.87; collected 28.13; fee 28.13*2.9% + 0.30 = 1.11577
        # landed 8 + 5 = 13; returns 5% of 28.13 = 1.4065; contribution 12.60773
        r = margin.compute(EXAMPLE, FEES, cacs=[10, 13])
        x = r["rows"][0]
        self.assertAlmostEqual(x["discount"], 0.87)
        self.assertAlmostEqual(x["collected"], 28.13)
        self.assertAlmostEqual(x["payment_fee"], 1.11577)
        self.assertAlmostEqual(x["landed"], 13.0)
        self.assertAlmostEqual(x["expected_returns"], 1.4065)
        self.assertAlmostEqual(x["contribution"], 12.60773)
        self.assertAlmostEqual(x["breakeven_cac"], 12.60773)
        self.assertAlmostEqual(x["breakeven_roas"], 28.13 / 12.60773)
        self.assertEqual(r["fixed_total"], 39.0)  # Basic monthly + $0 app
        self.assertEqual(r["cover"]["organic"], 4)  # 39 / 12.61 = 3.09
        self.assertEqual(r["cover"][10], 15)        # 39 / 2.61 = 14.96
        self.assertIsNone(r["cover"][13])           # CAC above contribution: never covers

    def test_third_party_gateway_adds_shopify_fee(self):
        p = copy.deepcopy(EXAMPLE)
        p["payments"] = "third_party"
        p["third_party"] = {"pct": {"value": 3.49, "source": "published"}, "fixed": {"value": 0.49, "source": "published"}}
        x = margin.compute(p, FEES)["rows"][0]
        self.assertAlmostEqual(x["payment_fee"], 28.13 * (3.49 + 2.0) / 100 + 0.49)

    def test_refund_options(self):
        p = copy.deepcopy(EXAMPLE)
        p["assumptions"]["refund_fee_returned"] = True
        p["products"][0].update(shipping_charged={"value": 4.0, "source": "set"}, return_label=6.0, recovered_on_return=2.0)
        p["assumptions"]["refund_shipping"] = True
        x = margin.compute(p, FEES)["rows"][0]
        collected = 29 - 0.87 + 4
        fee = collected * 0.029 + 0.30
        ret = 0.05 * ((29 - 0.87 + 4) + 6 - 2 - fee)
        self.assertAlmostEqual(x["expected_returns"], ret)
        self.assertAlmostEqual(x["contribution"], collected - fee - 13 - ret)

    def test_yearly_billing_and_extra_fixed_costs(self):
        p = copy.deepcopy(EXAMPLE)
        p["billing"] = "yearly"
        p["fixed_monthly"].append({"item": "Domain (12/yr)", "usd": {"value": 1.0, "source": "published"}})
        r = margin.compute(p, FEES)
        self.assertEqual(r["fixed_total"], 29 + 0 + 1)

    def test_plan_given_explicitly_is_not_double_counted(self):
        p = copy.deepcopy(EXAMPLE)
        p["fixed_monthly"] = [{"item": "Shopify Basic, $1 offer (in checkout)", "kind": "plan", "usd": {"value": 1, "source": "account"}}]
        self.assertEqual(margin.compute(p, FEES)["fixed_total"], 1.0)

    def test_blend_uses_mix(self):
        p = copy.deepcopy(EXAMPLE)
        second = copy.deepcopy(p["products"][0])
        second.update(sku="EX-2", supplier_cost={"value": 4.0, "source": "supplier"}, mix=3)
        p["products"].append(second)
        r = margin.compute(p, FEES)
        c1, c2 = r["rows"][0]["contribution"], r["rows"][1]["contribution"]
        self.assertAlmostEqual(c2 - c1, 4.0)
        self.assertAlmostEqual(r["blend"]["contribution"], (c1 * 1 + c2 * 3) / 4)

    def test_estimates_are_listed_and_bare_numbers_count_as_estimates(self):
        p = copy.deepcopy(EXAMPLE)
        p["products"][0]["packaging"] = 0.5
        est = margin.compute(p, FEES)["estimates"]
        for e in ("assumption return_rate", "EX-1 supplier_cost", "EX-1 supplier_shipping", "EX-1 packaging",
                  "fixed cost Supplier app (free plan assumed)"):
            self.assertIn(e, est)
        self.assertNotIn("EX-1 price", est)  # a set price is a decision, not an estimate

    def test_bad_inputs_are_refused(self):
        for mutate, msg in [
            (lambda p: p["products"][0].update(price={"value": 29, "source": "guess"}), "source"),
            (lambda p: p["products"][0].pop("supplier_cost"), "required"),
            (lambda p: p["assumptions"].update(return_rate=5), "between 0 and 1"),
            (lambda p: p.update(plan="starter"), "plan"),
        ]:
            p = copy.deepcopy(EXAMPLE)
            mutate(p)
            with self.assertRaisesRegex(ValueError, msg):
                margin.compute(p, FEES)

    def test_losing_product_has_no_roas_and_never_covers(self):
        p = copy.deepcopy(EXAMPLE)
        p["products"][0]["supplier_cost"] = {"value": 40.0, "source": "supplier"}
        r = margin.compute(p, FEES)
        self.assertLess(r["rows"][0]["contribution"], 0)
        self.assertIsNone(r["rows"][0]["breakeven_roas"])
        self.assertIsNone(r["cover"]["organic"])
        self.assertIn("never", margin.render_md(r))

    def test_cli_writes_md_and_csv(self):
        with tempfile.TemporaryDirectory() as d:
            margin.main([str(ROOT / "fixtures" / "example-pilot.json"), "--out", d, "--cac", "10"])
            md = (pathlib.Path(d) / "margin.md").read_text()
            self.assertIn("$12.61", md)
            self.assertIn("**15** orders", md)
            self.assertIn("Still estimates", md)
            self.assertIn("unconfirmed", md)
            rows = (pathlib.Path(d) / "margin.csv").read_text().splitlines()
            self.assertEqual(len(rows), 2)
            self.assertTrue(rows[1].startswith("EX-1,Example product,29.0"))


if __name__ == "__main__":
    unittest.main()
