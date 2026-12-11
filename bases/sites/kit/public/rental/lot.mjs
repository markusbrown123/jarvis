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
UI.S.onSelect = (id, o = {}) => {
  const i = cars.findIndex((c) => c.v.id === id)
  if (i < 0) return
  if (o.quiet || o.cut || UI.holding()) return selectById(id, o)
  walkTo(i)
}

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

/* ------------------------------------------------------------------ the deck */

// The top deck of a parking structure in Brickell at blue hour, open to the sky: one row of marked bays,
// the cars nose out to the drive aisle with two empty bays between neighbours, so each car stands alone
// in its own light and the camera can walk round it. A low parapet behind the row, the skyline beyond.
// The layout is the contract with the prerendered plates (kit/rental/lot-layout.json): change it there too.
// A covered ground-floor garage in Brickell after dark (Markus, 2026-12-10). One drive aisle runs left to
// right (x). A row of bays on each side, the cars backed in so each faces the car across the aisle: the far
// row (z < 0) noses to +z, the near row (z > 0) noses to -z, two empty bays between neighbours. Dark
// concrete, a low ceiling with beams and rows of linear fittings, columns at the bays' heads where they frame
// the rows without crossing a car, and the room falling dark between the pools of light on the cars.
const BAY_W = 2.75                                     // a bay's width, line to line
const BAY_D = 5.5                                      // and its depth, wheel stop to the aisle
const AISLE = 7.2                                      // the drive aisle, bay mouth to bay mouth
const BAYS = 11                                        // per row: bays 0 … 10, left to right as the opening camera sees them
const bayX = (b) => (b - (BAYS - 1) / 2) * BAY_W
const CAR_BAYS = [2, 5, 8]                             // two empty bays between neighbours, two at each end
const MOUTH = AISLE / 2                                // |z| of the bays' open end
const HEAD = MOUTH + BAY_D                             // |z| of the wheel stops' line
const ROW_Z = MOUTH + BAY_D / 2                        // |z| of a car's centre
const CEIL = 4.2                                       // the slab's underside
const BEAM = 0.42                                      // the beams' depth below it
const FIT_Y = CEIL - BEAM - 0.08                       // the linear fittings hang just below the beams
const WALL_Z = HEAD + 1.1                              // the wall behind the far row
const REAR_Z = HEAD + 15                               // behind the near row: a wide drive lane (room for the opening camera), then a wall
const END_X = 26
const ROOM = { x: [-END_X + 0.8, END_X - 0.8], y: [0.35, CEIL - 0.45], z: [-WALL_Z + 0.5, REAR_Z - 0.6] }
const lot = new THREE.Group()
scene.add(lot)

const concreteTex = canvasTex(512, 512, (g, w, h) => {
  speckle(g, w, h, '#4a4d4f', 26000, 0.14, 1.4)
  for (let i = 0; i < 40; i++) {                      // weathering
    g.fillStyle = `rgba(0,0,0,${0.03 + rand() * 0.05})`
    g.fillRect(rand() * w, rand() * h, 30 + rand() * 120, 6 + rand() * 50)
  }
}, { repeat: [1, 1] })
const DW = END_X * 2
const DL = WALL_Z + REAR_Z
const DZ = (REAR_Z - WALL_Z) / 2                       // the floor's centre along z
/** The concrete tiled at its own scale (about 4 m a tile) over a large surface. */
function concreteOver(w, h) {
  const t = concreteTex.clone()
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(w / 4, h / 4)
  t.needsUpdate = true
  return t
}
const floorTex = canvasTex(1024, 1024, (g, w, h) => {
  speckle(g, w, h, '#33383b', 120000, 0.1, 1.5)
  for (let i = 0; i < 90; i++) {                      // tyre-polished patches and the odd oil shadow
    const x = rand() * w
    const y = rand() * h
    const r = g.createRadialGradient(x, y, 0, x, y, 40 + rand() * 160)
    r.addColorStop(0, `rgba(${rand() > 0.55 ? '255,255,255' : '0,0,0'},0.06)`)
    r.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = r
    g.fillRect(0, 0, w, h)
  }
}, { repeat: [DW / 8, DL / 8] })
const floorRough = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, '#707070', 9000, 0.5, 3), { repeat: [DW / 5, DL / 5], color: false })

