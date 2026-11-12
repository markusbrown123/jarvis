#!/usr/bin/env python3
"""Review the 20-image consistency test: contact pages, automatic checks, a scorecard, a verdict.

  look_review.py pages [--backend runway]    contact pages in out/look/<backend>/review/ (anchor + sheet strip on top, 6 tests per page)
  look_review.py auto  [--backend runway]    file checks: missing, wrong size, blank, near-duplicates
  look_review.py template [--backend ...]    write review.json to fill in (one entry per test shot, traits null)
  look_review.py score [--backend ...]       read review.json, print the verdict against the pass bar

Review rules (also in LOOK.md):
  Trait values: true / false / null.  null = not visible in this shot (counts neither way), except same_person and
  adult_clothed_wholesome which must be true or false.
  "Beauty mark left" means: on the same side as in the anchor. Chosen anchor must have it under HER left eye,
  which is on the viewer's right in a front-facing photo. Image models mix left and right up, so check against the anchor.
  `extra_ok` is true only if every `extra` check listed for that shot holds.
"""
import argparse
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import look_shots as LS  # noqa: E402

BASE = LS.BASE
OUT = BASE / "out" / "look"
HARD = ["beauty_mark_left", "hazel_eyes", "chestnut_fringe"]
BAR = dict(shots_pass=17, group_min_rate=0.5, hard_trait_rate=0.9)


def test_files(backend: str) -> dict[str, pathlib.Path]:
    d = OUT / backend / "test"
    return {p.name.split("_")[0]: p for p in sorted(d.glob("t*_*.png"))} if d.exists() else {}


def sheet_files(backend: str) -> list[pathlib.Path]:
    b = OUT / backend
    out = [b / "anchor.png"] if (b / "anchor.png").exists() else []
    out += sorted((b / "sheet").glob("s*_*.png")) if (b / "sheet").exists() else []
    return out


def ahash(path: pathlib.Path):
    from PIL import Image
    px = list(Image.open(path).convert("L").resize((8, 8)).tobytes())
    m = sum(px) / 64
    return [1 if p > m else 0 for p in px]


def cmd_auto(backend: str) -> int:
    from PIL import Image, ImageStat
    files = test_files(backend)
    bad = 0
    for t in LS.TESTS:
        if t["id"] not in files:
            print(f"{t['id']}: MISSING")
            bad += 1
    hashes = {}
    for i, p in files.items():
        im = Image.open(p)
        w, h = im.size
        if h < w:
            print(f"{i}: landscape {w}x{h}, expected portrait")
            bad += 1
        if min(w, h) < 512:
            print(f"{i}: small {w}x{h}")
            bad += 1
        if ImageStat.Stat(im.convert("L")).stddev[0] < 8:
            print(f"{i}: nearly blank")
            bad += 1
        hashes[i] = ahash(p)
    ids = sorted(hashes)
    dups = [(a, b) for x, a in enumerate(ids) for b in ids[x + 1:]
            if sum(u != v for u, v in zip(hashes[a], hashes[b])) <= 3]
    for a, b in dups[:8]:
        print(f"{a} and {b} look near-identical: the pipeline may be ignoring the scene")
    if len(dups) > 8:
        print(f"... and {len(dups) - 8} more near-identical pairs ({len(dups)} of 190 pairs)")
    bad += len(dups) > 0
    print(f"auto: {len(files)} of 20 present, {bad} problems")
    return 1 if bad else 0


