#!/usr/bin/env python3
"""Spend ledger: one JSON line per paid call in spend.jsonl (never keys).

    python3 ledger.py            # print the lines and the totals
"""
from __future__ import annotations

import datetime
import json
import os
import pathlib
import sys

LEDGER = pathlib.Path(os.environ.get("SPEND_LEDGER") or pathlib.Path(__file__).with_name("spend.jsonl"))


def log(vendor: str, model: str, shot, est_usd, credits=None, job_id=None,
        status: str = "created", listing: str | None = None,
        note: str | None = None, actual_usd=None) -> None:
    """Append one line. Call it the moment a job id exists, before waiting."""
    line = {
        "ts": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
        "vendor": vendor, "model": model, "listing": listing, "shot": shot,
        "est_usd": est_usd, "credits": credits, "actual_usd": actual_usd,
        "job_id": job_id, "status": status, "note": note,
    }
    with LEDGER.open("a") as f:
        f.write(json.dumps(line) + "\n")


def rows() -> list[dict]:
    if not LEDGER.exists():
        return []
    return [json.loads(x) for x in LEDGER.read_text().splitlines() if x.strip()]


def main() -> int:
    tot_est = tot_act = 0.0
    for r in rows():
        print(f"{r['ts'][:16]}  {r['vendor']:<10} {r['model']:<22} shot {r['shot']!s:<4} "
              f"est ${r['est_usd'] or 0:.2f}  actual ${r['actual_usd'] if r['actual_usd'] is not None else 0:.2f}  "
              f"{r['status']:<9} {r.get('note') or ''}")
        tot_est += r["est_usd"] or 0
        tot_act += r["actual_usd"] or 0
    print(f"\nestimated ${tot_est:.2f}   actual (where known) ${tot_act:.2f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
