#!/usr/bin/env python3
"""Finish the demo-house sample after Markus says "go": upscale the approved
Kling clips, rebuild the labelled cut from them, drop it in ~/RealEstate/Sample.

    python3 finish_sample.py quote                              # free: credits per clip
    python3 finish_sample.py upscale --max-credits 20 --go      # PAID, only after his yes
    python3 finish_sample.py cut                                # free: rebuild from the upscaled clips
    python3 finish_sample.py drop                               # free: copy the labelled 16:9 cut

`--only 1 2 3 ...` limits to the clips he approved (a "fix" on a clip means
leave it out and re-roll it first). `upscale` does nothing without --go and
stops at --max-credits. Each job is ledgered the moment it exists; a rerun
resumes it. The output size of video_upscale is unconfirmed, so `cut` prints
the size of every upscaled clip first and refuses to build on one that is not
larger than the 1924x1076 original.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import shutil
import subprocess
import sys

import ledger
from motion import HF_CLI, download, pending_get, pending_set
from transitions import UUID, USD_PER_CREDIT, job_id_of, newest_job

BASE = pathlib.Path(__file__).resolve().parent
DEMO = BASE / "out" / "demo-property"
SRC = DEMO / "transitions" / "kling_o3_flf"
DST = DEMO / "transitions-4k" / "video_upscale"
CUT = DEMO / "cut-kling-4k"
SAMPLE = pathlib.Path.home() / "RealEstate" / "Sample"
JOB = "video_upscale"
LISTING = "demo-property"


def clips(only):
    return [i for i in range(1, 10) if not only or i in only]


def quote(src: pathlib.Path):
    r = subprocess.run([HF_CLI, "generate", "cost", JOB, "--video", str(src), "--json"],
                       capture_output=True, text=True, timeout=120)
    try:
        return float(json.loads(r.stdout)["credits"])
    except (ValueError, KeyError):
        m = subprocess.run([HF_CLI, "generate", "cost", JOB, "--video", str(src)],
                           capture_output=True, text=True, timeout=120).stdout.split()
        return float(m[0]) if m else None


def size(p: pathlib.Path):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                        "stream=width,height", "-of", "csv=p=0", str(p)],
                       capture_output=True, text=True).stdout.strip().split(",")
    return int(o[0]), int(o[1])


def cmd_quote(a):
    total = 0.0
    for i in clips(a.only):
        c = quote(SRC / f"t-{i:02d}.mp4")
        if c is None:
            sys.exit(f"no quote for t-{i:02d}")
        total += c
        print(f"t-{i:02d}: {c:g} credits")
    print(f"total {total:g} credits, about ${total * USD_PER_CREDIT:.2f}")


def cmd_upscale(a):
    if not a.go:
        print("dry run: nothing created. Add --go (Markus's yes) to spend credits.")
        return cmd_quote(a)
    DST.mkdir(parents=True, exist_ok=True)
    spent = 0.0
    for i in clips(a.only):
        src, dst = SRC / f"t-{i:02d}.mp4", DST / f"t-{i:02d}.mp4"
        if dst.exists():
            continue
        job = pending_get(dst)
        c = quote(src)
        if c is None:
            sys.exit("could not get a credit quote; not creating")
        if not job:
            if spent + c > a.max_credits:
                print(f"stopping: next clip ({c:g} credits) would pass --max-credits {a.max_credits:g}")
                break
            r = subprocess.run([HF_CLI, "generate", "create", JOB, "--video", str(src), "--json"],
                               capture_output=True, text=True, timeout=300)
            if r.returncode != 0:
                sys.exit("create failed: " + (r.stderr or r.stdout)[-300:])
            job = job_id_of(r.stdout) or newest_job()
            if not job:
                sys.exit("no job id in response: " + r.stdout[:200])
            pending_set(dst, job)
            ledger.log("higgsfield", JOB, i, round(c * USD_PER_CREDIT, 4), credits=c,
                       job_id=job, listing=LISTING, note=f"upscale of approved clip t-{i:02d}")
            spent += c
        w = subprocess.run([HF_CLI, "generate", "wait", job, "--timeout", "20m", "--quiet", "--json"],
                           capture_output=True, text=True, timeout=1300)
        try:
            done = json.loads(w.stdout)
            done = done[0] if isinstance(done, list) else done
        except ValueError:
            sys.exit(f"job {job} not finished; rerun resumes it")
        if done.get("status") != "completed" or not done.get("result_url"):
            sys.exit(f"job {job}: {done.get('status')}")
        download(done["result_url"], dst)
        pending_set(dst, None)
        print(f"  t-{i:02d} done ({c:g} credits), {size(dst)[0]}x{size(dst)[1]}")
    print(f"created this run: {spent:g} credits (about ${spent * USD_PER_CREDIT:.2f})")


def cmd_cut(a):
    ow, oh = size(SRC / "t-01.mp4")
    for i in range(1, 10):
        p = DST / f"t-{i:02d}.mp4"
        if not p.exists():
            sys.exit(f"{p.name} is missing: upscale it, or copy the original into {DST} if its shot is kept as is")
        w, h = size(p)
        print(f"t-{i:02d}: {w}x{h}")
        if w * h <= ow * oh and p.stat().st_mtime > SRC.stat().st_mtime and not a.force:
            sys.exit(f"t-{i:02d} is not larger than the original {ow}x{oh}; check the upscale (--force to build anyway)")
    r = subprocess.run([sys.executable, str(BASE / "walkthrough.py"), str(DEMO / "stills"),
                        "--clips", str(DST), "--out", str(CUT)])
    sys.exit(r.returncode)


def cmd_drop(a):
    src = CUT / "walkthrough-16x9.mp4"
    res = json.loads((CUT / "result.json").read_text()) if (CUT / "result.json").exists() else {}
    if not src.exists() or not res.get("ok") or res.get("draft"):
        sys.exit("no finished, non-draft labelled cut in cut-kling-4k; run `cut` first")
    SAMPLE.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, SAMPLE / "walkthrough-16x9.mp4")
    print(f"dropped {SAMPLE / 'walkthrough-16x9.mp4'}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("step", choices=["quote", "upscale", "cut", "drop"])
    ap.add_argument("--only", type=int, nargs="*")
    ap.add_argument("--max-credits", type=float, default=0.0)
    ap.add_argument("--go", action="store_true")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    {"quote": cmd_quote, "upscale": cmd_upscale, "cut": cmd_cut, "drop": cmd_drop}[a.step](a)


if __name__ == "__main__":
    main()
