#!/usr/bin/env python3
"""Cinematic listing video: listing photos in, a finished property film out.

Each photo gets its own technique (not one model and one move for all), chosen
from what is actually in the photo:

  lateral_track   exterior opener: slider glide with parallax, leaves and clouds moving
  approach        glide up the path toward the front door
  dolly           gimbal move toward a feature (staircase, fireplace, bed, island)
  detail_slide    close slider move along a finish (counter, vanity, flooring)
  orbit           subtle arc around a space (patio, dining)
  ambient         slow slider, only nature moves (water, trees, clouds)
  drone           an aerial photo animated as drone footage
  curtain_reveal  the room's own curtains drawn, then opening on the real photo   (simulated, disclosed)
  lights_on       the room's own fittings switching on as dusk falls              (simulated, disclosed)
  day_to_night    the hero exterior turning to twilight, windows lit             (simulated, disclosed)
  night_to_day    a night photo turning to morning light                         (simulated, disclosed)

Simulated states only ever use what the photo has: curtains only where there
are curtains, lights only where there are fittings, no added rooms, views or
features. Every simulated shot carries an on-screen note.

    python3 cinematic.py analyze  --photos DIR --out OUT [--vision cli | --from FILE]   # categorise each photo
    python3 cinematic.py plan     --photos DIR --out OUT [--brand B.json] [--quote]     # techniques, order, free quote
    python3 cinematic.py run      --photos DIR --out OUT --max-credits N --go          # PAID: still edits + clips
    python3 cinematic.py review   --photos DIR --out OUT                                # free: QC, contact sheets, best take
    python3 cinematic.py assemble --photos DIR --out OUT [--music M.mp3] [--uhd]        # free: every deliverable

`run` spends Higgsfield credits and does nothing without --go. Job ids go to
pending.json and spend.jsonl the moment they exist; a rerun resumes, never repays.
`assemble --clips-map M.json` cuts from clips made elsewhere ({"photo file": "clip.mp4"}).
"""
from __future__ import annotations

import argparse
import json
import math
import os
import pathlib
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import edit
import joins
import ledger
import qc
from motion import HF_CLI, download, hf_cli_ready, pending_get, pending_set
from transitions import job_id_of

USD_PER_CREDIT = float(os.environ.get("HF_USD_PER_CREDIT") or 0.049)
FPS = edit.FPS
CLIP_S = 5                     # bought clip length (whole seconds; models bill whole seconds)
END_CARD_S = 3.0

KEEP = (" Keep the architecture, walls, windows, doors, furniture, finishes and layout exactly as in the photo,"
        " verticals straight, nothing added or removed, no people, no text. Photorealistic, smooth stabilised"
        " camera, natural motion blur, cinematic.")

# model -> how to ask it. Kling 3.0 Omni Frames is the house default (proven in transitions.py,
# start/end frames, 6.25 credits for 5 s pro); Property Studio Lite is the second take for hero shots.
VIDEO_MODELS = {
    "kling_o3_flf": lambda prompt, start, end: [
        "--prompt", prompt, "--duration", str(CLIP_S), "--mode", "pro", "--sound", "off",
        "--start-image", str(start), *(["--end-image", str(end)] if end else [])],
    "realtor_studio_video_lite": lambda prompt, start, end: [
        "--prompt", prompt, "--duration", str(CLIP_S), "--generate_audio", "false",
        "--start-image", str(start), *(["--end-image", str(end)] if end else [])],
}
IMAGE_MODELS = {
    "gpt_image_2_6": lambda prompt, photo, ar: [
        "--prompt", prompt, "--image", str(photo), "--aspect_ratio", ar, "--quality", "high", "--resolution", "2k"],
    "realtor_studio_still_5_5": lambda prompt, photo, ar: [
        "--prompt", prompt, "--image", str(photo), "--aspect_ratio", ar, "--resolution", "2k"],
}
ASPECTS = {"16:9": 16 / 9, "3:2": 3 / 2, "4:3": 4 / 3, "1:1": 1.0, "3:4": 3 / 4, "2:3": 2 / 3, "9:16": 9 / 16}

SAME = (" Same photograph, same camera position, lens and framing, same room, furniture, finishes and"
        " fittings. Change nothing else; add no new objects, lights or features.")

TECHNIQUES = {
    "lateral_track": dict(prompt="Cinematic establishing shot: the camera glides slowly sideways on a slider at eye height, "
                                 "with real parallax between the foreground plants, the house and the trees behind; "
                                 "leaves sway gently and clouds drift.", move="slide"),
    "approach": dict(prompt="The camera glides slowly forward toward {focus} at walking height on a stabilised gimbal, "
                            "with natural parallax as the near plants and steps pass the frame edges.", move="forward"),
    "dolly": dict(prompt="The camera dollies slowly forward toward {focus} on a stabilised gimbal, with true parallax "
                         "between the near furniture and the far wall; soft daylight.", move="forward"),
    "detail_slide": dict(prompt="Architectural detail shot: the camera slides slowly sideways along {focus}, light "
                                "catching the surfaces, gentle depth of field.", move="slide"),
    "orbit": dict(prompt="The camera arcs slowly around {focus} at chest height, a subtle smooth orbit with natural "
                         "parallax, the space staying exactly as it is.", move="slide"),
    "ambient": dict(prompt="Slow slider move; the scene stays as it is and only nature moves: water ripples and "
                           "catches the light, leaves and hedges sway, light shifts softly.", move="slide"),
    "drone": dict(prompt="Aerial drone shot: the drone glides slowly forward and descends a little toward {focus}, "
                         "smooth and steady, trees sway gently, light glints on the water.", move="forward"),
    "curtain_reveal": dict(
        prompt="The sheer curtains slowly draw open to the sides of the windows, revealing the garden; daylight "
               "pours in and spreads across the floor while the camera eases slowly forward. End exactly on the "
               "final frame.",
        edit=dict(side="start", model="gpt_image_2_6",
                  prompt="Draw the room's existing sheer curtains closed across the windows so the fabric softly "
                         "covers the glass; the room is a little dimmer, soft diffused light through the fabric." + SAME),
        disclose="Curtain movement simulated", move="forward"),
    "lights_on": dict(
        prompt="Evening falls outside the windows and the room's existing light fittings switch on, warm light "
               "spreading over the surfaces below them, while the camera drifts slowly sideways.",
        edit=dict(side="end", model="gpt_image_2_6",
                  prompt="Early evening: the daylight outside the windows has faded to blue dusk and the room's "
                         "existing pendant lights and lamps are switched on with a warm 2700K glow, warm pools of "
                         "light on the surfaces below them." + SAME),
        disclose="Evening lighting simulated", move="slide"),
    "day_to_night": dict(
        prompt="Time-lapse from bright day to twilight: the sky deepens to blue dusk with a warm glow at the horizon "
               "and the windows light up warm from inside, while the camera slides slowly sideways.",
        edit=dict(side="end", model="realtor_studio_still_5_5",
                  prompt="Virtual twilight of this exact house from the same camera: deep blue dusk sky with a warm "
                         "glow low on the horizon, every window lit warm from inside, existing exterior lights on, "
                         "the garden softly lit. Keep the house, roof, windows, plants, path and trees exactly the "
                         "same; add no new lights, buildings or features."),
        disclose="Virtual twilight", move="slide", variants=["kling_o3_flf", "realtor_studio_video_lite"]),
    "night_to_day": dict(
        prompt="Night turns to morning: the sky lightens from deep blue to soft daylight and the interior lights fade "
               "off as sunlight arrives, while the camera slides slowly sideways.",
        edit=dict(side="end", model="realtor_studio_still_5_5",
                  prompt="The same house from the same camera in soft clear morning daylight, interior lights off. "
                         "Keep the house, roof, windows, plants, path and trees exactly the same; add nothing."),
        disclose="Morning light simulated", move="slide"),
}

