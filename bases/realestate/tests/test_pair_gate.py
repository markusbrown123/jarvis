"""Pair-compatibility gate, whip joins and the audited cut plan. No spend, no network.
    python3 tests/test_pair_gate.py
"""
import json, pathlib, subprocess, sys, tempfile, unittest

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import edit, joins, shotplan, transitions  # noqa: E402
import numpy as np  # noqa: E402


def shot(space, pos, yaw, sees, **kw):
    return {"file": f"{space}.png", "room": space, "geo": {"pos": pos, "yaw": yaw, "height": kw.get("h", 1.5),
            "space": space, "scope": "interior", "sees": sees}}


LM = ["arch", "sofa", "fireplace", "window"]


class Gate(unittest.TestCase):
    def test_same_room_small_move_with_shared_landmarks_needs_a_look_first(self):
        a, b = shot("living", [0, 0], 0, LM), shot("living", [0, 3], 20, LM)
        self.assertEqual(transitions.pair_compat(a, b)["status"], "unverified")
        self.assertEqual(transitions.pair_compat(a, b, check={"verified": True})["status"], "ok")

    def test_end_still_derived_from_start_passes_without_a_look(self):
        a, b = shot("living", [0, 0], 0, LM), shot("living", [0, 3], 20, ["sofa"])
        r = transitions.pair_compat(a, b, b_derived_from_a=True)
        self.assertEqual((r["status"], r["plan"]), ("ok", "kling"))

    def test_a_derived_end_still_cannot_beat_the_geometry_limits(self):
        a, b = shot("living", [0, 0], 0, LM), shot("living", [0, 3], 120, LM)
        self.assertEqual(transitions.pair_compat(a, b, b_derived_from_a=True)["status"], "incompatible")
        c = shot("living", [0, 9], 0, LM)
        self.assertEqual(transitions.pair_compat(a, c, b_derived_from_a=True)["status"], "incompatible")

    def test_rooms_that_do_not_connect_are_refused(self):
        a, b = shot("living", [0, 0], 0, LM), shot("study", [0, 3], 0, LM)
        r = transitions.pair_compat(a, b, check={"verified": True})
        self.assertEqual(r["status"], "incompatible")
        self.assertIn("opening", r["reasons"][0])
        self.assertEqual(transitions.pair_compat(a, b, links=[["study", "living"]], check={"verified": True})["status"], "ok")

    def test_a_doorway_allows_a_wider_turn(self):
        a, b = shot("hall", [0, 0], 0, LM), shot("living", [0, 3], 55, LM)
        self.assertEqual(transitions.pair_compat(a, b, check={"verified": True})["status"], "incompatible")
        self.assertEqual(transitions.pair_compat(a, b, links=[["hall", "living"]], check={"verified": True})["status"], "ok")

    def test_no_geo_means_unverified_never_bought_by_default(self):
        r = transitions.pair_compat({"file": "a"}, {"file": "b"})
        self.assertEqual(r["status"], "unverified")
        self.assertEqual(r["plan"], "whip")

    def test_stills_that_disagree_are_not_bought_even_when_landmarks_match(self):
        a, b = shot("patio", [0, 0], 0, LM), shot("patio", [0, 4], 0, LM)
        r = transitions.pair_compat(a, b, check={"verified": False, "basis": "pool far vs near"})
        self.assertEqual(r["status"], "unverified")
        self.assertIn("NOT verified", r["reasons"][0])

    def test_whip_direction_follows_the_turn_and_a_rise_goes_up(self):
        a = shot("living", [0, 0], 0, LM)
        self.assertEqual(transitions.pair_compat(a, shot("living", [0, 9], 30, LM))["dir"], "right")
        self.assertEqual(transitions.pair_compat(a, shot("living", [0, 9], -30, LM))["dir"], "left")
        self.assertEqual(transitions.pair_compat(a, shot("living", [0, 9], 0, LM, h=25))["dir"], "up")

    def test_demo_property_gate_matches_the_audit(self):
        lst = json.loads((HERE / "out/demo-property/stills/listing.json").read_text()) \
            if (HERE / "out/demo-property/stills/listing.json").exists() else None
        if lst is None or not lst["shots"][0].get("geo"):
            self.skipTest("demo listing with geo not generated here")
        plan = {f"{j['from'][:2]}": j["plan"] for j in shotplan.plan_joins(lst)}
        self.assertEqual(plan["02"], "kling")        # porch -> hall, audited 7
        self.assertEqual(plan["07"], "kling")        # glass doors -> patio, audited 7
        self.assertEqual(plan["08"], "whip")         # patio -> pool terrace, audited 3
        self.assertEqual(plan["01"], "whip")         # 7 m push


