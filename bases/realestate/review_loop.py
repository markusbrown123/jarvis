#!/usr/bin/env python3
"""Two-reviewer continuity loop for walkthrough clips: Claude + Codex -> one list -> next prompt.

The loop (WALKTHROUGH_METHOD.md section 14), every step free:

    frames   extract frames and contact sheets per clip      (audit_transitions.py, ffmpeg)
    (Claude) looks at every sheet and writes claude.json: per transition, the issues
             (spawn, vanish, morph, layout_jump, ...) with time, severity, objects
    codex    Codex independently reviews the SAME frames and Claude's issue list
    merge    one combined list; either reviewer's issue counts; worst verdict wins
    rewrite  next Higgsfield prompt per transition from prompt_templates.json
             plus one fix sentence per issue kind (dry run: nothing is bought)

    python3 review_loop.py frames  --listing L.json --photos DIR --clips DIR --work W
    python3 review_loop.py codex   --work W [--dry-run] [--images auto|yes|no] [--only 4,8]
    python3 review_loop.py merge   --work W
    python3 review_loop.py rewrite --work W [--listing L.json]
    python3 review_loop.py all     --work W [--listing L.json] [--dry-run]

Codex runs through the OpenAI Codex CLI exactly like JARVIS's consult_chatgpt tool: read-only
sandbox, no approvals, an empty scratch folder, a trimmed environment (no keys are passed in or
read), Markus's own ChatGPT sign-in. It answers text only. If it is missing or not signed in
the loop carries on with Claude's list alone and says so. Nothing here calls Higgsfield.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
TEMPLATES = HERE / "prompt_templates.json"
USD_PER_CREDIT = float(os.environ.get("HF_USD_PER_CREDIT") or 0.049)
CREDITS_PER_SEC = {"std": 1.0, "pro": 1.25}

KINDS = ["spawn", "vanish", "morph", "layout_jump", "smear", "zoom_read", "light_drift", "seam_pop"]
HARD_KINDS = {"spawn", "vanish", "morph", "layout_jump", "smear"}
GEOMETRY_KINDS = {"spawn", "vanish", "morph", "layout_jump"}
SEV = {"low": 1, "medium": 2, "high": 3}
VERDICT = {"pass": 0, "minor": 1, "fail": 2}
ROUND_TIMEOUT_S = 150
LOGIN_COMMAND = "codex login"

RULES = """You are a second reviewer for JARVIS, Markus's assistant, checking AI-generated real estate camera-move clips.
Answer from the material given: do not run commands, read other files or browse. You cannot and must not send, post, deploy, pay or trade anything.
Markus's rule: one real camera in one real space. Nothing may spawn, vanish or morph, and the room layout may not jump. A clip that reads as a zoom or a dissolve fails."""

CODEX_SCHEMA = {
    "type": "object", "additionalProperties": False,
    "required": ["verdict", "summary", "issues", "claude_verdicts"],
    "properties": {
        "verdict": {"type": "string", "enum": list(VERDICT)},
        "summary": {"type": "string"},
        "issues": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["kind", "t_start", "t_end", "severity", "what", "objects", "same_as"],
            "properties": {
                "kind": {"type": "string", "enum": KINDS},
                "t_start": {"type": "number"}, "t_end": {"type": "number"},
                "severity": {"type": "string", "enum": list(SEV)},
                "what": {"type": "string"},
                "objects": {"type": "array", "items": {"type": "string"}},
                "same_as": {"type": "string"}}}},
        "claude_verdicts": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["id", "verdict", "note"],
            "properties": {"id": {"type": "string"},
                           "verdict": {"type": "string", "enum": ["agree", "disagree", "unsure"]},
                           "note": {"type": "string"}}}},
    },
}

# --- never let a key into a prompt -------------------------------------------
SECRETS = [
    re.compile(r"\bsk-[A-Za-z0-9_\-]{8,}"),
    re.compile(r"\b(?:hf|ghp|gho|xox[abp])[_\-][A-Za-z0-9_\-]{12,}"),
    re.compile(r"\bAKIA[0-9A-Z]{12,}\b"),
    re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._\-]{12,}"),
    re.compile(r"(?i)\b(api[_-]?key|secret|token|password)\b\s*[:=]\s*\S+"),
]