SECTIONS = ["opening", "approach", "entry", "living", "kitchen", "private", "outdoor", "aerial", "night"]
SECTION_OF = {"exterior_front": "opening", "exterior_entry": "approach", "entry": "entry", "staircase": "entry",
              "living": "living", "family": "living", "kitchen": "kitchen", "dining": "kitchen", "detail": "kitchen",
              "bedroom": "private", "bathroom": "private", "office": "private", "outdoor": "outdoor",
              "pool": "outdoor", "garden": "outdoor", "aerial": "aerial"}
CATEGORIES = sorted(SECTION_OF)


# --- analyse -------------------------------------------------------------------------------------

ANALYSIS_SCHEMA = {
    "type": "object", "required": ["photos"],
    "properties": {"photos": {"type": "array", "items": {
        "type": "object", "required": ["file", "category", "room", "time", "hero", "features", "focus"],
        "properties": {
            "file": {"type": "string"}, "category": {"type": "string", "enum": CATEGORIES},
            "room": {"type": "string"}, "time": {"type": "string", "enum": ["day", "dusk", "night"]},
            "hero": {"type": "integer", "minimum": 1, "maximum": 10},
            "focus": {"type": "string"}, "notes": {"type": "string"},
            "features": {"type": "object", "properties": {k: {"type": "boolean"} for k in (
                "curtains", "light_fixtures", "water", "foliage", "sky", "staircase", "fireplace", "windows")}}}}}}}

ANALYSIS_PROMPT = """You are categorising real estate listing photos for a cinematic property video.
For each image file, read it with the Read tool and report:
- category: one of {cats}
- room: a short plain name ("Primary bedroom")
- time: day, dusk or night, as photographed
- hero: 1-10, how strong it is as an opening or closing shot
- focus: the one feature a camera should move toward, as a phrase ("the stone fireplace")
- features: true only when clearly VISIBLE in this photo: curtains (fabric curtains or sheers at a window),
  light_fixtures (pendants, chandeliers, lamps or wall lights), water (pool, lake, sea, fountain), foliage,
  sky, staircase, fireplace, windows
Never guess a feature that is not visible: the video will animate exactly these.
Files:
{files}"""


