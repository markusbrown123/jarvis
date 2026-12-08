#!/usr/bin/env python3
"""Phone cut: a 9:16 tour composed for a phone screen, shot by shot (free, ffmpeg only).

Why: the 16:9 tour shrunk to a phone (or exported at 720p) goes soft and its burned-in text
gets tiny, and the old 9:16 tour slides a 32%-wide window across every shot, which cuts off
the house, the pool and the doorway the camera is heading for, then enlarges what is
left 1.78x. Here every shot picks its own framing:

  reframe  a 4:5 window (1.25x enlargement, not 1.78x) whose position is chosen per shot so the
           place the camera is moving toward stays in frame for the whole move; `focus` is the
           window centre as a share of the source width, a number or [start, end] (eased).
  wide     the whole landscape frame at the full phone width, for moves whose point is how two
           spaces connect (a sweep across a room), where a narrow crop would hide that.

Layout (1080x1920): a top band for the room caption and the AI label, the picture, and a bottom
band left empty for the player's controls. The bands show a blurred, darkened copy of the shot,
so nothing is drawn on the scene itself. Joins come from joins.py (whip or match, no dissolves).

    python3 phone.py --plan PLAN.json --out OUT.mp4

PLAN.json: {"label": "...", "shots": [{"src": "clip.mp4", "t_in": 0, "t_out": 2.6,
            "frame": "wide" | "reframe", "focus": 0.55 | [0.4, 0.6], "caption": "Living room",
            "head": {"kind": "whip", "dir": "right"} | null, "tail": ...}]}
"""
from __future__ import annotations

import argparse
import json
import pathlib
import subprocess
import tempfile

from PIL import Image, ImageDraw

import cinematic
import edit
import joins

W, H, FPS = 1080, 1920, 30
TOP = 330                    # caption band: below the status bar and notch (about 7% of the screen) plus the caption
WIN_H = 1350                 # 4:5 picture window for reframed shots
BOTTOM = H - TOP - WIN_H     # 240 px kept clear for the player's controls and progress bar


def ease_expr(a: float, b: float, d: float) -> str:
    """ffmpeg expression easing from a to b over d seconds (cosine), held after."""
    return f"({a}+({b}-{a})*(1-cos(PI*min(t/{d:.3f},1)))/2)"


def layer(dst: pathlib.Path, caption: str | None, label: str | None) -> pathlib.Path:
    """Transparent 1080x1920 layer: caption and label in the top band only."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if label:
        f = cinematic.font(26)
        l, t, r, b = d.textbbox((0, 0), label, font=f)
        x, y = 48, 150
        d.rounded_rectangle([x - 14, y - 10, x + r - l + 14, y + b - t + 10], radius=10, fill=(0, 0, 0, 140))
        d.text((x - l, y - t), label, font=f, fill=(255, 255, 255, 235))
    if caption:
        f = cinematic.font(58)
        d.text((48, TOP - 44), caption, font=f, fill=(255, 255, 255, 255), anchor="ls")  # baseline: no jump between rooms
    img.save(dst)
    return dst


def compose(seg: pathlib.Path, shot: dict, dur: float, lay: pathlib.Path, dst: pathlib.Path) -> None:
    sw, sh, _ = joins.probe(seg)
    bg = (f"[0:v]split[a][b];[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
          f"gblur=sigma=40,eq=brightness=-0.32:saturation=0.85[bg];")
    if shot["frame"] == "wide":
        ph = round(W * sh / sw / 2) * 2
        y = TOP + (WIN_H - ph) // 2
        fg = f"[b]scale={W}:{ph}:flags=lanczos,{cinematic.GRADE}[fg];"
    else:
        cw = round(sh * W / WIN_H / 2) * 2                    # 4:5 window at full source height
        f = shot.get("focus", 0.5)
        a, b = (f, f) if isinstance(f, (int, float)) else f
        lo, hi = cw / 2 / sw, 1 - cw / 2 / sw
        a, b = min(max(a, lo), hi), min(max(b, lo), hi)
        x = f"({ease_expr(a, b, dur)}*{sw}-{cw / 2})"
        fg = (f"[b]crop={cw}:{sh}:x='{x}':y=0,scale={W}:{WIN_H}:flags=lanczos,"
              f"unsharp=5:5:0.35,{cinematic.GRADE}[fg];")
        y = TOP
    graph = bg + fg + f"[bg][fg]overlay=0:{y}[v];[1:v]format=rgba[o];[v][o]overlay=0:0,format=yuv420p"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(seg), "-loop", "1", "-framerate", str(FPS),
                    "-t", f"{dur:.3f}", "-i", str(lay), "-filter_complex", graph, "-t", f"{dur:.3f}",
                    "-r", str(FPS), "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "14", str(dst)], check=True)


def build(plan: dict, out: pathlib.Path, work: pathlib.Path) -> pathlib.Path:
    parts = []
    for i, s in enumerate(plan["shots"]):
        seg = work / f"seg-{i:02d}.mp4"
        try:
            joins.render_segment(pathlib.Path(s["src"]), s["t_in"], s["t_out"], seg,
                                 head=s.get("head"), tail=s.get("tail"))
        except ValueError:
            joins.render_segment(pathlib.Path(s["src"]), s["t_in"], s["t_out"], seg)
        dur = edit.probe_duration(seg)
        lay = layer(work / f"lay-{i:02d}.png", s.get("caption"), plan.get("label"))
        p = work / f"part-{i:02d}.mp4"
        compose(seg, s, dur, lay, p)
        parts.append(p)
    joined = work / "joined.mp4"
    edit.concat(parts, joined)
    # Phone delivery: full 1080x1920, enough bitrate that motion does not turn to blocks, fast start.
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(joined), "-c:v", "libx264", "-profile:v", "high",
                    "-preset", "slow", "-crf", "18", "-maxrate", "12M", "-bufsize", "24M", "-pix_fmt", "yuv420p",
                    "-movflags", "+faststart", "-an", str(out)], check=True)
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--plan", required=True, type=pathlib.Path)
    ap.add_argument("--out", required=True, type=pathlib.Path)
    ap.add_argument("--work", type=pathlib.Path)
    a = ap.parse_args()
    plan = json.loads(a.plan.read_text())
    a.out.parent.mkdir(parents=True, exist_ok=True)
    if a.work:
        a.work.mkdir(parents=True, exist_ok=True)
        build(plan, a.out, a.work)
    else:
        with tempfile.TemporaryDirectory() as t:
            build(plan, a.out, pathlib.Path(t))
    print(a.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
