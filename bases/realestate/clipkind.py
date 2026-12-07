#!/usr/bin/env python3
"""What kind of motion is a clip? Measured from its frames, never from its file name.

A real start/end-frame camera move shows new content and parallax between its
first and last frame. The two things Markus rejected look different in pixels:

  dissolve  frames are an alpha blend of start still and end still
            (a crossfade, or a model that cheats with a mid-clip dissolve)
  zoom      every frame is the first frame scaled/panned (Ken Burns, push-in)

    python3 clipkind.py CLIP START.jpg END.jpg
"""
from __future__ import annotations

import pathlib
import subprocess
import sys

import numpy as np
from PIL import Image

W, H = 192, 128
SCALES = np.arange(1.0, 2.01, 0.05)


def clip_size(path: pathlib.Path) -> tuple[int, int]:
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True).stdout.strip().split(",")
    return int(out[0]), int(out[1])


def frames(path: pathlib.Path) -> np.ndarray:
    """All frames at W x H, float 0-1, shape (n, H, W, 3)."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vf", f"scale={W}:{H}:flags=area",
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
    n = len(raw) // (W * H * 3)
    return np.frombuffer(raw[:n * W * H * 3], np.uint8).reshape(n, H, W, 3).astype(np.float32) / 255


def photo(path: pathlib.Path, aspect: float) -> np.ndarray:
    """The still, centre-cropped to the clip's aspect, then squeezed to W x H like the frames."""
    im = Image.open(path).convert("RGB")
    w, h = im.size
    if w / h > aspect:
        nw = int(h * aspect)
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w / aspect)
        im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    return np.asarray(im.resize((W, H), Image.BILINEAR), np.float32) / 255


def rmse(a, b) -> float:
    return float(np.sqrt(np.mean((a - b) ** 2)))


def dissolve_fit(f, a, b) -> tuple[float, float, float]:
    """(blend residual, best single-still residual, alpha) for one frame."""
    d = a - b
    den = float(np.sum(d * d)) or 1e-9
    alpha = float(np.clip(np.sum((f - b) * d) / den, 0, 1))
    return rmse(f, alpha * a + (1 - alpha) * b), min(rmse(f, a), rmse(f, b)), alpha


def gray(x) -> np.ndarray:
    return x.mean(axis=2)


def zoom_fit(first: np.ndarray, target: np.ndarray) -> tuple[float, float]:
    """Best normalised correlation between `target` and a scaled-up, panned crop of
    `first` (scale 1-2x, 3x3 pan positions). Returns (ncc, scale)."""
    g0 = gray(first)
    t = gray(target)
    t = (t - t.mean()) / (t.std() or 1e-6)
    best = (-1.0, 1.0)
    for s in SCALES:
        cw, ch = int(round(W / s)), int(round(H / s))
        for oy in (0, 0.5, 1):
            for ox in (0, 0.5, 1):
                x0, y0 = int((W - cw) * ox), int((H - ch) * oy)
                crop = Image.fromarray(g0[y0:y0 + ch, x0:x0 + cw]).resize((W, H), Image.BILINEAR)
                c = np.asarray(crop, np.float32)
                c = (c - c.mean()) / (c.std() or 1e-6)
                ncc = float(np.mean(c * t))
                if ncc > best[0]:
                    best = (ncc, float(s))
    return best


def classify(clip: pathlib.Path, start: pathlib.Path, end: pathlib.Path) -> dict:
    fr = frames(clip)
    if len(fr) < 12:
        return {"kind": "unreadable", "frames": len(fr)}
    cw, ch = clip_size(clip)
    a, b = photo(start, cw / ch), photo(end, cw / ch)

    blend_ok, alphas = [], []
    for f in fr:
        res, single, alpha = dissolve_fit(f, a, b)
        mid = 0.1 < alpha < 0.9
        blend_ok.append(bool(mid and res < 0.05 and res < 0.5 * single))
        alphas.append(alpha)
    dissolve_frac = float(np.mean(blend_ok))

    idx = np.linspace(0, len(fr) - 1, 9).astype(int)[1:]
    zooms = [zoom_fit(fr[0], fr[i]) for i in idx]
    explained = [n >= 0.90 for n, _ in zooms]
    zoom_frac = float(np.mean(explained))
    zoom_end_ncc, zoom_end_scale = zooms[-1]

    kind = "move"
    if dissolve_frac >= 0.25:
        kind = "crossfade"
    elif zoom_frac >= 0.75:
        kind = "zoom"
    elif dissolve_frac >= 0.08:
        kind = "move+dissolve"
    return {"kind": kind, "dissolve_frac": round(dissolve_frac, 3), "zoom_frac": round(zoom_frac, 3),
            "zoom_end_ncc": round(zoom_end_ncc, 3), "zoom_end_scale": round(zoom_end_scale, 2),
            "frames": len(fr)}


if __name__ == "__main__":
    import json
    print(json.dumps(classify(*map(pathlib.Path, sys.argv[1:4])), indent=1))