def scrub(text: str) -> str:
    for rx in SECRETS:
        text = rx.sub("[removed]", text)
    return text


# --- issues ------------------------------------------------------------------
def norm_issue(raw: dict, fallback_id: str) -> dict | None:
    kind = raw.get("kind")
    if kind not in KINDS:
        return None
    t = raw.get("t")
    t0 = raw.get("t_start", t[0] if isinstance(t, (list, tuple)) and t else 0.0)
    t1 = raw.get("t_end", t[-1] if isinstance(t, (list, tuple)) and t else t0)
    try:
        t0, t1 = float(t0), float(t1)
    except (TypeError, ValueError):
        t0 = t1 = 0.0
    if t1 < t0:
        t0, t1 = t1, t0
    sev = raw.get("severity") if raw.get("severity") in SEV else "medium"
    return {"id": str(raw.get("id") or fallback_id), "kind": kind, "t0": round(t0, 2), "t1": round(t1, 2),
            "severity": sev, "what": str(raw.get("what") or "").strip(),
            "objects": [str(o) for o in raw.get("objects") or []], "same_as": str(raw.get("same_as") or "")}


def issues_of(entry: dict, prefix: str) -> list[dict]:
    out = []
    for i, raw in enumerate(entry.get("issues") or [], 1):
        it = norm_issue(raw, f"{prefix}{i}")
        if it:
            out.append(it)
    return out


def near(a: dict, b: dict, gap: float = 0.5) -> bool:
    return a["t0"] <= b["t1"] + gap and b["t0"] <= a["t1"] + gap


# --- merge -------------------------------------------------------------------
def merge_transition(claude: dict, codex: dict | None) -> dict:
    """claude: one entry of claude.json. codex: {"status": "ok"|..., "answer": {...}} or None."""
    cis = issues_of(claude, "c")
    ok = bool(codex and codex.get("status") == "ok")
    ans = (codex or {}).get("answer") or {}
    xis = [i for i in (norm_issue(x, f"x{n}") for n, x in enumerate(ans.get("issues") or [], 1)) if i] if ok else []
    verdicts = {str(v.get("id")): v for v in ans.get("claude_verdicts") or []} if ok else {}

    linked: dict[str, dict] = {}
    for x in xis:
        target = next((c for c in cis if c["id"] == x["same_as"]), None)
        if target is None:
            target = next((c for c in cis if c["id"] not in linked and c["kind"] == x["kind"] and near(c, x)), None)
        if target is not None and verdicts.get(target["id"], {}).get("verdict") != "disagree" and target["id"] not in linked:
            linked[target["id"]] = x
    claimed = {id(x) for x in linked.values()}

    combined = []
    for c in cis:
        v = verdicts.get(c["id"], {})
        x = linked.get(c["id"])
        if ok and v.get("verdict") == "disagree":
            source = "disputed"
        elif ok and (x or v.get("verdict") == "agree"):
            source = "both"
        else:
            source = "claude"
        sev = c["severity"] if not x else max(c["severity"], x["severity"], key=SEV.get)
        combined.append({**c, "severity": sev, "source": source, "claude_id": c["id"],
                         "codex_note": (v.get("note") or (x or {}).get("what") or "") if ok else ""})
    for x in xis:
        if id(x) not in claimed:
            combined.append({**x, "source": "codex", "claude_id": None, "codex_note": ""})
    combined.sort(key=lambda i: (i["t0"], -SEV[i["severity"]]))

    cv = claude.get("verdict") if claude.get("verdict") in VERDICT else None
    xv = ans.get("verdict") if ok and ans.get("verdict") in VERDICT else None
    derived = "fail" if any(i["severity"] == "high" for i in combined) else ("minor" if combined else "pass")
    verdict = max([v for v in (cv, xv, derived) if v], key=VERDICT.get)

    score = claude.get("score")
    cap = None
    if any(i["kind"] in HARD_KINDS and SEV[i["severity"]] >= 2 for i in combined):
        cap = 6
        if isinstance(score, (int, float)):
            score = min(score, cap)
    needs_look = [i["id"] for i in combined
                  if i["source"] in ("disputed", "codex") and SEV[i["severity"]] >= 2]
    return {"pair": claude.get("pair"), "claude_verdict": cv, "codex_verdict": xv,
            "codex_status": (codex or {}).get("status", "not-run"), "codex_why": (codex or {}).get("why", ""),
            "verdict": verdict, "score": score, "score_cap": cap,
            "codex_summary": ans.get("summary", "") if ok else "", "issues": combined, "needs_look": needs_look}


