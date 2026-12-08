"""Margin sheet for the Shopify pilot: contribution per order, break-even CAC,
and how many orders cover the month's Shopify and app costs.

    python3 margin.py fixtures/example-pilot.json            # sheet to the terminal
    python3 margin.py data/pilot.json --out out/margin       # margin.md + margin.csv
    python3 margin.py data/pilot.json --cac 8 12 15          # orders needed at those CACs

Every input carries where it came from: published (Shopify's or the supplier's
public page), supplier (a quote or the supplier app for Markus's account),
account (Markus's own Shopify admin), set (a price he chose) or estimate. A bare
number counts as an estimate. The sheet lists every estimate still in it, so
nothing guessed passes for a fact.

Model, per order (one customer, one order, no repeat purchase):
  collected     = price + shipping charged - expected discount
  payment fee   = collected x card % + fixed fee (+ the third-party fee % if
                  not on Shopify Payments)
  landed cost   = supplier cost + supplier shipping + supplier order fee + packaging
  return cost   = what is refunded + return label paid by the store
                  - what is recovered (resold or credited by the supplier)
                  - the payment fee, only if refunds give it back
  contribution  = collected - payment fee - landed cost - return rate x return cost
  break-even CAC  = contribution (ad spend per first order that leaves zero)
  break-even ROAS = collected / contribution
  orders to cover fixed costs = ceil(fixed monthly / (contribution - CAC))
"""
import argparse
import csv
import json
import math
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
FEES = HERE / "shopify_fees.json"
SOURCES = {"published", "supplier", "account", "set", "estimate"}

PRODUCT_FIELDS = [
    # field, required, default
    ("price", True, None),
    ("shipping_charged", False, 0.0),
    ("supplier_cost", True, None),
    ("supplier_shipping", True, None),
    ("supplier_order_fee", False, 0.0),
    ("packaging", False, 0.0),
    ("return_label", False, 0.0),
    ("recovered_on_return", False, 0.0),
]
ASSUMPTION_FIELDS = [
    ("return_rate", 0.0),      # share of orders refunded, 0-1
    ("discount_share", 0.0),   # share of orders that use a discount code, 0-1
    ("discount_pct", 0.0),     # size of that discount, % off the item price
]


def val(x, where):
    """A number, or {"value": n, "source": s, "note": ...}. Returns (value, source)."""
    if isinstance(x, bool):
        raise ValueError(f"{where}: expected a number, got {x!r}")
    if isinstance(x, (int, float)):
        return float(x), "estimate"
    if isinstance(x, dict) and isinstance(x.get("value"), (int, float)) and not isinstance(x.get("value"), bool):
        src = x.get("source", "estimate")
        if src not in SOURCES:
            raise ValueError(f"{where}: source {src!r} is not one of {sorted(SOURCES)}")
        return float(x["value"]), src
    raise ValueError(f"{where}: expected a number or {{value, source}}, got {x!r}")


def load_fees(path=FEES):
    return json.loads(pathlib.Path(path).read_text())


def payment_terms(pilot, fees):
    """Card %, fixed fee and extra % per order, with their sources."""
    plan_name = pilot.get("plan", "basic")
    if plan_name not in fees["plans"]:
        raise ValueError(f"plan {plan_name!r} is not in {sorted(fees['plans'])}")
    plan = fees["plans"][plan_name]
    src = fees.get("source", "published")
    if pilot.get("payments", "shopify_payments") == "shopify_payments":
        return {"pct": plan["online_pct"], "fixed": plan["online_fixed"], "extra_pct": 0.0,
                "source": src, "label": f"Shopify Payments, {plan_name}: {plan['online_pct']}% + ${plan['online_fixed']:.2f}"}
    gw = pilot.get("third_party", {})
    pct, s1 = val(gw.get("pct", 0), "third_party.pct")
    fixed, s2 = val(gw.get("fixed", 0), "third_party.fixed")
    return {"pct": pct, "fixed": fixed, "extra_pct": plan["third_party_fee_pct"],
            "source": "estimate" if "estimate" in (s1, s2) else s1,
            "label": f"third-party gateway {pct}% + ${fixed:.2f}, plus Shopify's {plan['third_party_fee_pct']}% ({plan_name})"}