def photos_in(d: pathlib.Path) -> list[pathlib.Path]:
    return sorted(p for p in d.iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"))


def cmd_analyze(a) -> int:
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    files = photos_in(pathlib.Path(a.photos))
    if a.vision == "file":
        data = json.loads(pathlib.Path(a.from_file).read_text())
    else:
        prompt = ANALYSIS_PROMPT.format(cats=", ".join(CATEGORIES), files="\n".join(str(f.resolve()) for f in files))
        cmd = [os.environ.get("CLAUDE_BIN") or "claude", "-p", "--output-format", "json",
               "--json-schema", json.dumps(ANALYSIS_SCHEMA), "--tools", "Read", "--allowedTools", "Read",
               "--permission-mode", "dontAsk", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
               "--disable-slash-commands", "--setting-sources", "", "--no-session-persistence",
               "--add-dir", str(pathlib.Path(a.photos).resolve())]
        r = subprocess.run(cmd, input=prompt, capture_output=True, text=True, timeout=900, cwd=tempfile.gettempdir())
        try:
            data = json.loads(r.stdout)["structured_output"]
        except (ValueError, KeyError, TypeError):
            sys.exit("vision analysis failed: " + (r.stderr or r.stdout)[-400:])
        data["reviewer"] = "headless claude -p (vision)"
    for p in data["photos"]:
        p["file"] = pathlib.Path(p["file"]).name
    known = {f.name for f in files}
    missing = [p["file"] for p in data["photos"] if p["file"] not in known]
    if missing:
        sys.exit(f"analysis names photos that are not in {a.photos}: {missing}")
    (out / "analysis.json").write_text(json.dumps(data, indent=1))
    print(f"analysis: {len(data['photos'])} photos -> {out / 'analysis.json'}")
    return 0


# --- plan ----------------------------------------------------------------------------------------

def choose(photos: list[dict]) -> list[dict]:
    """A technique per photo, plus the hero exterior's day-to-night (or night-to-day) shot.
    Simulated effects are used once each, on the photo that suits them best."""
    used: set[str] = set()
    shots = []
    fronts = [p for p in photos if p["category"] == "exterior_front"]
    hero = max(fronts, key=lambda p: p.get("hero", 5)) if fronts else None
    opener = hero if hero else None
    for p in photos:
        f, c = p.get("features", {}), p["category"]
        t, focus = None, p.get("focus") or "the room"
        if c == "aerial":
            t = "drone"
        elif c == "exterior_front":
            t = "night_to_day" if (p is opener and p.get("time") == "night") else "lateral_track"
        elif c == "exterior_entry":
            t = "approach"
        elif c in ("living", "family") and f.get("curtains") and f.get("windows") and "curtain_reveal" not in used:
            t = "curtain_reveal"
        elif c in ("kitchen", "dining", "living") and f.get("light_fixtures") and "lights_on" not in used:
            t = "lights_on"
        elif c == "detail" or c == "bathroom":
            t = "detail_slide"
        elif c in ("pool", "garden") or (c == "outdoor" and f.get("water")):
            t = "ambient" if c != "outdoor" else "orbit"
        elif c in ("outdoor", "dining"):
            t = "orbit"
        else:
            t = "dolly"
        used.add(t)
        shots.append(dict(photo=p["file"], room=p.get("room", ""), category=c, section=SECTION_OF.get(c, "living"),
                          technique=t, focus=focus, hero=p.get("hero", 5), time=p.get("time", "day")))
    if hero and hero.get("time", "day") == "day":
        shots.append(dict(photo=hero["file"], room=hero.get("room", ""), category="exterior_front", section="night",
                          technique="day_to_night", focus=hero.get("focus", "the house"), hero=10, time="day"))
    order = {s: i for i, s in enumerate(SECTIONS)}
    shots.sort(key=lambda s: (order[s["section"]], -s["hero"] if s["section"] == "opening" else 0))
    return shots


def nearest_aspect(photo: pathlib.Path) -> str:
    w, h = Image.open(photo).size
    return min(ASPECTS, key=lambda k: abs(math.log(ASPECTS[k] / (w / h))))


def build_plan(analysis: dict, photos: pathlib.Path, target_s: float, brand: dict, label: str | None) -> dict:
    shots = choose(analysis["photos"])
    simulated = [s for s in shots if "edit" in TECHNIQUES[s["technique"]]]
    plain = [s for s in shots if s not in simulated]
    left = max(target_s - END_CARD_S - CLIP_S * len(simulated), 2.5 * max(1, len(plain)))
    each = min(4.5, max(2.5, left / max(1, len(plain))))
    for i, s in enumerate(shots):
        tq = TECHNIQUES[s["technique"]]
        s["id"] = f"s{i + 1:02d}"
        s["prompt"] = tq["prompt"].format(focus=s["focus"]) + KEEP
        s["use_s"] = float(CLIP_S) if s in simulated else round(each, 2)
        s["variants"] = tq.get("variants") or ["kling_o3_flf"]
        s["edit"] = dict(tq["edit"], aspect=nearest_aspect(photos / s["photo"])) if "edit" in tq else None
        s["disclose"] = tq.get("disclose")
        s["move"] = tq["move"]
    return {"listing_id": analysis.get("listing_id") or photos.name, "label": label, "brand": brand,
            "target_s": target_s, "shots": shots}


_cost_cache: dict = {}


def cost(model: str, cli_args: list[str], key: tuple) -> float | None:
    """Credit quote from the CLI (free). The price depends on model and settings, not on the
    picture, so one call per (model, settings) is enough."""
    if key in _cost_cache:
        return _cost_cache[key]
    r = subprocess.run([HF_CLI, "generate", "cost", model, *cli_args, "--json"],
                       capture_output=True, text=True, timeout=180)
    try:
        c = float(json.loads(r.stdout)["credits"])
    except (ValueError, KeyError):
        c = None
    _cost_cache[key] = c
    return c


def quote(plan: dict, photos: pathlib.Path) -> dict:
    rows, total = [], 0.0
    for s in plan["shots"]:
        ph = photos / s["photo"]
        if s["edit"]:
            e = s["edit"]
            c = cost(e["model"], IMAGE_MODELS[e["model"]]("x", ph, e["aspect"]), (e["model"], e["aspect"]))
            rows.append((s["id"], f"{e['model']} still ({e['side']} frame)", c))
            total += c or 0
        for m in s["variants"]:
            end = ph if s["edit"] else None
            c = cost(m, VIDEO_MODELS[m]("x", ph, end), (m, bool(end)))
            rows.append((s["id"], f"{m} {CLIP_S}s {s['technique']}", c))
            total += c or 0
    return {"rows": rows, "credits": round(total, 2), "usd": round(total * USD_PER_CREDIT, 2),
            "unknown": [r for r in rows if r[2] is None]}


def cmd_plan(a) -> int:
    out = pathlib.Path(a.out)
    analysis = json.loads((out / "analysis.json").read_text())
    brand = json.loads(pathlib.Path(a.brand).read_text()) if a.brand else {}
    plan = build_plan(analysis, pathlib.Path(a.photos), a.target, brand, a.label)
    (out / "plan.json").write_text(json.dumps(plan, indent=1))
    print(f"plan: {len(plan['shots'])} shots, target {a.target:g}s -> {out / 'plan.json'}")
    for s in plan["shots"]:
        note = f"  [{s['disclose']}]" if s["disclose"] else ""
        print(f"  {s['id']} {s['section']:<8} {s['photo']:<28} {s['technique']:<15} {s['use_s']:>4}s{note}")
    if a.quote:
        q = quote(plan, pathlib.Path(a.photos))
        (out / "quote.json").write_text(json.dumps(q, indent=1))
        for sid, what, c in q["rows"]:
            print(f"    {sid} {what}: {c if c is not None else '?'} credits")
        print(f"quote: {q['credits']:g} credits, about ${q['usd']:.2f} at ${USD_PER_CREDIT}/credit"
              + (f" ({len(q['unknown'])} items unpriced)" if q["unknown"] else ""))
    return 0


# --- run (paid) ----------------------------------------------------------------------------------

def create_and_fetch(model: str, cli_args: list[str], dst: pathlib.Path, credits: float, listing: str,
                     shot: str, note: str) -> bool:
    """Create one job (or resume its pending id), log it, wait, download. True when dst exists."""
    job = pending_get(dst)
    if not job:
        r = subprocess.run([HF_CLI, "generate", "create", model, *cli_args, "--json"],
                           capture_output=True, text=True, timeout=300)
        if r.returncode != 0:
            print(f"  {shot} {model}: create failed: {(r.stderr or r.stdout)[-300:]}")
            return False
        job = job_id_of(r.stdout)
        if not job:
            (dst.parent / f"{dst.stem}.create-raw.txt").write_text(r.stdout)
            print(f"  {shot} {model}: no job id in the response (saved beside the clip)")
            return False
        pending_set(dst, job)
        ledger.log("higgsfield", model, shot, round(credits * USD_PER_CREDIT, 4), credits=credits,
                   job_id=job, listing=listing, note=note)
    w = subprocess.run([HF_CLI, "generate", "wait", job, "--timeout", "20m", "--quiet", "--json"],
                       capture_output=True, text=True, timeout=1300)
    try:
        done = json.loads(w.stdout)
        done = done[0] if isinstance(done, list) else done
        if not isinstance(done, dict):
            done = json.loads(subprocess.run([HF_CLI, "generate", "get", job, "--json"],
                                             capture_output=True, text=True, timeout=60).stdout)
    except ValueError:
        print(f"  {shot} {model}: job {job} not finished; rerun resumes it")
        return False
    url = done.get("result_url")
    if not url and isinstance(done.get("results"), list) and done["results"]:
        url = done["results"][0].get("url")
    if done.get("status") != "completed" or not url:
        print(f"  {shot} {model}: job {job} {done.get('status')}")
        return False
    download(url, dst)
    pending_set(dst, None)
    return True


def fit_to(src: pathlib.Path, like: pathlib.Path) -> None:
    """Resize/crop an edited still to the photo's exact size, so start and end frames line up."""
    w, h = Image.open(like).size
    im = Image.open(src).convert("RGB")
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    l, t = (im.width - w) // 2, (im.height - h) // 2
    im.crop((l, t, l + w, t + h)).save(src.with_suffix(".png"))


def cmd_run(a) -> int:
    out = pathlib.Path(a.out)
    photos = pathlib.Path(a.photos)
    plan = json.loads((out / "plan.json").read_text())
    q = quote(plan, photos)
    print(f"quote: {q['credits']:g} credits, about ${q['usd']:.2f}")
    if not a.go:
        print("dry run: nothing created. Add --go and --max-credits (Markus's yes) to spend credits.")
        return 0
    if not hf_cli_ready():
        sys.exit("higgsfield CLI not logged in")
    only = set(a.shots or [])
    edits, clips = out / "edits", out / "clips"
    edits.mkdir(parents=True, exist_ok=True)
    clips.mkdir(parents=True, exist_ok=True)
    spent = 0.0
    for s in plan["shots"]:
        if only and s["id"] not in only:
            continue
        ph = photos / s["photo"]
        start, end = ph, None
        if s["edit"]:
            e = s["edit"]
            ed = edits / f"{s['id']}-{e['side']}.png"
            if not ed.exists():
                c = cost(e["model"], IMAGE_MODELS[e["model"]]("x", ph, e["aspect"]), (e["model"], e["aspect"]))
                if c is None or (not pending_get(ed) and spent + c > a.max_credits):
                    print(f"stopping before {s['id']} still: would pass --max-credits {a.max_credits}")
                    break
                raw = edits / f"{s['id']}-{e['side']}.raw"
                resumed = bool(pending_get(raw))
                ok = create_and_fetch(e["model"], IMAGE_MODELS[e["model"]](e["prompt"], ph, e["aspect"]), raw,
                                      c, plan["listing_id"], s["id"], f"{s['technique']} {e['side']} still")
                if not ok:
                    continue
                spent += 0 if resumed else c
                fit_to(raw, ph)
                raw.rename(edits / f"{s['id']}-{e['side']}.raw-original")
            start, end = (ed, ph) if e["side"] == "start" else (ph, ed)
        for k, m in enumerate(s["variants"]):
            dst = clips / f"{s['id']}-v{k + 1}-{m}.mp4"
            if dst.exists():
                continue
            c = cost(m, VIDEO_MODELS[m]("x", start, end), (m, bool(end)))
            if c is None or (not pending_get(dst) and spent + c > a.max_credits):
                print(f"stopping before {dst.name}: would pass --max-credits {a.max_credits}")
                break
            (clips / f"{dst.stem}.prompt.txt").write_text(s["prompt"] + "\n")
            if create_and_fetch(m, VIDEO_MODELS[m](s["prompt"], start, end), dst, c, plan["listing_id"],
                                s["id"], f"{s['technique']} {s['photo']}"):
                spent += c
                print(f"  {dst.name} done ({c:g} credits)")
    print(f"created this run: about {spent:g} credits (${spent * USD_PER_CREDIT:.2f}). "
          "Run `review` next; check `higgsfield account status` for the real balance.")
    return 0


# --- review (free) -------------------------------------------------------------------------------

SW, SH = 192, 108


def gray_frames(clip: pathlib.Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(clip), "-vf", f"scale={SW}:{SH}:flags=area,format=gray",
                          "-f", "rawvideo", "-"], capture_output=True).stdout
    n = len(raw) // (SW * SH)
    return np.frombuffer(raw[:n * SW * SH], np.uint8).reshape(n, SH, SW).astype(np.float32) / 255