def merge_all(claude: dict, codex_dir: pathlib.Path) -> dict:
    out = {"listing": claude.get("listing"), "transitions": {}}
    for n, entry in sorted((claude.get("transitions") or {}).items(), key=lambda kv: int(kv[0])):
        f = codex_dir / f"t-{int(n):02d}.json"
        codex = json.loads(f.read_text()) if f.exists() else None
        out["transitions"][str(int(n))] = merge_transition(entry, codex)
    states = {t["codex_status"] for t in out["transitions"].values()}
    out["codex_status"] = "ok" if states == {"ok"} else ("not-run" if states <= {"not-run"} else "partial: " + ", ".join(sorted(states)))
    return out


def combined_md(comb: dict) -> str:
    lines = [f"# Combined continuity list: {comb.get('listing') or ''}", "",
             f"Codex: {comb['codex_status']}. Either reviewer's issue counts; the worst verdict wins. "
             "`needs look` = Codex-only or disputed: view the fine frames before spending on it.", ""]
    for n, t in comb["transitions"].items():
        capnote = f", capped at {t['score_cap']}" if t["score_cap"] else ""
        lines += [f"## t-{int(n):02d} {t['pair'] or ''} — {t['verdict'].upper()} "
                  f"(Claude {t['claude_verdict']}, Codex {t['codex_verdict'] or t['codex_status']}, score {t['score']}{capnote})", ""]
        if t["codex_summary"]:
            lines += [f"Codex: {t['codex_summary']}", ""]
        if t["issues"]:
            lines += ["| time | kind | severity | who | what |", "|---|---|---|---|---|"]
            for i in t["issues"]:
                flag = " (needs look)" if i["id"] in t["needs_look"] else ""
                lines.append(f"| {i['t0']:.1f}-{i['t1']:.1f} s | {i['kind']} | {i['severity']} | {i['source']}{flag} | "
                             f"{i['what'].replace('|', '/')} |")
            lines.append("")
        else:
            lines += ["No issues from either reviewer.", ""]
    return "\n".join(lines)


# --- codex -------------------------------------------------------------------
def codex_env() -> dict:
    path = f"{os.environ.get('PATH', '')}:/opt/homebrew/bin:/usr/local/bin"
    env = {"PATH": path, "HOME": os.environ.get("HOME", ""), "LANG": os.environ.get("LANG", "en_US.UTF-8")}
    if os.environ.get("CODEX_HOME"):
        env["CODEX_HOME"] = os.environ["CODEX_HOME"]
    return env


def codex_state() -> str:
    """ready | not-signed-in | missing, the same test consult_chatgpt uses."""
    try:
        r = subprocess.run(["codex", "login", "status"], env=codex_env(), capture_output=True, text=True, timeout=15)
    except FileNotFoundError:
        return "missing"
    except subprocess.TimeoutExpired:
        return "not-signed-in"
    return "ready" if re.search(r"logged in using chatgpt", r.stdout + "\n" + r.stderr, re.I) else "not-signed-in"


