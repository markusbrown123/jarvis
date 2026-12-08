/** The 3D lot (loaded by app.mjs unless the page is in photo mode). */
import * as THREE from 'three'
import { GLTFLoader } from '/rental/vendor/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from '/rental/vendor/addons/environments/RoomEnvironment.js'
import * as UI from '/rental/ui.mjs'

const $ = UI.$
const params = new URLSearchParams(location.search)
const SHOT = params.get('shot')
const touch = matchMedia('(hover: none)').matches
const company = UI.S.company
const FLEET = company.fleet
UI.wire({ select: (id, o) => selectById(id, o) })

/* ------------------------------------------------------------------ renderer and scene */

const stage = $('#stage')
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
const camera = new THREE.PerspectiveCamera(touch && innerWidth < innerHeight ? 50 : 38, innerWidth / innerHeight, 0.05, 900)
const pmrem = new THREE.PMREMGenerator(renderer)
const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
scene.environment = env

const sun = new THREE.DirectionalLight(0xffffff, 3)
sun.castShadow = true
sun.shadow.mapSize.set(touch ? 2048 : 4096, touch ? 2048 : 4096)
Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 220 })
sun.shadow.bias = -0.0004
sun.shadow.normalBias = 0.02
sun.shadow.radius = 4
scene.add(sun, sun.target)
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
const asphaltMap = canvasTex(512, 512, (g, w, h) => {
  speckle(g, w, h, '#3c3d3f', 60000, 0.16, 1.1)
}, { repeat: [14, 14] })
const asphaltRough = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, '#d8d8d8', 14000, 0.4), { repeat: [28, 28], color: false })
const grassMap = canvasTex(256, 256, (g, w, h) => {
  speckle(g, w, h, '#4a5d33', 30000, 0.26, 2)
}, { repeat: [3, 3] })
const lawnMap = canvasTex(512, 512, (g, w, h) => {
  speckle(g, w, h, '#43552f', 60000, 0.22, 2)
}, { repeat: [24, 24] })
// one palm frond: a rib with leaflets, drawn once and cut out with alphaTest
const frondTex = canvasTex(128, 512, (g, w, h) => {
  g.clearRect(0, 0, w, h)
  g.strokeStyle = '#6b6a3a'
  g.lineWidth = 4
  g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 6); g.stroke()
  for (let y = h - 30; y > 10; y -= 7) {
    const t = 1 - y / h
    const len = (w / 2 - 4) * Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.95 + 6
    for (const sd of [-1, 1]) {
      g.strokeStyle = `hsl(${88 + rand() * 18}, ${32 + rand() * 12}%, ${22 + rand() * 12}%)`
      g.lineWidth = 3.2
      g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + sd * len * 0.5, y - 10, w / 2 + sd * len, y - 22 - rand() * 8); g.stroke()
    }
  }
})
const concreteMap = canvasTex(128, 128, (g, w, h) => speckle(g, w, h, '#b7b2a8', 5000, 0.18), { repeat: [1, 1] })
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

/* ------------------------------------------------------------------ the lot */

// A display lot: every car on its own stone pad, far enough from the next one that the camera can
// circle it at 7 m (a full 360°) without passing through a neighbour. Rows of four, front row first.
const COLS = 4
const ROWS = Math.ceil(FLEET.length / COLS)
const PITCH_X = 9.6                                   // centre to centre across a row
const PITCH_Z = 13.5                                  // row to row, an aisle between
const PAD_W = 5.0
const PAD_D = 7.4
const LOT_X = (COLS * PITCH_X) / 2
const LOT_Z = ((ROWS - 1) * PITCH_Z) / 2 + PAD_D / 2
const rowZ = (r) => ((ROWS - 1) * PITCH_Z) / 2 - r * PITCH_Z
const colX = (c) => -LOT_X + (c + 0.5) * PITCH_X
const SIDE = LOT_X + 3.6                              // the planting islands at both ends
const paint = new THREE.MeshStandardMaterial({ color: 0xe9e6de, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2 })
const lot = new THREE.Group()
scene.add(lot)
const kerbMatEarly = new THREE.MeshStandardMaterial({ map: concreteMap, color: 0xb4b0a8, roughness: 0.85 })
const boxwoodMat = new THREE.MeshStandardMaterial({ map: grassMap, color: 0x8aa874, roughness: 1 })