def gray_photo(p: pathlib.Path) -> np.ndarray:
    im = Image.open(p).convert("L")
    w, h = im.size
    if w / h > SW / SH:
        nw = int(h * SW / SH)
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w * SH / SW)
        im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    return np.asarray(im.resize((SW, SH), Image.BILINEAR), np.float32) / 255


def ssim(a: np.ndarray, b: np.ndarray) -> float:
    c1, c2 = 0.01 ** 2, 0.03 ** 2
    ma, mb = a.mean(), b.mean()
    va, vb, cov = a.var(), b.var(), ((a - ma) * (b - mb)).mean()
    return float(((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma ** 2 + mb ** 2 + c1) * (va + vb + c2)))


def check_clip(clip: pathlib.Path, photo: pathlib.Path, anchor: str) -> dict:
    """Free defect checks. anchor = which end must match the real photo (start, or end for a reveal).
    flicker: a frame-to-frame brightness jump far above the clip's own typical step.
    frozen: almost no motion (the model returned a still). drift: the anchored end is not the photo."""
    f = gray_frames(clip)
    if len(f) < 10:
        return {"ok": False, "issues": ["unreadable or too short"], "score": 0}
    ref = gray_photo(photo)
    match = ssim(f[0] if anchor == "start" else f[-1], ref)
    luma = f.mean(axis=(1, 2))
    steps = np.abs(np.diff(luma))
    flicker = float(steps.max() / (np.median(steps) + 1e-3))
    motion = float(np.abs(np.diff(f, axis=0)).mean())
    issues = []
    if match < 0.55:
        issues.append(f"{anchor} frame drifts from the photo (SSIM {match:.2f})")
    if flicker > 25 and steps.max() > 0.04:
        issues.append(f"flicker spike ({steps.max():.3f} luma in one frame)")
    if motion < 0.002:
        issues.append("almost no motion")
    score = round(10 * min(1.0, match / 0.85) - 2 * len(issues), 2)
    return {"ok": not issues, "issues": issues, "ssim_anchor": round(match, 3), "flicker_ratio": round(flicker, 1),
            "motion": round(motion, 4), "score": score}