def codex_exec(prompt: str, images: list[pathlib.Path], timeout: int = ROUND_TIMEOUT_S) -> dict:
    scratch = pathlib.Path(tempfile.mkdtemp(prefix="jarvis-review-"))
    try:
        schema = scratch / "schema.json"
        schema.write_text(json.dumps(CODEX_SCHEMA))
        base = ["--sandbox", "read-only", "--ephemeral", "--skip-git-repo-check", "--color", "never",
                "--cd", str(scratch), "-c", 'approval_policy="never"']
        img = [a for p in images for a in ("-i", str(p))]
        last = {"ok": False, "why": "not run"}
        for use_schema in (True, False):
            args = ["codex", "exec", *img, *base, *(["--output-schema", str(schema)] if use_schema else []), "-"]
            try:
                r = subprocess.run(args, input=prompt, env=codex_env(), cwd=scratch, capture_output=True,
                                   text=True, timeout=timeout)
            except FileNotFoundError:
                return {"ok": False, "why": "codex is not installed"}
            except subprocess.TimeoutExpired:
                return {"ok": False, "why": f"no answer within {timeout} seconds"}
            if r.returncode == 0 and r.stdout.strip():
                return {"ok": True, "text": r.stdout.strip()}
            denied = re.search(r"\b401\b|unauthori[sz]ed|log ?in", r.stderr or "", re.I)
            last = {"ok": False, "why": "not signed in" if denied else f"codex exited {r.returncode}"}
            if denied:
                break
        return last
    finally:
        shutil.rmtree(scratch, ignore_errors=True)


def parse_answer(text: str) -> dict | None:
    blobs = [text] + re.findall(r"\{.*\}", text, re.S)
    for b in blobs:
        try:
            d = json.loads(b)
        except ValueError:
            continue
        if isinstance(d, dict) and d.get("verdict") in VERDICT:
            d["issues"] = [x for x in d.get("issues") or [] if isinstance(x, dict)]
            d["claude_verdicts"] = [x for x in d.get("claude_verdicts") or [] if isinstance(x, dict)]
            d["summary"] = str(d.get("summary") or "")
            return d
    return None


def frame_table(rows: list[dict]) -> str:
    out = []
    for r in rows:
        prev = "" if r.get("to_prev") is None else f" p{r['to_prev']:.2f}"
        out.append(f"t={r['t']:.1f}s s{r['to_start']:.2f} e{r['to_end']:.2f}{prev}")
    return "\n".join(out)


def build_codex_prompt(n: int, entry: dict, rows: list[dict], with_images: bool, listing: str | None) -> str:
    cis = issues_of(entry, "c")
    claude_list = [{"id": c["id"], "kind": c["kind"], "time_s": [c["t0"], c["t1"]], "severity": c["severity"],
                    "what": c["what"], "objects": c["objects"]} for c in cis]
    gate = entry.get("pair_gate") or {}
    sheet = ("The attached image is the contact sheet: frames in reading order, each tile labelled with its time and "
             "SSIM numbers. Look at every tile." if with_images else
             "No image is attached. Judge from the frame numbers and the description of the pair below, and say so "
             "in your summary if that is not enough to be sure.")
    body = f"""{RULES}

Transition t-{n:02d} of listing {listing or 'unknown'}: {entry.get('pair') or ''}. Camera move: {entry.get('move') or 'forward'}.
Prompt used for the clip:
{entry.get('prompt') or '(not recorded)'}

{sheet}
Per-frame numbers (s = SSIM to the start still, e = to the end still, p = to the previous frame; a long fall in s AND e
with a low p is the model inventing a path):
{frame_table(rows)}

Pair facts (declared geometry, may be estimated): {json.dumps(gate) if gate else 'none recorded'}

Issue kinds: spawn (an object or feature appears from nothing), vanish (one disappears), morph (one changes shape,
material, count or position), layout_jump (the room layout or camera distance jumps), smear (ghosting, dissolve, blur),
zoom_read (reads as a zoom or pan, no parallax), light_drift, seam_pop (the clip ends far from its end still).

Claude's issue list for this clip (each has an id):
{json.dumps(claude_list, indent=1)}

Do two things.
1. Review the clip yourself first and list every issue you find, whether or not Claude listed it. For an issue that is
   the same event as one of Claude's, set same_as to that id, otherwise use an empty string. Give time in seconds,
   severity (high = a spawn, vanish, morph or jump a viewer would notice), and the objects involved.
2. Then give a verdict on each of Claude's ids: agree, disagree (say why: what is actually on screen), or unsure.
Finally give an overall verdict: pass, minor or fail. Reply with the JSON object only."""
    return scrub(body)


