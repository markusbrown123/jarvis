import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HOUSE } from './layout'
import { ROOM } from './houselight'
import { LAMP, naturalGain } from '../lib/roomlight'
import { SKY, SKY_STATE, skyMaterial } from './sky'

/**
 * What shiny things reflect, and the soft light they pick up from all
 * round: two small stand-in worlds, rendered into image-based lighting
 * whenever the sky moves on.
 *
 * Indoors: the room as seen from the stage — travertine floor, concrete
 * behind, the white ceiling with its ring of light, the glow round the
 * coffer — lit by the house's lights and the sky, and the real sky and sea
 * through the open front. Outdoors (the terrace, the cliffs, the boats): the
 * sky all round over a dark sea.
 */

const SKY_ENV = new THREE.Color()
const WARM_ENV = new THREE.Color()

/** Materials that live outdoors take the outdoor reflections. */
export const OUTDOOR = new Set<THREE.MeshStandardMaterial>()

const EYE = 1.6

function indoorScene() {
  const s = new THREE.Scene()
  s.add(new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), skyMaterial(false)))
  // A black shell just inside the sky: how much of the sky the room's reflections get.
  const dim = new THREE.Mesh(new THREE.SphereGeometry(79, 32, 16), new THREE.MeshBasicMaterial({ color: '#000', side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false }))
  s.add(dim)
  const m = {
    floor: new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide }),
    stage: new THREE.MeshBasicMaterial({ color: '#030304', side: THREE.DoubleSide }),
    wall: new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide }),
    ceiling: new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide }),
    deck: new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide }),
    led: new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide }),
    halo: new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide }),
    sea: new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide }),
  }
  const flat = (g: THREE.BufferGeometry, mat: THREE.Material, y: number) => {
    const mesh = new THREE.Mesh(g, mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = y - EYE
    s.add(mesh)
  }
  const R = HOUSE.r
  flat(new THREE.CircleGeometry(R, 64), m.floor, 0)
  flat(new THREE.CircleGeometry(8.1, 48), m.stage, 0.17)
  flat(new THREE.RingGeometry(R, HOUSE.deck.r, 48, 1, HOUSE.deck.a0, HOUSE.deck.a1 - HOUSE.deck.a0), m.deck, -0.01)
  flat(new THREE.CircleGeometry(60, 32), m.sea, -12)
  flat(new THREE.RingGeometry(4.2, HOUSE.roofBack + 2, 64), m.ceiling, HOUSE.ceiling)
  flat(new THREE.RingGeometry(R - 0.14, R - 0.06, 96), m.led, HOUSE.ceiling - 0.06)
  flat(new THREE.RingGeometry(4.05, 4.2, 64), m.halo, HOUSE.ceiling + 0.05)
  // The concrete back half (cylinder angle θ = house angle + π/2).
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HOUSE.ceiling, 64, 1, true, 1.5 * Math.PI, Math.PI), m.wall)
  wall.position.y = HOUSE.ceiling / 2 - EYE
  s.add(wall)
  return { s, m, dim }
}

function outdoorScene() {
  const s = new THREE.Scene()
  s.add(new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), skyMaterial(false)))
  const sea = new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide })
  const disc = new THREE.Mesh(new THREE.CircleGeometry(78, 32), sea)
  disc.rotation.x = -Math.PI / 2
  disc.position.y = -6
  s.add(disc)
  return { s, sea }
}

export function HouseEnvironment({ size }: { size: number }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const env = useMemo(() => ({ pmrem: new THREE.PMREMGenerator(gl), indoor: indoorScene(), outdoor: outdoorScene(), drawn: -1, gains: -1, at: 0, rts: [] as THREE.WebGLRenderTarget[] }), [gl])
  useEffect(
    () => () => {
      env.rts.forEach((rt) => rt.dispose())
      env.pmrem.dispose()
      scene.environment = null
    },
    [env, scene],
  )
  useFrame((st) => {
    // Redrawn when the sky moves on (every few seconds at most) or Markus's lights or daylight change.
    // What shiny things pick up from the room is the house's lights as Markus has them and the sky's light as his daylight and blinds let it in:
    // the whole of it is scaled by the stronger of the two (every frame), and the redraw shares it between them.
    const lamp = Math.round(LAMP.ceiling * 20) / 20
    const night = SKY.uNight.value
    const nat = Math.round(naturalGain(night) * 20) / 20
    const top = Math.max(lamp, nat)
    scene.environmentIntensity = Math.max(LAMP.ceiling, naturalGain(night))
    const gains = lamp * 1000 + nat
    const skyMoved = env.drawn !== SKY_STATE.version
    if ((!skyMoved && env.gains === gains) || st.clock.elapsedTime - env.at < (skyMoved ? 2 : 0.6)) return
    env.drawn = SKY_STATE.version
    env.gains = gains
    env.at = st.clock.elapsedTime
    const sky = SKY_ENV.copy(SKY_STATE.ambient).multiplyScalar(top > 0 ? nat / top : 0)
    const warm = WARM_ENV.copy(ROOM.roomWarm.value).multiplyScalar(top > 0 ? lamp / top : 0)
    env.indoor.dim.material.opacity = top > 0 ? 1 - nat / top : 1
    const m = env.indoor.m
    const lit = (base: [number, number, number], kw: number, ks: number) => new THREE.Color(base[0] * (warm.r * kw + sky.r * ks), base[1] * (warm.g * kw + sky.g * ks), base[2] * (warm.b * kw + sky.b * ks))
    m.floor.color.copy(lit([0.5, 0.44, 0.35], 0.35, 1.2))
    m.wall.color.copy(lit([0.29, 0.275, 0.255], 0.7, 0.8))
    m.ceiling.color.copy(lit([0.62, 0.6, 0.56], 0.3, 0.9))
    m.deck.color.copy(lit([0.52, 0.46, 0.37], 0.1, 1.1))
    m.sea.color.copy(sky).multiplyScalar(0.25)
    m.led.color.copy(warm).multiplyScalar(4)
    m.halo.color.copy(ROOM.roomJarvis.value).multiplyScalar(3)
    env.outdoor.sea.color.copy(sky).multiplyScalar(0.25)
    const old = env.rts
    const indoor = env.pmrem.fromScene(env.indoor.s, 0, 0.1, 200, { size })
    const outdoor = env.pmrem.fromScene(env.outdoor.s, 0, 0.1, 200, { size })
    scene.environment = indoor.texture
    for (const mat of OUTDOOR) {
      if (!mat.envMap) mat.needsUpdate = true
      mat.envMap = outdoor.texture
    }
    env.rts = [indoor, outdoor]
    old.forEach((rt) => rt.dispose())
  })
  return null
}
