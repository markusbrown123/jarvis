/** The 3D garage (loaded by app.mjs unless the page is in photo mode). */
import * as THREE from 'three'
import { GLTFLoader } from '/rental/vendor/addons/loaders/GLTFLoader.js'
import { Reflector } from '/rental/vendor/addons/objects/Reflector.js'
import * as UI from '/rental/ui.mjs'

const $ = UI.$
const params = new URLSearchParams(location.search)
const SHOT = params.get('shot')
const touch = matchMedia('(hover: none)').matches
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
const company = UI.S.company
const FLEET = company.fleet
// app.mjs wired the page before the 3D loaded (so Browse the fleet works meanwhile); from here a car
// chosen in the fleet list or the dialog is shown in the garage. One picked while loading is shown now.
UI.S.onSelect = (id, o) => selectById(id, o)

/* ------------------------------------------------------------------ renderer and scene */

const stage = $('#stage')
const viewbar = $('#viewbar')
const carnav = $('#carnav')
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: Boolean(SHOT) })
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.6 : 2))       // sharp on 4K screens
renderer.setSize(innerWidth, innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.0
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
stage.appendChild(renderer.domElement)

const scene = new THREE.Scene()
// a phone held upright sees through a wider lens, so a whole car fits across the narrow screen
const baseFov = () => (innerWidth < innerHeight ? 52 : 38)
const camera = new THREE.PerspectiveCamera(baseFov(), innerWidth / innerHeight, 0.05, 900)
const pmrem = new THREE.PMREMGenerator(renderer)
const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x3a3128, 0.6)
scene.add(hemi)

/* ------------------------------------------------------------------ textures drawn on the page */

function canvasTex(w, h, draw, { repeat, color = true } = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (color) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = renderer.capabilities.getMaxAnisotropy()
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...repeat)
  }
  return t
}
const rand = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()