def pick_images(audit: pathlib.Path, n: int) -> list[pathlib.Path]:
    return [p for p in (audit / f"t-{n:02d}-sheet.jpg", audit / f"t-{n:02d}-fine.jpg") if p.exists()]


def cmd_codex(a) -> int:
    work = pathlib.Path(a.work)
    claude = json.loads(pathlib.Path(a.claude or work / "claude.json").read_text())
    audit = pathlib.Path(a.audit or work / "audit")
    audit_json = json.loads((audit / "audit.json").read_text()) if (audit / "audit.json").exists() else {}
    only = {int(x) for x in a.only.split(",")} if a.only else None
    use_images = {"yes": True, "no": False, "auto": bool(claude.get("synthetic"))}[a.images]
    out = work / "codex"
    out.mkdir(parents=True, exist_ok=True)
    state = "dry-run" if a.dry_run else codex_state()
    if state in ("missing", "not-signed-in"):
        msg = ("The Codex CLI is not installed (brew install codex)." if state == "missing" else
               f"Codex is not signed in to ChatGPT. Markus runs `{LOGIN_COMMAND}` himself; JARVIS never handles the login.")
        print(msg + " Carrying on with Claude's list alone.")
    for n_s, entry in sorted((claude.get("transitions") or {}).items(), key=lambda kv: int(kv[0])):
        n = int(n_s)
        if only and n not in only:
            continue
        rows = (audit_json.get(str(n)) or {}).get("rows") or []
        imgs = pick_images(audit, n) if use_images else []
        prompt = build_codex_prompt(n, entry, rows, bool(imgs), claude.get("listing"))
        (out / f"t-{n:02d}.prompt.txt").write_text(prompt + "\n")
        if a.dry_run:
            print(f"t-{n:02d}: prompt written ({len(prompt)} chars, {len(imgs)} image(s)); dry run, Codex not called")
            continue
        if state != "ready":
            rec = {"status": state, "why": state}
        else:
            r = codex_exec(prompt, imgs)
            if not r["ok"]:
                rec = {"status": "failed", "why": r["why"]}
            else:
                ans = parse_answer(r["text"])
                rec = ({"status": "ok", "answer": ans} if ans else
                       {"status": "unparseable", "why": "answer was not the JSON asked for", "raw": r["text"][:4000]})
        rec["images"] = [p.name for p in imgs]
        (out / f"t-{n:02d}.json").write_text(json.dumps(rec, indent=1) + "\n")
        print(f"t-{n:02d}: codex {rec['status']}" + (f" ({rec['why']})" if rec.get("why") else
              f", verdict {rec['answer']['verdict']}, {len(rec['answer']['issues'])} issue(s)"))
    return 0


# --- merge command -----------------------------------------------------------
def cmd_merge(a) -> int:
    work = pathlib.Path(a.work)
    claude = json.loads(pathlib.Path(a.claude or work / "claude.json").read_text())
    comb = merge_all(claude, work / "codex")
    (work / "combined.json").write_text(json.dumps(comb, indent=1) + "\n")
    (work / "combined.md").write_text(combined_md(comb) + "\n")
    for n, t in comb["transitions"].items():
        both = sum(i["source"] == "both" for i in t["issues"])
        print(f"t-{int(n):02d} {t['verdict'].upper():<5} issues {len(t['issues'])} (both {both}, "
              f"claude-only {sum(i['source'] == 'claude' for i in t['issues'])}, "
              f"codex-only {sum(i['source'] == 'codex' for i in t['issues'])}, "
              f"disputed {sum(i['source'] == 'disputed' for i in t['issues'])}) needs look: {len(t['needs_look'])}")
    print(f"wrote {work / 'combined.json'} and combined.md; codex: {comb['codex_status']}")
    return 0


