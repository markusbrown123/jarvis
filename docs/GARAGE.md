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
           │ ▒            ▭ car      │
           │ ▒ tools ▒    ▭ car   ┃  │  cars nose-in either side of the 6.2 m aisle
           │              ▭ car   ┃glass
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
| Vehicle bay | −10…+10, 3–19 | Polished dark concrete; the eight vehicles parked nose to nose across a 6.2 m central aisle, four a side, each in its own blue LED outline sized to it (`Slot` in `garageroom.tsx`, from `FOOTPRINT` in `garage.ts`, so a bike gets a small bay); two of the left-hand cars stand raised on two-post lifts (`Lifts` in `garagedress.tsx`, set by `lift` in cars.json); a hero turntable at the end of the aisle, a lit lane line either side |
| Display wall | −11 (left wall), 4–25 | Four lit glass cases with armour suits (amber back-light, cool top light), then a pegboard wall of tools under an amber neon "WORKSHOP" |
| Holographic workbench | +5.2…+11, 13–25 | Behind glass panels on studded rubber: a steel and carbon island with an arc-reactor ring set in the top and a hologram over it (rotating wire frames, scan grid, blueprint), a bench run along the wall, monitors |
| Roll-up door | 0, 26 | Ribbed steel slats in a dark frame with a purple LED outline, the motto sign above, a red lamp by the keypad. It is **locked**: trying it (look at it in Walk, `E`) only shakes the slats for a second or two |
| Ceiling | all | A black acoustic ceiling with one big luminous section of white panels over the aisle between dark beams (the Batcave roof), light bleeding out past its edges, sheets of light hanging from the gaps, purple LED coves along both walls, cable trays |
| Far wall, left of the door | −10.6…−4.4, 26 | Three lit blueprint plates (CC850, 812, 911), each the car's own side profile with wheels, dimension line and a cyan tube under it, and a pink neon "THE COLLECTION" above (`Blueprints`, `Neon` in `garagedress.tsx`; the neon answers to the LEDs switch, the plates to the main lights) |
| Entrance wall | −4…+6 either side of the portal | Two **wall switches** (LEDs, main lights) on the right of the portal, red roller cabinets, lockers |
| Right wall | +11, 1–12 | Shelving in three bays with crates, tyres and helmets, alloy wheels on the wall above, extinguishers, a trolley jack |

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
3. **The floor is a real mirror** (High and Ultra, `garagereflect.ts`): the
   garage is drawn once more from under the floor, into a half-resolution HDR
   target that only the garage's own objects are drawn into (a layer), and the
   floor's shader samples it, blurred by its roughness and faded by Fresnel.
   Cars, the ceiling grid, the LED outlines' glow and the hologram all show in
   it. On Low the shader ray-traces the ceiling's light panels instead. Light
   pools (additive gradients) sit under each fixture; dark blobs under each car
   stand in for ambient occlusion.
4. **Light falloff and haze:** the walls take the light that falls on them (a
   spill down from the ceiling, a blue wash up from the floor LEDs and a
   purple one at the cove height, in the wall shader), the luminous section has
   a halo bleeding past its edges and blooms, sheets of light hang from the gaps
   between its beams, and a faint veil fills the hall (pale high up, purple at the
   cove, blue low). Cone shafts under the side panels and drifting dust on
   High and Ultra.
5. **LEDs and the two switches.** Blue (car outlines, floor lines, baseboard)
   and purple (ceiling coves, the hero turntable, the door outline) LEDs, plus
   the amber and cyan accents, answer to the **LEDs** switch; the ceiling
   panels, wall sconces, light curtains, pools and the probe's strength answer to
   the **main lights** switch. They are on the wall right of the portal as you
   walk in: look at one and press `E` (hint: "LEDs off", "main lights on"). The
   levels ease over about half a second and are kept until the page reloads.
   The hologram and arc reactor are devices, not lights, and stay on.
   Markus's room lights (`lib/roomlight.ts`) sit on top of the switches: the
   main lights also follow the room's master level (so 0% is dark) and the
   LEDs, floor outlines and neon their own RGB level, which blackout leaves on
   (`GLOW` in `garage.ts` is what is shown; `LIGHTS` stays the switches).
6. **No sun.** The hall's materials ignore the sun and moon (the house's
   shader patch is switched off for them); only the exterior shell takes them.
7. **Bloom and tone mapping** are the scene's own (`StationScene.tsx`).

## Materials

| Material | Where | Source |
|---|---|---|
| Polished dark concrete | floor, walls, columns | `garage_concrete_*` (albedo, ORM, normal), saw-cut joints, pores, worn patches |
| Brushed steel | trusses, door slats, pegboard, case backs, bench top, partitions' frames | `garage_steel_*`, panel seams and screws |
| Carbon fibre | plinths, island top, bench front, car accents | `garage_carbon_*`, 2×2 twill, clear-coated |
| Rubber | the workbench's floor, tyres, threshold plate, cable runs | `garage_rubber_*`, studs |
| Glass | cases, partitions, skylights, car windows | physical material: faint tint, strong reflection, no refraction pass |
| Paint | cars, suits | physical material with clear coat; on the cars it carries a panel-line map (doors, hood, boot, handles) and baked ambient occlusion in the vertex colours (dark under the car and inside the wheel arches) |
| Armour | the Tumbler | near-black satin physical material |
| Painted steel | roller cabinets, extinguishers, jerrycans | physical material, red and yellow |