def fixed_costs(pilot, fees):
    """Monthly fixed costs: the Shopify plan (from the fees file unless given) plus listed items."""
    items = []
    plan_name = pilot.get("plan", "basic")
    billing = pilot.get("billing", "monthly")
    if not any(i.get("kind") == "plan" for i in pilot.get("fixed_monthly", [])):
        plan = fees["plans"][plan_name]
        usd = plan["monthly"] if billing == "monthly" else plan["monthly_if_yearly"]
        items.append({"item": f"Shopify {plan_name} ({billing})", "usd": float(usd),
                      "source": fees.get("source", "published")})
    for i, it in enumerate(pilot.get("fixed_monthly", [])):
        usd, src = val(it.get("usd"), f"fixed_monthly[{i}].usd")
        items.append({"item": it.get("item", f"item {i}"), "usd": usd, "source": src})
    return items


def product_contribution(prod, assume, pay):
    """Per-order figures for one product. assume holds plain floats."""
    v = {}
    for name, required, default in PRODUCT_FIELDS:
        if name in prod:
            v[name], _ = val(prod[name], f"{prod.get('sku', '?')}.{name}")
        elif required:
            raise ValueError(f"{prod.get('sku', '?')}: {name} is required")
        else:
            v[name] = default
    refund_shipping = bool(prod.get("refund_shipping", assume["refund_shipping"]))

    discount = assume["discount_share"] * assume["discount_pct"] / 100.0 * v["price"]
    collected = v["price"] + v["shipping_charged"] - discount
    payment_fee = collected * (pay["pct"] + pay["extra_pct"]) / 100.0 + pay["fixed"]
    landed = v["supplier_cost"] + v["supplier_shipping"] + v["supplier_order_fee"] + v["packaging"]
    refunded = v["price"] - discount + (v["shipping_charged"] if refund_shipping else 0.0)
    fee_back = payment_fee if assume["refund_fee_returned"] else 0.0
    return_cost = refunded + v["return_label"] - v["recovered_on_return"] - fee_back
    expected_returns = assume["return_rate"] * return_cost
    contribution = collected - payment_fee - landed - expected_returns
    return {
        "sku": prod.get("sku", "?"), "name": prod.get("name", prod.get("sku", "?")),
        "price": v["price"], "shipping_charged": v["shipping_charged"],
        "discount": discount, "collected": collected, "payment_fee": payment_fee,
        "landed": landed, "expected_returns": expected_returns, "contribution": contribution,
        "margin_pct": 100.0 * contribution / collected if collected else 0.0,
        "breakeven_cac": contribution,
        "breakeven_roas": collected / contribution if contribution > 0 else None,
    }


def orders_to_cover(fixed_total, contribution, cac=0.0):
    """Orders a month to pay the fixed costs, or None if each order loses money at this CAC."""
    per = contribution - cac
    if per <= 0:
        return None
    return math.ceil(round(fixed_total / per, 9))


def estimates_left(pilot):
    out = []
    for name, _ in ASSUMPTION_FIELDS:
        a = pilot.get("assumptions", {})
        if name in a and val(a[name], name)[1] == "estimate":
            out.append(f"assumption {name}")
    for p in pilot.get("products", []):
        for name, _, _ in PRODUCT_FIELDS:
            if name in p and val(p[name], name)[1] == "estimate":
                out.append(f"{p.get('sku', '?')} {name}")
    for i, it in enumerate(pilot.get("fixed_monthly", [])):
        if val(it.get("usd"), "usd")[1] == "estimate":
            out.append(f"fixed cost {it.get('item', i)}")
    return out


def compute(pilot, fees=None, cacs=()):
    fees = fees or load_fees()
    a = pilot.get("assumptions", {})
    assume = {name: val(a.get(name, d), name)[0] for name, d in ASSUMPTION_FIELDS}
    assume["refund_fee_returned"] = bool(a.get("refund_fee_returned", False))
    assume["refund_shipping"] = bool(a.get("refund_shipping", False))
    for name in ("return_rate", "discount_share"):
        if not 0.0 <= assume[name] <= 1.0:
            raise ValueError(f"{name} is a share between 0 and 1, got {assume[name]}")
    pay = payment_terms(pilot, fees)
    rows = [product_contribution(p, assume, pay) for p in pilot["products"]]
    fixed = fixed_costs(pilot, fees)
    fixed_total = sum(i["usd"] for i in fixed)

    # Blended order: weighted by "mix" (share of orders), equal if not given.
    weights = [float(p.get("mix", 1.0)) for p in pilot["products"]]
    wsum = sum(weights) or 1.0
    blend = {k: sum(r[k] * w for r, w in zip(rows, weights)) / wsum
             for k in ("collected", "payment_fee", "landed", "expected_returns", "contribution")}
    blend["breakeven_cac"] = blend["contribution"]
    blend["breakeven_roas"] = blend["collected"] / blend["contribution"] if blend["contribution"] > 0 else None
    cover = {"organic": orders_to_cover(fixed_total, blend["contribution"])}
    for c in cacs:
        cover[c] = orders_to_cover(fixed_total, blend["contribution"], c)
    return {"name": pilot.get("name", "pilot"), "fees_seen": fees.get("seen"), "fees_source": fees.get("source"),
            "payment": pay["label"], "assume": assume, "rows": rows, "fixed": fixed,
            "fixed_total": fixed_total, "blend": blend, "cover": cover,
            "estimates": estimates_left(pilot), "trial": fees.get("trial_offer")}


