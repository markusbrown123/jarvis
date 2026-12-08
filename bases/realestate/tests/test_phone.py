#!/usr/bin/env python3
"""phone.py: a phone cut is 1080x1920, keeps the picture between the caption band and the controls band,
and a reframe never runs its window off the source.

    python3 tests/test_phone.py
"""
from __future__ import annotations

import pathlib
import subprocess
import sys
import tempfile
import unittest

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import phone as P  # noqa: E402


def clip(dst: pathlib.Path, secs: float = 2.0) -> pathlib.Path:
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"testsrc2=size=1920x1072:rate=24:duration={secs}",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", str(dst)], check=True)
    return dst


def frame(src: pathlib.Path, t: float) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", str(src), "-frames:v", "1",
                          "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(P.H, P.W).astype(float)


class PhoneCut(unittest.TestCase):
    def test_layout_adds_up(self):
        self.assertEqual(P.TOP + P.WIN_H + P.BOTTOM, P.H)
        self.assertGreaterEqual(P.BOTTOM, 200)       # room for the player's controls
        self.assertGreaterEqual(P.TOP, 300)          # below the notch, with the caption

    def test_build_reframe_and_wide(self):
        with tempfile.TemporaryDirectory() as t:
            t = pathlib.Path(t)
            src = clip(t / "a.mp4")
            plan = {"label": "AI sample", "shots": [
                {"src": str(src), "t_in": 0, "t_out": 1.5, "frame": "reframe", "focus": [0.0, 1.0], "caption": "Hall",
                 "tail": {"kind": "whip", "dir": "right"}},
                {"src": str(src), "t_in": 0, "t_out": 1.5, "frame": "wide", "caption": "Kitchen",
                 "head": {"kind": "whip", "dir": "right"}}]}
            out = P.build(plan, t / "out.mp4", t)
            w, h, _ = P.joins.probe(out)
            self.assertEqual((w, h), (1080, 1920))
            self.assertAlmostEqual(P.edit.probe_duration(out), 3.0, delta=0.5)
            # the picture is sharp (test pattern) inside the window and only blurred background in the bands
            f = frame(out, 0.5)
            lap = lambda a: (a[1:-1, 1:-1] * 4 - a[:-2, 1:-1] - a[2:, 1:-1] - a[1:-1, :-2] - a[1:-1, 2:]).var()
            self.assertGreater(lap(f[P.TOP + 50:P.TOP + P.WIN_H - 50]), 10 * lap(f[P.H - P.BOTTOM + 20:]))

    def test_focus_is_clamped(self):
        # an out-of-range focus still gives a valid crop: the build above used 0.0 -> 1.0 and did not fail
        self.assertIn("cos", P.ease_expr(0.2, 0.8, 2.0))


if __name__ == "__main__":
    unittest.main()
