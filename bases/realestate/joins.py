#!/usr/bin/env python3
"""Seamless joins between two clips, done in the edit and free (no model, no dissolve).

Real editors hide a hard cut between two views with the camera's own motion:
the last frames of clip A speed up and smear along the direction of travel,
the cut lands on the peak of the smear, and clip B opens on the same smear and
settles. Nothing is blended, nothing morphs: every frame is one real frame of
one clip, only blurred along the motion.

  whip   directional motion blur + the picture sliding in the swing direction
         + a speed ramp (source frames are skipped, never averaged: averaging
         frames with big parallax shows ghost copies, which read as a dissolve).
         Use between two views that do not share geometry.
  match  speed ramp + radial zoom blur (forward travel smears outward from the
         centre), no slide. Use when both clips are already travelling the same
         way (forward into forward) and show the same direction of view.

`dir` is the way the CAMERA swings: "right" makes the picture slide left in A and
arrive from the right in B. Also left, up, down.

    render_segment(src, t_in, t_out, dst, head={"kind": "whip", "dir": "right"},
                   tail=None)
"""
from __future__ import annotations

import pathlib
import subprocess
from collections import deque

import numpy as np

RAMP_FRAMES = 6          # output frames the effect lasts at each side of a join (0.25 s at 24 fps)
WINDOW_FRAMES = 12       # source frames a ramp consumes (it speeds up to about 2-3x)
MAX_BLUR = 0.20          # peak blur length as a share of the frame side
MAX_SHIFT = 0.28         # peak slide as a share of the frame side
KINDS = ("whip", "match")
DIRS = ("left", "right", "up", "down")


def probe(path: pathlib.Path) -> tuple[int, int, float]:
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height,r_frame_rate", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True).stdout.strip().split(",")
    n, d = out[2].split("/")
    return int(out[0]), int(out[1]), int(n) / int(d)


def check(effect: dict | None) -> dict | None:
    if effect is None:
        return None
    if effect.get("kind") not in KINDS:
        raise ValueError(f"join kind must be one of {KINDS}, got {effect.get('kind')!r} "
                         "(no dissolves, no crossfades)")
    if effect["kind"] == "whip" and effect.get("dir") not in DIRS:
        raise ValueError(f"whip needs dir in {DIRS}")
    return effect


def read_frames(src: pathlib.Path, t_in: float, dur: float, w: int, h: int):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{t_in:.3f}", "-i", str(src), "-t", f"{dur:.3f}",
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    n = w * h * 3
    while True:
        b = p.stdout.read(n)
        if len(b) < n:
            break
        yield np.frombuffer(b, np.uint8).reshape(h, w, 3)
    p.stdout.close()
    p.wait()


def _spans(m: int, window: int, decel: bool) -> list[tuple[int, int]]:
    """Split `window` source frames into m consecutive spans. Exit: spans grow
    (the clip speeds up); entry: they shrink (it settles)."""
    u = (np.arange(m) + 1) / m
    wts = 1 + 2 * (1 - u if decel else u)
    edges = np.concatenate([[0], np.cumsum(wts / wts.sum() * window)])
    out = []
    for j in range(m):
        a, b = int(round(edges[j])), int(round(edges[j + 1]))
        out.append((a, max(b, a + 1)))
    return out


