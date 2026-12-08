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


# --- Pair-compatibility gate -------------------------------------------------
# A start/end pair is only bought when the two stills are one believable camera
# move apart. Models invent a path between views that share no geometry (the
# demo's covered-patio -> pool-terrace clip morphs a ceiling, a wall and the
# pool), and no prompt fixes that. Free to run; `run` refuses what fails.
MAX_YAW_DEG = 45.0        # under about 45 degrees of turn ...
MAX_YAW_THROUGH_OPENING = 60.0   # ... or one doorway
MAX_TRAVEL_M = 6.0
MAX_HEIGHT_DIFF_M = 1.0
MIN_SHARED = 3


def _yaw_delta(a: float, b: float) -> float:
    return abs((b - a + 180) % 360 - 180)


def pair_compat(a: dict, b: dict, links=(), check: dict | None = None,
                b_derived_from_a: bool = False) -> dict:
    """Is still b one real camera move from still a? Each shot carries
    "geo": {"pos": [x, y] metres, "yaw": degrees (clockwise +), "height": m,
    "space": room name, "scope": interior|exterior|aerial|interior-exterior,
    "sees": [landmarks visible]}. `links` are [space, space] pairs that share an
    opening. `check` is {"verified": bool, ...}: somebody compared the two
    images and confirmed the shared landmarks keep their places. b_derived_from_a
    (b was made from a by an image edit) proves overlap by construction.
    Returns {"status": "ok" | "unverified" | "incompatible", "reasons": [...],
    "yaw": deg, "travel_m": m, "shared": [...], "plan": "kling" | "whip",
    "dir": camera swing for the whip}."""
    ga, gb = a.get("geo"), b.get("geo")
    r = {"status": "unverified", "reasons": [], "yaw": None, "travel_m": None, "shared": [],
         "plan": "whip", "dir": "right"}
    if not ga or not gb:
        r["reasons"].append("no geo (pose, space, landmarks) declared for one of the stills: overlap cannot be checked")
        return r
    yaw = _yaw_delta(ga["yaw"], gb["yaw"])
    travel = ((ga["pos"][0] - gb["pos"][0]) ** 2 + (ga["pos"][1] - gb["pos"][1]) ** 2) ** 0.5
    shared = sorted(set(ga.get("sees", [])) & set(gb.get("sees", [])))
    r.update(yaw=round(yaw, 1), travel_m=round(travel, 1), shared=shared)
    swing = (gb["yaw"] - ga["yaw"] + 180) % 360 - 180
    r["dir"] = "up" if gb.get("height", 1.5) - ga.get("height", 1.5) > 3 else ("right" if swing >= 0 else "left")
    linked = ga["space"] != gb["space"] and any({ga["space"], gb["space"]} == set(l) for l in links)
    bad = []
    if ga["space"] != gb["space"] and not linked:
        bad.append(f"{ga['space']} and {gb['space']} do not share a confirmed opening")
    if yaw > (MAX_YAW_THROUGH_OPENING if linked else MAX_YAW_DEG):
        bad.append(f"turn of {yaw:.0f} degrees is over the {MAX_YAW_THROUGH_OPENING if linked else MAX_YAW_DEG:.0f} limit")
    if travel > MAX_TRAVEL_M:
        bad.append(f"travel of {travel:.1f} m is over {MAX_TRAVEL_M:g} m")
    if abs(gb.get("height", 1.5) - ga.get("height", 1.5)) > MAX_HEIGHT_DIFF_M and not (check or {}).get("verified"):
        bad.append("camera height changes by more than 1 m (crane or aerial): needs a verified pair")
    if bad:
        r.update(status="incompatible", reasons=bad)
        return r
    if b_derived_from_a:
        r.update(status="ok", plan="kling", reasons=["end still was derived from the start still"])
    elif (check or {}).get("verified") is True and len(shared) >= MIN_SHARED:
        r.update(status="ok", plan="kling", reasons=["verified: " + (check.get("basis") or "images compared")])
    elif (check or {}).get("verified") is False:
        r.update(reasons=["compared and NOT verified: " + (check.get("basis") or "stills disagree")])
    elif len(shared) < MIN_SHARED:
        r.update(status="incompatible", reasons=[f"only {len(shared)} shared landmark(s) ({', '.join(shared) or 'none'}), need {MIN_SHARED}"])
    else:
        r.update(reasons=["landmarks overlap on paper but nobody has compared the two images yet"])
    return r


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
        derived = b.get("derived_from") in (a["file"], i + 1)
        compat = pair_compat(a, b, listing.get("links", ()), (listing.get("pair_checks") or {}).get(str(i + 1)), derived)
        out.append({"index": i + 1, "start": photos / a["file"], "end": photos / b["file"], "compat": compat,
                    "from": a["room"], "to": b["room"], "move": move,
                    "prompt": (prompt.rstrip() + KEEP) if prompt else (MOVES[move] + KEEP),
                    "hard_cut_planned": bool(b.get("cut_before"))})
    return out


