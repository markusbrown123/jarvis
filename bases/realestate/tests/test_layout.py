"""Layout understanding: graph, pair classification, route, floor plan, blockout. Free, offline.
    python3 tests/test_layout.py
"""
import json, pathlib, sys, tempfile, unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import layout  # noqa: E402

L = layout.load(ROOT / "layouts" / "ridge-rd.layout.json")


class T(unittest.TestCase):
    def test_ridge_layout_valid(self):
        errs, _ = layout.validate(L)
        self.assertEqual(errs, [])

    def test_seen_needs_evidence_and_unknown_room_fails(self):
        bad = json.loads(json.dumps(L))
        bad["openings"][0].pop("seen_in")
        bad["photos"][0]["room"] = "nowhere"
        errs, _ = layout.validate(bad)
        self.assertTrue(any("needs seen_in" in e for e in errs))
        self.assertTrue(any("nowhere" in e for e in errs))

    def test_pair_kinds_on_ridge_rd(self):
        P = layout.plan(L, "photo")
        kinds = [p["kind"] for p in P["pairs"]]
        self.assertEqual(kinds, ["through", "reframe", "reframe", "through", "reframe", "cut", "cut", "reframe", "through", "cut"])
        self.assertEqual(P["counts"], {"through": 3, "reframe": 4, "cut": 3})
        self.assertEqual(P["kling_clips"], 7)
        self.assertAlmostEqual(P["credits"], 43.75)

    def test_unconnected_rooms_never_get_a_clip(self):
        P = layout.plan(L, "photo")
        for p in P["pairs"]:
            if p["kind"] == "cut":
                self.assertFalse(p["clip"])
                self.assertIsNone(p["prompt"])

    def test_move_follows_geometry(self):
        P = {(p["from"], p["to"]): p for p in layout.plan(L, "photo")["pairs"]}
        self.assertEqual(P[("photo-01.jpg", "photo-02.jpg")]["move"], "forward")   # looking north at the door
        self.assertEqual(P[("photo-04.jpg", "photo-05.jpg")]["move"], "left")      # study door is on the west wall
        self.assertIn("doorway", P[("photo-04.jpg", "photo-05.jpg")]["prompt"])
        self.assertEqual(P[("photo-02.jpg", "photo-03.jpg")]["move"], "turn")      # 180 degrees round in the hall

    def test_hop_through_unphotographed_kitchen(self):
        lk = layout.link(L, "family", "billiard")
        self.assertEqual(lk["via"], "kitchen")
        self.assertEqual(lk["evidence"], "inferred")
        self.assertIsNone(layout.link(L, "powder", "family"))

    def test_best_order_has_fewer_cuts_and_keeps_every_photo(self):
        best = layout.plan(L, "best")
        self.assertEqual(sorted(best["order"]), sorted(layout.photo_order(L)))
        self.assertLessEqual(best["counts"]["cut"], layout.plan(L, "photo")["counts"]["cut"])
        self.assertEqual(best["order"][0], "photo-01.jpg")

    def test_gaps_name_missing_rooms(self):
        gaps = " ".join(layout.plan(L)["photo_gaps"])
        self.assertIn("Kitchen", gaps)
        self.assertIn("5 bed", gaps)

    def test_svg_and_blockout(self):
        P = layout.plan(L)
        s = layout.svg(L, P)
        self.assertTrue(s.startswith("<svg"))
        self.assertIn("not to scale", s)
        with tempfile.TemporaryDirectory() as td:
            out = layout.blockout(L, P, None, pathlib.Path(td) / "b")
            data = json.loads((out / "scene.json").read_text())
            self.assertEqual(len(data["rooms"]), len(L["rooms"]))
            self.assertTrue(data["walls"])
            self.assertTrue((out / "index.html").exists())

    def test_walls_leave_gaps_at_openings(self):
        segs = layout.wall_segments(L)
        # front wall of the foyer (y=0, x 15..21) is split around the door at x=18
        front = [s for s in segs if s["h"] and s["fixed"] == 0 and s["a"] >= 15 and s["b"] <= 21]
        self.assertEqual(len(front), 2)
        self.assertLess(front[0]["b"], 18)
        self.assertGreater(front[1]["a"], 18)


if __name__ == "__main__":
    unittest.main()
