#!/usr/bin/env python3
"""Automated frame-review loop for a walkthrough cut. Nothing here spends Higgsfield credits.

    extract frames at every transition  ->  Claude vision issue list (strict JSON)
    ->  Codex (OpenAI) second opinion on the same images  ->  merged verdict
    ->  next prompt rewritten from prompts/walkthrough_fixed_layout.md + confirmed issues
    ->  markdown report + log  ->  paid-regeneration gate (dry run only).

    python3 audit_loop.py run --cut out/demo-property/cut-kling/walkthrough-16x9.mp4 \
        --listing out/demo-property/listing.json --photos out/demo-property/stills [--only 3,5,8]
    python3 audit_loop.py regen --run-dir out/demo-property/audit-loop/<run>          # dry run
    python3 audit_loop.py regen --run-dir ... --go --cap-credits 12.5                 # needs APPROVED.json

Reviewers: --claude cli (headless `claude -p`, about $0.03 a transition of Claude allowance),
--claude file --claude-findings F.json (a Claude Code session read the frames itself and wrote
the JSON), or skip. --codex auto tries `codex exec -i <images>`; if Codex is signed out it says
so and the verdict is marked single-opinion.
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw

import audit_transitions as at
import ledger
import transitions

HERE = pathlib.Path(__file__).resolve().parent
TEMPLATE = HERE / "prompts" / "walkthrough_fixed_layout.md"
CLAUDE_BIN = os.environ.get("CLAUDE_BIN") or "claude"
CODEX_BIN = os.environ.get("CODEX_BIN") or "codex"
TRANSITIONS_PY = os.environ.get("AUDIT_LOOP_TRANSITIONS") or str(HERE / "transitions.py")
PASS_SCORE = 7.0
MAX_ATTEMPTS = 3          # first buy plus two re-rolls per transition, counted from spend.jsonl
DENSE_FPS = 5
MAX_PROMPT_CHARS = 2000

TYPES = ["spawn", "vanish", "count_change", "morph", "layout_change", "smear", "whip_pan", "blur_wipe",
         "zoom", "speed_ramp", "camera_jump", "aerial_lift", "lighting_shift", "seam_jump", "pair_mismatch"]
TYPE_HELP = {
    "spawn": "an object, opening or fixture appears that was not there and no camera move explains it",
    "vanish": "an object, opening or fixture disappears while still inside the frame",
    "count_change": "the number of repeated things changes (pendants, stools, sofas, columns, panes)",
    "morph": "an opening, wall, window, rail, counter or object changes shape, size or material",
    "layout_change": "the room's arrangement changes (furniture moves, a wall shifts, the room re-lays out)",
    "smear": "ghosting, double images, melting or a half-transparent blend of two views",
    "whip_pan": "a fast rotation of the camera",
    "blur_wipe": "a blur or wipe used as a transition inside the clip",
    "zoom": "a change of field of view or a scale-up of the picture that is not travel through space",
    "speed_ramp": "the camera speed suddenly changes",
    "camera_jump": "the viewpoint teleports or the horizon jumps",
    "aerial_lift": "the camera rises off the ground or drifts like a drone",
    "lighting_shift": "light, colour or time of day changes",
    "seam_jump": "a visible pop at the join with the neighbouring clip",
    "pair_mismatch": "the start and end stills disagree about the property (different wall, pool, ceiling), so the clip morphs one into the other",
}
OBJECT_CHANGE = {"spawn", "vanish", "count_change", "morph", "layout_change", "smear"}
HARD_CAP_TYPES = OBJECT_CHANGE | {"zoom"}          # WALKTHROUGH_METHOD.md section 7: these cap a clip at 6
FAMILY = {**{t: "object" for t in ("spawn", "vanish", "count_change", "morph", "layout_change")},
          **{t: "camera" for t in ("whip_pan", "blur_wipe", "zoom", "speed_ramp", "camera_jump", "aerial_lift")},
          "smear": "smear", "lighting_shift": "light", "seam_jump": "seam", "pair_mismatch": "pair"}
FIX_ROUTE = {t: "prompt" for t in TYPES}
FIX_ROUTE.update(seam_jump="edit", pair_mismatch="stills")

_NUM = {"type": "number"}
_STR = {"type": "string"}
ISSUE_SCHEMA = {"type": "object", "additionalProperties": False,
                "required": ["time_s", "end_time_s", "type", "object", "what_changed", "severity", "confidence"],
                "properties": {"time_s": _NUM, "end_time_s": _NUM, "type": {"type": "string", "enum": TYPES},
                               "object": _STR, "what_changed": _STR,
                               "severity": {"type": "string", "enum": ["low", "medium", "high"]},
                               "confidence": {"type": "string", "enum": ["low", "medium", "high"]}}}
REVIEW_SCHEMA = {"type": "object", "additionalProperties": False,
                 "required": ["transition", "score", "pair_geometry_agrees", "issues", "clean_windows", "summary"],
                 "properties": {"transition": {"type": "integer"}, "score": _NUM,
                                "pair_geometry_agrees": {"type": "boolean"},
                                "issues": {"type": "array", "items": ISSUE_SCHEMA},
                                "clean_windows": {"type": "array", "items": {
                                    "type": "object", "additionalProperties": False,
                                    "required": ["start_s", "end_s"],
                                    "properties": {"start_s": _NUM, "end_s": _NUM}}},
                                "summary": _STR}}
SECOND_SCHEMA = {**REVIEW_SCHEMA,
                 "required": REVIEW_SCHEMA["required"] + ["first_review_verdicts"],
                 "properties": {**REVIEW_SCHEMA["properties"], "first_review_verdicts": {
                     "type": "array", "items": {
                         "type": "object", "additionalProperties": False,
                         "required": ["index", "verdict", "reason"],
                         "properties": {"index": {"type": "integer"},
                                        "verdict": {"type": "string", "enum": ["confirm", "dispute"]},
                                        "reason": _STR}}}}}


# ---------------------------------------------------------------- log and helpers
class Log:
    def __init__(self, path: pathlib.Path, run_id: str):
        self.path, self.run_id = path, run_id
        path.parent.mkdir(parents=True, exist_ok=True)

    def __call__(self, stage: str, **kw) -> None:
        line = {"ts": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
                "run": self.run_id, "stage": stage, **kw}
        with self.path.open("a") as f:
            f.write(json.dumps(line) + "\n")


def which(binary: str) -> str | None:
    return shutil.which(binary) if os.sep not in binary else (binary if os.access(binary, os.X_OK) else None)


def ffprobe_duration(path: pathlib.Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                       capture_output=True, text=True)
    return float(r.stdout.strip())


def segment_windows(cut: pathlib.Path, n_pairs: int, only_indexes: list[int]) -> dict[int, tuple[float, float]]:
    """Start and end second of each transition inside the cut, from edit.json next to it."""
    total = ffprobe_duration(cut)
    ej = cut.parent / "edit.json"
    segs = json.loads(ej.read_text()).get("segments") if ej.exists() else None
    out, t = {}, 0.0
    if segs:
        for s in segs:
            out[int(s["index"])] = (t, min(total, t + float(s["duration_s"])))
            t += float(s["duration_s"])
    else:
        each = total / n_pairs
        out = {i + 1: (i * each, (i + 1) * each) for i in range(n_pairs)}
    return {i: w for i, w in out.items() if not only_indexes or i in only_indexes}


# ---------------------------------------------------------------- stage 1: extract
def extract(cut: pathlib.Path, pair: dict, window: tuple[float, float], step: float, outdir: pathlib.Path,
            prev_last: np.ndarray | None) -> dict:
    t0, t1 = window
    d = (outdir / f"t-{pair['index']:02d}").resolve()
    d.mkdir(parents=True, exist_ok=True)
    for old in d.glob("d-*.png"):
        old.unlink()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{t0:.3f}", "-t", f"{t1 - t0:.3f}", "-i", str(cut),
                    "-vf", f"fps={DENSE_FPS},scale=640:-2", str(d / "d-%03d.png")], check=True)
    files = sorted(d.glob("d-*.png"))
    imgs = [at.cover(Image.open(f).convert("RGB"), 640, 360) for f in files]
    g = [at.gray(i) for i in imgs]
    to_prev = [None] + [at.ssim(g[i], g[i - 1]) for i in range(1, len(g))]
    seam = round(at.ssim(g[0], prev_last), 3) if prev_last is not None else None
    pick = {round(k * step * DENSE_FPS) for k in range(int((t1 - t0) / step) + 1)}
    pick.add(len(imgs) - 1)
    dips = sorted((i for i in range(1, len(g))), key=lambda i: to_prev[i])[:3]
    pick |= set(dips) | {max(0, i - 1) for i in dips}
    pick = sorted(i for i in pick if 0 <= i < len(imgs))
    tiles = [("START STILL", at.cover(Image.open(pair["start"]).convert("RGB"), 640, 360)),
             ("END STILL", at.cover(Image.open(pair["end"]).convert("RGB"), 640, 360))]
    for i in pick:
        lbl = f"cut {t0 + i / DENSE_FPS:.1f}s (clip {i / DENSE_FPS:.1f}s)"
        if to_prev[i] is not None:
            lbl += f" prev-ssim {to_prev[i]:.2f}"
        tiles.append((lbl, imgs[i]))
    cols, tw, th = 3, 480, 270
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw, rows * (th + 16)), (20, 20, 20))
    dr = ImageDraw.Draw(sheet)
    for n, (lbl, im) in enumerate(tiles):
        x, y = (n % cols) * tw, (n // cols) * (th + 16)
        sheet.paste(im.resize((tw, th), Image.LANCZOS), (x, y + 16))
        dr.text((x + 3, y + 2), lbl, fill=(255, 255, 0))
    sheet_path = d / "sheet.jpg"
    sheet.save(sheet_path, quality=88)
    dip_files = []
    for i in dips:
        p = d / f"dip-{t0 + i / DENSE_FPS:.1f}s.png"
        imgs[i].save(p)
        dip_files.append(str(p))
    for f in files:
        f.unlink()
    return {"index": pair["index"], "window": [round(t0, 2), round(t1, 2)], "sheet": str(sheet_path),
            "dip_frames": dip_files, "seam_ssim_to_previous_clip": seam,
            "min_to_prev": round(min(x for x in to_prev if x is not None), 3) if len(g) > 1 else None,
            "frames_in_sheet": len(pick), "_last_gray": g[-1]}


# ---------------------------------------------------------------- stage 2/3: reviewers
def type_guide() -> str:
    return "\n".join(f"- {t}: {TYPE_HELP[t]}" for t in TYPES)


def review_prompt(ex: dict, pair: dict, ctx: dict, first: dict | None) -> str:
    c = pair["compat"]
    base = f"""You are auditing ONE transition of a real estate AI walkthrough. The video is {ctx['label']}.
