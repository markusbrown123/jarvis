# Tower design package (Aurelle Tower, concept)

A fictional 29-level tower on a harbour quay: the building behind the tower explorer demo
(`bases/sites/kit/public/explorer/aurelle/`). Made 2026-12-07.

| File | What |
|---|---|
| [BRIEF.md](BRIEF.md) | The brief: programme, ground floor, materials carried over from the Station, reference set, rules for new images, open decisions |
| [ground-floor-plan.svg](ground-floor-plan.svg) / [.png](ground-floor-plan.png) | Level 1 to scale: arrival (motor court, canopy, revolving door), lobby and lounges, lifts and stairs, service corridor, loading, car park ramp |
| [01-exterior-hero.jpg](01-exterior-hero.jpg) | Exterior hero at blue hour (copy of the live site's `img/hero.jpg`) |
| [02-street-entrance.jpg](02-street-entrance.jpg) | Street entrance from the forecourt (copy of `img/entrance.jpg`, made by the tower-site session) |
| [03-lobby.jpg](03-lobby.jpg) | Lobby from just inside the door: concierge desk, walnut wall, lift recess, lounges (new, this package) |
| `src/geom.py`, `src/plan.py` | The plan's numbers (taken from the Blender kit and `property.json`) and the script that draws it |

All three renders are AI-generated (Higgsfield `gpt_image_2_6`, 2k), concept only. The lobby image
used the hero and the entrance as references so all three match. It cost 2 credits (about $0.10),
from the 25 USD Higgsfield budget, and is logged in `docs/higgsfield_spend.jsonl`. The 15 USD
tower-render cap was not used.

Redraw the plan after changing `src/geom.py`:

```bash
python3 docs/tower/src/plan.py
```

To get the PNG, screenshot the SVG at 1169 × 1119 (headless Chrome, scale 2).
