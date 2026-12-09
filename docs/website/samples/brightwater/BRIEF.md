# Brightwater Climate (sample): brief record

Brightwater Climate is a fictional HVAC company in Rochester, NY, and every photo on its site is AI-generated. This file records its signature treatment, following `docs/web-design/EFFECTS_STANDARD.md`.

## Signature treatment

| Field | Record |
| --- | --- |
| Treatment | **Grainy gradient ("frost grain").** Brightwater sells warmth in a cold place. The site's flat navy surfaces take on the light of the hero's winter morning, so the urgent-call band and the booking panel belong to the same scene as the photo instead of being plain fills. |
| Reference | The hero photo `media/samples/brightwater-hero.jpg`: a technician at a heat pump on a cold, clear morning, low sun from the upper left, frost on the eaves. |
| Borrowed | The clear winter-blue light from the upper left, and the fine tooth of frost on a cold surface. |
| Surface | Two places, both on `samples/brightwater/index.html`: the 24/7 call band (`.band`) and the booking section (`#book`). A glow of pale blue (`#8fb9e8` at 26%) from the top-left corner over a navy gradient (`#163961` to `#0b2240`), with the 160 px grain tile from `effects/grain.png` at 15% overlay. The white booking form, its fields and the call button sit above the texture and stay clean. |
| Touch | The same texture. Nothing moves, nothing takes input. |
| Reduced motion | Unchanged: the treatment is static. `?fx=off` removes only the grain: the navy gradient and its winter-blue glow stay, because they are the band's colour, not the effect. |
| Route | Home, then **Book**: pick a window, fill the fields, send, then the appointment confirmation. Also the call band's phone link. |
| Review | 2026-12-07, builder's own check (Claude session): `check.mjs` passed at 1440 and 390, and the end-to-end booking test passed with the treatment on. The text over the treatment stays readable, including at the glow's brightest corner. Independent review, 2026-12-07: **Pass with two fixes**, both applied the same day: the small labels on navy at 12px went from 62% to 76% white (worst grain pixel had them at 4.37:1), and the keyboard focus ring on the navy surfaces turned white (the blue ring measured 1.9 to 2.7:1). Reviewer's files: `bases/sites/out/effects-review/brightwater/` (not in git). Independent re-check 2026-12-07: **PASS in all 6 conditions**. Labels' worst pixel 5.43:1 with the effect on, 6.13 with `?fx=off`, 5.50 under reduced motion; white focus ring 8.5 to 10.8:1 on the band and booking column, 6.1 to 14.5:1 on the urgent call button; all 18 controls unchanged across on, off and reduced motion and at least 44px; layout shift 0 to 0.0002; booking and submit times equal on and off; scrolling at a 16.7ms median frame. |

## Supporting effect

**Image accordion** on the services row (`effects/accordion.css`, `.js`), desktop with a mouse only. 2026-12-08: Brightwater darkens the panels' photo scrim (`site.css`) because the collapsed titles measured 2.2:1 over the bright pipes and van; with it they pass 3:1 at 1440. Phones keep the stacked cards, keyboard focus opens a panel, and with reduced motion the panels change instantly.

## Not used, and why

- **Clouds:** the hero sky is clear, and the standard allows clouds only where the photo already has weather.
- **God rays:** the only credible light sources are the hero's sun, whose path crosses the heading, and the kitchen window in the visit photo, whose path crosses two faces.
- **3D parallax and background text behind the subject:** both need a cut-out of the technician. That is a paid background-removal job, not quoted yet.