# --- rewrite -----------------------------------------------------------------
def fill(template: dict, slots: dict) -> str | None:
    missing = [s for s in template["slots"] if not slots.get(s)]
    if missing:
        return None
    return template["text"].format(**{s: slots[s] for s in template["slots"]})


def objects_phrase(objs: list[str]) -> str:
    objs = list(dict.fromkeys(o for o in objs if o))
    if not objs:
        return ""
    return objs[0] if len(objs) == 1 else ", ".join(objs[:-1]) + " and " + objs[-1]


def fix_sentences(issues: list[dict], fixes: dict, existing: str) -> list[str]:
    by_kind: dict[str, list[str]] = {}
    for i in issues:
        if i["kind"] in fixes:
            by_kind.setdefault(i["kind"], []).extend(i["objects"])
    out = []
    for kind in KINDS:
        if kind not in by_kind:
            continue
        phrase = objects_phrase(by_kind[kind])
        s = fixes[kind]["with"].format(objects=phrase) if phrase else fixes[kind]["plain"]
        if s[:30].lower() not in existing.lower():
            out.append(s)
    return out


def decide(entry: dict, t: dict) -> tuple[str, str]:
    tries = int(entry.get("tries") or 1)
    kinds = {i["kind"] for i in t["issues"]}
    if t["verdict"] == "pass":
        return "keep", "both reviewers pass it"
    if entry.get("pair_status") == "incompatible":
        return "whip_or_cut", "the pair fails the pair gate; no prompt can join two views that share no geometry (method section 13)"
    if tries >= 2:
        return "change_pair", f"already tried {tries} times; method rule: no third try on the same pair, add a bridge still or cut"
    if kinds and kinds <= {"seam_pop"}:
        return "reseed_start", "only a seam pop: build the next clip from this clip's actual last frame as its start frame"
    return "reprompt", "continuity issues a sharper prompt can address"


def clean_window(t: dict) -> list[float] | None:
    first = min((i["t0"] for i in t["issues"] if SEV[i["severity"]] >= 2 and i["kind"] != "seam_pop"), default=None)
    if first is None or first - 0.1 < 2.0:
        return None
    return [0.0, round(first - 0.1, 2)]


def rewrite_all(claude: dict, comb: dict, spec: dict) -> dict:
    import transitions
    templates, fixes = spec["templates"], spec["fixes"]
    res = {}
    for n, t in comb["transitions"].items():
        entry = (claude.get("transitions") or {}).get(n) or {}
        action, why = decide(entry, t)
        prev = entry.get("prompt") or ""
        dur = min(int(entry.get("duration") or 5), 5)
        mode = entry.get("mode") or "pro"
        rec = {"pair": t["pair"], "action": action, "why": why, "verdict": t["verdict"],
               "issue_ids": [i["id"] for i in t["issues"]], "clean_window_s": clean_window(t)}
        if action == "reprompt":
            tpl = templates.get(entry.get("template") or "")
            base = fill(tpl, entry.get("slots") or {}) if tpl else None
            how = "template" if base else "previous prompt"
            base = base or prev
            if not base:
                rec.update(action="needs_input", why="no template slots and no previous prompt recorded")
            else:
                extra = fix_sentences(t["issues"], fixes, base)
                prompt = (base.rstrip() + " " + " ".join(extra)).strip()
                problems = transitions.prompt_problems(prompt)
                rec.update(prompt=prompt, built_from=how, fixes_added=len(extra), duration_s=dur, mode=mode,
                           credits=round(CREDITS_PER_SEC[mode] * dur, 2), problems=problems)
                rec["usd"] = round(rec["credits"] * USD_PER_CREDIT, 2)
        elif action == "reseed_start":
            rec.update(prompt=prev, duration_s=dur, mode=mode, credits=round(CREDITS_PER_SEC[mode] * dur, 2))
            rec["usd"] = round(rec["credits"] * USD_PER_CREDIT, 2)
        res[n] = rec
    paid = [r for r in res.values() if r.get("credits")]
    credits = round(sum(r["credits"] for r in paid), 2)
    return {"dry_run": True, "paid": False, "listing": comb.get("listing"),
            "quote_credits": credits, "quote_usd": round(credits * USD_PER_CREDIT, 2),
            "quote_note": "arithmetic from the Higgsfield price table (pro 1.25 credits per second); confirm with the free "
                          "`transitions.py plan` quote before asking Markus for a yes and a cap",
            "gate": "Nothing is bought. After Markus says yes with a stated cap: python3 transitions.py run --listing "
                    "<listing-next.json> --photos DIR --max-credits <cap> --cap-usd <cap> --go",
            "transitions": res}


