#!/usr/bin/env python3
"""Free frame-by-frame audit of bought transition clips (no paid calls).

For each clip t-NN.mp4 it grabs frames at a fixed rate with ffmpeg, computes
SSIM against the start still, the end still and the previous grabbed frame
(numpy only), and writes a contact sheet so a human can look at every moment.
The numbers locate WHERE a clip stops being one camera in one room: a long run
of falling SSIM to the start AND to the end, with the previous-frame SSIM
dipping, is the model inventing a path between two views that do not share
geometry.

    python3 audit_transitions.py --listing out/demo-property/stills/listing.json \
        --photos out/demo-property/stills --clips out/demo-property/transitions/kling_o3_flf \
        --out out/demo-property/audit [--fps 4]
"""
from __future__ import annotations

import argparse
import json
import pathlib
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw

W, H = 320, 180


def gray(img: Image.Image) -> np.ndarray:
    return np.asarray(img.convert("L").resize((W, H), Image.LANCZOS), dtype=np.float64)


def _box(a: np.ndarray, k: int) -> np.ndarray:
    c = np.cumsum(np.cumsum(np.pad(a, ((1, 0), (1, 0))), 0), 1)
    return (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k)


def ssim(a: np.ndarray, b: np.ndarray, k: int = 7) -> float:
    c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    ma, mb = _box(a, k), _box(b, k)
    va, vb = _box(a * a, k) - ma * ma, _box(b * b, k) - mb * mb
    cov = _box(a * b, k) - ma * mb
    s = ((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma * ma + mb * mb + c1) * (va + vb + c2))
    return float(s.mean())


def cover(img: Image.Image, w: int, h: int) -> Image.Image:
    s = max(w / img.width, h / img.height)
    img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    l, t = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((l, t, l + w, t + h))


def grab(clip: pathlib.Path, fps: float, dst: pathlib.Path) -> list[pathlib.Path]:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(clip), "-vf",
                    f"fps={fps},scale=640:-2", str(dst / "f-%03d.png")], check=True)
    return sorted(dst.glob("f-*.png"))


def audit_clip(clip: pathlib.Path, start: pathlib.Path, end: pathlib.Path,
               fps: float, sheet: pathlib.Path) -> dict:
    s_img, e_img = cover(Image.open(start).convert("RGB"), 640, 360), cover(Image.open(end).convert("RGB"), 640, 360)
    gs, ge = gray(s_img), gray(e_img)
    with tempfile.TemporaryDirectory() as td:
        frames = [cover(Image.open(p).convert("RGB"), 640, 360) for p in grab(clip, fps, pathlib.Path(td))]
    gf = [gray(f) for f in frames]
    rows = []
    for i, g in enumerate(gf):
        rows.append({"t": round(i / fps, 2), "to_start": round(ssim(g, gs), 3), "to_end": round(ssim(g, ge), 3),
                     "to_prev": round(ssim(g, gf[i - 1]), 3) if i else None})
    cols = 5
    tile_w, tile_h = 320, 180
    n = len(frames)
    sh = Image.new("RGB", (cols * tile_w, ((n + cols - 1) // cols) * (tile_h + 14)), (20, 20, 20))
    d = ImageDraw.Draw(sh)
    for i, f in enumerate(frames):
        x, y = (i % cols) * tile_w, (i // cols) * (tile_h + 14)
        sh.paste(f.resize((tile_w, tile_h)), (x, y + 14))
        r = rows[i]
        d.text((x + 3, y + 1), f"{r['t']:.2f}s  s{r['to_start']:.2f} e{r['to_end']:.2f}"
               + (f" p{r['to_prev']:.2f}" if r["to_prev"] is not None else ""), fill=(255, 255, 0))
    sh.save(sheet, quality=88)
    prev = [r["to_prev"] for r in rows if r["to_prev"] is not None]
    return {"frames": n, "rows": rows, "min_to_prev": min(prev) if prev else None,
            "closing_ssim": rows[-1]["to_end"], "opening_ssim": rows[0]["to_start"],
            "min_to_start_to_end_max": min(max(r["to_start"], r["to_end"]) for r in rows),
            "sheet": str(sheet)}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--listing", required=True)
    ap.add_argument("--photos", required=True)
    ap.add_argument("--clips", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--fps", type=float, default=5.0)
    ap.add_argument("--only")
    a = ap.parse_args()
    import transitions
    listing = json.loads(pathlib.Path(a.listing).read_text())
    ps = transitions.pairs(listing, pathlib.Path(a.photos))
    if a.only:
        keep = {int(x) for x in a.only.split(",")}
        ps = [p for p in ps if p["index"] in keep]
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    res = {}
    for p in ps:
        clip = pathlib.Path(a.clips) / f"t-{p['index']:02d}.mp4"
        if not clip.exists():
            continue
        r = audit_clip(clip, p["start"], p["end"], a.fps, out / f"t-{p['index']:02d}-sheet.jpg")
        r["pair"] = f"{p['from']} -> {p['to']}"
        res[p["index"]] = r
        print(f"t-{p['index']:02d} {r['pair']:<55} open {r['opening_ssim']:.2f} close {r['closing_ssim']:.2f} "
              f"min-prev {r['min_to_prev']:.2f} worst-anchor {r['min_to_start_to_end_max']:.2f}")
    (out / "audit.json").write_text(json.dumps(res, indent=1) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
