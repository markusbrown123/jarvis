#!/usr/bin/env python3
"""4K masters -> the explorer's image slots (each under 500 KB). Free, local, PIL only.

    python3 export_web.py [--src out/aurelle-render/4k] [--dst .../explorer/aurelle/img]

hero.png -> hero.jpg (2880x1620); A/B/P-cutaway.png -> plates/<plan>.webp (2400x1500, keeps alpha so the page background shows);
<plan>-<room>.png -> rooms/<plan>-<room>.jpg (2400x1500); lobby.png -> amenities/lobby.jpg (not wired to a slot).
"""
import argparse, io, pathlib
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
ap = argparse.ArgumentParser()
ap.add_argument("--src", default=str(ROOT / "out/aurelle-render/4k"))
ap.add_argument("--dst", default=str(ROOT.parent / "sites/kit/public/explorer/aurelle/img"))
ap.add_argument("--max-kb", type=int, default=480)
a = ap.parse_args()
src, dst = pathlib.Path(a.src), pathlib.Path(a.dst)


def save(im, path, kind):
    path.parent.mkdir(parents=True, exist_ok=True)
    for q in range(90, 40, -4):
        buf = io.BytesIO()
        if kind == "jpg":
            im.convert("RGB").save(buf, "JPEG", quality=q, optimize=True, progressive=True, subsampling="4:2:0")
        else:
            im.save(buf, "WEBP", quality=q, method=6)
        if buf.tell() <= a.max_kb * 1024:
            break
    path.write_bytes(buf.getvalue())
    print(f"{path.relative_to(dst.parent.parent) if dst.parent.parent in path.parents else path}  {im.size[0]}x{im.size[1]}  q{q}  {buf.tell() // 1024} KB")


def fit(im, size):
    return im.resize(size, Image.LANCZOS)


for plan in "ABP":
    f = src / f"{plan}-cutaway.png"
    if f.exists():
        save(fit(Image.open(f).convert("RGBA"), (2400, 1500)), dst / "plates" / f"{plan}.webp", "webp")
    for p in sorted(src.glob(f"{plan}-*.png")):
        room = p.stem.split("-", 1)[1]
        if room != "cutaway":
            save(fit(Image.open(p).convert("RGB"), (2400, 1500)), dst / "rooms" / f"{plan}-{room}.jpg", "jpg")
if (src / "hero.png").exists():
    save(fit(Image.open(src / "hero.png").convert("RGB"), (2880, 1620)), dst / "hero.jpg", "jpg")
if (src / "lobby.png").exists():
    save(fit(Image.open(src / "lobby.png").convert("RGB"), (2400, 1500)), dst / "amenities" / "lobby.jpg", "jpg")
