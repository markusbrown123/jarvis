# Station art plan

Each art reference Markus supplied, and where it is placed. Only his own images are used as artwork textures, at their own proportions. The east side of the back wall (house angles 306.7–343.4°) has no wall art until Markus supplies more; the chrome duck stands in front of it.

House angles are measured from +X towards −Z. The glass runs 0–180°, the back wall 180–360°, and the garage portal is at 270°.

## Placed

The gallery wall is hung salon-style: every piece is a different size, the gaps between them differ, and the centre heights step up and down. The crumpled $100 is the main piece.

| Piece | Source | Where | Code |
|---|---|---|---|
| Graffiti ghost canvas (`ghost.jpg`) | Walled_60e368dd….avif | Gallery wall, 186.9°, 0.95 m wide, low | `artplan.ts` REAL_ART |
| Monogram (art1.jpg) | supplied collection | Gallery wall, 192.7°, 1.3 m, high | REAL_ART |
| Crumpled $100 canvas (`money-crumpled.jpg`) | M0_e4a2f309….avif | Gallery wall, 206.5°, 5 m wide: the main piece | REAL_ART |
| KAWS Comfort over Head (kaws-comfort.jpg, art2.jpeg) | supplied collection | Gallery wall, 219.8°, a stacked pair | REAL_ART |
| Eagle (art3.jpeg) | supplied collection | Gallery wall, 226.5°, 1.7 m, high | REAL_ART |
| Pop-art $100 (`money-pop.jpg`) | il_1588xN.7113562222….avif | Gallery wall, 237°, 3 m wide, above the couch | REAL_ART |
| KAWS Tension No. 2 | supplied collection | Garage far wall, right of the roll-up door | REAL_ART |
| Gorilla couch | gorilla-sofa-….webp, as the existing model `public/station/hf/gorilla.glb` | Gallery floor at 231.5°, backed to the art wall and facing into the room towards the console, 1.85 m tall | `decor.tsx` COUCH |
| "KEEP OFF" rug (`rug-keepoff.jpg`) | il_1588xN.6457907482….webp | In front of the gorilla couch, square to it and centred on it. The texture is the photo unwarped flat from the rug's four fitted edges, with the two corners outside the photo filled with the rug's own pile | `decor.tsx` RUG |
| Bearbricks | images (21).jpeg | On two walnut plinths beside the couch: a 72 cm and a 30 cm figure on each, wearing his own pictures (money pop, monogram, ghost, Comfort) | `decor.tsx` PLINTHS |
| Beaker | s-l1200 (1).jpg | The bong at the side table by the sliding door | `beaker.ts` |
| Chrome duck with champagne bottles | il_1588xN.5845597223….webp, made 3D (Hunyuan3D, `public/station/hf/duck.glb`, 1.2 m) | On a walnut plinth centred on the back wall's east stretch, 325°, facing the room; mirror chrome over its own colours | `decor.tsx` DUCK |

The couch, the plinths and the duck's plinth are walk obstacles (`layout.ts` OBSTACLES). The rug can be walked on.

## Not placed yet: needs a source asset

| Piece | Source | Planned spot | What is missing |
|---|---|---|---|
| Cross-pattern wall mural | images (20).jpeg | Garage side wall | A flat, high-resolution source (the photo is 202×360 px and taken at an angle) |

## Garage

The storage wall holds a tall closed cabinet; a gun wall in the style of a gun shop, with a slatwall panel carrying nine replica rifles hung level in three rows over a lit glass counter of pistols and ammunition boxes (`docs/station-art/gunwall.jpg`); and a workbench with drawers and a pegboard. Above it hang the existing car blueprint plates. These and KAWS Tension are the garage's technical and automotive pieces. No other automotive art was supplied.

## Views

- `docs/station-art/gallery.jpg`: the furnished gallery from beside the console
- `docs/station-art/seating.jpg`: the gorilla couch, rug and Bearbricks from the wall side
- `docs/station-art/storage.jpg`: the garage storage wall
