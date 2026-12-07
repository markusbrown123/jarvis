#!/usr/bin/env python3
"""One paid kling_o3_flf clip (start frame, optional end frame) under a hard credit cap, logged in spend.jsonl.

    python3 v3_clip.py NAME --start IMG [--end IMG] --prompt TEXT --out DIR [--duration 5] --cap 120 --since TS --go
"""
import argparse, json, pathlib, subprocess, sys
import ledger, transitions as T
from motion import HF_CLI, download

ap = argparse.ArgumentParser()
ap.add_argument("name"); ap.add_argument("--start", required=True); ap.add_argument("--end")
ap.add_argument("--prompt", required=True); ap.add_argument("--out", required=True)
ap.add_argument("--duration", type=int, default=5); ap.add_argument("--mode", default="pro")
ap.add_argument("--cap", type=float, required=True); ap.add_argument("--since", required=True)
ap.add_argument("--listing", default="ridge-rd"); ap.add_argument("--go", action="store_true")
a = ap.parse_args()
bad = T.prompt_problems(a.prompt)
if bad: sys.exit(f"prompt problems: {bad}")
prompt = a.prompt.rstrip() + T.KEEP
cmd = ["--prompt", prompt, "--duration", str(a.duration), "--mode", a.mode, "--sound", "off", "--start-image", a.start]
if a.end: cmd += ["--end-image", a.end]
q = subprocess.run([HF_CLI, "generate", "cost", T.JOB, *cmd, "--json"], capture_output=True, text=True)
c = float(json.loads(q.stdout)["credits"])
spent = sum(r.get("credits") or 0 for r in ledger.rows() if r.get("listing") == a.listing and r["ts"] >= a.since)
print(f"{a.name}: quote {c} credits, spent since approval {spent}, cap {a.cap}")
if spent + c > a.cap: sys.exit("would pass the cap; not creating")
if not a.go: sys.exit("dry run")
out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
r = subprocess.run([HF_CLI, "generate", "create", T.JOB, *cmd, "--json"], capture_output=True, text=True)
if r.returncode: sys.exit("create failed: " + (r.stderr or r.stdout)[-300:])
(out / f"{a.name}-create.txt").write_text(r.stdout); (out / f"{a.name}-prompt.txt").write_text(prompt + "\n")
job = T.job_id_of(r.stdout)
ledger.log("higgsfield", T.JOB, a.name, round(c * T.USD_PER_CREDIT, 4), credits=c, job_id=job, listing=a.listing,
           note=f"v3 {a.mode} {a.duration}s {a.name} (cap {a.cap})")
w = subprocess.run([HF_CLI, "generate", "wait", job, "--timeout", "20m", "--quiet", "--json"], capture_output=True, text=True)
d = json.loads(w.stdout); d = d[0] if isinstance(d, list) else d
if d.get("status") != "completed": sys.exit(f"job {job}: {d.get('status')}")
download(d["result_url"], out / f"{a.name}.mp4"); print("done", out / f"{a.name}.mp4")