// the floor: sealed concrete with a restrained sheen; on a desktop a mirror underneath shows through it in
// patches, so a car's lit underside and tyres leave a soft reflection and the dark floor stays dark
const glossy = !touch && !params.has('nomirror')
const floorSheen = canvasTex(512, 512, (g, w, h) => {
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  g.fillStyle = '#c4c4c4'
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
}, { repeat: [DW / 6, DL / 6], color: false })
const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughnessMap: floorRough, roughness: 0.55, envMapIntensity: 0.35, color: 0x7d8488, transparent: glossy, opacity: 0.93, alphaMap: glossy ? floorSheen : null })
const floor = new THREE.Mesh(new THREE.PlaneGeometry(DW, DL), floorMat)
floor.rotation.x = -Math.PI / 2
floor.position.set(0, 0, DZ)
floor.receiveShadow = true
lot.add(floor)
let mirror = null
if (glossy) {
  const dpr = renderer.getPixelRatio()
  mirror = new Reflector(new THREE.PlaneGeometry(DW, DL), {
    textureWidth: Math.round(innerWidth * dpr * 0.5), textureHeight: Math.round(innerHeight * dpr * 0.5), color: 0x3c4248, clipBias: 0.002,
  })
  mirror.rotation.x = -Math.PI / 2
  mirror.position.set(0, -0.003, DZ)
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

// walls: board-marked concrete, a darker band at bumper height where cars have rubbed it
const wallTex = canvasTex(1024, 256, (g, w, h) => {
  speckle(g, w, h, '#3d4042', 30000, 0.12, 1.5)
  for (let x = 0; x < w; x += 64) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x, 0, 2, h) }     // shuttering joints
  g.fillStyle = 'rgba(0,0,0,0.22)'
  g.fillRect(0, h * (1 - 0.95 / CEIL), w, h * (0.45 / CEIL))
  const top = g.createLinearGradient(0, 0, 0, h * 0.45)                // up into the dark under the slab
  top.addColorStop(0, 'rgba(0,0,0,0.92)')
  top.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = top
  g.fillRect(0, 0, w, h * 0.45)
}, { repeat: [1, 1] })
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92, color: 0x8a8f93 })
function wall(len, x, z, ry) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, CEIL), wallMat)
  m.position.set(x, CEIL / 2, z)
  m.rotation.y = ry
  m.receiveShadow = true
  lot.add(m)
}
// the far side is open to the street above a low wall: between the columns, the city at night, out of focus
const OPEN = [1.15, 3.15]                              // the openings' sill and head
const city = canvasTex(2048, 512, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#05070c')
  sky.addColorStop(0.55, '#0c1424')
  sky.addColorStop(1, '#141b29')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 46; i++) {                      // towers, a little lighter than the sky, their windows lit
    const x = rand() * w
    const bw = 40 + rand() * 120
    const top = h * (0.15 + rand() * 0.45)
    g.fillStyle = 'rgba(16,22,34,0.95)'
    g.fillRect(x, top, bw, h - top)
    for (let y = top + 6; y < h * 0.95; y += 9) for (let wx = x + 4; wx < x + bw - 4; wx += 8) {
      if (rand() < 0.28) {
        g.fillStyle = rand() < 0.7 ? 'rgba(255,214,160,0.55)' : 'rgba(190,215,255,0.5)'
        g.fillRect(wx, y, 3, 3)
      }
    }
  }
  for (let i = 0; i < 70; i++) {                      // street lights and traffic, blurred
    const x = rand() * w
    const y = h * (0.78 + rand() * 0.2)
    const r = g.createRadialGradient(x, y, 0, x, y, 6 + rand() * 22)
    r.addColorStop(0, rand() < 0.6 ? 'rgba(255,190,120,0.7)' : 'rgba(255,90,70,0.55)')
    r.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = r
    g.fillRect(0, 0, w, h)
  }
}, { repeat: [1, 1] })
city.wrapS = THREE.ClampToEdgeWrapping
const cityMat = new THREE.MeshBasicMaterial({ map: city, fog: false, color: 0x9aa3b0 })
const cityPlane = new THREE.Mesh(new THREE.PlaneGeometry(DW * 1.6, 14), cityMat)
cityPlane.position.set(0, 3.2, -WALL_Z - 14)
lot.add(cityPlane)
const farWallMat = new THREE.MeshStandardMaterial({ map: concreteOver(DW, CEIL), roughness: 0.92, color: 0x6f7478 })
for (const [y0, y1] of [[0, OPEN[0]], [OPEN[1], CEIL]]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(DW, y1 - y0), farWallMat)
  m.position.set(0, (y0 + y1) / 2, -WALL_Z)
  m.receiveShadow = true
  lot.add(m)
}
wall(DW, 0, REAR_Z, Math.PI)
wall(DL, -END_X, DZ, Math.PI / 2)
wall(DL, END_X, DZ, -Math.PI / 2)

// The slab and its beams, and the fittings over the cars, are one group: seen from below they are the
// garage's ceiling. The opening views look in from above the slab (from under a 4 m ceiling the two rows
// overlap: no frame holds six cars, three facing three), so the group fades in only as the camera comes
// down under it (frame loop), and the slab is one-sided. The walls and columns darken toward the top.
const overhead = new THREE.Group()
lot.add(overhead)
// (a faint emissive stands in for the light the floor and the cars throw back up at it)
const slabMat = new THREE.MeshStandardMaterial({ map: concreteOver(DW, DL), color: 0x6a6e71, roughness: 0.95, transparent: true, emissive: 0x15181c })
const slab = new THREE.Mesh(new THREE.PlaneGeometry(DW, DL), slabMat)
slab.rotation.x = Math.PI / 2                          // facing down
slab.position.set(0, CEIL, DZ)
overhead.add(slab)
const beamMat = new THREE.MeshStandardMaterial({ map: concreteOver(1, DL), color: 0x5d6164, roughness: 0.95, transparent: true, emissive: 0x1a1d21 })
const COL_X = [-3, -1, 1, 3].map((k) => k * 1.5 * BAY_W)                  // midway between neighbouring cars, and outside the outer two
for (const x of COL_X) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, BEAM, DL), beamMat)
  b.position.set(x, CEIL - BEAM / 2, DZ)
  overhead.add(b)
}

