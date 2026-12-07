#!/usr/bin/env python3
"""Stage 4 — edit. The per-shot clips become one walkthrough.

Trims each shot to its planned length (models hand back fixed 5s or 10s
clips, so this is where the clip gets back to its 30s plan), normalises
frame rate and pixel format, adds a room caption, and cuts a 16:9 master
and a 9:16 vertical.

    python3 edit.py --plan out/demo/shotplan.json \
        --shots out/demo/shots-kenburns --out out/demo/kenburns       # one clip per photo (draft)

    python3 edit.py --listing L.json --photos DIR \
        --clips out/L/transitions/kling_o3_flf --out out/L/cut [--draft]  # the product cut

    python3 edit.py --cutplan out/L/cut-v2/cutplan.json --out out/L/cut-v2  # audited windows + whip joins

The product cut stitches the start/end-frame transition clips from
transitions.py in listing order, hard cuts where the plan has no transition.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import subprocess
import sys
import tempfile

FPS = 30
ASPECTS = {"16x9": (1920, 1080), "9x16": (1080, 1920)}
FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
    "/usr/share/fonts/truetype/inter/InterDisplay-SemiBold.ttf",
    "/usr/share/fonts/truetype/inter/Inter-SemiBold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]


def font_file() -> str | None:
    for p in FONT_CANDIDATES:
        if pathlib.Path(p).exists():
            return p
    return None


def captions_available() -> bool:
    """Captions are PNGs drawn with Pillow and laid on with ffmpeg's `overlay`
    filter, so they need no drawtext/libfreetype/libass (this Mac's Homebrew
    ffmpeg has none of them). Needs a font file, Pillow and `overlay`."""
    if font_file() is None:
        return False
    try:
        import PIL  # noqa: F401
    except ImportError:
        return False
    out = subprocess.run(["ffmpeg", "-hide_banner", "-filters"],
                         capture_output=True, text=True).stdout
    return " overlay " in out


def caption_png(text: str, frame_h: int, dst: pathlib.Path,
                boxed: bool = False) -> tuple[int, int]:
    """White text with a soft drop shadow (or on a dark box) on a transparent
    PNG sized to the text; returns (width, height). Font is 4% of frame height."""
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
    size = max(12, round(frame_h * 0.040))
    font = ImageFont.truetype(font_file(), size)
    l, t, r, b = font.getbbox(text)
    m = max(8, size // 3)
    w, h = (r - l) + 2 * m, (b - t) + 2 * m
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    if boxed:
        ImageDraw.Draw(img).rectangle([0, 0, w, h], fill=(0, 0, 0, 140))
    else:
        sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(sh).text((m - l + 2, m - t + 2), text, font=font, fill=(0, 0, 0, 150))
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(1.5)))
    ImageDraw.Draw(img).text((m - l, m - t), text, font=font, fill=(255, 255, 255, 255))
    img.save(dst)
    return w, h


def label_png(text: str, w: int, h: int, dst: pathlib.Path) -> tuple[int, int]:
    """The always-on disclosure tag: white text on a dark box, sized to fit the
    frame (3% of height, shrunk until it is at most 90% of the width)."""
    from PIL import Image, ImageDraw, ImageFont
    size = max(12, round(h * 0.030))
    while True:
        font = ImageFont.truetype(font_file(), size)
        l, t, r, b = font.getbbox(text)
        m = max(8, size // 2)
        if (r - l) + 2 * m <= w * 0.90 or size <= 12:
            break
        size -= 1
    bw, bh = (r - l) + 2 * m, (b - t) + 2 * m
    img = Image.new("RGBA", (bw, bh), (0, 0, 0, 165))
    ImageDraw.Draw(img).text((m - l, m - t), text, font=font, fill=(255, 255, 255, 255))
    img.save(dst)
    return bw, bh


def label_pos(w: int, h: int) -> tuple[int, int]:
    """Top left; portrait drops lower so phone app bars don't cover it."""
    return round(w * 0.03), round(h * (0.09 if h > w else 0.04))


