#!/usr/bin/env python3
"""Amazon reselling calculator: candidates CSV in, sourcing sheet out (CSV + markdown).

    python3 calc.py screen fixtures/example_candidates.csv              # example data
    python3 calc.py screen private/candidates.csv --out out/sheet      # Markus's list
    python3 calc.py screen private/candidates.csv --min-profit 4 --min-roi 0.25

Per unit it adds up product cost, prep, inbound shipping, the referral fee, the
FBA (or merchant) fulfilment fee, storage, the inbound placement fee, the plan's
per-item fee and an allowance for returns; then profit, ROI and the cash the
planned units tie up, the same again at a 10% lower price, the break-even price
and the lowest price that still meets the targets. Each candidate is marked
Pass, Hold or Reject with its reasons.

ROI here = profit / landed cost per unit (buy cost + prep + inbound shipping +
placement fee), which is stricter than profit / buy cost.

Fees come from fees_us.json (Amazon's published US fee pages, with the date
they were read). Nothing here touches Amazon: no account, no API, no listing,
no price change.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import math
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
DEFAULT_FEES = HERE / "fees_us.json"

MIN_PROFIT = 5.00   # Markus's starting target, $ per unit
MIN_ROI = 0.30      # Markus's starting target, 30 %
DROP = 0.10         # the "price falls 10 %" scenario


# ---------------------------------------------------------------- helpers ---

def money(x) -> float:
    return round(float(x) + 1e-9, 2)


def num(row: dict, key: str, default=None):
    """A number from a CSV cell, or default when the cell is empty."""
    v = (row.get(key) or "").strip().replace("$", "").replace(",", "")
    if v == "":
        return default
    return float(v)


def load_fees(path: pathlib.Path = DEFAULT_FEES) -> dict:
    return json.loads(pathlib.Path(path).read_text())


# ------------------------------------------------------------------- fees ---

def referral_fee(price: float, category: str, fees: dict) -> float:
    ref = fees["referral"]
    cat = ref["categories"].get(category)
    if cat is None:
        raise KeyError(f"unknown category '{category}' (known: {', '.join(sorted(ref['categories']))})")
    if cat.get("mode", "whole") == "whole":
        # one rate for the whole price, chosen by the price
        pct = next(t["pct"] for t in cat["tiers"] if t.get("max_price") is None or price <= t["max_price"])
        fee = price * pct
    else:
        # marginal: each rate applies to the part of the price inside its band
        fee, lower = 0.0, 0.0
        for t in cat["tiers"]:
            upper = t.get("up_to")
            part = (min(price, upper) if upper is not None else price) - lower
            if part > 0:
                fee += part * t["pct"]
            if upper is None or price <= upper:
                break
            lower = upper
    return money(max(fee, cat.get("min_fee", ref.get("min_fee", 0.0))))


def size_tier(weight_lb: float, dims_in: list[float], fees: dict) -> str:
    longest, median, shortest = sorted(dims_in, reverse=True)
    for t in fees["fba"]["size_tiers"]:
        L, M, S = t["max_dims_in"]
        if weight_lb <= t["max_weight_lb"] and longest <= L and median <= M and shortest <= S:
            return t["name"]
    return "oversize"


def shipping_weight_oz(weight_lb: float, dims_in: list[float], tier: str, fees: dict) -> float:
    fba = fees["fba"]
    t = next(t for t in fba["size_tiers"] if t["name"] == tier)
    w = weight_lb
    if t.get("uses_dim_weight"):
        L, W, H = dims_in
        w = max(w, L * W * H / fba["dim_divisor"])
    return w * 16


def by_weight(rows: list[dict], oz: float, what: str) -> float:
    """Fee from a weight table: first row whose max_oz holds the weight; optional base + $x per step above."""
    for row in rows:
        if row.get("max_oz") is None or oz <= row["max_oz"] + 1e-9:
            fee = row["fee"]
            if "per_step" in row:  # e.g. base + $0.08 per 4 oz above 3 lb
                over = max(0.0, oz - row["from_oz"])
                fee += math.ceil(over / row["step_oz"] - 1e-9) * row["per_step"]
            return fee
    raise ValueError(f"no {what} row for {oz:.1f} oz")


def fba_fee(price: float, weight_lb: float, dims_in: list[float], fees: dict,
            category: str | None = None) -> tuple[float, str, float]:
    fba = fees["fba"]
    tier = size_tier(weight_lb, dims_in, fees)
    if tier == "oversize":
        raise ValueError("oversize item: this calculator only prices standard-size items")
    oz = shipping_weight_oz(weight_lb, dims_in, tier, fees)
    # price bands: "price_below" is strict (< $10), "price_max" inclusive ($10 to $50), neither = the rest.
    # Some categories don't get the low-price (< $10) rates and pay the next band.
    low_price_ok = category not in fba.get("low_price_excluded", [])
    band = next(b for b in fba["fulfillment"][tier]
                if ("price_below" in b and price < b["price_below"] and low_price_ok)
                or ("price_max" in b and price <= b["price_max"])
                or ("price_below" not in b and "price_max" not in b))
    fee = by_weight(band["rows"], oz, f"FBA {tier}") * (1 + fba.get("fuel_surcharge_pct", 0.0))
    return money(fee), tier, round(oz, 2)


def placement_fee(tier: str, ship_oz: float, fees: dict) -> float:
    p = fees["fba"]["inbound_placement_per_unit"].get(tier, 0.0)
    return money(p if isinstance(p, (int, float)) else by_weight(p, ship_oz, f"placement {tier}"))


def storage_fee(dims_in: list[float], months: float, start_month: int, fees: dict) -> float:
    cuft = dims_in[0] * dims_in[1] * dims_in[2] / 1728
    rates = fees["fba"]["storage_per_cuft"]
    total, m, left = 0.0, start_month, months
    while left > 0:
        part = min(1.0, left)
        total += cuft * (rates["oct_dec"] if m in (10, 11, 12) else rates["jan_sep"]) * part
        left -= part
        m = m % 12 + 1
    return money(total)


def plan_fee_per_unit(fees: dict, plan: str, monthly_units: float) -> float:
    p = fees["plan"]
    if plan == "individual":
        return p["individual_per_item"]
    return money(p["professional_monthly"] / max(1.0, monthly_units))


# ---------------------------------------------------------------- economics ---

def unit_economics(price: float, c: dict, fees: dict, opts: dict) -> dict:
    """Every cost line for one unit sold at `price`."""
    d = fees["defaults"]
    dims = c["dims_in"]
    weight = c["weight_lb"]
    fba = c["fulfillment"] == "fba"

    buy = c["buy_cost"]
    prep = c["prep_cost"] if c["prep_cost"] is not None else (d["prep_per_unit"] if fba else 0.0)
    referral = referral_fee(price, c["category"], fees)
    if fba:
        fulfil, tier, ship_oz = fba_fee(price, weight, dims, fees, c["category"])
        inbound = c["inbound_cost"] if c["inbound_cost"] is not None else money(d["inbound_ship_per_lb"] * max(weight, ship_oz / 16))
        placement = placement_fee(tier, ship_oz, fees)
        storage = storage_fee(dims, opts["storage_months"], opts["start_month"], fees)
    else:
        if c["fbm_ship_cost"] is None:
            raise ValueError("merchant-fulfilled needs fbm_ship_cost (postage + packaging per unit)")
        fulfil, tier, ship_oz = c["fbm_ship_cost"], "merchant", round(weight * 16, 2)
        inbound = c["inbound_cost"] or 0.0
        placement = 0.0
        storage = 0.0
    plan = plan_fee_per_unit(fees, opts["plan"], opts["monthly_units"])
    closing = fees["referral"]["categories"][c["category"]].get("closing_fee", 0.0)  # media only
    landed = money(buy + prep + inbound + placement)

    # Returns: on a returned unit the fulfilment fee is not refunded, Amazon keeps a refund
    # administration fee, and some returns can't be resold. Spread over every unit sold.
    rate = c["return_rate"] if c["return_rate"] is not None else d["return_rate"]
    admin = min(d["refund_admin_max"], d["refund_admin_pct"] * referral)
    per_return = fulfil + admin + d["unsellable_share"] * landed + d.get("returns_processing_fee", 0.0)
    returns = money(rate * per_return)

    costs = money(buy + prep + inbound + placement + referral + closing + fulfil + storage + plan + returns)
    profit = money(price - costs)
    return {
        "price": money(price), "buy_cost": money(buy), "prep": money(prep), "inbound_ship": money(inbound),
        "placement": money(placement), "referral": referral, "closing": money(closing), "fulfilment": money(fulfil),
        "storage": storage, "plan_fee": money(plan), "returns": returns,
        "amazon_fees": money(referral + closing + fulfil + storage + placement + plan),
        "landed_cost": landed, "total_cost": costs, "profit": profit,
        "roi": round(profit / landed, 4) if landed > 0 else 0.0,
        "size_tier": tier, "ship_weight_oz": ship_oz,
    }


def meets(e: dict, min_profit: float, min_roi: float) -> bool:
    return e["profit"] >= min_profit - 1e-9 and e["roi"] >= min_roi - 1e-9


def lowest_price(c: dict, fees: dict, opts: dict, min_profit: float, min_roi: float, ceiling: float) -> float | None:
    """Lowest price, to the cent, at which the unit meets both targets (fees are stepped, so scan)."""
    for cents in range(1, int(ceiling * 100) + 1):
        if meets(unit_economics(cents / 100, c, fees, opts), min_profit, min_roi):
            return cents / 100
    return None


# ------------------------------------------------------------- candidates ---

REQUIRED = ["sell_price", "buy_cost", "weight_lb", "length_in", "width_in", "height_in", "category"]


def parse_candidate(row: dict) -> tuple[dict, list[str]]:
    missing = [k for k in REQUIRED if not (row.get(k) or "").strip()]
    c = {
        "id": (row.get("id") or "").strip(),
        "name": (row.get("name") or "").strip(),
        "asin": (row.get("asin") or "").strip(),
        "brand": (row.get("brand") or "").strip(),
        "variant": (row.get("variant") or "").strip(),
        "pack_count": (row.get("pack_count") or "").strip(),
        "category": (row.get("category") or "").strip(),
        "fulfillment": (row.get("fulfillment") or "fba").strip().lower(),
        "sell_price": num(row, "sell_price"),
        "price_source": (row.get("price_source") or "").strip(),
        "price_date": (row.get("price_date") or "").strip(),
        "buy_cost": num(row, "buy_cost"),
        "buy_source": (row.get("buy_source") or "").strip(),
        "units": int(num(row, "units", 0) or 0),
        "weight_lb": num(row, "weight_lb"),
        "dims_in": [num(row, "length_in"), num(row, "width_in"), num(row, "height_in")],
        "prep_cost": num(row, "prep_cost"),
        "inbound_cost": num(row, "inbound_cost"),
        "fbm_ship_cost": num(row, "fbm_ship_cost"),
        "return_rate": num(row, "return_rate"),
        "demand": (row.get("demand") or "").strip(),
        "can_list": (row.get("can_list") or "unknown").strip().lower(),
        "authenticity": (row.get("authenticity") or "unknown").strip().lower(),
        "match_confirmed": (row.get("match_confirmed") or "no").strip().lower(),
        "risks": (row.get("risks") or "").strip(),
        "blockers": (row.get("blockers") or "").strip(),
        "estimates": [e.strip() for e in (row.get("estimates") or "").split(";") if e.strip()],
    }
    return c, missing


def screen(c: dict, missing: list[str], fees: dict, opts: dict, today: dt.date) -> dict:
    """Economics plus a Pass / Hold / Reject verdict with every reason."""
    min_profit, min_roi = opts["min_profit"], opts["min_roi"]
    out = {"candidate": c, "base": None, "drop": None, "breakeven": None, "target_price": None,
           "cash_required": None, "numbers": "no numbers", "verdict": "Hold", "reasons": []}
    reject, hold = [], []

    if c["blockers"]:
        reject.append(f"blocker: {c['blockers']}")
    if c["can_list"] == "no":
        reject.append("the account can't list this product")

    if missing:
        hold.append("missing data: " + ", ".join(missing))
    else:
        try:
            base = unit_economics(c["sell_price"], c, fees, opts)
            drop = unit_economics(c["sell_price"] * (1 - DROP), c, fees, opts)
            ceiling = max(3 * c["sell_price"], 100.0)
            out.update(base=base, drop=drop,
                       breakeven=lowest_price(c, fees, opts, 0.0, -10.0, ceiling),
                       target_price=lowest_price(c, fees, opts, min_profit, min_roi, ceiling),
                       cash_required=money(c["units"] * base["landed_cost"]))
            if not meets(base, min_profit, min_roi):
                out["numbers"] = "fails targets"
                reject.append(f"misses targets at ${base['price']:.2f}: profit ${base['profit']:.2f}"
                              f" (target ${min_profit:.2f}), ROI {base['roi']:.0%} (target {min_roi:.0%})")
            elif not meets(drop, min_profit, min_roi):
                out["numbers"] = "meets now, fails at -10%"
                hold.append(f"thin: at ${drop['price']:.2f} (-10%) profit ${drop['profit']:.2f},"
                            f" ROI {drop['roi']:.0%}")
            else:
                out["numbers"] = "meets targets, also at -10%"
        except (ValueError, KeyError) as e:
            hold.append(f"can't price it: {e}")

    if c["can_list"] in ("unknown", "approval", ""):
        hold.append("listing eligibility not checked" if c["can_list"] != "approval"
                    else "brand/category approval required")
    if c["match_confirmed"] != "yes":
        hold.append("exact ASIN match (brand, size, variant, pack) not confirmed")
    if c["authenticity"] in ("none", "unknown", ""):
        hold.append("no proof of authenticity/sourcing yet (invoice or receipt)")
    if not c["price_date"]:
        hold.append("selling price has no date or source")
    else:
        try:
            age = (today - dt.date.fromisoformat(c["price_date"])).days
            if age > opts["max_price_age"]:
                hold.append(f"selling price is {age} days old")
        except ValueError:
            hold.append(f"price_date '{c['price_date']}' is not YYYY-MM-DD")

    out["verdict"] = "Reject" if reject else ("Hold" if hold else "Pass")
    out["reasons"] = reject + hold if reject else hold
    return out


def read_candidates(path: pathlib.Path) -> list[dict]:
    with open(path, newline="") as f:
        return [r for r in csv.DictReader(f) if any((v or "").strip() for v in r.values())]


# ----------------------------------------------------------------- output ---

SHEET_COLUMNS = [
    "id", "name", "asin", "brand", "variant", "pack_count", "category", "fulfillment",
    "sell_price", "price_source", "price_date", "buy_cost", "buy_source", "prep", "inbound_ship",
    "placement", "referral", "closing_fee", "fulfilment_fee", "storage", "plan_fee", "returns", "landed_cost",
    "profit", "roi", "price_minus_10", "profit_minus_10", "roi_minus_10", "breakeven_price",
    "lowest_price_meeting_targets", "units", "cash_required", "size_tier", "ship_weight_oz",
    "demand", "can_list", "authenticity", "match_confirmed", "risks", "estimates",
    "numbers", "verdict", "reasons",
]


def sheet_row(r: dict) -> dict:
    c, b, d = r["candidate"], r["base"] or {}, r["drop"] or {}
    row = {k: c.get(k, "") for k in ("id", "name", "asin", "brand", "variant", "pack_count", "category",
                                       "fulfillment", "price_source", "price_date", "buy_source", "units",
                                       "demand", "can_list", "authenticity", "match_confirmed", "risks")}
    row.update(
        sell_price=c["sell_price"], buy_cost=c["buy_cost"],
        prep=b.get("prep", ""), inbound_ship=b.get("inbound_ship", ""), placement=b.get("placement", ""),
        referral=b.get("referral", ""), closing_fee=b.get("closing", ""), fulfilment_fee=b.get("fulfilment", ""), storage=b.get("storage", ""),
        plan_fee=b.get("plan_fee", ""), returns=b.get("returns", ""), landed_cost=b.get("landed_cost", ""),
        profit=b.get("profit", ""), roi=b.get("roi", ""),
        price_minus_10=d.get("price", ""), profit_minus_10=d.get("profit", ""), roi_minus_10=d.get("roi", ""),
        breakeven_price=r["breakeven"] if r["breakeven"] is not None else "",
        lowest_price_meeting_targets=r["target_price"] if r["target_price"] is not None else "",
        cash_required=r["cash_required"] if r["cash_required"] is not None else "",
        size_tier=b.get("size_tier", ""), ship_weight_oz=b.get("ship_weight_oz", ""),
        estimates="; ".join(c["estimates"]), numbers=r["numbers"], verdict=r["verdict"],
        reasons="; ".join(r["reasons"]),
    )
    return row


def write_csv(results: list[dict], path: pathlib.Path) -> None:
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=SHEET_COLUMNS)
        w.writeheader()
        for r in results:
            w.writerow(sheet_row(r))


def _m(x) -> str:
    return "—" if x in (None, "") else f"${x:,.2f}"


def _p(x) -> str:
    return "—" if x in (None, "") else f"{x:.0%}"


def _est(c: dict, field: str, text: str) -> str:
    return f"{text} (est.)" if field in c["estimates"] else text


def write_markdown(results: list[dict], path: pathlib.Path, fees: dict, opts: dict, source: str) -> None:
    today = opts["today"].isoformat()
    L = [
        f"# Sourcing sheet — {today}",
        "",
        f"Candidates: `{source}`. Fees: `{opts['fees_path']}` ({fees.get('marketplace', '?')}, read "
        f"{fees.get('read_date', '?')}). Targets: profit at least ${opts['min_profit']:.2f} per unit and ROI "
        f"at least {opts['min_roi']:.0%}, at today's price and at 10% lower. Plan: {opts['plan']}"
        + (f" (${fees['plan']['professional_monthly']} a month spread over {opts['monthly_units']:.0f} units)"
           if opts["plan"] == "professional" else f" (${fees['plan']['individual_per_item']} per item sold)")
        + f". Storage: {opts['storage_months']} month(s) from month {opts['start_month']}.",
        "",
        "ROI = profit / landed cost (buy + prep + inbound shipping + placement fee). "
        "**(est.)** marks an input that is an estimate, not a checked figure. Nothing here has been bought, "
        "listed or priced on Amazon.",
        "",
        "| Verdict | ID | Product | Sell | Buy | Amazon fees | Profit | ROI | Profit at -10% | ROI at -10% "
        "| Lowest price meeting targets | Units | Cash |",
        "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    order = {"Pass": 0, "Hold": 1, "Reject": 2}
    for r in sorted(results, key=lambda r: (order[r["verdict"]], -((r["base"] or {}).get("roi") or -9))):
        c, b, d = r["candidate"], r["base"] or {}, r["drop"] or {}
        L.append(f"| **{r['verdict']}** | {c['id']} | {c['name']} | {_est(c, 'sell_price', _m(c['sell_price']))} "
                 f"| {_est(c, 'buy_cost', _m(c['buy_cost']))} | {_m(b.get('amazon_fees'))} | {_m(b.get('profit'))} "
                 f"| {_p(b.get('roi'))} | {_m(d.get('profit'))} | {_p(d.get('roi'))} | {_m(r['target_price'])} "
                 f"| {c['units'] or '—'} | {_m(r['cash_required'])} |")
    L += ["", "## Each candidate", ""]
    for r in results:
        c, b, d = r["candidate"], r["base"], r["drop"]
        L += [f"### {c['id']} — {c['name']}: **{r['verdict']}**", ""]
        L.append(f"- ASIN `{c['asin'] or '—'}` · brand {c['brand'] or '—'} · variant {c['variant'] or '—'} · "
                 f"pack {c['pack_count'] or '—'} · category `{c['category']}` · {c['fulfillment'].upper()}")
        L.append(f"- Selling price {_est(c, 'sell_price', _m(c['sell_price']))} — {c['price_source'] or 'no source'}"
                 f" ({c['price_date'] or 'undated'})")
        L.append(f"- Buy cost {_est(c, 'buy_cost', _m(c['buy_cost']))} — {c['buy_source'] or 'no source'}")
        L.append(f"- Demand: {c['demand'] or 'no data'}")
        L.append(f"- Can list: {c['can_list']} · authenticity proof: {c['authenticity']} · exact match: "
                 f"{c['match_confirmed']}")
        if c["risks"]:
            L.append(f"- Risks: {c['risks']}")
        if c["estimates"]:
            L.append(f"- Estimated inputs: {', '.join(c['estimates'])}")
        if b:
            L += ["", "| Per unit | At " + _m(b["price"]) + " | At " + _m(d["price"]) + " (-10%) |", "|---|---|---|"]
            for key, label in [("buy_cost", "Product cost"), ("prep", "Prep"), ("inbound_ship", "Inbound shipping"),
                               ("placement", "Inbound placement fee"), ("referral", "Referral fee"), ("closing", "Closing fee"),
                               ("fulfilment", "Fulfilment fee"), ("storage", "Storage"),
                               ("plan_fee", "Selling plan"), ("returns", "Returns allowance"),
                               ("total_cost", "**Total cost**"), ("profit", "**Profit**")]:
                L.append(f"| {label} | {_m(b[key])} | {_m(d[key])} |")
            L.append(f"| **ROI** | {_p(b['roi'])} | {_p(d['roi'])} |")
            L += ["", f"Size tier {b['size_tier']}, shipping weight {b['ship_weight_oz']} oz. Break-even price "
                  f"{_m(r['breakeven'])}; lowest price meeting both targets {_m(r['target_price'])}. "
                  f"{c['units'] or 0} units tie up {_m(r['cash_required'])}."]
        L += ["", "Why: " + ("; ".join(r["reasons"]) if r["reasons"] else "meets both targets at today's price and "
              "at -10%, listing checked, match confirmed, sourcing documented, price dated."), ""]
    path.write_text("\n".join(L) + "\n")


# -------------------------------------------------------------------- CLI ---

def make_opts(a: argparse.Namespace, fees: dict) -> dict:
    d = fees["defaults"]
    today = dt.date.fromisoformat(a.today) if a.today else dt.date.today()
    return {
        "min_profit": a.min_profit, "min_roi": a.min_roi, "plan": a.plan, "monthly_units": a.monthly_units,
        "storage_months": a.storage_months if a.storage_months is not None else d["storage_months"],
        "start_month": a.start_month or today.month, "max_price_age": a.max_price_age,
        "today": today, "fees_path": pathlib.Path(a.fees).name,
    }


def add_common(p: argparse.ArgumentParser) -> None:
    p.add_argument("--fees", default=str(DEFAULT_FEES), help="fee table (default fees_us.json)")
    p.add_argument("--min-profit", type=float, default=MIN_PROFIT, help="$ per unit (default 5)")
    p.add_argument("--min-roi", type=float, default=MIN_ROI, help="as a fraction (default 0.30)")
    p.add_argument("--plan", choices=["individual", "professional"], default="individual")
    p.add_argument("--monthly-units", type=float, default=40, help="units a month, to spread the Professional fee")
    p.add_argument("--storage-months", type=float, default=None, help="months a unit sits in FBA")
    p.add_argument("--start-month", type=int, default=None, help="month stock arrives (1-12; default this month)")
    p.add_argument("--max-price-age", type=int, default=14, help="days before a selling price counts as stale")
    p.add_argument("--today", default=None, help="YYYY-MM-DD (for tests)")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("screen", help="candidates CSV -> sourcing sheet (CSV + markdown)")
    s.add_argument("candidates")
    s.add_argument("--out", default=str(HERE / "out" / "sourcing-sheet"), help="output path without extension")
    add_common(s)
    a = ap.parse_args(argv)

    fees = load_fees(pathlib.Path(a.fees))
    opts = make_opts(a, fees)
    results = [screen(*parse_candidate(r), fees, opts, opts["today"]) for r in read_candidates(pathlib.Path(a.candidates))]
    out = pathlib.Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    write_csv(results, out.with_suffix(".csv"))
    write_markdown(results, out.with_suffix(".md"), fees, opts, a.candidates)
    tally = {v: sum(r["verdict"] == v for r in results) for v in ("Pass", "Hold", "Reject")}
    print(f"{len(results)} candidates: {tally['Pass']} Pass, {tally['Hold']} Hold, {tally['Reject']} Reject")
    print(f"-> {out.with_suffix('.csv')}\n-> {out.with_suffix('.md')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
