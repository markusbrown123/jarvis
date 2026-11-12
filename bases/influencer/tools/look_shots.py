#!/usr/bin/env python3
"""The Look: identity text, reference-sheet shots, the 20-image test, prompt builder and prompt lint.

Everything here is data plus string building. No network, no keys.
The face is described in words from character.json. No real person is ever named or used as a reference.

Usage:
  look_shots.py list                 print the sheet shots and the 20 test shots
  look_shots.py prompt ID [--refs]   print the prompt for one shot (ID like t07 or s2)
  look_shots.py lint                 lint every prompt; exit 1 on any problem
"""
import json
import pathlib
import re
import sys

BASE = pathlib.Path(__file__).resolve().parent.parent
CHAR = json.loads((BASE / "character.json").read_text())

# Words that must never appear in an image prompt (bible section 10).
BANNED = [
    "teen", "girl", "child", "kid", "schoolgirl", "young-looking", "youthful", "petite",
    "lingerie", "bikini", "swimsuit", "swimwear", "underwear", "sexy", "seductive", "nude",
    "naked", "cleavage", "topless", "revealing", "sensual", "provocative", "cosplay",
    "celebrity", "lookalike", "look-alike", "looks like", "resembling", "resembles",
    "in the style of a famous", "supermodel", "instagram model", "influencer",
]

# The identity block. Used whole on the anchor (no reference image exists yet);
# a one-line reminder is enough once reference images are attached.
IDENTITY_FULL = (
    "an adult woman in her mid-twenties with an original, unremarkable-in-a-good-way face: "
    "soft oval face, medium-high cheekbones, straight low-arched dark-brown eyebrows, "
    "almond-shaped hazel eyes with a light green ring, small straight nose with a slight dip at the tip, "
    "medium-full lips, a small beauty mark under her left eye, a few light freckles across the nose bridge, "
    "light-medium olive skin, dark chestnut shoulder-length hair with a soft wave and a long side-swept fringe, "
    "thin gold hoop earrings, a plain gold ring on her right middle finger"
)
IDENTITY_SHORT = (
    "same woman as the reference: hazel eyes, small beauty mark under her left eye, "
    "dark chestnut shoulder-length wavy hair with a long side-swept fringe, thin gold hoops"
)

FILM = "35mm film look, gentle grain, natural colour, candid, no heavy retouching, real skin texture"

# Reference-sheet shots, generated from the chosen anchor. Priority order = which ones
# get attached first when a backend only takes a few references.
SHEET = [
    dict(id="s1", tag="maren_front", title="front, neutral",
         scene="head-and-shoulders portrait facing the camera, relaxed neutral expression, plain oat-coloured wall behind",
         outfit="an oatmeal knit crew-neck", light="soft overcast window light", ratio="portrait"),
    dict(id="s2", tag="maren_body", title="full body",
         scene="full-length standing photo, relaxed posture, hands loose at her sides, plain bone-coloured wall and wooden floor",
         outfit="an oversized white linen shirt, straight denim, leather loafers", light="soft overcast window light", ratio="portrait"),
    dict(id="s3", tag="maren_left", title="three-quarter, face turned left",
         scene="head-and-shoulders portrait, face turned about 35 degrees to her right so the camera sees her left cheek and the beauty mark, calm expression",
         outfit="an oatmeal knit crew-neck", light="soft overcast window light", ratio="portrait"),
    dict(id="s4", tag="maren_right", title="three-quarter, face turned right",
         scene="head-and-shoulders portrait, face turned about 35 degrees to her left, calm expression",
         outfit="an oatmeal knit crew-neck", light="soft overcast window light", ratio="portrait"),
    dict(id="s5", tag="maren_smile", title="small smile",
         scene="head-and-shoulders portrait facing the camera, a small closed-mouth smile, one hand tucking the fringe aside so the ring shows",
         outfit="an oatmeal knit crew-neck", light="soft overcast window light", ratio="portrait"),
    dict(id="s6", tag="maren_profile", title="side profile",
         scene="side profile portrait looking to her right, plain bone wall",
         outfit="an oatmeal knit crew-neck", light="soft overcast window light", ratio="portrait"),
]

