#!/usr/bin/env python3
"""True portrait clips: the alternative to the sliding 9:16 crop window.

The sliding window (edit.py) only re-frames a landscape clip. Here the model itself
plans the move in 9:16: each pair's start and end stills are recomposed as vertical
photographs of the SAME view (Nano Banana 2.1 with the landscape still as the
reference), then `transitions.py --aspect 9:16` buys the Kling start/end-frame clip.
See PORTRAIT_CLIPS.md for the numbers and the test Markus can approve.

    python3 portrait.py plan    --listing L.json --stills DIR --pairs 2,3      # free: stills + clips + quote
    python3 portrait.py stills  --listing L.json --stills DIR --pairs 2,3 --max-credits 5 --go   # PAID
    python3 portrait.py sheet   --listing L.json --stills DIR --pairs 2,3      # free: landscape | portrait
    python3 portrait.py compare --listing L.json --stills DIR --clips C --portrait-clips P --pairs 2,3   # free

`stills` does nothing without --go and stops before a still that would pass
--max-credits; every job id goes to spend.jsonl and pending.json the moment it
exists. The clips themselves are bought with transitions.py (same gate, same cap):

    python3 transitions.py run --listing L.json --photos <portrait stills> --aspect 9:16 --only 2,3 --max-credits 13 --go
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import subprocess
import sys

import edit
import ledger
import transitions
from demo_property import wait_for
from motion import HF_CLI, download, hf_cli_ready, pending_get, pending_set
from transitions import USD_PER_CREDIT, job_id_of

JOB = "nano_banana_2_1"
RES = "1k"
SIZE = (1080, 1920)

PROMPT = ("Using the reference image, re-frame this exact photograph as a vertical 9:16 real estate photograph "
          "taken from the same camera position, height and direction. Keep every object, material, colour, "
          "and the light exactly where and as they are in the reference: the same room, the same house. "
          "Extend the scene naturally upward (ceiling, sky, upper wall) and downward (floor, ground) to fill "
          "the tall frame, and let the far left and right edges fall out of frame where the reference is "
          "wider. Add no new furniture, doors, windows or features, no people, no text, no logo, no "
          "watermark. Keep vertical walls and door frames perfectly straight. Ultra-realistic luxury real "
          "estate photography. Negative: different house, redesigned room, changed finishes, moved furniture, "
          "warped door frames, extra rooms, people, text, logo, watermark, CGI look.")


def shots_for(listing: dict, pairs: list[int]) -> list[dict]:
    """The stills the chosen transitions touch, in order, once each (pair n = shot n -> shot n+1, counting from 1)."""
    shots, seen, out = listing["shots"], set(), []
    for n in pairs:
        if not 1 <= n < len(shots):
            raise ValueError(f"pair {n} does not exist: the listing has {len(shots)} shots, pairs run 1..{len(shots) - 1}")
        for s in (shots[n - 1], shots[n]):
            if s["file"] not in seen:
                seen.add(s["file"])
                out.append(s)
    return out


def portrait_dir(stills: pathlib.Path) -> pathlib.Path:
    return stills.parent / "portrait" / "stills"


def create_args(src: pathlib.Path) -> list[str]:
    return ["--prompt", PROMPT, "--aspect_ratio", "9:16", "--resolution", RES, "--image-references", str(src)]


def quote_still(src: pathlib.Path) -> float | None:
    r = subprocess.run([HF_CLI, "generate", "cost", JOB, *create_args(src), "--json"],
                       capture_output=True, text=True, timeout=120)
    try:
        return float(json.loads(r.stdout)["credits"])
    except (ValueError, KeyError):
        return None


def clip_plan(listing: dict, stills: pathlib.Path, pairs: list[int], mode: str, dur: int):
    """The chosen transitions, quoted at 9:16 (the price does not depend on the stills' content)."""
    chosen = [p for p in transitions.pairs(listing, stills, ignore_cuts=True) if p["index"] in pairs]
    return [(p, transitions.quote(p, mode, dur, "9:16") if hf_cli_ready() else None) for p in chosen]


def cmd_plan(a, listing) -> dict:
    stills = pathlib.Path(a.stills)
    pairs = [int(x) for x in a.pairs.split(",")]
    todo = shots_for(listing, pairs)
    n_stills = n_clips = 0.0
    print(f"true-portrait test for pairs {pairs}: {len(todo)} portrait stills, {len(pairs)} Kling clips (9:16, {a.mode}, {a.duration} s)")
    for s in todo:
        c = quote_still(stills / s["file"]) if hf_cli_ready() else None
        n_stills += c or 0
        print(f"  still {s['file']:<26} {c if c is not None else '?'} credits ({JOB}, {RES}, 9:16)")
    for p, c in clip_plan(listing, stills, pairs, a.mode, a.duration):
        n_clips += c or 0
        k = p["compat"]
        print(f"  clip  t-{p['index']:02d} {p['from']} -> {p['to']}  {c if c is not None else '?'} credits  gate: {k['status']}")
    total = n_stills + n_clips
    print(f"stills {n_stills:g} + clips {n_clips:g} = {total:g} credits = ${total * USD_PER_CREDIT:.2f} "
          f"(at ${USD_PER_CREDIT}/credit, first pass, no retries). Nothing was bought.")
    return {"stills": n_stills, "clips": n_clips, "total": total}


def cmd_stills(a, listing) -> None:
    if not a.go:
        print("dry run: nothing created. Add --go (Markus's yes and a cap) to spend credits.")
        return cmd_plan(a, listing)
    if not hf_cli_ready():
        sys.exit("higgsfield CLI not logged in")
    src_dir = pathlib.Path(a.stills)
    d = portrait_dir(src_dir)
    d.mkdir(parents=True, exist_ok=True)
    gen_f = d.parent / "generation.json"
    gen = json.loads(gen_f.read_text()) if gen_f.exists() else {}
    spent = 0.0
    for s in shots_for(listing, [int(x) for x in a.pairs.split(",")]):
        dst, src = d / s["file"], src_dir / s["file"]
        if dst.exists():
            continue
        if not src.exists():
            sys.exit(f"landscape still {src} is missing")
        job = pending_get(dst)
        c = quote_still(src)
        if c is None:
            sys.exit("could not get a credit quote; not creating")
        if not job:
            if spent + c > a.max_credits:
                print(f"stopping: {s['file']} ({c} credits) would pass --max-credits {a.max_credits}")
                break
            r = subprocess.run([HF_CLI, "generate", "create", JOB, *create_args(src), "--json"],
                               capture_output=True, text=True, timeout=300)
            if r.returncode != 0:
                sys.exit("create failed: " + (r.stderr or r.stdout)[-300:])
            job = job_id_of(r.stdout)
            if not job:
                sys.exit("no job id in response: " + r.stdout[:200])
            pending_set(dst, job)
            ledger.log("higgsfield", JOB, f"portrait-{s['file'][:2]}", round(c * USD_PER_CREDIT, 4), credits=c,
                       job_id=job, listing=listing["listing_id"], note=f"{RES} 9:16 portrait recompose of {s['file']}")
            spent += c
        done = wait_for(job)
        download(done["result_url"], dst)
        pending_set(dst, None)
        gen[s["file"]] = {"job_id": job, "model": JOB, "credits": c, "reference": s["file"]}
        gen_f.write_text(json.dumps(gen, indent=2) + "\n")
        print(f"  {s['file']} done ({c} credits). Look at it beside its landscape still (`sheet`) before buying clips.")
    print(f"created this run: {spent:g} credits (about ${spent * USD_PER_CREDIT:.2f}). "
          "Log the real balance with ledger (`higgsfield account status`).")


def cmd_sheet(a, listing) -> pathlib.Path:
    """Free contact sheet: each landscape still beside its portrait recompose, to eyeball
    that it is still the same view before any clip is bought."""
    from PIL import Image
    src_dir = pathlib.Path(a.stills)
    d = portrait_dir(src_dir)
    todo = [s for s in shots_for(listing, [int(x) for x in a.pairs.split(",")]) if (d / s["file"]).exists()]
    if not todo:
        sys.exit("no portrait stills yet (run `stills --go` first)")
    H = 480
    rows = []
    for s in todo:
        l, p = Image.open(src_dir / s["file"]).convert("RGB"), Image.open(d / s["file"]).convert("RGB")
        l = l.resize((round(l.width * H / l.height), H))
        p = p.resize((round(p.width * H / p.height), H))
        rows.append((l, p))
    W = max(l.width + p.width for l, p in rows) + 30
    sheet = Image.new("RGB", (W, (H + 10) * len(rows) + 10), (20, 20, 20))
    for i, (l, p) in enumerate(rows):
        y = 10 + i * (H + 10)
        sheet.paste(l, (10, y))
        sheet.paste(p, (20 + l.width, y))
    dst = d.parent / "sheet.jpg"
    sheet.save(dst, quality=88)
    print(f"sheet: {dst}")
    return dst


def cmd_compare(a, listing) -> None:
    """Free: per pair, the sliding-window cut of the landscape clip (left) beside the true
    portrait clip (right), phone-sized, the AI label burned into both halves."""
    clips, pclips = pathlib.Path(a.clips), pathlib.Path(a.portrait_clips)
    out = pclips.parent / "compare"
    out.mkdir(parents=True, exist_ok=True)
    w, h = SIZE
    label = listing.get("label")
    for n in [int(x) for x in a.pairs.split(",")]:
        land, port = clips / f"t-{n:02d}.mp4", pclips / f"t-{n:02d}.mp4"
        if not (land.exists() and port.exists()):
            print(f"  t-{n:02d}: needs {land.name} in {clips} and {port.name} in {pclips}; skipped")
            continue
        dur = min(edit.probe_duration(land), edit.probe_duration(port))
        d = edit.yaw_dir(listing["shots"], n - 1) or 1
        x0, x1 = edit.plan_pans([{"dir": d, "joined": False}])[0]
        slide, true = out / f"t-{n:02d}-slide.mp4", out / f"t-{n:02d}-portrait.mp4"
        edit.normalise(land, slide, dur, w, h, None, label=label, pan=(x0, x1))
        edit.normalise(port, true, dur, w, h, None, label=label)
        both = out / f"t-{n:02d}-slide-left-portrait-right.mp4"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(slide), "-i", str(true), "-filter_complex",
                        "[0:v]scale=540:960[a];[1:v]scale=540:960[b];[a][b]hstack,format=yuv420p",
                        "-an", "-c:v", "libx264", "-crf", "19", str(both)], check=True)
        print(f"  t-{n:02d}: {both}")
    print("Left: the sliding window over the 16:9 clip. Right: the true 9:16 Kling clip. "
          f"Open in QuickTime Player: open -a 'QuickTime Player' {out}/<file>")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["plan", "stills", "sheet", "compare"])
    ap.add_argument("--listing", required=True)
    ap.add_argument("--stills", required=True, help="the landscape stills (raw, unlabelled)")
    ap.add_argument("--pairs", default="2,3", help="transition numbers to test, default the two best-scoring (2, 3)")
    ap.add_argument("--mode", default="pro", choices=["std", "pro", "4k"])
    ap.add_argument("--duration", type=int, default=5)
    ap.add_argument("--max-credits", type=float, default=0)
    ap.add_argument("--clips", help="landscape Kling clips (compare)")
    ap.add_argument("--portrait-clips", help="portrait Kling clips (compare)")
    ap.add_argument("--go", action="store_true")
    a = ap.parse_args()
    listing = json.loads(pathlib.Path(a.listing).read_text())
    {"plan": cmd_plan, "stills": cmd_stills, "sheet": cmd_sheet, "compare": cmd_compare}[a.cmd](a, listing)
    return 0


if __name__ == "__main__":
    sys.exit(main())
