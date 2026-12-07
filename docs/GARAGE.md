# The garage — layout, lighting, materials

A workshop hall behind the house (Batcave meets Tony Stark's lab), there to
be motivating. It stands behind the back wall, so from the desk it is out of
sight: turn round in **Walk** mode (`F`), go to the back wall and through the
big opening in it. The front room (sea, boats, moon, city) is untouched.

Not drawn in **Focus** mode (the room is not drawn at all there), and it
touches nothing but the room: no voice, Needs, Talk, beat sync or Option-mute
code is involved.

## Where it is

World metres, the house at the origin, the sea towards −z. The hall is a box
22 m wide, 26 m deep and 8 m to the roof, its near wall touching the house's
back wall at x = 0 (`GARAGE` in `layout.ts`).

```
                 sea (−z)
        ┌───────── house r = 15 ─────────┐
        │   chair → faces −z (the sea)   │
        │   you stand at z ≈ +3          │
        └────────────[ portal ]──────────┘  z = 15.4   ← steel portal, 7.2 × 4.1 m,
 x = +11   ┌────────────────────────┐                     cut in the back wall
  (left)   │ ENTRY                   │
           │ ▒ suit cases ▒          │  ◄ display wall, left as you walk in
           │ ▒            · car      │
           │ ▒ tools ▒    · car   ┃  │  car rows at ±3.4 m from the centre line
           │              · car   ┃glass
           │   ◉ hero turntable   ┃ HOLO
           │                      ┃ WORKBENCH (right, behind glass)
           └────[== roll-up door ==]┘  z = 41.4  (far wall, 8 × 5.6 m)
 x = −11
```

Coordinates for the data file are **hall-local**: `[right, deep]` in metres,
right of the centre line as you face into the hall from the portal, and
metres in from the entrance wall. (World x = −right, world z = 15.4 + deep.)
The rear pavilion of the estate stood on this ground; it is not drawn while
the garage is (`estate.tsx` discards it, and keeps plants out of the hall).

## Zones

| Zone | Where (right, deep) | What |
|---|---|---|
| Entry | 0, 0–3 | The portal: steel frame, rubber threshold plate, a strip of cool light on the floor drawing you in |
| Vehicle bay | −6…+6, 3–25 | Polished dark concrete, two rows of car slots at ±3.4 m, a hero turntable at the end of the aisle, a lit lane line either side |
| Display wall | −11 (left wall), 4–25 | Four lit glass cases with armour suits (amber back-light, cool top light), then a pegboard wall of tools |
| Holographic workbench | +5.2…+11, 13–25 | Behind glass panels on studded rubber: a steel and carbon island with an arc-reactor ring set in the top and a hologram over it (rotating wire frames, scan grid, blueprint), a bench run along the wall, monitors |
| Roll-up door | 0, 26 | Ribbed steel slats in a hazard-striped frame, a gap of cool night light under it, the motto sign above |
| Ceiling | all | Steel trusses every 5.1 m, a dark roof deck, ducting, cable trays, strip lights, skylight panels |

## Lighting plan

Nothing here is lit by real lights (the scene's whole shader set would pay
for each one, in the house too). It is lit the way a game bakes it:

1. **Light probes.** Three small stand-in rooms (the hall as a box with its
   strip lights and coloured accents) are rendered once into image-based
   light: the *bay* (cool white), the *display wall* (amber) and the
   *workbench* (blue-cyan). Each zone's materials use their own probe, so
   amber lights the wall and cyan lights the bench, and metal reflects them.
2. **Emissive strips** (HDR, so bloom picks them up): cool white-blue tubes in
   four lines along the ceiling, amber LED coves on the display wall and the
   door frame, cyan around the bench and the arc reactor.
3. **The floor** reflects the strips exactly: its shader ray-traces the
   reflection of the ceiling strips (a handful of rectangles) with blur that
   follows the floor's roughness, so the sheen stretches and fades the way
   polished concrete does. Light pools (additive gradients) sit under each
   fixture; dark blobs under each car stand in for ambient occlusion.
4. **Haze:** soft cone light shafts under the strips and a little dust
   drifting in them (High and Ultra).
5. **No sun.** The hall's materials ignore the sun and moon (the house's
   shader patch is switched off for them); only the exterior shell takes them.