Transition {pair['index']}: {pair['from']} -> {pair['to']}. It occupies seconds {ex['window'][0]} to {ex['window'][1]} of the cut.
It was generated by an image-to-video model from a START still and an END still. The contact sheet shows those two stills first, then frames from the clip in time order; each tile is labelled with its time in the cut.
Landmarks both stills declare in view: {', '.join(c.get('shared') or []) or 'unknown'}.
Prompt that was used: {pair['prompt'][:700]}

Judge the clip as a camera walking through ONE fixed building. Report only what a real camera could not produce: objects or openings that appear, vanish, change count, shape or size; layouts that rearrange; ghosting or smearing; whip pans, blur wipes, zooms (scaling the picture instead of travelling), speed ramps, camera jumps, aerial lifts, lighting shifts. Something entering the frame from an edge as the camera moves is NOT an issue. Do not report taste or style. Quote times in seconds of the cut (the tile labels). Look closely at counts (pendants, stools, sofas, columns) and at doorways and window walls.

Issue types:
{type_guide()}

Also decide pair_geometry_agrees: do the START and END stills show one consistent property (same walls, same pool position, same ceiling)? false means no prompt can fix the clip.
score: the 10-point checklist in this project; any invented, vanished or reshaped feature or ghosting caps the clip at 6; below 7 does not ship.
clean_windows: stretches of the cut that are free of issues.
"""
    if first is not None:
        base += ("\nA first reviewer produced this issue list. For each issue give a verdict (confirm or dispute, with the "
                 "index in the list) from your own reading of the same images, and add anything it missed in your own "
                 "issues list.\nFirst review:\n" + json.dumps(first["issues"], indent=1) + "\n")
    return base


def claude_review(ex: dict, pair: dict, ctx: dict, model: str, log: Log) -> dict | None:
    if not which(CLAUDE_BIN):
        log("claude", transition=pair["index"], status="unavailable", detail="claude CLI not found")
        return None
    images = [ex["sheet"], *ex["dip_frames"]]
    prompt = review_prompt(ex, pair, ctx, None) + "\nRead each of these image files with the Read tool, then answer:\n" + "\n".join(images)
    cmd = [CLAUDE_BIN, "-p", "--model", model, "--output-format", "json", "--json-schema", json.dumps(REVIEW_SCHEMA),
           "--tools", "Read", "--allowedTools", "Read", "--permission-mode", "dontAsk", "--strict-mcp-config",
           "--mcp-config", '{"mcpServers":{}}', "--disable-slash-commands", "--setting-sources", "",
           "--no-session-persistence", "--add-dir", str(pathlib.Path(ex["sheet"]).parent)]
    for attempt in (1, 2):
        try:
            r = subprocess.run(cmd, input=prompt, capture_output=True, text=True, timeout=300, cwd=tempfile.gettempdir())
            d = json.loads(r.stdout)
            out = d.get("structured_output")
            if out and not (out.get("score") == 0 and not out.get("issues")):
                log("claude", transition=pair["index"], status="ok", cost_usd=d.get("total_cost_usd"), attempt=attempt)
                (pathlib.Path(ex["sheet"]).parent / "claude-review.json").write_text(json.dumps(out, indent=1))
                return out
            log("claude", transition=pair["index"], status="no-structured-output", attempt=attempt, detail=r.stdout[:300])
        except (subprocess.TimeoutExpired, ValueError, OSError) as e:
            log("claude", transition=pair["index"], status="error", attempt=attempt, detail=str(e)[:300])
    return None


def codex_probe(log: Log) -> tuple[bool, str]:
    """One cheap attempt per run: is Codex signed in with a key OpenAI accepts, and is -i available?"""
    if not which(CODEX_BIN):
        return False, "codex CLI not installed"
    help_out = subprocess.run([CODEX_BIN, "exec", "--help"], capture_output=True, text=True).stdout
    if "--image" not in help_out:
        return False, "this codex has no --image flag"
    try:
        r = subprocess.run([CODEX_BIN, "exec", "--skip-git-repo-check", "-s", "read-only", "--ephemeral", "-"],
                           input="Reply with the single word ok.", capture_output=True, text=True, timeout=75,
                           cwd=tempfile.gettempdir())
    except subprocess.TimeoutExpired:
        return False, "codex probe timed out after 75 s (offline or retrying a bad login)"
    text = (r.stdout + r.stderr)
    if r.returncode != 0:
        m = re.search(r"(401 Unauthorized[^\n]{0,120}|not logged in[^\n]*|Please run[^\n]*)", text, re.I)
        why = m.group(1) if m else text.strip().splitlines()[-1][:160] if text.strip() else f"exit {r.returncode}"
        why = re.sub(r"sk-[A-Za-z0-9*_-]+", "sk-***", why)
        return False, f"codex is not signed in with a working OpenAI login ({why}); run `codex login` (ChatGPT sign-in)"
    return True, "ok"


def codex_review(ex: dict, pair: dict, ctx: dict, first: dict | None, log: Log, work: pathlib.Path) -> dict | None:
    """Second opinion with the images attached; if the image call fails for a non-auth reason, fall back to text only."""
    sch = work / "codex-schema.json"
    sch.write_text(json.dumps(SECOND_SCHEMA))
    prompt = review_prompt(ex, pair, ctx, first)
    images = [ex["sheet"], *ex["dip_frames"]]
    for mode in ("images", "text"):
        outp = work / f"codex-t{pair['index']:02d}-{mode}.json"
        outp.unlink(missing_ok=True)
        cmd = [CODEX_BIN, "exec", "--skip-git-repo-check", "-s", "read-only", "--ephemeral",
               "--output-schema", str(sch), "-o", str(outp)]
        body = prompt if mode == "images" else (
            prompt + "\n(No images could be attached. Work from the first review's structured issue list only and "
            "confirm or dispute each item on plausibility; add nothing you cannot ground in it.)")
        if mode == "images":
            for im in images:
                cmd += ["-i", im]
        cmd.append("-")
        try:
            r = subprocess.run(cmd, input=body, capture_output=True, text=True, timeout=360, cwd=tempfile.gettempdir())
            if r.returncode == 0 and outp.exists():
                out = json.loads(outp.read_text())
                log("codex", transition=pair["index"], status="ok", mode=mode)
                out["_mode"] = mode
                (pathlib.Path(ex["sheet"]).parent / "codex-review.json").write_text(json.dumps(out, indent=1))
                return out
            log("codex", transition=pair["index"], status="error", mode=mode, detail=(r.stderr or r.stdout)[-300:])
        except (subprocess.TimeoutExpired, ValueError, OSError) as e:
            log("codex", transition=pair["index"], status="error", mode=mode, detail=str(e)[:300])
    return None


# ---------------------------------------------------------------- stage 4: merge
def _overlap(a: dict, b: dict, slack: float = 1.0) -> bool:
    return a["time_s"] - slack <= b["end_time_s"] and b["time_s"] - slack <= a["end_time_s"]


def merge(index: int, c: dict | None, x: dict | None, compat: dict, attempts: int) -> dict:
    """One verdict from the two reviews. Claude's list is the spine; Codex confirms, disputes or adds."""
    items: list[dict] = []
    for i, it in enumerate((c or {}).get("issues", [])):
        items.append({**it, "sources": ["claude"], "idx": i})
    verdicts = {v["index"]: v["verdict"] for v in (x or {}).get("first_review_verdicts", [])}
    for it in (x or {}).get("issues", []):
        hit = next((m for m in items if FAMILY[m["type"]] == FAMILY[it["type"]] and _overlap(m, it)), None)
        if hit:
            if "codex" not in hit["sources"]:
                hit["sources"].append("codex")
            hit["severity"] = max(hit["severity"], it["severity"], key=["low", "medium", "high"].index)
        else:
            items.append({**it, "sources": ["codex"], "idx": None})
    for m in items:
        if m["idx"] is not None and verdicts.get(m["idx"]) == "confirm" and "codex" not in m["sources"]:
            m["sources"].append("codex")
    for m in items:
        both = len(m["sources"]) == 2
        if x is None:
            m["status"] = "confirmed" if (c is not None and m["severity"] != "low" and m["confidence"] != "low") else "unconfirmed"
        else:
            disputed = m["idx"] is not None and verdicts.get(m["idx"]) == "dispute" and not both
            m["status"] = "confirmed" if both or (m["severity"] == "high" and m["confidence"] == "high" and not disputed) else "unconfirmed"
    confirmed = [m for m in items if m["status"] == "confirmed"]
    scores = [r["score"] for r in (c, x) if r]
    score = round(min(scores) * 2) / 2 if scores else None
    if score is not None and any(m["type"] in HARD_CAP_TYPES for m in confirmed):
        score = min(score, 6.0)
    agree = [r["pair_geometry_agrees"] for r in (c, x) if r]
    pair_ok = bool(agree) and all(agree)
    windows = (c or {}).get("clean_windows") or (x or {}).get("clean_windows") or []
    types = {m["type"] for m in confirmed}
    if c is None and x is None:
        route = "unreviewed"
    elif not confirmed and (score or 0) >= PASS_SCORE:
        route = "pass"
    elif "pair_mismatch" in types or compat["status"] == "incompatible" or (agree and not pair_ok):
        route = "stills"
    elif confirmed and all(FIX_ROUTE[t] == "edit" for t in types):
        route = "edit"
    else:
        route = "prompt"
    reasons = []
    if route == "prompt":
        if attempts >= MAX_ATTEMPTS:
            reasons.append(f"{attempts} paid attempts already ledgered (max {MAX_ATTEMPTS}): use a whip, a cut or a new still")
        if compat["status"] == "incompatible":
            reasons.append("pair gate: " + "; ".join(compat["reasons"]))
        if not pair_ok:
            reasons.append("pair geometry not confirmed from the stills")
    eligible = route == "prompt" and not reasons
    return {"transition": index, "score": score, "route": route, "issues": items, "confirmed": confirmed,
            "clean_windows": windows, "pair_geometry_agrees": pair_ok, "opinions": 1 + (x is not None) if c else int(x is not None),
            "regen_eligible": eligible, "block_reasons": reasons, "summary": (c or x or {}).get("summary", ""),
            "attempts_ledgered": attempts}


