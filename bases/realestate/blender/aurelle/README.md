# Aurelle Tower: Blender render kit (fictional building, free and local)

Blender 5.2 headless, Cycles on the Metal GPU, AgX view transform. No paid service is used and nothing here calls the network.
These are CG renders, not AI images; the explorer labels them "Concept demo · fictional building · rendered imagery".

| File | What |
|---|---|
| `build_plan.py` | One plan (A, B or P) from `explorer/aurelle/property.json`: the isometric cutaway and the room views from the same furniture. The ortho camera is the explorer's `iso.mjs` projection, so hotspots land on their rooms (the script prints the error: 0.0%). |
| `build_tower.py` | The 29-storey stepped exterior (A / B / P tiers as in the data), blue-hour hero, rising fly-around. Writes `hero-fit.json` (tower x/y and per-floor `edges` for `hero.tower`). |
| `build_lobby.py` | The double-height lobby still. |
| `al_core / al_context / al_plans / al_furn / al_rooms` | Materials, sky/harbor/skyline, wall + glass builders, furniture, per-plan layouts and cameras. |
| `render_all.sh` | The full 4K batch (about an hour on an M5 Pro). |
| `export_web.py` | 4K masters to the explorer slots (JPEG or WebP, each under 500 KB). |

```bash
B=~/Applications/Blender.app/Contents/MacOS/Blender
# a quick look (seconds): 
$B -b --python build_plan.py -- plan=A views=cutaway,living res=960x600 samples=32 out=/tmp/aurelle
# the finals:
./render_all.sh            # -> out/aurelle-render/4k/*.png   (git-ignored)
python3 export_web.py      # -> kit/public/explorer/aurelle/img/
# fly-around (1080p frames, then ffmpeg):
$B -b --python build_tower.py -- views=fly n=192 res=1920x1080 samples=40 out=OUT
```

Units are metres. Blender +Y is east (the view side); the plan's y runs down the page, so Blender Y = -y. Doors and windows are in the
`doors` list of each plan in `al_rooms.py` (feet, same frame as the data). The plan adjacency (rear rooms behind the front row) comes from the data's rects;
doorways between them are a layout guess, not from any real plan.
