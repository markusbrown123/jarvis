#!/usr/bin/env python3
"""Stage 3 — motion. One photo becomes a few seconds of camera movement.

Backends:
  kenburns   ffmpeg zoompan. No API, no cost, runs anywhere. The control.
  fal:<slug> an image-to-video model through fal.run (Seedance, Kling, Veo…).
  runway     Runway Gen-4 / Gen-4.5 through the Runway developer API.
  higgsfield:<model>  Higgsfield's DoP through an API key (not needed on the CLI route).
  hf:<job_type>       Higgsfield models through the logged-in `higgsfield` CLI.

Every backend writes shot-NN.mp4 plus a manifest.json with what it cost and
how long it took, so the comparison is like-for-like.

Without a key, or with --dry-run, the model backends do not call anything:
they write the exact request body they would have sent and the billed cost,
so the price of a run is known before a cent is spent.

    python3 motion.py --plan out/demo/shotplan.json --backend kenburns
    python3 motion.py --plan out/demo/shotplan.json --backend fal:seedance-2-fast --dry-run
"""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import pathlib
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request

import ledger

FPS = 30
MASTER_W, MASTER_H = 1920, 1080

# ---------------------------------------------------------------------------
# Model registry.
#
# Endpoint ids, request field names and allowed durations were checked on
# 2026-10-25 against fal's own OpenAPI schemas
# (fal.ai/api/openapi/queue/openapi.json?endpoint_id=<id>) and Runway's docs.
# Prices: Seedance and Runway from the vendors' pages; Kling from fal's
# published $0.112/s (audio off). Re-check before quoting an agent.
#
# `durations` is what the model will actually generate. A shot shorter than
# the model's minimum is billed at the minimum, so the shortest allowed clip
# sets the cost floor of a many-shot walkthrough.
# ---------------------------------------------------------------------------
MODELS = {
    "kenburns": {
        "label": "ffmpeg Ken Burns (control)",
        "provider": "local",
        "price_per_s": 0.0,
        "durations": None,          # any duration, exactly
        "resolution": "1080p",
        "notes": "No generated motion. Pan/zoom on the real photo; cannot "
                 "invent anything, so room consistency is perfect by "
                 "construction. The bar the models have to beat.",
    },
    "fal:seedance-2-fast": {
        "label": "Seedance 2.0 Fast",
        "provider": "fal",
        "endpoint": "https://fal.run/bytedance/seedance-2.0/fast/image-to-video",
        "image_field": "image_url",
        "price_per_s": 0.2419,       # 720p, audio generation off
        "durations": {"min": 4, "max": 15, "step": 1},
        "resolution": "720p",
        "notes": "Start/end-frame control; the model usually recommended for "
                 "animating a product or interior photo without restyling it.",
    },
    "fal:kling-3-pro": {
        "label": "Kling 3.0 Pro",
        "provider": "fal",
        "endpoint": "https://fal.run/fal-ai/kling-video/v3/pro/image-to-video",
        "image_field": "start_image_url",
        "price_per_s": 0.112,        # audio off; $0.168/s with audio on
        "durations": {"min": 3, "max": 15, "step": 1},
        "resolution": "1080p",
        "notes": "Whole seconds from 3 to 15. Audio is on by default at a "
                 "higher rate, so the request switches it off.",
    },
    "runway:gen4-turbo": {
        "label": "Runway Gen-4 Turbo",
        "provider": "runway",
        "endpoint": "https://api.dev.runwayml.com/v1/image_to_video",
        "model_id": "gen4_turbo",
        "price_per_s": 0.05,        # 5 credits/s, $0.01 a credit
        "durations": {"min": 2, "max": 10, "step": 1},
        "resolution": "720p",
        "notes": "Lowest price per second and the shortest minimum clip "
                 "(any whole second from 2 to 10).",
    },
    # Higgsfield: the request shape, auth and status lifecycle are from its
    # official SDKs (@higgsfield/client 0.2.6, higgsfield-client 0.2.0, read
    # 2026-10-26): `Authorization: Key <id>:<secret>`, photos uploaded through
    # a presigned URL, POST /v1/image2video/dop, then poll the status_url
    # (queued, in_progress, completed; failed and nsfw are refunded). It bills
    # credits per clip, and what a credit costs depends on the plan, so the
    # dollar price per clip comes from HF_USD_PER_CLIP; with it unset nothing
    # is sent, so no run is ever uncosted. Clip length is the model's own
    # (edit.py trims to the plan).
    "higgsfield:dop-turbo": {
        "label": "Higgsfield DoP Turbo",
        "provider": "higgsfield",
        "path": "/v1/image2video/dop",
        "model_id": "dop-turbo",
        "price_per_s": None,
        "price_per_clip_env": "HF_USD_PER_CLIP",
        "durations": None,
        "resolution": "model default",
        "notes": "Higgsfield's camera-motion model, fast tier. One key also "
                 "reaches the other models in its catalogue (cloud.higgsfield.ai).",
    },
    "higgsfield:dop-standard": {
        "label": "Higgsfield DoP Standard",
        "provider": "higgsfield",
        "path": "/v1/image2video/dop",
        "model_id": "dop-standard",
        "price_per_s": None,
        "price_per_clip_env": "HF_USD_PER_CLIP_STANDARD",
        "durations": None,
        "resolution": "model default",
        "notes": "DoP's best-quality tier; slower and dearer than Turbo.",
    },
    # Higgsfield through its logged-in CLI (`higgsfield`, no API key): credits
    # per clip come from `higgsfield generate cost` before every call; the
    # per-second table below is only the fallback when the CLI is missing
    # (measured 2026-12-06 with `generate cost`, Plus plan). Dollars =
    # credits x HF_USD_PER_CREDIT; unset means the price is unknown and
    # nothing is sent.
    "hf:kling3_0_turbo": {
        "label": "Higgsfield Kling 3.0 Turbo", "provider": "hfcli",
        "job_type": "kling3_0_turbo", "credits_per_s": 1.5,
        "durations": {"min": 3, "max": 15, "step": 1}, "resolution": "720p",
        "extra": {"resolution": "720p", "aspect_ratio": "16:9"},
        "notes": "Cheapest Kling on Higgsfield; 1.5 credits/s.",
    },
    "hf:kling3_0": {
        "label": "Higgsfield Kling 3.0", "provider": "hfcli",
        "job_type": "kling3_0", "credits_per_s": 1.75,
        "durations": {"min": 3, "max": 15, "step": 1}, "resolution": "model default",
        "extra": {"aspect_ratio": "16:9"},
        "notes": "Kling 3.0 standard; 1.75 credits/s.",
    },
    "hf:wan2_7": {
        "label": "Higgsfield Wan 2.7", "provider": "hfcli",
        "job_type": "wan2_7", "credits_per_s": 1.5,
        "durations": {"min": 2, "max": 15, "step": 1}, "resolution": "model default",
        "extra": {"aspect_ratio": "16:9"},
        "notes": "1.5 credits/s, 2s minimum.",
    },
    "hf:grok_video_v15_lite": {
        "label": "Higgsfield Grok Video 1.5 Lite", "provider": "hfcli",
        "job_type": "grok_video_v15_lite", "credits_per_s": 1.0,
        "durations": {"min": 2, "max": 10, "step": 1}, "resolution": "model default",
        "extra": {"aspect_ratio": "16:9"},
        "notes": "Cheapest per second on Higgsfield (1 credit/s); quality untested on rooms.",
    },
    "hf:seedance_2_0": {
        "label": "Higgsfield Seedance 2.0", "provider": "hfcli",
        "job_type": "seedance_2_0", "credits_per_s": 4.5,
        "durations": {"min": 4, "max": 15, "step": 1}, "resolution": "model default",
        "extra": {"aspect_ratio": "16:9"},
        "notes": "4.5 credits/s, 4s minimum; the dear one.",
    },
    "hf:realtor_studio_video_lite": {
        "label": "Higgsfield Property Studio video (lite)", "provider": "hfcli",
        "job_type": "realtor_studio_video_lite", "credits_per_s": 2.5,
        "durations": {"min": 4, "max": 15, "step": 1}, "resolution": "1080p",
        "extra": {"aspect_ratio": "16:9", "generate_audio": "false"},
        "notes": "Higgsfield's own real-estate video model, 1080p only, 2.5 credits/s, 4s minimum.",
    },
}

