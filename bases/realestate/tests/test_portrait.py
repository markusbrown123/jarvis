"""True portrait clips against a stand-in Higgsfield CLI: no spend, no network.
    python3 tests/test_portrait.py
"""
import json, os, pathlib, stat, subprocess, sys, tempfile, types, unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import ledger, motion, transitions  # noqa: E402
import demo_property, portrait  # noqa: E402

FAKE = '''#!/usr/bin/env python3
import json, os, sys, pathlib
a = sys.argv[1:]
log = pathlib.Path(os.environ["FAKE_LOG"])
if a[:2] == ["account", "status"]:
    print("test@example.com - plus plan, 100.0 credits")
elif a[:2] == ["generate", "cost"]:
    print(json.dumps({"credits": 1.5 if a[2] == "nano_banana_2_1" else 6.25}))
elif a[:2] == ["generate", "create"]:
    n = len(log.read_text().splitlines()) if log.exists() else 0
    with log.open("a") as f: f.write(json.dumps(a) + "\\n")
    print(json.dumps([{"id": f"00000000-0000-0000-0000-{n:012d}", "status": "queued"}]))
elif a[:2] == ["generate", "wait"]:
    print(json.dumps({"id": a[2], "status": "completed", "result_url": "file://" + os.environ["FAKE_IMG"]}))
else:
    sys.exit(2)
'''


def shot(f, room, yaw, sees):
    return {"file": f, "room": room, "geo": {"pos": [0, 0], "yaw": yaw, "height": 1.5, "space": "r", "scope": "interior", "sees": sees}}


class T(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.d = pathlib.Path(self.td.name)
        cli = self.d / "higgsfield"
        cli.write_text(FAKE)
        cli.chmod(cli.stat().st_mode | stat.S_IEXEC)
        self.img = self.d / "img.png"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=gray:s=768x1376",
                        "-frames:v", "1", str(self.img)], check=True)
        os.environ.update(FAKE_LOG=str(self.d / "creates.log"), FAKE_IMG=str(self.img))
        motion.HF_CLI = portrait.HF_CLI = transitions.HF_CLI = demo_property.HF_CLI = str(cli)
        motion._cli_ok = None
        ledger.LEDGER = self.d / "spend.jsonl"
        self.stills = self.d / "out" / "stills"
        self.stills.mkdir(parents=True)
        see = ["a", "b", "c"]
        self.listing = {"listing_id": "t", "label": "AI sample", "links": [["r", "r"]], "shots": [
            shot("01.png", "one", 0, see), shot("02.png", "two", 0, see), shot("03.png", "three", 0, see),
            shot("04.png", "four", 0, see)],
            "pair_checks": {str(i): {"verified": True, "basis": "t"} for i in (1, 2, 3)}}
        for n in ("01", "02", "03", "04"):
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=gray:s=1376x768",
                            "-frames:v", "1", str(self.stills / f"{n}.png")], check=True)

    def tearDown(self):
        self.td.cleanup()

    def a(self, **kw):
        base = dict(stills=str(self.stills), pairs="2,3", mode="pro", duration=5, max_credits=0, go=False)
        return types.SimpleNamespace(**{**base, **kw})

    def creates(self):
        p = self.d / "creates.log"
        return [json.loads(x) for x in p.read_text().splitlines()] if p.exists() else []

    def test_stills_needed_are_the_pairs_ends_once_each(self):
        self.assertEqual([s["file"] for s in portrait.shots_for(self.listing, [2, 3])], ["02.png", "03.png", "04.png"])
        with self.assertRaises(ValueError):
            portrait.shots_for(self.listing, [4])

    def test_plan_quotes_and_buys_nothing(self):
        q = portrait.cmd_plan(self.a(), self.listing)
        self.assertEqual((q["stills"], q["clips"], q["total"]), (4.5, 12.5, 17.0))
        self.assertEqual(self.creates(), [])
        self.assertFalse(ledger.LEDGER.exists())

    def test_dry_run_creates_nothing(self):
        portrait.cmd_stills(self.a(max_credits=99), self.listing)
        self.assertEqual(self.creates(), [])

    def test_cap_stops_before_the_next_still_and_every_job_is_logged(self):
        portrait.cmd_stills(self.a(go=True, max_credits=3.0), self.listing)
        self.assertEqual(len(self.creates()), 2)
        rows = ledger.rows()
        self.assertEqual([r["credits"] for r in rows], [1.5, 1.5])
        c = self.creates()[0]
        self.assertEqual(c[c.index("--aspect_ratio") + 1], "9:16")
        self.assertTrue(c[c.index("--image-references") + 1].endswith("02.png"))
        self.assertTrue((self.stills.parent / "portrait" / "stills" / "02.png").exists())
        self.assertFalse((self.stills.parent / "portrait" / "stills" / "04.png").exists())

    def test_rerun_resumes_and_does_not_rebuy(self):
        portrait.cmd_stills(self.a(go=True, max_credits=3.0), self.listing)
        portrait.cmd_stills(self.a(go=True, max_credits=99), self.listing)
        self.assertEqual(len(self.creates()), 3)
        self.assertEqual(len(ledger.rows()), 3)

    def test_portrait_clip_args_ask_for_9x16_and_landscape_is_unchanged(self):
        p = {"prompt": "x", "start": pathlib.Path("a.png"), "end": pathlib.Path("b.png")}
        land = transitions.args(p, "pro", 5)
        self.assertNotIn("--aspect_ratio", land)
        self.assertEqual(land, transitions.args(p, "pro", 5, "16:9"))
        port = transitions.args(p, "pro", 5, "9:16")
        self.assertEqual(port[port.index("--aspect_ratio") + 1], "9:16")

    def test_sheet_and_compare(self):
        portrait.cmd_stills(self.a(go=True, max_credits=99), self.listing)
        self.assertTrue(portrait.cmd_sheet(self.a(), self.listing).exists())
        clips, pclips = self.d / "clips", self.d / "out" / "portrait" / "clips"
        clips.mkdir(), pclips.mkdir(parents=True)
        for dst, size in ((clips, "1280x720"), (pclips, "720x1280")):
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"testsrc=s={size}:d=2:r=30",
                            "-pix_fmt", "yuv420p", str(dst / "t-02.mp4")], check=True)
        portrait.cmd_compare(types.SimpleNamespace(clips=str(clips), portrait_clips=str(pclips), pairs="2"), self.listing)
        both = pclips.parent / "compare" / "t-02-slide-left-portrait-right.mp4"
        self.assertTrue(both.exists())
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height",
                            "-of", "csv=p=0", str(both)], capture_output=True, text=True)
        self.assertEqual(r.stdout.strip(), "1080,960")


if __name__ == "__main__":
    unittest.main()
