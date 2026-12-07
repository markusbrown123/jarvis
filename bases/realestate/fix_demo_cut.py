#!/usr/bin/env python3
"""Free re-cut of the demo walkthrough: trim the t-05 smear, hide the t-01 to t-02 seam.

Reads the bought clips in out/demo-property/transitions/kling_o3_flf (no model call,
nothing spent) and writes walkthrough-16x9-fixed.mp4 next to the original in
out/demo-property/cut-kling/. The original is never touched.

  python3 fix_demo_cut.py            # build
  python3 fix_demo_cut.py --smear 2.05 2.75 --seam-dir right
"""
from __future__ import annotations

import argparse
import json
import pathlib
import subprocess
import sys

import edit
import joins

BASE = pathlib.Path(__file__).resolve().parent
CUT = BASE / "out/demo-property/cut-kling"
CLIPS = BASE / "out/demo-property/transitions/kling_o3_flf"
JOIN_TRIM_S = edit.JOIN_TRIM_S
# the caption under clip N names the room it arrives in, as in the original cut
CAPTIONS = {1: "Front Porch And Door", 2: "Entry Hall", 3: "Living Room",
            4: "Living Room Toward Dining And Kitchen", 5: "Kitchen",
            6: "Dining Area And Patio Doors", 7: "Covered Patio",
            8: "Pool Terrace And Lawn", 9: "Rear Aerial View"}


def cat(parts: list[pathlib.Path], dst: pathlib.Path) -> None:
    edit.concat(parts, dst)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--smear", nargs=2, type=float, default=[2.05, 2.75],
                    metavar=("OUT_AT", "BACK_IN_AT"),
                    help="t-05 seconds to cut out (smeared frames)")
    ap.add_argument("--smear-dir", default="right", choices=joins.DIRS,
                    help="way the camera swings across t-05's cut")
    ap.add_argument("--seam", default="match", choices=("match", "none"),
                    help="join between t-01 and t-02")
    ap.add_argument("--out", default=str(CUT / "walkthrough-16x9-fixed.mp4"))
    a = ap.parse_args()

    label = json.loads((CUT / "edit.json").read_text()).get("label")
    work = CUT / "work-fixed"
    work.mkdir(exist_ok=True)
    w, h = edit.ASPECTS["16x9"]

    segs = []   # (file, start, duration)
    for i in range(1, 10):
        src = CLIPS / f"t-{i:02d}.mp4"
        have = edit.probe_duration(src)
        trim = 0.0 if i == 1 else JOIN_TRIM_S
        native = work / f"native-{i:02d}.mp4"
        if i == 1 and a.seam == "match":
            joins.render_segment(src, 0.0, have, native, tail={"kind": "match"})
        elif i == 2 and a.seam == "match":
            joins.render_segment(src, trim, have, native, head={"kind": "match"})
        elif i == 5:
            out_at, back_at = a.smear
            p1, p2 = work / "native-05a.mp4", work / "native-05b.mp4"
            joins.render_segment(src, trim, out_at, p1, tail={"kind": "whip", "dir": a.smear_dir})
            joins.render_segment(src, back_at, have, p2, head={"kind": "whip", "dir": a.smear_dir})
            cat([p1, p2], native)
        else:
            native = src
        dur = edit.probe_duration(native) if native != src else have - trim
        start = trim if native == src else 0.0
        segs.append((native, start, dur))

    files = []
    for n, (src, start, dur) in enumerate(segs, 1):
        dst = work / f"16x9-{n:02d}.mp4"
        edit.normalise(src, dst, dur, w, h, CAPTIONS[n], start=start,
                       caption_from=dur * 0.5, label=label)
        files.append(dst)
    out = pathlib.Path(a.out)
    edit.concat(files, out)
    print(f"{out} ({edit.probe_duration(out):.2f}s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