// columns at the bays' heads: behind the far row between cars and outside them; in the near row only outside
// the cars, so none stands between the opening camera and a car. Dark concrete, a pale band at bumper height.
const PILLAR = 0.6
const pillarMats = {
  base: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0x6c7073, roughness: 0.9 }),
  band: new THREE.MeshStandardMaterial({ color: 0xb9bcbc, roughness: 0.7 }),
  shaft: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0x6c7073, roughness: 0.9 }),
  top: new THREE.MeshStandardMaterial({ color: 0x141617, roughness: 0.95 }),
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
  const meshes = []
  for (const [part, y0, y1] of [['base', 0, 0.55], ['band', 0.55, 0.85], ['shaft', 0.85, 3], ['top', 3, CEIL]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(PILLAR, y1 - y0, PILLAR), pillarMats[part])
    m.position.set(x, (y0 + y1) / 2, z)
    m.userData.part = part
    m.castShadow = m.receiveShadow = true
    lot.add(m)
    meshes.push(m)
  }
  pillars.push({ x, z, meshes, ghost: false })
}
for (const x of COL_X) pillar(x, -(HEAD + 0.45))
for (const x of [COL_X[0], COL_X[3]]) pillar(x, HEAD + 0.45)

// paint: restrained, a little worn. A line either side of every bay, a wheel stop at its head.
const paint = new THREE.MeshStandardMaterial({ color: 0xc9cbc8, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })
function strip(w, d, x, z, mat = paint, y = 0.004) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat)
  m.rotation.x = -Math.PI / 2
  m.position.set(x, y, z)
  m.receiveShadow = true
  lot.add(m)
  return m
}
const stopMat = new THREE.MeshStandardMaterial({ map: concreteTex, color: 0x8f9290, roughness: 0.85 })
for (const s of [-1, 1]) {
  for (let b = 0; b <= BAYS; b++) strip(0.1, BAY_D, bayX(b) - BAY_W / 2, s * (MOUTH + BAY_D / 2))
  for (let b = 0; b < BAYS; b++) {
    const stop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.11, 0.2), stopMat)
    stop.position.set(bayX(b), 0.055, s * (HEAD - 0.5))
    stop.castShadow = stop.receiveShadow = true
    lot.add(stop)
  }
}
const BAY_Z0 = -HEAD                                   // (the far row's head, for the layout file)
const AISLE_Z = 0

// Light. Over each car two linear fittings run its length above the shoulders, and a cool downlight over its
// front throws the pool it stands in: the brightest things in the room are the cars, and the empty bays
// between them fall dark. A line of fittings down the aisle gives the room its depth; they light little.
const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.6, 3.9), transparent: true })
const housingMat = new THREE.MeshStandardMaterial({ color: 0x55595c, metalness: 0.5, roughness: 0.5, transparent: true })
const aisleHousingMat = housingMat.clone()
aisleHousingMat.transparent = false
const aisleTubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.35, 2.6) })
const tubeAt = []                                      // [x, z, along x?]
const bayLamps = []
const aisleLamps = []
function bayLight(x, rowSign) {
  for (const dx of [-0.95, 0.95]) for (const dz of [-1.3, 1.3]) tubeAt.push([x + dx, rowSign * ROW_Z + dz, false])
  const l = new THREE.SpotLight(0xd8e4ff, 0, 16, 0.9, 0.75, 1.1)
  l.position.set(x, FIT_Y - 0.05, rowSign * (ROW_Z - 1.6))
  l.target.position.set(x, 0, rowSign * (ROW_Z - 0.6))
  if (!touch) {
    l.castShadow = true
    l.shadow.mapSize.set(1024, 1024)
    l.shadow.bias = -0.0006
    l.shadow.normalBias = 0.03
    l.shadow.radius = 6
  }
  lot.add(l, l.target)
  bayLamps.push(l)
}
for (let x = -END_X + 3; x < END_X - 2; x += 4.1) tubeAt.push([x, 0, true])
for (const z of [HEAD + 4.5, HEAD + 10.5]) for (let x = -END_X + 5; x < END_X - 4; x += 8.25) tubeAt.push([x, z, true])   // the rear lane
const tubeGeo = new THREE.BoxGeometry(0.1, 0.04, 1.5)
// the fittings over the cars hang with the slab (they would stand across the cars seen from above); the
// aisle's line, over open floor, shows from above too: the room's repeating lights in the opening view
function hangTubes() {
  const at = new THREE.Matrix4()
  const rot = new THREE.Matrix4().makeRotationY(Math.PI / 2)
  for (const [list, mat, parent] of [[tubeAt.filter((t) => !t[2]), tubeMat, overhead], [tubeAt.filter((t) => t[2]), aisleTubeMat, lot]]) {
    const tubes = new THREE.InstancedMesh(tubeGeo, mat, list.length)
    const housings = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.06, 1.6), parent === lot ? aisleHousingMat : housingMat, list.length)
    list.forEach(([x, z, alongX], i) => {
      const r = alongX ? rot : new THREE.Matrix4()
      tubes.setMatrixAt(i, at.makeTranslation(x, FIT_Y - 0.02, z).multiply(r))
      housings.setMatrixAt(i, at.makeTranslation(x, FIT_Y + 0.03, z).multiply(r))
    })
    parent.add(tubes, housings)
  }
}
/** The slab, beams and car fittings, faded by the camera's height: gone above the slab, whole under the beams. */
function overheadFor(y) {
  const k = THREE.MathUtils.clamp((CEIL + 0.6 - y) / 1.2, 0, 1)
  overhead.visible = k > 0
  for (const m of [slabMat, beamMat, tubeMat, housingMat]) {
    m.opacity = k
    m.depthWrite = k > 0.99
  }
}
// a low cool wash, so the floor and the walls read a little beyond the pools
const wash = new THREE.DirectionalLight(0x8296c4, 0.12)
wash.position.set(-10, 30, 20)
scene.add(wash)