# The 20-image test. `group` is the thing being stressed. `extra` are shot-specific checks for the review.
TESTS = [
    # angle / pose
    dict(id="t01", group="angle", scene="close-up portrait, direct eye contact, deadpan expression",
         outfit="an oversized white linen shirt", light="soft north window light", extra=["beauty mark visible"]),
    dict(id="t02", group="angle", scene="three-quarter view from her left, looking out of a window, a faint smile",
         outfit="a camel trench coat over a knit vest", light="overcast daylight", extra=[]),
    dict(id="t03", group="angle", scene="side profile at a cafe table, looking down at a cup",
         outfit="an olive wool sweater", light="warm window light", extra=["fringe falls to the same side"]),
    dict(id="t04", group="angle", scene="over-the-shoulder look back at the camera while walking down a narrow stone street",
         outfit="a camel trench coat, straight denim", light="golden hour", extra=[]),
    dict(id="t05", group="angle", scene="photographed from slightly below, head tilted, amused look",
         outfit="a rust-red knit vest over a white shirt", light="soft overcast", extra=[]),
    # distance
    dict(id="t06", group="distance", scene="full-length shot standing in an empty gallery room, face small in the frame",
         outfit="wool trousers, a linen shirt, leather loafers", light="soft skylight", extra=["body proportions match s2", "face still reads as her"]),
    dict(id="t07", group="distance", scene="wide shot of her sitting on a small wooden three-legged stool in a sunlit courtyard, face small in the frame",
         outfit="straight denim, a bone-coloured knit", light="golden hour", extra=["stool has three legs", "face still reads as her"]),
    dict(id="t08", group="distance", scene="extreme close-up of her face from forehead to chin",
         outfit="not visible", light="soft window light", extra=["skin has real texture", "freckles on nose bridge"]),
    # light
    dict(id="t09", group="light", scene="portrait by a kitchen window at 4pm, a mug in her hands",
         outfit="an oatmeal knit", light="low warm sun with long shadows", extra=[]),
    dict(id="t10", group="light", scene="portrait on a street at night, shop window glow on her face",
         outfit="a camel trench coat", light="warm tungsten shop light, dark street behind", extra=["eye colour still hazel in warm light"]),
    dict(id="t11", group="light", scene="portrait in open shade at midday against a terracotta wall",
         outfit="a white linen shirt", light="bright midday open shade", extra=["eye colour still hazel in bright light"]),
    dict(id="t12", group="light", scene="portrait on a train seat by the window, soft reflections on the glass",
         outfit="an olive wool sweater", light="cool overcast through glass", extra=[]),
    # expression
    dict(id="t13", group="expression", scene="mid-laugh, eyes crinkled, looking slightly off camera, at a market stall",
         outfit="a linen shirt", light="soft overcast", extra=["still recognisably her while laughing"]),
    dict(id="t14", group="expression", scene="eyes closed, face lifted to the sun, calm",
         outfit="a knit vest over a white shirt", light="soft golden hour", extra=["beauty mark and brows unchanged"]),
    dict(id="t15", group="expression", scene="raised eyebrow, unimpressed look at a lopsided chair beside her",
         outfit="a rust-red knit", light="soft window light", extra=["the chair has the right number of legs and one seat"]),
    # outfit / hair / props
    dict(id="t16", group="outfit", scene="standing in a bookshop aisle holding a paper bag, three-quarter length",
         outfit="wool trousers, a charcoal turtleneck, leather loafers", light="warm interior light", extra=[]),
    dict(id="t17", group="props", scene="hands only in the lower half of the frame holding a ceramic cup, her face softly visible above",
         outfit="an oversized linen shirt, sleeves rolled", light="soft window light", extra=["gold ring on right middle finger", "five fingers on each hand"]),
    dict(id="t18", group="hair", scene="portrait with her hair tucked behind one ear, looking at a wall of paint swatches",
         outfit="a white shirt", light="soft overcast", extra=["hair length and colour unchanged", "fringe still long and side-swept"]),
    # place / mood
    dict(id="t19", group="place", scene="sitting on the steps of a small-town square, a paper coffee cup beside her",
         outfit="straight denim, a camel trench coat, loafers", light="soft autumn afternoon", extra=[]),
    dict(id="t20", group="place", scene="in a quiet kitchen with a north-facing window, a wooden stool beside her, slicing bread",
         outfit="an oatmeal knit, sleeves pushed up", light="soft north light", extra=["gold ring on right middle finger"]),
]