class RunGate(unittest.TestCase):
    def test_run_creates_nothing_for_unverified_or_incompatible_pairs(self):
        from unittest import mock
        import types
        lst = {"listing_id": "gate-test", "links": [], "shots": [
            shot("a", [0, 0], 0, LM), shot("b", [0, 2], 0, LM), shot("c", [0, 4], 0, LM)]}
        with tempfile.TemporaryDirectory() as td:
            ps = transitions.pairs(lst, pathlib.Path(td))
            a = types.SimpleNamespace(go=True, out=td, mode="pro", duration=5, max_credits=50, cap_usd=None,
                                      allow_unverified=False, aspect="16:9")
            created = []
            with mock.patch.object(transitions, "hf_cli_ready", return_value=True), \
                 mock.patch.object(transitions, "quote", return_value=6.25), \
                 mock.patch.object(transitions, "qc_run"), \
                 mock.patch.object(transitions.subprocess, "run", side_effect=lambda *x, **k: created.append(x)):
                transitions.cmd_run(a, lst, ps)
            self.assertEqual(created, [])


class Whip(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.d = pathlib.Path(self.td.name)
        self.clip = self.d / "c.mp4"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=24:d=2",
                        "-pix_fmt", "yuv420p", str(self.clip)], check=True)

    def test_dissolve_is_not_a_join_kind(self):
        with self.assertRaises(ValueError):
            joins.check({"kind": "crossfade"})
        with self.assertRaises(ValueError):
            joins.check({"kind": "whip", "dir": "diagonal"})

    def test_whip_blurs_along_the_swing_only_and_the_peak_is_stronger_than_the_start(self):
        img = np.zeros((90, 160, 3), np.uint8)
        img[:, 70:90] = 255
        soft, hard = joins.whip_frame(img, 0.3, "right"), joins.whip_frame(img, 1.0, "right")
        self.assertGreater(int((hard[45, :, 0] > 10).sum()), int((soft[45, :, 0] > 10).sum()))
        # horizontal whip leaves rows identical (no vertical smear)
        self.assertTrue((hard[0] == hard[80]).all())

    def test_segment_with_head_and_tail_effects_has_the_right_length(self):
        dst = self.d / "s.mp4"
        info = joins.render_segment(self.clip, 0.0, 1.5, dst, head={"kind": "whip", "dir": "left"},
                                    tail={"kind": "match"})
        # 36 source frames: 12 head frames become 6, 12 tail frames become 6
        self.assertEqual(info["frames"], 36 - 12 + 6 - 12 + 6)
        self.assertTrue(dst.exists())

    def test_too_short_for_its_effects_is_refused(self):
        with self.assertRaises(ValueError):
            joins.render_segment(self.clip, 0.0, 0.8, self.d / "x.mp4", head={"kind": "match"}, tail={"kind": "match"})


class CutPlan(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.d = pathlib.Path(self.td.name)
        for n in (1, 2):
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=24:d=2",
                            "-pix_fmt", "yuv420p", str(self.d / f"t-0{n}.mp4")], check=True)
        self.plan = {"label": "AI-generated sample home - not a real property", "clips": str(self.d),
                     "segments": [{"clip": "t-01.mp4", "in": 0.0, "out": 1.6, "score": 7, "caption": None,
                                   "join_next": {"kind": "whip", "dir": "right"}},
                                  {"clip": "t-02.mp4", "in": 0.0, "out": 1.6, "score": 8, "caption": None}]}

    @unittest.skipUnless(edit.captions_available(), "needs Pillow, a font and ffmpeg overlay")
    def test_a_low_scoring_window_stops_the_cut(self):
        self.plan["segments"][1]["score"] = 5
        r = edit.build_cutplan(self.plan, self.d, self.d / "out")
        self.assertFalse(r["ok"])
        self.assertIn("scores 5", r["reason"])

    @unittest.skipUnless(edit.captions_available(), "needs Pillow, a font and ffmpeg overlay")
    def test_cut_is_built_in_both_aspects_with_the_label_on_every_frame(self):
        r = edit.build_cutplan(self.plan, self.d, self.d / "out")
        self.assertTrue(r["ok"], r)
        for name, (w, h) in edit.ASPECTS.items():
            out = pathlib.Path(r["outputs"][name]["path"])
            raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(out), "-vf", f"fps=8,crop={w // 3}:{h // 10}:{round(w * .03)}:{round(h * (.09 if h > w else .04))}",
                                  "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True).stdout
            fsz = (w // 3) * (h // 10)
            frames = np.frombuffer(raw, np.uint8).reshape(-1, fsz)
            # the label box is dark with white text: every sampled frame has bright text pixels in the region
            self.assertTrue(all((f > 235).sum() > 30 for f in frames), name)


if __name__ == "__main__":
    unittest.main()