The four texture sets are made by `tools/textures/garage.py` (4096-class
detail through 2048 px tiles repeated on the surfaces: 2048 on Ultra, 1024 on
High, 512 on Low) and tile seamlessly.

## Quality levels

| | Low | High | Ultra |
|---|---|---|---|
| Textures | 512 | 1024 | 2048 |
| Light probe | 64 | 128 | 256 |
| Floor reflection | strips traced (no mirror) | mirror at 45 % resolution | mirror at 60 % resolution |
| Light shafts / dust | none | 6 / 60 | 12 / 140 |
| Car and suit detail | 36 stations × 20 sides, 5-spoke rims | 60 × 30, 10 spokes, brakes | 84 × 42 |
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

- `model`: a built-in: cars `coupe`, `supercar`, `sedan`, `gt`, `hyper`, `suv`, `pickup`, the armoured `tumbler` on the hero turntable, and bikes `supermoto` and `naked`, **or** a URL such as
  `/garage/models/my-car.glb` (put the file in `public/garage/models/`). A
  glb that can't load falls back to the coupe. Optional `scale` and `lift`
  (metres) for a glb.
- `colour`: paint colour of a placeholder. `finish`: `gloss` (default), `satin` or `matte`. `rim`: the wheels' colour as `#rrggbb` (silver when left out).

The current eight, nose to nose across the aisle (`rotation` 90 on the left, −90 on the right, so every nose points at the aisle): on the left, as you walk in, BMW M5 CS (`sedan`, grey), Koenigsegg CC850 (`hyper`, raised on a lift), Ferrari 812
Superfast (`gt`, matte black) and Porsche 911 Turbo S (`coupe`, matte black, raised); on the right Range Rover Sport (`suv`, matte black), Dodge Ram TRX (`pickup`, blue, black rims), BMW M1000R (`naked`) and the Honda 450 supermoto; and the Tumbler on the turntable. The bikes' bays stop short of the workbench's glass (right 5.2), the cars' tails of the shelving (right 10.1). All eight are scans (`/garage/hf/*.glb`, Higgsfield Hunyuan3D from Markus's photos; the two bikes through `file`, with the built-in shape as the fallback). Every graphics level draws the real vehicle: Low a light copy (`hf/low`), High a lighter one (`hf/high`), Ultra the full scan, all made from the scans by `tools/car_lods.mjs`. The light copies load during the opening flight, nearest the portal first, and each bay shows its own light copy first. **Open inventory difference:** the earlier plan (`docs/STATION_*.md`) called for a Yamaha R1; the bike installed is the BMW M1000R. Swap any for a real `.glb` by pointing its `model` at the file, and add its floor footprint to `FOOTPRINT` in `garage.ts` (else 2.5 x 5.4 m).
- `lift` (metres, optional): raises a car off the floor and puts a two-post lift under it (not for bikes).
- `pos`: `[right, deep]` in hall-local metres (see above). `rotation`:
  degrees; 0 = nose towards the roll-up door, 180 = nose towards the house.
- `label`: shown as a hint when you look at the car walking.
- `cases`: the suit cases on the display wall, in order from the entrance
  (up to four are drawn).
- `motto`: the sign over the roll-up door.

## Walking in

`F` for Walk, turn round (mouse), walk to the back wall and straight on
through the opening. The hall's floor is the house floor's level. The cars,
the bench and the cases are solid (`SOLIDS` in `layout.ts`, filled from the
data file: each car or bike one capsule down its length, just inside its
footprint, and each run of cases or shelving one capsule, so you slide along
their sides without catching), the walls are not walkable through. Looking at a car
shows its label.

## Files

| File | Role |
|---|---|
| `layout.ts` | `GARAGE` (the hall's box and portal), `garageWalkable`, `SOLIDS` |
| `garage.ts` | cars.json: types, defaults, loading; the light strips; the switches and their levels (`LIGHTS`); the door's rattle clock; quality table; the portal cut and the shared open flag |
| `garageroom.tsx` | The hall as a component: ceiling and its halo, haze, light curtains, LED outlines, sconces, the locked door, switch labels, hologram, the floor mirror and the easing of the lights |
| `garagehall.ts` | The fixed architecture as merged meshes: shell, LED coves, pilasters, switches, door frame, display and tool walls, bench, shelving and other props |
| `garagemats.ts` | The PBR materials per zone, the wall light shader, the glows, the polished floor shader |
| `garagereflect.ts` | The floor mirror: the mirrored camera and its target |
| `garagedress.tsx` | The two-post lifts under raised cars, the neon signs, the lit blueprint plates |
| `garagecars.tsx` | The built-in cars (lofted bodies with arches, panel lines and AO; wheels; the Tumbler), the armour suits, glb swap |
| `cinegrade.ts` | Clean view's colour grade, bluer and more violet in the shadows while the camera is inside the hall |
| `tools/textures/garage.py` | The four PBR texture sets |
| `public/garage/cars.json` | What stands where |
