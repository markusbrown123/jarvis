# House models (Tripo) — status and spend log

Cap: 300 Tripo credits for this pass. Price every call first, log every spend below, stop at the cap.

## Status: 2026-12-07 overnight run — BLOCKED, nothing spent

- The Tripo MCP (`tripo`, https://msapi.tripo3d.ai/mcp) is registered and `claude mcp list` shows it connected, but its tools were not loaded into the running desk session (servers load at session start). A fresh session picks them up.
- `TRIPO_API_KEY` is not in the environment, so `tools/asset_kit/tripo_model.py` (Hollow Reign, `~/Developer/auto/hollow-reign`) cannot run either. That route also bills the API wallet (cap $100 combined), not the Studio credits.
- No concept image was generated (a concept with no model after it is wasted spend).

## Spend log

| Date | Call | Credits | Running total | Task id |
|---|---|---|---|---|
| 2026-12-07 | (none) | 0 | 0 / 300 | — |

## Plan once the MCP is loaded

Reference price (credit-rules): image-to-model HD v3.1 = 15, v3.5 = 30, plus 2K texture 10, PBR 5. Budget about 8 props at ~30 each. Confirm the live price on the first call and stop if it differs from this table.

| Prop | Exists today | Notes |
|---|---|---|
| Whiskey bottle | `buildBottle` in `src/station/balcony.tsx`, wired in `itemmodels.ts` | stacked primitives; needs a hand-scale variant |
| Whiskey tumbler | `buildTumbler` | glass; keep procedural if the model reads worse |
| Bong | `buildGadgets` in `balcony.tsx` | in hand (fphands.ts wraps the neck) |
| Arcade machine | none in the house yet | new prop |
| Furniture, gallery pieces | to be listed from his references | use his reference images as the concept input |

Pipeline per prop: concept image -> `tripo_model.py prop` (or MCP image-to-model) -> `blender_prep.py` (1024 px textures, 6k tris) -> GLB under `public/station/`.

## References received (Downloads, 2026-12-07) — queued, nothing generated

Final six-car garage list, each with its exact reference photo. Pipeline per car: reference -> clean concept (3/4 view, plain background, nothing else in frame) -> Tripo image-to-model (price first) -> Blender cleanup (`blender_prep.py`) -> `public/garage/*.glb` via `cars.json` `model`.

| Car | Reference file |
|---|---|
| Grey BMW M5 CS | `BMW-M5-CS--scaled.jpg` |
| Koenigsegg CC850 | `686ce35820a992816dab89d8_Koenigsegg CC850 côté.webp` (side view only: needs a 3/4 concept) |
| Matte black Ferrari 812 Superfast | `Used-2019-Ferrari-812-Superfast-Base-1778159691.jpg` |
| Matte black Porsche 911 Turbo S | `mkbhds-new-911-matte-black-ofcourse-v0-wy332470799c1.webp` |
| Matte black Range Rover Sport | `images (15).jpeg` (Autobiography-style, matte grey-black, black wheels; desert background) |
| Blue Dodge Ram TRX, black rims | no reference yet |

Bikes (not in the six-car list, but they are in `cars.json`): `images (16).jpeg` is the BMW M1000R in M Performance blue/red/black on a rear paddock stand; `images (17).jpeg` is a custom supermoto with a holographic wrap, blue wheels and a purple halo headlight.
None of the three unnamed images shows furniture, art, bongs, cigars or whiskey; those references are still to come.

Cap and log unchanged: 0 of 300 Tripo credits spent.