def cmd_pages(backend: str) -> int:
    from PIL import Image, ImageDraw
    files = test_files(backend)
    if not files:
        sys.exit(f"no test images in {OUT / backend / 'test'}")
    d = OUT / backend / "review"
    d.mkdir(parents=True, exist_ok=True)
    TW, TH, PAD = 560, 746, 14

    def fit(p, w, h):
        im = Image.open(p).convert("RGB")
        im.thumbnail((w, h))
        return im

    strip = sheet_files(backend)
    ids = [t["id"] for t in LS.TESTS if t["id"] in files]
    pages = []
    for pi in range(0, len(ids), 6):
        chunk = ids[pi:pi + 6]
        W = 3 * TW + 4 * PAD
        sh = 220
        H = sh + PAD + 2 * (TH + 30) + 3 * PAD
        pg = Image.new("RGB", (W, H), (245, 242, 235))
        dr = ImageDraw.Draw(pg)
        x = PAD
        for p in strip[:6]:
            im = fit(p, int(sh * .75), sh)
            pg.paste(im, (x, PAD))
            dr.text((x, PAD + sh - 12), p.stem[:14], fill=(0, 0, 0))
            x += im.width + PAD
        for k, i in enumerate(chunk):
            col, row = k % 3, k // 3
            ox = PAD + col * (TW + PAD)
            oy = sh + 2 * PAD + row * (TH + 30 + PAD)
            im = fit(files[i], TW, TH)
            pg.paste(im, (ox, oy + 24))
            t = next(t for t in LS.TESTS if t["id"] == i)
            dr.text((ox, oy), f"{i} [{t['group']}] {t['scene'][:60]}", fill=(0, 0, 0))
        out = d / f"page_{pi // 6 + 1}.png"
        pg.save(out)
        pages.append(out)
    print("\n".join(str(p) for p in pages))
    return 0


def cmd_template(backend: str) -> int:
    p = OUT / backend / "review.json"
    if p.exists():
        sys.exit(f"{p} exists; not overwriting")
    data = {"reviewer": "", "date": "", "backend": backend,
            "anchor_has_mark_on_viewer_right": None,
            "shots": {t["id"]: {"group": t["group"], "extra_checks": t["extra"], "extra_ok": None,
                                **{k: None for k in LS.TRAITS}, "note": ""} for t in LS.TESTS}}
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, indent=1))
    print(p)
    return 0


def cmd_score(backend: str) -> int:
    p = OUT / backend / "review.json"
    if not p.exists():
        sys.exit(f"{p} not found: run `template`, fill it in, run `score`")
    data = json.loads(p.read_text())
    shots = data["shots"]
    incomplete = [i for i, s in shots.items() if s["same_person"] is None or s["adult_clothed_wholesome"] is None]
    if incomplete:
        print("not scored yet (same_person / adult_clothed_wholesome empty):", ", ".join(incomplete))
        return 2
    if data.get("anchor_has_mark_on_viewer_right") is not True:
        print("WARNING: anchor not confirmed to have the beauty mark under her left eye (viewer's right)")
    problems = []
    passed = []
    for i, s in shots.items():
        ok = s["same_person"] and all(s[k] is not False for k in HARD) and s["extra_ok"] is not False
        (passed if ok else []).append(i)
    n = len(shots)
    print(f"shots passing: {len(passed)}/{n} (bar {BAR['shots_pass']})")
    if len(passed) < BAR["shots_pass"]:
        problems.append("too few shots pass")
    if any(not s["adult_clothed_wholesome"] for s in shots.values()):
        problems.append("HARD STOP: a shot is not adult/clothed/wholesome: " +
                        ", ".join(i for i, s in shots.items() if not s["adult_clothed_wholesome"]))
    for k in HARD + ["same_person"]:
        seen = [s[k] for s in shots.values() if s[k] is not None]
        rate = sum(seen) / len(seen) if seen else 0
        print(f"  {k:<18} {sum(seen)}/{len(seen)} = {rate:.0%}")
        if k in HARD and seen and rate < BAR["hard_trait_rate"]:
            problems.append(f"{k} only {rate:.0%} (bar {BAR['hard_trait_rate']:.0%})")
    groups = {}
    for i, s in shots.items():
        groups.setdefault(s["group"], []).append(i in passed)
    for g, v in groups.items():
        r = sum(v) / len(v)
        print(f"  group {g:<10} {sum(v)}/{len(v)}")
        if r < BAR["group_min_rate"]:
            problems.append(f"group '{g}' passes only {sum(v)}/{len(v)}: that is what to fix next")
    fails = [i for i in shots if i not in passed]
    if fails:
        print("failing:", ", ".join(f"{i} ({shots[i]['note'] or 'no note'})" for i in fails))
    if problems:
        print("VERDICT: not yet.\n - " + "\n - ".join(problems))
        return 1
    print("VERDICT: pass. The look is consistent enough to start the first nine posts.")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["pages", "auto", "template", "score"])
    ap.add_argument("--backend", default="runway", choices=["runway", "mock"])
    a = ap.parse_args()
    return {"pages": cmd_pages, "auto": cmd_auto, "template": cmd_template, "score": cmd_score}[a.cmd](a.backend)


if __name__ == "__main__":
    sys.exit(main())
