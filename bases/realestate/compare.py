#!/usr/bin/env python3
"""Milestone 1 — run the same 10 photos through every backend and score them.

    python3 compare.py                      # whatever keys are set; rest dry-run
    python3 compare.py --backends kenburns fal:kling-3-pro
    python3 compare.py --dry-run            # cost the run without spending

Writes, under out/<listing>/:
    shotplan.json                 the plan every backend was given
    shots-<backend>/              per-shot clips, manifest.json, qc.json
    <backend>/walkthrough-*.mp4   the 30s cuts, 16:9 and 9:16
    compare-shot-<n>.mp4          the same shot from every backend, side by side
    scorecard.md                  the comparison, with cost and QC
"""
from __future__ import annotations

import argparse
import json
import pathlib
import shutil
import tempfile
import subprocess
import sys

import edit
import motion
import qc
import review
import shotplan

DEFAULT_BACKENDS = ["kenburns", "higgsfield:dop-turbo", "fal:seedance-2-fast",
                    "fal:kling-3-pro", "runway:gen4-turbo"]


def slug(backend: str) -> str:
    return backend.replace(":", "-")


def side_by_side(entries: list[dict], index: int, dst: pathlib.Path) -> bool:
    """One shot from each backend that really rendered, in a row."""
    clips = []
    for e in entries:
        p = pathlib.Path(e["shot_dir"]) / f"shot-{index:02d}.mp4"
        if p.exists():
            clips.append((e["label"], p))
    if len(clips) < 2:
        return False

    tile_w, tile_h = 640, 360
    ff = edit.font_file()
    tmp = tempfile.TemporaryDirectory()
    inputs, filters, labels = [], [], []
    for i, (label, path) in enumerate(clips):
        inputs += ["-i", str(path)]
        base = (f"scale={tile_w}:{tile_h}:force_original_aspect_ratio=increase,"
                f"crop={tile_w}:{tile_h},fps=30,setsar=1")
        if ff:
            png = pathlib.Path(tmp.name) / f"label-{i}.png"
            edit.caption_png(label, 600, png, boxed=True)
            inputs += ["-i", str(png)]
            filters.append(f"[{2 * i}:v]{base}[b{i}];[{2 * i + 1}:v]format=rgba[l{i}];"
                           f"[b{i}][l{i}]overlay=14:12[v{i}]")
        else:
            filters.append(f"[{i}:v]{base}[v{i}]")
        labels.append(f"[v{i}]")
    filters.append(f"{''.join(labels)}hstack=inputs={len(clips)}[out]")

    cmd = ["ffmpeg", "-y", "-loglevel", "error", *inputs,
           "-filter_complex", ";".join(filters), "-map", "[out]",
           "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p",
           "-shortest", str(dst)]
    subprocess.run(cmd, check=True)
    return True