def contact_sheet(clip: pathlib.Path, photo: pathlib.Path, dst: pathlib.Path, title: str) -> None:
    n = 6
    dur = edit.probe_duration(clip)
    tiles = [Image.open(photo).convert("RGB")]
    with tempfile.TemporaryDirectory() as td:
        for i in range(n):
            fp = pathlib.Path(td) / f"{i}.jpg"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{dur * i / (n - 1) * 0.98:.2f}", "-i", str(clip),
                            "-frames:v", "1", str(fp)], check=True)
            tiles.append(Image.open(fp).convert("RGB"))
    tw = 384
    tiles = [t.resize((tw, round(tw * t.height / t.width))) for t in tiles]
    th = max(t.height for t in tiles)
    sheet = Image.new("RGB", (tw * 4, th * 2 + 30), (18, 18, 18))
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % 4) * tw, 30 + (i // 4) * th))
    ImageDraw.Draw(sheet).text((8, 8), title + "   (first tile: the listing photo)", fill=(230, 230, 230))
    sheet.save(dst, quality=88)


def cmd_review(a) -> int:
    out = pathlib.Path(a.out)
    photos = pathlib.Path(a.photos)
    plan = json.loads((out / "plan.json").read_text())
    clips, rev = out / "clips", out / "review"
    rev.mkdir(exist_ok=True)
    best, report = {}, ["# Clip review", "", "Free checks per take; the best take of each shot is used. "
                        "Contact sheets in `review/` are for eyes-on review before anything goes to an agent.", ""]
    for s in plan["shots"]:
        anchor = "end" if (s["edit"] or {}).get("side") == "start" else "start"
        takes = sorted(clips.glob(f"{s['id']}-v*.mp4"))
        if not takes:
            report.append(f"- {s['id']} {s['technique']} ({s['photo']}): no clip yet")
            continue
        scored = []
        for t in takes:
            r = check_clip(t, photos / s["photo"], anchor)
            contact_sheet(t, photos / s["photo"], rev / f"{t.stem}.jpg", f"{t.stem}  {s['technique']}  score {r['score']}")
            scored.append((r["score"], t, r))
            report.append(f"- {t.name}: score {r['score']}, {anchor} SSIM {r.get('ssim_anchor')}, "
                          f"{'; '.join(r['issues']) or 'no defects found'}")
        sc, t, r = max(scored, key=lambda x: x[0])
        best[s["photo"] + "|" + s["technique"]] = {"clip": str(t), "score": sc, "ok": r["ok"], "regenerate": not r["ok"]}
    (out / "best.json").write_text(json.dumps(best, indent=1))
    redo = [k for k, v in best.items() if v["regenerate"]]
    report += ["", f"To regenerate (failed every take): {redo or 'none'}"]
    (rev / "review.md").write_text("\n".join(report) + "\n")
    print("\n".join(report))
    return 0


# --- assemble (free) -----------------------------------------------------------------------------

GRADE = ("eq=contrast=1.05:saturation=1.06:gamma=0.98,"
         "colorbalance=rs=0.012:bs=-0.012:rh=0.018:bh=-0.018,"
         "vignette=angle=PI/7")


def font(size: int, bold: bool = True):
    light = ["/System/Library/Fonts/Avenir Next.ttc", "/System/Library/Fonts/Helvetica.ttc"]
    for p in ([] if bold else light) + [edit.font_file() or ""]:
        if p and pathlib.Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def overlay_png(w: int, h: int, dst: pathlib.Path, label: str | None, note: str | None,
                card: dict | None = None) -> pathlib.Path:
    """One transparent full-frame layer: AI/sample label top-left, simulated-effect note
    bottom-right, and for the end card the address and agent block centred."""
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if label:
        f = font(max(14, round(min(w, h) * 0.024)))
        x, y = edit.label_pos(w, h)
        l, t, r, b = d.textbbox((0, 0), label, font=f)
        m = round(h * 0.012)
        d.rectangle([x, y, x + r - l + 2 * m, y + b - t + 2 * m], fill=(0, 0, 0, 150))
        d.text((x + m - l, y + m - t), label, font=f, fill=(255, 255, 255, 255))
    if note:
        f = font(max(12, round(min(w, h) * 0.02)), bold=False)
        l, t, r, b = d.textbbox((0, 0), note, font=f)
        x, y = w - (r - l) - round(w * 0.03), h - (b - t) - round(h * (0.12 if h > w else 0.05))
        sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(sh).text((x + 1, y + 1), note, font=f, fill=(0, 0, 0, 170))
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(1.2)))
        d.text((x, y), note, font=f, fill=(255, 255, 255, 215))
    if card:
        lines = [(card.get("address") or "", 0.060, True), (card.get("tagline") or "", 0.026, False),
                 (" · ".join(x for x in (card.get("agent"), card.get("phone")) if x), 0.026, True),
                 (card.get("brokerage") or "", 0.022, False)]
        lines = [x for x in lines if x[0]]
        u = min(w, h)            # type is sized to the short side, so 9:16 matches 16:9
        total = sum(round(u * s * 1.7) for _, s, _ in lines)
        y = (h - total) // 2
        for text, s, bold in lines:
            f = font(max(14, round(u * s)), bold)
            l, t, r, b = d.textbbox((0, 0), text, font=f)
            while r - l > w * 0.86 and f.size > 14:
                f = font(f.size - 2, bold)
                l, t, r, b = d.textbbox((0, 0), text, font=f)
            d.text(((w - (r - l)) // 2 - l, y - t), text, font=f, fill=(255, 255, 255, 255))
            y += round(u * s * 1.7)
        if card.get("disclosure"):
            f = font(max(12, round(min(w, h) * 0.017)), bold=False)
            l, t, r, b = d.textbbox((0, 0), card["disclosure"], font=f)
            d.text(((w - (r - l)) // 2 - l, h - round(h * 0.08)), card["disclosure"], font=f, fill=(255, 255, 255, 190))
        if card.get("logo") and pathlib.Path(card["logo"]).exists():
            lg = Image.open(card["logo"]).convert("RGBA")
            lw = round(w * 0.16)
            lg = lg.resize((lw, round(lw * lg.height / lg.width)))
            img.alpha_composite(lg, ((w - lw) // 2, round(h * 0.12)))
    img.save(dst)
    return dst


def fit_chain(w: int, h: int, pan: tuple[float, float, float] | None) -> str:
    return edit.video_chain(w, h, pan).removesuffix(",format=yuv420p")


def render(src_args: list[str], dur: float, w: int, h: int, dst: pathlib.Path, layer: pathlib.Path | None,
           pan: tuple[float, float] | None = None, end_card: bool = False, layer_fade_at: float | None = None) -> None:
    """One graded segment at w x h: fit (centre crop or sliding window), grade, overlay layer."""
    chain = fit_chain(w, h, (*pan, dur) if pan else None) + "," + GRADE
    if end_card:
        chain += ",gblur=sigma=10,eq=brightness=-0.22:saturation=0.8"
    base = ["ffmpeg", "-y", "-v", "error", *src_args]
    tail = ["-an", "-t", f"{dur:.3f}", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-r", str(FPS),
            "-pix_fmt", "yuv420p", str(dst)]
    if not layer:
        subprocess.run([*base, "-vf", chain, *tail], check=True)
        return
    fade = f",fade=t=in:st={layer_fade_at:.2f}:d=0.8:alpha=1" if layer_fade_at is not None else ""
    graph = (f"[0:v]{chain}[v];[1:v]format=rgba{fade}[o];[v][o]overlay=0:0:shortest=1,format=yuv420p")
    subprocess.run([*base, "-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.3f}", "-i", str(layer),
                    "-filter_complex", graph, *tail], check=True)


def beats(music: pathlib.Path) -> tuple[float, float]:
    """(seconds per beat, phase of the first beat) from an onset envelope; plain numpy."""
    sr, hop = 22050, 512
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(music), "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"],
                         capture_output=True).stdout
    x = np.frombuffer(raw, np.float32)
    n = len(x) // hop
    if n < 50:
        return 0.6, 0.0
    frames = x[:n * hop].reshape(n, hop)
    spec = np.abs(np.fft.rfft(frames * np.hanning(hop), axis=1))
    flux = np.maximum(np.diff(np.log1p(spec), axis=0), 0).sum(axis=1)
    flux = (flux - flux.mean()) / (flux.std() + 1e-9)
    fps = sr / hop
    lags = np.arange(int(fps * 60 / 150), int(fps * 60 / 70))
    ac = np.array([np.dot(flux[:-l], flux[l:]) for l in lags])
    period = lags[int(ac.argmax())]
    phase = max(range(period), key=lambda p: flux[p::period].sum())
    return float(period / fps), float(phase / fps)


def snap(durs: list[float], beat: float) -> list[float]:
    """Each shot a whole number of beats, so every cut lands on the music."""
    return [max(2, round(d / beat)) * beat for d in durs]


def join_effects(shots: list[dict]) -> list[tuple[dict | None, dict | None]]:
    """(head, tail) per shot. Forward into forward is a match cut (radial speed ramp); a change of
    section is a whip in alternating directions; inside a section, a plain cut. Simulated shots
    keep a clean head so the effect itself is seen from its first frame."""
    eff = [[None, None] for _ in shots]
    swing = "right"
    for i in range(len(shots) - 1):
        a, b = shots[i], shots[i + 1]
        if b.get("edit") or a.get("edit"):
            continue
        if a["move"] == "forward" and b["move"] == "forward":
            e = {"kind": "match"}
        elif a["section"] != b["section"]:
            e = {"kind": "whip", "dir": swing}
            swing = "left" if swing == "right" else "right"
        else:
            continue
        eff[i][1], eff[i + 1][0] = e, e
    return [tuple(x) for x in eff]


def cut_segments(shots: list[dict], clip_of, durs: list[float], work: pathlib.Path, effects=True) -> list[pathlib.Path]:
    """Native-size segments with their join effects (joins.py: real frames, blurred, no dissolves)."""
    effs = join_effects(shots) if effects else [(None, None)] * len(shots)
    segs = []
    for i, (s, d) in enumerate(zip(shots, durs)):
        src = clip_of(s)
        avail = edit.probe_duration(src)
        head, tail = effs[i]
        fps = joins.probe(src)[2]
        lost = (joins.WINDOW_FRAMES - joins.RAMP_FRAMES) / fps   # a speed ramp eats source frames
        d = min(d + lost * ((head is not None) + (tail is not None)), avail - 0.05)
        t_in = max(0.0, avail - d) if (s.get("edit") or {}).get("side") == "start" else 0.0
        dst = work / f"seg-{i:02d}.mp4"
        try:
            joins.render_segment(src, t_in, t_in + d, dst, head=head, tail=tail)
        except ValueError:
            joins.render_segment(src, t_in, t_in + d, dst)
        segs.append(dst)
    return segs


def master(segs: list[pathlib.Path], shots: list[dict], w: int, h: int, plan: dict, work: pathlib.Path,
           dst: pathlib.Path, music: pathlib.Path | None, card_still: pathlib.Path | None, portrait_pan: bool) -> None:
    parts = []
    pans = edit.plan_pans([{"dir": 0, "joined": False} for _ in segs]) if portrait_pan else [None] * len(segs)
    for i, (sg, s) in enumerate(zip(segs, shots)):
        lay = overlay_png(w, h, work / f"lay-{w}x{h}-{i}.png", plan.get("label"), s.get("disclose"))
        p = work / f"part-{w}x{h}-{i:02d}.mp4"
        render(["-i", str(sg)], edit.probe_duration(sg), w, h, p, lay, pans[i])
        parts.append(p)
    if card_still is not None:
        b = plan.get("brand") or {}
        sim = sorted({s["disclose"] for s in shots if s.get("disclose")})
        card = dict(b, disclosure=(b.get("disclosure") or ("Some lighting and motion virtually simulated: " +
                                                           ", ".join(x.lower() for x in sim) if sim else "")))
        lay = overlay_png(w, h, work / f"card-{w}x{h}.png", plan.get("label"), None, card)
        p = work / f"part-{w}x{h}-card.mp4"
        render(["-loop", "1", "-framerate", str(FPS), "-i", str(card_still)], END_CARD_S, w, h, p, lay,
               end_card=True, layer_fade_at=0.3)
        parts.append(p)
    silent = work / f"{dst.stem}-silent.mp4"
    edit.concat(parts, silent)
    total = edit.probe_duration(silent)
    if music:
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(silent), "-i", str(music), "-map", "0:v", "-map", "1:a",
                        "-af", f"atrim=0:{total:.3f},afade=t=in:d=0.3,afade=t=out:st={max(0, total - 2.0):.3f}:d=2",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest", str(dst)], check=True)
    else:
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(silent),
                        "-vf", f"fade=t=out:st={max(0, total - 0.5):.3f}:d=0.5", "-c:v", "libx264", "-crf", "17",
                        "-preset", "medium", "-pix_fmt", "yuv420p", str(dst)], check=True)


def last_frame(clip: pathlib.Path, dst: pathlib.Path) -> pathlib.Path:
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-sseof", "-0.1", "-i", str(clip), "-frames:v", "1", str(dst)],
                   check=True)
    return dst


def before_after(shots: list[dict], clip_of, photos: pathlib.Path, plan: dict, work: pathlib.Path,
                 dst: pathlib.Path, music: pathlib.Path | None, per: float) -> None:
    """The reference format: the original listing photo on top, the cinematic clip below, 9:16."""
    W, H, half = 1080, 1920, 960
    parts = []
    for i, s in enumerate(shots):
        src = clip_of(s)
        avail = edit.probe_duration(src)
        d = min(per, avail - 0.05)
        t_in = max(0.0, avail - d) if (s.get("edit") or {}).get("side") == "start" else 0.0
        if s.get("edit"):
            d = min(avail - 0.05, CLIP_S)
            t_in = 0.0
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        dd = ImageDraw.Draw(lay)
        f = font(30)
        for y, text in ((half - 70, "BEFORE  ·  listing photo"), (H - 70, "AFTER  ·  cinematic")):
            l, t, r, b = dd.textbbox((0, 0), text, font=f)
            dd.rounded_rectangle([30, y - 12, 30 + r - l + 32, y + b - t + 12], radius=18, fill=(0, 0, 0, 150))
            dd.text((46 - l, y - t), text, font=f, fill=(255, 255, 255, 255))
        dd.rectangle([0, half - 2, W, half + 2], fill=(255, 255, 255, 230))
        if plan.get("label"):
            f2 = font(26)
            l, t, r, b = dd.textbbox((0, 0), plan["label"], font=f2)
            dd.rectangle([30, 40, 30 + r - l + 24, 40 + b - t + 20], fill=(0, 0, 0, 150))
            dd.text((42 - l, 50 - t), plan["label"], font=f2, fill=(255, 255, 255, 255))
        if s.get("disclose"):
            f3 = font(24, bold=False)
            l, t, r, b = dd.textbbox((0, 0), s["disclose"], font=f3)
            dd.text((W - (r - l) - 36, H - 64), s["disclose"], font=f3, fill=(255, 255, 255, 220))
        lp = work / f"ba-lay-{i}.png"
        lay.save(lp)
        p = work / f"ba-{i:02d}.mp4"
        top = f"scale={W}:{half}:force_original_aspect_ratio=increase,crop={W}:{half},setsar=1"
        graph = (f"[0:v]{top},fps={FPS}[t];[1:v]{top},fps={FPS},{GRADE}[b];[t][b]vstack[v];"
                 f"[2:v]format=rgba[o];[v][o]overlay=0:0:shortest=1,format=yuv420p")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-loop", "1", "-framerate", str(FPS), "-t", f"{d:.3f}",
                        "-i", str(photos / s["photo"]), "-ss", f"{t_in:.3f}", "-t", f"{d:.3f}", "-i", str(src),
                        "-loop", "1", "-framerate", str(FPS), "-t", f"{d:.3f}", "-i", str(lp),
                        "-filter_complex", graph, "-an", "-t", f"{d:.3f}", "-c:v", "libx264", "-crf", "17",
                        "-preset", "medium", "-r", str(FPS), str(p)], check=True)
        parts.append(p)
    silent = work / "before-after-silent.mp4"
    edit.concat(parts, silent)
    total = edit.probe_duration(silent)
    if music:
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(silent), "-i", str(music), "-map", "0:v", "-map", "1:a",
                        "-af", f"atrim=0:{total:.3f},afade=t=out:st={max(0, total - 2):.3f}:d=2", "-c:v", "copy",
                        "-c:a", "aac", "-shortest", str(dst)], check=True)
    else:
        silent.replace(dst)