def cmd_rewrite(a) -> int:
    work = pathlib.Path(a.work)
    claude = json.loads(pathlib.Path(a.claude or work / "claude.json").read_text())
    comb = json.loads((work / "combined.json").read_text())
    plan = rewrite_all(claude, comb, json.loads(TEMPLATES.read_text()))
    (work / "next-prompts.json").write_text(json.dumps(plan, indent=1) + "\n")
    for n, r in plan["transitions"].items():
        print(f"t-{int(n):02d} {r['action']:<12} {r['why']}" + (f" | {r['credits']:g} credits" if r.get("credits") else ""))
        if r.get("problems"):
            print(f"      PROMPT PROBLEMS: {'; '.join(r['problems'])}")
    if a.listing:
        listing = json.loads(pathlib.Path(a.listing).read_text())
        changed = 0
        for n, r in plan["transitions"].items():
            if r["action"] == "reprompt" and r.get("prompt") and not r.get("problems") and int(n) < len(listing["shots"]):
                listing["shots"][int(n)]["prompt"] = r["prompt"]
                changed += 1
        (work / "listing-next.json").write_text(json.dumps(listing, indent=1) + "\n")
        print(f"wrote {work / 'listing-next.json'} ({changed} new prompt(s)); the original listing is untouched")
    print(f"quote {plan['quote_credits']:g} credits (about ${plan['quote_usd']:.2f}). DRY RUN: nothing was bought.")
    return 0


# --- frames ------------------------------------------------------------------
def cmd_frames(a) -> int:
    work = pathlib.Path(a.work)
    cmd = [sys.executable, str(HERE / "audit_transitions.py"), "--listing", a.listing, "--photos", a.photos,
           "--clips", a.clips, "--out", str(work / "audit"), "--fps", str(a.fps)]
    if a.only:
        cmd += ["--only", a.only]
    return subprocess.run(cmd, cwd=HERE).returncode


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["frames", "codex", "merge", "rewrite", "all"])
    ap.add_argument("--work", required=True, help="working folder: claude.json in, everything else out")
    ap.add_argument("--claude", help="Claude's issue list (default WORK/claude.json)")
    ap.add_argument("--audit", help="audit_transitions output folder (default WORK/audit)")
    ap.add_argument("--listing", help="listing json (frames needs it; rewrite uses it to write listing-next.json)")
    ap.add_argument("--photos")
    ap.add_argument("--clips")
    ap.add_argument("--fps", type=float, default=5.0)
    ap.add_argument("--only", help="comma list of transition numbers")
    ap.add_argument("--dry-run", action="store_true", help="codex: write the prompts only, do not call Codex")
    ap.add_argument("--images", choices=["auto", "yes", "no"], default="auto",
                    help="attach contact sheets to Codex (auto: only when claude.json says synthetic: true)")
    a = ap.parse_args()
    if a.cmd == "frames":
        if not (a.listing and a.photos and a.clips):
            ap.error("frames needs --listing --photos --clips")
        return cmd_frames(a)
    if a.cmd == "codex":
        return cmd_codex(a)
    if a.cmd == "merge":
        return cmd_merge(a)
    if a.cmd == "rewrite":
        return cmd_rewrite(a)
    for step in (cmd_codex, cmd_merge, cmd_rewrite):
        rc = step(a)
        if rc:
            return rc
    return 0


if __name__ == "__main__":
    sys.exit(main())