// The reflections in the paint and glass: the same fittings in a plain dark box, seen from a car's roof
// height. Long, narrow and cool, they draw the shoulder line, a line across the hood and an edge round the
// windscreen, and the rest of the reflection stays dark (Markus's close-up reference).
function garageReflections() {
  const s = new THREE.Scene()
  const box = new THREE.Mesh(new THREE.BoxGeometry(DW, CEIL, DL), new THREE.MeshBasicMaterial({ color: 0x090a0c, side: THREE.BackSide }))
  box.position.y = CEIL / 2 - 1.2                       // the cube is taken from a car's roof height, 1.2 m up
  s.add(box)
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7.3, 8) })
  const strip = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), lit)
    m.position.set(x, FIT_Y - 1.2 - 0.02, z)
    s.add(m)
  }
  for (const dx of [-0.95, 0.95]) strip(0.12, 4.2, dx, 0)            // over the shoulders, the car's length
  for (const dz of [-1, 1]) for (let x = -12; x <= 12; x += 4.1) strip(1.5, 0.12, x, dz * ROW_Z)   // the aisle's line, ahead and behind
  const floorBand = new THREE.Mesh(new THREE.PlaneGeometry(DW, DL), new THREE.MeshBasicMaterial({ color: 0x0b0c0d }))
  floorBand.rotation.x = -Math.PI / 2
  floorBand.position.y = -1.2 + 0.01
  s.add(floorBand)
  return pmrem.fromScene(s, 0.02).texture
}
hangTubes()
let garageEnv = garageReflections()
scene.background = new THREE.Color(0x040506)
scene.environment = garageEnv
floorMat.envMap = garageEnv
// Blender's own reflections of this garage, when it has delivered them (public/rental/lot/manifest.json).
// Its per-car orbit flags (cars: { <id>: { orbit: false } }) send a car with visible model defects to its photo.
const lotFlags = {}
fetch('/rental/lot/manifest.json').then((r) => (r.ok ? r.json() : null)).then((m) => {
  for (const [id, f] of Object.entries(m?.cars ?? {})) if (f && typeof f.orbit === 'boolean') lotFlags[id] = f.orbit
  if (!m?.env || m.scene !== 'garage') return       // (an earlier delivery was the open deck's sky: wrong room)
  new THREE.TextureLoader().load(`/rental/lot/${m.env}`, (t) => {
    t.mapping = THREE.EquirectangularReflectionMapping
    t.colorSpace = THREE.SRGBColorSpace
    garageEnv = pmrem.fromEquirectangular(t).texture
    scene.environment = floorMat.envMap = garageEnv
  })
}).catch(() => {})

/* ------------------------------------------------------------------ the cars */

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

// Where each car stands: the company's arrangement (lot.rows: the far row first, each left to right as the
// opening camera sees it), else the fleet in order, its first half across the aisle. The far row noses to
// +z, the near row turns round to face it. The lot's framing uses the fleet entry's length and a nominal
// width and height, so it does not move as the scans arrive.
const NOMINAL = { w: 2.05, h: 1.85 }
const half = Math.ceil(FLEET.length / 2)
const ROWS = company.lot?.rows ?? [FLEET.slice(0, half).map((v) => v.id), FLEET.slice(half).map((v) => v.id)]
function standing(v, i) {
  let r = ROWS.findIndex((ids) => ids.includes(v.id))
  let k = r < 0 ? i % CAR_BAYS.length : ROWS[r].indexOf(v.id)
  if (r < 0) r = i < half ? 0 : 1
  k = Math.min(k, CAR_BAYS.length - 1)
  return { bay: CAR_BAYS[k], row: r, x: bayX(CAR_BAYS[k]), z: (r === 0 ? -1 : 1) * ROW_Z, yaw: r === 0 ? 0 : Math.PI }
}
const cars = FLEET.map((v, i) => {
  const at = standing(v, i)
  const bay = at.bay
  const g = new THREE.Group()
  g.position.set(at.x, 0, at.z)
  g.rotation.y = at.yaw
  scene.add(g)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.6), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.8 }))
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
  const hit = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.6, 4.9), new THREE.MeshBasicMaterial({ visible: false }))
  hit.position.y = 0.8
  hit.userData.index = i
  g.add(hit)
  // headlights and tail lights for later in the evening: soft glows at the corners
  const lights = new THREE.Group()
  lights.visible = false
  g.add(lights)
  bayLight(at.x, at.row === 0 ? -1 : 1)
  const len = v.length ?? 5
  return { v, i, bay, row: at.row, g, cover, cloth, hit, lights, model: null, size: new THREE.Vector3(2.1, 1.3, 4.6), nominal: new THREE.Vector3(NOMINAL.w, NOMINAL.h, len), state: v.model3d ? 'queued' : 'pending', yaw: at.yaw }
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
    const g = new THREE.MeshPhysicalMaterial({ name: 'glass', color: m.color.clone().multiplyScalar(0.6), roughness: 0.05, metalness: 0, ior: 1.5, specularIntensity: 1, envMapIntensity: 1.1, side: THREE.DoubleSide })   // the deck's bright horizon is a narrow line in the glass, not a white sheet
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
      // A scan's black paint comes out pure black, so its panels vanish: lift it a little, to a black that
      // takes the light. Glass and black trim come up with it, which is how black glass photographs. (0.022
      // suited the open deck; under the garage's downlights it read as grey primer.)
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = max(diffuseColor.rgb, vec3(0.008));')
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
  if (!c.contacts) addContacts(c)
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
// mode 'lot': the deck, all six cars (a phone swipes along the row: track is the car in the middle, 0 … N-1);
// mode 'car': one car, walked up to, turned and zoomed
const view = { side: 'exterior', angle: 'front34', mode: 'lot', track: 0, trackT: 0, index: 0, az: 0.55, polar: 1.2, dist: 1, azT: 0.55, polarT: 1.2, distT: 1, detail: null, interior: false, lookAz: 0, lookUp: -0.08, fov: 62 }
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