6. **Bloom and tone mapping** are the scene's own (`StationScene.tsx`).

## Materials

| Material | Where | Source |
|---|---|---|
| Polished dark concrete | floor, walls, columns | `garage_concrete_*` (albedo, ORM, normal), saw-cut joints, pores, worn patches |
| Brushed steel | trusses, door slats, pegboard, case backs, bench top, partitions' frames | `garage_steel_*`, panel seams and screws |
| Carbon fibre | plinths, island top, bench front, car accents | `garage_carbon_*`, 2×2 twill, clear-coated |
| Rubber | the workbench's floor, tyres, threshold plate, cable runs | `garage_rubber_*`, studs |
| Glass | cases, partitions, skylights, car windows | physical material: faint tint, strong reflection, no refraction pass |
| Paint | cars, suits | physical material with clear coat |

The four texture sets are made by `tools/textures/garage.py` (4096-class
detail through 2048 px tiles repeated on the surfaces: 2048 on Ultra, 1024 on
High, 512 on Low) and tile seamlessly.

## Quality levels

| | Low | High | Ultra |
|---|---|---|---|
| Textures | 512 | 1024 | 2048 |
| Light probe | 64 | 128 | 256 |
| Floor reflection | soft sheen only | strips traced | strips traced, finer |
| Light shafts / dust | none | 6 / 60 | 12 / 140 |
| Car and suit detail | low poly | mid | full |
| Hologram | rings only | + wire frames | + blueprint, scan lines |

All of it sits behind the camera from the desk, so it is frustum-culled
there; the cost is only paid when you turn round or walk in. Roughly 120 draw
calls with the cars, fewer on Low.

## cars.json (the part meant to be edited)

`public/garage/cars.json`. Reload the page after editing. Nothing in code
changes when you swap a car.

```json
{
  "motto": "NEVER STOP BUILDING",
  "cars": [
    { "model": "supercar", "colour": "#0b0d12", "pos": [-3.4, 6.5], "rotation": 0, "label": "Slot 1 — placeholder" }
  ],
  "cases": [
    { "colour": "#b3202a", "label": "Mark I — placeholder" }
  ]
}
```

- `model`: `coupe`, `supercar` or `suv` (placeholders), **or** a URL such as
  `/garage/models/my-car.glb` (put the file in `public/garage/models/`). A
  glb that can't load falls back to the coupe. Optional `scale` and `lift`
  (metres) for a glb.
- `colour`: paint colour of a placeholder.
- `pos`: `[right, deep]` in hall-local metres (see above). `rotation`:
  degrees; 0 = nose towards the roll-up door, 180 = nose towards the house.
- `label`: shown as a hint when you look at the car walking.
- `cases`: the suit cases on the display wall, in order from the entrance
  (up to four are drawn).
- `motto`: the sign over the roll-up door.

## Walking in

`F` for Walk, turn round (mouse), walk to the back wall and straight on
through the opening. The hall's floor is the house floor's level. The cars,
the bench and the cases are solid (`SOLIDS` in `layout.ts`, circles filled
from the data file), the walls are not walkable through. Looking at a car
shows its label.

## Files

| File | Role |
|---|---|
| `layout.ts` | `GARAGE` (the hall's box and portal), `garageWalkable`, `SOLIDS` |
| `garage.ts` | cars.json: types, defaults, loading; the light strips; quality table; the portal cut and the shared open flag |
| `garage.tsx` | The hall: shell, floor, trusses, strips, zones, probes, haze, hologram |
| `garagecars.tsx` | The placeholder car models (lofted bodies), the armour suits, glb swap |
| `tools/textures/garage.py` | The four PBR texture sets |
| `public/garage/cars.json` | What stands where |