ENV_KEYS = {"fal": "FAL_KEY", "runway": "RUNWAYML_API_SECRET",
            "higgsfield": "HF_KEY", "hfcli": None, "local": None}
HF_BASE = os.environ.get("HF_BASE_URL", "https://api.higgsfield.ai")


HF_CLI = shutil.which("higgsfield") or str(pathlib.Path.home() / ".npm-global/bin/higgsfield")
_cli_ok: bool | None = None
_credit_cache: dict = {}


def hf_cli_ready() -> bool:
    """The logged-in `higgsfield` CLI answers `account status`."""
    global _cli_ok
    if _cli_ok is None:
        try:
            r = subprocess.run([HF_CLI, "account", "status"], capture_output=True,
                               text=True, timeout=30)
            _cli_ok = r.returncode == 0 and "credits" in r.stdout
        except (OSError, subprocess.TimeoutExpired):
            _cli_ok = False
    return _cli_ok


def hf_args(model: dict, shot: dict, billed: float) -> list[str]:
    a = ["--prompt", shot["prompt"], "--duration", str(int(billed))]
    for k, v in model.get("extra", {}).items():
        a += [f"--{k}", v]
    if shot.get("path"):
        a += ["--start-image", str(shot["path"])]
    return a


def hf_credits(model: dict, shot: dict, billed: float) -> float | None:
    """Credits for one clip, asked of Higgsfield itself (free), else the table."""
    if hf_cli_ready():
        key = (model["job_type"], int(billed))
        if key not in _credit_cache:
            try:
                r = subprocess.run([HF_CLI, "generate", "cost", model["job_type"],
                                    *hf_args(model, {**shot, "path": None}, billed),
                                    "--json"], capture_output=True, text=True, timeout=60)
                _credit_cache[key] = float(json.loads(r.stdout)["credits"])
            except (OSError, subprocess.TimeoutExpired, ValueError, KeyError):
                _credit_cache[key] = None
        if _credit_cache[key] is not None:
            return _credit_cache[key]
    return round(billed * model["credits_per_s"], 4)