def money(x):
    return "n/a" if x is None else f"${x:,.2f}"


def render_md(r):
    L = [f"# Margin sheet: {r['name']}", "",
         f"Shopify figures: {r['fees_source']}, seen {r['fees_seen']}. Payments: {r['payment']}.",
         f"Assumptions: return rate {r['assume']['return_rate']:.0%}, "
         f"{r['assume']['discount_share']:.0%} of orders use a {r['assume']['discount_pct']:g}% discount, "
         f"processing fee {'returned' if r['assume']['refund_fee_returned'] else 'kept by Shopify'} on refunds, "
         f"original shipping {'refunded' if r['assume']['refund_shipping'] else 'not refunded'}.", "",
         "## Per order", "",
         "| Product | Price | Ship charged | Discount | Collected | Payment fee | Landed cost | Returns (expected) | Contribution | Margin | Break-even CAC | Break-even ROAS |",
         "|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for x in r["rows"]:
        roas = "n/a" if x["breakeven_roas"] is None else f"{x['breakeven_roas']:.2f}"
        L.append(f"| {x['name']} | {money(x['price'])} | {money(x['shipping_charged'])} | {money(x['discount'])} | "
                 f"{money(x['collected'])} | {money(x['payment_fee'])} | {money(x['landed'])} | "
                 f"{money(x['expected_returns'])} | **{money(x['contribution'])}** | {x['margin_pct']:.1f}% | "
                 f"{money(x['breakeven_cac'])} | {roas} |")
    b = r["blend"]
    roas = "n/a" if b["breakeven_roas"] is None else f"{b['breakeven_roas']:.2f}"
    L += ["", f"Blended order (by mix): collected {money(b['collected'])}, contribution **{money(b['contribution'])}**, "
              f"break-even CAC **{money(b['breakeven_cac'])}**, break-even ROAS {roas}.", "",
          "## Monthly fixed costs", "", "| Item | $/month | Source |", "|---|---|---|"]
    for i in r["fixed"]:
        L.append(f"| {i['item']} | {money(i['usd'])} | {i['source']} |")
    L += [f"| **Total** | **{money(r['fixed_total'])}** | |", "", "## Orders a month to cover fixed costs", ""]
    for k, n in r["cover"].items():
        label = "with no ad spend" if k == "organic" else f"at CAC {money(k)}"
        L.append(f"- {label}: " + ("never: each order loses money at this CAC" if n is None else f"**{n}** orders"))
    if r.get("trial"):
        L += ["", f"Trial offer seen on Shopify's pages: \"{r['trial']['text']}\" ({r['trial']['status']}). "
                  "Not used above: the sheet uses the full plan price."]
    L += ["", "## Still estimates", ""]
    L += [f"- {e}" for e in r["estimates"]] or ["- none: every figure is from a published page, a supplier quote, the account or a set price"]
    return "\n".join(L) + "\n"


def write_csv(r, path):
    cols = ["sku", "name", "price", "shipping_charged", "discount", "collected", "payment_fee",
            "landed", "expected_returns", "contribution", "margin_pct", "breakeven_cac", "breakeven_roas"]
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(cols)
        for x in r["rows"]:
            w.writerow([x[c] if not isinstance(x[c], float) else round(x[c], 4) for c in cols])


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("pilot", help="pilot JSON (see fixtures/example-pilot.json)")
    ap.add_argument("--fees", default=str(FEES), help="Shopify fees JSON (default: shopify_fees.json)")
    ap.add_argument("--cac", type=float, nargs="*", default=[], help="customer acquisition costs to test")
    ap.add_argument("--out", help="folder for margin.md and margin.csv")
    a = ap.parse_args(argv)
    r = compute(json.loads(pathlib.Path(a.pilot).read_text()), load_fees(a.fees), a.cac)
    md = render_md(r)
    if a.out:
        out = pathlib.Path(a.out)
        out.mkdir(parents=True, exist_ok=True)
        (out / "margin.md").write_text(md)
        write_csv(r, out / "margin.csv")
        print(f"wrote {out / 'margin.md'} and {out / 'margin.csv'}")
    else:
        sys.stdout.write(md)


if __name__ == "__main__":
    main()
