#!/usr/bin/env python3
"""Pack the PNGs in out/pilot/<slug>/stills/ into contact sheets for a quick look.

    python3 tools/contact_sheet.py <slug> [--per 8]   # -> out/pilot/<slug>/sheets/sheet_N.png
"""
import argparse
import pathlib

from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument("slug")
ap.add_argument("--per", type=int, default=8)
a = ap.parse_args()
d = ROOT / "out" / "pilot" / a.slug
files = sorted((d / "stills").glob("*.png"))
(d / "sheets").mkdir(exist_ok=True)
for old in (d / "sheets").glob("*.png"):
    old.unlink()
for n in range(0, len(files), a.per):
    sheet = Image.new("RGB", (1920, 540 * ((a.per + 1) // 2)), (40, 40, 40))
    for i, f in enumerate(files[n:n + a.per]):
        im = Image.open(f).resize((950, 534))
        sheet.paste(im, ((i % 2) * 960, (i // 2) * 540))
        ImageDraw.Draw(sheet).text(((i % 2) * 960 + 6, (i // 2) * 540 + 4), f.stem, fill=(255, 0, 255))
    out = d / "sheets" / f"sheet_{n // a.per}.png"
    sheet.save(out)
    print(out)