const back = LOT_Z + 4.6
// the grounds: a lawn all round, the lot's asphalt, and a drive out to the road on the right
const lawn = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: lawnMap, roughness: 1 }))
lawn.rotation.x = -Math.PI / 2
lawn.position.y = -0.02
lawn.receiveShadow = true
lot.add(lawn)
const asphalt = new THREE.MeshStandardMaterial({ map: asphaltMap, roughnessMap: asphaltRough, roughness: 0.92 })
const LOT_W = 2 * SIDE + 3
const LOT_D = 2 * back + 3
asphaltMap.repeat.set(LOT_W / 6, LOT_D / 6)
asphaltRough.repeat.set(LOT_W / 3, LOT_D / 3)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(LOT_W, LOT_D), asphalt)
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
lot.add(ground)
const drive = new THREE.Mesh(new THREE.PlaneGeometry(200, 7), asphalt.clone())
drive.material.map = asphaltMap.clone()
drive.material.map.repeat.set(200 / 6, 7 / 6)
drive.rotation.x = -Math.PI / 2
drive.position.set(LOT_W / 2 + 100, -0.005, 0)
drive.receiveShadow = true
lot.add(drive)

// the showroom behind the far row: a long glass pavilion under a thin roof, lit inside at dusk
const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1b2127, metalness: 0.1, roughness: 0.06, envMapIntensity: 1.4, transparent: true, opacity: 0.82 })
const roofMat = new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.7 })
const inside = new THREE.MeshStandardMaterial({ color: 0x2a2622, emissive: 0xffd2a0, emissiveIntensity: 0, roughness: 0.9 })
const SHOW_W = LOT_W - 2
const SHOW_D = 9
const SHOW_H = 4.6
const showZ = -(back + 1.6 + SHOW_D / 2)
{
  const core = new THREE.Mesh(new THREE.BoxGeometry(SHOW_W - 1.2, SHOW_H - 0.2, SHOW_D - 1.6), inside)
  core.position.set(0, SHOW_H / 2, showZ - 0.3)
  core.receiveShadow = true
  const glass = new THREE.Mesh(new THREE.BoxGeometry(SHOW_W - 0.6, SHOW_H, SHOW_D - 0.8), glassMat)
  glass.position.set(0, SHOW_H / 2, showZ)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(SHOW_W + 2.4, 0.45, SHOW_D + 2.4), roofMat)
  roof.position.set(0, SHOW_H + 0.22, showZ)
  roof.castShadow = roof.receiveShadow = true
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(SHOW_W + 2.4, 0.12, SHOW_D + 2.4), roofMat)
  plinth.position.set(0, 0.06, showZ)
  plinth.receiveShadow = true
  lot.add(core, glass, roof, plinth)
  const mull = new THREE.BoxGeometry(0.08, SHOW_H, 0.08)
  const mullMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.4, metalness: 0.7 })
  for (let x = -SHOW_W / 2 + 0.3; x <= SHOW_W / 2 - 0.3; x += 2.4) {
    const m = new THREE.Mesh(mull, mullMat)
    m.position.set(x, SHOW_H / 2, showZ + SHOW_D / 2 - 0.4)
    m.castShadow = true
    lot.add(m)
  }
  // the company's name along the front of the roof
  const sign = canvasTex(2048, 64, (g, w, h) => {
    g.fillStyle = '#d9d4ca'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#26231f'
    g.font = '500 44px Didot, "Bodoni 72", serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText((company.brand.mark ?? company.brand.name).toUpperCase().split('').join(' '), w / 2, h / 2 + 3)
  })
  const fascia = new THREE.Mesh(new THREE.PlaneGeometry(SHOW_W + 2.4, 0.45), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.7 }))
  fascia.position.set(0, SHOW_H + 0.22, showZ + SHOW_D / 2 + 1.21)
  lot.add(fascia)
}

