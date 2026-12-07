#!/usr/bin/env python3
"""Stage 2 — shot plan.

Listing JSON in, a shot plan JSON out: for each photo, a camera move, a
duration, and the exact prompt that will be sent to an image-to-video model.

Two rules from BRIEF.md are enforced here, not left to the model:
  * the prompt describes camera movement only — never new rooms, new
    furniture, people, views out of windows, or a different time of day;
  * durations are whole seconds (vendors bill whole seconds) and add up to the
    target length exactly.

    python3 shotplan.py --listing fixtures/listing-demo.json \
        --photos photos/demo --out out/demo/shotplan.json
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys

# Camera move per room type. Chosen the way a listing videographer would:
# lead into a space, reveal depth, finish wide.
MOVES = {
    "exterior front": "pull_out",
    "hallway":        "push_in",
    "living room":    "push_in_pan",
    "dining area":    "pan_right",
    "kitchen":        "pan_right",
    "main bedroom":   "push_in",
    "second bedroom": "pan_left",
    "bathroom":       "tilt_down",
    "garden":         "pull_out",
}
DEFAULT_MOVE = "push_in"

# How each move reads in plain English, for the model prompt.
MOVE_PHRASING = {
    "push_in":     "a slow, steady dolly push forward into the room",
    "pull_out":    "a slow, steady dolly pull backwards, revealing more of the frame",
    "pan_right":   "a slow, even pan to the right across the room",
    "pan_left":    "a slow, even pan to the left across the room",
    "tilt_down":   "a slow, even tilt downwards",
    "tilt_up":     "a slow, even tilt upwards",
    "push_in_pan": "a slow dolly push forward drifting gently to the right",
}

# The whole of the instruction that keeps the room the same room.
CONSTRAINTS = (
    "Camera movement only. The room, its layout, its furniture, its fittings "
    "and its lighting must stay exactly as they are in the photograph. "
    "Do not add, remove, move or restyle anything. No people, no pets, no "
    "moving objects. Do not change what is visible through windows. Do not "
    "change the time of day or the weather. No text, no watermark, no "
    "lens flare, no transition or cut — one continuous shot. Photoreal, "
    "static subject, locked exposure and white balance."
)

HERO_WEIGHT, NORMAL_WEIGHT = 1.25, 1.0
MIN_SHOT_S, MAX_SHOT_S = 2, 6


def pick_shots(shots: list[dict], target_s: float, min_shot_s: int) -> list[int]:
    """Indices (into `shots`, in order) that fit when no shot may be shorter
    than min_shot_s. Heroes are kept first, then the rest in listing order."""
    room = max(int(target_s // min_shot_s), 1)
    if len(shots) <= room:
        return list(range(len(shots)))
    order = ([i for i, s in enumerate(shots) if s.get("hero")] +
             [i for i, s in enumerate(shots) if not s.get("hero")])
    return sorted(order[:room])


def plan_durations(shots: list[dict], target_s: float,
                   min_shot_s: int = MIN_SHOT_S) -> list[int]:
    """Whole-second durations summing to round(target_s). Vendors bill whole
    seconds, so a 3.33s shot costs 4s; here every shot is a whole number, hero
    shots getting more where the target leaves room. Needs
    len(shots) * min_shot_s <= target_s (see pick_shots)."""
    n = len(shots)
    total = int(round(target_s))
    lo, hi = min_shot_s, max(MAX_SHOT_S, min_shot_s)
    if n * lo > total:
        raise ValueError(f"{n} shots at {lo}s minimum need {n * lo}s; "
                         f"target is {total}s")
    weights = [HERO_WEIGHT if s.get("hero") else NORMAL_WEIGHT for s in shots]
    raw = [total * w / sum(weights) for w in weights]
    durs = [min(max(int(r), lo), hi) for r in raw]
    # Hand out or take back whole seconds where the fractional share says.
    while sum(durs) < total:
        i = max((i for i in range(n) if durs[i] < hi),
                key=lambda i: (raw[i] - durs[i], -i), default=None)
        if i is None:
            break
        durs[i] += 1
    while sum(durs) > total:
        i = min((i for i in range(n) if durs[i] > lo),
                key=lambda i: (raw[i] - durs[i], i), default=None)
        if i is None:
            break
        durs[i] -= 1
    return durs


def build_prompt(room: str, move: str) -> str:
    return (f"Real estate interior video of this exact {room}. "
            f"{MOVE_PHRASING.get(move, MOVE_PHRASING[DEFAULT_MOVE])}, "
            f"at a constant speed, as if on a gimbal. {CONSTRAINTS}")


def plan_joins(listing: dict) -> list[dict]:
    """How each neighbouring pair of shots is to be joined, free to compute:
    "kling" only where the two stills pass transitions.pair_compat (overlapping
    geometry, a short camera path, end still derivable from the start by a move
    under about 45 degrees or one doorway); otherwise a hard cut dressed with a
    motion-blur whip in the edit (edit.build_cutplan), never a dissolve."""
    import transitions
    shots = listing["shots"]
    out = []
    for i in range(len(shots) - 1):
        a, b = shots[i], shots[i + 1]
        derived = b.get("derived_from") in (a["file"], i + 1)
        k = transitions.pair_compat(a, b, listing.get("links", ()),
                                    (listing.get("pair_checks") or {}).get(str(i + 1)), derived)
        out.append({"from": a["file"], "to": b["file"], "plan": "kling" if k["status"] == "ok" else "whip",
                    "status": k["status"], "dir": k["dir"], "reasons": k["reasons"],
                    "yaw": k["yaw"], "travel_m": k["travel_m"], "shared": k["shared"]})
    return out


def build(listing: dict, photo_dir: pathlib.Path,
          min_shot_s: int = MIN_SHOT_S) -> dict:
    """min_shot_s: the shortest clip the chosen model will generate (Seedance
    4). If the photos don't fit at that length, the plan drops the non-hero
    ones from the end rather than pay for footage that gets trimmed off."""
    all_shots = listing["shots"]
    target = float(listing.get("target_duration_s", 30))
    keep = pick_shots(all_shots, target, min_shot_s)
    shots = [all_shots[i] for i in keep]
    durs = plan_durations(shots, target, min_shot_s)
    skipped = [all_shots[i]["file"] for i in range(len(all_shots)) if i not in keep]

    planned, missing = [], []
    for i, shot, dur in zip(keep, shots, durs):
        path = photo_dir / shot["file"]
        if not path.exists():
            missing.append(shot["file"])
        move = shot.get("move") or MOVES.get(shot["room"], DEFAULT_MOVE)
        planned.append({
            "index": i + 1,
            "file": shot["file"],
            "path": str(path),
            "room": shot["room"],
            "hero": bool(shot.get("hero")),
            "move": move,
            "duration_s": dur,
            "prompt": build_prompt(shot["room"], move),
        })

    if missing:
        raise FileNotFoundError(
            f"{len(missing)} photo(s) not in {photo_dir}: {', '.join(missing)}")

    joins = plan_joins(listing) if any(s.get("geo") for s in all_shots) else []
    return {
        "listing_id": listing["listing_id"],
        "joins": joins,
        "target_duration_s": target,
        "planned_duration_s": sum(durs),
        "shot_count": len(planned),
        "min_shot_s": min_shot_s,
        "skipped": skipped,
        "shots": planned,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--listing", default="fixtures/listing-demo.json")
    ap.add_argument("--photos", default="photos/demo")
    ap.add_argument("--out", default="out/demo/shotplan.json")
    ap.add_argument("--min-shot", type=int, default=MIN_SHOT_S,
                    help="shortest clip the model generates (Seedance: 4)")
    args = ap.parse_args()

    listing = json.loads(pathlib.Path(args.listing).read_text())
    plan = build(listing, pathlib.Path(args.photos), args.min_shot)

    outp = pathlib.Path(args.out)
    outp.parent.mkdir(parents=True, exist_ok=True)
    outp.write_text(json.dumps(plan, indent=2) + "\n")

    for s in plan["shots"]:
        print(f"  {s['index']:>2}. {s['room']:<16} {s['move']:<12} {s['duration_s']:>2}s")
    if plan["skipped"]:
        print(f"\nleft out to fit the {args.min_shot}s minimum: "
              f"{', '.join(plan['skipped'])}")
    print(f"\n{plan['shot_count']} shots, {plan['planned_duration_s']}s "
          f"(target {plan['target_duration_s']:g}s) -> {outp}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