# ---------------------------------------------------------------- stage 5: rewrite from the template
def template_sections() -> dict:
    t = TEMPLATE.read_text()
    blocks = {}
    for name in ("full-route", "segment"):
        m = re.search(rf"^## {name}\n.*?```\n(.*?)```", t, re.S | re.M)
        blocks[name] = m.group(1).strip()
    rules = {}
    for m in re.finditer(r"^\| `(\w+)` \| (.+?) \|$", t.split("## fix-rules")[1], re.M):
        rules[m.group(1)] = m.group(2)
    return {"blocks": blocks, "rules": rules}


def _fill(text: str, vals: dict) -> str:
    return re.sub(r"\{\{(\w+)\}\}", lambda m: str(vals.get(m.group(1), m.group(0))), re.sub(r"\s*\n\s*", " ", text))


def route_lines(listing: dict) -> str:
    sh, links = listing["shots"], listing.get("links", [])
    lines = []
    for i, s in enumerate(sh):
        step = f"{i + 1}. {s['room']}"
        if i + 1 < len(sh):
            a, b = s["geo"]["space"], sh[i + 1]["geo"]["space"]
            step += " (then " + (f"through the existing opening to the {b}" if a != b and any({a, b} == set(l) for l in links)
                                  else "stay in the same room, turning to the next view" if a == b else "NO CONFIRMED OPENING: hard cut") + ")"
        lines.append(step)
    return "\n".join(lines)


