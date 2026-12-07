#!/usr/bin/env python3
"""Finish the demo-house sample: upscale the Kling clips the audited cut
(out/demo-property/cut-v2/cutplan.json) uses, rebuild the labelled cut from
them, drop it in ~/RealEstate/Sample.

    python3 finish_sample.py quote                              # free: credits per clip
    python3 finish_sample.py upscale --max-credits 20 --go      # PAID, only after his yes
    python3 finish_sample.py cut                                # free: rebuild from the upscaled clips
    python3 finish_sample.py drop                               # free: copy the labelled 16:9 cut

`--only 1 2 3 ...` limits to the clips he approved (a "fix" on a clip means
leave it out and re-roll it first). `upscale` does nothing without --go and
stops at --max-credits. Each job is ledgered the moment it exists; a rerun
resumes it. Measured 2026-12-07: the CLI's video_upscale (2 credits a clip) is a
1080p clean-up pass (1924x1076 in, 1920x1072 out, about twice the bitrate,
visibly sharper), not 4K. True 4K is the MCP upscale_video tool (bytedance or
topaz), which has no cost preview.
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
PLAN = DEMO / "cut-v2" / "cutplan.json"


def names(only):
    """Clip files the audited cut (cut-v2) uses, in order, de-duplicated."""
    seen = []
    for seg in json.loads(PLAN.read_text())["segments"]:
        if seg["clip"] not in seen:
            seen.append(seg["clip"])
    return [n for n in seen if not only or int(n[2:4]) in only]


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
    for n in names(a.only):
        c = quote(SRC / n)
        if c is None:
            sys.exit(f"no quote for {n}")
        total += c
        print(f"{n}: {c:g} credits")
    print(f"total {total:g} credits, about ${total * USD_PER_CREDIT:.2f}")


def cmd_upscale(a):
    if not a.go:
        print("dry run: nothing created. Add --go to spend credits.")
        return cmd_quote(a)
    DST.mkdir(parents=True, exist_ok=True)
    spent = 0.0
    todo = []
    for n in names(a.only):
        i = int(n[2:4])
        src, dst = SRC / n, DST / n
        if dst.exists():
            continue
        job = pending_get(dst)
        if not job:
            c = quote(src)
            if c is None:
                sys.exit("could not get a credit quote; not creating")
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
                       job_id=job, listing=LISTING, note=f"upscale of audited-cut clip {n}")
            spent += c
            print(f"  {n} created ({c:g} credits)", flush=True)
        todo.append((n, dst, job))
    for n, dst, job in todo:
        while True:
            w = subprocess.run([HF_CLI, "generate", "wait", job, "--timeout", "20m", "--quiet", "--json"],
                               capture_output=True, text=True, timeout=1300)
            try:
                done = json.loads(w.stdout)
                done = done[0] if isinstance(done, list) else done
                break
            except ValueError:
                print(f"  {n}: still waiting on {job}", flush=True)
        if done.get("status") != "completed" or not done.get("result_url"):
            sys.exit(f"job {job}: {done.get('status')}")
        download(done["result_url"], dst)
        pending_set(dst, None)
        print(f"  {n} done, {size(dst)[0]}x{size(dst)[1]}", flush=True)
    print(f"created this run: {spent:g} credits (about ${spent * USD_PER_CREDIT:.2f})")


def cmd_cut(a):
    for n in names(None):
        p = DST / n
        if not p.exists():
            sys.exit(f"{n} is missing: run `upscale --go` first")
        w, h = size(p)
        print(f"{n}: {w}x{h}")
        if w < 1900 and not a.force:
            sys.exit(f"{n} is only {w}px wide; check the upscale (--force to build anyway)")
    plan = json.loads(PLAN.read_text())
    plan["clips"] = str(DST)
    CUT.mkdir(parents=True, exist_ok=True)
    pp = CUT / "cutplan.json"
    pp.write_text(json.dumps(plan, indent=2) + "\n")
    r = subprocess.run([sys.executable, str(BASE / "edit.py"), "--cutplan", str(pp), "--out", str(CUT)], cwd=BASE)
    sys.exit(r.returncode)


def cmd_drop(a):
    src = CUT / "walkthrough-16x9.mp4"
    res = json.loads((CUT / "edit.json").read_text()) if (CUT / "edit.json").exists() else {}
    if not src.exists() or not res.get("ok") or res.get("draft") or not res.get("label"):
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