/** Keep the camera in the garage: off the floor, under the beams, inside the walls. */
function inside(pos) {
  pos.x = Math.max(ROOM.x[0], Math.min(ROOM.x[1], pos.x))
  pos.z = Math.max(ROOM.z[0], Math.min(ROOM.z[1], pos.z))
  pos.y = Math.max(ROOM.y[0], Math.min(ROOM.y[1], pos.y))
}
// The opening. A desktop stands in the drive lane behind the near row, under the beams and as high as they
// allow, and looks across the aisle: the near row's three backs across the bottom of the frame, the far row's
// three fronts over their roofs, each pair facing, the ceiling's fittings receding overhead. A phone's
// portrait frame cannot hold six cars from under a 4 m ceiling, so it looks down from above the slab (the
// ceiling fades away there) along the aisle: the two rows up the screen either side of it, three facing three.
const LOT = { az: () => (portrait() ? 1.36 : 0.12), polar: () => 0.7, camY: 3.5, lookY: 0.75 }
const lotFov = () => (portrait() ? 44 : 42)
const lotDir = new THREE.Vector3()
const lotCentre = new THREE.Vector3()
/** The cars' nominal boxes seen from distance d along fitDir about lotCentre: [left, right, bottom, top] in clip space. */
function rowExtents(list, d, tanH, tanV) {
  fitBox[0] = fitBox[2] = Infinity
  fitBox[1] = fitBox[3] = -Infinity
  for (const c of list) {
    const { x: w, y: h, z: l } = c.nominal
    for (let i = 0; i < 8; i++) {
      fitV.set(c.g.position.x + (i & 1 ? 0.5 : -0.5) * w - lotCentre.x, (i & 2 ? 1 : 0) * h - lotCentre.y, c.g.position.z + (i & 4 ? 0.5 : -0.5) * l - lotCentre.z)
      const depth = d - fitV.dot(fitDir)
      fitBox[0] = Math.min(fitBox[0], fitV.dot(fitR) / (depth * tanH))
      fitBox[1] = Math.max(fitBox[1], fitV.dot(fitR) / (depth * tanH))
      fitBox[2] = Math.min(fitBox[2], fitV.dot(fitU) / (depth * tanV))
      fitBox[3] = Math.max(fitBox[3], fitV.dot(fitU) / (depth * tanV))
    }
  }
  return fitBox
}
/** The opening view: all the cars fitted into the free part of the screen, centred in it. */
function lotPose(pos, look, fovOut) {
  const a = LOT.az()
  const pol = LOT.polar()
  const inside = !portrait()
  // the direction for a camera at distance d: from above at a set angle, or (inside) at the set height
  const aim = (d) => {
    if (inside) {
      const up = (LOT.camY - LOT.lookY) / d
      const r = Math.sqrt(Math.max(0, 1 - up * up))
      fitDir.set(Math.sin(a) * r, up, Math.cos(a) * r)
    } else fitDir.set(Math.sin(a) * Math.sin(pol), Math.cos(pol), Math.cos(a) * Math.sin(pol))
    fitR.set(fitDir.z, 0, -fitDir.x).normalize()
    fitU.crossVectors(fitR, fitDir).negate()
  }
  const fov = lotFov()
  const tanV = Math.tan(THREE.MathUtils.degToRad(fov) / 2)
  const tanH = tanV * camera.aspect
  lotCentre.set(0, 0, 0)
  for (const c of cars) lotCentre.add(c.g.position)
  lotCentre.divideScalar(N)
  lotCentre.y = inside ? LOT.lookY : 0
  const [fillW, fillH] = portrait() ? [0.96, 0.86] : [0.9, 0.86]
  const fits = (d) => {
    aim(d)
    const [x0, x1, y0, y1] = rowExtents(cars, d, tanH, tanV)
    return x1 - x0 <= free.w * fillW && y1 - y0 <= free.h * fillH
  }
  let lo = inside ? LOT.camY - LOT.lookY + 0.1 : 2
  let hi = 200
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (fits(mid)) hi = mid
    else lo = mid
  }
  const d = hi
  aim(d)
  const [x0, x1, y0, y1] = rowExtents(cars, d, tanH, tanV)
  look.copy(lotCentre)
  pos.copy(look).addScaledVector(fitDir, d)
  look.addScaledVector(fitR, ((x0 + x1) / 2 - free.cx) * d * tanH)
  look.addScaledVector(fitU, ((y0 + y1) / 2 - free.cy) * d * tanV)
  if (fovOut) fovOut.fov = fov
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
    else b = Math.min(b, panel.classList.contains('open') ? Math.max(H * 0.34, panel.offsetTop - 8) : panel.offsetTop - 8)   // the expanded sheet stops short of the car (rental.css), which frames above it
  }
  const lb = $('#lotbar')
  if (lb && !lb.hidden && lb.offsetHeight && view.mode !== 'car') b = Math.min(b, lb.offsetTop - 8)
  // the opening frames the garage under the headline, so its words never sit on a lit fitting
  const head = $('#hero')
  if (head && view.mode !== 'car' && head.offsetHeight && getComputedStyle(head).visibility !== 'hidden') t = Math.max(t, head.offsetTop + head.offsetHeight + 8)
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
  const lim = [ROOM.x, ROOM.y, ROOM.z]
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
  lotPose(pos, look)
}
/** The car in focus: the one chosen (the opening shows them all). */
function focusCar() {
  return view.mode === 'car' ? cars[view.index] : null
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
/**
 * A car shown by its cleared photo instead of its 3D model: its model failed to load, or it is marked
 * orbit: false (fleet entry, or Blender's manifest) for visible defects. It stays in the lot; booking stays live.
 */
function photoOnly(c) {
  return c.state === 'failed' || (lotFlags[c.v.id] ?? c.v.orbit) === false
}
function enterCar(i, viewName = view.side === 'interior' ? 'interior' : lastExterior) {
  tag.hidden = true
  hovered = null
  const from = view.mode
  if (from === 'lot') lotReturn = { track: view.trackT, index: (i + N) % N }
  view.mode = 'car'
  view.index = (i + N) % N
  const c = cars[view.index]
  // the photo for a photo-only car; leaving one for a car in 3D lets its photo go
  if (photoOnly(c)) UI.hold(c.v)
  else if (UI.holding() && !UI.holding(c.v.id)) UI.unhold()
  // start the orbit from wherever the camera is now, so the move into the car view is one continuous turn
  const rel = tmpA.subVectors(camPos, c.g.position)
  view.az = Math.atan2(rel.x, rel.z) - c.yaw
  view.azT = view.az
  if (from === 'lot') beginWalk()
  document.body.classList.add('car-mode')
  UI.showCar(c.v)
  setView(viewName)
  $('#count').textContent = `${view.index + 1} of ${N}`
  pump()
}
// Back to the lot: the same place along the row as before (a phone's swipe position), or the car seen
// last if the visitor moved along to another car; the dates chosen stay (ui.mjs S.dates).
let lotReturn = null
function leaveCar() {
  const i = view.index
  view.mode = 'lot'
  view.interior = false
  view.detail = null
  view.side = 'exterior'
  view.trackT = lotReturn && lotReturn.index === i ? lotReturn.track : i
  view.track = view.trackT
  lastExterior = 'front34'
  beginWalk()
  document.body.classList.remove('car-mode')
  UI.unhold()
  UI.cabin(null)
  UI.showCar(null)
  // the focus goes back to that car's button on the lot (shown now, not at the next frame, so it can take it)
  lotbar.hidden = Boolean(SHOT)
  $(`#lotbar [data-car="${cars[i].v.id}"]`)?.focus({ preventScroll: true })
}
// The walk between the lot and a car: the camera moves from where it is to the car view over a set time,
// eased, the look turning to the car early as a person's would, the lens changing with it. The car, its
// bay lines and the light stay where they are. Reduced motion cuts straight to the end.
const WALK_S = 1.7
const walk = { t: -1, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 }
function beginWalk() {
  if (reduceMotion.matches || first) return
  walk.t = 0
  walk.pos.copy(camPos)
  walk.look.copy(camLook)
  walk.fov = camera.fov
}
function selectById(id, { quiet } = {}) {
  const i = cars.findIndex((c) => c.v.id === id)
  if (i < 0) return
  if (quiet && view.mode !== 'car') return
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
  if (photoOnly(c)) return UI.holdFailed(c.v, c.state === 'failed' ? 'failed' : 'defects')
  if (c.state !== 'in') return
  if (!held.placed) {
    // the model arrived after the photo went up: slide the photo onto it (ui CSS), then let go
    UI.placeHold(screenBox(c))
    held = { frames: 0, at: performance.now() + (reduceMotion.matches ? 0 : 320), placed: true }
  }
  if (++held.frames >= 2 && performance.now() >= held.at && UI.holdReady()) UI.release()
}

let snapTimer = 0
/** Along the row (a phone's lot): by ds cars, settling on the nearest car once the visitor stops. */
function nudge(ds, settle = true) {
  if (view.mode === 'car') return
  view.trackT = Math.max(-0.3, Math.min(N - 0.7, view.trackT + ds))
  clearTimeout(snapTimer)
  if (settle) snapTimer = setTimeout(() => (view.trackT = Math.max(0, Math.min(N - 1, Math.round(view.trackT)))), 160)
}
/** Walk up to a car from the lot (a tap on it, or its button below the row). */
function walkTo(i) {
  if (view.mode === 'car' && view.index === i) return
  enterCar(i, 'front34')
  if (!photoOnly(cars[view.index])) note(touch ? 'Drag to turn the car, pinch to look closer.' : 'Drag to turn the car, scroll to look closer. Arrow keys turn it, + and − zoom.')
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
}, { passive: false })