def render_full_route(listing: dict) -> str:
    sec = template_sections()["blocks"]["full-route"]
    fixed = sorted({x for s in listing["shots"] for x in s["geo"].get("sees", [])})
    body = sec.replace("{{route}}", "\n" + route_lines(listing) + "\n").replace("{{fixed_elements}}", ", ".join(fixed))
    body = body.replace("{{property}}", listing.get("address_line") or listing["listing_id"])
    return re.sub(r"(?<=[^\n])\n(?=[^\n0-9])", " ", body)


def render_segment(listing: dict, k: int, confirmed: list[dict]) -> tuple[str | None, str | None]:
    """Prompt for transition k (shot k-1 to shot k). Returns (prompt, None) or (None, why it must not be generated)."""
    sec = template_sections()
    a, b = listing["shots"][k - 1], listing["shots"][k]
    sa, sb = a["geo"]["space"], b["geo"]["space"]
    links = listing.get("links", [])
    if sa == sb:
        thr = "inside the same room with no opening to cross"
    elif any({sa, sb} == set(l) for l in links):
        thr = f"through the existing opening between the {sa} and the {sb}"
    else:
        return None, f"no confirmed opening between {sa} and {sb}: hard cut or whip, never a generated walk"
    move = b.get("move") or "forward"
    if move == "up" or b["geo"].get("scope") == "aerial" or a["geo"].get("scope") == "aerial":
        return None, "aerial or crane move: not a ground-level walk, use a whip or hard cut"
    hint = {"forward": "moving steadily forward", "through": "passing straight through the opening",
            "turn": "turning gently while still walking forward"}.get(move, "moving steadily forward")
    shared = sorted(set(a["geo"].get("sees", [])) & set(b["geo"].get("sees", []))) or b["geo"].get("sees", [])[:5]
    rules, seen = [], set()
    for m in confirmed:
        key = (m["type"], m["object"].lower())
        if key in seen or FIX_ROUTE[m["type"]] != "prompt" or m["type"] not in sec["rules"]:
            continue
        seen.add(key)
        rules.append(sec["rules"][m["type"]].replace("{{what}}", m["object"] or "object"))
    fixes = (" Specific fixes: " + " ".join(rules[:6])) if rules else ""
    prompt = _fill(sec["blocks"]["segment"], {"from_room": a["room"], "to_room": b["room"], "move_hint": hint,
                                              "threshold": thr, "keep_visible": ", ".join(shared), "fixes": fixes})
    prompt = re.sub(r"\.\s*\.", ".", prompt).replace("..", ".")
    bad = transitions.prompt_problems(prompt)
    if bad:
        return None, "rewritten prompt fails transitions.prompt_problems: " + "; ".join(bad)
    if len(prompt) > MAX_PROMPT_CHARS:
        return None, f"rewritten prompt is {len(prompt)} characters (limit {MAX_PROMPT_CHARS})"
    return prompt, None


