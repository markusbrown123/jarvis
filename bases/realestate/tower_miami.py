#!/usr/bin/env python3
"""Vireo Bay (fictional Miami concept tower): AI stills for the premium building explorer.

Every paid call is quoted first (free `higgsfield generate cost`), logged in spend.jsonl the moment its job id
exists, and refused if it would take the job past CAP_CREDITS (Markus's hard cap: 10 USD ~ 204 credits).

    python3 tower_miami.py plan                       # free: quote every shot (draft + upscale), show spend vs cap
    python3 tower_miami.py draft hero-day --go        # PAID: one 1k draft (new attempt each run)
    python3 tower_miami.py score hero-day 1 8 "notes" # record my own review score for an attempt
    python3 tower_miami.py approve hero-day 1         # mark an attempt as the approved final (score must be >= 7)
    python3 tower_miami.py upscale hero-day --go      # PAID: upscale the approved draft only
    python3 tower_miami.py export                     # free: approved finals -> kit/public/explorer/vireo/img (jpeg < 500 KB)
    python3 tower_miami.py spent                      # ledger totals for this job

Raw output lives in out/miami-tower/ (git-ignored). Nothing is sent or published.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import subprocess
import sys

import ledger
from motion import HF_CLI, download, hf_cli_ready
from transitions import job_id_of

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / "out" / "miami-tower"
REVIEW = OUT / "review.json"
KIT_IMG = HERE.parent / "sites" / "kit" / "public" / "explorer" / "vireo" / "img"
LISTING = "miami-tower"
MODEL = "nano_banana_2_1"
UPSCALE = "bytedance_image_upscale"
CAP_CREDITS = 204.0
USD = float(os.environ.get("HF_USD_PER_CREDIT") or 0.049)
MIN_SCORE = 7

BUILDING = ("Vireo Bay, a slender 30-storey luxury waterfront condominium tower in pale cream limestone and white, with "
            "bronze-framed floor-to-ceiling glass and a deep rounded terrace on every floor with a glass balustrade, the terraces "
            "alternating left and right so the silhouette gently ripples, a slim flat crown with a lit open-air sky terrace under a "
            "thin white pergola, and a two-storey podium with a pool deck and tall palms at the water's edge")
TAIL = "No people, no text, no watermarks, no logos, no signage."
STYLE_A = ("Interior finishes (identical in every image of this residence): wide-plank pale smoked-oak floors, honed travertine feature "
           "walls, ivory boucle curved sofa, terracotta velvet lounge chairs, warm brushed-brass lighting, matte black window frames, "
           "soft linen curtains, sea-glass green ceramic accents")
STYLE_B = ("Interior finishes (identical in every image of this residence): cream limestone floors, fluted walnut wall panelling, "
           "sand-coloured linen sofas with a rust leather chair, smoked brass fixtures, matte black window frames, sheer ivory curtains, "
           "deep green velvet accents")
STYLE_P = ("Interior finishes (identical in every image of this residence): large-format white stone floors, dark bronze and "
           "ribbed-glass details, oyster silk and cognac leather seating, a sculptural travertine dining table, soft brass "
           "lighting, matte black window frames, a double-height feeling with a very high ceiling")
EYE = "Photorealistic luxury real-estate interior photograph at eye height (1.5 m), wide 20 mm lens, level verticals, natural"
VIEW_E = "east over Biscayne Bay toward the low Miami Beach skyline"
GLOW = "warm late-afternoon light, pink and peach sky over the bay"


def cutaway(plan: str, name: str, size: str, layout: str, style: str) -> str:
    return (f"Isometric architectural cutaway visualization of ONE entire floor of a luxury condominium: the single residence '{name}', "
            f"{size}. Viewed from above at about 40 degrees from the front-left. The whole floor is one rectangular slab; the near walls "
            "are cut at knee height so we see inside, the far walls stand full height with tall glass windows; a continuous terrace with a "
            "glass balustrade runs along the whole long glass side at the back of the image, facing the bay. Fully furnished. "
            f"{layout} {style}. Soft studio lighting, small warm glowing lamps, a plain dark pine-green background, clean 3D architectural "
            "render, extremely tidy. The slab is a clean simple rectangle with no notches, and every interior partition wall is cut low at waist height so every room is fully visible from above. " + TAIL + " Leave a margin around the slab.")


SPEC: list[dict] = [
    {"id": "hero-day", "kind": "hero", "aspect": "16:9", "refs": [],
     "prompt": (f"Photorealistic architectural photograph of {BUILDING}, seen across calm Biscayne Bay from the water at golden-hour sunset. "
                "The tower is centred in the frame, complete from the crown to the base, with open sky above the crown and water below the base; "
                "the sun sets behind it so the facade is softly shaded with a warm glow and lit windows; peach and violet sky, glassy bay with "
                "soft reflections of the lights, a few low mid-rise neighbours and palms at either side. " + TAIL),
     "dest": "hero.jpg", "final": [2880, 1620]},
    {"id": "hero-night", "kind": "hero", "aspect": "16:9", "refs": ["hero-day"],
     "prompt": ("Using the reference image, show the exact same tower, framing, camera position, neighbouring buildings and water, "
                "now at deep blue hour after sunset: a deep indigo sky with a thin warm glow on the horizon, nearly every window warmly "
                "lit, the terraces and the sky terrace lit, glowing reflections on the dark bay. Change nothing else. " + TAIL),
     "dest": "hero-night.jpg", "final": [2880, 1620]},
    {"id": "A-cutaway", "kind": "cutaway", "aspect": "3:2", "refs": [],
     "prompt": cutaway("A", "The Bay Residence", "about 60 by 36 feet, two bedrooms",
                       "Layout left to right along the glass: a great room with a long sofa group and a dining table (the largest space), "
                       "then an open kitchen with a long island, then the primary bedroom with a king bed. Behind them, nearer the camera: "
                       "an entry foyer at the far left, a second bedroom, a shared bath, the primary bath with a freestanding tub, and a "
                       "walk-in dressing room at the right.", STYLE_A),
     "dest": "plates/A.jpg", "final": [2400, 1500]},
    {"id": "B-cutaway", "kind": "cutaway", "aspect": "3:2", "refs": [],
     "prompt": cutaway("B", "The Terrace Residence", "about 72 by 42 feet, three bedrooms",
                       "Layout left to right along the glass: a wide great room with sofas and a dining table (the largest space), then a "
                       "kitchen with a long island and a breakfast bar, then the primary bedroom with a king bed. Behind, nearer the camera: "
                       "an entry foyer at the far left, two further bedrooms, a primary bath with a freestanding tub and a dressing room at "
                       "the right.", STYLE_B),
     "dest": "plates/B.jpg", "final": [2400, 1500]},
    {"id": "P-cutaway", "kind": "cutaway", "aspect": "3:2", "refs": [],
     "prompt": cutaway("P", "The Sky Penthouse", "about 84 by 46 feet, three bedrooms and a library, with a very wide terrace",
                       "Layout left to right along the glass: a grand great room with a seating group and a long dining table, then a "
                       "chef's kitchen with a large island, then the primary suite with a king bed. Behind, nearer the camera: an entry foyer "
                       "at the far left, a library, two further bedrooms, a primary bath with a freestanding tub and a dressing room at the "
                       "right.", STYLE_P),
     "dest": "plates/P.jpg", "final": [2400, 1500]},
]


def room(plan, rid, style, text, refs):
    return {"id": f"{plan}-{rid}", "kind": "room", "aspect": "3:2", "refs": refs,
            "prompt": f"{EYE} {GLOW}. {text} {style}. " + TAIL, "dest": f"rooms/{plan}-{rid}.jpg", "final": [2400, 1500]}


SPEC += [
    room("A", "living", STYLE_A, f"The great room of a luxury Miami waterfront condominium, about 24 by 16 feet: a long wall of floor-to-ceiling "
         f"glass sliders opening to a terrace, with a view {VIEW_E}; a curved ivory boucle sofa, two terracotta lounge chairs, a round travertine "
         "coffee table, a long dining table with six chairs at one end, a built-in smoked-oak media wall.", ["A-cutaway"]),
    room("A", "kitchen", STYLE_A, f"The open kitchen and breakfast island of the same residence: a long travertine-topped island with three stools, "
         "smoked-oak cabinetry to the ceiling, integrated appliances, brass pendant lights, a window wall with a view "
         f"{VIEW_E}.", ["A-living"]),
    room("A", "balcony", STYLE_A, f"The terrace of the same residence, deep and furnished, with a frameless glass balustrade, a teak lounge "
         f"setting and planters, looking out {VIEW_E}; the living-room sliders are open behind the camera's left edge. Sunset sky.", ["A-living"]),
    room("A", "primary", STYLE_A, f"The primary bedroom of the same residence: a king bed with an upholstered headboard facing floor-to-ceiling glass "
         f"with a view {VIEW_E}, linen curtains, bedside brass lamps, a bench at the foot of the bed.", ["A-living"]),
    room("A", "bath", STYLE_A, "The primary bath of the same residence: a freestanding stone tub beside a floor-to-ceiling window over the bay, a "
         "double floating vanity in smoked oak with a travertine top, a walk-in glass shower, honed travertine walls.", ["A-living"]),
]
for plan, style, name, bits in [
    ("B", STYLE_B, "Terrace", {"living": "The wide great room of a three-bedroom Miami waterfront condominium, about 28 by 18 feet",
                               "kitchen": "The kitchen with a long island and breakfast bar of the same residence",
                               "balcony": "The very deep wraparound terrace of the same residence",
                               "primary": "The primary bedroom of the same residence",
                               "bath": "The primary bath of the same residence"}),
    ("P", STYLE_P, "Sky Penthouse", {"living": "The grand great room of a penthouse, about 34 by 20 feet, with an extremely high ceiling",
                                     "kitchen": "The chef's kitchen with a large island of the same penthouse",
                                     "balcony": "The very wide penthouse terrace with a plunge pool and lounge seating",
                                     "primary": "The primary suite of the same penthouse",
                                     "bath": "The primary bath of the same penthouse"}),
]:
    tails = {"living": f"Floor-to-ceiling glass sliders to the terrace with a view {VIEW_E}; sofa group, dining table, media wall.",
             "kitchen": "Island with stools, full-height cabinetry, integrated appliances, brass pendants, a window wall over the bay.",
             "balcony": f"Frameless glass balustrade, outdoor lounge furniture, planters, looking out {VIEW_E}; sunset sky.",
             "primary": f"King bed facing floor-to-ceiling glass with a view {VIEW_E}, curtains, lamps.",
             "bath": "Freestanding tub beside a window over the bay, double vanity, walk-in shower, stone walls."}
    for rid in ("living", "kitchen", "balcony", "primary", "bath"):
        SPEC.append(room(plan, rid, style, f"{bits[rid]}. {tails[rid]}", [f"{plan}-cutaway"] if rid == "living" else [f"{plan}-living"]))

for band, floor, ft, text in [
    ("low", 5, 55, "treetops of tall palms and a small marina with white yachts below, the bay, and a faint low Miami Beach skyline"),
    ("mid", 17, 190, "the whole bay, a long causeway with its lights, moving boats, and the Miami Beach skyline of hotels across the water"),
    ("high", 28, 310, "a vast panorama: the bay, the barrier island with its beach and hotels, the dark Atlantic beyond, a long curved horizon and "
                      "a few high clouds"),
]:
    SPEC.append({"id": f"view-{band}", "kind": "view", "aspect": "3:2", "refs": [],
                 "prompt": (f"Photograph of the view from floor {floor}, about {ft} feet above the ground, of a luxury Miami waterfront condominium, "
                            f"taken from the terrace with the top edge of a frameless glass balustrade at the very bottom of the frame, looking {VIEW_E} at "
                            f"{GLOW}: {text}. Realistic scale and height for {ft} feet up, natural colour, no interior visible. " + TAIL),
                 "dest": f"views/{band}.jpg", "final": [2400, 1500]})

BY_ID = {s["id"]: s for s in SPEC}
assert len(BY_ID) == len(SPEC)


def load_review() -> dict:
    return json.loads(REVIEW.read_text()) if REVIEW.exists() else {}


def save_review(r: dict) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    REVIEW.write_text(json.dumps(r, indent=2) + "\n")


def spent_credits() -> float:
    return sum(float(r.get("credits") or 0) for r in ledger.rows() if r.get("listing") == LISTING)


def run(args: list[str], timeout: int = 300) -> subprocess.CompletedProcess:
    return subprocess.run([HF_CLI, *args], capture_output=True, text=True, timeout=timeout)


def quote(job: str, args: list[str]) -> float:
    r = run(["generate", "cost", job, *args, "--json"], 120)
    try:
        return float(json.loads(r.stdout)["credits"])
    except (ValueError, KeyError):
        sys.exit(f"no credit quote for {job} ({(r.stderr or r.stdout)[-200:]}); not creating")


def approved_file(shot_id: str) -> pathlib.Path:
    rv = load_review().get(shot_id, {})
    n = rv.get("approved")
    if not n:
        sys.exit(f"{shot_id} is not approved yet (score it, then approve it): it cannot be a reference")
    return OUT / "drafts" / f"{shot_id}.a{n}.png"


def draft_args(s: dict) -> list[str]:
    a = ["--prompt", s["prompt"], "--aspect_ratio", s["aspect"], "--resolution", "1k"]
    for ref in s["refs"]:
        a += ["--image-references", str(approved_file(ref))]
    return a


def wait(job: str) -> dict:
    w = run(["generate", "wait", job, "--timeout", "15m", "--quiet", "--json"], 1000)
    try:
        done = json.loads(w.stdout)
        done = done[0] if isinstance(done, list) else done
    except ValueError:
        done = json.loads(run(["generate", "get", job, "--json"], 60).stdout)
    if done.get("status") != "completed" or not done.get("result_url"):
        sys.exit(f"job {job}: {done.get('status')}")
    return done


def guard(credits: float) -> None:
    sp = spent_credits()
    if sp + credits > CAP_CREDITS:
        sys.exit(f"STOP: {credits:g} credits would take {LISTING} to {sp + credits:g} of the {CAP_CREDITS:g}-credit cap "
                 f"(${(sp + credits) * USD:.2f}). Not creating. Report to Markus.")


def cmd_plan(a) -> None:
    tot_d = tot_u = 0.0
    shots = [BY_ID[i] for i in a.ids] if a.ids else SPEC
    for s in shots:
        refs = []
        d = quote(MODEL, ["--prompt", s["prompt"][:200], "--aspect_ratio", s["aspect"], "--resolution", "1k"] +
                  [x for r in refs for x in ("--image-references", r)])
        tot_d += d
        print(f"  {s['id']:<12} {s['kind']:<8} {s['aspect']:<5} draft {d:g}  refs {s['refs'] or '-'}")
    sp = spent_credits()
    up = 2.0 * len(shots)
    print(f"\n{len(shots)} shots: drafts {tot_d:g} + upscales {up:g} = {tot_d + up:g} credits (${(tot_d + up) * USD:.2f}) with NO retries; "
          f"spent so far {sp:g}; cap {CAP_CREDITS:g} credits (${CAP_CREDITS * USD:.2f})")


def cmd_draft(a) -> None:
    if not hf_cli_ready():
        sys.exit("higgsfield CLI not logged in")
    for sid in a.ids:
        s = BY_ID[sid]
        args = draft_args(s)
        c = quote(MODEL, args)
        print(f"{sid}: quote {c:g} credits (${c * USD:.3f}); spent {spent_credits():g}/{CAP_CREDITS:g}")
        if not a.go:
            print("  dry run, add --go to create")
            continue
        guard(c)
        rv = load_review()
        n = len(rv.get(sid, {}).get("attempts", [])) + 1
        r = run(["generate", "create", MODEL, *args, "--json"], 300)
        if r.returncode != 0:
            sys.exit("create failed: " + (r.stderr or r.stdout)[-300:])
        job = job_id_of(r.stdout)
        if not job:
            sys.exit("no job id: " + r.stdout[:200])
        ledger.log("higgsfield", MODEL, f"{sid}#a{n}", round(c * USD, 4), credits=c, job_id=job, listing=LISTING,
                   note=f"1k {s['aspect']} draft attempt {n}; refs {s['refs']}")
        done = wait(job)
        dst = OUT / "drafts" / f"{sid}.a{n}.png"
        dst.parent.mkdir(parents=True, exist_ok=True)
        download(done["result_url"], dst)
        rv.setdefault(sid, {"attempts": []})["attempts"].append({"n": n, "job": job, "credits": c, "file": dst.name, "score": None, "notes": ""})
        save_review(rv)
        print(f"  -> {dst} (job {job}). Look at it and score it.")


def cmd_score(a) -> None:
    rv = load_review()
    att = next(x for x in rv[a.id]["attempts"] if x["n"] == a.n)
    att["score"], att["notes"] = a.score, a.notes
    save_review(rv)
    print(f"{a.id} attempt {a.n}: {a.score}/10 {a.notes}")


def cmd_approve(a) -> None:
    rv = load_review()
    att = next(x for x in rv[a.id]["attempts"] if x["n"] == a.n)
    if (att["score"] or 0) < MIN_SCORE:
        sys.exit(f"score {att['score']} is under {MIN_SCORE}: not approving")
    rv[a.id]["approved"] = a.n
    save_review(rv)
    print(f"{a.id}: attempt {a.n} approved ({att['score']}/10)")


def cmd_upscale(a) -> None:
    for sid in a.ids:
        rv = load_review()
        src = approved_file(sid)
        args = ["--image-references", str(src), "--resolution", "4k"]
        c = quote(UPSCALE, args)
        print(f"{sid}: upscale quote {c:g} credits")
        if not a.go:
            continue
        guard(c)
        r = run(["generate", "create", UPSCALE, *args, "--json"], 300)
        if r.returncode != 0:
            sys.exit("create failed: " + (r.stderr or r.stdout)[-300:])
        job = job_id_of(r.stdout)
        ledger.log("higgsfield", UPSCALE, f"{sid}#up", round(c * USD, 4), credits=c, job_id=job, listing=LISTING,
                   note=f"4k upscale of approved attempt {rv[sid]['approved']}")
        done = wait(job)
        dst = OUT / "finals" / f"{sid}.png"
        dst.parent.mkdir(parents=True, exist_ok=True)
        download(done["result_url"], dst)
        rv[sid]["upscaled"] = dst.name
        rv[sid]["upscale_job"] = job
        save_review(rv)
        print(f"  -> {dst}")


def cmd_export(a) -> None:
    from PIL import Image
    rv = load_review()
    for sid, v in rv.items():
        if not v.get("upscaled") and not a.drafts:
            continue
        s = BY_ID[sid]
        src = OUT / "finals" / f"{sid}.png" if v.get("upscaled") else approved_file(sid)
        im = Image.open(src).convert("RGB")
        tw, th = s["final"]
        want = tw / th
        w, h = im.size
        if w / h > want:
            nw = round(h * want)
            im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
        else:
            nh = round(w / want)
            im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
        im = im.resize((tw, th), Image.LANCZOS)
        dst = KIT_IMG / s["dest"]
        dst.parent.mkdir(parents=True, exist_ok=True)
        for q in (86, 82, 78, 74, 70, 64, 58):
            im.save(dst, "JPEG", quality=q, optimize=True, progressive=True)
            if dst.stat().st_size < 500_000:
                break
        print(f"  {dst.relative_to(KIT_IMG)}  {tw}x{th}  q{q}  {dst.stat().st_size // 1000} KB")


def cmd_spent(a) -> None:
    rows = [r for r in ledger.rows() if r.get("listing") == LISTING]
    for r in rows:
        print(f"{r['ts'][:19]} {r['model']:<22} {r['shot']:<16} {r['credits']:g} cr  {r['job_id']}")
    c = sum(float(r.get("credits") or 0) for r in rows)
    print(f"\n{len(rows)} paid calls, {c:g} credits = ${c * USD:.2f} of the {CAP_CREDITS:g}-credit (${CAP_CREDITS * USD:.2f}) cap")


def main() -> int:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("plan"); p.add_argument("ids", nargs="*")
    for n in ("draft", "upscale"):
        p = sub.add_parser(n); p.add_argument("ids", nargs="+"); p.add_argument("--go", action="store_true")
    p = sub.add_parser("score"); p.add_argument("id"); p.add_argument("n", type=int); p.add_argument("score", type=int); p.add_argument("notes", nargs="?", default="")
    p = sub.add_parser("approve"); p.add_argument("id"); p.add_argument("n", type=int)
    p = sub.add_parser("export"); p.add_argument("--drafts", action="store_true")
    sub.add_parser("spent")
    a = ap.parse_args()
    {"plan": cmd_plan, "draft": cmd_draft, "score": cmd_score, "approve": cmd_approve, "upscale": cmd_upscale,
     "export": cmd_export, "spent": cmd_spent}[a.cmd](a)
    return 0


if __name__ == "__main__":
    sys.exit(main())
