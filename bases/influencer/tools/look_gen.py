#!/usr/bin/env python3
"""The Look pipeline: anchor candidates -> reference sheet -> 20-image consistency test.

Nothing is spent unless you pass --go. Without it every command prints the requests and the cost.
Backends: `runway` (real, paid, Runway developer API) and `mock` (free placeholder images, to test the pipeline).
Key: RUNWAYML_API_SECRET from the environment, else the macOS Keychain (service = that name). Never from a file.

  look_gen.py plan                         cost table for the whole run, by model
  look_gen.py anchor [--n 6 --start 1]     N text-only candidates for the face (8 credits each at 1080p, gen4_image)
  look_gen.py pick anchor_03               choose the face: copies it to out/look/<backend>/anchor.png
  look_gen.py sheet                        s2..s6 from the anchor (s1 is the anchor itself)
  look_gen.py test [--only t07,t08]        the 20 test images, each with 2-3 sheet images attached
  add --backend mock|runway  --model gen4_image|gen4_image_turbo  --go  --max-usd 3.00

Review comes next: look_review.py.
"""
import argparse
import base64
import concurrent.futures as cf
import io
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import look_shots as LS  # noqa: E402

BASE = LS.BASE
OUT = BASE / "out" / "look"
API = "https://api.dev.runwayml.com/v1"
VERSION = "2024-11-06"
KEY_NAME = "RUNWAYML_API_SECRET"
RATIO = "1080:1440"  # 3:4 portrait, valid for gen4_image and gen4_image_turbo (docs.dev.runwayml.com/api, text_to_image)

# Credits per image. Source: docs.dev.runwayml.com/guides/pricing (read 2026-11-12); $0.01 per credit.
CREDITS = {"gen4_image": 8, "gen4_image_turbo": 2}   # gen4_image: 8 at 1080p (5 at 720p); turbo: 2 at any size
USD_PER_CREDIT = 0.01
MAX_REFS = 3


def get_key() -> str:
    if os.environ.get(KEY_NAME):
        return os.environ[KEY_NAME].strip()
    try:
        r = subprocess.run(["security", "find-generic-password", "-s", KEY_NAME, "-w"],
                           capture_output=True, text=True, timeout=10)
        return r.stdout.strip() if r.returncode == 0 else ""
    except (OSError, subprocess.TimeoutExpired):
        return ""


def key_problem(k: str) -> str:
    if not k:
        return "no key found (environment or Keychain)"
    if not (k.startswith("key_") and len(k) == 132):
        return f"key is {len(k)} characters; Runway keys are 'key_' + 128 hex characters = 132"
    return ""


def http(method: str, url: str, key: str = "", body: dict | None = None, timeout: int = 60):
    h = {"User-Agent": "jarvis-look/1"}
    if key:
        h["Authorization"] = f"Bearer {key}"
        h["X-Runway-Version"] = VERSION
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        h["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {url.split('?')[0]} -> {e.code}: {e.read()[:400].decode('utf8', 'replace')}")


def balance(key: str) -> float:
    return float(json.loads(http("GET", f"{API}/organization", key))["creditBalance"])


# ---------------------------------------------------------------- shots -> jobs

def seed_for(job_id: str) -> int:
    return 1000 + sum(ord(c) * (i + 1) for i, c in enumerate(job_id)) % 100000


def refs_for(shot: dict) -> list[str]:
    """Which sheet images go with a shot (max 3). Far shots get the body; close shots get both three-quarters."""
    sid = shot["id"]
    if sid in ("t06", "t07", "t16", "t19"):
        return ["maren_front", "maren_body"]
    if sid in ("t03", "t12"):
        return ["maren_front", "maren_right", "maren_left"]
    if sid in ("t04", "t05", "t14"):
        return ["maren_front", "maren_left", "maren_profile"]
    return ["maren_front", "maren_left", "maren_right"]


def tag_files(backend: str) -> dict[str, pathlib.Path]:
    d = OUT / backend / "sheet"
    return {"maren_front": OUT / backend / "anchor.png",
            **{s["tag"]: d / f"{s['id']}_{s['tag']}.png" for s in LS.SHEET if s["id"] != "s1"}}


