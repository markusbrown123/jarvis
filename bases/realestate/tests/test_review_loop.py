"""Claude + Codex review loop: merge, prompt rewrite, key hygiene, Codex call path. No network, no spend.
    python3 tests/test_review_loop.py
"""
import json, os, pathlib, stat, subprocess, sys, tempfile, unittest
from unittest import mock

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import review_loop as rl  # noqa: E402
import transitions  # noqa: E402
from PIL import Image  # noqa: E402

FIXTURE = HERE / "fixtures" / "review-demo-claude.json"


def claude_doc():
    return json.loads(FIXTURE.read_text())


def codex_ok(verdict="fail", issues=(), claude_verdicts=(), summary="s"):
    return {"status": "ok", "answer": {"verdict": verdict, "summary": summary, "issues": list(issues),
                                       "claude_verdicts": list(claude_verdicts)}}


def xi(kind, t0, t1, sev="high", same_as="", what="x", objects=()):
    return {"kind": kind, "t_start": t0, "t_end": t1, "severity": sev, "what": what,
            "objects": list(objects), "same_as": same_as}


class Merge(unittest.TestCase):
    def setUp(self):
        self.c8 = claude_doc()["transitions"]["8"]

    def test_agreement_both_reviewers(self):
        cx = codex_ok(claude_verdicts=[{"id": i, "verdict": "agree", "note": ""} for i in ("c1", "c2", "c3")])
        m = rl.merge_transition(self.c8, cx)
        self.assertEqual({i["source"] for i in m["issues"]}, {"both"})
        self.assertEqual(m["verdict"], "fail")
        self.assertEqual(m["needs_look"], [])

    def test_codex_only_issue_is_added_and_flagged(self):
        cx = codex_ok(issues=[xi("light_drift", 1.0, 2.0, "medium", what="colour shifts warm")],
                      claude_verdicts=[{"id": i, "verdict": "agree", "note": ""} for i in ("c1", "c2", "c3")])
        m = rl.merge_transition(self.c8, cx)
        only = [i for i in m["issues"] if i["source"] == "codex"]
        self.assertEqual([i["kind"] for i in only], ["light_drift"])
        self.assertEqual(m["needs_look"], [only[0]["id"]])

    def test_same_event_is_not_duplicated_and_takes_the_higher_severity(self):
        c = {"verdict": "minor", "issues": [{"id": "c1", "kind": "spawn", "t": [1.0, 1.4], "severity": "low", "what": "a"}]}
        cx = codex_ok("minor", [xi("spawn", 1.2, 1.5, "high", same_as="c1")])
        m = rl.merge_transition(c, cx)
        self.assertEqual(len(m["issues"]), 1)
        self.assertEqual((m["issues"][0]["source"], m["issues"][0]["severity"]), ("both", "high"))
        self.assertEqual(m["verdict"], "fail")

    def test_overlap_matches_without_same_as(self):
        c = {"verdict": "minor", "issues": [{"id": "c1", "kind": "morph", "t": [2.0, 2.4], "severity": "medium", "what": "a"}]}
        m = rl.merge_transition(c, codex_ok("minor", [xi("morph", 2.3, 2.6, "medium")]))
        self.assertEqual(len(m["issues"]), 1)

    def test_disputed_still_counts_but_needs_a_look(self):
        cx = codex_ok("pass", claude_verdicts=[{"id": "c1", "verdict": "disagree", "note": "pool is the same"},
                                                {"id": "c2", "verdict": "agree", "note": ""},
                                                {"id": "c3", "verdict": "agree", "note": ""}])
        m = rl.merge_transition(self.c8, cx)
        d = [i for i in m["issues"] if i["source"] == "disputed"]
        self.assertEqual([i["claude_id"] for i in d], ["c1"])
        self.assertIn("c1", m["needs_look"])
        self.assertEqual(m["verdict"], "fail")

    def test_worst_verdict_wins_and_codex_can_fail_a_clip_claude_passed(self):
        m = rl.merge_transition({"verdict": "pass", "score": 8, "issues": []},
                                codex_ok("fail", [xi("vanish", 1, 2, "high", objects=["lamp"])]))
        self.assertEqual(m["verdict"], "fail")
        self.assertEqual(m["score_cap"], 6)
        self.assertEqual(m["score"], 6)

    def test_codex_unavailable_falls_back_to_claude_alone(self):
        for codex in (None, {"status": "not-signed-in", "why": "not signed in"}):
            m = rl.merge_transition(self.c8, codex)
            self.assertEqual({i["source"] for i in m["issues"]}, {"claude"})
            self.assertEqual(m["verdict"], "fail")
            self.assertEqual(m["codex_verdict"], None)

    def test_junk_from_codex_is_ignored(self):
        cx = codex_ok(issues=[{"kind": "banana", "t_start": 1}, xi("morph", 9, 8, "weird")])
        m = rl.merge_transition({"verdict": "pass", "issues": []}, cx)
        self.assertEqual(len(m["issues"]), 1)
        self.assertEqual((m["issues"][0]["t0"], m["issues"][0]["t1"], m["issues"][0]["severity"]), (8.0, 9.0, "medium"))