function speckle(g, w, h, base, n, spread, size = 1.4) {
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < n; i++) {
    const v = (rand() - 0.5) * spread
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`
    const s = rand() * size + 0.4
    g.fillRect(rand() * w, rand() * h, s, s)
  }
}
const blob = canvasTex(128, 128, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2)
  r.addColorStop(0, 'rgba(0,0,0,0.85)')
  r.addColorStop(0.55, 'rgba(0,0,0,0.45)')
  r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r
  g.fillRect(0, 0, w, h)
})
const glow = canvasTex(64, 64, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, w, h)
})

/* ------------------------------------------------------------------ the garage */

// An underground garage under the showroom: one aisle down the middle and the cars parked nose to
// it, half a side each, a whole empty bay between neighbours so the camera can circle every car at
// about 7 m (a full 360°). Pillars that come between the camera and the car fade out of the way.
const PER_SIDE = Math.ceil(FLEET.length / 2)
const PITCH = 11                                      // car to car along the aisle
const CX = 7.3                                        // car centres, either side of the aisle
const PX = 4.1                                        // the pillar line along the aisle
const BX = 11.4                                       // the second pillar line, behind the cars
const WALL_X = 16
const CEIL = 3.7
const Z0 = ((PER_SIDE - 1) * PITCH) / 2               // the first pair of bays, nearest the ramp
const Z_FRONT = Z0 + PITCH / 2 + 3.5                  // the end wall with the ramp opening
const Z_BACK = -Z0 - PITCH / 2 - 5
const bayZ = (k) => Z0 - k * PITCH
const RAMP_W = 7.4
const RAMP_L = 18
const LEN = Z_FRONT - Z_BACK
const MIDZ = (Z_FRONT + Z_BACK) / 2
const lot = new THREE.Group()
scene.add(lot)

const concreteTex = canvasTex(512, 512, (g, w, h) => {
  speckle(g, w, h, '#8d8f8c', 26000, 0.16, 1.4)
  for (let i = 0; i < 40; i++) {                      // shuttering stains
    g.fillStyle = `rgba(0,0,0,${0.02 + rand() * 0.04})`
    g.fillRect(rand() * w, rand() * h, 30 + rand() * 120, 6 + rand() * 50)
  }
}, { repeat: [1, 1] })
const floorTex = canvasTex(1024, 1024, (g, w, h) => {
  speckle(g, w, h, '#56625e', 120000, 0.09, 1.5)
  for (let i = 0; i < 60; i++) {                      // the soft mottling of a sealed floor
    const x = rand() * w
    const y = rand() * h
    const r = g.createRadialGradient(x, y, 0, x, y, 40 + rand() * 120)
    r.addColorStop(0, `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},0.05)`)
    r.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = r
    g.fillRect(0, 0, w, h)
  }
}, { repeat: [(2 * WALL_X) / 8, LEN / 8] })
const floorRough = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, '#6a6a6a', 9000, 0.5, 3), { repeat: [(2 * WALL_X) / 5, LEN / 5], color: false })

// the floor: sealed concrete with a sheen; on a desktop a mirror underneath shows through it
const glossy = !touch && !params.has('nomirror')
// how much of the mirror comes through, patch by patch: sealed concrete wears unevenly, so the reflections
// beneath a car are soft and broken rather than a second car upside down (its own seed: the shared one
// would move everything drawn after it)
const floorSheen = canvasTex(512, 512, (g, w, h) => {
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  g.fillStyle = '#e6e6e6'
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 140; i++) {
    const x = rnd() * w
    const y = rnd() * h
    const r = g.createRadialGradient(x, y, 0, x, y, 20 + rnd() * 90)
    r.addColorStop(0, `rgba(255,255,255,${0.25 + rnd() * 0.5})`)
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, w, h)
  }
  for (let i = 0; i < 30000; i++) {
    g.fillStyle = `rgba(255,255,255,${rnd() * 0.5})`
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2)
  }
}, { repeat: [(2 * WALL_X) / 6, LEN / 6], color: false })
const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughnessMap: floorRough, roughness: 0.42, envMapIntensity: 0.7, color: 0x8c918e, transparent: glossy, opacity: 0.88, alphaMap: glossy ? floorSheen : null })
const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * WALL_X, LEN), floorMat)
floor.rotation.x = -Math.PI / 2
floor.position.z = MIDZ
floor.receiveShadow = true
lot.add(floor)
let mirror = null
if (glossy) {
  const dpr = renderer.getPixelRatio()
  mirror = new Reflector(new THREE.PlaneGeometry(2 * WALL_X, LEN), {
    textureWidth: Math.round(innerWidth * dpr * 0.5), textureHeight: Math.round(innerHeight * dpr * 0.5), color: 0x666c6a, clipBias: 0.002,
  })
  mirror.rotation.x = -Math.PI / 2
  mirror.position.set(0, -0.003, MIDZ)
  lot.add(mirror)
  // the broad reflection is on the paint, not in the floor's mirror image of it
  const reflect = mirror.onBeforeRender
  mirror.onBeforeRender = (...a) => {
    const [r, on] = [sigU.uSigRest.value, sigU.uSigOn.value]
    sigU.uSigRest.value = sigU.uSigOn.value = 0
    reflect.apply(mirror, a)
    sigU.uSigRest.value = r
    sigU.uSigOn.value = on
  }
}

// ceiling, beams, walls
const ceilMat = new THREE.MeshStandardMaterial({ map: concreteTex, color: 0x6f7273, roughness: 0.95, emissive: 0x4a4d4f, emissiveMap: concreteTex })
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2 * WALL_X, LEN), ceilMat)
ceil.rotation.x = Math.PI / 2
ceil.position.set(0, CEIL, MIDZ)
lot.add(ceil)
const beamGeo = new THREE.BoxGeometry(2 * WALL_X, 0.42, 0.5)
for (let z = Z_FRONT - PITCH / 2 + 1.5; z > Z_BACK; z -= PITCH / 2) {
  const b = new THREE.Mesh(beamGeo, ceilMat)
  b.position.set(0, CEIL - 0.21, z)
  lot.add(b)
}
const wallTex = canvasTex(1024, 256, (g, w, h) => {
  speckle(g, w, h, '#9a9c98', 30000, 0.14, 1.3)
  const y = (m) => h - (m / CEIL) * h                // metres up the wall to pixels
  // cast concrete at a scale that reads from the aisle (the texture spans 12 m): formwork panel seams,
  // two rows of tie holes per panel and the long stains where water ran down it (own seed, as the floor's sheen)
  let seed = 23
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const px = w / 12
  for (let x = 0; x < w; x += px * 2.4) {
    g.fillStyle = 'rgba(0,0,0,0.16)'
    g.fillRect(x, 0, 1.5, h)
    for (const m of [1.9, 3.1]) for (const f of [0.25, 0.75]) {
      g.fillStyle = 'rgba(0,0,0,0.3)'
      g.beginPath(); g.arc(x + f * px * 2.4, y(m), 1.6, 0, Math.PI * 2); g.fill()
    }
  }
  g.fillStyle = 'rgba(0,0,0,0.12)'
  g.fillRect(0, y(2.5), w, 1.2)
  for (let i = 0; i < 26; i++) {
    const x = rnd() * w
    const r = g.createLinearGradient(0, 0, 0, h * (0.4 + rnd() * 0.5))
    r.addColorStop(0, `rgba(40,38,34,${0.06 + rnd() * 0.08})`)
    r.addColorStop(1, 'rgba(40,38,34,0)')
    g.fillStyle = r
    g.fillRect(x, 0, 4 + rnd() * 26, h)
  }
  g.fillStyle = '#7c1a1e'
  g.fillRect(0, y(1.45), w, y(1.05) - y(1.45))
  g.fillStyle = '#e8e6e0'
  g.fillRect(0, y(1.05), w, y(0.9) - y(1.05))
  g.fillStyle = 'rgba(0,0,0,0.25)'
  g.fillRect(0, y(0.12), w, h - y(0.12))
}, { repeat: [1, 1] })
function wall(w, x, z, ry) {
  const t = wallTex.clone()
  t.wrapS = THREE.RepeatWrapping
  t.repeat.set(w / 12, 1)
  t.needsUpdate = true
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, CEIL), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }))
  m.position.set(x, CEIL / 2, z)
  m.rotation.y = ry
  m.receiveShadow = true
  lot.add(m)
}
wall(LEN, -WALL_X, MIDZ, Math.PI / 2)
wall(LEN, WALL_X, MIDZ, -Math.PI / 2)
wall(2 * WALL_X, 0, Z_BACK, 0)
// the ramp end: wall either side of the opening, the ramp itself rising to the street
const sideW = WALL_X - RAMP_W / 2
wall(sideW, -(RAMP_W / 2 + sideW / 2), Z_FRONT, Math.PI)
wall(sideW, RAMP_W / 2 + sideW / 2, Z_FRONT, Math.PI)
const RAMP_H = CEIL + 0.3
{
  const slope = Math.atan2(RAMP_H, RAMP_L)
  const len = Math.hypot(RAMP_H, RAMP_L)
  const ramp = new THREE.Mesh(new THREE.PlaneGeometry(RAMP_W, len), new THREE.MeshStandardMaterial({ map: floorTex.clone(), roughness: 0.6 }))
  ramp.material.map.repeat.set(RAMP_W / 8, len / 8)
  ramp.rotation.x = -Math.PI / 2 - slope            // rising away from the garage, towards the street
  ramp.position.set(0, RAMP_H / 2, Z_FRONT + RAMP_L / 2)
  ramp.receiveShadow = true
  lot.add(ramp)
  for (const s of [-1, 1]) {                            // the ramp's side walls and a lid of ceiling over its lower half
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.3, RAMP_H + 1.4, RAMP_L), new THREE.MeshStandardMaterial({ map: concreteTex, color: 0x9c9e9a, roughness: 0.9 }))
    w.position.set(s * (RAMP_W / 2 + 0.15), (RAMP_H + 1.4) / 2 - 0.4, Z_FRONT + RAMP_L / 2)
    lot.add(w)
  }
  // the tunnel's roof, parallel to the ramp, with a line of warm lights down the middle
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(RAMP_W + 0.6, len), ceilMat)
  roof.rotation.x = Math.PI / 2 - slope
  roof.position.set(0, RAMP_H / 2 + CEIL - 0.05, Z_FRONT + RAMP_L / 2)
  lot.add(roof)
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.3, 1.5) })
  for (let f = 0.12; f < 1; f += 0.16) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.9), warm)
    m.position.set(0, RAMP_H * f + CEIL - 0.1, Z_FRONT + RAMP_L * f)
    m.rotation.x = -slope
    lot.add(m)
  }
  const glowIn = new THREE.PointLight(0xffc98a, 14, 12, 1.5)
  glowIn.position.set(0, RAMP_H * 0.5 + 2.6, Z_FRONT + RAMP_L * 0.5)
  lot.add(glowIn)
}
const rampY = (z) => (RAMP_H * (z - Z_FRONT)) / RAMP_L

// the company's name lit on the back wall, at the end of the aisle
{
  const t = canvasTex(2048, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#eef4f2'
    g.font = '500 150px Didot, "Bodoni 72", serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText((company.brand.mark ?? company.brand.name).toUpperCase().split('').join(String.fromCharCode(8202)), w / 2, h / 2 + 8, w - 60)
  })
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 0.94), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: new THREE.Color(2.2, 2.4, 2.35), toneMapped: true }))
  sign.position.set(0, 2.35, Z_BACK + 0.03)
  lot.add(sign)
}

// pillars: bare concrete to the knee, a white band, red to the ceiling (they fade when in the way)
const PILLAR = 0.72
const pillarMats = {
  base: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xb4b6b2, roughness: 0.9 }),
  band: new THREE.MeshStandardMaterial({ color: 0xe9e7e2, roughness: 0.6 }),
  red: new THREE.MeshStandardMaterial({ color: 0x8a1a1f, roughness: 0.55 }),
}
const ghostMats = Object.fromEntries(Object.entries(pillarMats).map(([k, m]) => {
  const g = m.clone()
  g.transparent = true
  g.opacity = 0.12
  g.depthWrite = false
  return [k, g]
}))
const pillars = []
function pillar(x, z) {
  const parts = [['base', 0, 1.05], ['band', 1.05, 1.3], ['red', 1.3, CEIL]]
  const meshes = parts.map(([k, y0, y1]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(PILLAR, y1 - y0, PILLAR), pillarMats[k])
    m.position.set(x, (y0 + y1) / 2, z)
    m.castShadow = m.receiveShadow = true
    m.userData.part = k
    lot.add(m)
    return m
  })
  pillars.push({ x, z, meshes, ghost: false })
}
for (let j = 0; j <= PER_SIDE; j++) {
  const z = Z0 + PITCH / 2 - j * PITCH
  for (const s of [-1, 1]) {
    pillar(s * PX, z)
    pillar(s * BX, z)
  }
}

// paint on the floor: a bay outline round each car, a dashed line and arrows down the aisle
const paint = new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 })
function strip(w, d, x, z, mat = paint, y = 0.004) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat)
  m.rotation.x = -Math.PI / 2
  m.position.set(x, y, z)
  m.receiveShadow = true
  lot.add(m)
  return m
}
const BAY_W = 4.4
const BAY_D = 6.6
for (let k = 0; k < PER_SIDE; k++) {
  for (const s of [-1, 1]) {
    const x = s * CX
    const z = bayZ(k)
    strip(BAY_D, 0.14, x, z - BAY_W / 2)
    strip(BAY_D, 0.14, x, z + BAY_W / 2)
    strip(0.14, BAY_W + 0.14, x + s * (BAY_D / 2), z)
    const stop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 1.8), pillarMats.band)
    stop.position.set(x + s * (BAY_D / 2 - 0.5), 0.06, z)
    stop.castShadow = true
    lot.add(stop)
  }
}
for (let z = Z_FRONT - 2; z > Z_BACK + 2; z -= 3) strip(0.12, 1.4, 0, z)
const arrowTex = canvasTex(128, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h)
  g.fillStyle = 'rgba(232,230,223,0.9)'
  g.beginPath()
  g.moveTo(w / 2, 6); g.lineTo(w - 8, 96); g.lineTo(w * 0.64, 96); g.lineTo(w * 0.64, h - 6); g.lineTo(w * 0.36, h - 6); g.lineTo(w * 0.36, 96); g.lineTo(8, 96)
  g.closePath()
  g.fill()
})
const arrowMat = new THREE.MeshStandardMaterial({ map: arrowTex, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -3 })
for (let k = 0; k < PER_SIDE; k++) strip(0.9, 1.8, -1.6, bayZ(k) + PITCH / 2, arrowMat, 0.005).rotation.z = 0

// strip lights: long fluorescent tubes in rows, over the aisle and over the bays
const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.3, 3.4) })
const tubeGeo = new THREE.BoxGeometry(0.13, 0.05, 1.5)
const tubeAt = []
for (const x of [-1.9, 1.9, -CX, CX, -(BX + 2.3), BX + 2.3]) for (let z = Z_FRONT - 1.6; z > Z_BACK + 1; z -= 3.3) tubeAt.push([x, z])
// each tube in a pressed-steel housing hung on two rods, low enough to clear the beams: the fittings read as
// fittings from the car's height, not as slots of light in the ceiling
const HANG = 0.48
const tubes = new THREE.InstancedMesh(tubeGeo, tubeMat, tubeAt.length)
const housings = new THREE.InstancedMesh(new THREE.BoxGeometry(0.21, 0.07, 1.62), new THREE.MeshStandardMaterial({ color: 0x8e9193, metalness: 0.55, roughness: 0.45 }), tubeAt.length)
const rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, HANG, 6), new THREE.MeshStandardMaterial({ color: 0x55585a, metalness: 0.7, roughness: 0.5 }), tubeAt.length * 2)
const at = new THREE.Matrix4()
tubeAt.forEach(([x, z], i) => {
  tubes.setMatrixAt(i, at.makeTranslation(x, CEIL - HANG - 0.005, z))
  housings.setMatrixAt(i, at.makeTranslation(x, CEIL - HANG + 0.035, z))
  rods.setMatrixAt(2 * i, at.makeTranslation(x, CEIL - HANG / 2, z - 0.62))
  rods.setMatrixAt(2 * i + 1, at.makeTranslation(x, CEIL - HANG / 2, z + 0.62))
})
lot.add(tubes, housings, rods)
// the light those tubes throw: a lamp over each bay (with shadows on a desktop) and a wash down the aisle
const bayLamps = []
const aisleLamps = []
const bayLight = (x, z, shadow) => {
  const l = new THREE.SpotLight(0xf2f6ff, 0, 16, 1.05, 0.85, 1.4)
  l.position.set(x, CEIL - 0.1, z)
  l.target.position.set(x, 0, z)
  if (shadow) {
    l.castShadow = true
    l.shadow.mapSize.set(touch ? 512 : 1024, touch ? 512 : 1024)
    l.shadow.bias = -0.0006
    l.shadow.normalBias = 0.03
    l.shadow.radius = 5
  }
  lot.add(l, l.target)
  return l
}
for (let k = 0; k < PER_SIDE; k++) for (const s of [-1, 1]) bayLamps.push(bayLight(s * (CX - 0.6), bayZ(k), true))
for (let z = Z_FRONT - 3; z > Z_BACK + 2; z -= PITCH / 2) aisleLamps.push(bayLight(0, z, false))
// the reflections in the paint: the same tubes, in a plain concrete box, for the environment map
let garageEnv = null
{
  const s = new THREE.Scene()
  s.add(new THREE.Mesh(new THREE.BoxGeometry(2 * WALL_X, CEIL * 2, LEN), new THREE.MeshBasicMaterial({ color: 0x2e3233, side: THREE.BackSide })))
  const floorBand = new THREE.Mesh(new THREE.PlaneGeometry(2 * WALL_X, LEN), new THREE.MeshBasicMaterial({ color: 0x1d2322 }))
  floorBand.rotation.x = -Math.PI / 2
  floorBand.position.y = -CEIL + 0.01
  s.add(floorBand)
  const red = new THREE.MeshBasicMaterial({ color: 0x5a1114 })
  for (const x of [-PX, PX, -BX, BX]) for (let z = -LEN / 2 + 4; z < LEN / 2; z += PITCH) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(PILLAR, CEIL, PILLAR), red)
    p.position.set(x, 0, z)
    s.add(p)
  }
  const t = new THREE.Mesh(tubeGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9, 9.4) }))
  for (const [x, z] of tubeAt) {
    const m = t.clone()
    m.scale.set(1.6, 1, 1)
    m.position.set(x, CEIL - 0.03, z - MIDZ)
    s.add(m)
  }
  scene.environment = garageEnv = pmrem.fromScene(s, 0.03).texture
  floorMat.envMap = garageEnv   // the floor reflects the garage's tubes, never a studio car's soft boxes
}

/* ------------------------------------------------------------------ the cars */

const bayNumber = (n, pending) => canvasTex(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h)
  g.fillStyle = 'rgba(233,230,222,0.92)'
  g.textAlign = 'center'
  g.font = '500 92px "Avenir Next", Helvetica, sans-serif'
  g.fillText(String(n).padStart(2, '0'), w / 2, 120)
  if (pending) {
    g.font = '600 22px "Avenir Next", Helvetica, sans-serif'
    g.fillText('3D MODEL PENDING', w / 2, 190)
  }
})

/** A car cover: a box pulled into a car's silhouette, cloth with a sheen, the wheels showing under the hem. */
function coverGeometry(w = 2.0, l = 4.6, h = 1.26) {
  const g = new THREE.BoxGeometry(2, 2, 2, 18, 10, 34)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    let u = p.getX(i)
    let v = p.getY(i)
    let s = p.getZ(i)
    // round every edge: push the box out to a superellipsoid (rounder on top, flatter underneath)
    const e = v > 0 ? 3.2 : 7
    const r = (Math.abs(u) ** e + Math.abs(v) ** e + Math.abs(s) ** 3.6) ** (1 / Math.max(e, 3.6))
    u /= r; v /= r; s /= r
    const up = (v + 1) / 2                     // 0 at the hem … 1 on top
    // the roof line: low bonnet (s > 0 is the nose), the cabin a little behind the middle, a shorter tail
    const roof = 0.5 + 0.5 * Math.exp(-((s + 0.12) ** 2) / 0.16)
    const tumble = 1 - 0.3 * up ** 2 * Math.exp(-((s + 0.12) ** 2) / 0.2)   // the glasshouse narrower than the body
    const ripple = (0.014 * Math.sin(s * 21 + u * 3) + 0.01 * Math.sin(u * 15 + s * 7)) * up
    p.setXYZ(i, u * (w / 2) * tumble + ripple, up * roof * h + 0.12 + ripple, s * (l / 2))
  }
  g.computeVertexNormals()
  return g
}
const coverMat = (hex) => new THREE.MeshPhysicalMaterial({
  color: new THREE.Color(hex).lerp(new THREE.Color(0x2a2b2f), 0.62), roughness: 0.85, sheen: 1, sheenColor: new THREE.Color(0x9aa0aa), sheenRoughness: 0.5,
})
const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 20).rotateZ(Math.PI / 2)
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 })

const cars = FLEET.map((v, i) => {
  const bay = (v.bay ?? i + 1) - 1
  const side = bay % 2 ? -1 : 1                      // first bay on the right as you come down the ramp, then across
  const x = side * CX
  const z = bayZ(Math.floor(bay / 2))
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = -side * Math.PI / 2                 // nose out to the aisle
  scene.add(g)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.4), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.75 }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.012
  g.add(shadow)
  const cover = new THREE.Group()
  const cm = coverMat(v.colorHex ?? '#333')
  const cloth = new THREE.Mesh(coverGeometry(), cm)
  cloth.castShadow = cloth.receiveShadow = true
  cover.add(cloth)
  for (const [wx, wz] of [[-0.8, 1.42], [0.8, 1.42], [-0.8, -1.38], [0.8, -1.38]]) {
    const wh = new THREE.Mesh(wheelGeo, wheelMat)
    wh.position.set(wx, 0.34, wz)
    cover.add(wh)
  }
  g.add(cover)
  // the bay number painted at the mouth of the bay, read from the aisle
  const num = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshStandardMaterial({ map: bayNumber(bay + 1, !v.model3d), transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3 }))
  num.rotation.x = -Math.PI / 2
  const numAt = new THREE.Group()
  numAt.position.set(side * (CX - BAY_D / 2 + 0.75), 0.005, z)
  numAt.rotation.y = -side * Math.PI / 2
  numAt.add(num)
  lot.add(numAt)
  const hit = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.6, 4.9), new THREE.MeshBasicMaterial({ visible: false }))
  hit.position.y = 0.8
  hit.userData.index = i
  g.add(hit)
  // headlights and tail lights for dusk: soft glows at the corners
  const lights = new THREE.Group()
  lights.visible = false
  g.add(lights)
  return { v, i, g, cover, cloth, hit, lights, model: null, size: new THREE.Vector3(2.1, 1.3, 4.6), state: v.model3d ? 'queued' : 'pending', yaw: g.rotation.y }
})

function addLights(c) {
  c.lights.clear()
  const { x: w, y: h, z: l } = c.size
  const sprite = (color, s, x, y, z) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
    m.scale.setScalar(s)
    m.position.set(x, y, z)
    c.lights.add(m)
  }
  for (const sx of [-1, 1]) {
    sprite(0xfff3e0, 0.75, sx * w * 0.36, h * 0.5, l / 2 + 0.05)
    sprite(0xff2a1a, 0.5, sx * w * 0.38, h * 0.62, -l / 2 - 0.04)
  }
  // a wash of light on the ground ahead
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.5), new THREE.MeshBasicMaterial({ map: glow, color: 0xffe9c4, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }))
  pool.rotation.x = -Math.PI / 2
  pool.position.set(0, 0.02, l / 2 + 2.0)
  c.lights.add(pool)
}
cars.forEach((c) => c.v.model3d || addLights(c))

/* ------------------------------------------------------------------ loading the scans, nearest first */

const loader = new GLTFLoader()
const maxAniso = renderer.capabilities.getMaxAnisotropy()
/* ------------------------------------------------------------------ the signature: a broad reflection on black paint */

// Meridian's treatment (docs/web-design/EFFECTS_STANDARD.md, record in rental/README.md): a long soft box
// reflected in the black paint of one car (company.signature.car). It sweeps once along the door and the
// shoulder line when that car is chosen or the camera reaches it, then rests as a still highlight under
// the belt line. Masked to the body: nothing above the belt line (glass), on the wheels and arches,
// the ends of the car or the floor. ?fx=off turns it off; reduced motion and slower devices get the
// resting highlight only.
const SIG = company.signature?.treatment === 'broad-reflection' && params.get('fx') !== 'off' ? company.signature : null
const lowTier = (navigator.hardwareConcurrency ?? 8) <= 4 || (navigator.deviceMemory ?? 8) <= 4
const sigU = {
  uSigRest: { value: 0 }, uSigOn: { value: 0 }, uSigSweep: { value: -2 },
  uSigC: { value: new THREE.Vector3() }, uSigAxis: { value: new THREE.Vector3(0, 0, 1) },
  uSigHalf: { value: 2.4 }, uSigH: { value: 2 }, uSigBelt: { value: SIG?.belt ?? 0.6 }, uSigFloor: { value: SIG?.floor ?? 0.25 }, uSigWheel: { value: SIG?.wheelTop ?? 0.42 },
}
const SIG_VERT = `
varying vec3 vSigPos;
`
const SIG_FRAG = `
uniform float uSigRest, uSigOn, uSigSweep, uSigHalf, uSigH, uSigBelt, uSigFloor, uSigWheel;
uniform vec3 uSigC, uSigAxis;
varying vec3 vSigPos;
float sigSheen() {
  vec3 rel = vSigPos - uSigC;
  float s = dot(rel, uSigAxis) / uSigHalf;                         // -1 the tail, 1 the nose
  float y = rel.y / uSigH;                                         // 0 the ground, 1 the roof
  // the surface's own facing, from the world position: the scan's vertex normals don't follow the panels
  vec3 n = normalize(cross(dFdx(vSigPos), dFdy(vSigPos)));
  vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), uSigAxis));
  float sideways = smoothstep(0.45, 0.8, abs(dot(n, across)));     // the flanks, not the nose, tail or roof
  float body = smoothstep(uSigFloor, uSigFloor + 0.06, y) * (1.0 - smoothstep(uSigBelt - 0.012, uSigBelt + 0.012, y));
  float arches = 1.0 - (1.0 - smoothstep(uSigWheel, uSigWheel + 0.05, y)) * smoothstep(0.38, 0.46, abs(s));
  float ends = 1.0 - smoothstep(0.78, 0.9, abs(s));          // off the nose, lamps and tail
  float shoulder = exp(-pow((uSigBelt - 0.04 - y) / 0.035, 2.0));   // the crease just under the windows
  float door = 0.08 * exp(-pow((uSigBelt - 0.12 - y) / 0.09, 2.0)); // the soft box's lower edge, fading down the door
  float sweep = exp(-pow((s - uSigSweep) / 0.3, 2.0));
  float glance = 0.65 + 0.35 * pow(1.0 - abs(dot(n, normalize(cameraPosition - vSigPos))), 1.5);
  float pass = uSigOn * sweep * 1.5;
  // at rest only the crease holds the light, cut off sharply below it; the door's soft fall-off belongs to the pass
  float under = max(0.0, uSigBelt - 0.04 - y);
  float crease = shoulder * exp(-pow(under / 0.012, 2.0));
  return sideways * body * arches * ends * glance * (crease * uSigRest + (shoulder + door) * pass);
}
`
function addSignature(n) {
  n.onBeforeCompile = ((prev) => (sh) => {
    prev(sh)
    Object.assign(sh.uniforms, sigU)
    sh.vertexShader = SIG_VERT + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vSigPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`)
    sh.fragmentShader = SIG_FRAG + sh.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += vec3(0.9, 0.94, 1.0) * sigSheen();
