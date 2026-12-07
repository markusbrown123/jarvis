import * as THREE from 'three'

/**
 * A real mirror for the polished floor: the garage drawn once more from under
 * the floor (a camera mirrored in the y = 0 plane), into a half-resolution
 * HDR target, and sampled by the floor's shader (garagemats.ts makeFloor).
 * Only objects on REFLECT_LAYER are drawn into it, so the house is not drawn
 * twice. The floor's mesh is the trigger: if it is not in view, nothing here
 * runs.
 */

export const REFLECT_LAYER = 1

export function makePlanar(scale: number) {
  const target = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  })
  const cam = new THREE.PerspectiveCamera()
  cam.layers.set(REFLECT_LAYER)
  const matrix = new THREE.Matrix4()
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  const size = new THREE.Vector2()
  const pos = new THREE.Vector3()
  const dir = new THREE.Vector3()
  const up = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const state = { dirty: true, busy: false }

  /** Called from the floor's onBeforeRender, once per frame. */
  function render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    if (state.busy || !state.dirty) return
    state.dirty = false
    state.busy = true
    renderer.getDrawingBufferSize(size)
    const w = Math.max(64, Math.round(size.x * scale))
    const h = Math.max(64, Math.round(size.y * scale))
    if (target.width !== w || target.height !== h) target.setSize(w, h)

    camera.getWorldPosition(pos)
    camera.getWorldDirection(dir)
    up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(quat))
    cam.position.set(pos.x, -pos.y, pos.z)
    cam.up.set(up.x, -up.y, up.z)
    cam.lookAt(pos.x + dir.x, -(pos.y + dir.y), pos.z + dir.z)
    cam.projectionMatrix.copy((camera as THREE.PerspectiveCamera).projectionMatrix)
    cam.projectionMatrixInverse.copy((camera as THREE.PerspectiveCamera).projectionMatrixInverse)
    cam.updateMatrixWorld()
    matrix.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)

    const current = renderer.getRenderTarget()
    const xr = renderer.xr.enabled
    const shadows = renderer.shadowMap.autoUpdate
    const { background, fog, overrideMaterial } = scene
    renderer.xr.enabled = false
    renderer.shadowMap.autoUpdate = false
    scene.background = null
    scene.fog = null
    scene.overrideMaterial = null
    renderer.setRenderTarget(target)
    renderer.state.buffers.depth.setMask(true)
    renderer.clear()
    renderer.render(scene, cam)
    scene.background = background
    scene.fog = fog
    scene.overrideMaterial = overrideMaterial
    renderer.xr.enabled = xr
    renderer.shadowMap.autoUpdate = shadows
    renderer.setRenderTarget(current)
    const viewport = (camera as THREE.Camera & { viewport?: THREE.Vector4 }).viewport
    if (viewport !== undefined) renderer.state.viewport(viewport)
    state.busy = false
  }

  return { target, matrix, state, render, dispose: () => target.dispose() }
}
export type Planar = ReturnType<typeof makePlanar>

/** Put everything under `root` on the reflection layer too (it stays on the main layer), except `skip`: the mirror itself. */
export function enableReflect(root: THREE.Object3D, skip: THREE.Object3D | null) {
  root.traverse((o) => {
    if (o !== skip) o.layers.enable(REFLECT_LAYER)
  })
}
