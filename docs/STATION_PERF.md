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

## What is heavy, in order

1. **Texture memory on ultra (~2.6 GB).** Every prop's texture set loads at the tier's size whether or not it is in view; ultra is 4K. Next step: load the set by tier *and* by distance (garage sets only once you walk in).
2. **The garage is always loaded.** The six car models, their materials and the hall are built at the desk though you can't see them. Next step: mount the garage when walking towards it (`garagecars.tsx`, `garageroom.tsx`).
3. **Draw calls (~750 at the desk, ~890 in the garage).** Repeated props (rail posts, bulbs, shelving, tiles) are candidates for instancing; the Christmas lights already are.
4. **GLB geometry is uncompressed.** Meshopt would roughly halve the remaining GLB bytes and `useGLTF` already decodes it; needs `gltf-transform` (not installed: the session could not fetch it without permission).

Already in place: pixel ratio capped per quality and lowered under load (`PerformanceMonitor`), the room stops drawing in Focus mode.

Not fixed, noticed: `weather.ts` asks `ipapi.co` for the location on a cold cache and gets HTTP 429 (rate limited); it falls back to geojs.io and caches for a day, so it is harmless.