def cmd_assemble(a) -> int:
    out = pathlib.Path(a.out)
    photos = pathlib.Path(a.photos)
    plan = json.loads(pathlib.Path(a.plan or out / "plan.json").read_text())
    if a.clips_map:
        cmap = {k: pathlib.Path(v) for k, v in json.loads(pathlib.Path(a.clips_map).read_text()).items()}
        clip_of = lambda s: cmap.get(s["photo"] + "|" + s["technique"]) or cmap[s["photo"]]  # noqa: E731
        shots = [s for s in plan["shots"] if (s["photo"] + "|" + s["technique"]) in cmap or
                 (s["photo"] in cmap and not s.get("edit"))]
    else:
        best = json.loads((out / "best.json").read_text())
        clip_of = lambda s: pathlib.Path(best[s["photo"] + "|" + s["technique"]]["clip"])  # noqa: E731
        shots = [s for s in plan["shots"] if (s["photo"] + "|" + s["technique"]) in best]
    if not shots:
        sys.exit("no clips to cut: run `run` and `review`, or pass --clips-map")
    music = pathlib.Path(a.music) if a.music else None
    dl = out / "deliverables"
    dl.mkdir(exist_ok=True)
    work = out / "work"
    work.mkdir(exist_ok=True)

    durs = [s["use_s"] for s in shots]
    if music:
        beat, _ = beats(music)
        durs = snap(durs, beat)
        print(f"music: {60 / beat:.0f} BPM, every cut on a beat")
    hi = max(Image.open(photos / s["photo"]).size[1] for s in shots)
    src_h = min(qc.size(clip_of(s))[1] for s in shots)
    uhd = a.uhd and src_h >= 2100
    if a.uhd and not uhd:
        print(f"--uhd skipped: the clips are {src_h}p, so a 4K export would only be enlarged. True 4K needs the "
              f"clips bought in Kling's 4k mode (30 credits a 5 s clip) or a 4K upscale (FOUR_K.md).")
    W16 = (3840, 2160) if uhd else (1920, 1080)
    W9 = (2160, 3840) if uhd else (1080, 1920)
    card_still = last_frame(clip_of(shots[-1]), work / "card-still.png")

    # Full tour, both aspects
    segs = cut_segments(shots, clip_of, durs, work)
    master(segs, shots, *W16, plan, work, dl / "tour-16x9.mp4", music, card_still, False)
    master(segs, shots, *W9, plan, work, dl / "tour-9x16.mp4", music, card_still, True)

    # 15-second ad: the strongest shots, in tour order, plus the end card
    budget = 15.0 - END_CARD_S
    pick = sorted(range(len(shots)), key=lambda i: -(shots[i]["hero"] + (3 if shots[i]["section"] == "night" else 0)))
    chosen, used = [], 0.0
    for i in pick:
        d = 2.4 if not shots[i].get("edit") else 3.6
        if used + d <= budget + 0.01:
            chosen.append(i)
            used += d
    chosen.sort()
    ad_shots = [shots[i] for i in chosen]
    ad_durs = [2.4 if not s.get("edit") else 3.6 for s in ad_shots]
    ad_durs[-1] += max(0.0, budget - sum(ad_durs))
    if music:
        ad_durs = snap(ad_durs, beat)
    ad_work = work / "ad"
    ad_work.mkdir(exist_ok=True)
    ad_segs = cut_segments(ad_shots, clip_of, ad_durs, ad_work)
    master(ad_segs, ad_shots, *W16, plan, ad_work, dl / "ad-15s-16x9.mp4", music, card_still, False)
    master(ad_segs, ad_shots, *W9, plan, ad_work, dl / "ad-15s-9x16.mp4", music, card_still, True)

    # Before / after (reference format), 9:16
    ba_work = work / "ba"
    ba_work.mkdir(exist_ok=True)
    before_after(shots, clip_of, photos, plan, ba_work, dl / "before-after-9x16.mp4", music, per=3.0)

    # Individual graded clips for future editing (full length, native, no join effects)
    cl = dl / "clips"
    cl.mkdir(exist_ok=True)
    for i, s in enumerate(shots):
        src = clip_of(s)
        lay = overlay_png(*W16, work / f"clip-lay-{i}.png", plan.get("label"), s.get("disclose"))
        render(["-i", str(src)], edit.probe_duration(src), *W16, cl / f"{s['id']}-{s['technique']}.mp4", lay)
    edit.thumbnail(dl / "tour-16x9.mp4", dl / "thumbnail.jpg", at=1.0)
    summary = {k: round(edit.probe_duration(dl / k), 2) for k in
               ("tour-16x9.mp4", "tour-9x16.mp4", "ad-15s-16x9.mp4", "ad-15s-9x16.mp4", "before-after-9x16.mp4")}
    summary["clips"] = len(list(cl.glob("*.mp4")))
    summary["resolution"] = f"{W16[0]}x{W16[1]}"
    summary["music"] = str(music) if music else None
    summary["source_photo_height_max"] = hi
    (dl / "deliverables.json").write_text(json.dumps(summary, indent=1))
    print(json.dumps(summary, indent=1))
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("analyze", "plan", "run", "review", "assemble"):
        p = sub.add_parser(name)
        p.add_argument("--photos", required=True)
        p.add_argument("--out", required=True)
        if name == "analyze":
            p.add_argument("--vision", choices=["cli", "file"], default="cli")
            p.add_argument("--from", dest="from_file")
        if name == "plan":
            p.add_argument("--target", type=float, default=45.0)
            p.add_argument("--brand")
            p.add_argument("--label", help="on-screen tag on every frame, e.g. for an AI sample house")
            p.add_argument("--quote", action="store_true")
        if name == "run":
            p.add_argument("--go", action="store_true")
            p.add_argument("--max-credits", type=float, default=0)
            p.add_argument("--shots", nargs="*")
        if name == "assemble":
            p.add_argument("--music")
            p.add_argument("--uhd", action="store_true")
            p.add_argument("--clips-map")
            p.add_argument("--plan", help="cut from this plan instead of OUT/plan.json")
    a = ap.parse_args()
    if a.cmd == "analyze" and a.from_file:
        a.vision = "file"
    return {"analyze": cmd_analyze, "plan": cmd_plan, "run": cmd_run, "review": cmd_review,
            "assemble": cmd_assemble}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