#include <opaque_fragment>`)
  })(n.onBeforeCompile)
  const key = n.customProgramCacheKey.bind(n)
  n.customProgramCacheKey = () => `${key()}-signature`
  return n
}

// A studio car's tyres: the scan is one material, so the rubber is found by place, the ring between the
// rim and the tyre's edge round each hub (from the tyre contacts and the fleet entry's tyre radii), and
// takes a matte finish that barely reflects, as rubber does beside the paint and the machined rim.
const TYRE_GLSL = `
uniform vec3 uHub[4];
uniform vec3 uAxle;
uniform vec2 uTyreR;
varying vec3 vTyrePos;
float tyreMask() {
  float m = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 d = vTyrePos - uHub[i];
    float along = dot(d, uAxle);
    float r = length(d - along * uAxle);
    m = max(m, smoothstep(uTyreR.x, uTyreR.x + 0.02, r) * (1.0 - smoothstep(uTyreR.y - 0.01, uTyreR.y + 0.03, r)) * (1.0 - smoothstep(0.17, 0.2, abs(along))));
  }
  return m;
}
`
// A car's round headlamps (a fleet entry's lamps: [x, y, r, z], in the model's own metres): the LED ring
// round each lamp, mirrored across the car and in front of the plane z, lit as in the listing photo, where
// the daytime running lights are on. The scan bakes the ring as grey chrome; the light is found by place.
const LAMP_GLSL = `
uniform vec4 uLamp;
varying vec3 vLampPos;
// a thin bright core and a soft falloff either side, so it reads as light rather than a painted band
float lampRing() {
  float off = abs(length(vec2(abs(vLampPos.x), vLampPos.y) - uLamp.xy) - uLamp.z);
  float ring = (1.0 - smoothstep(0.002, 0.006, off)) + 0.3 * (1.0 - smoothstep(0.004, 0.015, off));
  return ring * smoothstep(uLamp.w - 0.01, uLamp.w + 0.01, vLampPos.z);
}
`
function tyreUniforms(radii) {
  return { uHub: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, -99, 0)) }, uAxle: { value: new THREE.Vector3(1, 0, 0) }, uTyreR: { value: new THREE.Vector2(...radii) } }
}
/** The hubs, once the car stands in its bay: over each tyre contact, a tyre's radius up, the axle across the car. */
function placeTyres(c) {
  if (!c.contacts) addContacts(c)
  c.contacts.slice(0, 4).forEach((m, i) => c.tyreU.uHub.value[i].set(m.position.x, c.v.tyre[1], m.position.z).applyMatrix4(c.g.matrixWorld))
  c.tyreU.uAxle.value.set(1, 0, 0).applyQuaternion(c.g.quaternion)
}