addEventListener('keydown', (e) => {
  if (dialogOpen() || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
  const next = ['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)
  const prev = ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)
  // with a car: the arrows turn it and tilt the view, + and − zoom, PageUp/PageDown the next car, Escape back to the lot
  if (view.mode === 'car') {
    if (e.target.closest?.('.viewbar, .carnav, .panel, .lotbar') && /^Arrow/.test(e.key)) return
    if (e.key === 'Escape') return leaveCar()
    if (e.key === 'PageDown') return enterCar(view.index + 1)
    if (e.key === 'PageUp') return enterCar(view.index - 1)
    if (view.side === 'interior' && !inCabin()) return
    const turn = { ArrowLeft: 0.35, ArrowRight: -0.35 }[e.key]
    const tilt = { ArrowUp: -0.12, ArrowDown: 0.12 }[e.key]
    const zoom = { '+': 0.8, '=': 0.8, '-': 1.25, _: 1.25 }[e.key]
    if (turn) { e.preventDefault(); freeOrbit(); view.azT += turn }
    if (tilt) { e.preventDefault(); freeOrbit(); view.polarT = Math.max(0.42, Math.min(1.45, view.polarT + tilt)) }
    if (zoom) { e.preventDefault(); view.distT = Math.max(0.4, Math.min(2.2, view.distT * zoom)) }
    return
  }
  // on the lot the cars' buttons take Tab and Enter; the arrows move between them
  if (e.target.closest?.('.lotbar') && !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
  if (next || prev) {
    e.preventDefault()
    const at = cars.findIndex((c) => c.v.id === document.activeElement?.dataset?.car)
    const i = at < 0 ? 0 : Math.max(0, Math.min(N - 1, at + (next ? 1 : -1)))
    $(`#lotbar [data-car="${cars[i].v.id}"]`)?.focus({ preventScroll: true })
  }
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
  const hits = ray.intersectObjects(cars.map((c) => c.hit), false)
  if (view.mode !== 'lot') return hits[0] ? cars[hits[0].object.userData.index] : null
  // In the opening the rows overlap: a near car's box covers the lower half of the car behind it. A box
  // counts only where the ray meets the car itself, so a tap on what shows of the far car takes that car.
  for (const h of hits) {
    const c = cars[h.object.userData.index]
    if (!c.model || ray.intersectObject(c.model, true).length) return c
  }
  // the opening view: a tap near a car, inside its outline grown by a thumb's margin, takes that car; where
  // two grown outlines meet, the one whose middle is nearer
  const margin = Math.max(22, Math.min(innerWidth, innerHeight) * 0.05)
  let best = null
  let bestD = Infinity
  for (const c of cars) {
    if (!c.model) continue
    const [l, t, r, b] = screenBox(c)
    const out = Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b))
    if (out > margin) continue
    const d = out + Math.hypot((l + r) / 2 - x, (t + b) / 2 - y) * 0.01
    if (d < bestD) [best, bestD] = [c, d]
  }
  return best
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
    // a second tap while the camera is still walking lands on whatever car has moved under it: ignored
    if (walk.t >= 0) return
    if (c && view.mode === 'lot') walkTo(c.i)
    else if (c && c.i !== view.index) enterCar(c.i)
  } else if (view.mode !== 'car') {
    view.trackT = Math.max(0, Math.min(N - 1, Math.round(view.trackT)))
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
  UI.unhold()
  leaveCar()
}
$('#prev').onclick = () => (view.mode === 'car' ? enterCar(view.index - 1) : nudge(-1))
$('#next').onclick = () => (view.mode === 'car' ? enterCar(view.index + 1) : nudge(1))
$('#turn-l').onclick = () => { freeOrbit(); view.azT += 0.5 }
$('#turn-r').onclick = () => { freeOrbit(); view.azT -= 0.5 }
$('#zoom-in').onclick = () => (view.distT = Math.max(0.4, view.distT * 0.8))
$('#zoom-out').onclick = () => (view.distT = Math.min(2.2, view.distT * 1.25))

/* ------------------------------------------------------------------ day and dusk */

// Blue hour: the sky still carries light, the poles just on. Later: the sky darker, the cars' own lights
// on, the pools of light round each car the main light left.
const ON = { hemi: [0x6a7894, 0x34383e, 0.55], env: 1, fog: [0x050607, 30, 90], exp: 1.15, bay: 150, wash: 0.25, sky: 1, cars: false }
const AFTER = { hemi: [0x3a4560, 0x0b0c0e, 0.3], env: 0.8, fog: [0x040506, 26, 75], exp: 1.15, bay: 100, wash: 0.12, sky: 1, cars: true }
let night = params.get('night') === '1'
function lighting() {
  const L = night ? AFTER : ON
  hemi.color.set(L.hemi[0])
  hemi.groundColor.set(L.hemi[1])
  hemi.intensity = L.hemi[2]
  scene.environmentIntensity = L.env
  scene.backgroundIntensity = L.sky
  scene.fog = new THREE.Fog(...L.fog)
  renderer.toneMappingExposure = L.exp
  for (const l of bayLamps) l.intensity = L.bay
  wash.intensity = L.wash
  for (const c of cars) c.lights.visible = L.cars && c.state !== 'pending'
  const b = $('#btn-light')
  b.textContent = night ? 'Garage lights' : 'Headlights on'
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
const contactMat = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.85 })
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
function stageFrame() {
  // on the deck every car keeps the sky's light and reflections, the walk-up included; the contact shadows
  // under the tyres come with each car as it arrives (place)
  backdrop.visible = cap.visible = false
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
const lotbar = $('#lotbar')
const lotFovNow = { fov: 0 }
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
  view.track += (view.trackT - view.track) * (reduceMotion.matches ? 1 : 1 - Math.exp(-dt * 6))
  const ko = Math.min(1, k * 1.3)                     // (never past the target: with reduced motion k is 1)
  view.az += (view.azT - view.az) * ko
  view.polar += (view.polarT - view.polar) * ko
  view.dist += (view.distT - view.dist) * ko
  desired(wantPos, wantLook)
  if (first || cut) {
    camPos.copy(wantPos)
    camLook.copy(wantLook)
    first = false
    walk.t = -1
  }
  let walkF = -1
  if (walk.t >= 0) {
    // the walk: eased from where it began to the view as it is now (still settling, so it lands softly)
    walk.t += dt
    const f = Math.min(1, walk.t / WALK_S)
    const e = ease(f)
    camPos.lerpVectors(walk.pos, wantPos, e)
    camPos.y = THREE.MathUtils.lerp(walk.pos.y, wantPos.y, ease(Math.min(1, f * 1.15)))   // down to eye height a little ahead of arriving
    camLook.lerpVectors(walk.look, wantLook, 1 - (1 - f) ** 3)                              // the eyes go to the car first
    walkF = e
    if (f >= 1) walk.t = -1
  } else {
    camPos.lerp(wantPos, k)
    camLook.lerp(wantLook, k)
  }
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
  const fov = o > 0.5 ? view.fov : view.mode === 'lot' ? lotFov() : pose.fov && !view.interior && !view.detail ? pose.fov : baseFov()
  if (walkF >= 0) {
    camera.fov = THREE.MathUtils.lerp(walk.fov, fov, walkF)
    camera.updateProjectionMatrix()
  } else if (Math.abs(camera.fov - fov) > 0.05) {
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
  // the lot's title and its row of car buttons belong to the lot; a car's controls to the car
  hero.classList.toggle('gone', view.mode === 'car')
  lotbar.hidden = Boolean(SHOT) || view.mode === 'car'
  for (const b of lotbar.querySelectorAll('[data-car]')) b.toggleAttribute('data-here', portrait() && focusCar()?.v.id === b.dataset.car)
  handoff()
  const onPhoto = view.mode === 'car' && UI.holding(cars[view.index].v.id) && photoOnly(cars[view.index])
  const f = focusCar()
  if (f !== shown && view.mode === 'car') {
    shown = f
    UI.showCar(f?.v ?? null)
    if (f) $('#count').textContent = `${f.i + 1} of ${N}`
  }
  // while the photo holds, the controls keep their place (so the frame does not move when they come) but stay unseen
  if (view.mode !== 'car') shown = null
  viewbar.hidden = Boolean(SHOT) || view.mode !== 'car' || onPhoto   // a photo has no 3D views, and is no 3D model
  viewbar.classList.toggle('no-car', !f)
  viewbar.classList.toggle('held', UI.holding() && !onPhoto)
  carnav.hidden = Boolean(SHOT) || view.mode !== 'car' || !f
  viewbar.classList.toggle('photo-only', onPhoto)
  carnav.classList.toggle('held', UI.holding() && !onPhoto)
  placeTag()
  overheadFor(camera.position.y)
  renderer.render(scene, camera)
  if (SHOT && toLoad.every((c) => c.state === 'in' || c.state === 'failed') && view.mode === 'car' && Math.abs(view.az - view.azT) < 0.002) window.__shot = true
  requestAnimationFrame(frame)
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.fov = view.mode === 'lot' ? lotFov() : baseFov()
  camera.updateProjectionMatrix()
  measureFree()
  renderer.setSize(innerWidth, innerHeight)
})