ASPECTS = {"16:9": (1280, 720), "9:16": (720, 1280)}


def args(p: dict, mode: str, dur: int, aspect: str = "16:9") -> list[str]:
    """16:9 is the model's default and is left off the command line, so a landscape
    run is byte-identical to before; 9:16 asks for true portrait clips."""
    extra = ["--aspect_ratio", aspect] if aspect != "16:9" else []
    return ["--prompt", p["prompt"], "--duration", str(dur), "--mode", mode,
            "--sound", "off", *extra, "--start-image", str(p["start"]),
            "--end-image", str(p["end"])]


def quote(p: dict, mode: str, dur: int, aspect: str = "16:9") -> float | None:
    r = subprocess.run([HF_CLI, "generate", "cost", JOB, *args(p, mode, dur, aspect), "--json"],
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
        k = p["compat"]
        c = quote(p, a.mode, a.duration, a.aspect) if hf_cli_ready() and k["status"] == "ok" else None
        total += c or 0
        verdict = {"ok": "buy", "unverified": "NOT BOUGHT (unverified)", "incompatible": "NOT BOUGHT (incompatible)"}[k["status"]]
        free = "" if k["status"] == "ok" else f"  -> free whip join ({k['plan'] and k['dir']})"
        print(f"  {p['index']:>2}  {p['from']} -> {p['to']}  [{p['move']}]  "
              f"{(str(c) if c is not None else '?') if k['status'] == 'ok' else '0'} credits  {verdict}{free}"
              f"{'  (listing plans a hard cut here)' if p.get('hard_cut_planned') else ''}")
        for why in k["reasons"]:
            print(f"        {why}")
    print(f"to buy: total {total:g} credits at {a.mode} {a.duration}s = ${total * USD_PER_CREDIT:.2f} "
          f"(at ${USD_PER_CREDIT}/credit; Higgsfield Plus balance is separate, `higgsfield account status`)")


def crossfade(p: dict, dst: pathlib.Path, aspect: str = "16:9") -> None:
    """A free 5 s ffmpeg crossfade from the start still to the end still."""
    w, h = ASPECTS[aspect]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", "5", "-i", str(p["start"]),
                    "-loop", "1", "-t", "5", "-i", str(p["end"]), "-filter_complex",
                    f"[0:v]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1,fps=30[a];"
                    f"[1:v]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1,fps=30[b];"
                    "[a][b]xfade=transition=fade:duration=2:offset=1.5,format=yuv420p",
                    "-t", "5", str(dst)], check=True)


def cmd_control(a, listing, ps):
    """Free control: a plain ffmpeg crossfade. Scores ~1.0 open and close by
    construction, so the point is the jump number and a clip to watch beside."""
    d = pathlib.Path(a.out) / "crossfade-control"
    d.mkdir(parents=True, exist_ok=True)
    for p in ps:
        crossfade(p, d / f"t-{p['index']:02d}.mp4", a.aspect)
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
        k = p["compat"]
        if not job and (k["status"] == "incompatible" or (k["status"] == "unverified" and not a.allow_unverified)):
            print(f"  t{p['index']:02d} {p['from']} -> {p['to']}: NOT BOUGHT, {k['status']}: {'; '.join(k['reasons'])}. "
                  f"Plan a {k['dir']} whip join or make the end still from the start still.")
            continue
        c = quote(p, a.mode, a.duration, a.aspect)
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
            r = subprocess.run([HF_CLI, "generate", "create", JOB, *args(p, a.mode, a.duration, a.aspect), "--json"],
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
    ap.add_argument("--aspect", default="16:9", choices=sorted(ASPECTS),
                    help="9:16 = true portrait clips: pass portrait start/end stills; output goes to <out>-9x16")
    ap.add_argument("--max-credits", type=float, default=0)
    ap.add_argument("--cap-usd", type=float, default=None,
                    help="hard ceiling on this listing's TOTAL logged Higgsfield spend, earlier runs included")
    ap.add_argument("--clips")
    ap.add_argument("--only", help="just these transition indexes, e.g. 1,2,3,4,5,8,9,10")
    ap.add_argument("--all-pairs", action="store_true",
                    help="plan/quote every neighbouring pair, including ones the listing marks as a hard cut")
    ap.add_argument("--allow-unverified", action="store_true",
                    help="buy pairs whose overlap nobody has checked (listing has no geo); "
                         "never overrides an incompatible pair")
    ap.add_argument("--go", action="store_true")
    a = ap.parse_args()
    listing = json.loads(pathlib.Path(a.listing).read_text())
    a.out = a.out or f"out/{listing['listing_id']}/transitions" + ("-9x16" if a.aspect == "9:16" else "")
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
