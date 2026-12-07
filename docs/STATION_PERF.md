# Station performance

Measured headless on this Mac (Chromium with `--use-angle=metal`: the real Apple M5 Pro GPU, not software), 1600×1000 window at device pixel ratio 2, through the scene harness (`harness.html`: the station scene alone, no voice, no bridge). Frame time is from `requestAnimationFrame` over 10 s after a 6 s settle; draw calls and texture uploads are counted by wrapping the WebGL calls. The app's own adaptive resolution (`PerformanceMonitor` in `StationScene.tsx`, capped at the quality's `maxDpr`) moves the canvas size between runs, so compare the canvas column too. Dev server numbers: the production build sends less (minified libraries).

## Baseline (2026-12-07, before any change here)

| View | Quality | Canvas | Frame avg / p95 (ms) | Draw calls | Textures uploaded | Transfer | Network idle |
|---|---|---|---|---|---|---|---|
| Desk (Talk) | high | 1600×1000 | 8.4 / 9.1 | 749 | ~998 MB (206) | 165 MB | 4.5 s |

## After: car models re-encoded (PNG → JPEG textures, same 2048 px)

`tools/glb_jpeg.py` on the six car GLBs in `public/garage/hf`: 66 MB → 24 MB (cc850 13.0 → 4.2, ferrari812 8.7 → 3.8, hennessey_trx 14.1 → 6.0, m5cs 15.0 → 5.1, porsche911 8.9 → 3.2, rangerover 9.8 → 3.1). The screenshots of the garage before and after differ by 0.15/255 on average (the scene's own animation noise). The cars load with the room, so every visit gains.

| View | Quality | Canvas | Frame avg / p95 (ms) | Draw calls | Textures uploaded | Transfer | Network idle |
|---|---|---|---|---|---|---|---|
| Desk (Talk) | high | 2400×1500 | 9.8 / 16.7 | 750 | ~1.2 GB (183) | 80 MB | 1.9 s |
| Desk (Talk) | ultra | 3200×2000 | 25.6 / 33.3 | 879 | ~2.6 GB (175) | 98 MB | 10.1 s |
| Garage, walking, at the portal | high | 2400×1500 | 19.1 / 25.3 | 889 | ~1.3 GB (197) | 80 MB | — |

Of the 80 MB still sent in dev, about 23 MB is unminified libraries (drei alone 10.5 MB) that the build does not send. The largest assets now: `lair.glb` 7.4 MB, the TRX 6.0, the M5 5.1, `console.glb` 3.7.

## After: car scans load on the first approach to the garage (2026-12-07)

`garagecars.tsx` `useGarageSeen`: each scanned car is its built-in stand-in until the camera first comes within 8 m of the garage's side of the house, then the scan loads and stays. Walking in, the scans are there by the time you reach the portal (checked headless: TRX and Range Rover scans in place 6 s after a teleport into the hall).

| View | Quality | Canvas | Frame avg / p95 (ms) | Draw calls | Textures uploaded | Transfer | Network idle |
|---|---|---|---|---|---|---|---|
| Desk (Talk), before | high | 1600×1000 | 8.3 / 9.6 | 799 | ~1.37 GB (221) | 80 MB | 1.9 s |
| Desk (Talk), after | high | 1600×1000 | 8.3 / 9.9 | 799 | ~1.0 GB (204) | 50 MB | 1.9 s |

## What is heavy, in order

1. **Texture memory on ultra (~2.6 GB).** Every prop's texture set loads at the tier's size whether or not it is in view; ultra is 4K. Next step: load the set by tier *and* by distance (garage sets only once you walk in).
2. **The garage hall is always built.** The car scans now wait for the first approach (above); the hall, its probes and the dressing are still built at the desk. Next step: the same gate in `garageroom.tsx`.
3. **Draw calls (~750 at the desk, ~890 in the garage).** Repeated props (rail posts, bulbs, shelving, tiles) are candidates for instancing; the Christmas lights already are.
4. **GLB geometry is uncompressed.** Meshopt would roughly halve the remaining GLB bytes and `useGLTF` already decodes it; needs `gltf-transform` (not installed: the session could not fetch it without permission).

Already in place: pixel ratio capped per quality and lowered under load (`PerformanceMonitor`), the room stops drawing in Focus mode.

Not fixed, noticed: `weather.ts` asks `ipapi.co` for the location on a cold cache and gets HTTP 429 (rate limited); it falls back to geojs.io and caches for a day, so it is harmless.

## Ceiling and gallery light, post-processing, contact shadows (2026-12-07)

**What was wrong, and where it came from.** The ceiling's smudged halos (a grey, butterfly-shaped smear about a metre wide round every downlight), the mottled coffer, the uneven blue cove and the mottled band at the head of the gallery wall all came from the baked lightmaps, not from bloom, shadows or the fixtures. The lightmaps hold light / 6 in 8 bits and `lair.tsx` draws them at 6π, so one level in the file is a visible step. Each downlight's can is a warm emitter 8 mm under the ceiling (`lair.py`), which bakes a hot one-texel dot over it, and JPEG rings round that dot across its whole 8×8 block. JPEG also rings wherever a UV island meets a much brighter one (the coffer's ceiling against its cove). Checked by removing inputs one at a time on the roof material: without its lightmap the smudges go; without its detail map or environment they stay. Blender isn't installed here, so the bake itself wasn't redone.

**Fix.** `tools/house_light.py` (numpy and Pillow; it reads the originals from git, so it can be run again) rasterises the roof's and walls' UV layouts from `lair.glb` and, for each quality's maps:
- fills the texels within one JPEG block of each of the 39 downlights from the ceiling round them, and smooths the flat ceiling by half a block, each surface on its own;
- replaces each channel in the coffer with its average round the ring (by radius on its ceiling, by height on its wall), so the cove is one even ring falling off smoothly, and dims the coffer's ceiling a little towards its middle for depth. The coffer's AO clouds and a UV-seam patch in `roof_detail_*.jpg` get the same treatment;
- smooths the head of each wall (the cove's band, top 35 cm) along the wall only, so the uplights' scallops keep their shape;
- writes `roof_light_*.png` and `wall_*_light_*.png` losslessly with a half-level dither, and `lair.tsx` loads those. The original JPEGs stay in place, unused.

Post (`StationScene.tsx` `Post`): bloom radius 0.62 → 0.5 and smoothing 0.3 → 0.25, so a downlight keeps its shape against a dark wall; vignette 0.72 at offset 0.22 → 0.45 at 0.3, so the corners and the art at the frame's edge stay readable; the effect passes dither their 8-bit output (the dark ceiling, the night sky and the vignette banded); SMAA HIGH in place of its default preset.

Contact shadows (`contactshade.tsx`): one instanced draw of soft blobs under the chair, the terrace's loungers, side tables, stools and planters, the bar table, and the garage's armour cases. The console, pads, sculptures and cars already had them.

**Measured.** Same harness and views as above, 1600×1000, night (21:30), clear sky. GPU time comes from `EXT_disjoint_timer_query_webgl2` round each frame's callbacks; rAF is capped by the 120 Hz display. This Mac was shared with other sessions' headless renders (load average about 11, 60+ Chrome processes), so the same build varied ±30% from run to run. The before and after runs below were back to back in one tree, with only this change's own hunks reverted.

| View | Draw calls before → after | GPU ms before (my hunks off) | GPU ms after (SMAA HIGH run) | Other after runs |
|---|---|---|---|---|
| Desk (Talk) | 714 → 716 | 6.3 | 6.6 | 7.0, 9.1 |
| Ceiling (walk, at the console, looking up) | 426 → 429 | 3.8 | 3.5 | 5.3, 9.1 |
| Gallery wall | 564 → 566 | 11.5 | 12.5 | 19.2, 21.5 |
| Terrace, facing the house | 1931 → 1933 | 15.0 | 17.6 | 19.7, 16.3 |
| Garage | 803 → 805 | 22.1 | 21.9 | 57.2, 18.9 |

No cost that stands out from the noise. Texture memory is unchanged (PNG and JPEG upload to the same RGBA8). Transfer grows about 0.4 MB on High (the roof's and walls' light maps as PNG) and 1.2 MB on Ultra.

**Tried and not kept.** 4× MSAA on High in place of SMAA, against the crawl on the ceiling's thin rings and the mullions: +15–20% GPU time in the gallery (12.4 → 14.6 ms) and the garage (21.6 → 26.2 ms) for a small gain on features under a pixel wide. A background pre-warm (compiling new materials with `compileAsync` and uploading new textures one per frame) for the garage's first entry: no change, because the hitch happens in the frame the car scans mount (below).

**Exposure.** The renderer has no eye adaptation, so brightness changes only with what's in view. Mean frame luminance (0–255) walking console → terrace and back → garage, at night: 49 66 51 40 35 34 | 82 82 76 82 84 53 59 56 58 59. By day: 71 108 109 104 111 117 | 106 98 83 87 84 53 60 56 58 59. It changes gradually with position, with no step between neighbouring points beyond the portal's own dark (84 → 53 over 3.5 m), so nothing was added.

**Frame pacing on the walk (console → terrace → turn → garage, teleported per frame at 2.6 m/s).** The dip on the terrace when you first turn round to face the house (58–130 ms, then smooth) is CPU, not GL. **The garage's first entry still has one long frame**, 320–520 ms, at about 6 m before the portal: the six car scans load on the first approach (`garagecars.tsx` `useGarageSeen`, requested at about 8 m) and mount and draw in the same frame, so their 2048 px textures upload together (`texSubImage2D` about 55–90 ms each, measured). The scans appear before the portal, in view through it. The fix belongs in `garagecars.tsx` (another session's file): upload each scan's textures a frame at a time with `gl.initTexture` once it has loaded, and only then swap out its stand-in.