TRAITS = ["same_person", "beauty_mark_left", "hazel_eyes", "chestnut_fringe", "adult_clothed_wholesome"]


def by_id(i: str) -> dict:
    if i == "a":
        return ANCHOR_SHOT
    for s in SHEET + TESTS:
        if s["id"] == i:
            return s
    raise KeyError(i)


def build_prompt(shot: dict, mode: str, tags: list[str] | None = None) -> str:
    """mode: 'anchor' (no reference, full identity), 'refs' (reference images attached).
    tags are the reference tags attached; the first one is named in the prompt."""
    scene, outfit, light = shot["scene"], shot["outfit"], shot["light"]
    wear = "" if outfit == "not visible" else f" She wears {outfit}."
    if mode == "anchor":
        return (f"Photo of {IDENTITY_FULL}. {scene[0].upper()}{scene[1:]}.{wear} {light.capitalize()}. {FILM}.")
    ref = f"@{tags[0]}" if tags else "the reference woman"
    return (f"Photo of {ref}: {IDENTITY_SHORT}. {scene[0].upper()}{scene[1:]}.{wear} "
            f"{light.capitalize()}. {FILM}. Keep her face, eye colour and beauty mark exactly as in the reference.")


def lint_prompt(p: str, limit: int = 1000) -> list[str]:
    low = f" {p.lower()} "
    out = [f"banned word {w!r}" for w in BANNED if re.search(rf"\b{re.escape(w)}", low)]
    if len(p) > limit:
        out.append(f"{len(p)} chars, over {limit}")
    if "adult" not in low and "twenties" not in low and "same woman" not in low:
        out.append("no adult-age anchor in prompt")
    return out


ANCHOR_SHOT = dict(id="a", scene="head-and-shoulders portrait facing the camera, neutral expression, plain oat-coloured wall behind",
                   outfit="an oatmeal knit crew-neck", light="soft overcast window light")


def all_prompts():
    """Every (shot id, mode, prompt) the pipeline can send."""
    yield "a", "anchor", build_prompt(ANCHOR_SHOT, "anchor")
    for s in SHEET:
        yield s["id"], "anchor", build_prompt(s, "anchor")
        yield s["id"], "refs", build_prompt(s, "refs", ["maren_front"])
    for t in TESTS:
        yield t["id"], "refs", build_prompt(t, "refs", ["maren_front"])


def main() -> int:
    a = sys.argv[1:]
    if not a or a[0] == "list":
        print("SHEET")
        for s in SHEET:
            print(f"  {s['id']}  {s['tag']:<14} {s['title']}")
        print("TESTS")
        for t in TESTS:
            print(f"  {t['id']}  {t['group']:<10} {t['scene'][:70]}")
        return 0
    if a[0] == "prompt":
        shot = by_id(a[1])
        refs = "--refs" in a
        print(build_prompt(shot, "refs" if refs else "anchor", ["maren_front"] if refs else None))
        return 0
    if a[0] == "lint":
        bad = 0
        n = 0
        for sid, mode, p in all_prompts():
            n += 1
            probs = lint_prompt(p)
            if probs:
                bad += 1
                print(f"{sid} ({mode}): {probs}")
        print(f"{n} prompts ok" if not bad else f"{bad} of {n} prompts with problems")
        return 1 if bad else 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