function strip(w, d, x, z, mat = paint, y = 0.004) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat)
  m.rotation.x = -Math.PI / 2
  m.position.set(x, y, z)
  m.receiveShadow = true
  lot.add(m)
  return m
}
// the pads: polished stone, a little raised, with a warm LED line round the edge that comes up at dusk
const padTex = canvasTex(256, 256, (g, w, h) => speckle(g, w, h, '#a8a39a', 9000, 0.08, 1.2))
const padMat = new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.3, envMapIntensity: 0.9 })
const ledMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffeedd, emissiveIntensity: 0.2 })
const padGeo = new THREE.BoxGeometry(PAD_W, 0.08, PAD_D)
const ledX = new THREE.BoxGeometry(PAD_W - 0.3, 0.012, 0.05)
const ledZ = new THREE.BoxGeometry(0.05, 0.012, PAD_D - 0.3)
const planterGeo = new THREE.BoxGeometry(1.3, 0.2, 3.4)
const boxwoodGeo = (() => {
  const g = new THREE.BoxGeometry(1.0, 0.5, 3.1, 6, 3, 12)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.96 + (rand() - 0.5) * 0.03, p.getY(i) + (rand() - 0.5) * 0.03, p.getZ(i))
  g.computeVertexNormals()
  return g
})()
function pad(x, z) {
  const m = new THREE.Mesh(padGeo, padMat)
  m.position.set(x, 0.04, z)
  m.receiveShadow = true
  lot.add(m)
  for (const s of [-1, 1]) {
    const a = new THREE.Mesh(ledX, ledMat)
    a.position.set(x, 0.085, z + s * (PAD_D / 2 - 0.15))
    const b = new THREE.Mesh(ledZ, ledMat)
    b.position.set(x + s * (PAD_W / 2 - 0.15), 0.085, z)
    lot.add(a, b)
  }
}
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) pad(colX(c), rowZ(r))
  // low clipped boxwood between the pads, towards the back, so the side of each car stays in view
  for (let c = 1; c < COLS; c++) {
    const x = -LOT_X + c * PITCH_X
    const z = rowZ(r) - PAD_D / 2 + 1.9
    const k = new THREE.Mesh(planterGeo, kerbMatEarly)
    k.position.set(x, 0.1, z)
    k.castShadow = k.receiveShadow = true
    const b = new THREE.Mesh(boxwoodGeo, boxwoodMat)
    b.position.set(x, 0.42, z)
    b.castShadow = b.receiveShadow = true
    lot.add(k, b)
  }
}
// dashed lines down the middle of each aisle
for (let r = 0; r < ROWS - 1; r++) {
  const z = rowZ(r) - PITCH_Z / 2
  for (let x = -LOT_X; x < LOT_X; x += 3) if (Math.abs(x + 0.7) > 6) strip(1.4, 0.12, x + 0.7, z)
}
const markTex = canvasTex(1024, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h)
  g.fillStyle = 'rgba(233,230,222,0.9)'
  g.font = '500 150px Didot, "Bodoni 72", serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const t = (company.brand.mark ?? company.brand.name).toUpperCase().split('').join(String.fromCharCode(8202))
  g.fillText(t, w / 2, h / 2 + 8, w - 40)
})
const markMat = new THREE.MeshStandardMaterial({ map: markTex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 })
for (let r = 0; r < ROWS - 1; r++) strip(9, 2.25, 0, rowZ(r) - PITCH_Z / 2, markMat, 0.005)

