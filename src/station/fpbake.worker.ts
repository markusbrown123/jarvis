import { bakeSkin } from './fphands'
import { atlasPixels } from './fpsmoke'

/** Bakes the first-person hands' skin and the smoke's atlas off the main thread (fpbake.ts). */
const skin = bakeSkin()
const atlas = atlasPixels()
const arrays = [skin.position, skin.normal, skin.color, skin.cavity, skin.skinIndex, skin.skinWeight, skin.index, atlas]
;(self as unknown as Worker).postMessage(
  {
    skin: { ...skin, tipInv: skin.tipInv.map((m) => m.elements), jointInv: skin.jointInv.map((m) => m.elements) },
    atlas,
  },
  arrays.map((a) => a.buffer as ArrayBuffer),
)
