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

    def frame_at(self, path, at):
        png = self.d / f"{pathlib.Path(path).parent.name}-{pathlib.Path(path).stem}-{at}.png"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(at), "-i", str(path),
                        "-frames:v", "1", str(png)], check=True)
        from PIL import Image
        return Image.open(png).convert("RGB")

    def label_region_differs(self, labelled, bare, at, aspect):
        from PIL import ImageChops
        im = self.frame_at(labelled, at)
        W, H = im.size
        y0 = round(H * (0.09 if aspect == "9x16" else 0.04))
        box = (0, y0, int(W * 0.5), y0 + round(H * 0.05))
        return ImageChops.difference(im.crop(box), self.frame_at(bare, at).crop(box)).getbbox() is not None

    def test_label_is_on_every_second_of_both_cuts_from_frame_zero(self):
        """The AI-sample label covers the whole clip (held stills and model clips, 16:9 and 9:16),
        not just the opening, and is not tied to the room caption's fade."""
        self.textured(4)
        lst = listing(4, cuts=(2,))   # one clip, a hard cut, one held photo: both segment kinds
        self.make("move", lst, self.paid(3))
        clips = self.d / "clips"
        bare = edit.build_transitions(lst, self.d, clips, self.d / "bare", provenance_rows=self.paid(3),
                                      captions=False)
        lab = edit.build_transitions({**lst, "label": "AI-generated sample home - not a real property"},
                                     self.d, clips, self.d / "lab", provenance_rows=self.paid(3), captions=False)
        self.assertEqual(lab["label"], "AI-generated sample home - not a real property")
        self.assertIsNone(bare["label"])
        for aspect in ("16x9", "9x16"):
            path, plain = lab["outputs"][aspect]["path"], bare["outputs"][aspect]["path"]
            dur = lab["outputs"][aspect]["duration_s"]
            self.assertAlmostEqual(dur, bare["outputs"][aspect]["duration_s"], delta=0.1)
            t = 0.0
            while t < dur - 0.2:
                self.assertTrue(self.label_region_differs(path, plain, round(t, 2), aspect),
                                f"{aspect}: no label at {t:.1f}s")
                t += 1.0
            self.assertTrue(self.label_region_differs(path, plain, round(dur - 0.15, 2), aspect))

    def test_label_fits_a_narrow_frame(self):
        from PIL import Image
        png = self.d / "l.png"
        w, h = edit.label_png("AI-generated sample home - not a real property", 1080, 1920, png)
        self.assertLessEqual(w, 1080 * 0.9 + 1)
        self.assertEqual(Image.open(png).size, (w, h))

    def test_label_cannot_be_silently_dropped(self):
        orig = edit.captions_available
        edit.captions_available = lambda: False
        try:
            r = self.cut({**listing(3), "label": "AI sample"})
        finally:
            edit.captions_available = orig
        self.assertFalse(r["ok"])
        self.assertIn("label", r["reason"])


class PortraitPan(unittest.TestCase):
    """The 9:16 cut has its own camera move: a sliding crop window, not a centre crop."""

    def test_plan_pans_pingpong_and_stay_in_frame(self):
        paths = edit.plan_pans([{"joined": False}, {"joined": True}, {"joined": True}, {"joined": True}])
        for a, b in paths:
            self.assertTrue(0.05 <= a <= 0.95 and 0.05 <= b <= 0.95)
            self.assertAlmostEqual(abs(b - a), edit.PAN_SPAN, places=3)
        self.assertEqual([paths[i][1] for i in range(3)], [paths[i + 1][0] for i in range(3)])
        self.assertNotEqual(paths[0][1] > paths[0][0], paths[1][1] > paths[1][0])

    def test_plan_pans_follow_yaw_and_turn_round_at_the_edge(self):
        right = edit.plan_pans([{"dir": 1}])[0]
        left = edit.plan_pans([{"dir": -1}])[0]
        self.assertGreater(right[1], right[0])
        self.assertLess(left[1], left[0])
        run = edit.plan_pans([{"dir": 1, "joined": True}] * 4)
        self.assertTrue(all(0.05 <= b <= 0.95 for _, b in run))

    def test_yaw_dir(self):
        shots = [{"geo": {"yaw": 0}}, {"geo": {"yaw": 40}}, {"geo": {"yaw": 42}}, {}]
        self.assertEqual([edit.yaw_dir(shots, i) for i in range(4)], [1, 0, 0, 0])
        self.assertEqual(edit.yaw_dir([{"geo": {"yaw": 350}}, {"geo": {"yaw": 10}}], 0), 1)

    def test_portrait_window_slides_and_landscape_is_untouched(self):
        import tempfile
        from PIL import Image
        with tempfile.TemporaryDirectory() as td:
            d = pathlib.Path(td)
            img = Image.new("RGB", (640, 360))
            img.putdata([(int(x / 640 * 255), 0, 0) for _ in range(360) for x in range(640)])
            for n in (1, 2):
                img.save(d / f"{n:02d}.png")
            lst = {"listing_id": "t", "shots": [{"file": "01.png", "room": "a"}, {"file": "02.png", "room": "b"}]}
            own = edit.build_transitions(lst, d, d / "clips", d / "own", draft_fill=True)
            ctr = edit.build_transitions(lst, d, d / "clips", d / "ctr", draft_fill=True, portrait_pan=False)
            self.assertEqual(own["portrait"]["mode"], "own-move")
            self.assertEqual(ctr["portrait"]["mode"], "centre-crop")

            def red(path, t):
                f = d / "f.png"
                subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(t), "-i", path, "-frames:v", "1",
                                "-vf", "crop=100:100:in_w/2-50:in_h/2-50", str(f)], check=True)
                return sum(p[0] for p in Image.open(f).convert("RGB").getdata()) / 10000

            p_own, p_ctr = own["outputs"]["9x16"]["path"], ctr["outputs"]["9x16"]["path"]
            self.assertGreater(red(p_own, 4.5) - red(p_own, 0.1), 10)       # window slid right
            self.assertAlmostEqual(red(p_ctr, 4.5), red(p_ctr, 0.1), delta=3)  # centre crop is static
            self.assertEqual(subprocess.run(["cmp", own["outputs"]["16x9"]["path"], ctr["outputs"]["16x9"]["path"]],
                                            capture_output=True).returncode, 0)  # 16:9 byte-identical


if __name__ == "__main__":
    unittest.main()