def jobs(stage: str, backend: str, n: int, only: list[str] | None, start: int = 1) -> list[dict]:
    out = []
    if stage == "anchor":
        for i in range(start, start + n):
            jid = f"anchor_{i:02d}"
            out.append(dict(id=jid, prompt=LS.build_prompt(LS.ANCHOR_SHOT, "anchor"), refs=[], seed=seed_for(jid),
                            file=OUT / backend / "anchor_candidates" / f"{jid}.png"))
    elif stage == "sheet":
        for s in LS.SHEET:
            if s["id"] == "s1":
                continue
            out.append(dict(id=s["id"], prompt=LS.build_prompt(s, "refs", ["maren_front"]), refs=["maren_front"],
                            seed=seed_for(s["id"]), file=OUT / backend / "sheet" / f"{s['id']}_{s['tag']}.png"))
    elif stage == "test":
        for t in LS.TESTS:
            if only and t["id"] not in only:
                continue
            r = refs_for(t)
            out.append(dict(id=t["id"], prompt=LS.build_prompt(t, "refs", [r[0]]), refs=r, seed=seed_for(t["id"]),
                            file=OUT / backend / "test" / f"{t['id']}_{t['group']}.png"))
    for j in out:
        probs = LS.lint_prompt(j["prompt"])
        if probs:
            sys.exit(f"prompt lint failed for {j['id']}: {probs}")
    return out


# ---------------------------------------------------------------- backends

def data_uri(path: pathlib.Path) -> str:
    from PIL import Image
    im = Image.open(path).convert("RGB")
    im.thumbnail((1536, 1536))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=90)
    if buf.tell() > 3_500_000:  # data URI limit is 5 MB; base64 adds a third
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=75)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def run_runway(job: dict, model: str, key: str, tags: dict[str, pathlib.Path]) -> dict:
    body = {"model": model, "promptText": job["prompt"], "ratio": RATIO, "seed": job["seed"]}
    if job["refs"]:
        body["referenceImages"] = [{"uri": data_uri(tags[t]), "tag": t} for t in job["refs"][:MAX_REFS]]
    task = json.loads(http("POST", f"{API}/text_to_image", key, body))
    tid = task["id"]
    for _ in range(120):
        time.sleep(3)
        st = json.loads(http("GET", f"{API}/tasks/{tid}", key))
        if st["status"] == "SUCCEEDED":
            job["file"].parent.mkdir(parents=True, exist_ok=True)
            job["file"].write_bytes(http("GET", st["output"][0], timeout=120))
            return {"task_id": tid}
        if st["status"] in ("FAILED", "CANCELLED"):
            raise RuntimeError(f"task {tid} {st['status']}: {st.get('failure')} {st.get('failureCode')}")
    raise RuntimeError(f"task {tid} timed out")


def run_mock(job: dict, model: str, key: str, tags) -> dict:
    from PIL import Image, ImageDraw
    w, h = 540, 720
    r = job["seed"]
    im = Image.new("RGB", (w, h), (200 + r % 40, 190 + r % 30, 170 + r % 50))
    d = ImageDraw.Draw(im)
    d.ellipse((w * .3, h * .15, w * .7, h * .5), fill=(150 + r % 60, 110, 90))
    d.text((12, 12), f"MOCK {job['id']}", fill=(0, 0, 0))
    d.text((12, h - 40), "refs: " + ",".join(job["refs"]) or "none", fill=(0, 0, 0))
    d.text((12, h - 24), job["prompt"][:70], fill=(0, 0, 0))
    job["file"].parent.mkdir(parents=True, exist_ok=True)
    im.save(job["file"])
    return {"task_id": f"mock-{job['id']}"}


# ---------------------------------------------------------------- ledger

def ledger_path(backend):
    return OUT / backend / "ledger.json"