def get_key(provider: str) -> str:
    """Environment first, then the macOS Keychain (service = the env name, or jarvis-secret's)."""
    if provider == "hfcli":
        return "cli" if hf_cli_ready() else ""
    name = ENV_KEYS.get(provider)
    if not name:
        return ""
    if os.environ.get(name):
        return os.environ[name]
    # Higgsfield's SDKs also take the id and secret separately.
    if provider == "higgsfield" and os.environ.get("HF_API_KEY") and \
            os.environ.get("HF_API_SECRET"):
        return f"{os.environ['HF_API_KEY']}:{os.environ['HF_API_SECRET']}"
    # service = the env name, else `jarvis-secret set NAME` (service "jarvis", account NAME)
    for args in (["-s", name], ["-s", "jarvis", "-a", name]):
        try:
            r = subprocess.run(["security", "find-generic-password", *args,
                                "-w"], capture_output=True, text=True, timeout=10)
        except (OSError, subprocess.TimeoutExpired):
            return ""
        if r.returncode == 0 and r.stdout.strip():
            return r.stdout.strip()
    return ""


def shot_price(model: dict, billed: float, shot: dict | None = None) -> float | None:
    """Dollars for one shot, or None when the price isn't known."""
    if model["provider"] == "hfcli":
        try:
            usd = float(os.environ["HF_USD_PER_CREDIT"])
        except (KeyError, ValueError):
            return None
        return round(hf_credits(model, shot or {"prompt": "x"}, billed) * usd, 4)
    env = model.get("price_per_clip_env")
    if env:
        try:
            return round(float(os.environ[env]), 4)
        except (KeyError, ValueError):
            return None
    return round(billed * model["price_per_s"], 4)


