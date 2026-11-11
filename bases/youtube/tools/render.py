#!/usr/bin/env python3
"""Visuals + edit stage: draw the cards and captions, cut them to the voice, mix a music bed, encode.

    python3 tools/render.py <slug>                       # full video -> out/pilot/<slug>/video.mp4
    python3 tools/render.py <slug> --stills              # also one PNG per card in out/pilot/<slug>/stills/
    python3 tools/render.py <slug> --range 60 90         # only seconds 60-90 (fast check), -> preview.mp4

Needs out/scripts/<slug>/shots.json (script_lint --emit) and out/pilot/<slug>/audio/timings.json
(voice.py). Everything on screen is type, numbers and diagrams drawn here: no clips or images from
anywhere else. The music is synthesised from sine waves by this script (no music model, no samples).
Also writes out/pilot/<slug>/timeline.json (real start of every shot, for chapters).
"""
from __future__ import annotations

import argparse
import json
import math
import pathlib
import re
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
LOOK = json.loads((ROOT / "brand" / "explainer_look.json").read_text())
W, H = LOOK["size"]
FPS = LOOK["fps"]
PAL = LOOK["palette"]
SR = 44100
GAP = 0.28           # silence between shots
BEAT_GAP = {"STEP": 0.15, "THE BREAK": 0.6, "PAYOFF": 0.4, "NEXT": 0.3}
SAFE = (130, 70, 1790, 790)   # content box; the caption band lives below it
CAP_Y = 835


def hexrgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def font(kind: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(LOOK["fonts"][kind], size)


def wrap(draw, text: str, fnt, maxw: int) -> list[str]:
    lines, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=fnt) <= maxw or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def fit(draw, text: str, kind: str, maxw: int, maxh: int, start: int, lo: int = 40, spacing: float = 1.12):
    for size in range(start, lo - 1, -4):
        f = font(kind, size)
        lines = wrap(draw, text, f, maxw)
        if len(lines) * size * spacing <= maxh and max(draw.textlength(l, font=f) for l in lines) <= maxw:
            return f, lines, size
    f = font(kind, lo)
    return f, wrap(draw, text, f, maxw), lo


def centered(draw, lines, fnt, size, cx, top, fill, spacing=1.12, stroke=0, stroke_fill=None):
    y = top
    for l in lines:
        w = draw.textlength(l, font=fnt)
        draw.text((cx - w / 2, y), l, font=fnt, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)
        y += size * spacing
    return y


# ---------------------------------------------------------------- cards

def parse_card(raw: str) -> dict:
    parts = [p.strip() for p in re.sub(r"\s*\|\s*$", "", raw).split(" | ")]
    at = None
    if parts and re.fullmatch(r"at=\d+", parts[-1]):
        at = int(parts.pop()[3:])
    return {"kind": parts[0], "args": parts[1:], "at": at}


SCHEMES = [  # (background, main text, accent) cycled so every cut looks different
    ("ink", "white", "yellow"), ("yellow", "ink", "hot"), ("blue", "white", "yellow"),
    ("hot", "white", "ink"), ("mint", "ink", "ink"), ("paper", "ink", "hot"),
]