def caption_graph(base_chain: str, duration: float, w: int, h: int, caption_from: float,
                  caption_in: int | None = 1, label_in: int | None = None) -> str:
    """filter_complex joining input 0 (the picture), optionally input `caption_in`
    (the caption PNG, looped: fades in at caption_from, out over the last second,
    bottom left) and input `label_in` (the AI-disclosure PNG, on for the whole clip)."""
    pad = round(h * 0.055)
    margin = max(8, max(12, round(h * 0.040)) // 3)
    fade_in = 0.4
    fade_out = max(duration - 1.0, caption_from + fade_in + 0.1)
    g = f"[0:v]{base_chain}[v0];"
    last = "v0"
    if caption_in is not None:
        g += (f"[{caption_in}:v]format=rgba,fade=t=in:st={caption_from:.2f}:d={fade_in}:alpha=1,"
              f"fade=t=out:st={fade_out:.2f}:d=1:alpha=1[c];"
              f"[{last}][c]overlay=x={pad - margin}:y=H-{pad - margin}-h:shortest=1[v1];")
        last = "v1"
    if label_in is not None:
        lx, ly = label_pos(w, h)
        g += f"[{label_in}:v]format=rgba[lb];[{last}][lb]overlay=x={lx}:y={ly}:shortest=1[v2];"
        last = "v2"
    return g + f"[{last}]format=yuv420p"


def probe_duration(path: pathlib.Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True).stdout.strip()
    return float(out)


def video_chain(w: int, h: int, pan: tuple[float, float, float] | None = None) -> str:
    """Fit the picture to w x h. Centre crop by default; with pan=(x0, x1, seconds) the
    crop window instead slides from x0 to x1 (0 = left edge, 1 = right edge of the
    spare width) with a smoothstep ease, so a 9:16 cut gets a camera move of its own."""
    if pan is None:
        return ",".join([f"scale={w}:{h}:force_original_aspect_ratio=increase",
                         f"crop={w}:{h}", f"fps={FPS}", "format=yuv420p"])
    x0, x1, dur = pan
    p = f"(t/{max(dur, 0.1):.3f})"
    ease = f"({p}*{p}*(3-2*{p}))"
    return ",".join([f"scale={w}:{h}:force_original_aspect_ratio=increase",
                     f"crop={w}:{h}:x='(iw-{w})*({x0:.4f}+({x1 - x0:.4f})*{ease})':y=0",
                     f"fps={FPS}", "format=yuv420p"])


PAN_SPAN = 0.30          # how much of the spare width the portrait window slides over one clip
PAN_LIMITS = (0.05, 0.95)


def plan_pans(rows: list[dict]) -> list[tuple[float, float]]:
    """A 9:16 window path per row, in order. Each row is {"dir": -1|0|1 (preferred
    direction, 0 = no preference), "joined": bool (starts on the previous row's last
    frame, so the window must too)}. With no preference the window ping-pongs, so
    consecutive rooms do not all drift the same way; a move that would leave the
    frame turns round instead."""
    paths, cursor, last = [], 0.5, -1
    for r in rows:
        d = r.get("dir") or -last
        start = cursor if r.get("joined") else 0.5 - d * PAN_SPAN / 2
        end = start + d * PAN_SPAN
        if not PAN_LIMITS[0] <= end <= PAN_LIMITS[1]:
            d = -d
            start = cursor if r.get("joined") else 0.5 - d * PAN_SPAN / 2
            end = start + d * PAN_SPAN
        end = min(max(end, PAN_LIMITS[0]), PAN_LIMITS[1])
        paths.append((round(start, 4), round(end, 4)))
        cursor, last = end, d
    return paths


def encode(src_args: list[str], dst: pathlib.Path, duration: float, w: int, h: int,
           caption: str | None, caption_from: float = 0.0, label: str | None = None,
           pan: tuple[float, float] | None = None) -> None:
    """One shot to a captioned, normalised clip. src_args are the ffmpeg input
    options for input 0. `label` is the AI-disclosure tag, burned in for the
    whole clip (never skipped: if it can't be drawn, this raises). `pan` =
    (x0, x1): slide the crop window from x0 to x1 over the clip (see video_chain)."""
    chain = video_chain(w, h, (*pan, duration) if pan else None)
    base = ["ffmpeg", "-y", "-loglevel", "error", *src_args]
    tail = ["-an", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-r", str(FPS), str(dst)]
    use_caption = bool(caption and captions_available())
    if label and not captions_available():
        raise RuntimeError("label requested but overlays are unavailable (need Pillow, a font file, ffmpeg overlay)")
    if not (use_caption or label):
        subprocess.run([*base, "-vf", chain, *tail], check=True)
        return
    with tempfile.TemporaryDirectory() as td:
        inputs, nxt = [], 1
        caption_in = label_in = None
        if use_caption:
            png = pathlib.Path(td) / "caption.png"
            caption_png(caption, h, png)
            inputs += ["-loop", "1", "-framerate", str(FPS), "-t", f"{duration:.3f}", "-i", str(png)]
            caption_in, nxt = nxt, nxt + 1
        if label:
            lpng = pathlib.Path(td) / "label.png"
            label_png(label, w, h, lpng)
            inputs += ["-loop", "1", "-framerate", str(FPS), "-t", f"{duration:.3f}", "-i", str(lpng)]
            label_in = nxt
        graph = caption_graph(chain.removesuffix(",format=yuv420p"),
                              duration, w, h, caption_from, caption_in, label_in)
        subprocess.run([*base, *inputs, "-filter_complex", graph, *tail], check=True)


def normalise(src: pathlib.Path, dst: pathlib.Path, duration: float,
              w: int, h: int, caption: str | None, start: float = 0.0,
              caption_from: float = 0.0, label: str | None = None,
              pan: tuple[float, float] | None = None) -> None:
    """Take `duration` seconds from `start`, fit to w x h (centre crop, or a
    sliding window with `pan`), caption, re-encode."""
    encode(["-ss", f"{start:.3f}", "-i", str(src), "-t", f"{duration:.3f}"],
           dst, duration, w, h, caption, caption_from, label, pan)


def hold(still: pathlib.Path, dst: pathlib.Path, duration: float,
         w: int, h: int, caption: str | None, label: str | None = None,
         pan: tuple[float, float] | None = None) -> None:
    """A still photo held for `duration` seconds, for a photo no transition touches."""
    encode(["-loop", "1", "-framerate", str(FPS), "-t", f"{duration:.3f}", "-i", str(still)],
           dst, duration, w, h, caption, 0.0, label, pan)


def concat(parts: list[pathlib.Path], dst: pathlib.Path) -> None:
    listing = dst.parent / (dst.stem + "-concat.txt")
    listing.write_text("".join(f"file '{p.resolve()}'\n" for p in parts))
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
         "-i", str(listing), "-c", "copy", str(dst)], check=True)
    listing.unlink()


