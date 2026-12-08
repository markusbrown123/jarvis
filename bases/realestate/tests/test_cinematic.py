#!/usr/bin/env python3
"""cinematic.py: technique choice never invents what a photo lacks; cuts land on beats; free QC catches defects.

    python3 tests/test_cinematic.py
"""
from __future__ import annotations

import pathlib
import subprocess
import sys
import tempfile
import unittest

import numpy as np
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import cinematic as C  # noqa: E402

NO = dict(curtains=False, light_fixtures=False, water=False, foliage=False, sky=False, staircase=False,
          fireplace=False, windows=False)


def ph(file, cat, hero=5, time="day", **feat):
    return dict(file=file, category=cat, room=cat, hero=hero, time=time, focus="the room", features=dict(NO, **feat))


class Choose(unittest.TestCase):
    def test_no_curtains_no_curtain_reveal(self):
        shots = C.choose([ph("a.jpg", "living", windows=True)])
        self.assertNotIn("curtain_reveal", [s["technique"] for s in shots])

    def test_no_fittings_no_lights_on(self):
        shots = C.choose([ph("k.jpg", "kitchen", windows=True)])
        self.assertNotIn("lights_on", [s["technique"] for s in shots])

    def test_effects_used_once_each(self):
        ps = [ph(f"{i}.jpg", "living", curtains=True, windows=True, light_fixtures=True) for i in range(4)]
        t = [s["technique"] for s in C.choose(ps)]
        self.assertEqual(t.count("curtain_reveal"), 1)
        self.assertEqual(t.count("lights_on"), 1)

    def test_day_to_night_only_for_a_day_front_exterior(self):
        self.assertNotIn("day_to_night", [s["technique"] for s in C.choose([ph("k.jpg", "kitchen")])])
        shots = C.choose([ph("f.jpg", "exterior_front", hero=9), ph("k.jpg", "kitchen")])
        self.assertEqual([s["technique"] for s in shots][-1], "day_to_night")
        night = C.choose([ph("f.jpg", "exterior_front", time="night")])
        self.assertEqual([s["technique"] for s in night], ["night_to_day"])

    def test_tour_order_follows_sections(self):
        ps = [ph("p.jpg", "pool", water=True), ph("b.jpg", "bedroom"), ph("f.jpg", "exterior_front"),
              ph("k.jpg", "kitchen"), ph("a.jpg", "aerial")]
        secs = [s["section"] for s in C.choose(ps)]
        self.assertEqual(secs, sorted(secs, key=C.SECTIONS.index))
        self.assertEqual(secs[0], "opening")
        self.assertEqual(secs[-1], "night")

    def test_simulated_shots_are_disclosed(self):
        with tempfile.TemporaryDirectory() as td:
            d = pathlib.Path(td)
            for f in ("f.jpg", "l.jpg"):
                Image.new("RGB", (300, 200)).save(d / f)
            plan = C.build_plan({"photos": [ph("f.jpg", "exterior_front"), ph("l.jpg", "living", curtains=True,
                                                                                windows=True)]}, d, 30, {}, None)
        for s in plan["shots"]:
            self.assertEqual(bool(s["edit"]), bool(s["disclose"]), s["technique"])
            self.assertIn("nothing added or removed", s["prompt"])


class Beats(unittest.TestCase):
    def test_snap_whole_beats(self):
        out = C.snap([3.4, 5.0, 1.0], 0.5)
        self.assertEqual(out, [3.5, 5.0, 1.0])

    def test_tempo_from_clicks(self):
        sr, bpm = 22050, 120
        x = np.zeros(sr * 12, np.float32)
        for k in range(0, len(x), int(sr * 60 / bpm)):
            x[k:k + 300] = np.random.default_rng(k).uniform(-1, 1, 300)
        with tempfile.TemporaryDirectory() as td:
            raw, wav = pathlib.Path(td) / "a.f32", pathlib.Path(td) / "a.wav"
            raw.write_bytes(x.tobytes())
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", str(raw),
                            str(wav)], check=True)
            beat, _ = C.beats(wav)
        self.assertAlmostEqual(60 / beat, bpm, delta=4)


class Joins(unittest.TestCase):
    def test_simulated_shots_keep_a_clean_head(self):
        shots = [dict(section="opening", move="slide", edit=None), dict(section="living", move="forward",
                                                                           edit={"side": "start"})]
        self.assertEqual(C.join_effects(shots), [(None, None), (None, None)])

    def test_forward_into_forward_is_a_match(self):
        shots = [dict(section="approach", move="forward", edit=None), dict(section="entry", move="forward", edit=None)]
        self.assertEqual(C.join_effects(shots)[0][1], {"kind": "match"})


class QC(unittest.TestCase):
    def _clip(self, d, frames):
        raw = d / "c.rgb"
        raw.write_bytes(b"".join(f.tobytes() for f in frames))
        out = d / "c.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "192x108",
                        "-r", "24", "-i", str(raw), "-c:v", "libx264", "-crf", "10", "-pix_fmt", "yuv420p", str(out)],
                       check=True)
        return out

    def test_flags_frozen_and_flicker(self):
        rng = np.random.default_rng(1)
        base = (rng.uniform(0, 255, (108, 192, 3))).astype(np.uint8)
        with tempfile.TemporaryDirectory() as td:
            d = pathlib.Path(td)
            Image.fromarray(base).save(d / "p.png")
            frames = [base.copy() for _ in range(48)]
            frames[24] = np.clip(base.astype(int) + 90, 0, 255).astype(np.uint8)
            r = C.check_clip(self._clip(d, frames), d / "p.png", "start")
        self.assertFalse(r["ok"])
        self.assertTrue(any("flicker" in i for i in r["issues"]))


if __name__ == "__main__":
    unittest.main(verbosity=1)
