"""audit_loop: merge, template rewrite, paid gate and reviewer fallbacks. No spend, no network.
    python3 tests/test_audit_loop.py
"""
import json, os, pathlib, stat, subprocess, sys, tempfile, unittest

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import audit_loop as al  # noqa: E402
import transitions  # noqa: E402

OK = {"status": "ok", "reasons": [], "shared": ["a", "b", "c"]}
BAD = {"status": "incompatible", "reasons": ["turn of 70 degrees is over the 45 limit"], "shared": []}


def issue(t, time, obj="pendants", sev="high", conf="high"):
    return {"time_s": time, "end_time_s": time + 0.6, "type": t, "object": obj,
            "what_changed": "x", "severity": sev, "confidence": conf}


def review(issues, score=5, agree=True):
    return {"transition": 5, "score": score, "pair_geometry_agrees": agree, "issues": issues,
            "clean_windows": [{"start_s": 0, "end_s": 1.5}], "summary": "s"}


def listing():
    sh = lambda f, room, space, pos, yaw, sees, move=None: {  # noqa: E731
        "file": f, "room": room, "move": move,
        "geo": {"pos": pos, "yaw": yaw, "height": 1.5, "space": space, "scope": "interior", "sees": sees}}
    return {"listing_id": "t", "address_line": "Test house", "links": [["hall", "living"]],
            "shots": [sh("a.png", "hall", "hall", [0, 0], 0, ["arch", "lamp", "stairs"]),
                      sh("b.png", "living room", "living", [0, 4], 0, ["arch", "sofa", "lamp"], "through"),
                      sh("c.png", "study", "study", [0, 8], 0, ["desk", "sofa"], "forward")]}


class Merge(unittest.TestCase):
    def test_both_reviewers_agreeing_confirms_and_caps_at_six(self):
        c = review([issue("count_change", 2.0)], score=8)
        x = {**review([issue("spawn", 2.4, "stool")], score=7), "first_review_verdicts": []}
        v = al.merge(5, c, x, OK, 1)
        self.assertEqual(v["opinions"], 2)
        self.assertEqual(len(v["confirmed"]), 1)
        self.assertEqual(v["confirmed"][0]["sources"], ["claude", "codex"])
        self.assertEqual(v["score"], 6.0)
        self.assertEqual((v["route"], v["regen_eligible"]), ("prompt", True))

    def test_codex_dispute_leaves_a_medium_issue_unconfirmed(self):
        c = review([issue("morph", 1.0, "arch", "medium", "medium")], score=7)
        x = {**review([], score=8), "first_review_verdicts": [{"index": 0, "verdict": "dispute", "reason": "perspective"}]}
        v = al.merge(5, c, x, OK, 0)
        self.assertEqual(v["confirmed"], [])
        self.assertEqual(v["route"], "pass")

    def test_single_opinion_confirms_only_medium_or_better_with_confidence(self):
        c = review([issue("spawn", 1, "sofa", "low", "high"), issue("vanish", 3, "door", "medium", "medium")], score=6)
        v = al.merge(5, c, None, OK, 0)
        self.assertEqual([m["object"] for m in v["confirmed"]], ["door"])
        self.assertEqual(v["opinions"], 1)

    def test_pair_mismatch_routes_to_new_stills_never_a_prompt(self):
        c = review([issue("pair_mismatch", 2.5, "pool")], score=3, agree=False)
        v = al.merge(8, c, None, OK, 1)
        self.assertEqual((v["route"], v["regen_eligible"]), ("stills", False))

    def test_pair_gate_incompatible_blocks_even_when_issues_are_prompt_type(self):
        v = al.merge(6, review([issue("morph", 2, "island")], 5), None, BAD, 1)
        self.assertEqual((v["route"], v["regen_eligible"]), ("stills", False))

    def test_attempt_ceiling_blocks_paid_regeneration(self):
        v = al.merge(5, review([issue("spawn", 1, "sofa")], 5), None, OK, al.MAX_ATTEMPTS)
        self.assertEqual(v["route"], "prompt")
        self.assertFalse(v["regen_eligible"])
        self.assertIn("paid attempts", v["block_reasons"][0])

    def test_seam_only_is_a_free_edit_fix(self):
        v = al.merge(5, review([issue("seam_jump", 0.1, "join", "medium", "high")], 6), None, OK, 1)
        self.assertEqual((v["route"], v["regen_eligible"]), ("edit", False))

    def test_clean_clip_passes(self):
        v = al.merge(3, review([], 8), None, OK, 1)
        self.assertEqual((v["route"], v["regen_eligible"]), ("pass", False))

    def test_no_reviewer_is_unreviewed(self):
        self.assertEqual(al.merge(3, None, None, OK, 0)["route"], "unreviewed")


