# Meridian (rental demo): the client brief's effect record

The white-label rental demo at `/rental/` (fleet and copy in `companies/demo.mjs`; pictures and the owner
flow in `OWNER_MEDIA.md`). The rule this follows is `docs/web-design/EFFECTS_STANDARD.md` at the repo root.

## Signature treatment

| Field | What it is |
| --- | --- |
| Treatment | Broad reflection. A soft-box reflection sweeps once along the door and shoulder line, then rests as a still highlight on the shoulder. It belongs to Meridian because the fleet is sold on paint and line, and a black SUV under garage lights shows neither until a reflection finds it. |
| Reference | The AMG G 63 in Obsidian Black: the demo's 3D model (`public/rental/models/amg-g63.glb`) and its renders in `public/rental/media/amg-g63/`. A real owner's photos of the car replace these. |
| Borrowed | The G 63's black paint and its one long shoulder crease under the windows, with the flat door below it. The band sits on the crease; during the pass a fainter lower edge fades down the door. At rest only the crease keeps the light, cut off sharply below it, so the door panels look as they do with the effect off (profile, at rest: upper doors +0 median against `?fx=off`, shoulder line +75 on desktop and +64 on the phone, out of 255). |
| Surface | The G 63 only, in WebGL: in the underground garage aisle and on the car's own studio stage (`studio: true`), which fades in around it in the car view. It is part of the car's paint shader (`addSignature` in `public/rental/lot.mjs`); there is no layer over the page. It is masked to the body: the flanks between the sill and the window line, off the glass, the wheels and their arches, the nose, lamps and tail, the roof and hood, and the floor (it is switched off in the mirror floor's pass). Settings: `signature` in `companies/demo.mjs` (belt 0.6, floor 0.25, wheelTop 0.42, as a share of the car's height). |
| Touch | It plays once when the G 63 is chosen (tap on a bay, the viewbar's ‹ ›, or the fleet list) or when the camera settles on it along the aisle, after the camera has arrived. It plays once per arrival: changing angle or looking inside and back doesn't replay it; leaving the car and coming back does. It does not depend on hover. |
| Reduced motion | The still shoulder highlight, no sweep (the camera already cuts instead of flying). Slower devices (4 cores or fewer, or 4 GB or less) get the same. Save-Data and low memory get the lite page with photographs and no 3D, so no effect. `?fx=off` turns the treatment off. |
| Route | Garage, select the G 63 (click or tap), look at Profile and Front ¾, then Reserve now, and confirm the dates and car in the drawer. Proved at 1440x900 and at 390x844 with touch, on, off and reduced motion. |
| Review | Builder's checks 2026-12-07: 10 out of 10 pass (`renders/rental/visuals/signature/`). It sweeps once and then rests. Reserve is the top element at its centre on desktop and phone. `?fx=off` has no treatment. Reduced motion and low tier get no sweep. No console errors. Independent review: passed with one finding, the resting highlight lifting the upper doors, fixed afterwards (the rest is now the crease alone; before and after numbers in the commit). Independent re-check of that fix on the studio stage (2026-12-07, `out/effects-review/meridian/r2/`): passed in all 6 conditions. The studio's soft boxes were then moved from door height to the shoulder line so the doors read black; independent r3 2026-12-08: PASS on all six checks (`out/effects-review/meridian/r3/`: doors at rest +0, shoulder band +70 to +77, no spill onto glass, grille, lamps, wheels or floor, phone sweep +31 to +35 over rest, phone layout shift after Back to fleet 0, pacing the same on and off; all 5 booking runs reached "Request received"). The effect is closed. Noted, not built: the full route still has a 0.0033 view-bar shift (the same on and off), and opening the Reserve dialog with the effect on adds 0.0046. |

### Frame pacing and selection response, effect on vs off

These are from headless Chromium (Metal ANGLE) on the build Mac, at 1440x900, averaged over 3 runs each,
alternating on and off. Each run is a click on "next car" onto the G 63, then 4 s of frames: the camera
flight, the sweep, the rest and an orbit. Headless frame timing is not a phone, so a real-device pass belongs
in the independent review.

| | fx on | fx off |
| --- | --- | --- |
| Click to the first frame with the panel (ms) | 11.6 | 11.3 |
| Click to panel text (ms) | 1.9 | 1.6 |
| Mean frame interval (ms) | 9.5 | 9.5 |
| p95 frame interval (ms) | 16.7 | 16.7 |
| Worst frame (ms) | 17.4 | 17.4 |
| Frames over 25 ms (of about 430) | 0 | 0 |

An earlier set, taken while the machine was busier, came out the same both ways (p95 17.5 on, 17.3 off).

### Captures

`/Users/markus/jarvis/renders/rental/visuals/signature/`:
- `desktop-1-sweep.jpg`, `desktop-2-rest.jpg`, `desktop-2-rest-front34.jpg`, `desktop-3-fx-off.jpg`, `desktop-4-reduced-motion.jpg`
- `phone-1-sweep.jpg`, `phone-2-rest.jpg`, `phone-2-rest-front34.jpg`, `phone-3-fx-off.jpg`
- `sheet-desktop.jpg` and `sheet-phone.jpg` put these side by side.

### Builder's review (evaluate, include, fortify; impeccable)

`/Users/markus/jarvis/renders/rental/visuals/signature/evaluation-meridian-signature.md`. It found and fixed the sweep replaying on every angle change. One Minor finding is left open: the hero eyebrow is the stock AI-hero pattern, and Impeccable's only remaining finding on the live page. That is a design call for the hero. Text across rental and admin is now at least 11px: the root is 15px, so sizes moved from .6–.72rem to .74rem.

### Notes for the reviewer

- The scan's vertex normals don't follow its panels: masking with them lit the grille and the hood. The mask uses the surface's own facing, from screen-space derivatives of the world position.
- The highlight is additive light on the paint only. It never changes the page's layout, and the booking panel, reserve drawer and confirmation are DOM, outside the canvas.