class Rewrite(unittest.TestCase):
    def plan(self):
        claude = claude_doc()
        comb = rl.merge_all(claude, pathlib.Path("/nonexistent"))
        return claude, comb, rl.rewrite_all(claude, comb, json.loads(rl.TEMPLATES.read_text()))

    def test_every_prompt_passes_the_existing_prompt_gate(self):
        _, _, plan = self.plan()
        for n, r in plan["transitions"].items():
            if r.get("prompt"):
                self.assertEqual(transitions.prompt_problems(r["prompt"]), [], n)

    def test_templates_fill_and_pass_the_prompt_gate(self):
        spec = json.loads(rl.TEMPLATES.read_text())
        for key, tpl in spec["templates"].items():
            text = rl.fill(tpl, {s: f"thing {s}" for s in tpl["slots"]})
            self.assertEqual(transitions.prompt_problems(text), [], key)
        for kind, f in spec["fixes"].items():
            for s in (f["plain"], f["with"].format(objects="a pool")):
                self.assertEqual(transitions.ZOOMY.search(s), None, kind)

    def test_reprompt_uses_template_and_names_the_objects(self):
        _, _, plan = self.plan()
        r = plan["transitions"]["4"]
        self.assertEqual((r["action"], r["built_from"]), ("reprompt", "template"))
        self.assertIn("fireplace wall", r["prompt"])
        self.assertIn("gold pendants", r["prompt"])
        self.assertIn("Nothing new appears", r["prompt"])
        self.assertEqual((r["duration_s"], r["credits"]), (5, 6.25))

    def test_no_slots_keeps_the_previous_prompt_and_appends_fixes(self):
        _, _, plan = self.plan()
        r = plan["transitions"]["5"]
        self.assertEqual(r["built_from"], "previous prompt")
        self.assertTrue(r["prompt"].startswith("Eye-level steadicam walk"))
        self.assertIn("dark doorway", r["prompt"])

    def test_incompatible_pair_is_never_reprompted_or_priced(self):
        _, _, plan = self.plan()
        r = plan["transitions"]["8"]
        self.assertEqual(r["action"], "whip_or_cut")
        self.assertNotIn("prompt", r)
        self.assertNotIn("credits", r)
        self.assertEqual(r["clean_window_s"], [0.0, 2.4])

    def test_second_try_changes_the_pair_instead_of_buying_a_third(self):
        claude = claude_doc()
        claude["transitions"]["6"]["tries"] = 2
        comb = rl.merge_all(claude, pathlib.Path("/nonexistent"))
        plan = rl.rewrite_all(claude, comb, json.loads(rl.TEMPLATES.read_text()))
        self.assertEqual(plan["transitions"]["6"]["action"], "change_pair")

    def test_clean_clips_are_kept_and_the_plan_is_a_dry_run(self):
        claude = {"listing": "x", "transitions": {"1": {"pair": "a -> b", "verdict": "pass", "issues": []}}}
        comb = rl.merge_all(claude, pathlib.Path("/nonexistent"))
        plan = rl.rewrite_all(claude, comb, json.loads(rl.TEMPLATES.read_text()))
        self.assertEqual(plan["transitions"]["1"]["action"], "keep")
        self.assertEqual((plan["dry_run"], plan["paid"], plan["quote_credits"]), (True, False, 0))

    def test_quote_is_the_sum_of_reprompts(self):
        _, _, plan = self.plan()
        n = sum(1 for r in plan["transitions"].values() if r.get("credits"))
        self.assertEqual(plan["quote_credits"], round(6.25 * n, 2))


class Hygiene(unittest.TestCase):
    def test_scrub_removes_keys(self):
        t = "use sk-ant-api03-ABCDEFGH1234 and api_key=abc123 and Bearer abcdefghijklmnop1234 and hf_abcdefghijklmnop1234"
        s = rl.scrub(t)
        for bad in ("sk-ant", "abc123", "abcdefghijklmnop1234"):
            self.assertNotIn(bad, s)

    def test_codex_prompt_has_frames_and_issues_but_no_keys(self):
        entry = claude_doc()["transitions"]["8"]
        entry["prompt"] += " token: SECRETVALUE123"
        rows = [{"t": 0.0, "to_start": 0.84, "to_end": 0.01, "to_prev": None}, {"t": 0.2, "to_start": 0.3, "to_end": 0.02, "to_prev": 0.4}]
        p = rl.build_codex_prompt(8, entry, rows, True, "demo-property")
        self.assertIn("t=0.2s s0.30 e0.02 p0.40", p)
        self.assertIn('"id": "c1"', p)
        self.assertIn("contact sheet", p)
        self.assertNotIn("SECRETVALUE123", p)
        self.assertIn("same_as", p)

    def test_codex_env_passes_no_keys(self):
        with mock.patch.dict(os.environ, {"ANTHROPIC_API_KEY": "k", "OPENAI_API_KEY": "k", "HIGGSFIELD_KEY": "k"}):
            self.assertEqual(set(rl.codex_env()) - {"CODEX_HOME"}, {"PATH", "HOME", "LANG"})