class Rewrite(unittest.TestCase):
    def test_segment_prompt_is_built_from_the_listing_and_passes_the_zoom_check(self):
        p, why = al.render_segment(listing(), 1, [issue("count_change", 1, "pendant lights"), issue("spawn", 2, "second sofa")])
        self.assertIsNone(why)
        self.assertIn("travels from the hall to the living room", p)
        self.assertIn("through the existing opening between the hall and the living", p)
        self.assertIn("arch, lamp", p)
        self.assertIn("pendant lights at exactly the same count", p)
        self.assertEqual(transitions.prompt_problems(p), [])
        self.assertLess(len(p), al.MAX_PROMPT_CHARS)

    def test_no_confirmed_opening_is_never_rendered(self):
        p, why = al.render_segment(listing(), 2, [])
        self.assertIsNone(p)
        self.assertIn("no confirmed opening", why)

    def test_aerial_move_is_never_rendered(self):
        l = listing()
        l["shots"][2]["move"] = "up"
        l["shots"][2]["geo"]["space"] = "living"
        p, why = al.render_segment(l, 2, [])
        self.assertIsNone(p)
        self.assertIn("aerial", why)

    def test_full_route_lists_every_room_and_exclusions(self):
        t = al.render_full_route(listing())
        for room in ("hall", "living room", "study"):
            self.assertIn(room, t)
        self.assertIn("NO CONFIRMED OPENING", t)
        self.assertIn("whip pans, blur wipes, zooms, speed ramps", t)
        self.assertNotIn("{{", t)


def shim(d: pathlib.Path, name: str, body: str) -> str:
    p = d / name
    p.write_text("#!/usr/bin/env python3\n" + body)
    p.chmod(p.stat().st_mode | stat.S_IXUSR)
    return str(p)


