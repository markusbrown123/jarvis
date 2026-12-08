import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Plane, Vector3, Matrix4, Vector4, PerspectiveCamera, WebGLRenderTarget, DepthTexture, DepthFormat, UnsignedShortType, LinearFilter, HalfFloatType, Frustum, Sphere, Mesh } from 'three'
import { extend, useThree, useFrame } from '@react-three/fiber'
import type { MeshReflectorMaterialProps } from '@react-three/drei'
import { BlurPass } from '@react-three/drei/materials/BlurPass.js'
import { MeshReflectorMaterial as MeshReflectorMaterialImpl } from '@react-three/drei/materials/MeshReflectorMaterial.js'

/**
 * drei's MeshReflectorMaterial (core/MeshReflectorMaterial.js, drei 10.7.7, MIT), with one change: its
 * mirrored render of the whole scene, every frame, now runs only when the floor can be seen. drei's
 * runs wherever the camera is, the garage included, and has no switch to pause it; swapping to a plain
 * material while away would recompile the shaders on every crossing. When the floor is out of view
 * (its bounds outside the camera's frustum) or `active` says no (lair.tsx: the camera is in the garage
 * with the vault shut), that frame's pass is skipped and the last reflection is kept. When it runs,
 * everything is as drei does it.
 */

/** How many mirrored passes have run (read by the frame-time checks). */
export const REFLECTOR = { renders: 0 }

type Props = MeshReflectorMaterialProps & { active?: (camera: PerspectiveCamera) => boolean }

const frustum = new Frustum()
const viewProj = new Matrix4()
const sphere = new Sphere()

/** Can the camera see this mesh? Its bounding sphere, with a margin for a frame's movement, against the view. */
function inView(mesh: Mesh, camera: PerspectiveCamera) {
  const g = mesh.geometry
  if (!g.boundingSphere) g.computeBoundingSphere()
  sphere.copy(g.boundingSphere!).applyMatrix4(mesh.matrixWorld)
  sphere.radius += 1.5
  viewProj.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix)
  return frustum.setFromProjectionMatrix(viewProj).intersectsSphere(sphere)
}

