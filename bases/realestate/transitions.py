#!/usr/bin/env python3
"""Walkthrough by transitions: still N is the start frame, still N+1 the end
frame, and the model invents the camera travel between them (see
WALKTHROUGH_METHOD.md). Neighbouring photos are paired in listing order; a
shot marked "cut_before": true in the listing json gets a hard cut instead.

    python3 transitions.py plan  --listing L.json --photos DIR     # free: pairs + credit quote
    python3 transitions.py control --listing L.json --photos DIR    # free: ffmpeg crossfade control + QC
    python3 transitions.py run   --listing L.json --photos DIR --max-credits 15 --go   # PAID
    python3 transitions.py qc    --listing L.json --photos DIR --clips out/.../kling_o3_flf

`run` spends Higgsfield credits and does nothing without --go. Every job id is
written to pending.json and spend.jsonl the moment it exists; a rerun resumes it.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile

import ledger
import qc
from motion import HF_CLI, download, hf_cli_ready, pending_get, pending_set

JOB = "kling_o3_flf"
USD_PER_CREDIT = float(os.environ.get("HF_USD_PER_CREDIT") or 0.049)
MOVES = {
    "forward": "The camera moves forward into the space, revealing the interior, smooth motion, stable camera, seamless blend between frames.",
    "right": "The camera moves to the right, maintaining smooth motion and stable framing, seamless blend.",
    "up": "The camera moves upward, smoothly revealing the next perspective, stable and cinematic.",
    "turn": "The camera turns while transitioning to the next frame, maintaining smooth motion and continuity.",
}
KEEP = (" Every room keeps its furniture, art, finishes and light exactly as in the two frames; "
        "add nothing, remove nothing, no people, no text.")


TRAVEL = re.compile(r"\b(walk|walks|glide|glides|pass|passes|passing|through|travel|travels)\b", re.I)
ZOOMY = re.compile(r"zoom|push[- ]?in|punch[- ]?in|scale up|ken burns", re.I)


def prompt_problems(prompt: str) -> list[str]:
    """A typed camera-move prompt must describe travel, never a zoom."""
    bad = []
    if ZOOMY.search(prompt):
        bad.append("asks for a zoom/push-in")
    if not TRAVEL.search(prompt):
        bad.append("describes no travel (walk, glide, pass, through)")
    return bad


def pairs(listing: dict, photos: pathlib.Path, ignore_cuts: bool = False) -> list[dict]:
    shots = listing["shots"]
    out = []
    for i in range(len(shots) - 1):
        a, b = shots[i], shots[i + 1]
        if b.get("cut_before") and not ignore_cuts:
            continue
        move = b.get("move") or "forward"
        prompt = b.get("prompt")
        if prompt:
            bad = prompt_problems(prompt)
            if bad:
                raise ValueError(f"transition {i + 1} prompt {'; '.join(bad)}: {prompt!r}")
        out.append({"index": i + 1, "start": photos / a["file"], "end": photos / b["file"],
                    "from": a["room"], "to": b["room"], "move": move,
                    "prompt": (prompt.rstrip() + KEEP) if prompt else (MOVES[move] + KEEP),
                    "hard_cut_planned": bool(b.get("cut_before"))})
    return out


def args(p: dict, mode: str, dur: int, start=True) -> list[str]:
    return ["--prompt", p["prompt"], "--duration", str(dur), "--mode", mode,
            "--sound", "off", "--start-image", str(p["start"]),
            "--end-image", str(p["end"])]


def quote(p: dict, mode: str, dur: int) -> float | None:
    r = subprocess.run([HF_CLI, "generate", "cost", JOB, *args(p, mode, dur), "--json"],
                       capture_output=True, text=True, timeout=120)
    try:
        return float(json.loads(r.stdout)["credits"])
    except (ValueError, KeyError):
        return None


UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.I)


def job_id_of(raw: str) -> str | None:
    """The CLI prints a job object, a list of them, a bare id string or a JSON string."""
    try:
        j = json.loads(raw)
    except ValueError:
        j = raw
    while isinstance(j, list) and j:
        j = j[0]
    if isinstance(j, dict):
        return j.get("id") or j.get("job_id") or (j.get("job") or {}).get("id") or None
    m = UUID.search(j) if isinstance(j, str) else None
    return m.group(0) if m else None


def newest_job() -> str | None:
    """Last resort when the create output has no id: the newest video job of this type."""
    r = subprocess.run([HF_CLI, "generate", "list", "--video", "--size", "3", "--json"],
                       capture_output=True, text=True, timeout=60)
    try:
        return next((x["id"] for x in json.loads(r.stdout) if x.get("job_type") == JOB), None)
    except (ValueError, KeyError, TypeError):
        return None


def cmd_plan(a, listing, ps):
    print(f"{len(ps)} transitions for {len(listing['shots'])} stills "
          f"({len(listing['shots']) - 1 - len(ps)} hard cut(s))")
    total = 0.0
    for p in ps:
        c = quote(p, a.mode, a.duration) if hf_cli_ready() else None
        total += c or 0
        print(f"  {p['index']:>2}  {p['from']} -> {p['to']}  [{p['move']}]  "
              f"{c if c is not None else '?'} credits"
              f"{'  (listing plans a hard cut here)' if p.get('hard_cut_planned') else ''}")
    print(f"total {total:g} credits at {a.mode} {a.duration}s = ${total * USD_PER_CREDIT:.2f} "
          f"(at ${USD_PER_CREDIT}/credit; Higgsfield Plus balance is separate, `higgsfield account status`)")


def crossfade(p: dict, dst: pathlib.Path) -> None:
    """A free 5 s ffmpeg crossfade from the start still to the end still."""
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", "5", "-i", str(p["start"]),
                    "-loop", "1", "-t", "5", "-i", str(p["end"]), "-filter_complex",
                    "[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1,fps=30[a];"
                    "[1:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1,fps=30[b];"
                    "[a][b]xfade=transition=fade:duration=2:offset=1.5,format=yuv420p",
                    "-t", "5", str(dst)], check=True)


def cmd_control(a, listing, ps):
    """Free control: a plain ffmpeg crossfade. Scores ~1.0 open and close by
    construction, so the point is the jump number and a clip to watch beside."""
    d = pathlib.Path(a.out) / "crossfade-control"
    d.mkdir(parents=True, exist_ok=True)
    for p in ps:
        crossfade(p, d / f"t-{p['index']:02d}.mp4")
    qc_run(ps, d)


def qc_run(ps, clips: pathlib.Path):
    rows = []
    with tempfile.TemporaryDirectory() as td:
        for p in ps:
            clip = clips / f"t-{p['index']:02d}.mp4"
            if not clip.exists():
                continue
            r = qc.check_transition(clip, p["start"], p["end"], pathlib.Path(td), p["index"])
            r["pair"] = f"{p['from']} -> {p['to']}"
            rows.append(r)
            print(f"  t{p['index']:>2} {r['pair']:<40} open {r.get('opening_ssim', 0):.3f} "
                  f"close {r.get('closing_ssim', 0):.3f} jump {r.get('jump_ratio', 0):>4.1f}x "
                  f"{'; '.join(r.get('flags', [])) or 'clean'}")
    (clips / "qc.json").write_text(json.dumps(rows, indent=2) + "\n")


def cmd_run(a, listing, ps):
    if not a.go:
        print("dry run: nothing created. Add --go (Markus's yes) to spend credits.")
        return cmd_plan(a, listing, ps)
    if not hf_cli_ready():
        sys.exit("higgsfield CLI not logged in")
    d = pathlib.Path(a.out) / JOB
    d.mkdir(parents=True, exist_ok=True)
    spent = 0.0
    logged = sum(r.get("credits") or 0 for r in ledger.rows()
                 if r.get("listing") == listing["listing_id"] and r["model"] == JOB
                 and r["status"] == "created")
    for p in ps:
        dst = d / f"t-{p['index']:02d}.mp4"
        if dst.exists():
            continue
        job = pending_get(dst)
        c = quote(p, a.mode, a.duration)
        if c is None:
            sys.exit("could not get a credit quote; not creating")
        if not job:
            if spent + c > a.max_credits:
                print(f"stopping: next clip ({c} credits) would pass --max-credits {a.max_credits}")
                break
            if a.cap_usd is not None and (logged + spent + c) * USD_PER_CREDIT > a.cap_usd + 1e-9:
                print(f"stopping: next clip ({c} credits) would take this listing's logged spend "
                      f"{(logged + spent) * USD_PER_CREDIT:.2f} past --cap-usd {a.cap_usd}")
                break
            r = subprocess.run([HF_CLI, "generate", "create", JOB, *args(p, a.mode, a.duration), "--json"],
                               capture_output=True, text=True, timeout=300)
            if r.returncode != 0:
                sys.exit("create failed: " + (r.stderr or r.stdout)[-300:])
            (d / f"create-raw-{p['index']:02d}.txt").write_text(r.stdout)
            (d / f"prompt-{p['index']:02d}.txt").write_text(p["prompt"] + "\n")
            job = job_id_of(r.stdout) or newest_job()
            if not job:
                sys.exit(f"no job id in response (saved to {d}/create-raw-{p['index']:02d}.txt): " + r.stdout[:200])
            pending_set(dst, job)
            ledger.log("higgsfield", JOB, p["index"], round(c * USD_PER_CREDIT, 4), credits=c,
                       job_id=job, listing=listing["listing_id"],
                       note=f"{a.mode} {a.duration}s {p['from']} -> {p['to']}")
            spent += c
        w = subprocess.run([HF_CLI, "generate", "wait", job, "--timeout", "20m", "--quiet", "--json"],
                           capture_output=True, text=True, timeout=1300)
        try:
            done = json.loads(w.stdout)
            done = done[0] if isinstance(done, list) else done
            if not isinstance(done, dict):
                done = json.loads(subprocess.run([HF_CLI, "generate", "get", job, "--json"],
                                                 capture_output=True, text=True, timeout=60).stdout)
        except ValueError:
            sys.exit(f"job {job} not finished; rerun resumes it")
        if done.get("status") != "completed" or not done.get("result_url"):
            sys.exit(f"job {job}: {done.get('status')}")
        download(done["result_url"], dst)
        pending_set(dst, None)
        print(f"  t{p['index']:02d} done ({c} credits)")
    print(f"created this run: {spent:g} credits (about ${spent * USD_PER_CREDIT:.2f}). "
          "Check `higgsfield account status` and log the real balance with ledger.")
    qc_run(ps, d)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["plan", "control", "run", "qc"])
    ap.add_argument("--listing", required=True)
    ap.add_argument("--photos", required=True)
    ap.add_argument("--out", default=None)
    ap.add_argument("--mode", default="pro", choices=["std", "pro", "4k"])
    ap.add_argument("--duration", type=int, default=5)
    ap.add_argument("--max-credits", type=float, default=0)
    ap.add_argument("--cap-usd", type=float, default=None,
                    help="hard ceiling on this listing's TOTAL logged Higgsfield spend, earlier runs included")
    ap.add_argument("--clips")
    ap.add_argument("--only", help="just these transition indexes, e.g. 1,2,3,4,5,8,9,10")
    ap.add_argument("--all-pairs", action="store_true",
                    help="plan/quote every neighbouring pair, including ones the listing marks as a hard cut")
    ap.add_argument("--go", action="store_true")
    a = ap.parse_args()
    listing = json.loads(pathlib.Path(a.listing).read_text())
    a.out = a.out or f"out/{listing['listing_id']}/transitions"
    ps = pairs(listing, pathlib.Path(a.photos), ignore_cuts=a.all_pairs)
    if a.only:
        keep = {int(x) for x in a.only.split(",")}
        ps = [p for p in ps if p["index"] in keep]
    if a.cmd == "qc":
        qc_run(ps, pathlib.Path(a.clips or pathlib.Path(a.out) / JOB))
    else:
        {"plan": cmd_plan, "control": cmd_control, "run": cmd_run}[a.cmd](a, listing, ps)
    return 0


if __name__ == "__main__":
    sys.exit(main())
