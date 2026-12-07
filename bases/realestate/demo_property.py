#!/usr/bin/env python3
"""Demo-property mode: ten consistent AI stills of one FICTIONAL house, so outreach
has a sample with no rights problem (WALKTHROUGH_METHOD.md, step 4 style).

Each still is made by Nano Banana 2.1 with the previous still(s) as image
references and a shared house/interior description, so it stays the same house.
The stills are the START/END frames for `transitions.py` (fixtures/demo-property.json
carries the camera-move prompt into every still).

    python3 demo_property.py plan                      # free: prompts, refs, credit quote
    python3 demo_property.py run --max-credits 20 --go # PAID, one at a time, in order
    python3 demo_property.py run --only 4 --max-credits 4 --go   # redo one still
    python3 demo_property.py label                     # free: AI-labelled copies + manifest
    python3 demo_property.py sheet                     # free: contact sheet to review

`run` does nothing without --go and stops before a still that would pass
--max-credits. Every job id goes to spend.jsonl and pending.json the moment it
exists. Raw stills (out/demo-property/stills) feed the video model; only the
labelled copies (out/demo-property/labelled) are for showing to anyone.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import subprocess
import sys

import ledger
from motion import HF_CLI, download, hf_cli_ready, pending_get, pending_set
from transitions import job_id_of

HERE = pathlib.Path(__file__).resolve().parent
SPEC = HERE / "fixtures" / "demo-property.json"
JOB = "nano_banana_2_1"
USD_PER_CREDIT = float(os.environ.get("HF_USD_PER_CREDIT") or 0.049)
SCOPE_TEXT = {
    "house": ("house",),
    "interior": ("interior", "light"),
    "interior-exterior": ("interior", "house", "light"),
    "exterior": ("house", "light"),
}


def load() -> dict:
    return json.loads(SPEC.read_text())


def build_prompt(spec: dict, shot: dict) -> str:
    keep = " ".join(
        f"{'The house' if k == 'house' else 'The interior' if k == 'interior' else 'Light'}: {spec[k]}."
        for k in SCOPE_TEXT[shot["scope"]])
    ref = ("Using the reference image(s), keep the identity of this exact same fictional house: same architecture, "
           "materials, colours and furniture, adding no new features. " if shot["refs"] else
           "Create a photorealistic image of a fictional house. ")
    return (f"{ref}{keep} Create a photorealistic {spec['aspect_ratio']} real estate photograph from a NEW camera "
            f"position: {shot['camera']}. {spec['tail']} Negative: {spec['negative']}.")


def create_args(spec: dict, shot: dict, res: str, refs: list[pathlib.Path]) -> list[str]:
    a = ["--prompt", build_prompt(spec, shot), "--aspect_ratio", spec["aspect_ratio"], "--resolution", res]
    for r in refs:
        a += ["--image-references", str(r)]
    return a


def quote(spec: dict, shot: dict, res: str) -> float | None:
    r = subprocess.run([HF_CLI, "generate", "cost", JOB, *create_args(spec, shot, res, []), "--json"],
                       capture_output=True, text=True, timeout=120)
    try:
        return float(json.loads(r.stdout)["credits"])
    except (ValueError, KeyError):
        return None


def stills_dir(a) -> pathlib.Path:
    return pathlib.Path(a.out) / "stills"


def ref_paths(spec: dict, shot: dict, d: pathlib.Path) -> list[pathlib.Path]:
    by_id = {s["id"]: s for s in spec["shots"]}
    return [d / by_id[i]["file"] for i in shot["refs"]]


def cmd_plan(a, spec) -> None:
    total = 0.0
    print(f"{len(spec['shots'])} stills of the fictional house, {spec['aspect_ratio']}, {a.res}")
    for s in spec["shots"]:
        c = quote(spec, s, a.res) if hf_cli_ready() else None
        total += c or 0
        print(f"  {s['id']:>2}  {s['file']:<26} refs {s['refs'] or '-'}  {c if c is not None else '?'} credits")
    print(f"total {total:g} credits = ${total * USD_PER_CREDIT:.2f} at ${USD_PER_CREDIT}/credit (first pass, no retries)")
    if a.show_prompts:
        for s in spec["shots"]:
            print(f"\n--- {s['id']} {s['file']} ---\n{build_prompt(spec, s)}")


def wait_for(job: str) -> dict:
    w = subprocess.run([HF_CLI, "generate", "wait", job, "--timeout", "15m", "--quiet", "--json"],
                       capture_output=True, text=True, timeout=1000)
    try:
        done = json.loads(w.stdout)
        done = done[0] if isinstance(done, list) else done
        if not isinstance(done, dict):
            raise ValueError
    except ValueError:
        r = subprocess.run([HF_CLI, "generate", "get", job, "--json"], capture_output=True, text=True, timeout=60)
        try:
            done = json.loads(r.stdout)
        except ValueError:
            sys.exit(f"job {job} not finished; rerun resumes it")
    if done.get("status") != "completed" or not done.get("result_url"):
        sys.exit(f"job {job}: {done.get('status')}")
    return done


def cmd_run(a, spec) -> None:
    if not a.go:
        print("dry run: nothing created. Add --go (Markus's yes) to spend credits.")
        return cmd_plan(a, spec)
    if not hf_cli_ready():
        sys.exit("higgsfield CLI not logged in")
    d = stills_dir(a)
    d.mkdir(parents=True, exist_ok=True)
    only = set(a.only or [])
    spent = 0.0
    manifest_f = d.parent / "generation.json"
    gen = json.loads(manifest_f.read_text()) if manifest_f.exists() else {}
    for s in spec["shots"]:
        if only and s["id"] not in only:
            continue
        dst = d / s["file"]
        if dst.exists() and not only:
            continue
        refs = ref_paths(spec, s, d)
        missing = [r.name for r in refs if not r.exists()]
        if missing:
            sys.exit(f"still {s['id']} needs {missing} first; run the earlier stills (do not skip)")
        job = None if only else pending_get(dst)
        c = quote(spec, s, a.res)
        if c is None:
            sys.exit("could not get a credit quote; not creating")
        if not job:
            if spent + c > a.max_credits:
                print(f"stopping: still {s['id']} ({c} credits) would pass --max-credits {a.max_credits}")
                break
            r = subprocess.run([HF_CLI, "generate", "create", JOB, *create_args(spec, s, a.res, refs), "--json"],
                               capture_output=True, text=True, timeout=300)
            if r.returncode != 0:
                sys.exit("create failed: " + (r.stderr or r.stdout)[-300:])
            job = job_id_of(r.stdout)
            if not job:
                sys.exit("no job id in response: " + r.stdout[:200])
            pending_set(dst, job)
            ledger.log("higgsfield", JOB, f"demo-{s['id']:02d}", round(c * USD_PER_CREDIT, 4), credits=c,
                       job_id=job, listing="demo-property",
                       note=f"{a.res} {spec['aspect_ratio']} still {s['id']} {s['room']}, refs {s['refs']}")
            spent += c
        done = wait_for(job)
        if dst.exists():
            dst.rename(dst.with_name(f"{dst.stem}.prev-{job[:8]}{dst.suffix}"))
        download(done["result_url"], dst)
        pending_set(dst, None)
        gen[s["file"]] = {"job_id": job, "model": JOB, "resolution": a.res, "credits": c,
                          "prompt": build_prompt(spec, s), "refs": [r.name for r in refs]}
        manifest_f.write_text(json.dumps(gen, indent=2) + "\n")
        print(f"  still {s['id']:>2} done ({c} credits) -> {dst.name}. Look at it before the next one if it is a new room.")
    print(f"created this run: {spent:g} credits (about ${spent * USD_PER_CREDIT:.2f}). "
          "Log the real balance with ledger (`higgsfield account status`).")


def label_png(spec: dict, src: pathlib.Path, dst: pathlib.Path) -> None:
    from PIL import Image
    import edit
    img = Image.open(src).convert("RGB")
    tag = dst.with_suffix(".tag.png")
    w, h = edit.caption_png(spec["label"], img.height, tag, boxed=True)
    t = Image.open(tag)
    pad = round(img.height * 0.03)
    base = img.convert("RGBA")
    base.alpha_composite(t, (pad, img.height - pad - h))
    exif = Image.Exif()
    exif[0x010E] = spec["label"] + " (Nano Banana 2.1 via Higgsfield)"
    base.convert("RGB").save(dst, quality=93, exif=exif)
    tag.unlink()


def cmd_label(a, spec) -> None:
    d = stills_dir(a)
    out = d.parent / "labelled"
    out.mkdir(parents=True, exist_ok=True)
    gen = json.loads((d.parent / "generation.json").read_text()) if (d.parent / "generation.json").exists() else {}
    items = []
    for s in spec["shots"]:
        src = d / s["file"]
        if not src.exists():
            continue
        dst = out / (src.stem + ".jpg")
        label_png(spec, src, dst)
        items.append({"file": dst.name, "room": s["room"], "source": src.name, **gen.get(s["file"], {})})
    (out / "manifest.json").write_text(json.dumps(
        {"label": spec["label"], "note": spec["note"], "stills": items}, indent=2) + "\n")
    print(f"{len(items)} labelled copies in {out}")


def cmd_sheet(a, spec) -> None:
    from PIL import Image, ImageDraw
    d = stills_dir(a)
    have = [(s, d / s["file"]) for s in spec["shots"] if (d / s["file"]).exists()]
    if not have:
        sys.exit("no stills yet")
    tw, th = 480, 270
    cols = 2
    rows = (len(have) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw, rows * (th + 22)), (20, 20, 20))
    for i, (s, p) in enumerate(have):
        im = Image.open(p).convert("RGB").resize((tw, th))
        x, y = (i % cols) * tw, (i // cols) * (th + 22)
        sheet.paste(im, (x, y + 22))
        ImageDraw.Draw(sheet).text((x + 6, y + 5), f"{s['id']} {s['room']}", fill=(255, 255, 255))
    dst = d.parent / "sheet.jpg"
    sheet.save(dst, quality=90)
    print(dst)


def cmd_listing(a, spec) -> None:
    """Write the transitions.py listing json (camera-move prompts from the spec) next to the stills."""
    shots = []
    geo_path = HERE / "fixtures" / "demo-property-geo.json"
    geo = json.loads(geo_path.read_text()) if geo_path.exists() else {}
    for s in spec["shots"]:
        e = {"file": s["file"], "room": s["room"], "hero": bool(s.get("hero"))}
        for k in ("move", "prompt", "cut_before"):
            if s.get(k):
                e[k] = s[k]
        if str(s["id"]) in geo.get("geo", {}):
            e["geo"] = geo["geo"][str(s["id"])]
        shots.append(e)
    dst = stills_dir(a).parent / "listing.json"
    dst.write_text(json.dumps({"listing_id": spec["listing_id"], "address_line": "AI demo house (fictional)",
                               "label": spec["label"], "target_duration_s": 40, "links": geo.get("links", []),
                               "pair_checks": geo.get("pair_checks", {}), "shots": shots}, indent=2) + "\n")
    print(dst)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["plan", "run", "label", "sheet", "listing"])
    ap.add_argument("--out", default=str(HERE / "out" / "demo-property"))
    ap.add_argument("--res", default="1k", choices=["1k", "2k", "4k"])
    ap.add_argument("--max-credits", type=float, default=0)
    ap.add_argument("--go", action="store_true")
    ap.add_argument("--only", type=int, nargs="*")
    ap.add_argument("--show-prompts", action="store_true")
    a = ap.parse_args()
    spec = load()
    {"plan": cmd_plan, "run": cmd_run, "label": cmd_label, "sheet": cmd_sheet,
     "listing": cmd_listing}[a.cmd](a, spec)
    return 0


if __name__ == "__main__":
    sys.exit(main())