def scorecard(plan: dict, entries: list[dict], outdir: pathlib.Path,
              comparisons: list[str]) -> pathlib.Path:
    L: list[str] = []
    A = L.append
    A("# Motion model comparison — milestone 1")
    A("")
    A(f"Listing `{plan['listing_id']}` · {plan['shot_count']} photos · "
      f"target {plan['target_duration_s']:.0f}s · "
      f"plan totals {plan['planned_duration_s']:.2f}s.")
    A("")
    A("Every backend was given the identical shot plan: same photos, same "
      "order, same camera move per photo, same per-shot length, same prompt. "
      "`kenburns` is the control — ffmpeg pan-and-zoom on the real photograph, "
      "no generated pixels, no cost. A model has to be visibly better than it "
      "to be worth paying for.")
    A("")

    A("## Cost")
    A("")
    A("| Backend | $/s | Clip lengths | Billed for a 30s walkthrough | Cost | vs control |")
    A("|---|---:|---|---:|---:|---|")
    for e in entries:
        m = e["manifest"]
        mdl = motion.MODELS[e["backend"]]
        d = mdl.get("durations")
        if not d:
            dur = "model's own" if mdl.get("price_per_clip_env") else "any"
        elif "choices" in d:
            dur = " or ".join(f"{c}s" for c in d["choices"])
        else:
            dur = f"{d['min']}–{d['max']}s"
        extra = ""
        if m["billed_total_s"] > m["planned_total_s"] + 0.01:
            waste = m["billed_total_s"] - m["planned_total_s"]
            extra = f" ({waste:.0f}s of it thrown away)"
        if m["price_per_s_usd"] is not None:
            rate = f"{m['price_per_s_usd']:.4f}"
        elif m.get("price_per_clip_usd") is not None:
            rate = f"${m['price_per_clip_usd']:.2f}/clip"
        elif m.get("credits_per_s") is not None:
            rate = f"{m['credits_per_s']} cr/s"
        else:
            rate = "per clip, not set"
        cost = "?" if m["cost_usd"] is None else f"${m['cost_usd']:.2f}"
        delta = ("—" if m["cost_usd"] == 0 else "?" if m["cost_usd"] is None
                 else f"+${m['cost_usd']:.2f}")
        A(f"| {e['label']} | {rate} | {dur} | "
          f"{m['billed_total_s']:.0f}s{extra} | {cost} | {delta} |")
    A("")
    A("Each model has a shortest clip it will generate (Seedance 4s, Kling "
      "3s, Runway 2s) and bills whole seconds. Shots are planned in whole "
      "seconds, and a model whose minimum is longer gets fewer, longer "
      "shots, so nothing billed is trimmed off. "
      "Higgsfield bills credits per clip; its dollar price is whatever "
      "`HF_USD_PER_CLIP` says one clip costs on Markus's plan, and with "
      "that unset it is costed as ? and never called.")
    if plan.get("subset"):
        A("")
        A(f"*Trial run: shots {plan['subset']} only, not the full "
          f"walkthrough. Costs below are for those shots.*")
    A("")

    A("## Quality")
    A("")
    A("| Backend | Opening SSIM vs photo | Drift first→last | Worst jump | Flagged | Status |")
    A("|---|---:|---:|---:|---:|---|")
    for e in entries:
        q = e.get("qc")
        m = e["manifest"]
        status = ("simulated — no key" if m["simulated"] else
                  "measured" if q and q["measured"] else "no clips")
        if q and q["measured"]:
            A(f"| {e['label']} | {q['mean_opening_ssim']:.3f} | "
              f"{q['mean_drift_ssim']:.3f} | {q['worst_jump_ratio']:.1f}x | "
              f"{len(q['flagged_shots'])} | {status} |")
        else:
            A(f"| {e['label']} | — | — | — | — | {status} |")
    A("")
    A("What the numbers mean, and their limits, is in `qc.py`. In short: "
      "**opening SSIM** is how closely the first generated frame still "
      "matches the photograph that was handed in — the clearest sign of a "
      "model repainting a room rather than filming it. **Drift** falls as "
      "the camera moves, so it is only readable against the control on the "
      "same shot. **Jump** is the worst single-frame change relative to the "
      "typical one; a gimbal move is flat, a morph spikes.")
    A("")
    A("The control does not score 1.000 on opening SSIM because a push-in "
      "starts already slightly inside the frame. That is the floor the "
      "models are measured against, not a defect.")
    A("")

    A("## Outputs")
    A("")
    for e in entries:
        o = e.get("edit", {}).get("outputs")
        if o:
            A(f"- **{e['label']}** — "
              f"`{o['16x9']['path']}` ({o['16x9']['duration_s']:.2f}s), "
              f"`{o['9x16']['path']}` ({o['9x16']['duration_s']:.2f}s)")
        else:
            A(f"- **{e['label']}** — no clip "
              f"({e.get('edit', {}).get('reason', 'not run')})")
    for c in comparisons:
        A(f"- side by side: `{c}`")
    A("")

    A("## Where this stands")
    A("")
    rendered = [e for e in entries if e.get("edit", {}).get("ok")]
    sim = [e for e in entries if e["manifest"]["simulated"]]
    A(f"{len(rendered)} of {len(entries)} backends produced a finished 30s "
      f"clip here. " +
      (f"{len(sim)} were costed but not run, for want of an API key "
       f"({', '.join(sorted({motion.ENV_KEYS[motion.MODELS[e['backend']]['provider']] for e in sim if motion.ENV_KEYS[motion.MODELS[e['backend']]['provider']]}))}). "
       if sim else ""))
    A("")
    A("Prices are from the October 2026 public round-ups cited in "
      "`MODELS.md` and have not been confirmed against each vendor's own "
      "documentation from this machine. Confirm before quoting an agent.")
    A("")
    path = outdir / "scorecard.md"
    path.write_text("\n".join(L) + "\n")
    return path


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--listing", default="fixtures/listing-demo.json")
    ap.add_argument("--photos", default="photos/demo")
    ap.add_argument("--out", default=None)
    ap.add_argument("--backends", nargs="+", default=DEFAULT_BACKENDS)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--compare-shots", nargs="*", type=int, default=[3, 5])
    ap.add_argument("--shots", nargs="+", type=int, default=None,
                    help="only these shot numbers (a cheap trial of the paid "
                         "models, e.g. --shots 3 5 7)")
    ap.add_argument("--max-spend", type=float, default=None,
                    help="dollars; no hosted backend pays for more than this "
                         "in one run")
    args = ap.parse_args()

    if not shutil.which("ffmpeg"):
        print("ffmpeg is not installed", file=sys.stderr)
        return 1

    listing = json.loads(pathlib.Path(args.listing).read_text())
    outdir = pathlib.Path(args.out or f"out/{listing['listing_id']}")
    outdir.mkdir(parents=True, exist_ok=True)

    def subset(pl: dict) -> dict:
        if not args.shots:
            return pl
        pl = dict(pl)
        pl["shots"] = [s for s in pl["shots"] if s["index"] in args.shots]
        pl["shot_count"] = len(pl["shots"])
        pl["planned_duration_s"] = sum(s["duration_s"] for s in pl["shots"])
        pl["subset"] = sorted(args.shots)
        return pl

    print("shot plan")
    plan = subset(shotplan.build(listing, pathlib.Path(args.photos)))
    (outdir / "shotplan.json").write_text(json.dumps(plan, indent=2) + "\n")
    print(f"  {plan['shot_count']} shots, {plan['planned_duration_s']}s\n")

    entries = []
    for backend in args.backends:
        mdl = motion.MODELS[backend]
        print(f"{mdl['label']}  [{backend}]")
        shot_dir = outdir / f"shots-{slug(backend)}"
        # A model with a longer shortest clip gets fewer, longer shots, so it
        # bills the same 30s instead of paying for footage the edit trims off.
        floor = int((mdl.get("durations") or {}).get("min", 0)) or None
        bplan = plan
        if floor and floor > shotplan.MIN_SHOT_S:
            full = shotplan.build(listing, pathlib.Path(args.photos), floor)
            print(f"  {full['shot_count']} shots of {floor}s+ (left out: "
                  f"{', '.join(full['skipped']) or 'none'})")
            bplan = subset(full)
        manifest = motion.run(bplan, backend, shot_dir, args.dry_run,
                              max_spend=args.max_spend)

        entry = {"backend": backend, "label": mdl["label"],
                 "shot_dir": str(shot_dir), "manifest": manifest}
        if not manifest["simulated"]:
            entry["edit"] = edit.build(bplan, shot_dir, outdir / slug(backend))
            entry["qc"] = qc.run(bplan, shot_dir)
            if entry["edit"].get("ok") or entry["qc"]["measured"]:
                review.strips(plan, entries + [entry], outdir)
        else:
            entry["edit"] = {"ok": False, "reason": "simulated, no clips"}
        entries.append(entry)
        print()

    comparisons = []
    for n in args.compare_shots:
        dst = outdir / f"compare-shot-{n:02d}.mp4"
        if side_by_side(entries, n, dst):
            comparisons.append(str(dst))
            print(f"side by side, shot {n}: {dst}")

    card = scorecard(plan, entries, outdir, comparisons)
    print(f"\nscorecard: {card}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
