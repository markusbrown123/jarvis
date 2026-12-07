# Station art plan

Each art reference Markus supplied, and where it is placed. Only his own images are used as artwork textures, at their own proportions. The east side of the back wall (house angles 306.7–343.4°) stays blank.

House angles are measured from +X towards −Z. The glass runs 0–180°, the back wall 180–360°, and the garage portal is at 270°.

## Placed

| Piece | Source | Where | Code |
|---|---|---|---|
| Monogram (art1.jpg) | supplied collection | Gallery wall, 196.4° | `artplan.ts` REAL_ART |
| Eagle (art3.jpeg) | supplied collection | Gallery wall, 208.7° | REAL_ART |
| KAWS Comfort (kaws-comfort.jpg) | supplied collection | Gallery wall, 220.9° | REAL_ART |
| Head (art2.jpeg) | supplied collection | Gallery wall, 233.2° | REAL_ART |
| KAWS Tension No. 2 (kaws-tension-no-2.jpg) | supplied collection | Garage far wall, right of the roll-up door | REAL_ART |
| Graffiti ghost canvas (`ghost.jpg`) | Walled_60e368dd….avif | Gallery wall at its glass end, 187.4°, 1.25 m wide | REAL_ART |
| Pop-art $100, framed (`money-pop.jpg`) | il_1588xN.7113562222….avif | On an easel left of the garage portal, 251°, facing the console | `decor.tsx`, EASELS |
| Crumpled $100 canvas (`money-crumpled.jpg`) | M0_e4a2f309….avif | On an easel right of the garage portal, 289°, facing the console | `decor.tsx`, EASELS |
| "KEEP OFF" grass rug (`rug-keepoff.jpg`) | il_1588xN.6457907482….webp | Gallery floor in front of the four wall pieces, 214.8° at 11.4 m, 2.6 m wide | `decor.tsx`, RUG |
| Beaker | s-l1200 (1).jpg | The bong at the side table by the sliding door | `beaker.ts` |

The rug texture is flattened from the product photo. The grass along its cut edges is filled from the rug's own grass, and the bottom line of small print is cut off.

The easels are walk obstacles (`layout.ts` OBSTACLES). The rug can be walked on.

## Not placed yet: needs a source asset

| Piece | Source | Planned spot | What is missing |
|---|---|---|---|
| Chrome duck with champagne bottles (statement sculpture) | il_1588xN.5845597223….webp | The statement piece by the garage portal, on a plinth inside the house at about 262°, where it can be seen from the console and from the garage | A 3D model. It needs an image-to-3D generation, which is a paid call (Tripo or Higgsfield) and needs approval first. |
| Gorilla sofa / statue | gorilla-sofa-….webp | Seating at the console. It would anchor that area together with a second rug. | A 3D model, the same way as the duck. |
| Bear figures on shelves | images (21).jpeg | On a low shelf in the gallery, between the ghost canvas and the glass | 3D models of the figures |
| Cross-pattern wall mural | images (20).jpeg | Garage side wall | A flat, high-resolution source. The photo is 202×360 px and taken at an angle, so it is too small to use as a texture. |

## Garage

The storage wall holds a tall closed cabinet; a gun wall in the style of a gun shop, with a slatwall panel carrying nine replica rifles hung level in three rows over a lit glass counter of pistols and ammunition boxes (`docs/station-art/gunwall.jpg`); and a workbench with drawers and a pegboard. Above it hang the existing car blueprint plates. These and KAWS Tension are the garage's technical and automotive pieces. No other automotive art was supplied.

## Views

- `docs/station-art/gallery.jpg`: the furnished gallery from beside the console
- `docs/station-art/portal.jpg`: the easels and companion sculptures either side of the garage portal
- `docs/station-art/storage.jpg`: the garage storage wall