if (SHOT) {
  const i = cars.findIndex((c) => c.v.id === SHOT)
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
window.__rental = { pick, bayLamps, hemi, view, cars, enterCar, leaveCar, walkTo, setView, nudge, screenBox, snap: () => (first = true), camera, get night() { return night }, renderer, get walking() { return walk.t >= 0 }, get gap() { return camPos.distanceTo(wantPos) }, layout: () => lotLayout() }

/* ------------------------------------------------------------------ the layout, for the prerendered plates */

// The garage, the cars as they stand and the cameras, in three.js metres (y up), for Blender to render the
// same frames (kit/rental/lot-layout.json is written from this; Blender = (x, -z, y)). The camera is for the
// window as it is now: capture it at 1920x1080, 1440x900 and 390x844.
function lotLayout() {
  const cam = () => ({ position: camera.position.toArray().map((n) => +n.toFixed(4)), target: camLook.toArray().map((n) => +n.toFixed(4)), fovV: +camera.fov.toFixed(3), aspect: +camera.aspect.toFixed(4), viewport: [innerWidth, innerHeight] })
  return {
    units: 'metres, three.js world: y up, +z toward the aisle and the camera; Blender = (x, -z, y)',
    bay: { width: BAY_W, depth: BAY_D, perRow: BAYS, centreX: Array.from({ length: BAYS }, (_, b) => +bayX(b).toFixed(3)), carBays: CAR_BAYS, rows: { far: { mouthZ: -MOUTH, headZ: -HEAD, carZ: -ROW_Z, yaw: 0 }, near: { mouthZ: MOUTH, headZ: HEAD, carZ: ROW_Z, yaw: Math.PI } }, wheelStopInset: 0.5 },
    aisle: { width: AISLE, centreZ: AISLE_Z },
    room: { ceiling: CEIL, beamDepth: BEAM, beamsX: COL_X, fittingsY: FIT_Y, wallZ: [-WALL_Z, REAR_Z], endX: [-END_X, END_X] },
    columns: pillars.map((p) => [p.x, p.z]),
    lights: { carFittings: 'two 1.5 m linear fittings each side over every car, x = car ± 0.95, z = car ± 1.3, at fittingsY', downlight: 'a cool spot over each car front, 1.6 m in from its centre toward the aisle', aisle: 'linear fittings along x at z = 0 every 4.1 m' },
    cars: cars.map((c) => ({
      id: c.v.id, bay: c.bay, glb: c.v.model3d, length: c.v.length,
      position: c.g.position.toArray().map((n) => +n.toFixed(4)), yaw: c.yaw,
      model: c.model ? { offset: c.model.position.toArray().map((n) => +n.toFixed(5)), scale: +c.model.scale.x.toFixed(6), yaw: c.model.rotation.y, size: c.size.toArray().map((n) => +n.toFixed(4)) } : null,
    })),
    camera: { mode: view.mode, car: view.mode === 'car' ? cars[view.index].v.id : null, ...cam() },
  }
}