function fixPaint(m, studio = false, tyre = null, lamp = null) {
  if (!m.isMeshStandardMaterial) return m
  // modelled glass (tools/glb_glass_panels.py): smooth and dark, so it reflects the room and reads as glass.
  // A studio car's glass keeps the garage in it (its rows of tubes across the windscreen, as in a listing
  // photograph taken there) when the paint takes the studio's soft boxes, and is the near-black of tinted glass.
  if (m.name === 'glass') {
    const g = new THREE.MeshPhysicalMaterial({ name: 'glass', color: m.color, roughness: 0.05, metalness: 0, ior: 1.5, specularIntensity: 1, envMapIntensity: 2.4, side: THREE.DoubleSide })
    if (studio) {
      g.color.setRGB(0.004, 0.005, 0.006)
      g.roughness = 0.02
      g.envMap = garageEnv
      g.envMapIntensity = 1.5
    }
    return g
  }
  const n = m.clone()
  // The scans double the specular and bake the paint nearly mirror-smooth: normal specular, half the
  // baked metalness and a floor under the roughness, so the colour reads instead of the sky's reflection.
  if (n.isMeshPhysicalMaterial) {
    n.specularColor.setRGB(1, 1, 1)
    n.specularIntensity = 1
  }
  n.metalness *= 0.5
  n.envMapIntensity = 1
  // a studio car is seen close up: the scan's normal map, rippled across the hood and doors, would catch
  // every highlight; at a third of its strength the panels read flat and the light runs along them
  if (studio && n.normalMap) n.normalScale.multiplyScalar(0.35)
  n.onBeforeCompile = (s) => {
    if (lamp) {
      s.uniforms.uLamp = lamp
      s.vertexShader = 'varying vec3 vLampPos;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLampPos = transformed;')
      s.fragmentShader = LAMP_GLSL + s.fragmentShader
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lampRing() * vec3(2.3, 2.35, 2.45);')
    }
    if (tyre) {
      Object.assign(s.uniforms, tyre)
      s.vertexShader = 'varying vec3 vTyrePos;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vTyrePos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      s.fragmentShader = TYRE_GLSL + s.fragmentShader
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - tyre;')
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance *= 1.0 - 0.8 * tyre;\n#endif')
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, ${studio ? '0.14' : '0.28'});${tyre ? '\nfloat tyre = tyreMask();\nroughnessFactor = mix(roughnessFactor, 0.88, tyre);' : ''}`)
      // A scan's black paint comes out pure black, so its panels vanish: lift it to a deep charcoal that
      // takes the light. Glass and black trim come up with it, which is how black glass photographs.
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = max(diffuseColor.rgb, vec3(0.022));')
      // The tube lights are far brighter than anything else in the reflections and blow out the glass
      // in white patches: cap what the environment reflects, like a polarising filter on a car shoot.
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance = min(radiance, vec3(0.85));\n#endif')
  }
  n.customProgramCacheKey = () => (studio ? `carpaint-studio${tyre ? '-tyre' : ''}` : 'carpaint') + (lamp ? '-lamp' : '')
  for (const t of [n.map, n.roughnessMap, n.metalnessMap, n.normalMap]) if (t) t.anisotropy = Math.min(8, maxAniso)
  return n
}

const progress = new Map()
let loadedCount = 0
const toLoad = cars.filter((c) => c.state === 'queued')
function paintProgress() {
  let sum = 0
  for (const c of toLoad) sum += c.state === 'in' ? 1 : (progress.get(c) ?? 0)
  const pct = toLoad.length ? sum / toLoad.length : 1
  $('#loader-bar').style.width = `${(pct * 100).toFixed(0)}%`
  $('#loader-text').textContent = pct < 1 ? `Bringing the fleet in · ${loadedCount}/${toLoad.length}` : 'Fleet ready'
  if (pct >= 1) setTimeout(() => $('#loader').classList.add('done'), 700)
}
paintProgress()

function nextToLoad() {
  const waiting = toLoad.filter((c) => c.state === 'queued')
  if (!waiting.length) return null
  const p = camera.position
  const target = focusCar()
  // the car you are looking at first, then the nearest to the camera
  return waiting.sort((a, b) => (a === target ? -1 : b === target ? 1 : a.g.position.distanceToSquared(p) - b.g.position.distanceToSquared(p)))[0]
}
function pump() {
  while (toLoad.filter((c) => c.state === 'loading').length < 2) {
    const c = (SHOT && cars.find((x) => x.v.id === SHOT && x.state === 'queued')) || nextToLoad()
    if (!c) return
    c.state = 'loading'
    loader.load(c.v.model3d, (gltf) => place(c, gltf.scene), (e) => {
      if (e.total) progress.set(c, e.loaded / e.total)
      paintProgress()
    }, (err) => {
      console.warn('car model failed', c.v.id, err?.message ?? err)
      c.state = 'failed'
      loadedCount++
      paintProgress()
      pump()
    })
  }
}

function place(c, model) {
  model.traverse((o) => {
    if (!o.isMesh) return
    const st = Boolean(c.v.studio)
    c.tyreU ??= st && c.v.tyre ? tyreUniforms(c.v.tyre) : null
    c.lampU ??= c.v.lamps ? { value: new THREE.Vector4(...c.v.lamps) } : null
    const fix = SIG?.car === c.v.id ? (x) => (x.name === 'glass' ? fixPaint(x, st) : addSignature(fixPaint(x, st, c.tyreU, c.lampU))) : (x) => (x.name === 'glass' ? fixPaint(x, st) : fixPaint(x, st, c.tyreU, c.lampU))
    o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material)
    o.castShadow = true
    o.receiveShadow = false
  })
  // a model faces +z (a fleet entry can turn it with modelYaw), sits centred on its bay, and is
  // scaled to the car's real length when the fleet entry gives one
  if (c.v.modelYaw) model.rotation.y = c.v.modelYaw
  let box = new THREE.Box3().setFromObject(model)
  if (c.v.length) {
    model.scale.multiplyScalar(c.v.length / Math.max(0.01, box.max.z - box.min.z))
    box = new THREE.Box3().setFromObject(model)
  }
  const mid = box.getCenter(new THREE.Vector3())
  model.position.x -= mid.x
  model.position.z -= mid.z
  model.position.y -= box.min.y
  box.getSize(c.size)
  if (SIG?.car === c.v.id) {
    sigU.uSigC.value.copy(c.g.position)
    sigU.uSigAxis.value.set(Math.sin(c.yaw), 0, Math.cos(c.yaw))
    sigU.uSigHalf.value = c.size.z / 2
    sigU.uSigH.value = c.size.y
  }
  c.model = model
  c.g.add(model)
  c.hit.scale.set(c.size.x / 2.3, c.size.y / 1.6, c.size.z / 4.9)
  c.hit.position.y = c.size.y / 2
  addLights(c)
  if (c.tyreU) placeTyres(c)
  // the reveal: the cover lifts and fades as the car arrives
  c.cloth.material.transparent = true
  for (const o of c.cover.children) if (o !== c.cloth) o.visible = false   // the stand-in wheels: the car's own are there now, and they would float up with the cover
  c.reveal = 0
  renderer.compileAsync(model, camera, scene).catch(() => {}).finally(() => {
    c.state = 'in'
    loadedCount++
    paintProgress()
    pump()
  })
}

/* ------------------------------------------------------------------ the camera */

/* ------------------------------------------------------------------ the interior: a 360 photo round the driver's seat */

// A photo sphere (equirectangular, 2:1) per car, from the dashboard. It is drawn last and over
// everything, centred on the camera, so the scan's empty cabin never shows through.
const panoGeo = new THREE.SphereGeometry(10, 72, 48).scale(-1, 1, 1)
const pano = new THREE.Mesh(panoGeo, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }))
pano.renderOrder = 1000
pano.frustumCulled = false
pano.visible = false
scene.add(pano)
const panoTex = new Map()
const texLoader = new THREE.TextureLoader()
function panoFor(c) {
  const url = c.v.interior360
  if (!url) return null
  if (!panoTex.has(url)) {
    const t = texLoader.load(url, () => (t.userData.ready = true), undefined, () => (t.userData.failed = true))
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    panoTex.set(url, t)
  }
  return panoTex.get(url)
}
const seatOf = (c, out) => out.set(0.37, c.size.y * 0.6, -0.1).applyAxisAngle(camera.up, c.yaw).add(c.g.position)
const seat = new THREE.Vector3()

const N = cars.length
const MAX_S = N + 1                                   // 0 the air, 1 over the lot, 2 … N+1 each car
const view = { side: 'exterior', angle: 'front34', mode: 'scroll', s: 0, sTarget: 0, index: 0, az: 0.55, polar: 1.2, dist: 1, azT: 0.55, polarT: 1.2, distT: 1, detail: null, interior: false, lookAz: 0, lookUp: -0.08, fov: 62 }
const camPos = new THREE.Vector3(0, 70, 40)
const camLook = new THREE.Vector3()
const tmpA = new THREE.Vector3()
const tmpB = new THREE.Vector3()
const wantPos = new THREE.Vector3()
const wantLook = new THREE.Vector3()
const fwd = new THREE.Vector3()
const side = new THREE.Vector3()
const blendPos = new THREE.Vector3()
const blendLook = new THREE.Vector3()
const p2 = new THREE.Vector3()
const l2 = new THREE.Vector3()
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const portrait = () => innerWidth < innerHeight

function aerial(t, pos, look) {
  // down the ramp from the street: from the top of the ramp, looking in, to a look down the aisle
  const e = ease(Math.min(1, Math.max(0, t)))
  const top = [0, rampY(Z_FRONT + RAMP_L * 0.72) + 1.8, Z_FRONT + RAMP_L * 0.72]
  // at the bottom: from the aisle's left, past the first pillar, along the row of cars on the right,
  // so the first car fills the frame and the rest of the row runs back into the garage
  const inside = portrait() ? [-1.2, 1.7, Z0 + 6.2] : [-3.4, 1.4, Z0 + 7.8]
  pos.set(...top.map((v, i) => THREE.MathUtils.lerp(v, inside[i], e)))
  const far = [0, 0.2, Z0 - 2]
  const row = portrait() ? [CX + 0.6, 0.6, bayZ(0) - 0.4] : [CX - 1.4, 0.85, bayZ(1) + 2.5]
  look.set(...far.map((v, i) => THREE.MathUtils.lerp(v, row[i], e)))
}
/** Keep the camera inside the garage once it is down the ramp: under the ceiling, off the walls. */
function inside(pos) {
  pos.x = Math.max(-WALL_X + 0.6, Math.min(WALL_X - 0.6, pos.x))
  pos.z = Math.max(Z_BACK + 0.6, Math.min(Z_FRONT - 0.5, pos.z))
  pos.y = Math.max(0.35, Math.min(CEIL - 0.45, pos.y))
}
/* Framing: the screen the panel (desktop) or the sheet (phone) leaves free, in clip-space units. */
const free = { cx: 0, cy: 0, w: 2, h: 2 }
function measureFree() {
  const W = innerWidth
  const H = innerHeight
  let [l, r, t, b] = [0, W, 0, H]
  const nav = $('header.top')
  if (nav) t = nav.offsetTop + nav.offsetHeight
  const panel = $('#panel')
  if (panel && !panel.hidden && panel.offsetWidth) {
    // offsetLeft/offsetTop ignore the panel's slide-in transform, so the frame does not chase the animation
    if (panel.offsetWidth < W * 0.7) r = Math.min(r, panel.offsetLeft - 12)
    else b = Math.min(b, panel.classList.contains('open') ? Math.max(H * 0.5, panel.offsetTop - 8) : panel.offsetTop - 8)   // an expanded sheet may cover the car
  }
  const nav2 = $('#carnav')
  if (nav2 && !nav2.hidden && nav2.offsetHeight && nav2.offsetTop < H / 2 && nav2.offsetWidth > W * 0.6) t = Math.max(t, nav2.offsetTop + nav2.offsetHeight + 4)
  const bar = $('#viewbar')
  if (bar && !bar.hidden && bar.offsetHeight) {
    // on a phone the bar rides on the sheet by a transform (--sheet-h), which offsetTop leaves out
    const lift = parseFloat(getComputedStyle(document.body).getPropertyValue('--sheet-h')) || 0
    if (bar.offsetTop > H / 2) b = Math.min(b, bar.offsetTop - lift - 8)
    else t = Math.max(t, bar.offsetTop + bar.offsetHeight + 6)
  }
  const css = document.body.style
  css.setProperty('--free-l', `${l}px`)
  css.setProperty('--free-r', `${W - r}px`)
  css.setProperty('--free-t', `${t}px`)
  css.setProperty('--free-b', `${H - b}px`)
  free.w = Math.max(0.4, ((r - l) / W) * 2)
  free.h = Math.max(0.25, ((b - t) / H) * 2)   // low floor: on a 320x568 phone with availability on two lines the gap is ~0.3, and the car fits it rather than touching the controls
  free.cx = ((l + r) / W) - 1
  free.cy = 1 - ((t + b) / H)
}
let freeAt = 0
const pose = { fov: 0 }                                  // a wider lens a car view asked for, 0 for none
const rayO = new THREE.Vector3()
const rayD = new THREE.Vector3()
/** How far the camera can back away from p along dir before a wall, the ceiling, the floor or another car. */
function roomBehind(p, dir, self) {
  let t = 60
  const lim = [[-WALL_X + 0.6, WALL_X - 0.6], [0.35, CEIL - 0.45], [Z_BACK + 0.6, Z_FRONT - 0.5]]
  ;['x', 'y', 'z'].forEach((k, i) => {
    if (dir[k] > 1e-4) t = Math.min(t, (lim[i][1] - p[k]) / dir[k])
    if (dir[k] < -1e-4) t = Math.min(t, (lim[i][0] - p[k]) / dir[k])
  })
  // the next car along the row: stop short of it (a slab test against its box, in its own frame)
  for (const o of cars) {
    if (o === self) continue
    rayO.subVectors(p, o.g.position).applyAxisAngle(camera.up, -o.yaw)
    rayD.copy(dir).applyAxisAngle(camera.up, -o.yaw)
    const half = [o.size.x / 2 + 0.5, o.size.y + 0.3, o.size.z / 2 + 0.5]
    const lo = [-half[0], -1, -half[2]]
    let t0 = 0
    let t1 = t
    ;['x', 'y', 'z'].forEach((k, i) => {
      const hi = i === 1 ? half[1] : half[i]
      if (Math.abs(rayD[k]) < 1e-6) {
        if (rayO[k] < lo[i] || rayO[k] > hi) t1 = -1
        return
      }
      let a = (lo[i] - rayO[k]) / rayD[k]
      let b = (hi - rayO[k]) / rayD[k]
      if (a > b) [a, b] = [b, a]
      t0 = Math.max(t0, a)
      t1 = Math.min(t1, b)
    })
    if (t0 <= t1 && t0 > 0) t = Math.min(t, t0)
  }
  return Math.max(1.5, t)
}
const fitDir = new THREE.Vector3()
const fitR = new THREE.Vector3()
const fitU = new THREE.Vector3()
const fitV = new THREE.Vector3()
const fitBox = [0, 0, 0, 0]
/** The car's box as the camera sees it from distance d along fitDir: [left, right, bottom, top] in clip space. */
function extents(c, d, tanH, tanV) {
  const { x: w, y: h, z: l } = c.size
  const cy = Math.cos(c.yaw)
  const sy = Math.sin(c.yaw)
  fitBox[0] = fitBox[2] = Infinity
  fitBox[1] = fitBox[3] = -Infinity
  for (let i = 0; i < 8; i++) {
    const lx = (i & 1 ? 0.5 : -0.5) * w
    const ly = (i & 2 ? 0.5 : -0.5) * h
    const lz = (i & 4 ? 0.5 : -0.5) * l
    fitV.set(lx * cy + lz * sy, ly, -lx * sy + lz * cy)        // the corner from the car's centre
    const depth = d - fitV.dot(fitDir)
    const x = fitV.dot(fitR) / (depth * tanH)
    const y = fitV.dot(fitU) / (depth * tanV)
    fitBox[0] = Math.min(fitBox[0], x)
    fitBox[1] = Math.max(fitBox[1], x)
    fitBox[2] = Math.min(fitBox[2], y)
    fitBox[3] = Math.max(fitBox[3], y)
  }
  return fitBox
}
/**
 * A car seen from a direction (az round from its nose, polar down from overhead), at the distance that
 * fits the whole car, bumpers and wheels, into the free part of the screen with a margin, and aimed so it
 * sits in the middle of that part. zoom < 1 goes closer than the fit.
 */
function carPose(c, pos, look, az = 0.62, polar = 1.42, zoom = 1) {
  const a = c.yaw + az
  look.copy(c.g.position)
  look.y = c.size.y * 0.5
  fitDir.set(Math.sin(a) * Math.sin(polar), Math.cos(polar), Math.cos(a) * Math.sin(polar))
  fitR.set(fitDir.z, 0, -fitDir.x).normalize()             // the camera's right: forward (-fitDir) × up
  fitU.crossVectors(fitR, fitDir).negate()                 // and its up
  // a car with its own lens (a fleet entry's lens, in degrees, vertical) is shot closer with it, as a
  // listing photographer would: more of the nose, the far end of the car falling away
  const lens = c.v.lens ?? 0
  let tanV = Math.tan(THREE.MathUtils.degToRad(lens || baseFov()) / 2)
  const fill = innerWidth <= 860 ? 0.94 : 0.84                   // a phone: the car is the largest thing on screen
  const fits = (d, tv) => {
    const [x0, x1, y0, y1] = extents(c, d, tv * camera.aspect, tv)
    return x1 - x0 <= free.w * fill && y1 - y0 <= free.h * fill
  }
  let lo = 1.5
  let hi = 40
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2
    if (fits(mid, tanV)) hi = mid
    else lo = mid
  }
  let d = hi * zoom
  // a wall or the ceiling behind the camera: stay inside and take a wider lens instead
  const room = roomBehind(look, fitDir, c)
  pose.fov = lens
  if (d > room) {
    d = room
    if (zoom >= 1 && !fits(d, tanV)) {
      let a = tanV
      let b = Math.tan(THREE.MathUtils.degToRad(84) / 2)
      for (let i = 0; i < 16; i++) {
        const mid = (a + b) / 2
        if (fits(d, mid)) b = mid
        else a = mid
      }
      tanV = b
      pose.fov = THREE.MathUtils.radToDeg(Math.atan(b) * 2)
    }
  }
  const tanH = tanV * camera.aspect
  const [x0, x1, y0, y1] = extents(c, d, tanH, tanV)
  pos.copy(look).addScaledVector(fitDir, d)
  if (SHOT) return
  look.addScaledVector(fitR, ((x0 + x1) / 2 - free.cx) * d * tanH)
  look.addScaledVector(fitU, ((y0 + y1) / 2 - free.cy) * d * tanV)
}
/** A closer look at the front corner, wheel and headlamp, on the side facing the camera's way round. */
function wheelPose(c, pos, look, zoom = 1) {
  const s = Math.sign(Math.sin(view.az)) || 1
  look.set(s * c.size.x * 0.42, c.size.y * 0.36, c.size.z * 0.3).applyAxisAngle(camera.up, c.yaw).add(c.g.position)
  const a = c.yaw + s * 0.85
  const d = 3.7 * zoom * (portrait() ? 1.4 : 1)
  pos.set(look.x + Math.sin(a) * d, look.y + 0.25, look.z + Math.cos(a) * d)
  if (!portrait()) {
    // keep the wheel in the middle of the free part of the screen
    fitDir.subVectors(look, pos).normalize()
    fitR.set(-fitDir.z, 0, fitDir.x).normalize()
    look.addScaledVector(fitR, -free.cx * d * Math.tan(THREE.MathUtils.degToRad(baseFov()) / 2) * camera.aspect)
  }
}
function tourPose(k, pos, look) {
  // the car at index k, seen from the aisle, front three-quarter
  const lo = Math.max(0, Math.min(N - 1, Math.floor(k)))
  const hi = Math.min(N - 1, lo + 1)
  const f = ease(Math.max(0, Math.min(1, k - lo)))
  carPose(cars[lo], pos, look)
  if (hi !== lo && f > 0) {
    carPose(cars[hi], p2, l2)
    pos.lerp(p2, f)
    look.lerp(l2, f)
    pos.y += Math.sin(f * Math.PI) * 0.6               // rise a little between cars
  }
}
function desired(pos, look) {
  if (view.mode === 'car') {
    const c = cars[view.index]
    if (view.angle === '360') {
      // in the driver's seat, looking where you drag
      seatOf(c, pos)
      const a = c.yaw + view.lookAz
      look.set(pos.x + Math.sin(a) * Math.cos(view.lookUp), pos.y + Math.sin(view.lookUp), pos.z + Math.cos(a) * Math.cos(view.lookUp))
      return
    }
    if (view.interior) {
      // up to the open passenger door (left-hand drive: the passenger sits on the car's right, -x),
      // at eye height, looking across the cabin, while the cabin photo comes up over the scene
      const xs = view.angle === 'driver' ? 1 : -1
      const zs = view.angle === 'rear' ? -0.55 : view.angle === 'cargo' ? -1 : 0
      if (view.angle === 'cargo') {
        pos.set(0, c.size.y * 0.85, -c.size.z * 0.5 - 1.4).applyAxisAngle(camera.up, c.yaw).add(c.g.position)
        look.set(0, c.size.y * 0.45, -c.size.z * 0.2).applyAxisAngle(camera.up, c.yaw).add(c.g.position)
        return
      }
      pos.set(xs * (c.size.x * 0.5 + 1.1), c.size.y * 0.8, zs * 0.5 + 0.1).applyAxisAngle(camera.up, c.yaw).add(c.g.position)
      look.set(-xs * 0.2, c.size.y * 0.55, zs * 0.5 + 0.35).applyAxisAngle(camera.up, c.yaw).add(c.g.position)
      return
    }
    if (view.detail) wheelPose(c, pos, look, view.dist)
    else carPose(c, pos, look, view.az, view.polar, view.dist)
    return inside(pos)
  }
  const s = view.s
  if (s <= 1) return aerial(s, pos, look)
  if (s < 2) {
    aerial(1, pos, look)
    tourPose(0, blendPos, blendLook)
    const f = ease(s - 1)
    pos.lerp(blendPos, f)
    look.lerp(blendLook, f)
    return inside(pos)
  }
  tourPose(s - 2, pos, look)
  inside(pos)
}
function focusCar() {
  if (view.mode === 'car') return cars[view.index]
  return view.s >= 1.55 ? cars[Math.max(0, Math.min(N - 1, Math.round(view.s - 2)))] : null
}

/* ------------------------------------------------------------------ input */

// The named angles. Outside: az round from the nose, polar down from overhead, zoom on the fitted
// distance. Inside: the company's approved cabin photos for that car, and its 360 photo if it has one.
const EXTERIOR = { front34: [0.62, 1.47, 1], profile: [Math.PI / 2, 1.52, 1], rear34: [-(Math.PI - 0.62), 1.47, 1], detail: [1.05, 1.38, 1] }
const OLD_NAMES = { three: 'front34', side: 'profile', rear: 'rear34', front: 'front34' }
const SHOTS = company.shots ?? []
const label = (v) => SHOTS.find((s) => s.view === v)?.label ?? v
const cabinShots = (c) => {
  const media = (c.v.media ?? []).filter((m) => m.kind === 'interior')
  const order = (m) => SHOTS.findIndex((s) => s.view === m.view)
  return [...media.sort((x, y) => order(x) - order(y)), ...(c.v.interior360 ? [{ view: '360', kind: 'interior' }] : [])]
}
const anglesFor = (c, side) => (side === 'interior' ? cabinShots(c).map((m) => m.view) : Object.keys(EXTERIOR))
let lastExterior = 'front34'
function paintAngles() {
  const c = cars[view.index]
  const box = $('#angles')
  const names = anglesFor(c, view.side)
  // one chooser that names the view on screen
  box.innerHTML = names.map((n) => `<option value="${n}"${n === view.angle ? ' selected' : ''}>${n === '360' ? '360°' : label(n)}</option>`).join('')
  $('#angle-pick').hidden = !names.length
  document.querySelectorAll('[data-side]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.side === view.side)))
}
function setView(name) {
  name = OLD_NAMES[name] ?? name
  const c = cars[view.index]
  if (name === 'interior') name = cabinShots(c)[0]?.view ?? 'none'
  const outside = name in EXTERIOR
  view.side = outside ? 'exterior' : 'interior'
  view.angle = name
  view.detail = name === 'detail' ? 'detail' : null
  view.interior = !outside
  if (outside) {
    lastExterior = name
    // a car with its own listing shot (a fleet entry's shot: [az, polar]) takes it for the front three-quarter
    const v = name === 'front34' && c?.v.shot ? [...c.v.shot, 1] : EXTERIOR[name]
    // turn the short way round
    let a = v[0]
    while (a - view.azT > Math.PI) a -= Math.PI * 2
    while (view.azT - a > Math.PI) a += Math.PI * 2
    ;[view.azT, view.polarT, view.distT] = [a, v[1], v[2]]
  } else if (name === '360') {
    view.lookAz = 0
    view.lookUp = -0.08
    panoFor(c)
    note('Inside the car: drag to look around, scroll or pinch to zoom.')
  }
  measureFree()
  UI.cabin(c.v, outside || name === '360' ? null : name)
  paintAngles()
}
let noteTimer = 0
function note(text) {
  let n = $('#view-note')
  if (!n) {
    n = document.createElement('p')
    n.id = 'view-note'
    n.className = 'view-note'
    n.setAttribute('role', 'status')
    document.body.append(n)
  }
  n.textContent = text
  n.hidden = false
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => (n.hidden = true), 4200)
}
function enterCar(i, viewName = view.side === 'interior' ? 'interior' : lastExterior) {
  tag.hidden = true
  hovered = null
  view.mode = 'car'
  view.index = (i + N) % N
  const c = cars[view.index]
  // start the orbit from wherever the camera is now, so the move into the car view is one continuous turn
  const rel = tmpA.subVectors(camPos, c.g.position)
  view.az = Math.atan2(rel.x, rel.z) - c.yaw
  view.azT = view.az
  document.body.classList.add('car-mode')
  UI.showCar(c.v)
  setView(viewName)
  $('#count').textContent = `${view.index + 1} of ${N}`
  pump()
}
function leaveCar(toS = 1) {
  view.mode = 'scroll'
  view.interior = false
  view.detail = null
  view.side = 'exterior'
  view.sTarget = toS
  view.s = Math.max(view.s, 1)
  document.body.classList.remove('car-mode')
  UI.cabin(null)
}
function selectById(id, { quiet } = {}) {
  const i = cars.findIndex((c) => c.v.id === id)
  if (i < 0) return
  if (quiet && view.mode !== 'car') {
    view.sTarget = 2 + i
    return
  }
  // chosen from the fleet: the car's photo holds its place (ui.mjs hold) while the camera goes straight to the
  // photo's angle behind it, with no flight through the garage; the photo lets go once that frame is drawn
  const c = cars[i]
  UI.hold(c.v)
  enterCar(i, 'front34')
  cutToView()
  if (c.state === 'in') UI.placeHold(screenBox(c))
  // "See it in 3D" closed the dialog it was in: focus goes to the car it opened, not to <body>. A quiet
  // choice (the car changed in Reserve), or one that lands while a dialog is open, leaves the focus there.
  if (!quiet && !document.querySelector('dialog[open]')) $('#p-model').focus({ preventScroll: true })
}
/** The camera at the chosen view at once, lens included (the hand-off's frame). */
let cut = false
let held = { frames: 0, at: 0, placed: false }
function cutToView() {
  // the car's controls take their place now, unseen until the photo lets go (frame), so the frame drawn behind
  // the photo is the one that stays: measured without them, the car would re-frame upwards when they appear
  viewbar.hidden = carnav.hidden = false
  viewbar.classList.add('held')
  viewbar.classList.remove('no-car')
  carnav.classList.add('held')
  measureFree()
  view.az = view.azT
  view.polar = view.polarT
  view.dist = view.distT
  desired(wantPos, wantLook)
  camPos.copy(wantPos)
  camLook.copy(wantLook)
  camera.position.copy(camPos)
  camera.lookAt(camLook)
  camera.fov = view.mode === 'car' && pose.fov && !view.interior && !view.detail ? pose.fov : baseFov()
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  cut = true
  held = { frames: 0, at: performance.now(), placed: cars[view.index].state === 'in' }
}
/** Where a car's body is drawn on screen, [left, top, right, bottom] in px, from its mesh. */
function screenBox(c) {
  camera.updateMatrixWorld()
  c.model.updateMatrixWorld(true)
  const v = new THREE.Vector3()
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  c.model.traverse((o) => {
    if (!o.isMesh) return
    const a = o.geometry.attributes.position
    for (let k = 0; k < a.count; k += 7) {
      v.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld).project(camera)
      const x = (v.x + 1) / 2 * innerWidth
      const y = (1 - v.y) / 2 * innerHeight
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y)
    }
  })
  return b
}
/** Each frame while the photo holds: once the car is in and drawn, line the photo up on it, then let it go. */
function handoff() {
  const c = view.mode === 'car' ? cars[view.index] : null
  if (!c || !UI.holding(c.v.id)) return
  if (c.state === 'failed') return UI.holdFailed()
  if (c.state !== 'in') return
  if (!held.placed) {
    // the model arrived after the photo went up: slide the photo onto it (ui CSS), then let go
    UI.placeHold(screenBox(c))
    held = { frames: 0, at: performance.now() + (reduceMotion.matches ? 0 : 320), placed: true }
  }
  if (++held.frames >= 2 && performance.now() >= held.at && UI.holdReady()) UI.release()
}

let snapTimer = 0
function nudge(ds) {
  if (view.mode === 'car') return
  view.sTarget = Math.max(0, Math.min(MAX_S, view.sTarget + ds))
  clearTimeout(snapTimer)
  snapTimer = setTimeout(() => {
    if (view.sTarget >= 0.92) view.sTarget = Math.max(1, Math.round(view.sTarget))
  }, 160)
}
const inCabin = () => view.mode === 'car' && view.angle === '360' && Boolean(cars[view.index].v.interior360)
// orbiting or zooming by hand leaves a named angle: back outside, off the wheel close-up
function freeOrbit() {
  if (view.side === 'interior') setView(lastExterior)
  if (view.angle) {
    view.angle = null
    view.detail = null
    paintAngles()
  }
}
const dialogOpen = () => Boolean(document.querySelector('dialog[open]'))
addEventListener('wheel', (e) => {
  if (dialogOpen() || e.target.closest('.panel')) return
  e.preventDefault()
  const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
  if (view.mode === 'car') {
    if (inCabin()) view.fov = Math.max(30, Math.min(80, view.fov * (1 + d * 0.001)))
    else {
      if (view.side === 'interior') return
      view.distT = Math.max(0.4, Math.min(2.2, view.distT * (1 + d * 0.0012)))
    }
    return
  }
  // above the lot a notch moves a third of the way down; along the cars, one notch is one car
  nudge(view.sTarget < 1 ? d * 0.0016 : Math.sign(d) * Math.min(1, Math.abs(d) / 90) * 0.75)
}, { passive: false })

addEventListener('keydown', (e) => {
  if (dialogOpen() || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
  const next = ['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)
  const prev = ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)
  if (view.mode === 'car') {
    if (e.key === 'Escape') leaveCar(2 + view.index)
    else if (e.key === 'ArrowRight') enterCar(view.index + 1)
    else if (e.key === 'ArrowLeft') enterCar(view.index - 1)
    return
  }
  if (next) { e.preventDefault(); nudge(view.sTarget < 1 ? 1 - view.sTarget : 1) }
  if (prev) { e.preventDefault(); nudge(-1) }
  if (e.key === 'Enter' && focusCar()) enterCar(focusCar().i)
})

// pointer: drag to orbit a car, swipe to move along the lot, tap to choose a car, pinch to zoom
const pointers = new Map()
let drag = null
const canvas = renderer.domElement
const ray = new THREE.Raycaster()
const ndc = new THREE.Vector2()
function pick(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1)
  ray.setFromCamera(ndc, camera)
  const hit = ray.intersectObjects(cars.map((c) => c.hit), false)[0]
  return hit ? cars[hit.object.userData.index] : null
}
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  canvas.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), pinch: pointers.size === 2 ? pinchDist() : 0 }
})
function pinchDist() {
  const [a, b] = [...pointers.values()]
  return Math.hypot(a.x - b.x, a.y - b.y)
}
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return hover(e)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2 && view.mode === 'car') {
    const d = pinchDist()
    if (drag.pinch && inCabin()) view.fov = Math.max(30, Math.min(80, view.fov * (drag.pinch / d)))
    else if (drag.pinch) view.distT = Math.max(0.4, Math.min(2.2, view.distT * (drag.pinch / d)))
    drag.pinch = d
    return
  }
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  drag.x = e.clientX
  drag.y = e.clientY
  if (inCabin()) {
    const f = view.fov / 62
    view.lookAz += dx * 0.005 * f
    view.lookUp = Math.max(-1.2, Math.min(1.2, view.lookUp + dy * 0.005 * f))
  } else if (view.mode === 'car') {
    freeOrbit()
    view.azT -= dx * 0.008
    view.polarT = Math.max(0.42, Math.min(1.45, view.polarT - dy * 0.006))
  } else if (e.pointerType !== 'mouse') {
    nudge(view.sTarget < 1 ? -dy * 0.005 : (-dy - dx) * 0.012)
  }
})
const endDrag = (e) => {
  pointers.delete(e.pointerId)
  if (!drag || pointers.size) return
  const moved = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0)
  const quick = performance.now() - drag.t < 450
  drag = null
  if (moved < 8 && quick) {
    const c = pick(e.clientX, e.clientY)
    if (c) enterCar(c.i)
  } else if (view.mode !== 'car' && e.pointerType !== 'mouse' && view.sTarget >= 1) {
    view.sTarget = Math.max(1, Math.min(MAX_S, Math.round(view.sTarget)))
  }
}
canvas.addEventListener('pointerup', endDrag)
canvas.addEventListener('pointercancel', endDrag)

const tag = $('#hover-tag')
let hovered = null
function hover(e) {
  if (e.pointerType !== 'mouse') return
  const c = pick(e.clientX, e.clientY)
  hovered = c
  canvas.style.cursor = c ? 'pointer' : view.mode === 'car' ? 'grab' : ''
  if (!c || (view.mode === 'car' && c.i === view.index)) return (tag.hidden = true)
  tag.hidden = false
  tag.innerHTML = `<b>${c.v.make} ${c.v.model}</b><span>${UI.money(c.v.daily)}</span> / day${c.v.model3d ? '' : ' · 3D model pending'}`
}
function placeTag() {
  if (!hovered || tag.hidden) return
  tmpA.copy(hovered.g.position)
  tmpA.y = hovered.size.y + 0.4
  tmpA.project(camera)
  tag.style.left = `${(tmpA.x * 0.5 + 0.5) * innerWidth}px`
  tag.style.top = `${(-tmpA.y * 0.5 + 0.5) * innerHeight}px`
}

// Exterior / Interior and the angles: buttons, and the arrow keys move along a group
function pickAngle(name) {
  const c = focusCar() ?? cars[0]
  if (view.mode !== 'car') enterCar(c.i, name)
  else setView(name)
}
// View options closes when the visitor clicks or tabs away from it
const vopts = $('#vopts')
// on phones (860 px and under) the outside/inside buttons and the angle fold into the one
// Views menu, beside the 3D disclosure; the same elements move, so their state and handlers stay
const compact = matchMedia('(max-width: 860px)')
function foldViews() {
  const sides = $('.views.sides')
  const pick = $('#angle-pick')
  if (compact.matches) $('.vopts-menu').prepend(sides, pick)
  else viewbar.insertBefore(sides, vopts), viewbar.insertBefore(pick, vopts)
}
compact.addEventListener('change', foldViews)
foldViews()
// once a view is chosen from the folded menu, it closes so the car shows
const closeFolded = () => {
  if (!compact.matches || !vopts.open) return
  vopts.open = false
  vopts.querySelector('summary').focus({ preventScroll: true })
}
document.querySelectorAll('[data-side]').forEach((b) => (b.onclick = (e) => {
  pickAngle(b.dataset.side === 'interior' ? 'interior' : lastExterior)
  if (e.detail) closeFolded()   // a tap or click; the arrow keys move along the buttons and keep it open
}))
$('#angles').addEventListener('change', (e) => { pickAngle(e.target.value); closeFolded() })
addEventListener('pointerdown', (e) => { if (vopts.open && !vopts.contains(e.target)) vopts.open = false })
vopts.addEventListener('focusout', (e) => { if (e.relatedTarget && !vopts.contains(e.relatedTarget)) vopts.open = false })
vopts.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !vopts.open) return
  e.stopPropagation()
  vopts.open = false
  vopts.querySelector('summary').focus()
})
viewbar.addEventListener('keydown', (e) => {
  const group = e.target.closest('.views')
  if (!group || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  e.stopPropagation()
  const bs = [...group.querySelectorAll('button')]
  const i = bs.indexOf(e.target)
  const j = e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length
  bs[j].click()
  // the buttons are drawn again for the new angle: put the focus back on the one chosen
  ;(group.querySelectorAll('button')[j] ?? bs[j]).focus()
})
// back to the fleet list, open on the car just seen (the garage stays behind it; the opening doesn't come back)
$('#btn-fleet').onclick = () => {
  const id = cars[view.index]?.v.id
  UI.unhold()
  leaveCar(1)
  UI.fleetList(id)
}
$('#prev').onclick = () => (view.mode === 'car' ? enterCar(view.index - 1) : nudge(-1))
$('#next').onclick = () => (view.mode === 'car' ? enterCar(view.index + 1) : nudge(1))
$('#zoom-in').onclick = () => (view.distT = Math.max(0.4, view.distT * 0.8))
$('#zoom-out').onclick = () => (view.distT = Math.min(2.2, view.distT * 1.25))

/* ------------------------------------------------------------------ day and dusk */

// Lights on: every tube lit, a lamp over each bay. After hours: the aisle dark, the cars in pools of
// light with their own lights on, the name on the back wall glowing.
const ON = { hemi: [0xdfe8ef, 0x2a2e2e, 0.55], env: 0.9, bg: 0x0b0d0e, fog: [0x0b0d0e, 40, 110], exp: 1.0, bay: 70, aisle: 32, tubes: 3.3, cars: false }
const AFTER = { hemi: [0x40506a, 0x101214, 0.14], env: 0.32, bg: 0x050607, fog: [0x050607, 26, 80], exp: 1.12, bay: 48, aisle: 4, tubes: 1.1, cars: true }
let night = params.get('night') === '1'
function lighting() {
  const L = night ? AFTER : ON
  hemi.color.set(L.hemi[0])
  hemi.groundColor.set(L.hemi[1])
  hemi.intensity = L.hemi[2]
  scene.environmentIntensity = L.env
  scene.background = new THREE.Color(L.bg)
  scene.fog = new THREE.Fog(...L.fog)
  renderer.toneMappingExposure = L.exp
  for (const l of bayLamps) l.intensity = L.bay
  for (const l of aisleLamps) l.intensity = L.aisle
  tubeMat.color.setScalar(L.tubes)
  ceilMat.emissiveIntensity = night ? 0.25 : 1
  for (const c of cars) c.lights.visible = L.cars && c.state !== 'pending'
  const b = $('#btn-light')
  b.textContent = night ? 'Lights on' : 'After hours'
  b.setAttribute('aria-pressed', String(night))
}
$('#btn-light').onclick = () => {
  night = !night
  lighting()
}
lighting()

/* ------------------------------------------------------------------ the studio */

// A car marked studio: true gets a product shot when it is chosen. A curved backdrop, light behind
// the roof and darker towards the floor, comes up behind it on the far side from the camera. The
// pillars inside it step aside, and the paint reflects broad soft boxes instead of the garage tubes.
// The bay floor and its number stay. It fades out again when the visitor leaves the car or goes
// inside; with reduced motion it cuts.
const STAGE_R = 6
const STAGE_ARC = Math.PI * 1.3
const stageTex = canvasTex(512, 256, (g, w, h) => {
  const v = g.createLinearGradient(0, 0, 0, h)          // top of the backdrop (the ceiling) to the floor
  v.addColorStop(0, '#7d7c79')
  v.addColorStop(0.22, '#b4b2ad')                       // behind the roof
  v.addColorStop(0.5, '#a4a29d')
  v.addColorStop(0.78, '#5f5f5d')
  v.addColorStop(1, '#2a2c2d')                          // into the floor
  g.fillStyle = v
  g.fillRect(0, 0, w, h)
  const u = g.createLinearGradient(0, 0, w, 0)          // darker towards the ends of the arc
  u.addColorStop(0, 'rgba(12,13,14,.85)')
  u.addColorStop(0.25, 'rgba(12,13,14,0)')
  u.addColorStop(0.75, 'rgba(12,13,14,0)')
  u.addColorStop(1, 'rgba(12,13,14,.85)')
  g.fillStyle = u
  g.fillRect(0, 0, w, h)
})
const stageMat = new THREE.MeshBasicMaterial({ map: stageTex, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false })
const backdrop = new THREE.Mesh(new THREE.CylinderGeometry(STAGE_R, STAGE_R, CEIL, 120, 1, true, 0, STAGE_ARC), stageMat)
backdrop.visible = false
backdrop.renderOrder = 1
scene.add(backdrop)
// and a soft ceiling under the beams, a light box over the car, so no beam or tube crosses the shot
const capTex = canvasTex(256, 256, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
  r.addColorStop(0, '#b9b7b2')
  r.addColorStop(0.18, '#8d8b87')
  r.addColorStop(0.55, '#3a3b3c')
  r.addColorStop(1, '#1e1f20')
  g.fillStyle = r
  g.fillRect(0, 0, w, h)
})
const capMat = new THREE.MeshBasicMaterial({ map: capTex, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false, fog: false })
const cap = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), capMat)
cap.rotation.x = Math.PI / 2
cap.visible = false
cap.renderOrder = 1
scene.add(cap)
// the studio's reflections: long soft boxes along the walls at the shoulder line, so the light runs along the
// crease and the flat doors below reflect the dark room and read black, and one overhead
const studioEnv = (() => {
  const s = new THREE.Scene()
  s.add(new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), new THREE.MeshBasicMaterial({ color: 0x1c1d1e, side: THREE.BackSide })))
  const box = (w, h, x, y, z, ry, k, rx = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.02), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, 0)
    s.add(m)
  }
  for (const [x, z, ry] of [[0, -11.9, 0], [0, 11.9, 0], [-11.9, 0, Math.PI / 2], [11.9, 0, Math.PI / 2]]) box(16, 1.2, x, 2.1, z, ry, 5)
  // overhead: long narrow fixtures in rows, not one broad box, so the hood and the roof edge carry thin
  // continuous lines of light as under a garage's tubes, and the panels between them stay black
  for (const z of [-3.2, -1.6, 0, 1.6, 3.2]) box(18, 0.32, 0, 5.9, z, 0, 7, Math.PI / 2)
  return pmrem.fromScene(s, 0.04).texture
})()
let stageK = 0
let stageCar = null
// a tight shadow where each tyre meets the floor, found from the model's lowest points, one per corner
const contactTex = canvasTex(128, 128, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
  r.addColorStop(0, 'rgba(0,0,0,1)')
  r.addColorStop(0.35, 'rgba(0,0,0,0.8)')
  r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r
  g.fillRect(0, 0, w, h)
})
const contactMat = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0 })
function addContacts(c) {
  const inv = new THREE.Matrix4().copy(c.g.matrixWorld).invert()
  const v = new THREE.Vector3()
  const sum = [0, 1, 2, 3].map(() => ({ x: 0, z: 0, n: 0 }))
  c.g.updateMatrixWorld(true)
  c.g.traverse((o) => {
    if (!o.isMesh || o.material.name === 'glass' || o.geometry.attributes.position.count < 10000) return
    const a = o.geometry.attributes.position
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv)
      if (v.y > 0.05) continue
      const q = sum[(v.x > 0 ? 1 : 0) + (v.z > 0 ? 2 : 0)]
      q.x += v.x
      q.z += v.z
      q.n++
    }
  })
  c.contacts = sum.filter((q) => q.n > 20).map((q) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.15), contactMat)
    m.rotation.x = -Math.PI / 2
    m.position.set(q.x / q.n, 0.014, q.z / q.n)
    m.renderOrder = 2
    c.g.add(m)
    return m
  })
}
function stageFrame(dt) {
  const c = view.mode === 'car' && !view.interior ? cars[view.index] : null
  const want = c?.v.studio && c.state === 'in' && camPos.distanceTo(wantPos) < 2.5 ? 1 : 0
  if (want && stageCar !== c) {
    stageCar = c
    if (!c.contacts) addContacts(c)
  }
  stageK = reduceMotion.matches || UI.holding() ? want : stageK + (want - stageK) * Math.min(1, dt * 2.2)
  if (stageK < 0.005 && !want) stageK = 0
  backdrop.visible = false                              // the car stays in the garage (2026-12-08): its light, not a backdrop
  stageMat.opacity = capMat.opacity = stageK
  stageMat.depthWrite = stageK > 0.98
  cap.visible = false
  contactMat.opacity = stageK
  scene.environment = stageK > 0.5 ? studioEnv : garageEnv
  if (!backdrop.visible) return   // (kept for a company that wants the product-shot backdrop back)
  backdrop.position.set(stageCar.g.position.x, CEIL / 2, stageCar.g.position.z)
  cap.position.set(stageCar.g.position.x, CEIL - 0.44, stageCar.g.position.z)
  // the open side of the arc faces the camera
  const away = Math.atan2(stageCar.g.position.x - camPos.x, stageCar.g.position.z - camPos.z)
  backdrop.rotation.y = away - STAGE_ARC / 2
}
const stageHides = () => false        // the garage's pillars stay; the ones between the camera and the car still step aside

/* ------------------------------------------------------------------ the signature's timing */

// Rests as a still highlight; sweeps once, nose to tail, each time the car is chosen or the camera
// arrives at it along the aisle. No sweep with reduced motion or on a slower device.
let sigArmed = false
let sigT = -1
const SWEEP_S = 1.5
function signature(dt) {
  if (!SIG) return
  const car = cars.find((c) => c.v.id === SIG.car)
  // Armed when the car comes into focus (chosen, or reached along the aisle); it plays once the camera
  // has settled on its outside, so the sweep is seen rather than spent in flight. Changing angle, or
  // looking inside and back, doesn't replay it; leaving the car and coming back does.
  const focused = car?.state === 'in' && focusCar() === car && camPos.distanceTo(car.g.position) < 16
  if (!focused) sigArmed = true
  else if (sigArmed && view.side !== 'interior' && camPos.distanceTo(wantPos) < 0.5) {
    sigArmed = false
    if (!reduceMotion.matches && !lowTier) sigT = 0
  }
  sigU.uSigRest.value = night ? 0.2 : 0.3
  if (sigT >= 0) {
    sigT += dt
    const f = Math.min(1, sigT / SWEEP_S)
    sigU.uSigSweep.value = THREE.MathUtils.lerp(1.6, -1.6, ease(f))
    sigU.uSigOn.value = Math.sin(Math.PI * Math.min(1, f * 1.15))   // in and out, so it never pops
    if (f >= 1) {
      sigT = -1
      sigU.uSigOn.value = 0
    }
  }
}
window.__sig = { get on() { return Boolean(SIG) }, get sweeping() { return sigT >= 0 }, uniforms: sigU }

/* ------------------------------------------------------------------ the loop */

const timer = new THREE.Timer()
const hero = $('#hero')
const heroPhoto = $('#hero-photo:not([hidden])')
let shown = null
let first = true
function frame() {
  timer.update()
  if (performance.now() - freeAt > 300) {
    measureFree()
    freeAt = performance.now()
  }
  const dt = Math.min(0.05, timer.getDelta())
  // with reduced motion the camera cuts to each new view instead of flying there
  const k = reduceMotion.matches ? 1 : 1 - Math.exp(-dt * (view.mode === 'car' ? 4.5 : 3.2))
  view.s += (view.sTarget - view.s) * k
  view.az += (view.azT - view.az) * k * 1.3
  view.polar += (view.polarT - view.polar) * k * 1.3
  view.dist += (view.distT - view.dist) * k * 1.3
  desired(wantPos, wantLook)
  if (first || cut) {
    camPos.copy(wantPos)
    camLook.copy(wantLook)
    first = false
  }
  camPos.lerp(wantPos, k)
  camLook.lerp(wantLook, k)
  camera.position.copy(camPos)
  camera.lookAt(camLook)
  // the cabin photo fades in over the last stretch into the seat, and out again on the way back
  const cabin = view.mode === 'car' ? cars[view.index] : null
  const tex = cabin && view.angle === '360' ? panoFor(cabin) : null
  let o = 0
  if (tex?.userData.ready) {
    const d = camPos.distanceTo(seatOf(cabin, seat))
    o = Math.max(0, Math.min(1, 1 - (d - 0.05) / 0.9))
    if (pano.material.map !== tex) {
      pano.material.map = tex
      pano.material.needsUpdate = true
    }
    pano.rotation.y = cabin.yaw + Math.PI / 2          // the middle of the photo is straight ahead
  }
  pano.visible = o > 0.001
  pano.material.opacity = o
  pano.position.copy(camPos)
  const wide = view.mode === 'car' ? 0 : view.s <= 1 ? 8 : Math.max(0, 8 * (2 - view.s))
  const fov = o > 0.5 ? view.fov : view.mode === 'car' && pose.fov && !view.interior && !view.detail ? pose.fov : baseFov() + wide
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * (cut ? 1 : k)
    camera.updateProjectionMatrix()
  }
  cut = false
  // pillars between the camera and what it looks at fade out of the way
  for (const p of pillars) {
    const dx = camLook.x - camPos.x
    const dz = camLook.z - camPos.z
    const t = Math.max(0, Math.min(1, ((p.x - camPos.x) * dx + (p.z - camPos.z) * dz) / (dx * dx + dz * dz || 1)))
    const d = Math.hypot(camPos.x + dx * t - p.x, camPos.z + dz * t - p.z)
    const ghost = (d < PILLAR * 0.5 + 0.55 && camPos.distanceTo(camLook) < 20) || stageHides(p)
    if (ghost !== p.ghost) {
      p.ghost = ghost
      for (const m of p.meshes) {
        m.material = (ghost ? ghostMats : pillarMats)[m.userData.part]
        m.castShadow = !ghost
      }
    }
  }

  // a car the camera has backed into, on the far side of the aisle, steps out of the way
  for (const c of cars) {
    tmpA.subVectors(camPos, c.g.position).applyAxisAngle(camera.up, -c.yaw)
    const inCar = view.mode === 'car' && c.i !== view.index && Math.abs(tmpA.x) < c.size.x / 2 + 0.4 && Math.abs(tmpA.z) < c.size.z / 2 + 0.4 && tmpA.y < c.size.y + 0.3
    c.g.visible = !inCar
  }
  for (const c of cars) {
    if (c.reveal == null) continue
    c.reveal = Math.min(1, c.reveal + dt / 0.9)
    const e = ease(c.reveal)
    c.cover.position.y = e * 1.6
    c.cloth.material.opacity = 1 - e
    c.cover.scale.setScalar(1 + e * 0.06)
    if (c.reveal >= 1) {
      c.cover.visible = false
      c.reveal = null
    }
    c.lights.visible = night && c.state !== 'pending'
  }

  signature(dt)
  stageFrame(dt)
  // straight into a car (from the fleet list): the opening goes at once rather than fading under the controls
  hero.classList.toggle('gone', view.mode === 'car' || view.s > 0.12)
  hero.classList.toggle('cut', view.mode === 'car')
  if (heroPhoto) heroPhoto.style.opacity = view.mode === 'car' ? 0 : Math.max(0, 1 - view.s / 0.45).toFixed(3)
  // and the car's controls wait until nothing of it is left on screen, and come with the 3D car's first frame
  const heroUp = +getComputedStyle(hero).opacity > 0 || (heroPhoto && +getComputedStyle(heroPhoto).opacity > 0)
  handoff()
  const photoOnly = view.mode === 'car' && UI.holding(cars[view.index].v.id) && cars[view.index].state === 'failed'
  const f = focusCar()
  if (f !== shown) {
    shown = f
    UI.showCar(f?.v ?? null)
    if (f) $('#count').textContent = `${f.i + 1} of ${N}`
  }
  // while the photo holds, the controls keep their place (so the frame does not move when they come) but stay unseen
  viewbar.hidden = Boolean(SHOT) || heroUp || (view.mode !== 'car' && view.s < 0.9)
  viewbar.classList.toggle('no-car', !f)
  viewbar.classList.toggle('held', UI.holding())
  carnav.hidden = viewbar.hidden || !f
  carnav.classList.toggle('held', UI.holding() && !photoOnly)
  placeTag()
  renderer.render(scene, camera)
  if (SHOT && toLoad.every((c) => c.state === 'in' || c.state === 'failed') && view.mode === 'car' && Math.abs(view.az - view.azT) < 0.002) window.__shot = true
  requestAnimationFrame(frame)
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.fov = baseFov()
  camera.updateProjectionMatrix()
  measureFree()
  renderer.setSize(innerWidth, innerHeight)
})

if (SHOT) {
  const i = cars.findIndex((c) => c.v.id === SHOT)
  view.s = view.sTarget = 2 + Math.max(0, i)
  frame()
  enterCar(Math.max(0, i), params.get('view') ?? 'three')
  view.az = view.azT
  first = true
} else {
  frame()
}
pump()
// a link like ?car=ferrari-812 opens that car
if (params.get('car')) selectById(params.get('car'))
// for capture scripts (posters, turntable clips): snap() puts the camera on its target at the next frame
window.__rental = { view, cars, enterCar, leaveCar, setView, nudge, snap: () => (first = true), camera, get night() { return night }, renderer }