# ---------------------------------------------------------------- gate numbers
def credits_for(index: int) -> float:
    rows = [r for r in ledger.rows() if r.get("model") == transitions.JOB and r.get("credits")]
    return float(rows[-1]["credits"]) if rows else 6.25


def attempts_for(listing_id: str, index: int) -> int:
    return sum(1 for r in ledger.rows() if r.get("listing") == listing_id and r.get("model") == transitions.JOB
               and r.get("shot") == index and r.get("status") == "created")


# ---------------------------------------------------------------- report
def delta(prev: dict | None, cur: dict) -> str:
    if not prev:
        return ""
    p = {(m["type"], m["object"].lower()) for m in prev.get("confirmed", [])}
    c = {(m["type"], m["object"].lower()) for m in cur["confirmed"]}
    ps, cs = prev.get("score"), cur["score"]
    s = f"score {ps} -> {cs}; resolved {len(p - c)}, new {len(c - p)}, persisting {len(p & c)}"
    if p - c:
        s += " (resolved: " + ", ".join(f"{t} {o}" for t, o in sorted(p - c)) + ")"
    return s


def write_report(run: pathlib.Path, meta: dict, verdicts: list[dict], extracts: dict, pairs: dict, prompts: dict,
                 blocked: dict, prev: dict | None) -> str:
    L = [f"# Audit loop report: {meta['listing']} ({meta['run']})", "",
         f"Cut: `{meta['cut']}`. Free run: no Higgsfield call was made, nothing was sent or published.", "",
         "## Reviewers", f"- Claude vision: {meta['claude']}", f"- Codex (OpenAI) second opinion: {meta['codex']}",
         f"- Opinions per transition: {', '.join(str(v['opinions']) for v in verdicts)}"
         + ("" if meta["codex_ok"] else " (single opinion: treat `confirmed` as Claude-only until Codex is signed in)"), "",
         "## Verdicts", "", "| t | pair | score | route | confirmed issues | regenerate? |", "|---|---|---|---|---|---|"]
    for v in verdicts:
        i = v["transition"]
        regen = "yes, on Markus's yes + cap" if v["regen_eligible"] else ("no: " + "; ".join(v["block_reasons"]) if v["route"] == "prompt" else "no")
        L.append(f"| t-{i:02d} | {pairs[i]['from']} -> {pairs[i]['to']} | {v['score']} | {v['route']} | {len(v['confirmed'])} | {regen} |")
    L += ["", "Routes: `pass` ships as is; `prompt` is fixable by rewriting the prompt (only these can be regenerated); "
          "`edit` is a free trim or join; `stills` means the two stills disagree or the pair fails the gate, so a new end still "
          "is needed first; a prompt cannot fix it.", ""]
    for v in verdicts:
        i = v["transition"]
        e = extracts[i]
        L += [f"## t-{i:02d} {pairs[i]['from']} -> {pairs[i]['to']}", "",
              f"Window {e['window'][0]}-{e['window'][1]} s, sheet `{e['sheet']}`, seam to previous clip SSIM {e['seam_ssim_to_previous_clip']}, "
              f"lowest frame-to-frame SSIM {e['min_to_prev']}. Score {v['score']}, route **{v['route']}**. {v['summary']}", ""]
        d = delta(prev.get(str(i)) if prev else None, v)
        if d:
            L += [f"Compared with the previous run: {d}.", ""]
        if v["issues"]:
            L += ["| cut time | type | object | what changed | severity | seen by | status |", "|---|---|---|---|---|---|---|"]
            for m in sorted(v["issues"], key=lambda m: m["time_s"]):
                L.append(f"| {m['time_s']:.1f}-{m['end_time_s']:.1f} s | {m['type']} | {m['object']} | {m['what_changed']} | "
                         f"{m['severity']} | {'+'.join(m['sources'])} | {m['status']} |")
            L.append("")
        if v["clean_windows"]:
            L += ["Clean windows: " + ", ".join(f"{w['start_s']:.1f}-{w['end_s']:.1f} s" for w in v["clean_windows"]), ""]
        if i in prompts:
            L += ["Rewritten prompt (from `prompts/walkthrough_fixed_layout.md` + confirmed issues):", "", "> " + prompts[i], ""]
        elif i in blocked:
            L += [f"No rewritten prompt: {blocked[i]}", ""]
        if v["block_reasons"]:
            L += ["Regeneration blocked: " + "; ".join(v["block_reasons"]), ""]
    el = [v for v in verdicts if v["regen_eligible"]]
    L += ["## Paid gate", ""]
    if el:
        cr = sum(credits_for(v["transition"]) for v in el)
        L += [f"Fixable by prompt: {', '.join('t-%02d' % v['transition'] for v in el)}. Estimated {cr:g} credits "
              f"(about ${cr * transitions.USD_PER_CREDIT:.2f}) at pro 5 s from the last ledgered price. **Dry run only.** "
              "Nothing is bought until Markus says yes and names a cap, and `APPROVED.json` is written in this run folder.",
              "", "```", f"python3 audit_loop.py regen --run-dir {run}", "```"]
    else:
        L += ["No transition is both fixable by prompt and allowed by the pair gate, so there is nothing to regenerate. "
              "Free routes first: trim to the clean windows, join with a motion-blur whip, or make a new end still."]
    return "\n".join(L) + "\n"