class Reviewers(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.d = pathlib.Path(self.td.name)
        self.log = al.Log(self.d / "log.jsonl", "t")
        self.ex = {"sheet": str(self.d / "s.jpg"), "dip_frames": [str(self.d / "d.png")], "window": [0, 5]}
        self.pair = {"index": 5, "from": "a", "to": "b", "prompt": "walk", "compat": OK}

    def tearDown(self):
        self.td.cleanup()
        al.CLAUDE_BIN, al.CODEX_BIN = "claude", "codex"

    def test_claude_cli_structured_output_is_parsed(self):
        al.CLAUDE_BIN = shim(self.d, "claude", "import json,sys\nsys.stdin.read()\n"
                             "print(json.dumps({'structured_output': {'transition': 5, 'score': 6, 'pair_geometry_agrees': True,"
                             "'issues': [], 'clean_windows': [], 'summary': 'ok'}, 'total_cost_usd': 0.03}))\n")
        r = al.claude_review(self.ex, self.pair, {"label": "x"}, "sonnet", self.log)
        self.assertEqual(r["score"], 6)
        self.assertIn('"status": "ok"', (self.d / "log.jsonl").read_text())

    def test_codex_signed_out_is_reported_not_crashed(self):
        al.CODEX_BIN = shim(self.d, "codex", "import sys\n"
                            "if '--help' in sys.argv: print('  -i, --image <FILE>...'); sys.exit(0)\n"
                            "sys.stderr.write('ERROR: unexpected status 401 Unauthorized: Incorrect API key provided: sk-ant-abc123\\n'); sys.exit(1)\n")
        ok, why = al.codex_probe(self.log)
        self.assertFalse(ok)
        self.assertIn("codex login", why)
        self.assertNotIn("sk-ant-abc123", why)

    def test_codex_with_images_passes_every_image_and_the_schema(self):
        al.CODEX_BIN = shim(self.d, "codex", "import sys,json\nprompt=sys.stdin.read()\n"
                            "a=sys.argv; out=a[a.index('-o')+1]\nimgs=[a[i+1] for i,x in enumerate(a) if x=='-i']\n"
                            "assert len(imgs)==2 and '--output-schema' in a\n"
                            "json.dump({'transition':5,'score':7,'pair_geometry_agrees':True,'issues':[],'clean_windows':[],"
                            "'summary':'imgs=%d'%len(imgs),'first_review_verdicts':[]}, open(out,'w'))\n")
        r = al.codex_review(self.ex, self.pair, {"label": "x"}, review([]), self.log, self.d)
        self.assertEqual((r["_mode"], r["summary"]), ("images", "imgs=2"))

    def test_codex_falls_back_to_text_when_the_image_call_fails(self):
        al.CODEX_BIN = shim(self.d, "codex", "import sys,json\nsys.stdin.read()\na=sys.argv\n"
                            "if '-i' in a: sys.stderr.write('image input not supported'); sys.exit(1)\n"
                            "json.dump({'transition':5,'score':6,'pair_geometry_agrees':True,'issues':[],'clean_windows':[],"
                            "'summary':'text','first_review_verdicts':[]}, open(a[a.index('-o')+1],'w'))\n")
        r = al.codex_review(self.ex, self.pair, {"label": "x"}, review([]), self.log, self.d)
        self.assertEqual(r["_mode"], "text")


class PaidGate(unittest.TestCase):
    def run_regen(self, run: pathlib.Path, *extra):
        return subprocess.run([sys.executable, str(HERE / "audit_loop.py"), "regen", "--run-dir", str(run), *extra],
                              capture_output=True, text=True)

    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.run = pathlib.Path(self.td.name)
        v = {"regen_eligible": True, "route": "prompt"}
        (self.run / "report.json").write_text(json.dumps({"meta": {"listing": "nope", "photos": "x"},
                                                          "transitions": {"4": v, "5": v}}))

    def tearDown(self):
        self.td.cleanup()

    def test_default_is_a_dry_run(self):
        r = self.run_regen(self.run)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("dry run: nothing bought", r.stdout)

    def test_go_without_approval_is_refused(self):
        r = self.run_regen(self.run, "--go", "--cap-credits", "20")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("no APPROVED.json", r.stderr)

    def test_approval_not_from_markus_is_refused(self):
        (self.run / "APPROVED.json").write_text(json.dumps({"transitions": [4], "cap_credits": 20, "approved_by": "bot", "said": "y"}))
        self.assertIn("refused", self.run_regen(self.run, "--go", "--cap-credits", "20").stderr)

    def test_cap_below_cost_is_refused(self):
        (self.run / "APPROVED.json").write_text(json.dumps({"transitions": [4, 5], "cap_credits": 6.25, "approved_by": "Markus", "said": "yes, cap 6.25"}))
        r = self.run_regen(self.run, "--go", "--cap-credits", "6.25")
        self.assertIn("refused", r.stderr)
        self.assertIn("cap", r.stderr)

    def test_valid_approval_builds_the_transitions_command_and_stays_inside_the_cap(self):
        stub = self.run / "stub.py"
        stub.write_text("import sys,json\nopen(sys.argv[0]+'.args','w').write(json.dumps(sys.argv[1:]))\n")
        (self.run / "APPROVED.json").write_text(json.dumps({"transitions": [4], "cap_credits": 6.25, "approved_by": "Markus",
                                                           "said": "yes, cap 6.25", "allow_unverified": True}))
        env = {**os.environ, "AUDIT_LOOP_TRANSITIONS": str(stub)}
        r = subprocess.run([sys.executable, str(HERE / "audit_loop.py"), "regen", "--run-dir", str(self.run), "--go",
                            "--cap-credits", "6.25"], capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        a = json.loads((self.run / "stub.py.args").read_text())
        self.assertEqual(a[a.index("--only") + 1], "4")
        self.assertEqual(a[a.index("--max-credits") + 1], "6.25")
        self.assertIn("--allow-unverified", a)
        self.assertEqual(a[-1], "--go")


if __name__ == "__main__":
    unittest.main()