// kerbed planting islands round the lot, palms and clipped hedges
const kerbMat = kerbMatEarly
const grassMat = new THREE.MeshStandardMaterial({ map: grassMap, roughness: 1 })
const hedgeMat = new THREE.MeshStandardMaterial({ map: grassMap, color: 0x7f9a6a, roughness: 1 })
function island(w, d, x, z) {
  const k = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), kerbMat)
  k.position.set(x, 0.08, z)
  k.castShadow = k.receiveShadow = true
  const g = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.17, d - 0.3), grassMat)
  g.position.set(x, 0.09, z)
  g.receiveShadow = true
  lot.add(k, g)
}
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7d7262, roughness: 1 })
const frondMat = new THREE.MeshStandardMaterial({ map: frondTex, alphaTest: 0.4, roughness: 0.85, side: THREE.DoubleSide })
const frondGeo = (() => {
  // one frond: a long narrow leaf that arcs down from the crown
  const g = new THREE.PlaneGeometry(1.5, 3.4, 1, 10)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 1.7                     // 0 … 3.4 along the leaf
    p.setX(i, p.getX(i) * (0.35 + 0.65 * Math.sin(Math.min(1, (y / 3.4) * 1.15) * Math.PI)))
    p.setZ(i, -0.09 * y * y)                     // droop
    p.setY(i, y)
  }
  g.rotateX(-Math.PI / 2 + 0.35)
  g.computeVertexNormals()
  return g
})()
function palm(x, z, h = 7 + rand() * 2.5) {
  const p = new THREE.Group()
  const lean = (rand() - 0.5) * 0.12
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.24, h, 10, 6), trunkMat)
  trunk.position.y = h / 2
  trunk.castShadow = true
  p.add(trunk)
  const crown = new THREE.Group()
  crown.position.y = h
  for (let i = 0; i < 14; i++) {
    const f = new THREE.Mesh(frondGeo, frondMat)
    f.rotation.order = 'YXZ'
    f.rotation.y = (i / 14) * Math.PI * 2 + rand() * 0.3
    f.rotation.x = (rand() - 0.5) * 0.5 + (i % 2 ? -0.35 : 0.15)
    f.castShadow = true
    crown.add(f)
  }
  p.add(crown)
  p.position.set(x, 0.17, z)
  p.rotation.z = lean
  p.rotation.y = rand() * 6
  lot.add(p)
}
function hedge(w, x, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.9, 6, 2, 2), hedgeMat)
  const pos = m.geometry.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + (rand() - 0.5) * 0.06)
  m.geometry.computeVertexNormals()
  m.position.set(x, 0.62, z)
  m.castShadow = m.receiveShadow = true
  lot.add(m)
}
for (const s of [-1, 1]) {
  island(2 * SIDE + 2.6, 2.6, 0, s * back)
  hedge(2 * SIDE, 0, s * (back + 0.5))
  // palms along the showroom side; the near side keeps a hedge only, so nothing stands in front of the cars
  if (s < 0) for (let x = -SIDE + 2; x <= SIDE - 2; x += 7.5) palm(x + (rand() - 0.5), s * (back - 0.4))
  island(2.6, 2 * back + 2.6, s * SIDE, 0)
  // side palms stand level with the aisles, not the cars, so an orbit round an end car stays clear
  for (let r = 0; r <= ROWS; r++) palm(s * SIDE, rowZ(0) + PITCH_Z / 2 - r * PITCH_Z)
}
// beyond the near hedge: a loose line of palms on the lawn, for depth when looking across the lot
for (let x = -55; x <= 55; x += 7 + rand() * 4) palm(x, back + 9 + rand() * 6, 8 + rand() * 3)
for (let z = -40; z <= 40; z += 8 + rand() * 4) if (Math.abs(z) > 6) palm(-SIDE - 10 - rand() * 6, z, 8 + rand() * 3)
// lamp posts: dark steel by day, lit at dusk
const lampMat = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.5, metalness: 0.6 })
const lampHead = new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xffd9a0, emissiveIntensity: 0 })
const lamps = []
// in the gaps between four pads, level with the aisles: clear of every orbit
const lampAt = []
for (let r = 0; r < ROWS - 1; r++) for (const x of [-PITCH_X, PITCH_X]) lampAt.push([x, rowZ(r) - PITCH_Z / 2])
for (const [x, z] of lampAt) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 7.5, 8), lampMat)
  pole.position.set(x, 3.75, z)
  pole.castShadow = true
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.35), lampHead)
  head.position.set(x, 7.5, z)
  lot.add(pole, head)
  const l = new THREE.SpotLight(0xffd6a0, 0, 34, 1.15, 0.7, 1.5)
  l.position.set(x, 7.4, z)
  l.target.position.set(x, 0, z)
  lot.add(l, l.target)
  lamps.push(l)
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
  const row = Math.floor(bay / COLS)
  const col = row % 2 ? COLS - 1 - (bay % COLS) : bay % COLS       // alternate rows run back the other way, so a tour snakes
  const x = colX(col)
  const z = rowZ(row)
  const g = new THREE.Group()
  g.position.set(x, 0.08, z)                  // on its pad, nose towards the arriving camera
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
  const num = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshStandardMaterial({ map: bayNumber(bay + 1, !v.model3d), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 }))
  num.rotation.x = -Math.PI / 2
  num.position.set(x, 0.086, z + PAD_D / 2 - 0.62)
  lot.add(num)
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
function fixPaint(m) {
  if (!m.isMeshStandardMaterial) return m
  const n = m.clone()
  // The scans double the specular and bake the paint nearly mirror-smooth: normal specular, half the
  // baked metalness and a floor under the roughness, so the colour reads instead of the sky's reflection.
  if (n.isMeshPhysicalMaterial) {
    n.specularColor.setRGB(1, 1, 1)
    n.specularIntensity = 1
  }
  n.metalness *= 0.5
  n.envMapIntensity = 1
  n.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, 0.28);')
  }
  n.customProgramCacheKey = () => 'carpaint'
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
    o.material = Array.isArray(o.material) ? o.material.map(fixPaint) : fixPaint(o.material)
    o.castShadow = true
    o.receiveShadow = false
  })
  const box = new THREE.Box3().setFromObject(model)
  model.position.y -= box.min.y
  box.getSize(c.size)
  c.model = model
  c.g.add(model)
  c.hit.scale.set(c.size.x / 2.3, c.size.y / 1.6, c.size.z / 4.9)
  c.hit.position.y = c.size.y / 2
  addLights(c)
  // the reveal: the cover lifts and fades as the car arrives
  c.cloth.material.transparent = true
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
const view = { mode: 'scroll', s: 0, sTarget: 0, index: 0, az: 0.55, polar: 1.2, dist: 7.2, azT: 0.55, polarT: 1.2, distT: 7.2, interior: false, lookAz: 0, lookUp: -0.08, fov: 62 }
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
  // from high above, turning slightly, down to a low look across the whole lot
  const e = ease(Math.min(1, Math.max(0, t)))
  const a = (portrait() ? -0.22 : -0.5) * (1 - e)
  const r = THREE.MathUtils.lerp(portrait() ? 50 : 62, portrait() ? 52 : 40, e)
  const h = THREE.MathUtils.lerp(portrait() ? 140 : 108, portrait() ? 30 : 19, e)
  pos.set(Math.sin(a) * r, h, Math.cos(a) * r)
  // at the top the lot sits right of the title (on a phone, below it); it centres as the camera comes down
  const off = (1 - e) * (portrait() ? 1 : 1)
  look.set(portrait() ? -8 * off : -36 * off, THREE.MathUtils.lerp(0, 0.6, e), THREE.MathUtils.lerp(-3, 0, e) + (portrait() ? 36 * off : 0))
}
function carPose(c, pos, look, az = 0.6, polar = 1.22, dist = portrait() ? 9.8 : 7.4) {
  const a = c.yaw + az
  look.copy(c.g.position)
  look.y = c.size.y * 0.42
  // with the panel open on the right (desktop), look a little to the right of the car so it sits left of centre
  pos.set(look.x + Math.sin(a) * Math.sin(polar) * dist, look.y + Math.cos(polar) * dist, look.z + Math.cos(a) * Math.sin(polar) * dist)
  if (!portrait() && !SHOT) {
    fwd.subVectors(look, pos).normalize()
    side.crossVectors(fwd, camera.up).normalize()
    look.addScaledVector(side, dist * 0.17)
  }
  if (portrait()) look.y -= 0.9                        // the bottom sheet covers the lower part of the screen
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
    pos.y += Math.sin(f * Math.PI) * 1.2               // rise a little between cars
  }
}
function desired(pos, look) {
  if (view.mode === 'car') {
    const c = cars[view.index]
    if (view.interior && c.v.interior360) {
      // in the driver's seat, looking where you drag
      seatOf(c, pos)
      const a = c.yaw + view.lookAz
      look.set(pos.x + Math.sin(a) * Math.cos(view.lookUp), pos.y + Math.sin(view.lookUp), pos.z + Math.cos(a) * Math.cos(view.lookUp))
      return
    }
    if (view.interior) {
      // through the open driver's window (left-hand drive: the car's left, +x)
      pos.set(c.size.x * 0.5 + 1.15, c.size.y * 0.95, -0.15).applyAxisAngle(camera.up, c.yaw).add(c.g.position)
      look.set(0.1, c.size.y * 0.55, 0.45).applyAxisAngle(camera.up, c.yaw).add(c.g.position)
      return
    }
    carPose(c, pos, look, view.az, view.polar, view.dist)
    return
  }
  const s = view.s
  if (s <= 1) return aerial(s, pos, look)
  if (s < 2) {
    aerial(1, pos, look)
    tourPose(0, blendPos, blendLook)
    const f = ease(s - 1)
    pos.lerp(blendPos, f)
    look.lerp(blendLook, f)
    return
  }
  tourPose(s - 2, pos, look)
}
function focusCar() {
  if (view.mode === 'car') return cars[view.index]
  return view.s >= 1.55 ? cars[Math.max(0, Math.min(N - 1, Math.round(view.s - 2)))] : null
}