def render_card(card: dict, n: int) -> Image.Image:
    kind, a = card["kind"], card["args"] + [""] * 3
    bg_n, fg_n, ac_n = SCHEMES[n % len(SCHEMES)]
    if kind == "quote":
        bg_n, fg_n, ac_n = "paper", "ink", "hot"
    if kind == "split":
        bg_n, fg_n, ac_n = "ink", "white", "yellow"
    bg, fg, ac = hexrgb(PAL[bg_n]), hexrgb(PAL[fg_n]), hexrgb(PAL[ac_n])
    img = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = SAFE
    cx = (x0 + x1) // 2
    muted = hexrgb(PAL["muted"]) if bg_n in ("ink",) else tuple(int(c * 0.55 + b * 0.45) for c, b in zip(fg, bg))

    if kind == "big":
        head, sub = a[0], a[1]
        f, lines, size = fit(d, head.upper(), "display", x1 - x0, 480 if sub else 640, 300, 70)
        total = len(lines) * size * 1.08 + (80 if sub else 0)
        top = y0 + (y1 - y0 - total) / 2
        end = centered(d, lines, f, size, cx, top, fg, 1.08)
        if sub:
            sf = font("sans_bold", 52)
            for l in wrap(d, sub, sf, x1 - x0)[:2]:
                w = d.textlength(l, font=sf)
                d.text((cx - w / 2, end + 24), l, font=sf, fill=ac if bg_n != "yellow" else hexrgb(PAL["ink"]))
                end += 62
    elif kind == "date":
        f = font("display", 520)
        w = d.textlength(a[0], font=f)
        d.text((cx - w / 2, y0 - 20), a[0], font=f, fill=fg)
        lf, lines, size = fit(d, a[1], "sans_bold", x1 - x0, 130, 60, 36)
        d.rectangle((cx - 120, y0 + 505, cx + 120, y0 + 517), fill=ac)
        centered(d, lines, lf, size, cx, y0 + 550, fg)
    elif kind == "stat":
        f, lines, size = fit(d, a[0], "display", x1 - x0, 420, 460, 120)
        end = centered(d, lines, f, size, cx, y0 + 30, ac if bg_n in ("ink", "blue") else fg, 1.0)
        lf, ll, ls = fit(d, a[1], "sans_bold", x1 - x0, 160, 64, 36)
        d.rectangle((cx - 120, end + 30, cx + 120, end + 42), fill=fg)
        centered(d, ll, lf, ls, cx, end + 70, fg)
    elif kind == "quote":
        text = a[0]
        d.rectangle((x0 - 50, y0 + 10, x0 - 36, y1 - 70), fill=ac)
        plain = text.replace("**", "")
        f, lines, size = fit(d, plain, "serif", x1 - x0 - 60, 560, 120, 40, 1.3)
        # highlighted words: rebuild per word, on the same wrapped layout
        marked = set()
        for m in re.finditer(r"\*\*(.+?)\*\*", text):
            marked.update(m.group(1).split())
        top = y0 + 20 + (560 - len(lines) * size * 1.3) / 2
        yy = top
        for l in lines:
            xx = x0 + 10
            for w in l.split():
                ww = d.textlength(w + " ", font=f)
                if w in marked:
                    d.rectangle((xx - 6, yy + size * 0.12, xx + ww - size * 0.1, yy + size * 1.12), fill=hexrgb(PAL["yellow"]))
                d.text((xx, yy), w, font=f, fill=fg)
                xx += ww
            yy += size * 1.3
        if a[1]:
            d.text((x0 + 10, y1 - 60), "— " + a[1], font=font("sans_bold", 40), fill=muted)
    elif kind == "timeline":
        items = [s.strip() for s in a[0].split(";")]
        act = 1
        for extra in a[1:]:
            m = re.fullmatch(r"active=(\d+)", extra)
            if m:
                act = int(m.group(1))
        n_it = len(items)
        ly = y0 + 330
        xs = [x0 + 140 + i * ((x1 - x0 - 280) / (n_it - 1)) for i in range(n_it)]
        d.rectangle((xs[0] - 60, ly - 5, xs[-1] + 60, ly + 5), fill=muted)
        for i, (it, x) in enumerate(zip(items, xs), 1):
            year, _, label = it.partition(" ")
            on = i == act
            r = 34 if on else 18
            d.ellipse((x - r, ly - r, x + r, ly + r), fill=ac if on else muted)
            yf = font("display", 150 if on else 96)
            w = d.textlength(year, font=yf)
            d.text((x - w / 2, ly - 270 if on else ly - 200), year, font=yf, fill=fg if on else muted)
            lf, lines, size = fit(d, label, "sans_bold", 440, 160, 48 if on else 38, 28)
            centered(d, lines, lf, size, x, ly + 70, fg if on else muted)
    elif kind == "split":
        halves = [h.partition(" : ") for h in a[:2]]
        colors = [hexrgb(PAL["hot"]), hexrgb(PAL["mint"])]
        pw = (x1 - x0 - 60) // 2
        for i, (head, _, body) in enumerate(halves):
            px = x0 + i * (pw + 60)
            top = y0 + 90
            d.rounded_rectangle((px, top, px + pw, y1 - 30), 28, fill=(28, 28, 40))
            d.rectangle((px, top, px + pw, top + 16), fill=colors[i])
            hf, hl, hs = fit(d, head.upper(), "display", pw - 80, 200, 140, 60)
            e = centered(d, hl, hf, hs, px + pw / 2, top + 50, colors[i], 1.0)
            bf, bl, bs = fit(d, body, "sans_bold", pw - 100, 330, 80, 34)
            centered(d, bl, bf, bs, px + pw / 2, e + 40, hexrgb(PAL["white"]))
    else:
        raise SystemExit(f"unknown CARD kind '{kind}'")
    return img


