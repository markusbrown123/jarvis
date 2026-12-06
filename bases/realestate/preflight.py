#!/usr/bin/env python3
"""Before spending anything: is a real run ready, and what will it cost?

    python3 preflight.py --listing ~/listings/elm-road.json \
        --photos ~/listings/elm-road/photos

Checks ffmpeg, which API keys are present (environment or Keychain; the
values are never printed), the listing's photos (found, big enough, aspect),
then prices a cheap trial (three hero shots) and the full run per model and
prints the commands to run. Spends nothing and sends nothing.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import shutil
import sys

from PIL import Image

import motion
import shotplan

MIN_LONG_EDGE = 1280


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--listing", required=True)
    ap.add_argument("--photos", required=True)
    ap.add_argument("--trial-shots", type=int, nargs="+", default=None)
    args = ap.parse_args()
    problems = 0

    print("tools")
    ok = bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))
    print(f"  ffmpeg + ffprobe   {'ok' if ok else 'MISSING'}")
    problems += not ok

    print("\nkeys (environment or Keychain service of the same name)")
    for prov in ("higgsfield", "fal", "runway"):
        key = motion.get_key(prov)
        state = "present" if key else "not set"
        if key and prov == "runway" and not (key.startswith("key_") and len(key) == 132):
            state = f"present but WRONG SHAPE (len {len(key)}; Runway keys are key_ + 128 hex = 132) - re-copy it"
            problems += 1
        print(f"  {motion.ENV_KEYS[prov]:<22} {state}")

    cli = motion.hf_cli_ready()
    print(f"  higgsfield CLI         {'logged in' if cli else 'not logged in / not found'}")
    if cli:
        print(f"  HF_USD_PER_CREDIT      {os.environ.get('HF_USD_PER_CREDIT') or 'not set (Higgsfield dollars unknown; credits shown below)'}")

    print("\nphotos")
    listing = json.loads(pathlib.Path(args.listing).expanduser().read_text())
    folder = pathlib.Path(args.photos).expanduser()
    for s in listing["shots"]:
        f = folder / s["file"]
        if not f.exists():
            print(f"  {s['file']:<28} MISSING")
            problems += 1
            continue
        w, h = Image.open(f).size
        notes = []
        if max(w, h) < MIN_LONG_EDGE:
            notes.append(f"small (<{MIN_LONG_EDGE}px long edge)")
        if h > w:
            notes.append("portrait photo — will be cropped to 16:9")
        print(f"  {s['file']:<28} {w}x{h}  {'; '.join(notes) or 'ok'}")
        problems += bool(notes and "small" in notes[0])

    if problems:
        print(f"\n{problems} problem(s) above; fix before a paid run.")
        return 1

    plan = shotplan.build(listing, folder)
    heroes = [s["index"] for s in plan["shots"] if s.get("hero")][:3]
    trial = args.trial_shots or heroes or [s["index"] for s in plan["shots"]][:3]

    print("\ncost (whole-second shots, audio off; Higgsfield per clip at HF_USD_PER_CLIP)")
    print(f"  {'':<24}{'trial ' + str(trial):<22}full walkthrough")
    for b, m in motion.MODELS.items():
        if m["provider"] == "local":
            continue
        floor = int((m.get("durations") or {}).get("min", 0))
        mplan = (shotplan.build(listing, folder, floor)
                 if floor > shotplan.MIN_SHOT_S else plan)
        def total(idx=None, mplan=mplan, m=m):
            sel = [s for s in mplan["shots"] if idx is None or s["index"] in idx]
            if m["provider"] == "hfcli" and not os.environ.get("HF_USD_PER_CREDIT"):
                return sum(motion.hf_credits(m, s, motion.billable_seconds(m, s["duration_s"]))
                           for s in sel)
            prices = [motion.shot_price(m, motion.billable_seconds(m, s["duration_s"]), s)
                      for s in sel]
            return None if None in prices else sum(prices)
        note = (f"  ({mplan['shot_count']} shots of {floor}s+, "
                f"{len(mplan['skipped'])} photo(s) left out)"
                if mplan is not plan else "")
        t, f = total(trial), total()
        if m["provider"] == "hfcli" and not os.environ.get("HF_USD_PER_CREDIT"):
            print(f"  {m['label']:<40}{t:>5.1f} credits{'':<7}{f:>6.1f} credits{note}")
        elif t is None:
            print(f"  {m['label']:<24}{'price not set (' + m['price_per_clip_env'] + ')':<43}")
        else:
            print(f"  {m['label']:<24}${t:<21.2f}${f:.2f}{note}")

    shots = " ".join(map(str, trial))
    print(f"""
next
  1. trial, three shots, capped:
       python3 compare.py --listing {args.listing} --photos {args.photos} \\
           --shots {shots} --max-spend 4
  2. open out/<listing_id>/review/shot-NN.jpg and out/<listing_id>/compare-shot-NN.mp4
  3. only if a model is worth it, the full run (finished shots are never re-paid):
       python3 compare.py --listing {args.listing} --photos {args.photos} \\
           --backends kenburns higgsfield:dop-turbo --max-spend 8
""")
    return 0


if __name__ == "__main__":
    sys.exit(main())