def billable_seconds(model: dict, wanted: float) -> float:
    """What the vendor actually charges for, given what the plan asked for."""
    d = model.get("durations")
    if not d:
        return round(wanted, 2)
    if "choices" in d:
        for c in sorted(d["choices"]):
            if c >= wanted - 1e-6:
                return float(c)
        return float(max(d["choices"]))
    step = d.get("step", 1)
    n = max(d["min"], min(d["max"], -(-wanted // step) * step))
    return float(n)


# ---------------------------------------------------------------------------
# ffmpeg Ken Burns
# ---------------------------------------------------------------------------
ZOOM = 1.18


def zoompan_expr(move: str, frames: int) -> tuple[str, str, str]:
    """(z, x, y) expressions. `on` is the output frame index.

    z is written out in full rather than fed back from `zoom`, so the move is
    perfectly linear and a half-second difference in duration does not change
    how far the camera travels per second.
    """
    t = f"(on/{max(frames - 1, 1)})"
    cx, cy = "(iw-iw/zoom)/2", "(ih-ih/zoom)/2"
    z_fixed = f"{ZOOM}"
    if move == "push_in":
        return (f"1+{ZOOM - 1:.3f}*{t}", cx, cy)
    if move == "pull_out":
        return (f"{ZOOM}-{ZOOM - 1:.3f}*{t}", cx, cy)
    if move == "pan_right":
        return (z_fixed, f"(iw-iw/zoom)*{t}", cy)
    if move == "pan_left":
        return (z_fixed, f"(iw-iw/zoom)*(1-{t})", cy)
    if move == "tilt_down":
        return (z_fixed, cx, f"(ih-ih/zoom)*{t}")
    if move == "tilt_up":
        return (z_fixed, cx, f"(ih-ih/zoom)*(1-{t})")
    if move == "push_in_pan":
        return (f"1+{ZOOM - 1:.3f}*{t}", f"(iw-iw/zoom)*(0.3+0.4*{t})", cy)
    return (f"1+{ZOOM - 1:.3f}*{t}", cx, cy)


def kenburns_shot(src: pathlib.Path, dst: pathlib.Path, move: str,
                  duration: float, w: int, h: int) -> None:
    frames = max(int(round(duration * FPS)), 2)
    z, x, y = zoompan_expr(move, frames)
    # Upscale well past the output first: zoompan samples at output
    # resolution, so zooming a 1080p intermediate softens the frame badly.
    vf = (
        f"scale={w * 2}:{h * 2}:force_original_aspect_ratio=increase,"
        f"crop={w * 2}:{h * 2},"
        f"zoompan=z='{z}':x='{x}':y='{y}':d=1:s={w}x{h}:fps={FPS},"
        f"format=yuv420p"
    )
    cmd = ["ffmpeg", "-y", "-loglevel", "error",
           "-loop", "1", "-framerate", str(FPS), "-i", str(src),
           "-frames:v", str(frames), "-vf", vf,
           "-c:v", "libx264", "-preset", "medium", "-crf", "18",
           "-pix_fmt", "yuv420p", str(dst)]
    subprocess.run(cmd, check=True)


# ---------------------------------------------------------------------------
# Hosted models
# ---------------------------------------------------------------------------
def data_uri(path: pathlib.Path) -> str:
    mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode()


def backend_has_resolution(model: dict) -> bool:
    """Seedance takes resolution/aspect_ratio; Kling's schema has neither."""
    return model["image_field"] == "image_url"


def build_request(key: str, model: dict, shot: dict, billed: float) -> dict:
    """The request body, built the same way for dry-run and for real."""
    if model["provider"] == "fal":
        body = {
            "prompt": shot["prompt"],
            model["image_field"]: "<data-uri of " + shot["file"] + ">",
            "duration": str(int(billed)),       # fal's enum is strings
            "generate_audio": False,
        }
        if backend_has_resolution(model):
            body["resolution"] = model["resolution"]
            body["aspect_ratio"] = "16:9"
        return body
    if model["provider"] == "runway":
        return {
            "model": model["model_id"],
            "promptImage": "<data-uri of " + shot["file"] + ">",
            "promptText": shot["prompt"],
            "duration": int(billed),
            "ratio": "1280:720",
        }
    if model["provider"] == "higgsfield":
        return {
            "model": model["model_id"],
            "prompt": shot["prompt"],
            "input_images": [{"type": "image_url",
                              "image_url": "<uploaded copy of " + shot["file"] + ">"}],
        }
    if model["provider"] == "hfcli":
        return {"job_type": model["job_type"], "args": hf_args(
            model, {**shot, "path": "<" + shot["file"] + ">"}, billed)}
    raise ValueError(model["provider"])


def pending_get(dst: pathlib.Path) -> str | None:
    f = dst.parent / "pending.json"
    return json.loads(f.read_text()).get(dst.name) if f.exists() else None


def pending_set(dst: pathlib.Path, job_id: str | None) -> None:
    """Remember a paid job's id the moment it exists, so an interrupted run
    resumes it instead of paying again."""
    f = dst.parent / "pending.json"
    d = json.loads(f.read_text()) if f.exists() else {}
    if job_id:
        d[dst.name] = job_id
    else:
        d.pop(dst.name, None)
    f.write_text(json.dumps(d, indent=2) + "\n")


def post_json(url: str, body: dict, headers: dict, timeout: int = 900) -> dict:
    req = urllib.request.Request(
        url, data=json.dumps(body).encode(), method="POST",
        headers={"Content-Type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


def get_json(url: str, headers: dict, timeout: int = 60) -> dict:
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


def download(url: str, dst: pathlib.Path) -> None:
    with urllib.request.urlopen(url, timeout=600) as r, open(dst, "wb") as f:
        f.write(r.read())


def hf_upload(path: pathlib.Path, headers: dict) -> str:
    """Put a photo where Higgsfield can read it; returns its URL there."""
    mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    slot = post_json(f"{HF_BASE}/files/generate-upload-url",
                     {"content_type": mime}, headers, timeout=60)
    req = urllib.request.Request(
        slot["upload_url"], data=path.read_bytes(), method="PUT",
        headers=slot.get("upload_headers") or {"Content-Type": mime})
    with urllib.request.urlopen(req, timeout=300) as r:
        r.read()
    return slot["public_url"]


def hosted_shot(key: str, model: dict, shot: dict, dst: pathlib.Path,
                billed: float) -> dict:
    """Run one shot through a hosted model. Returns provider metadata."""
    provider = model["provider"]
    api_key = get_key(provider)
    if not api_key:
        raise RuntimeError(f"{ENV_KEYS[provider]} is not set")

    meta = {"vendor": provider, "model": model.get("model_id") or model.get("job_type")
            or key, "shot": shot["index"], "est": shot.get("_est_usd"),
            "listing": shot.get("_listing")}

    if provider == "hfcli":
        job = pending_get(dst)
        if not job:
            r = subprocess.run([HF_CLI, "generate", "create", model["job_type"],
                                *hf_args(model, shot, billed), "--json"],
                               capture_output=True, text=True, timeout=300)
            if r.returncode != 0:
                raise RuntimeError("higgsfield create failed: " + (r.stderr or r.stdout)[-300:])
            created = json.loads(r.stdout)
            first = created[0] if isinstance(created, list) else created
            job = first.get("id") or first.get("job_id") or (first.get("job") or {}).get("id")
            if not job:
                raise RuntimeError("no job id in higgsfield response: " + r.stdout[:200])
            pending_set(dst, job)
            ledger.log("higgsfield", meta["model"], shot["index"], meta["est"],
                       credits=hf_credits(model, shot, billed), job_id=job,
                       listing=meta["listing"])
        w = subprocess.run([HF_CLI, "generate", "wait", job, "--timeout", "20m",
                            "--quiet", "--json"], capture_output=True, text=True,
                           timeout=1300)
        try:
            done = json.loads(w.stdout)
            done = done[0] if isinstance(done, list) else done
        except ValueError:
            raise RuntimeError(f"higgsfield job {job} not finished; rerun resumes it")
        url = done.get("result_url")
        if done.get("status") != "completed" or not url:
            raise RuntimeError(f"higgsfield job {job}: {done.get('status')}")
        download(url, dst)
        pending_set(dst, None)
        return {"job_id": job}

    body = build_request(key, model, shot, billed)
    img = data_uri(pathlib.Path(shot["path"]))
    if provider == "fal":
        body[model["image_field"]] = img
        headers = {"Authorization": f"Key {api_key}"}
        res = post_json(model["endpoint"], body, headers)
        ledger.log("fal", key, shot["index"], meta["est"], status="created",
                   job_id=res.get("request_id"), listing=meta["listing"])
        url = (res.get("video") or {}).get("url") or res.get("video_url")
        if not url:
            raise RuntimeError(f"no video in fal response: {list(res)}")
        download(url, dst)
        return {"provider_response_keys": sorted(res)}

    if provider == "higgsfield":
        headers = {"Authorization": f"Key {api_key}",
                   "User-Agent": "automaton-walkthrough/1.0"}
        body["input_images"][0]["image_url"] = hf_upload(
            pathlib.Path(shot["path"]), headers)
        req = post_json(HF_BASE + model["path"], body, headers, timeout=120)
        rid = req["request_id"]
        status_url = req.get("status_url") or f"{HF_BASE}/requests/{rid}/status"
        for _ in range(240):
            time.sleep(5)
            st = get_json(status_url, headers)
            if st.get("status") == "completed":
                url = (st.get("video") or {}).get("url")
                if not url:
                    raise RuntimeError(f"no video in higgsfield response: {list(st)}")
                download(url, dst)
                return {"request_id": rid}
            if st.get("status") in ("failed", "nsfw", "canceled"):
                raise RuntimeError(f"higgsfield request {rid}: {st['status']}")
        raise RuntimeError(f"higgsfield request {rid} timed out")

    # Runway: create a task, then poll it.
    body["promptImage"] = img
    headers = {"Authorization": f"Bearer {api_key}",
               "X-Runway-Version": "2024-11-06"}
    task_id = pending_get(dst)
    if not task_id:
        task = post_json(model["endpoint"], body, headers)
        task_id = task["id"]
        pending_set(dst, task_id)
        ledger.log("runway", model["model_id"], shot["index"], meta["est"],
                   credits=round(billed * 5, 1), job_id=task_id,
                   listing=meta["listing"])
    status_url = f"https://api.dev.runwayml.com/v1/tasks/{task_id}"
    for _ in range(240):
        time.sleep(5)
        st = get_json(status_url, headers)
        if st.get("status") == "SUCCEEDED":
            download(st["output"][0], dst)
            pending_set(dst, None)
            return {"task_id": task_id}
        if st.get("status") in ("FAILED", "CANCELLED"):
            raise RuntimeError(f"runway task {task_id}: {st.get('failure')}")
    raise RuntimeError(f"runway task {task_id} timed out")


# ---------------------------------------------------------------------------
def run(plan: dict, backend: str, outdir: pathlib.Path, dry_run: bool,
        portrait: bool = False, max_spend: float | None = None) -> dict:
    if backend not in MODELS:
        raise SystemExit(f"unknown backend {backend!r}; "
                         f"one of: {', '.join(MODELS)}")
    model = MODELS[backend]
    outdir.mkdir(parents=True, exist_ok=True)
    w, h = (1080, 1920) if portrait else (MASTER_W, MASTER_H)

    key_name = ENV_KEYS[model["provider"]]
    have_key = model["provider"] == "local" or bool(get_key(model["provider"]))
    simulate = dry_run or not have_key

    entries, cost, wall, spent, unpriced = [], 0.0, 0.0, 0.0, 0
    for shot in plan["shots"]:
        dst = outdir / f"shot-{shot['index']:02d}.mp4"
        billed = billable_seconds(model, shot["duration_s"])
        shot_cost = shot_price(model, billed, shot)
        if shot_cost is None:
            unpriced += 1
        else:
            cost += shot_cost
        entry = {
            "index": shot["index"], "file": shot["file"], "room": shot["room"],
            "move": shot["move"], "planned_s": shot["duration_s"],
            "billed_s": billed, "cost_usd": shot_cost, "output": str(dst),
        }

        t0 = time.time()
        if model["provider"] == "local":
            kenburns_shot(pathlib.Path(shot["path"]), dst, shot["move"],
                          shot["duration_s"], w, h)
            entry["status"] = "ok"
        elif simulate:
            entry["status"] = "dry-run"
            entry["request"] = build_request(backend, model, shot, billed)
            entry["output"] = None
        elif dst.exists() and dst.stat().st_size > 0:
            entry["status"] = "cached"          # already paid for; never twice
        elif shot_cost is None:
            entry["status"] = "unpriced"        # never send what isn't costed
            entry["error"] = (f"set {model.get('price_per_clip_env') or 'HF_USD_PER_CREDIT'}"
                              " to the dollar price of one clip/credit on your plan")
            entry["output"] = None
        elif max_spend is not None and spent + shot_cost > max_spend + 1e-9:
            entry["status"] = "over-cap"
            entry["output"] = None
        else:
            try:
                spent += shot_cost
                shot["_est_usd"] = shot_cost
                shot["_listing"] = plan.get("listing_id") or plan.get("listing")
                entry.update(hosted_shot(backend, model, shot, dst, billed))
                entry["status"] = "ok"
            except Exception as e:                       # keep the run going
                entry["status"] = "error"
                entry["error"] = f"{type(e).__name__}: {e}"
                entry["output"] = None
        entry["elapsed_s"] = round(time.time() - t0, 2)
        wall += entry["elapsed_s"]
        entries.append(entry)
        price = "price ?" if shot_cost is None else f"${shot_cost:.4f}"
        print(f"  shot {shot['index']:>2} {shot['room']:<16} "
              f"{entry['status']:<8} {entry['billed_s']:>4.1f}s billed "
              f"{price}  {entry['elapsed_s']:>6.1f}s")

    manifest = {
        "backend": backend,
        "label": model["label"],
        "provider": model["provider"],
        "resolution": model["resolution"],
        "price_per_s_usd": model.get("price_per_s"),
        "price_per_clip_usd": (shot_price(model, 0)
                               if model.get("price_per_clip_env") else None),
        "credits_per_s": model.get("credits_per_s"),
        "simulated": simulate,
        "key_present": have_key,
        "portrait": portrait,
        "shot_count": len(entries),
        "planned_total_s": round(sum(s["duration_s"] for s in plan["shots"]), 2),
        "billed_total_s": round(sum(e["billed_s"] for e in entries), 2),
        # None when the price isn't known (set the model's price variable).
        "cost_usd": None if unpriced else round(cost, 4),
        "spent_usd": round(spent, 4),
        "max_spend_usd": max_spend,
        "generation_wall_s": round(wall, 2),
        "shots": entries,
    }
    (outdir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    return manifest


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--plan", default="out/demo/shotplan.json")
    ap.add_argument("--backend", required=True, choices=list(MODELS))
    ap.add_argument("--out")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--portrait", action="store_true")
    ap.add_argument("--max-spend", type=float, default=None,
                    help="stop paying for new shots once this many dollars "
                         "have been spent in this run")
    args = ap.parse_args()

    plan = json.loads(pathlib.Path(args.plan).read_text())
    outdir = pathlib.Path(args.out or
                          pathlib.Path(args.plan).parent /
                          ("shots-" + args.backend.replace(":", "-")))
    m = run(plan, args.backend, outdir, args.dry_run, args.portrait,
            args.max_spend)
    tag = " (simulated — no key / dry run)" if m["simulated"] else ""
    cost = "price unknown" if m["cost_usd"] is None else f"${m['cost_usd']:.2f}"
    print(f"\n{m['label']}: {m['billed_total_s']}s billed for "
          f"{m['planned_total_s']}s of clip, {cost}{tag}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
