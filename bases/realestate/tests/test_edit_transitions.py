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

    def test_real_clips_make_a_non_draft_cut(self):
        lst = listing(3)
        clips = self.d / "clips"
        clips.mkdir()
        for p in transitions.pairs(lst, self.d):
            transitions.crossfade(p, clips / f"t-{p['index']:02d}.mp4")
        r = self.cut(lst, clips, draft=False)
        self.assertTrue(r["ok"])
        self.assertFalse(r["draft"])
        self.assertTrue(r["outputs"]["16x9"]["path"].endswith("walkthrough-16x9.mp4"))
        self.assertTrue(all(s["source"] == "model" for s in r["segments"]))
        w, h = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                               "stream=width,height", "-of", "csv=p=0", r["outputs"]["9x16"]["path"]],
                              capture_output=True, text=True).stdout.strip().split(",")
        self.assertEqual((w, h), ("1080", "1920"))

    def test_walkthrough_default_is_free_draft_with_paid_step_printed(self):
        folder = self.d / "listing"
        folder.mkdir()
        photos(folder, 3)
        r = walkthrough.render(folder)
        self.assertTrue(r["ok"] and r["draft"])
        self.assertEqual(r["cost_usd"], 0)
        self.assertIn("transitions.py run", r["paid_step"])
        self.assertIn("--go", r["paid_step"])


if __name__ == "__main__":
    unittest.main()
