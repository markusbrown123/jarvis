import * as THREE from 'three'
import { setSkinData, skinReady, type SkinData } from './fphands'
import { atlasReady, setAtlasPixels } from './fpsmoke'

/**
 * The first-person hands' skin and the smoke's atlas take a tenth of a second and more to make. They are
 * baked in a worker as soon as the station loads, so walk mode finds them ready and never stalls; walk
 * mode that opens sooner waits for them (balcony.tsx HandProps). Without workers they are made here.
 */
let pending: Promise<void> | null = null

export const firstPersonReady = () => skinReady() && atlasReady()

type Baked = { skin: Omit<SkinData, 'tipInv' | 'jointInv'> & { tipInv: number[][]; jointInv: number[][] }; atlas: Uint8Array }

export function prepareFirstPerson(): Promise<void> {
  if (firstPersonReady()) return Promise.resolve()
  if (pending) return pending
  pending = new Promise<void>((resolve) => {
    if (typeof Worker === 'undefined') return resolve()
    let worker: Worker
    try {
      worker = new Worker(new URL('./fpbake.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      return resolve()
    }
    worker.onmessage = (e: MessageEvent<Baked>) => {
      const { skin, atlas } = e.data
      const m4 = (el: number[]) => new THREE.Matrix4().fromArray(el)
      setSkinData({ ...skin, tipInv: skin.tipInv.map(m4), jointInv: skin.jointInv.map(m4) })
      setAtlasPixels(atlas)
      worker.terminate()
      resolve()
    }
    // A worker that fails leaves them to be made on the main thread when first used, as before.
    worker.onerror = () => {
      worker.terminate()
      resolve()
    }
  })
  return pending
}