def chip(text: str, color: str) -> Image.Image:
    f = font("sans_bold", 38)
    tmp = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    w = int(tmp.textlength(text, font=f)) + 56
    im = Image.new("RGBA", (w, 74), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle((0, 0, w - 1, 73), 37, fill=hexrgb(PAL[color]) + (240,),
                                         outline=hexrgb(PAL["white"]) + (255,) if color == "ink" else None, width=3)
    ImageDraw.Draw(im).text((28, 14), text, font=f, fill=hexrgb(PAL["ink"]) if color in ("yellow", "mint") else hexrgb(PAL["white"]))
    return im


# ---------------------------------------------------------------- captions

def chunks(words: list[dict]) -> list[list[int]]:
    out, cur = [], []
    for i, w in enumerate(words):
        cur.append(i)
        text = " ".join(words[j]["w"] for j in cur)
        if len(cur) >= 3 or len(text) > 26 or re.search(r"[.,;:?!]\W*$", w["w"]):
            out.append(cur)
            cur = []
    if cur:
        out.append(cur)
    return out


def caption_strip(words: list[str], active: int) -> Image.Image:
    f = font("display", 96)
    d0 = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    texts = [w.upper().strip("“”\"") for w in words]
    space = d0.textlength(" ", font=f) * 1.1
    widths = [d0.textlength(t, font=f) for t in texts]
    total = sum(widths) + space * (len(texts) - 1)
    im = Image.new("RGBA", (W, 230), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    x = (W - total) / 2
    for i, (t, w) in enumerate(zip(texts, widths)):
        col = hexrgb(PAL["yellow"]) if i == active else hexrgb(PAL["white"])
        d.text((x, 40), t, font=f, fill=col, stroke_width=10, stroke_fill=hexrgb(PAL["black"]))
        x += w + space
    return im


# ---------------------------------------------------------------- audio

def decode(path: pathlib.Path) -> np.ndarray:
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "pipe:1"],
                       capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32)


def music(seconds: float) -> np.ndarray:
    """A quiet synthesised bed: slow pad over a four-chord loop, soft bass pulse. Original, no samples."""
    bpm = 88
    beat = 60 / bpm
    bar = beat * 4
    chords = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55]), (55, [55, 59, 62])]  # Am F C G
    n = int(seconds * SR) + SR
    out = np.zeros(n, dtype=np.float32)
    t_bar = np.arange(int(bar * SR)) / SR
    hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)
    env = np.minimum(1, t_bar / 0.6) * np.minimum(1, (bar - t_bar) / 0.6)
    pos, k = 0, 0
    while pos < n:
        root, notes = chords[k % 4]
        seg = np.zeros(len(t_bar), dtype=np.float32)
        for m in notes:
            for det in (-0.3, 0.3):
                seg += np.sin(2 * np.pi * hz(m + 12) * (1 + det / 100) * t_bar) * 0.12
        seg *= env * (0.75 + 0.25 * np.sin(2 * np.pi * 0.25 * (t_bar + k * bar)))
        for b in range(4):
            i0 = int(b * beat * SR)
            tb = np.arange(int(beat * SR)) / SR
            if b in (0, 2):
                seg[i0:i0 + len(tb)] += (np.sin(2 * np.pi * hz(root - 12) * tb) * np.exp(-tb * 4.5) * 0.45)[:len(seg) - i0]
        end = min(n, pos + len(seg))
        out[pos:end] += seg[:end - pos]
        pos += len(seg)
        k += 1
    fade = int(2.5 * SR)
    out[:fade] *= np.linspace(0, 1, fade)
    cut = int(seconds * SR)
    out[cut - fade:cut] *= np.linspace(1, 0, fade)
    out[cut:] = 0
    return out[:cut]


