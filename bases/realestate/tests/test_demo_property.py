"""Demo-property mode against a stand-in Higgsfield CLI: no spend, no network.
    python3 tests/test_demo_property.py
"""
import json, pathlib, stat, subprocess, sys, tempfile, unittest, types

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import ledger, motion, transitions  # noqa: E402
import demo_property as dp  # noqa: E402

FAKE = '''#!/usr/bin/env python3
import json, os, sys, pathlib
a = sys.argv[1:]
log = pathlib.Path(os.environ["FAKE_LOG"])
if a[:2] == ["account", "status"]:
    print("test@example.com - plus plan, 100.0 credits")
elif a[:2] == ["generate", "cost"]:
    print(json.dumps({"credits": 1.5}))
elif a[:2] == ["generate", "create"]:
    n = len(log.read_text().splitlines()) if log.exists() else 0
    with log.open("a") as f: f.write(json.dumps(a) + "\\n")
    print(json.dumps([{"id": f"00000000-0000-0000-0000-{n:012d}", "status": "queued"}]))
elif a[:2] == ["generate", "wait"]:
    print(json.dumps({"id": a[2], "status": "completed", "result_url": "file://" + os.environ["FAKE_IMG"]}))
else:
    sys.exit(2)
'''


class T(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.d = pathlib.Path(self.td.name)
        cli = self.d / "higgsfield"
        cli.write_text(FAKE)
        cli.chmod(cli.stat().st_mode | stat.S_IEXEC)
        img = self.d / "img.png"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=gray:s=1376x768",
                        "-frames:v", "1", str(img)], check=True)
        import os
        os.environ.update(FAKE_LOG=str(self.d / "creates.log"), FAKE_IMG=str(img))
        motion.HF_CLI = dp.HF_CLI = str(cli)
        motion._cli_ok = None
        ledger.LEDGER = self.d / "spend.jsonl"
        self.out = self.d / "out"
        self.spec = dp.load()

    def tearDown(self):
        self.td.cleanup()

    def a(self, **kw):
        base = dict(out=str(self.out), res="1k", max_credits=0, go=False, only=None, show_prompts=False)
        return types.SimpleNamespace(**{**base, **kw})

    def creates(self):
        p = self.d / "creates.log"
        return [json.loads(x) for x in p.read_text().splitlines()] if p.exists() else []

    def test_spec_is_ten_in_order_and_refs_point_backwards(self):
        ids = [s["id"] for s in self.spec["shots"]]
        self.assertEqual(ids, list(range(1, 11)))
        for s in self.spec["shots"]:
            self.assertTrue(all(r < s["id"] for r in s["refs"]))
            self.assertEqual(bool(s["refs"]), s["id"] > 1)

    def test_every_move_prompt_passes_the_transition_rules(self):
        ps = transitions.pairs(self.spec, self.out / "stills")
        self.assertEqual(len(ps), 9)

    def test_prompts_name_house_and_forbid_people_text(self):
        for s in self.spec["shots"]:
            p = dp.build_prompt(self.spec, s)
            self.assertIn("no people", p)
            self.assertIn("16:9", p)
            self.assertIn("fictional", p)

    def test_dry_run_creates_nothing(self):
        dp.cmd_run(self.a(), self.spec)
        self.assertEqual(self.creates(), [])
        self.assertFalse(ledger.LEDGER.exists())

    def test_cap_stops_before_the_next_still_and_logs_each(self):
        dp.cmd_run(self.a(go=True, max_credits=4.0), self.spec)
        self.assertEqual(len(self.creates()), 2)  # 1.5 + 1.5 = 3, a third would be 4.5 > 4
        rows = ledger.rows()
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["model"], "nano_banana_2_1")
        self.assertEqual(rows[0]["credits"], 1.5)
        self.assertEqual(rows[1]["shot"], "demo-02")
        c1 = self.creates()[1]
        self.assertIn("--image-references", c1)
        self.assertTrue(c1[c1.index("--image-references") + 1].endswith("01-front-exterior.png"))

    def test_rerun_resumes_and_does_not_rebuy(self):
        dp.cmd_run(self.a(go=True, max_credits=4.0), self.spec)
        dp.cmd_run(self.a(go=True, max_credits=100), self.spec)
        self.assertEqual(len(self.creates()), 10)
        self.assertEqual(len(ledger.rows()), 10)

    def test_only_redo_keeps_the_old_file_and_needs_its_refs(self):
        with self.assertRaises(SystemExit):
            dp.cmd_run(self.a(go=True, max_credits=10, only=[4]), self.spec)
        dp.cmd_run(self.a(go=True, max_credits=100), self.spec)
        dp.cmd_run(self.a(go=True, max_credits=2, only=[4]), self.spec)
        self.assertEqual(len(self.creates()), 11)
        self.assertEqual(len(list((self.out / "stills").glob("04-living-room.prev-*.png"))), 1)

    def test_label_and_sheet(self):
        dp.cmd_run(self.a(go=True, max_credits=100), self.spec)
        dp.cmd_label(self.a(), self.spec)
        m = json.loads((self.out / "labelled" / "manifest.json").read_text())
        self.assertEqual(len(m["stills"]), 10)
        self.assertIn("AI-generated", m["label"])
        from PIL import Image
        im = Image.open(self.out / "labelled" / "01-front-exterior.jpg")
        self.assertEqual(im.size, (1376, 768))
        self.assertIn("AI-generated", str(im.getexif().get(0x010E)))
        dp.cmd_sheet(self.a(), self.spec)
        self.assertTrue((self.out / "sheet.jpg").exists())


if __name__ == "__main__":
    unittest.main()