def thumbnail(src: pathlib.Path, dst: pathlib.Path, at: float = 1.0) -> None:
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{at}", "-i", str(src),
         "-frames:v", "1", "-q:v", "2", str(dst)], check=True)


def build(plan: dict, shotdir: pathlib.Path, outdir: pathlib.Path,
          captions: bool = True) -> dict:
    manifest_path = shotdir / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    by_index = {s["index"]: s for s in manifest.get("shots", [])}

    outdir.mkdir(parents=True, exist_ok=True)
    work = outdir / "work"
    work.mkdir(exist_ok=True)

    missing = []
    for shot in plan["shots"]:
        entry = by_index.get(shot["index"], {})
        src = entry.get("output") or (shotdir / f"shot-{shot['index']:02d}.mp4")
        if not src or not pathlib.Path(src).exists():
            missing.append(shot["index"])

    if missing:
        return {"ok": False,
                "reason": f"no clip for shot(s) {missing} in {shotdir}",
                "missing_shots": missing}

    results = {"ok": True, "shot_dir": str(shotdir), "outputs": {}}
    for name, (w, h) in ASPECTS.items():
        parts = []
        for shot in plan["shots"]:
            entry = by_index.get(shot["index"], {})
            src = pathlib.Path(entry.get("output")
                               or shotdir / f"shot-{shot['index']:02d}.mp4")
            have = probe_duration(src)
            want = min(shot["duration_s"], have)
            if have + 0.05 < shot["duration_s"]:
                print(f"    ! shot {shot['index']} is {have:.2f}s but the plan "
                      f"wants {shot['duration_s']:.2f}s — using {want:.2f}s")
            dst = work / f"{name}-{shot['index']:02d}.mp4"
            normalise(src, dst, want, w, h,
                      shot["room"].title() if captions else None)
            parts.append(dst)

        final = outdir / f"walkthrough-{name}.mp4"
        concat(parts, final)
        dur = probe_duration(final)
        results["outputs"][name] = {"path": str(final), "duration_s": round(dur, 2)}
        print(f"  {name}: {final} ({dur:.2f}s)")

    master = pathlib.Path(results["outputs"]["16x9"]["path"])
    thumb = outdir / "thumbnail.jpg"
    thumbnail(master, thumb)
    results["outputs"]["thumbnail"] = str(thumb)
    results["target_duration_s"] = plan["target_duration_s"]
    (outdir / "edit.json").write_text(json.dumps(results, indent=2) + "\n")
    return results


