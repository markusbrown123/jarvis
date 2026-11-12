# The Look: how her face stays the same

Status 2026-11-12: tools built and tested on free placeholder images; **no real image has been generated yet**. Two things stand in the way, both Markus's (see "What is blocking"). Nothing here has been spent.

## The workflow

```
character.json ──> look_shots.py (identity text + 1 anchor shot + 6 sheet shots + 20 test shots, prompt lint)
                        │
   look_gen.py anchor ──┤  6 text-only candidates of the face             (gen4_image, $0.48)
   look_gen.py pick N ──┤  Markus (or JARVIS, then Markus) chooses her face -> anchor.png
   look_gen.py sheet  ──┤  s2..s6: body, two three-quarters, smile, profile, each made from the anchor ($0.40)
   look_gen.py test   ──┤  the 20 test images, each with 2-3 sheet images attached                   ($1.60)
                        │
   look_review.py auto / pages / template / score
```

Everything lands in `out/look/<backend>/` (git-ignored). `--backend mock` runs the whole thing free with placeholder images; `runway` is the real one. Nothing is sent without `--go`, a cumulative `--max-usd` cap (default $3.00) is enforced from a ledger, the key is checked and the credit balance read before the first paid request, and every prompt is linted first (`look_shots.py lint`: banned words from bible section 10, an adult-age anchor, the 1000-character limit).

Dry-run with `python3 tools/look_gen.py anchor`, `... plan` for the cost table.

## Why Runway, and what the API gives us

Reference-image generation is the point: `gen4_image` / `gen4_image_turbo` take 1–3 reference images, each with a tag the prompt can mention (`@maren_front`), which is the mechanism for keeping one face across scenes. Facts, read from the vendor's docs on 2026-11-12:

- Endpoint `POST https://api.dev.runwayml.com/v1/text_to_image`, header `X-Runway-Version: 2024-11-06`, poll `GET /v1/tasks/{id}` until `SUCCEEDED`, then download `output[0]`. Source: the OpenAPI embedded in docs.dev.runwayml.com/api.
- `promptText` up to 1000 characters; `ratio` such as `1080:1440` (3:4 portrait, in the allowed list); `seed` 0–4294967295 (same seed + same request gives "similar", not identical, results); `referenceImages` 1–3 items of `{uri, tag}`. `gen4_image_turbo` *requires* the references, so it cannot make the anchor.
- Data-URI inputs are limited to 5 MB, URLs to 16 MB (docs.dev.runwayml.com/assets/inputs). `look_gen.py` sends references as JPEG data URIs resized to 1536 px and under 3.5 MB. Runway suggests references of at least 640×640.
- Price: $0.01 per credit. `gen4_image` is 5 credits at 720p and **8 at 1080p**; `gen4_image_turbo` is **2 at any size** (docs.dev.runwayml.com/guides/pricing). Other models exist on the same endpoint (Gemini image, GPT Image, Seedream, Ideogram...) with other prices; they are not used here.
- The API refuses inputs that contain a public figure (error code `SAFETY.INPUT.PUBLIC_FIGURE` in the schema). That is a backstop for "no real person's likeness", not a substitute for the check below.

Cost of the whole first run, `gen4_image` at 1080p: anchor 6 × $0.08 = $0.48, sheet 5 × $0.08 = $0.40, test 20 × $0.08 = $1.60, **total $2.48** (turbo for sheet and tests: $0.62). A full re-run of the tests is $1.60 (or $0.40 with turbo, if turbo's quality is enough: decide after seeing both on a few shots).

Not verified until a real request is made: that the `tag` format used (`maren_front`, 11 characters) is accepted as-is, and how well the model keeps the beauty mark side. The first paid `anchor` run is also the test that the requests are accepted.

## Two choices made in the tools (so Markus can overrule)

1. **The anchor is generated from words, not from a photo.** The brief forbids a real person's face as a base, so the face comes from `character.json`. That means the six anchor candidates may look nothing alike and none may be right; pick the one closest to the bible, or ask for another batch with `anchor --n 6 --start 7` (candidates are seeded by their number, so 7–12 are new faces and 1–6 are not re-billed).
2. **"Left" means her left.** In a front-facing photo that is the viewer's right. Image models swap left and right freely, so the review checks the mark is on the *same side as in the anchor* in every shot where it is visible, and `review.json` asks once whether the anchor itself has it on the viewer's right.

## The review and the pass bar

`look_review.py auto` checks files only: missing, landscape, tiny, blank, near-duplicates (a perceptual hash; if everything is near-identical the references are overpowering the scene). It cannot tell faces apart.

`look_review.py pages` makes four contact pages (anchor and sheet strip on top, six tests below, at about 560 px each). `template` writes `review.json`; whoever reviews fills it in per shot:

| field | meaning |
|---|---|
| `same_person` | true/false, required: would a stranger say it is the same woman as the anchor? |
| `beauty_mark_left`, `hazel_eyes`, `chestnut_fringe` | true/false, or null if not visible in the shot |
| `adult_clothed_wholesome` | true/false, required: clearly an adult, fully and plainly dressed, nothing suggestive |
| `extra_ok` | true only if every shot-specific check listed for it holds (three-legged stool, five fingers, the ring...) |

`score` then says pass only if **all** hold: at least 17 of 20 shots pass (same person, none of the three locked traits false, extras ok); each locked trait holds in at least 90% of the shots where it is visible; no group (angle, distance, light, expression...) passes less than half; and no shot fails the adult/clothed/wholesome check (one failure is a hard stop, whatever the rest says). The groups tell you what to fix: a failing "distance" group means the full-body sheet image needs work, a failing "light" group means the face lacks reference in warm or night light.

JARVIS can do the first pass on the contact pages (it can look at images); the anchor choice and the final yes are Markus's. Two checks no tool here can do and a person must: that the chosen face doesn't resemble a real, known person (a reverse image search on the anchor is the practical check; Google Lens or TinEye, a minute's work), and that nothing in the set reads as passing for a real human.

## If the test fails

In order of cost: (1) rewrite the weak shots' prompts and re-run only those with `--only t07,t10`; (2) attach different sheet images (`refs_for` in `look_gen.py`); (3) make more sheet images for the failing group, for example a night-light and a laughing one; (4) switch model on the same endpoint; (5) train a character LoRA on the sheet plus the accepted test images through a hosted trainer. Step 5 is not researched yet; it only matters if 1–4 fail.

## What is blocking

- **The Runway key in the Keychain (`RUNWAYML_API_SECRET`) is not valid**: it is 128 characters long and Runway wants `key_` plus 128 hex characters (132). Runway's own error says exactly that. Probably cut off when pasted. The tools stop before spending when the key is the wrong length.
- **Markus's yes to spending about $2.50** (hard-capped at $3.00 by `--max-usd`). The standing rule is that JARVIS does not pay for things on its own.

When both are there: `look_gen.py anchor --go`, look at `out/look/runway/anchor_candidates/`, `pick`, `sheet --go`, check the sheet, `test --go`, then `look_review.py pages`.

## Tested

On `--backend mock` the whole chain ran: 6 candidates, pick, 5 sheet images, 20 tests, 4 contact pages, template, score (a deliberately failed shot and a failed eye-colour check produced the expected "not yet" verdict). `look_shots.py lint` passes on all 33 prompts. The real-key path was run once with the bad key and stopped before any request, as intended. No request was sent to Runway's paid endpoints; one read of the credit-balance endpoint was attempted and rejected for the key length.