/* ------------------------------------------------------------------ input */

const VIEWS = { front: [0, 1.13, 6.8], side: [Math.PI / 2, 1.3, 7.0], rear: [Math.PI, 1.28, 6.8], three: [0.62, 1.1, 7.4] }
function setView(name) {
  view.interior = name === 'interior'
  if (view.interior) {
    const c = cars[view.index]
    view.lookAz = 0
    view.lookUp = -0.08
    if (c.v.interior360) panoFor(c)
    note(c.v.interior360 ? 'Inside the car: drag to look around, scroll or pinch to zoom.'
      : c.v.photos?.length ? 'Interior photos are in View details.'
      : 'The 3D scan shows the outside of the car; the company adds a 360° interior photo from its dashboard.')
  }
  const v = VIEWS[name]
  if (v) {
    // turn the short way round
    let a = v[0]
    while (a - view.azT > Math.PI) a -= Math.PI * 2
    while (view.azT - a > Math.PI) a += Math.PI * 2
    ;[view.azT, view.polarT, view.distT] = [a, v[1], v[2] * (portrait() ? 1.3 : 1)]
  }
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)))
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
function enterCar(i, viewName = 'three') {
  tag.hidden = true
  hovered = null
  view.mode = 'car'
  view.index = (i + N) % N
  const c = cars[view.index]
  // start the orbit from wherever the camera is now, so the move into the car view is one continuous turn
  const rel = tmpA.subVectors(camPos, c.g.position)
  view.az = Math.atan2(rel.x, rel.z) - c.yaw
  view.azT = view.az
  setView(viewName)
  document.body.classList.add('car-mode')
  UI.showCar(c.v)
  $('#count').textContent = `${view.index + 1} / ${N}`
  pump()
}
function leaveCar(toS = 1) {
  view.mode = 'scroll'
  view.interior = false
  view.sTarget = toS
  view.s = Math.max(view.s, 1)
  document.body.classList.remove('car-mode')
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', 'false'))
}
function selectById(id, { quiet } = {}) {
  const i = cars.findIndex((c) => c.v.id === id)
  if (i < 0) return
  if (quiet && view.mode !== 'car') {
    view.sTarget = 2 + i
    return
  }
  enterCar(i, view.interior ? 'three' : 'three')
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
const inCabin = () => view.mode === 'car' && view.interior && Boolean(cars[view.index].v.interior360)
const dialogOpen = () => Boolean(document.querySelector('dialog[open]'))
addEventListener('wheel', (e) => {
  if (dialogOpen() || e.target.closest('.panel')) return
  e.preventDefault()
  const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
  if (view.mode === 'car') {
    if (inCabin()) view.fov = Math.max(30, Math.min(80, view.fov * (1 + d * 0.001)))
    else {
      view.distT = Math.max(3.4, Math.min(16, view.distT * (1 + d * 0.0012)))
      view.interior = false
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
    else if (drag.pinch) view.distT = Math.max(3.4, Math.min(16, view.distT * (drag.pinch / d)))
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
    view.interior = false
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

document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => {
  const c = focusCar() ?? cars[0]
  if (view.mode !== 'car') enterCar(c.i, b.dataset.view)
  else setView(b.dataset.view)
}))
$('#btn-fleet').onclick = () => leaveCar(1)
$('#prev').onclick = () => (view.mode === 'car' ? enterCar(view.index - 1) : nudge(-1))
$('#next').onclick = () => (view.mode === 'car' ? enterCar(view.index + 1) : nudge(1))
$('#zoom-in').onclick = () => (view.distT = Math.max(3.4, view.distT * 0.8))
$('#zoom-out').onclick = () => (view.distT = Math.min(16, view.distT * 1.25))

/* ------------------------------------------------------------------ day and dusk */

const DAY = { sun: [0xffe2b8, 3.1], dir: [-28, 30, 22], hemi: [0xdce6ff, 0x3a3128, 0.55], env: 0.55, bg: 0x9fa4a6, fog: [0x9fa4a6, 150, 480], exp: 1.0, lamps: 0, cars: false }
const DUSK = { sun: [0xff9a5c, 0.55], dir: [-40, 8, 18], hemi: [0x34405e, 0x120e0c, 0.35], env: 0.16, bg: 0x141824, fog: [0x141824, 110, 340], exp: 1.15, lamps: 60, cars: true }
let night = params.get('night') === '1'
function lighting() {
  const L = night ? DUSK : DAY
  sun.color.set(L.sun[0])
  sun.intensity = L.sun[1]
  sun.position.set(...L.dir)
  hemi.color.set(L.hemi[0])
  hemi.groundColor.set(L.hemi[1])
  hemi.intensity = L.hemi[2]
  scene.environmentIntensity = L.env
  scene.background = new THREE.Color(L.bg)
  scene.fog = new THREE.Fog(...L.fog)
  renderer.toneMappingExposure = L.exp
  for (const l of lamps) l.intensity = L.lamps
  lampHead.emissiveIntensity = night ? 3 : 0
  ledMat.emissiveIntensity = night ? 2.4 : 0.15
  inside.emissiveIntensity = night ? 0.9 : 0.05
  for (const c of cars) c.lights.visible = L.cars && c.state !== 'pending'
  const b = $('#btn-light')
  b.textContent = night ? 'Day' : 'Night'
  b.setAttribute('aria-pressed', String(night))
}
$('#btn-light').onclick = () => {
  night = !night
  lighting()
}
lighting()

/* ------------------------------------------------------------------ the loop */

const timer = new THREE.Timer()
const hero = $('#hero')
const viewbar = $('#viewbar')
let shown = null
let first = true
function frame() {
  timer.update()
  const dt = Math.min(0.05, timer.getDelta())
  const k = 1 - Math.exp(-dt * (view.mode === 'car' ? 4.5 : 3.2))
  view.s += (view.sTarget - view.s) * k
  view.az += (view.azT - view.az) * k * 1.3
  view.polar += (view.polarT - view.polar) * k * 1.3
  view.dist += (view.distT - view.dist) * k * 1.3
  desired(wantPos, wantLook)
  if (first) {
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
  const tex = cabin && view.interior ? panoFor(cabin) : null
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
  const fov = o > 0.5 ? view.fov : touch && portrait() ? 50 : 38
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * k
    camera.updateProjectionMatrix()
  }
  // the sun and its shadow follow what you look at, so shadows stay sharp close up
  const L = night ? DUSK : DAY
  const span = view.mode === 'car' || view.s > 1.6 ? 16 : 48     // a tight shadow close to a car, the whole lot from the air
  if (sun.shadow.camera.right !== span) {
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span })
    sun.shadow.camera.updateProjectionMatrix()
  }
  sun.target.position.set(camLook.x, 0, camLook.z)
  sun.position.set(camLook.x + L.dir[0], L.dir[1], camLook.z + L.dir[2])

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

  hero.classList.toggle('gone', view.mode === 'car' || view.s > 0.12)
  const f = focusCar()
  if (f !== shown) {
    shown = f
    UI.showCar(f?.v ?? null)
    if (f) $('#count').textContent = `${f.i + 1} / ${N}`
  }
  viewbar.hidden = Boolean(SHOT) || (view.mode !== 'car' && view.s < 0.9)
  viewbar.classList.toggle('no-car', !f)
  placeTag()
  renderer.render(scene, camera)
  if (SHOT && toLoad.every((c) => c.state === 'in' || c.state === 'failed') && view.mode === 'car' && Math.abs(view.az - view.azT) < 0.002) window.__shot = true
  requestAnimationFrame(frame)
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.fov = touch && portrait() ? 50 : 38
  camera.updateProjectionMatrix()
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
