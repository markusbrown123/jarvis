#!/usr/bin/env python3
"""Thumbnail stage: draw the options listed in scripts/<slug>/thumbnails.json (1280x720 JPEG, under 2 MB).

    python3 tools/thumbnail.py <slug>        # -> out/pilot/<slug>/thumbnails/thumb_<id>.jpg
Layouts: bignum (a number and a headline), quote (a highlighted quotation), versus (two dated meanings).
Type only, same look as render.py; no channel name yet.
"""
import json
import pathlib
import re
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import render as R  # noqa: E402

TW, TH = 1280, 720
ROOT = R.ROOT


def draw_thumb(o: dict) -> Image.Image:
    pal = R.PAL
    bg = R.hexrgb(pal[o.get("scheme", "ink")])
    fg = R.hexrgb(pal["ink"]) if o.get("scheme") in ("yellow", "mint", "paper") else R.hexrgb(pal["white"])
    im = Image.new("RGB", (TW, TH), bg)
    d = ImageDraw.Draw(im)
    hot = R.hexrgb(pal["hot"])
    yel = R.hexrgb(pal["yellow"])
    if o["layout"] == "bignum":
        f = R.font("display", 430)
        w = d.textlength(o["number"], font=f)
        d.text(((TW - w) / 2, -85), o["number"], font=f, fill=fg)
        hf, lines, size = R.fit(d, o["headline"], "display", TW - 120, 170, 120, 50)
        R.centered(d, lines, hf, size, TW / 2, 425, fg, 1.0)
        tf = R.font("sans_bold", 54)
        tw = d.textlength(o["tag"], font=tf)
        d.rounded_rectangle(((TW - tw) / 2 - 28, 580, (TW + tw) / 2 + 28, 660), 14, fill=hot)
        d.text(((TW - tw) / 2, 590), o["tag"], font=tf, fill=R.hexrgb(pal["white"]))
    elif o["layout"] == "quote":
        text = o["quote"]
        marked = set()
        for m in re.finditer(r"\*\*(.+?)\*\*", text):
            marked.update(m.group(1).split())
        f, lines, size = R.fit(d, text.replace("**", ""), "serif", TW - 160, 330, 78, 40, 1.25)
        y = 70
        for l in lines:
            x = 80
            for w in l.split():
                ww = d.textlength(w + " ", font=f)
                if w.strip(",.?") in {m.strip(",.?") for m in marked}:
                    d.rectangle((x - 6, y + size * 0.12, x + ww - size * 0.1, y + size * 1.1), fill=yel)
                    d.text((x, y), w, font=f, fill=R.hexrgb(pal["ink"]))
                else:
                    d.text((x, y), w, font=f, fill=R.hexrgb(pal["white"]))
                x += ww
            y += size * 1.25
        hf, hl, hs = R.fit(d, o["headline"], "display", TW - 120, 170, 170, 60)
        R.centered(d, hl, hf, hs, TW / 2, 430, yel, 1.0)
        tf = R.font("sans_bold", 44)
        d.text((80, 640), o["tag"], font=tf, fill=R.hexrgb(pal["muted"]))
    elif o["layout"] == "versus":
        pw = 560
        for i, (year, label) in enumerate((o["left"], o["right"])):
            px = 40 + i * (pw + 80)
            col = (hot, R.hexrgb(pal["mint"]))[i]
            d.rounded_rectangle((px, 40, px + pw, 470), 24, fill=(28, 28, 40))
            d.rectangle((px, 40, px + pw, 58), fill=col)
            yf = R.font("display", 230)
            w = d.textlength(year, font=yf)
            d.text((px + (pw - w) / 2, 60), year, font=yf, fill=col)
            lf, ll, ls = R.fit(d, label, "display", pw - 60, 120, 80, 40)
            R.centered(d, ll, lf, ls, px + pw / 2, 350, R.hexrgb(pal["white"]), 1.0)
        hf, hl, hs = R.fit(d, o["headline"], "display", TW - 120, 190, 190, 60)
        R.centered(d, hl, hf, hs, TW / 2, 500, yel, 1.0)
    else:
        raise SystemExit(f"unknown layout {o['layout']}")
    return im


def main() -> int:
    slug = sys.argv[1]
    spec = json.loads((ROOT / "scripts" / slug / "thumbnails.json").read_text())
    out = ROOT / "out" / "pilot" / slug / "thumbnails"
    out.mkdir(parents=True, exist_ok=True)
    for o in spec["options"]:
        p = out / f"thumb_{o['id']}.jpg"
        draw_thumb(o).save(p, quality=92)
        print(f"{p.name}  {p.stat().st_size // 1024} KB" + ("  (recommended)" if o["id"] == spec.get("recommended") else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