export const Reflector = forwardRef<MeshReflectorMaterialImpl, Props>(function Reflector(
  { mixBlur = 0, mixStrength = 1, resolution = 256, blur = [0, 0], minDepthThreshold = 0.9, maxDepthThreshold = 1, depthScale = 0, depthToBlurRatioBias = 0.25, mirror = 0, distortion = 1, mixContrast = 1, distortionMap, reflectorOffset = 0, active, ...props },
  ref,
) {
  extend({ MeshReflectorMaterialImpl })
  const gl = useThree(({ gl }) => gl)
  const camera = useThree(({ camera }) => camera) as PerspectiveCamera
  const scene = useThree(({ scene }) => scene)
  const blurXY = Array.isArray(blur) ? blur : [blur, blur]
  const hasBlur = blurXY[0] + blurXY[1] > 0
  const blurX = blurXY[0]
  const blurY = blurXY[1]
  const materialRef = useRef<MeshReflectorMaterialImpl>(null!)
  useImperativeHandle(ref, () => materialRef.current, [])
  const [reflectorPlane] = useState(() => new Plane())
  const [normal] = useState(() => new Vector3())
  const [reflectorWorldPosition] = useState(() => new Vector3())
  const [cameraWorldPosition] = useState(() => new Vector3())
  const [rotationMatrix] = useState(() => new Matrix4())
  const [lookAtPosition] = useState(() => new Vector3(0, 0, -1))
  const [clipPlane] = useState(() => new Vector4())
  const [view] = useState(() => new Vector3())
  const [target] = useState(() => new Vector3())
  const [q] = useState(() => new Vector4())
  const [textureMatrix] = useState(() => new Matrix4())
  const [virtualCamera] = useState(() => new PerspectiveCamera())

  const parentOf = () => {
    const m = materialRef.current as MeshReflectorMaterialImpl & { parent?: Mesh; __r3f?: { parent?: { object?: Mesh } } }
    return m.parent || m.__r3f?.parent?.object
  }

  const beforeRender = () => {
    const parent = parentOf()
    if (!parent) return
    reflectorWorldPosition.setFromMatrixPosition(parent.matrixWorld)
    cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld)
    rotationMatrix.extractRotation(parent.matrixWorld)
    normal.set(0, 0, 1)
    normal.applyMatrix4(rotationMatrix)
    reflectorWorldPosition.addScaledVector(normal, reflectorOffset)
    view.subVectors(reflectorWorldPosition, cameraWorldPosition)
    // Avoid rendering when reflector is facing away
    if (view.dot(normal) > 0) return
    view.reflect(normal).negate()
    view.add(reflectorWorldPosition)
    rotationMatrix.extractRotation(camera.matrixWorld)
    lookAtPosition.set(0, 0, -1)
    lookAtPosition.applyMatrix4(rotationMatrix)
    lookAtPosition.add(cameraWorldPosition)
    target.subVectors(reflectorWorldPosition, lookAtPosition)
    target.reflect(normal).negate()
    target.add(reflectorWorldPosition)
    virtualCamera.position.copy(view)
    virtualCamera.up.set(0, 1, 0)
    virtualCamera.up.applyMatrix4(rotationMatrix)
    virtualCamera.up.reflect(normal)
    virtualCamera.lookAt(target)
    virtualCamera.far = camera.far // Used in WebGLBackground
    virtualCamera.updateMatrixWorld()
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix)
    // Update the texture matrix
    textureMatrix.set(0.5, 0.0, 0.0, 0.5, 0.0, 0.5, 0.0, 0.5, 0.0, 0.0, 0.5, 0.5, 0.0, 0.0, 0.0, 1.0)
    textureMatrix.multiply(virtualCamera.projectionMatrix)
    textureMatrix.multiply(virtualCamera.matrixWorldInverse)
    textureMatrix.multiply(parent.matrixWorld)
    // Now update projection matrix with new clip plane, implementing code from: http://www.terathon.com/code/oblique.html
    // Paper explaining this technique: http://www.terathon.com/lengyel/Lengyel-Oblique.pdf
    reflectorPlane.setFromNormalAndCoplanarPoint(normal, reflectorWorldPosition)
    reflectorPlane.applyMatrix4(virtualCamera.matrixWorldInverse)
    clipPlane.set(reflectorPlane.normal.x, reflectorPlane.normal.y, reflectorPlane.normal.z, reflectorPlane.constant)
    const projectionMatrix = virtualCamera.projectionMatrix
    q.x = (Math.sign(clipPlane.x) + projectionMatrix.elements[8]) / projectionMatrix.elements[0]
    q.y = (Math.sign(clipPlane.y) + projectionMatrix.elements[9]) / projectionMatrix.elements[5]
    q.z = -1.0
    q.w = (1.0 + projectionMatrix.elements[10]) / projectionMatrix.elements[14]
    // Calculate the scaled plane vector
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(q))
    // Replacing the third row of the projection matrix
    projectionMatrix.elements[2] = clipPlane.x
    projectionMatrix.elements[6] = clipPlane.y
    projectionMatrix.elements[10] = clipPlane.z + 1.0
    projectionMatrix.elements[14] = clipPlane.w
  }

  const [fbo1, fbo2, blurpass, reflectorProps] = useMemo(() => {
    const parameters = { minFilter: LinearFilter, magFilter: LinearFilter, type: HalfFloatType }
    const fbo1 = new WebGLRenderTarget(resolution, resolution, parameters)
    fbo1.depthBuffer = true
    fbo1.depthTexture = new DepthTexture(resolution, resolution)
    fbo1.depthTexture.format = DepthFormat
    fbo1.depthTexture.type = UnsignedShortType
    const fbo2 = new WebGLRenderTarget(resolution, resolution, parameters)
    const blurpass = new BlurPass({ gl, resolution, width: blurX, height: blurY, minDepthThreshold, maxDepthThreshold, depthScale, depthToBlurRatioBias })
    const reflectorProps = {
      mirror,
      textureMatrix,
      mixBlur,
      tDiffuse: fbo1.texture,
      tDepth: fbo1.depthTexture,
      tDiffuseBlur: fbo2.texture,
      hasBlur,
      mixStrength,
      minDepthThreshold,
      maxDepthThreshold,
      depthScale,
      depthToBlurRatioBias,
      distortion,
      distortionMap,
      mixContrast,
      'defines-USE_BLUR': hasBlur ? '' : undefined,
      'defines-USE_DEPTH': depthScale > 0 ? '' : undefined,
      'defines-USE_DISTORTION': distortionMap ? '' : undefined,
    }
    return [fbo1, fbo2, blurpass, reflectorProps] as const
  }, [gl, blurX, blurY, textureMatrix, resolution, mirror, hasBlur, mixBlur, mixStrength, minDepthThreshold, maxDepthThreshold, depthScale, depthToBlurRatioBias, distortion, distortionMap, mixContrast])

  useFrame(() => {
    const parent = parentOf()
    if (!parent) return
    // The one change from drei: no pass while the floor cannot be seen.
    if ((active && !active(camera)) || !inView(parent, camera)) return
    REFLECTOR.renders++
    parent.visible = false
    const currentXrEnabled = gl.xr.enabled
    const currentShadowAutoUpdate = gl.shadowMap.autoUpdate
    beforeRender()
    gl.xr.enabled = false
    gl.shadowMap.autoUpdate = false
    gl.setRenderTarget(fbo1)
    gl.state.buffers.depth.setMask(true)
    if (!gl.autoClear) gl.clear()
    gl.render(scene, virtualCamera)
    if (hasBlur) blurpass.render(gl, fbo1, fbo2)
    gl.xr.enabled = currentXrEnabled
    gl.shadowMap.autoUpdate = currentShadowAutoUpdate
    parent.visible = true
    gl.setRenderTarget(null)
  })

  return (
    <meshReflectorMaterialImpl
      attach="material"
      // Defines can't be updated dynamically, so we need to recreate the material
      key={'key' + reflectorProps['defines-USE_BLUR'] + reflectorProps['defines-USE_DEPTH'] + reflectorProps['defines-USE_DISTORTION']}
      ref={materialRef}
      {...reflectorProps}
      {...props}
    />
  )
})