# ---------------------------------------------------------------- commands
def cmd_run(a) -> int:
    cut = pathlib.Path(a.cut).resolve()
    listing = json.loads(pathlib.Path(a.listing).read_text())
    ps = {p["index"]: p for p in transitions.pairs(listing, pathlib.Path(a.photos), ignore_cuts=True)}
    only = [int(x) for x in a.only.split(",")] if a.only else []
    wins = segment_windows(cut, len(ps), only)
    run_id = a.run_id or datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    base = pathlib.Path(a.out or f"out/{listing['listing_id']}/audit-loop")
    run = base / run_id
    run.mkdir(parents=True, exist_ok=True)
    log = Log(base / "log.jsonl", run_id)
    log("start", cut=str(cut), listing=listing["listing_id"], transitions=sorted(wins), step=a.step)

    extracts, prev_last = {}, None
    for i in sorted(wins):
        ex = extract(cut, ps[i], wins[i], a.step, run / "frames", prev_last)
        prev_last = ex.pop("_last_gray")
        extracts[i] = ex
        log("extract", transition=i, frames=ex["frames_in_sheet"], sheet=ex["sheet"], seam=ex["seam_ssim_to_previous_clip"])
    print(f"extracted {len(extracts)} transitions")

    ctx = {"label": listing.get("label") or "a generated walkthrough"}
    claude_rev: dict[int, dict | None] = {}
    if a.claude == "file":
        raw = json.loads(pathlib.Path(a.claude_findings).read_text())
        claude_rev = {int(k): v for k, v in raw.items()}
        claude_status = f"findings file `{a.claude_findings}` (a Claude Code session read the frames itself)"
    elif a.claude == "cli":
        claude_status = f"headless `claude -p --model {a.model}` reading each contact sheet with the Read tool"
        for i in extracts:
            claude_rev[i] = claude_review(extracts[i], ps[i], ctx, a.model, log)
            print(f"  claude t-{i:02d}: {'ok' if claude_rev[i] else 'FAILED'}")
    else:
        claude_status = "skipped"
    if a.claude in ("cli", "file"):
        for i, r in list(claude_rev.items()):
            if r:
                r["transition"] = i

    codex_ok, codex_status = False, "skipped (--codex skip)"
    codex_rev: dict[int, dict | None] = {}
    if a.codex == "auto" and any(claude_rev.values()):
        codex_ok, why = codex_probe(log)
        log("codex-probe", ok=codex_ok, detail=why)
        codex_status = ("used with images attached (`codex exec -i`)" if codex_ok else "UNAVAILABLE: " + why)
        if codex_ok:
            for i in extracts:
                if claude_rev.get(i):
                    codex_rev[i] = codex_review(extracts[i], ps[i], ctx, claude_rev[i], log, run)
                    print(f"  codex  t-{i:02d}: {'ok' if codex_rev[i] else 'FAILED'}")
            if any(r and r.get("_mode") == "text" for r in codex_rev.values()):
                codex_status += "; some transitions fell back to the text-only issue list because the image call failed"
    print("codex:", codex_status)

    verdicts, prompts, blocked = [], {}, {}
    nxt = json.loads(json.dumps(listing))
    for i in sorted(extracts):
        v = merge(i, claude_rev.get(i), codex_rev.get(i), ps[i]["compat"], attempts_for(listing["listing_id"], i))
        verdicts.append(v)
        log("verdict", transition=i, score=v["score"], route=v["route"], confirmed=len(v["confirmed"]),
            eligible=v["regen_eligible"], opinions=v["opinions"])
        if v["route"] in ("prompt", "stills"):
            p, why = render_segment(listing, i, v["confirmed"])
            if p and v["route"] == "prompt":
                prompts[i] = p
                if v["regen_eligible"]:
                    nxt["shots"][i]["prompt"] = p
                    if v["opinions"] == 2 and ps[i]["compat"]["status"] != "incompatible":
                        nxt.setdefault("pair_checks", {})[str(i)] = {
                            "verified": True, "audit_score": v["score"],
                            "basis": f"audit_loop {run_id}: two reviewers compared the start and end stills"}
            elif why:
                blocked[i] = why
    meta = {"run": run_id, "listing": listing["listing_id"], "cut": str(cut), "claude": claude_status,
            "codex": codex_status, "codex_ok": codex_ok, "photos": str(a.photos)}
    prev = json.loads(pathlib.Path(a.prev).read_text()).get("transitions") if a.prev else None
    pairs_info = {i: {"from": ps[i]["from"], "to": ps[i]["to"]} for i in extracts}
    (run / "report.md").write_text(write_report(run, meta, verdicts, extracts, pairs_info, prompts, blocked, prev))
    el = [v["transition"] for v in verdicts if v["regen_eligible"]]
    (run / "report.json").write_text(json.dumps({"meta": meta, "extracts": {str(k): v for k, v in extracts.items()},
                                                 "transitions": {str(v["transition"]): v for v in verdicts},
                                                 "prompts": {str(k): v for k, v in prompts.items()},
                                                 "blocked": {str(k): v for k, v in blocked.items()}}, indent=1) + "\n")
    (run / "listing-next.json").write_text(json.dumps(nxt, indent=1) + "\n")
    cr = sum(credits_for(i) for i in el)
    (run / "needs.json").write_text(json.dumps({
        "title": f"Regenerate {len(el)} transition(s) of {listing['listing_id']} by prompt" if el else "Nothing to regenerate by prompt",
        "transitions": el, "estimated_credits": cr, "estimated_usd": round(cr * transitions.USD_PER_CREDIT, 2),
        "needs": "Markus's yes and a credit cap, then write APPROVED.json" if el else None,
        "single_opinion": not codex_ok}, indent=1) + "\n")
    shutil.copyfile(run / "report.md", base / "latest-report.md")
    shutil.copyfile(run / "report.json", base / "latest-report.json")
    log("done", report=str(run / "report.md"), eligible=el, est_credits=cr)
    print(f"report: {run / 'report.md'}")
    for v in verdicts:
        print(f"  t-{v['transition']:02d} score {v['score']} route {v['route']:<6} confirmed {len(v['confirmed'])} regen {v['regen_eligible']}")
    return 0


