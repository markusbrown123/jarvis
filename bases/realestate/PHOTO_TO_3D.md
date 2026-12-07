# Sparse listing photos -> camera moves that follow real room connections

Research only. Nothing bought, created, sent or published. All web facts fetched 2026-12-06; "unverified" = only a third-party blog or no figure found. Prices are USD.

## Bottom line

- The ~11 Ridge Rd photos (one per room/angle, no overlap, no floor plan) rule out every real reconstruction route (photogrammetry, NeRF, splatting, Polycam, Luma capture, Matterport). Those need 30-100+ overlapping photos or a walk-through video. COLMAP-style pose estimation fails on a handful of non-overlapping views (documented in sparse-view papers, e.g. https://arxiv.org/html/2411.00144).
- No product found turns interior listing photos into a floor plan or a connected multi-room 3D model. The floor-plan tools convert an existing plan drawing or scan, not room photos (details below).
- What works is a hand-or-LLM-authored room graph (rooms + which doorway connects to which), then using it to decide which clips to make and what to prompt. A rough Blender blockout is optional extra guidance. Real 3D is not needed to fix "dissolves through walls".
- Marble (World Labs) is a trap right now: it shuts down 2027-01-08 and plan changes/credit purchases end 2026-12-08 (https://docs.worldlabs.ai/discontinuation, https://radiancefields.com/world-labs-will-discontinue-marble-on-january-8-2027). Do not build on it.

## 1. Needs overlapping photos / video (ruled out for 11 sparse photos)

| Tool | What it needs | Cost (source, 2026-12-06) | Commercial | Runs free on this Mac? | Verdict |
|---|---|---|---|---|---|
| Luma 3D Capture (NeRF/splat) | Phone capture video/photos of a real space. Web capture pages gone; iOS app still listed (v1.3.14, Jan 2026), Android delisted; Genie retired 2026-01-01 (https://radiancefields.com/platforms/luma-ai, https://fast.io/resources/luma-ai-review-2026/) | App free (unverified vs. official). Luma pricing page no longer mentions 3D/Genie (https://lumalabs.ai/pricing) | n/a | iOS only | Out. Needs a capture pass |
| Luma Dream Machine (video only) | Image/video prompts | Plus $30/mo (10,000 credits), Pro $90/mo, Ultra $300/mo; annual $25/$75/$250; commercial use on all tiers (https://lumalabs.ai/pricing) | Yes | Cloud | A Kling alternative, not 3D. Per-clip credit cost unverified |
| Polycam photo mode | 20-300 overlapping photos; free: 10 photogrammetry captures, 150 imgs/capture, GLTF export only; Basic $30/mo or $150/yr (300 imgs, splats, 6+ formats); Business $400/yr (floor plans, but from LiDAR scans); Enterprise $1,200/yr (https://poly.cam/pricing) | as left | Paid tiers | Cloud/iOS | Out for sparse photos. Floor plans need a LiDAR scan |
| Matterport | Walk-through capture (phone, 360 cam, or Pro3). Plans roughly $69-$309/mo, floor plans are paid add-ons (third-party summaries, unverified; official pricing URL 404'd) | unverified | n/a | n/a | Out. Cannot be built from existing photos |
| nerfstudio / splatfacto | README says NVIDIA GPU with CUDA required (https://github.com/nerfstudio-project/nerfstudio). Apache-2.0 | free | Yes | No (no CUDA) | Out |
| Brush (Rust/WebGPU splat trainer) | COLMAP or nerfstudio-format poses + images. Mac/Win/Linux/Android/web, Apache-2.0 (https://github.com/ArthurBrussee/brush) | free | Yes | Yes (Metal). Rodrigo Polo reports ~10k steps/hour on Apple Silicon; a 63-frame 360 video took 8h11m total (https://rodrigopolo.com/2026/03/15/gaussian-splatting-in-macos-100-free/), other Mac, unverified for M5 Pro | Runs, but garbage-in: needs poses from overlapping photos |
| OpenSplat | COLMAP/OpenSfM/nerfstudio poses; Metal on macOS, AGPL-3.0, CPU fallback ~100x slower (https://github.com/pierotofy/OpenSplat/blob/main/README.md) | free | AGPL, check before bundling | Yes (needs `brew install pytorch`, Xcode) | Same problem as Brush |
| VGGT / DUSt3R / MASt3R (few-view pose + depth) | Work from 1-few views but need overlap. VGGT original is non-commercial; only the gated VGGT-1B-Commercial is commercial, via a request form (https://github.com/facebookresearch/vggt). DUSt3R/MASt3R: CC BY-NC-SA 4.0. README mentions no MPS | free | Mostly no | Not documented | Research only |
| Plane-DUSt3R (room layout from unposed sparse views) | MIT, but trained/evaluated on synthetic Structured3D, installs against CUDA 11.8 (https://github.com/justacar/Plane-DUSt3R) | free | MIT | No (CUDA) | Interesting, no evidence it works on real listing photos |

## 2. Single photo -> depth / 2.5D parallax (works, but only inside one room)

| Model | Size / speed | Licence | Mac | Notes |
|---|---|---|---|---|
| Depth Anything V2 Small | 24.8M params; Apple's CoreML fp16 is 49.8 MB, 24.6 ms on M3 Max, 32.8 ms on M1 Max at 518x396 (https://huggingface.co/apple/coreml-depth-anything-v2-small/raw/main/README.md) | Apache-2.0 (https://github.com/DepthAnything/Depth-Anything-V2) | CoreML (Swift) or PyTorch MPS (torch is NOT installed here; `pip install torch` is free but not done) | Best free pick. Confirmed: Base 97.5M, Large 335.3M, Giant 1.3B are all CC-BY-NC-4.0, so not for client work. Whether Small's weights are safe given training-data concerns: see https://github.com/DepthAnything/Depth-Anything-V2/issues/320 (unverified) |
| Depth Pro (Apple) | 2.25 MP depth in 0.3 s on a standard GPU; no MPS statement in README | Apple software licence in the repo, text read as permitting commercial use with notice retention (read via summary only, unverified; read LICENSE yourself) (https://github.com/apple/ml-depth-pro) | Probably PyTorch CPU/MPS, unverified | Sharper edges and metric scale, useful for door/room proportions |
| Marigold depth v1-1 | 0.9B params, diffusion (slow, many steps), ~768 px | CreativeML Open RAIL++-M (use restrictions, commercial allowed) (https://huggingface.co/prs-eth/marigold-depth-v1-1) | diffusers on MPS, speed unverified | Nicest detail, slowest |
| Apple SHARP (image -> 3D Gaussians, <1 s) | Predicts on CPU/CUDA/MPS; video render is CUDA-only | Model weights research-purposes-only, commercial exploitation excluded (https://raw.githubusercontent.com/apple/ml-sharp/main/LICENSE_MODEL) | Yes (MPS) | Would be ideal technically, but licence rules out client work |

How to use depth: three.js/WebGL fragment shader or Blender camera projection onto a displaced plane (tutorials: https://dev.to/sss_ec8db2b6aa43a4e969595/3d-parallax-from-one-photo-and-a-depth-map-in-one-webgl-fragment-shader-n19, https://redstapler.co/three-js-displacement-map-from-single-image-tutorial/). Free, deterministic, no model hallucination. Hard limits: small camera moves only (roughly a few percent of room width) before holes and stretching appear behind furniture and in doorways. It will not walk the camera through a doorway into the next room because the next room is not in the photo. Good for in-room push-ins that Kling currently fakes badly.

## 3. Photo/text -> scene or object (Higgsfield, Spline, Marble, Hunyuan)

| Tool | What it actually does | Cost | Commercial | Verdict |
|---|---|---|---|---|
| Higgsfield `generate_3d` (read via models_explore type 3d, nothing generated) | Models: SAM 3 3D Objects, Meshy image_to_3d / multi_image_to_3d (1-4 images, same subject), Meshy 7, Tripo H3.1 image and multiview, Tripo P2, Hunyuan3D v3 (1-4 views), Meshy 6 / Hunyuan 3.1 text-to-3D, 3D body, rigging | Credits per model, not checked (use `get_cost:true`) | Per Higgsfield terms, unchecked | All are single-object meshes. None builds a room or a house. Useless for connecting rooms |
| Higgsfield `scene_builder_3d_*` ("3D Jutsu") | Hosted Blender 5.2 scene: `create_project`, `run_python` (bpy; can render PNG/JPEG/MP4 artifacts, up to 8 files, 1 GiB), `import_asset` (catalog GLB), `get_glb`/`get_blend` (download the scene), `generate_angles` (Seedream V5 Pro restyles a render, optional reference photo), `generate_video` (Seedance 2.5, start_image from a render, 4-30 s, 480p draft mode, 720p default, 1080p), `phone_camera`. Tool text: "A hosted scene is free to build... building, editing and rendering spend no credits (only an AI image or video from a render does). Blender Studio is the paid prosumer alternative" | Building free per tool text; image/video credit prices not looked up | Unchecked | Most relevant tool you already have. It can host a room-layout blockout driven by Python and export .blend/.glb. You cannot auto-infer the layout from photos; you or I author it |
| Spline MCP `3d_generate_3d_model` | Prompt or one image -> one mesh (1-3 min, spends credits). Spline site also does scene building and export | Third-party 2026 summaries: Hobby/Starter ~$12/mo with ~2,000 AI credits, Pro ~$25-30/mo with 3,000 credits (unverified, sources disagree on names; https://hokai.io/hub/tools/spline). Commercial on paid plans, free exports carry Spline branding (unverified) | Paid plans | Object-level only. Good for a hand-built blockout viewer, not for inference |
| World Labs Marble | Single/multi image, panorama, video -> Gaussian-splat world, GLB mesh, panorama. Plans $20/$35/$95 per mo (7,000/20,000/40,000/120,000 credits for Free/Standard/Pro/Max), API $1 per 1,250 credits; commercial rights from Standard/Pro tier (https://github.com/rishsadh/world-model-registry, last verified 2026-10-20) | as left | Yes on paid | Shutting down 2027-01-08. Successor Atlas is a streamed world model at $0.50 per minute with video-stream output, not 3D export (https://theinference.org/article/amd-s-8-2-billion-world-labs-bills-its-world-model-at-50-cents-a-minute-and-shuts-the-old-api-on-january-8). Skip |
| HunyuanWorld 1.0 / Voyager (Tencent) | Open-weights world generation. Voyager at 540p needs >=60 GB GPU memory. Licence territory excludes EU, UK, South Korea | free | Territory-limited | No NVIDIA GPU -> not on this Mac. Skip |
| Hunyuan3D-2 | Single-object asset generator, README says it supports macOS | free | licence territory clause (verify) | Wrong scale (objects) |

## 4. Floor-plan side

| Service | Input | Price | Verdict |
|---|---|---|---|
| RoomSketcher "AI Convert" | A floor plan image/scan (page does not state input type explicitly; unverified) | Free plan $20 per floor; Pro $144/yr with 5 credits/mo; Team $420/yr with 20 credits/mo (https://www.roomsketcher.com/pricing/; plan prices from https://fast.io/resources/best-ai-floor-plan-generators-2026/, unverified) | Needs a plan to start from. $20/floor is cheap IF the MLS has a floor plan |
| Planner 5D Premium | "AI floor plan recognition" from an uploaded plan | $19.99/mo or $59.99/yr (third-party summary, unverified) | Same. Does not read room photos |
| Coohom | Plan editing/rendering | Free (3 projects), Pro $29/mo, Elite $69/mo (third-party, unverified) | Not photo-to-plan |
| Polycam / Matterport | LiDAR/360 capture | see section 1 | Needs a site visit |

I found no vendor page claiming floor plan inference from interior listing photos. Cheapest real source of connectivity: ask the listing agent, check the MLS floor plan or Zillow/Redfin 3D tour, or the county plat/tax record footprint, and read doorways, stairs, and window views in the photos.

## 5. Ranked recommendation: sparse photos -> moves that follow real connections

### Rank 1: free, local, runs on this Mac today (cost per listing about $0 extra)
1. Vision pass on the 11 photos (me/Claude) writes `rooms.json`: for each room, name, photo ids, visible openings (doorway left/right/behind, stairs, pass-through, window views to sunroom or yard), and a confidence per edge (seen / inferred / unknown). Confirm with the agent or an MLS floor plan when possible. Cost: $0.
2. Only generate Kling room-to-room clips for edges marked "seen" (a doorway is visible in either photo). For all other pairs, use a non-adjacent transition (cut, whip/match cut, dissolve through a hero exterior shot) instead of a fake walk-through. This directly fixes the dissolve-through-walls problem and costs nothing.
3. In-room moves: Depth Anything V2 Small (Apache-2.0, CoreML 25-33 ms on Apple Silicon) -> three.js/WebGL or Blender camera projection -> 1-2 s subtle push-ins, then ffmpeg (installed). Replaces Kling for rooms with no verified connection, saves $0.31 each. Needs `pip install torch` (free) or the CoreML package; neither is installed yet.
4. Optional: Blender (`brew info --cask blender` shows 5.3.0 available, GPL, free; not installed) for a to-scale blockout of the verified rooms, render a straight dolly through each doorway as guide frames. Heavy effort (hours) for a 5-room blockout with guessed dimensions; only worth it for the 2-3 hero edges.

### Rank 2: cheapest paid path
Use Higgsfield 3D Jutsu you already have: build the blockout via `run_python` in the hosted scene (building/rendering "spend no credits" per the tool text), render the doorway dolly frames, then `scene_builder_3d_generate_angles` (Seedream V5 Pro) with the real photo as `referenceMediaId` to get photoreal start/end frames whose geometry comes from the blockout, then feed those to Kling start/end (6.25 credits, about $0.31 per 5 s clip, per your numbers).
- Estimated cost per listing: Kling clips ~8 x $0.31 = about $2.50, plus one Seedream still per verified connection (about 4-6 stills; credit price not checked, estimate low single dollars, unverified) -> roughly $3-6 total. Tool text says a hosted scene itself is free; the paid Blender Studio box is not needed.
- Risk: Seedream will restyle the room and drift from the real furniture unless the reference photo is strong; real-estate clients care about fidelity (no invented rooms or features). Always check against the original photos.

### Not recommended for these inputs
- Polycam, Luma capture, Matterport, nerfstudio, Brush/OpenSplat: no usable input (or no CUDA). Matterport/Polycam only make sense if someone walks the house.
- Marble: dead in 5 weeks. SHARP: licence is research-only. VGGT/DUSt3R: non-commercial or gated, no Mac path. HunyuanWorld: needs a datacenter GPU and has a territory clause. Meshy/Tripo/Hunyuan3D/Spline generate: objects only.

### What will not work, plainly
- You cannot infer true room adjacency from isolated photos with any current tool; any "layout" is a guess until confirmed by the agent, a floor plan, or a walk-through video.
- Depth parallax cannot move the camera through a doorway or reveal another room.
- If a cheap video exists (agent's phone walkthrough or a Matterport link), that changes everything: a 60-90 s video would let COLMAP + Brush/OpenSplat run locally (hours on this Mac) and give a real splat. Ask for that first.