HOLD_S = 2.0        # a photo no transition touches is held this long
JOIN_TRIM_S = 0.1   # clip N ends on still N+1 and clip N+1 starts on it: drop the repeat


def sequence(shots: list[dict], ps: list[dict]) -> list[dict]:
    """The cut in order. A transition runs still i -> still i+1; where the plan
    has none (a "cut_before" shot) the previous clip just cuts to the next one,
    and a photo that no clip starts or ends on is held."""
    by_start = {p["index"] - 1: p for p in ps}
    parts = []
    for k in range(len(shots)):
        if k in by_start:
            parts.append({"kind": "clip", "p": by_start[k], "joined": (k - 1) in by_start})
        elif (k - 1) not in by_start:
            parts.append({"kind": "hold", "k": k})
    return parts


def yaw_dir(shots: list[dict], i: int) -> int:
    """Which way the camera turns from shot i to shot i+1 (clockwise yaw = right = +1),
    0 when the listing has no headings or the turn is under 10 degrees."""
    try:
        d = (shots[i + 1]["geo"]["yaw"] - shots[i]["geo"]["yaw"] + 180) % 360 - 180
    except (KeyError, IndexError, TypeError):
        return 0
    return 0 if abs(d) < 10 else (1 if d > 0 else -1)


def build_transitions(listing: dict, photos: pathlib.Path, clips: pathlib.Path,
                      outdir: pathlib.Path, draft_fill: bool = False,
                      captions: bool = True, provenance_rows: list[dict] | None = None,
                      no_holds: bool = False, label: str | None = None,
                      portrait_pan: bool = True) -> dict:
    """Stitch transition clips (clips/t-NN.mp4, from `transitions.py run`) in
    listing order into the 16:9 and 9:16 cuts, hard cuts where the plan has no
    transition. A missing clip stops the cut, unless draft_fill: then a free
    crossfade stands in and the files are named *-draft.mp4 so a preview can't
    pass for the finished cut. Every model clip must also pass qc.gate_transitions
    (real generated move by its pixels, paid job in the ledger); one that fails
    makes the whole cut a draft, so a crossfade or zoom is never a walkthrough.

    `label` (default: the listing's own "label", set for AI-made sample homes) is
    burned into every segment of both cuts, held stills included, so no frame of
    a sample leaves without it.

    The 9:16 cut is not a centre crop of the 16:9 one: its crop window slides
    across the frame as its own camera move (plan_pans), continuous across the
    joins where one clip ends on the still the next begins on. portrait_pan=False
    gives the old static centre crop."""
    import transitions
    label = label if label is not None else listing.get("label")
    if label and not captions_available():
        return {"ok": False, "reason": "listing needs the AI label burned in but overlays "
                "are unavailable (Pillow, a font file and ffmpeg overlay)"}
    shots = listing["shots"]
    ps = transitions.pairs(listing, photos)
    parts = sequence(shots, ps)
    if no_holds:
        parts = [p for p in parts if p["kind"] == "clip"]
    outdir.mkdir(parents=True, exist_ok=True)
    work = outdir / "work"
    work.mkdir(exist_ok=True)

    srcs: dict[int, tuple[pathlib.Path, str]] = {}
    for p in ps:
        real = clips / f"t-{p['index']:02d}.mp4"
        if real.exists():
            srcs[p["index"]] = (real, "model")
        elif draft_fill:
            fill = work / f"draft-t-{p['index']:02d}.mp4"
            if not fill.exists():
                transitions.crossfade(p, fill)
            srcs[p["index"]] = (fill, "draft")
    missing = [p["index"] for p in ps if p["index"] not in srcs]
    if missing:
        return {"ok": False, "missing_transitions": missing,
                "reason": f"no transition clip for {missing} in {clips}; "
                          "paid ones come from `transitions.py run --go`, or pass draft_fill for a free preview"}

    import qc
    gate = qc.gate_transitions([p for p in ps if srcs[p["index"]][1] == "model"], clips,
                               listing["listing_id"], rows=provenance_rows)
    for i, c in gate["clips"].items():
        if not c["pass"]:
            srcs[i] = (srcs[i][0], "draft")
    draft = any(kind == "draft" for _, kind in srcs.values())
    suffix = "-draft" if draft else ""
    use_captions = captions and captions_available()
    rows = []
    for part in parts:
        if part["kind"] == "clip":
            p = part["p"]
            src, kind = srcs[p["index"]]
            have = probe_duration(src)
            trim = JOIN_TRIM_S if part["joined"] else 0.0
            rows.append({"part": part, "label": f"{p['from']} -> {p['to']}", "source": kind,
                         "src": src, "start": trim, "dur": have - trim,
                         "caption": p["to"].title(), "caption_from": (have - trim) * 0.5})
        else:
            shot = shots[part["k"]]
            rows.append({"part": part, "label": f"{shot['room']} (held)", "source": "hold",
                         "src": photos / shot["file"], "start": 0.0, "dur": HOLD_S,
                         "caption": shot["room"].title(), "caption_from": 0.0})

    results = {"ok": True, "draft": draft, "walkthrough": not draft, "gate": gate,
               "captions": use_captions, "label": label or None, "outputs": {},
               "segments": [{"label": r["label"], "source": r["source"],
                             "duration_s": round(r["dur"], 2),
                             "index": r["part"]["p"]["index"] if r["part"]["kind"] == "clip" else None}
                            for r in rows]}
    pans = plan_pans([{"dir": yaw_dir(shots, r["part"]["p"]["index"] - 1) if r["part"]["kind"] == "clip" else 0,
                       "joined": r["part"]["kind"] == "clip" and r["part"]["joined"]} for r in rows])
    if portrait_pan:
        results["portrait"] = {"mode": "own-move", "span": PAN_SPAN,
                               "windows": [{"segment": r["label"], "from": a, "to": b}
                                           for r, (a, b) in zip(rows, pans)]}
    else:
        results["portrait"] = {"mode": "centre-crop"}
    for name, (w, h) in ASPECTS.items():
        files = []
        for n, r in enumerate(rows):
            dst = work / f"{name}-{n:02d}.mp4"
            cap = r["caption"] if use_captions else None
            pan = pans[n] if (portrait_pan and h > w) else None
            if r["source"] == "hold":
                hold(r["src"], dst, r["dur"], w, h, cap, label, pan)
            else:
                normalise(r["src"], dst, r["dur"], w, h, cap, start=r["start"],
                          caption_from=r["caption_from"], label=label, pan=pan)
            files.append(dst)
        final = outdir / f"walkthrough-{name}{suffix}.mp4"
        concat(files, final)
        results["outputs"][name] = {"path": str(final),
                                    "duration_s": round(probe_duration(final), 2)}
        print(f"  {name}: {final} ({results['outputs'][name]['duration_s']:.2f}s)")
    thumb = outdir / "thumbnail.jpg"
    thumbnail(pathlib.Path(results["outputs"]["16x9"]["path"]), thumb)
    results["outputs"]["thumbnail"] = str(thumb)
    (outdir / "edit.json").write_text(json.dumps(results, indent=2) + "\n")
    return results


