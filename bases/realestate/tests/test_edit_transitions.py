"""Stitching of transition clips: order, hard cuts, held photos, draft vs real. Free, no model calls.
    python3 tests/test_edit_transitions.py
"""
import json, pathlib, subprocess, sys, tempfile, unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import edit, transitions, walkthrough  # noqa: E402

COLORS = ["red", "green", "blue", "yellow", "white"]


def photos(d: pathlib.Path, n: int):
    for i in range(n):
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i",
                        f"color={COLORS[i]}:s=640x360", "-frames:v", "1", str(d / f"{i + 1:02d}.jpg")], check=True)


def listing(n: int, cuts=()):
    return {"listing_id": "t", "shots": [
        {"file": f"{i + 1:02d}.jpg", "room": f"room {i + 1}", **({"cut_before": True} if i in cuts else {})}
        for i in range(n)]}


class T(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.d = pathlib.Path(self.td.name)
        photos(self.d, 5)

    def tearDown(self):
        self.td.cleanup()

    def cut(self, lst, clips=None, draft=True):
        return edit.build_transitions(lst, self.d, clips or self.d / "clips", self.d / "out", draft_fill=draft)

    def test_sequence_with_hard_cut_in_middle(self):
        lst = listing(5, cuts=(3,))
        ps = transitions.pairs(lst, self.d)
        self.assertEqual([p["index"] for p in ps], [1, 2, 4])
        parts = edit.sequence(lst["shots"], ps)
        self.assertEqual([p["kind"] for p in parts], ["clip"] * 3)
        self.assertEqual([p.get("joined") for p in parts], [False, True, False])

    def test_cut_on_second_shot_holds_first_photo(self):
        lst = listing(5, cuts=(1,))
        parts = edit.sequence(lst["shots"], transitions.pairs(lst, self.d))
        self.assertEqual(parts[0], {"kind": "hold", "k": 0})

    def test_cut_on_last_shot_holds_last_photo(self):
        lst = listing(5, cuts=(4,))
        parts = edit.sequence(lst["shots"], transitions.pairs(lst, self.d))
        self.assertEqual(parts[-1], {"kind": "hold", "k": 4})

    def test_missing_clips_stop_the_cut_unless_draft(self):
        r = self.cut(listing(3), draft=False)
        self.assertFalse(r["ok"])
        self.assertEqual(r["missing_transitions"], [1, 2])

    def test_draft_is_named_draft_and_both_aspects_exist(self):
        r = self.cut(listing(3))
        self.assertTrue(r["ok"] and r["draft"])
        for k in ("16x9", "9x16"):
            self.assertTrue(r["outputs"][k]["path"].endswith(f"{k}-draft.mp4"))
            self.assertTrue(pathlib.Path(r["outputs"][k]["path"]).exists())
        self.assertAlmostEqual(r["outputs"]["16x9"]["duration_s"], 5 + 5 - edit.JOIN_TRIM_S, delta=0.2)

    def textured(self, n: int):
        """Photos with real structure (flat colours can't tell a zoom from a move)."""
        srcs = ["testsrc2=s=640x360", "mandelbrot=s=640x360", "smptebars=s=640x360"]
        for i in range(n):
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", srcs[i % 3],
                            "-frames:v", "1", str(self.d / f"{i + 1:02d}.jpg")], check=True)

    def move_clip(self, dst: pathlib.Path):
        """Content that really changes over time: not a blend of the stills, not a zoom of one."""
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i",
                        "color=c=black:s=640x360:d=5:r=24", "-vf",
                        "geq=r='128+127*sin(X/20+T*3)':g='128+127*sin(Y/15-T*2)':b='128+127*sin((X+Y)/25+T*5)',"
                        "format=yuv420p", str(dst)], check=True)

    def paid(self, n: int):
        return [{"listing": "t", "model": "kling_o3_flf", "shot": i, "job_id": f"job-{i}", "status": "created"}
                for i in range(1, n + 1)]

    def make(self, kind: str, lst, rows):
        clips = self.d / "clips"
        clips.mkdir(exist_ok=True)
        for p in transitions.pairs(lst, self.d):
            dst = clips / f"t-{p['index']:02d}.mp4"
            if kind == "crossfade":
                transitions.crossfade(p, dst)
            elif kind == "zoom":
                subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", str(p["start"]),
                                "-vf", "zoompan=z='min(zoom+0.004,1.6)':d=120:s=640x360,format=yuv420p",
                                "-t", "5", str(dst)], check=True)
            else:
                self.move_clip(dst)
        return edit.build_transitions(lst, self.d, clips, self.d / "out", draft_fill=False,
                                      provenance_rows=rows)

    def test_crossfade_clips_dropped_in_the_clips_folder_are_not_a_walkthrough(self):
        self.textured(3)
        r = self.make("crossfade", listing(3), self.paid(2))
        self.assertTrue(r["draft"] and not r["walkthrough"])
        self.assertTrue(r["outputs"]["16x9"]["path"].endswith("-draft.mp4"))
        self.assertTrue(any("crossfade" in w for w in r["gate"]["reasons"]))

    def test_zoom_clips_are_not_a_walkthrough(self):
        self.textured(3)
        r = self.make("zoom", listing(3), self.paid(2))
        self.assertTrue(r["draft"] and not r["walkthrough"])
        self.assertTrue(any("zoom" in w for w in r["gate"]["reasons"]))

    def test_real_moves_without_a_logged_paid_job_are_refused(self):
        self.textured(3)
        r = self.make("move", listing(3), [])
        self.assertFalse(r["walkthrough"])
        self.assertTrue(any("no paid job" in w for w in r["gate"]["reasons"]))

    def test_one_bad_clip_makes_the_whole_cut_a_draft(self):
        self.textured(3)
        lst = listing(3)
        self.make("move", lst, self.paid(2))
        transitions.crossfade(transitions.pairs(lst, self.d)[1], self.d / "clips" / "t-02.mp4")
        r = edit.build_transitions(lst, self.d, self.d / "clips", self.d / "out2", provenance_rows=self.paid(2))
        self.assertFalse(r["walkthrough"])
        self.assertEqual([s["source"] for s in r["segments"]], ["model", "draft"])

    def test_real_moves_with_paid_jobs_make_a_walkthrough(self):
        self.textured(3)
        r = self.make("move", listing(3), self.paid(2))
        self.assertTrue(r["ok"] and r["walkthrough"] and not r["draft"], r["gate"]["reasons"])
        self.assertTrue(r["outputs"]["16x9"]["path"].endswith("walkthrough-16x9.mp4"))
        self.assertTrue(all(s["source"] == "model" for s in r["segments"]))
        w, h = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                               "stream=width,height", "-of", "csv=p=0", r["outputs"]["9x16"]["path"]],
                              capture_output=True, text=True).stdout.strip().split(",")
        self.assertEqual((w, h), ("1080", "1920"))

    def test_typed_prompts_must_describe_travel_and_never_zoom(self):
        lst = listing(3)
        lst["shots"][1]["prompt"] = "Slow zoom into the room."
        with self.assertRaises(ValueError):
            transitions.pairs(lst, self.d)
        lst["shots"][1]["prompt"] = "A stable camera."
        with self.assertRaises(ValueError):
            transitions.pairs(lst, self.d)
        lst["shots"][1]["prompt"] = "The camera walks forward and passes through the doorway."
        ps = transitions.pairs(lst, self.d)
        self.assertTrue(ps[0]["prompt"].startswith("The camera walks forward"))
        self.assertIn("no people", ps[0]["prompt"])

    def test_walkthrough_default_is_free_draft_with_paid_step_printed(self):
        folder = self.d / "listing"
        folder.mkdir()
        photos(folder, 3)
        r = walkthrough.render(folder)
        self.assertTrue(r["ok"] and r["draft"])
        self.assertEqual(r["cost_usd"], 0)
        self.assertIn("transitions.py run", r["paid_step"])
        self.assertIn("--go", r["paid_step"])

    def test_captions_burn_without_drawtext(self):
        """Captions are PNG overlays, so they work on an ffmpeg with no drawtext."""
        self.assertTrue(edit.captions_available())
        out = self.d / "cap.mp4"
        edit.hold(self.d / "01.jpg", out, 3.0, 640, 360, "Kitchen")
        bare = self.d / "bare.mp4"
        edit.hold(self.d / "01.jpg", bare, 3.0, 640, 360, None)

        def frame(path, at):
            png = self.d / f"{path.stem}-{at}.png"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(at), "-i", str(path),
                            "-frames:v", "1", str(png)], check=True)
            from PIL import Image
            return Image.open(png).convert("RGB")
        box = (0, 360 - 80, 220, 360)  # bottom-left, where the caption sits
        from PIL import ImageChops
        late = ImageChops.difference(frame(out, 1.0).crop(box), frame(bare, 1.0).crop(box)).getbbox()
        early = ImageChops.difference(frame(out, 0.0).crop(box), frame(bare, 0.0).crop(box)).getbbox()
        self.assertIsNotNone(late)   # text is on the picture
        self.assertIsNone(early)     # and fades in, not on frame 0
        self.assertAlmostEqual(edit.probe_duration(out), 3.0, delta=0.1)

    def test_captioned_cut_keeps_length(self):
        res = self.cut(listing(3))
        self.assertTrue(res["captions"])
        for name in ("16x9", "9x16"):
            self.assertGreater(res["outputs"][name]["duration_s"], 5)


if __name__ == "__main__":
    unittest.main()