def cmd_regen(a) -> int:
    run = pathlib.Path(a.run_dir)
    rep = json.loads((run / "report.json").read_text())
    el = [int(i) for i, v in rep["transitions"].items() if v["regen_eligible"]]
    lid = rep["meta"]["listing"]
    cr = sum(credits_for(i) for i in el)
    print(f"{lid}: {len(el)} transition(s) fixable by prompt and gate-clean: {el or 'none'}")
    print(f"estimated {cr:g} credits (about ${cr * transitions.USD_PER_CREDIT:.2f}) at pro 5 s")
    if not el:
        return 0
    appr_path = run / "APPROVED.json"
    if not a.go:
        print("dry run: nothing bought. To proceed Markus must say yes and name a cap; then write "
              f"{appr_path} as {{\"transitions\": {el}, \"cap_credits\": <cap>, \"approved_by\": \"Markus\", \"said\": \"<his words>\"}} "
              "and rerun with --go --cap-credits <cap>.")
        return 0
    if not appr_path.exists():
        sys.exit("refused: no APPROVED.json in the run folder. Paid steps need Markus's yes and a cap on record.")
    ap = json.loads(appr_path.read_text())
    if ap.get("approved_by") != "Markus" or not ap.get("said"):
        sys.exit("refused: APPROVED.json must carry approved_by 'Markus' and his words in 'said'.")
    todo = [i for i in el if i in ap.get("transitions", [])]
    cap = min(float(ap.get("cap_credits") or 0), a.cap_credits or 0)
    need = sum(credits_for(i) for i in todo)
    if not todo or cap <= 0 or need > cap + 1e-9:
        sys.exit(f"refused: approved transitions {todo or 'none'} need {need:g} credits, approved cap {cap:g}.")
    cmd = [sys.executable, TRANSITIONS_PY, "run", "--listing", str(run / "listing-next.json"),
           "--photos", rep["meta"].get("photos") or "", "--only", ",".join(map(str, todo)), "--max-credits", str(cap),
           "--out", str(run / "regen"), "--go"]
    if ap.get("allow_unverified"):
        cmd.insert(-1, "--allow-unverified")
    print("running (this spends credits, logged by transitions.py):", " ".join(cmd))
    return subprocess.call(cmd)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--cut", required=True)
    r.add_argument("--listing", required=True)
    r.add_argument("--photos", required=True)
    r.add_argument("--out")
    r.add_argument("--run-id")
    r.add_argument("--step", type=float, default=1.0)
    r.add_argument("--only")
    r.add_argument("--claude", choices=["cli", "file", "skip"], default="cli")
    r.add_argument("--claude-findings")
    r.add_argument("--model", default="sonnet")
    r.add_argument("--codex", choices=["auto", "skip"], default="auto")
    r.add_argument("--prev", help="report.json of an earlier run, to show what was resolved")
    g = sub.add_parser("regen")
    g.add_argument("--run-dir", required=True)
    g.add_argument("--go", action="store_true")
    g.add_argument("--cap-credits", type=float)
    a = ap.parse_args()
    if a.cmd == "run" and a.claude == "file" and not a.claude_findings:
        ap.error("--claude file needs --claude-findings")
    return {"run": cmd_run, "regen": cmd_regen}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