MIN_SEGMENT_SCORE = 7.0   # the audit score a window needs before it may go in a shown cut


def build_cutplan(plan: dict, base: pathlib.Path, outdir: pathlib.Path,
                  min_score: float = MIN_SEGMENT_SCORE, label: str | None = None,
                  portrait_pan: bool = True) -> dict:
    """A cut made of audited windows of the bought clips, joined by motion-blur
    whips / speed-ramp match joins done here in ffmpeg (joins.py), never a
    dissolve. plan = {"listing_id", "label", "clips": dir, "segments": [{"clip":
    "t-03.mp4", "in": 0.0, "out": 4.9, "score": 8, "caption": "Living Room",
    "join_next": {"kind": "whip", "dir": "right"} | {"kind": "cut"} | null}]}.
    A segment scoring under `min_score` stops the build: a shorter cut beats a
    cut with a bad moment. The label is burned into every frame of every segment."""
    import joins
    label = label if label is not None else plan.get("label")
    if label and not captions_available():
        return {"ok": False, "reason": "needs the AI label burned in but overlays are unavailable"}
    segs = plan["segments"]
    bad = [f"segment {n + 1} ({s['clip']} {s['in']}-{s['out']}s) scores {s.get('score')} < {min_score}"
           for n, s in enumerate(segs) if (s.get("score") or 0) < min_score]
    if bad:
        return {"ok": False, "reason": "; ".join(bad)}
    clips = pathlib.Path(plan["clips"]) if pathlib.Path(plan["clips"]).is_absolute() else base / plan["clips"]
    for s in segs:
        if not (clips / s["clip"]).exists():
            return {"ok": False, "reason": f"no clip {clips / s['clip']}"}
    outdir.mkdir(parents=True, exist_ok=True)
    work = outdir / "work"
    work.mkdir(exist_ok=True)

    def effect(j):
        return None if not j or j.get("kind") == "cut" else j

    prepared = []
    for n, s in enumerate(segs):
        dst = work / f"seg-{n:02d}.mp4"
        head = effect(segs[n - 1].get("join_next")) if n else None
        tail = effect(s.get("join_next")) if n < len(segs) - 1 else None
        info = joins.render_segment(clips / s["clip"], s["in"], s["out"], dst, head=head, tail=tail)
        prepared.append((dst, info))
    use_captions = captions_available()
    results = {"ok": True, "walkthrough": True, "label": label or None, "min_score": min_score,
               "outputs": {}, "segments": [{**s, "frames": i["frames"]} for s, (_, i) in zip(segs, prepared)]}
    def whip_dir(j):
        return {"right": 1, "left": -1}.get((j or {}).get("dir"), 0) if (j or {}).get("kind") == "whip" else 0

    pans = plan_pans([{"dir": whip_dir(s.get("join_next")),
                       "joined": n > 0 and (segs[n - 1].get("join_next") or {}).get("kind") == "match"}
                      for n, s in enumerate(segs)])
    results["portrait"] = ({"mode": "own-move", "span": PAN_SPAN,
                            "windows": [{"segment": f"{s['clip']} {s['in']}-{s['out']}", "from": a, "to": b}
                                        for s, (a, b) in zip(segs, pans)]}
                           if portrait_pan else {"mode": "centre-crop"})
    for name, (w, h) in ASPECTS.items():
        files = []
        for n, ((src, info), s) in enumerate(zip(prepared, segs)):
            dur = info["frames"] / info["fps"]
            dst = work / f"{name}-{n:02d}.mp4"
            cap = s.get("caption") if use_captions else None
            normalise(src, dst, dur, w, h, cap, start=0.0, caption_from=min(0.3, dur / 3), label=label,
                      pan=pans[n] if (portrait_pan and h > w) else None)
            files.append(dst)
        final = outdir / f"walkthrough-{name}.mp4"
        concat(files, final)
        results["outputs"][name] = {"path": str(final), "duration_s": round(probe_duration(final), 2)}
        print(f"  {name}: {final} ({results['outputs'][name]['duration_s']:.2f}s)")
    thumb = outdir / "thumbnail.jpg"
    thumbnail(pathlib.Path(results["outputs"]["16x9"]["path"]), thumb)
    results["outputs"]["thumbnail"] = str(thumb)
    (outdir / "edit.json").write_text(json.dumps(results, indent=2) + "\n")
    return results


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--plan", default="out/demo/shotplan.json",
                    help="one-clip-per-photo cut (Ken Burns / single-image models)")
    ap.add_argument("--shots")
    ap.add_argument("--listing", help="transition cut: the listing json")
    ap.add_argument("--photos", help="transition cut: the photo folder")
    ap.add_argument("--clips", help="transition cut: folder of t-NN.mp4 from transitions.py run")
    ap.add_argument("--draft", action="store_true",
                    help="transition cut: stand in free crossfades for clips not made yet")
    ap.add_argument("--out", required=True)
    ap.add_argument("--no-captions", action="store_true")
    ap.add_argument("--label", help="transition cut: burn this disclosure text into every frame "
                    "(default: the listing json's \"label\", if it has one)")
    ap.add_argument("--cutplan", help="cut of audited clip windows joined by whips: the plan json "
                    "(see build_cutplan); needs --out")
    ap.add_argument("--portrait-centre", action="store_true",
                    help="9:16 as a static centre crop of the frame (the old behaviour) instead of its own sliding-window move")
    ap.add_argument("--min-score", type=float, default=MIN_SEGMENT_SCORE)
    ap.add_argument("--no-holds", action="store_true",
                    help="transition cut: leave out photos no clip touches instead of holding them as stills")
    args = ap.parse_args()

    if args.cutplan:
        res = build_cutplan(json.loads(pathlib.Path(args.cutplan).read_text()), pathlib.Path.cwd(),
                            pathlib.Path(args.out), min_score=args.min_score, label=args.label,
                            portrait_pan=not args.portrait_centre)
        if not res["ok"]:
            print(f"cut skipped: {res['reason']}", file=sys.stderr)
            return 1
        return 0
    if args.listing:
        if not (args.photos and args.clips):
            ap.error("--listing needs --photos and --clips")
        res = build_transitions(json.loads(pathlib.Path(args.listing).read_text()),
                                pathlib.Path(args.photos), pathlib.Path(args.clips),
                                pathlib.Path(args.out), draft_fill=args.draft,
                                captions=not args.no_captions, no_holds=args.no_holds,
                                label=args.label, portrait_pan=not args.portrait_centre)
    else:
        if not args.shots:
            ap.error("give --shots (one clip per photo) or --listing/--photos/--clips (transitions)")
        plan = json.loads(pathlib.Path(args.plan).read_text())
        res = build(plan, pathlib.Path(args.shots), pathlib.Path(args.out),
                    captions=not args.no_captions)
    if not res["ok"]:
        print(f"edit skipped: {res['reason']}", file=sys.stderr)
        return 1
    if args.listing and not res.get("walkthrough"):
        print("NOT A WALKTHROUGH (draft only): " + "; ".join(res.get("gate", {}).get("reasons", [])
              or ["transition clips missing, stood in by free crossfades"]), file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