def tick(length=0.09) -> np.ndarray:
    t = np.arange(int(length * SR)) / SR
    rng = np.random.default_rng(7)
    return (np.sin(2 * np.pi * 1800 * t) * 0.5 + rng.standard_normal(len(t)) * 0.25) * np.exp(-t * 55)


# ---------------------------------------------------------------- main

def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("slug")
    ap.add_argument("--stills", action="store_true")
    ap.add_argument("--range", nargs=2, type=float, metavar=("FROM", "TO"))
    ap.add_argument("--no-music", action="store_true")
    a = ap.parse_args()

    sdir = ROOT / "out" / "scripts" / a.slug
    pdir = ROOT / "out" / "pilot" / a.slug
    shots = json.loads((sdir / "shots.json").read_text())["shots"]
    tim = {t["id"]: t for t in json.loads((pdir / "audio" / "timings.json").read_text())["shots"]}

    # ---- timeline
    t = 0.0
    seq, prev_beat = [], None
    for s in shots:
        if prev_beat and s["beat"] != prev_beat:
            t += BEAT_GAP.get(s["beat"], 0)
        tm = tim.get(s["id"])
        voice_at = t + 0.12
        length = (tm["length"] if tm else 0) + 0.12 + GAP
        length = max(length, s.get("dur", 0))
        seq.append({"shot": s, "tm": tm, "start": t, "voice_at": voice_at, "end": t + length})
        t += length
        prev_beat = s["beat"]
    total = t + 1.2
    print(f"timeline {total:.1f} s, {len(seq)} shots")

    # ---- cards and captions per shot
    segs = []   # card segments: (start, end, base image, step-chip)
    ticks = []
    card_n = 0
    cap_events = []  # (start, end, words, active)
    chips = {}
    for e in seq:
        s, tm = e["shot"], e["tm"]
        raw = [parse_card(c) for c in s["cards"]] or [{"kind": "big", "args": [s["on_screen"] or s["beat"]], "at": None}]
        nw = len(tm["words"]) if tm else 0
        for i, c in enumerate(raw):
            if c["at"] is None:
                c["at"] = round(i * nw / len(raw)) if nw else 0
        raw[0]["at"] = 0
        starts = []
        for c in raw:
            idx = min(c["at"], max(nw - 1, 0))
            starts.append(e["start"] if c["at"] == 0 or not nw else e["voice_at"] + tm["words"][idx]["start"])
        for i, c in enumerate(raw):
            cs = starts[i]
            ce = starts[i + 1] if i + 1 < len(raw) else e["end"]
            segs.append({"start": cs, "end": ce, "img": render_card(c, card_n), "beat": s["beat"], "lt": s["lower_third"],
                         "title": s["beat_title"]})
            ticks.append(cs)
            card_n += 1
        if tm:
            words = tm["words"]
            for ch in chunks(words):
                for j, wi in enumerate(ch):
                    ws = e["voice_at"] + words[wi]["start"]
                    we = e["voice_at"] + (words[ch[j + 1]]["start"] if j + 1 < len(ch) else words[wi]["end"] + 0.05)
                    if j + 1 == len(ch):
                        we = e["voice_at"] + words[wi]["end"] + 0.12
                    cap_events.append((ws, we, [words[k]["w"] for k in ch], j))
    for s in segs:
        key = s["title"]
        if s["beat"] == "STEP":
            num = re.search(r"\d+", key.split(":")[0]).group()
            chips[key] = chips.get(key) or chip(f"STEP {num}  ·  {s['lt']['name']}", "yellow")
        elif s["beat"] == "THE BREAK":
            chips[key] = chips.get(key) or chip("THE BREAK  ·  what the story misses", "ink")
        elif s["beat"] == "PAYOFF":
            chips[key] = chips.get(key) or chip("THE RESULT", "mint")

    if a.stills:
        sd = pdir / "stills"
        sd.mkdir(parents=True, exist_ok=True)
        for old in sd.glob("*.png"):
            old.unlink()
        for i, s in enumerate(segs):
            im = s["img"].copy()
            c = chips.get(s["title"])
            if c:
                im.paste(c, (50, 40), c)
            mid = (s["start"] + s["end"]) / 2
            for cs, ce, ws, act in cap_events:
                if cs <= mid < ce:
                    st = caption_strip(ws, act)
                    im.paste(st, (0, CAP_Y), st)
                    break
            im.save(sd / f"{i:03d}_{s['start']:06.1f}.png")
        print(f"{len(segs)} stills -> {sd}")

    # ---- audio
    n = int(total * SR)
    voice = np.zeros(n, dtype=np.float32)
    for e in seq:
        if e["tm"]:
            clip = decode(ROOT / e["tm"]["file"])
            i0 = int(e["voice_at"] * SR)
            voice[i0:i0 + len(clip)] += clip[:n - i0]
    mix = voice.copy()
    if not a.no_music:
        mix += music(total) * 0.06
    tk = tick()
    for ts in ticks[1:]:
        i0 = int(ts * SR)
        mix[i0:i0 + len(tk)] += tk[:max(0, n - i0)] * 0.05
    peak = float(np.max(np.abs(mix))) or 1.0
    mix = mix / peak * 0.9
    wav = pdir / "mix.wav"
    pdir.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0", str(wav)],
                   input=mix.astype(np.float32).tobytes(), check=True)

    (pdir / "timeline.json").write_text(json.dumps({
        "total_s": round(total, 2),
        "shots": [{"id": e["shot"]["id"], "beat": e["shot"]["beat"], "title": e["shot"]["beat_title"],
                   "start": round(e["start"], 2), "end": round(e["end"], 2)} for e in seq]}, indent=1))

    # ---- frames
    f0, f1 = (a.range[0], a.range[1]) if a.range else (0.0, total)
    out_name = "preview.mp4" if a.range else "video.mp4"
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "pipe:0",
           "-ss", f"{f0:.3f}", "-t", f"{f1 - f0:.3f}", "-i", str(wav),
           "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-shortest", str(pdir / out_name)]
    pr = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    nf = int((f1 - f0) * FPS)
    si, ci = 0, 0
    cap_cache: dict = {}
    for fi in range(nf):
        tt = f0 + fi / FPS
        while si + 1 < len(segs) and segs[si + 1]["start"] <= tt:
            si += 1
        sg = segs[si]
        span = max(sg["end"] - sg["start"], 0.1)
        local = tt - sg["start"]
        s_ = 1.0 + 0.05 * min(local / span, 1.0) + 0.06 * max(0.0, 1 - local / 0.14) ** 2
        cw, ch_ = W / s_, H / s_
        bx, by = (W - cw) / 2, (H - ch_) / 2
        fr = sg["img"].resize((W, H), Image.BILINEAR, box=(bx, by, bx + cw, by + ch_))
        c = chips.get(sg["title"])
        if c:
            fr.paste(c, (50, 40), c)
        while ci < len(cap_events) and cap_events[ci][1] <= tt:
            ci += 1
        if ci < len(cap_events) and cap_events[ci][0] <= tt:
            cs, ce, ws, act = cap_events[ci]
            key = (ci)
            if key not in cap_cache:
                cap_cache.clear()
                cap_cache[key] = caption_strip(ws, act)
            st = cap_cache[key]
            fr.paste(st, (0, CAP_Y), st)
        pr.stdin.write(fr.tobytes())
        if fi % (FPS * 20) == 0:
            print(f"  {tt:6.1f} s / {f1:.1f} s", flush=True)
    pr.stdin.close()
    pr.wait()
    print("wrote", pdir / out_name)
    return pr.returncode


if __name__ == "__main__":
    sys.exit(main())