FAKE = """#!/bin/sh
if [ "$1" = "login" ]; then echo "Logged in using ChatGPT"; exit 0; fi
echo "$@" > "@LOG@.args"
env > "@LOG@.env"
cat > "@LOG@.stdin"
cat "@ANSWER@"
"""


class CodexPath(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        self.d = pathlib.Path(self.td.name)
        bin_ = self.d / "bin"
        bin_.mkdir()
        fake = bin_ / "codex"
        self.answer = self.d / "answer.json"
        fake.write_text(FAKE.replace("@LOG@", str(self.d / "log")).replace("@ANSWER@", str(self.answer)))
        fake.chmod(fake.stat().st_mode | stat.S_IEXEC)
        self.work = self.d / "work"
        (self.work / "audit").mkdir(parents=True)
        Image.new("RGB", (64, 36), "gray").save(self.work / "audit" / "t-08-sheet.jpg")
        (self.work / "audit" / "audit.json").write_text(json.dumps(
            {"8": {"rows": [{"t": 0.0, "to_start": 0.8, "to_end": 0.0, "to_prev": None}]}}))
        c = claude_doc()
        c["transitions"] = {"8": c["transitions"]["8"]}
        (self.work / "claude.json").write_text(json.dumps(c))
        self.answer.write_text(json.dumps(codex_ok("fail", [xi("morph", 2.5, 2.9, same_as="c1")],
                                                    [{"id": "c1", "verdict": "agree", "note": "yes"}])["answer"]))
        self.env = {"PATH": f"{bin_}:{os.environ['PATH']}", "OPENAI_API_KEY": "sk-should-not-leak-1234",
                    "ANTHROPIC_API_KEY": "sk-ant-should-not-leak-1234"}

    def tearDown(self):
        self.td.cleanup()

    def run_cli(self, *args):
        return subprocess.run([sys.executable, str(HERE / "review_loop.py"), *args, "--work", str(self.work)],
                              capture_output=True, text=True, env={**os.environ, **self.env})

    def test_full_loop_with_a_fake_codex(self):
        r = self.run_cli("all")
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
        args = (self.d / "log.args").read_text()
        for flag in ("exec", "--sandbox read-only", "--ephemeral", "approval_policy", "-i", "t-08-sheet.jpg"):
            self.assertIn(flag, args)
        env = (self.d / "log.env").read_text()
        self.assertNotIn("should-not-leak", env)
        self.assertNotIn("API_KEY", env)
        self.assertIn("c1", (self.d / "log.stdin").read_text())
        comb = json.loads((self.work / "combined.json").read_text())
        self.assertEqual(comb["codex_status"], "ok")
        self.assertEqual(comb["transitions"]["8"]["issues"][0]["source"], "both")
        self.assertTrue((self.work / "combined.md").exists())
        plan = json.loads((self.work / "next-prompts.json").read_text())
        self.assertEqual((plan["dry_run"], plan["paid"]), (True, False))

    def test_text_only_attaches_no_image(self):
        self.run_cli("codex", "--images", "no")
        self.assertNotIn("-i ", (self.d / "log.args").read_text())

    def test_unparseable_answer_degrades_to_claude_alone(self):
        self.answer.write_text("I think it is fine.")
        self.assertEqual(self.run_cli("all").returncode, 0)
        comb = json.loads((self.work / "combined.json").read_text())
        self.assertTrue(comb["codex_status"].startswith("partial"))
        self.assertEqual({i["source"] for i in comb["transitions"]["8"]["issues"]}, {"claude"})

    def test_dry_run_never_calls_codex(self):
        r = self.run_cli("codex", "--dry-run")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertFalse((self.d / "log.args").exists())
        self.assertTrue((self.work / "codex" / "t-08.prompt.txt").exists())

    def test_not_signed_in_is_not_an_error(self):
        pathlib.Path(self.d / "bin" / "codex").write_text('#!/bin/sh\necho "API key configured"\n')
        r = self.run_cli("all")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("not signed in", r.stdout)
        comb = json.loads((self.work / "combined.json").read_text())
        self.assertEqual(comb["transitions"]["8"]["codex_status"], "not-signed-in")

    def test_listing_next_gets_new_prompts_and_original_is_untouched(self):
        c = claude_doc()
        (self.work / "claude.json").write_text(json.dumps({**c, "transitions": {"4": c["transitions"]["4"]}}))
        listing = HERE / "out" / "demo-property" / "listing.json"
        if not listing.exists():
            self.skipTest("demo listing not present")
        before = listing.read_text()
        self.assertEqual(self.run_cli("all", "--listing", str(listing)).returncode, 0)
        nxt = json.loads((self.work / "listing-next.json").read_text())
        self.assertIn("fireplace wall", nxt["shots"][4]["prompt"])
        self.assertEqual(listing.read_text(), before)


if __name__ == "__main__":
    unittest.main()