def _blur_axis(img: np.ndarray, length: int, axis: int) -> np.ndarray:
    if length < 2:
        return img
    pad = [(0, 0)] * 3
    pad[axis] = (length // 2, length - length // 2 - 1)
    a = np.pad(img.astype(np.float32), pad, mode="edge")
    c = np.cumsum(a, axis=axis, dtype=np.float64)
    zero = np.zeros_like(np.take(c, [0], axis=axis))
    c = np.concatenate([zero, c], axis=axis)
    hi = np.take(c, range(length, c.shape[axis]), axis=axis)
    lo = np.take(c, range(0, c.shape[axis] - length), axis=axis)
    return ((hi - lo) / length).astype(np.float32)


def _slide(img: np.ndarray, px: int, axis: int) -> np.ndarray:
    """out[x] = in[x + px], edge-clamped (no wrap, no black bars)."""
    if px == 0:
        return img
    n = img.shape[axis]
    idx = np.clip(np.arange(n) + px, 0, n - 1)
    return np.take(img, idx, axis=axis)


def whip_frame(img: np.ndarray, strength: float, direction: str, slide: float | None = None) -> np.ndarray:
    """strength 0..1 (1 = peak). Content moves toward `direction` reversed:
    camera swings right -> picture slides left, so we sample at x + shift."""
    axis = 1 if direction in ("left", "right") else 0
    side = img.shape[axis]
    sign = 1 if direction in ("right", "down") else -1
    e = strength ** 2
    out = img.astype(np.float32)
    out = _slide(out, int(sign * (e if slide is None else slide) * MAX_SHIFT * side), axis)
    out = _blur_axis(out, int(1 + e * MAX_BLUR * side), axis)
    out = out * (1 + 0.10 * e)
    return np.clip(out, 0, 255).astype(np.uint8)


def radial_frame(img: np.ndarray, strength: float, samples: int = 9) -> np.ndarray:
    """Forward-travel motion blur: the mean of progressively zoomed copies about the centre."""
    from PIL import Image
    h, w = img.shape[:2]
    e = strength ** 2
    im = Image.fromarray(img)
    acc = np.zeros(img.shape, np.float32)
    for k in range(samples):
        z = 1 + e * 0.14 * k / (samples - 1)
        zw, zh = round(w * z), round(h * z)
        big = np.asarray(im.resize((zw, zh), Image.BILINEAR))
        l, t = (zw - w) // 2, (zh - h) // 2
        acc += big[t:t + h, l:l + w]
    return np.clip(acc / samples * (1 + 0.06 * e), 0, 255).astype(np.uint8)


def _tail_frames(buf: list[np.ndarray], effect: dict, m: int) -> list[np.ndarray]:
    out = []
    for j, (a, b) in enumerate(_spans(m, len(buf), decel=False)):
        f = buf[(a + b - 1) // 2]
        u = (j + 1) / m
        out.append(whip_frame(f, u, effect["dir"]) if effect["kind"] == "whip" else radial_frame(f, u))
    return out


def _head_frames(buf: list[np.ndarray], effect: dict, m: int) -> list[np.ndarray]:
    out = []
    for j, (a, b) in enumerate(_spans(m, len(buf), decel=True)):
        f = buf[(a + b - 1) // 2]
        u = 1 - j / m
        out.append(whip_frame(f, u, effect["dir"]) if effect["kind"] == "whip" else radial_frame(f, u))
    return out


def render_segment(src: pathlib.Path, t_in: float, t_out: float, dst: pathlib.Path,
                   head: dict | None = None, tail: dict | None = None, crf: int = 14) -> dict:
    """Cut src[t_in:t_out] to dst (native size and fps, no audio). `head` is the
    join effect on entry, `tail` on exit. Returns frame counts."""
    head, tail = check(head), check(tail)
    w, h, fps = probe(src)
    total = max(2, round((t_out - t_in) * fps))
    need_head = WINDOW_FRAMES if head else 0
    need_tail = WINDOW_FRAMES if tail else 0
    if total < need_head + need_tail + 2:
        raise ValueError(f"segment {t_in}-{t_out}s is too short for its join effects")
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                            "-s", f"{w}x{h}", "-r", f"{fps}", "-i", "-", "-an", "-c:v", "libx264",
                            "-preset", "fast", "-crf", str(crf), "-pix_fmt", "yuv420p", str(dst)],
                           stdin=subprocess.PIPE)
    head_buf: list[np.ndarray] = []
    buf: deque = deque()
    written = 0

    def put(g: np.ndarray) -> None:
        nonlocal written
        enc.stdin.write(g.tobytes())
        written += 1

    for i, f in enumerate(read_frames(src, t_in, total / fps, w, h)):
        if i >= total:
            break
        if i < need_head:
            head_buf.append(f.copy())
            if i == need_head - 1:
                for g in _head_frames(head_buf, head, RAMP_FRAMES):
                    put(g)
            continue
        if need_tail:
            buf.append(f.copy())
            if len(buf) > need_tail:
                put(buf.popleft())
        else:
            put(f)
    if len(head_buf) < need_head or len(buf) < need_tail:
        enc.stdin.close()
        enc.wait()
        raise ValueError(f"{src} has fewer frames than {t_in}-{t_out}s needs")
    if need_tail:
        for g in _tail_frames(list(buf), tail, RAMP_FRAMES):
            put(g)
    enc.stdin.close()
    if enc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed encoding {dst}")
    return {"frames": written, "fps": fps, "size": [w, h]}