def load_json(p, default):
    return json.loads(p.read_text()) if p.exists() else default


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["plan", "anchor", "pick", "sheet", "test"])
    ap.add_argument("arg", nargs="?")
    ap.add_argument("--backend", default="runway", choices=["runway", "mock"])
    ap.add_argument("--model", default="gen4_image", choices=list(CREDITS))
    ap.add_argument("--n", type=int, default=6)
    ap.add_argument("--start", type=int, default=1, help="first anchor candidate number (7 for a second batch)")
    ap.add_argument("--only", default="")
    ap.add_argument("--go", action="store_true", help="actually send requests (and spend credits on runway)")
    ap.add_argument("--max-usd", type=float, default=3.00, help="cumulative cap across runs for this backend")
    a = ap.parse_args()
    only = [x for x in a.only.split(",") if x]

    if a.cmd == "plan":
        print(f"{'model':<18}{'anchor x%d' % a.n:>12}{'sheet x5':>10}{'test x20':>10}{'total':>9}   (USD, 8 credits=$0.08)")
        for m, c in CREDITS.items():
            an, sh, te = a.n * c, 5 * c, 20 * c
            # candidates are text-only; sheet and test need references, so turbo (references required) is only valid there
            print(f"{m:<18}{an * .01:>12.2f}{sh * .01:>10.2f}{te * .01:>10.2f}{(an + sh + te) * .01:>9.2f}")
        print("A full re-run of the 20 tests costs $%.2f (gen4_image) or $%.2f (turbo). Prices: docs.dev.runwayml.com/guides/pricing."
              % (20 * CREDITS["gen4_image"] * .01, 20 * CREDITS["gen4_image_turbo"] * .01))
        print("gen4_image_turbo needs at least one reference image, so it cannot make the anchor candidates; use gen4_image there.")
        return 0

    if a.cmd == "pick":
        src = OUT / a.backend / "anchor_candidates" / f"{a.arg}.png"
        if not src.exists():
            sys.exit(f"{src} not found")
        dst = OUT / a.backend / "anchor.png"
        dst.write_bytes(src.read_bytes())
        print(f"anchor set: {a.arg} -> {dst}. Next: look_gen.py sheet")
        return 0

    stage = a.cmd
    if stage == "anchor" and a.model == "gen4_image_turbo" and a.backend == "runway":
        sys.exit("gen4_image_turbo requires reference images; use --model gen4_image for the anchor")
    tags = tag_files(a.backend)
    if stage in ("sheet", "test"):
        missing = [t for t in {r for j in jobs(stage, a.backend, a.n, only, a.start) for r in j["refs"]} if not tags[t].exists()]
        if missing:
            nxt = "pick the anchor first (anchor, then pick)" if "maren_front" in missing else "run `sheet` first"
            sys.exit(f"missing reference images {missing}: {nxt}")
    js = jobs(stage, a.backend, a.n, only, a.start)
    per = CREDITS[a.model] if a.backend == "runway" else 0
    cost = len(js) * per * USD_PER_CREDIT
    led = load_json(ledger_path(a.backend), {"spent_usd": 0.0, "images": 0})
    print(f"{stage}: {len(js)} images, model {a.model}, backend {a.backend}, cost ${cost:.2f} "
          f"(spent so far ${led['spent_usd']:.2f}, cap ${a.max_usd:.2f})")
    if not a.go:
        for j in js[:3]:
            print(f"  {j['id']} refs={j['refs']} seed={j['seed']}\n    {j['prompt'][:200]}...")
        print("dry run: nothing sent. Add --go to run.")
        return 0

    key = ""
    if a.backend == "runway":
        key = get_key()
        prob = key_problem(key)
        if prob:
            sys.exit(f"stopped before spending: {prob}")
        if led["spent_usd"] + cost > a.max_usd + 1e-9:
            sys.exit(f"stopped: ${led['spent_usd']:.2f} + ${cost:.2f} would pass the ${a.max_usd:.2f} cap (raise --max-usd to allow)")
        bal = balance(key)
        print(f"Runway balance: {bal:.0f} credits, this run needs {len(js) * per}")
        if bal < len(js) * per:
            sys.exit("stopped: not enough credits")

    run = run_runway if a.backend == "runway" else run_mock
    man_p = OUT / a.backend / "manifest.json"
    man = load_json(man_p, {})
    failures = 0

    def one(j):
        return j, run(j, a.model, key, tags)

    with cf.ThreadPoolExecutor(max_workers=3) as ex:
        futs = [ex.submit(one, j) for j in js]
        for f in cf.as_completed(futs):
            try:
                j, meta = f.result()
            except Exception as e:  # noqa: BLE001
                failures += 1
                print("  FAILED:", e)
                continue
            man[j["id"]] = dict(prompt=j["prompt"], refs=j["refs"], seed=j["seed"], model=a.model, ratio=RATIO,
                                file=str(j["file"].relative_to(BASE)), **meta)
            led["spent_usd"] = round(led["spent_usd"] + per * USD_PER_CREDIT, 2)
            led["images"] += 1
            print(f"  ok {j['id']} -> {j['file'].name}")
            man_p.parent.mkdir(parents=True, exist_ok=True)
            man_p.write_text(json.dumps(man, indent=1))
            ledger_path(a.backend).write_text(json.dumps(led))
    if stage == "sheet":
        print("Sheet done. Next: look_review.py pages --backend", a.backend, "(look at s2..s6 before running the test)")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
