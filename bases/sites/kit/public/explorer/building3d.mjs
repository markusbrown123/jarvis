// Draws a building spec (building.mjs) with Three.js, procedurally: no images, no network, no paid calls.
// Loaded on demand by the explorer when property.json carries `hero.model`; Three is the vendored copy beside it.
import * as THREE from './vendor/three.module.min.js'
import { heroCamera, outlineRuns, villaArc, rng } from './building.mjs'

const V3 = THREE.Vector3
const hex = (c) => new THREE.Color(c)
const lerp = (a, b, t) => a + (b - a) * t
const polar = (r, t) => [r * Math.sin(t), r * Math.cos(t)]

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

const ROWS = 8
const CELL = 64
function windowAtlas(seed) {
  const r = rng(seed)
  const bays = 4
  const W = CELL * bays
  const H = CELL * ROWS
  const albedo = document.createElement('canvas')
  albedo.width = W
  albedo.height = H
  const emis = document.createElement('canvas')
  emis.width = W
  emis.height = H
  const a = albedo.getContext('2d')
  const e = emis.getContext('2d')
  e.fillStyle = '#000'
  e.fillRect(0, 0, W, H)
  for (let row = 0; row < ROWS; row++) {
    const y0 = (ROWS - 1 - row) * CELL
    const density = (row + 0.4) / ROWS
    for (let c = 0; c < bays; c++) {
      const x0 = c * CELL
      const g = a.createLinearGradient(0, y0, 0, y0 + CELL)
      g.addColorStop(0, '#46607a')
      g.addColorStop(0.55, '#243649')
      g.addColorStop(1, '#16212d')
      a.fillStyle = g
      a.fillRect(x0, y0, CELL, CELL)
      a.fillStyle = '#0d141b'
      a.fillRect(x0, y0 + CELL - 7, CELL, 7)
      a.fillStyle = '#0d141b'
      a.fillRect(x0, y0, CELL, 3)
      a.fillStyle = '#1b242c'
      a.fillRect(x0, y0, 3, CELL)
      const lit = r() < density
      if (!lit) continue
      const kind = r()
      const x = x0 + 4
      const w = CELL - 5
      const top = y0 + 4
      const hh = CELL - 12
      const g2 = e.createLinearGradient(0, top, 0, top + hh)
      if (kind < 0.12) {
        g2.addColorStop(0, '#5f8bff')
        g2.addColorStop(1, '#2a4ea8')
      } else if (kind < 0.55) {
        g2.addColorStop(0, '#ffe2a8')
        g2.addColorStop(1, '#ffb45e')
      } else {
        g2.addColorStop(0, '#ffd08a')
        g2.addColorStop(1, '#e8893c')
      }
      e.fillStyle = g2
      e.fillRect(x, top, w, hh)
      // blinds, a lamp, furniture: so a lit bay reads as a room
      if (r() < 0.5) {
        e.fillStyle = 'rgba(0,0,0,.55)'
        e.fillRect(x, top, w, Math.round(hh * (0.2 + r() * 0.35)))
      }
      e.fillStyle = 'rgba(0,0,0,.5)'
      const fx = x + 4 + r() * (w - 22)
      e.fillRect(fx, top + hh - 13, 10 + r() * 14, 13)
      if (r() < 0.35) e.fillRect(x + w - 8, top + 8, 3, hh - 8)
    }
  }
  const map = new THREE.CanvasTexture(albedo)
  map.colorSpace = THREE.SRGBColorSpace
  const emissiveMap = new THREE.CanvasTexture(emis)
  emissiveMap.colorSpace = THREE.SRGBColorSpace
  for (const t of [map, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.ClampToEdgeWrapping
    t.anisotropy = 8
  }
  return { map, emissiveMap, bayWidth: 1.95, bays }
}

function concreteTex() {
  const tex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8b8984'
    g.fillRect(0, 0, w, h)
    const r = rng(3)
    const plank = 32
    for (let y = 0; y < h; y += plank) {
      const tone = 128 + Math.floor((r() - 0.5) * 22)
      g.fillStyle = `rgb(${tone + 8},${tone + 6},${tone})`
      g.fillRect(0, y, w, plank - 2)
      g.fillStyle = 'rgba(40,38,34,.55)'
      g.fillRect(0, y + plank - 2, w, 2)
      g.fillStyle = 'rgba(40,38,34,.25)'
      g.fillRect(Math.floor(r() * w), y, 2, plank - 2)
      for (let k = 0; k < 90; k++) {
        g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.07)'
        g.fillRect(r() * w, y + r() * plank, 1 + r() * 14, 1)
      }
    }
  }, { repeat: true })
  return tex
}

function stoneTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#9a8a6b'
    g.fillRect(0, 0, w, h)
    const r = rng(9)
    for (let y = 0, row = 0; y < h; y += 32, row++) {
      let x = (row % 2) * 24
      while (x < w) {
        const bw = 40 + r() * 44
        const t = 150 + Math.floor((r() - 0.5) * 40)
        g.fillStyle = `rgb(${t},${t - 14},${t - 38})`
        g.fillRect(x + 1, y + 1, bw - 2, 30)
        g.fillStyle = 'rgba(0,0,0,.35)'
        g.fillRect(x, y, bw, 2)
        g.fillRect(x, y, 2, 32)
        x += bw
      }
    }
  }, { repeat: true })
}

function rippleNormal() {
  const N = 256
  const h = new Float32Array(N * N)
  const r = rng(21)
  const waves = Array.from({ length: 9 }, () => ({ kx: Math.floor(r() * 6) + 1, kz: Math.floor(r() * 6) + 1, p: r() * 6.28, a: 0.4 + r() }))
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0
    for (const w of waves) v += Math.sin(((x * w.kx + y * w.kz) / N) * 6.2832 + w.p) * w.a
    h[y * N + x] = v
  }
  const data = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]
    const dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]
    const l = Math.hypot(dx * 0.22, dy * 0.22, 1)
    const i = (y * N + x) * 4
    data[i] = ((-dx * 0.22) / l) * 127 + 128
    data[i + 1] = ((-dy * 0.22) / l) * 127 + 128
    data[i + 2] = (1 / l) * 127 + 128
    data[i + 3] = 255
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.needsUpdate = true
  return t
}

// ---------------------------------------------------------------- geometry helpers
/** A parametric grid: fn(u, v) -> [x, y, z], uv(u, v) -> [s, t]; normals from the winding (materials are double sided). */
function grid(fn, nu, nv, uv) {
  const pos = []
  const uvs = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu
    const v = j / nv
    pos.push(...fn(u, v))
    uvs.push(...(uv ? uv(u, v) : [u, v]))
  }
  const idx = []
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i
    const b = a + 1
    const c = a + nu + 1
    const d = c + 1
    idx.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function merge(geos) {
  const pos = []
  const uvs = []
  const nor = []
  const idx = []
  let off = 0
  for (const g of geos) {
    const p = g.attributes.position
    const u = g.attributes.uv
    const n = g.attributes.normal
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i))
      uvs.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0)
      nor.push(n.getX(i), n.getY(i), n.getZ(i))
    }
    const ix = g.index
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + off)
    else for (let i = 0; i < p.count; i++) idx.push(i + off)
    off += p.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  out.setIndex(idx)
  return out
}

const pathLen = (pts, closed) => {
  const cum = [0]
  const n = closed ? pts.length : pts.length - 1
  for (let i = 0; i < n; i++) cum.push(cum[i] + Math.hypot(pts[(i + 1) % pts.length][0] - pts[i][0], pts[(i + 1) % pts.length][1] - pts[i][1]))
  return cum
}

/** A vertical wall along a polyline: y0 and y1 are numbers or functions of the point index. */
function wall(pts, y0, y1, { closed = false, uPer = 3, vPer = 1, vRow } = {}) {
  const p = closed ? [...pts, pts[0]] : pts
  const cum = pathLen(pts, closed)
  const f0 = typeof y0 === 'function' ? y0 : () => y0
  const f1 = typeof y1 === 'function' ? y1 : () => y1
  const n = p.length - 1
  return grid(
    (u, v) => {
      const i = Math.round(u * n)
      return [p[i][0], lerp(f0(i), f1(i), v), p[i][1]]
    },
    n,
    1,
    (u, v) => {
      const i = Math.round(u * n)
      return vRow
        ? [cum[i] / vRow.uPer, vRow.v0 + (vRow.v1 - vRow.v0) * v]
        : [cum[i] / uPer, (lerp(f0(i), f1(i), v)) / vPer]
    },
  )
}

/** A flat polygon at height y (top or bottom cap), triangulated. */
function cap(pts, y, scale = 3) {
  const contour = pts.map(([x, z]) => new THREE.Vector2(x, z))
  const tris = THREE.ShapeUtils.triangulateShape(contour, [])
  const pos = []
  const uvs = []
  for (const [x, z] of pts) {
    pos.push(x, y, z)
    uvs.push(x / scale, z / scale)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(tris.flat())
  g.computeVertexNormals()
  return g
}

/** A flat sector of an annulus: radii rIn..rOut, angles t0..t1, at height y (number or function of angle). */
const arcPlane = (rIn, rOut, t0, t1, y, nu = 60, nv = 4) =>
  grid((u, v) => {
    const t = lerp(t0, t1, u)
    const [x, z] = polar(lerp(rIn, rOut, v), t)
    return [x, typeof y === 'function' ? y(t) : y, z]
  }, nu, nv)

const polySlab = (pts, yb, yt) => merge([wall(pts, yb, yt, { closed: true, uPer: 3, vPer: 1.2 }), cap(pts, yt), cap(pts, yb)])

/** An arc slab: radii inner..outer, angles -phi..phi, top(t) and bottom(t) heights. */
function arcSlab({ inner, outer, phi, top, bottom, steps = 120 }) {
  const surf = (yf) => grid((u, v) => {
    const t = -phi + 2 * phi * u
    const [x, z] = polar(lerp(inner, outer, v), t)
    return [x, yf(t), z]
  }, steps, 4, (u, v) => [(2 * phi * u * outer) / 3, lerp(inner, outer, v) / 3])
  const side = (r, y0f, y1f) => grid((u, v) => {
    const t = -phi + 2 * phi * u
    const [x, z] = polar(r, t)
    return [x, lerp(y0f(t), y1f(t), v), z]
  }, steps, 1, (u, v) => [(2 * phi * u * r) / 3, lerp(y0f(0), y1f(0), v) / 1.2])
  const end = (t) => grid((u, v) => {
    const [x, z] = polar(lerp(inner, outer, u), t)
    return [x, lerp(bottom(t), top(t), v), z]
  }, 2, 1, (u, v) => [lerp(inner, outer, u) / 3, v * 0.4])
  return merge([surf(top), surf(bottom), side(outer, bottom, top), side(inner, bottom, top), end(-phi), end(phi)])
}

// ---------------------------------------------------------------- the scene
export function mountBuilding(canvas, spec, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = spec.kind === 'villa' ? 0.95 : 0.88
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene()
  const skyCols = spec.model.sky.map(hex)
  scene.fog = new THREE.Fog(skyCols[2].clone().lerp(skyCols[1], 0.35), spec.kind === 'villa' ? 260 : 420, spec.kind === 'villa' ? 1500 : 1700)

  const camCfg = heroCamera(spec)
  const camera = new THREE.PerspectiveCamera(camCfg.fov, 16 / 9, 5, 4000)
  camera.position.set(...camCfg.pos)
  camera.lookAt(...camCfg.target)

  // ---- sky and the reflections it gives the glass
  const sunDir = new V3(spec.kind === 'villa' ? 0.35 : -0.55, 0.035, -0.8).normalize()
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    uniforms: { c0: { value: skyCols[0] }, c1: { value: skyCols[1] }, c2: { value: skyCols[2] }, c3: { value: skyCols[3] }, sun: { value: sunDir }, time: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 c0,c1,c2,c3,sun; uniform float time;
      float hash(vec3 p){ p = fract(p*vec3(443.8975,397.2973,491.1871)); p += dot(p.zxy, p.yxz+19.27); return fract(p.x*p.y*p.z); }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(c3, c2, smoothstep(-0.02, 0.1, h));
        col = mix(col, c1, smoothstep(0.08, 0.42, h));
        col = mix(col, c0, smoothstep(0.34, 0.95, h));
        float s = max(dot(d, sun), 0.0);
        col += c3 * pow(s, 16.0) * 0.55 + vec3(1.0,0.72,0.5) * pow(s, 220.0) * 0.8;
        float star = step(0.9965, hash(floor(d*320.0))) * smoothstep(0.35, 0.7, h);
        col += vec3(star) * 0.7;
        if (h < 0.0) col = mix(c3, c2, smoothstep(-0.3, 0.0, h)) * 0.6;
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 24), skyMat)
  sky.renderOrder = -10
  scene.add(sky)
  const pm = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat.clone()))
  const envTex = pm.fromScene(envScene, 0.02).texture
  scene.environment = envTex
  scene.environmentIntensity = spec.kind === 'villa' ? 0.95 : 1.1

  scene.add(new THREE.HemisphereLight(skyCols[1].clone().lerp(skyCols[2], 0.4), 0x1a2230, 0.55))
  const sun = new THREE.DirectionalLight(hex('#ffb785'), spec.kind === 'villa' ? 1.6 : 1.25)
  sun.position.copy(sunDir.clone().multiplyScalar(-1).multiplyScalar(-300))
  scene.add(sun)
  const fill = new THREE.DirectionalLight(hex('#6d86c9'), 0.35)
  fill.position.set(camCfg.pos[0] * 0.5, 120, camCfg.pos[2])
  scene.add(fill)

  // ---- materials
  const atlas = windowAtlas(spec.model.seed)
  const concrete = new THREE.MeshStandardMaterial({ map: concreteTex(), roughness: 0.88, metalness: 0, color: 0xd2cfc9, side: THREE.DoubleSide })
  concrete.map.repeat.set(1, 1)
  const stone = new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
  const glassBase = () => new THREE.MeshStandardMaterial({ map: atlas.map, emissiveMap: atlas.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.25, metalness: 0.55, roughness: 0.16, envMapIntensity: 1.25, side: THREE.DoubleSide })
  const railGlass = new THREE.MeshStandardMaterial({ color: 0xbfe0ee, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 })
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9cdd0, metalness: 0.9, roughness: 0.28 })
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1c2024, metalness: 0.7, roughness: 0.4 })
  const led = new THREE.MeshBasicMaterial({ color: hex(spec.model.led), toneMapped: false })
  const warm = new THREE.MeshBasicMaterial({ color: hex('#ffc98a'), toneMapped: false })

  const root = new THREE.Group()
  scene.add(root)
  const levelMats = new Map()
  const glassFor = (level, row, dim = 1) => {
    const m = glassBase()
    m.userData.base = 1.25 * dim
    m.emissiveIntensity = m.userData.base
    m.userData.row = row
    levelMats.set(level, m)
    return m
  }
  const rowUV = (row) => ({ uPer: atlas.bayWidth * atlas.bays, v0: (row + 0.04) / ROWS, v1: (row + 0.96) / ROWS })
  const tube = (pts, r, mat, closed = false, y = 0) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z], i) => new V3(x, typeof y === 'function' ? y(i) : y, z)), closed, 'catmullrom', 0.05)
    return new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, pts.length * 2), r, 5, closed), mat)
  }
  const mesh = (g, m, parent = root) => {
    const o = new THREE.Mesh(g, m)
    parent.add(o)
    return o
  }
  const rail = (run, yBase, h = 1.1, parent = root) => {
    mesh(wall(run, yBase, yBase + h), railGlass, parent)
    parent.add(tube(run, 0.035, steel, false, yBase + h))
  }

  let tickers = []
  let reflectionOf = null

  // ============================================================== tower
  function buildTower() {
    const g = new THREE.Group()
    root.add(g)
    const waterY = -1.2
    for (const lv of spec.levels) {
      const row = Math.min(ROWS - 1, Math.max(0, Math.round(lv.lit * (ROWS - 1))))
      mesh(polySlab(lv.slab, lv.y0, lv.y0 + lv.slabT), concrete, g)
      const lobby = lv.kind === 'lobby'
      const gm = glassFor(lv.level, lobby ? 7 : row, lobby ? 1.5 : 1)
      mesh(wall(lv.glass, lv.y0 + lv.slabT, lv.yTop, { closed: true, vRow: rowUV(lobby ? 7 : row) }), gm, g)
      if (lv.sides.length) for (const run of outlineRuns(lv.slab, lv.sides)) rail(run, lv.y0 + lv.slabT, spec.model.balcony.rail, g)
      else if (lv.stepped) rail([...lv.slab, lv.slab[0]], lv.y0 + lv.slabT, 1.1, g)
      if (lv.stepped || lv.kind === 'podium') mesh(wall(lv.slab, lv.y0 - 0.0, lv.y0 + 0.06, { closed: true }), led, g).position.y -= 0.02
    }
    // lobby colonnade and the soft light under the podium roof
    for (const c of spec.lobbyColumns) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, c.y1 - c.y0, 14), concrete)
      col.position.set(c.x, (c.y0 + c.y1) / 2, c.z)
      g.add(col)
    }
    const c = spec.crown
    const roofTop = c.y + c.slabT
    mesh(polySlab(c.outline, c.y, roofTop), concrete, g)
    rail([...c.outline, c.outline[0]], roofTop, 1.1, g)
    const pg = c.pergola
    for (const col of c.columns) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, col.y1 - col.y0, 0.34), concrete)
      m.position.set(col.x, (col.y0 + col.y1) / 2, col.z)
      g.add(m)
    }
    const slats = 11
    for (let i = 0; i < slats; i++) {
      const sx = lerp(pg.x0, pg.x1, i / (slats - 1))
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, pg.z1 - pg.z0 + 0.8), darkSteel)
      b.position.set(sx, c.columns[0].y1 + 0.15, (pg.z0 + pg.z1) / 2)
      g.add(b)
    }
    for (const z of [pg.z0, pg.z1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(pg.x1 - pg.x0 + 0.8, 0.34, 0.34), concrete)
      b.position.set((pg.x0 + pg.x1) / 2, c.columns[0].y1 - 0.1, z)
      g.add(b)
    }
    const p = c.pool
    const pool = new THREE.Mesh(new THREE.BoxGeometry(p.x1 - p.x0, 0.55, p.z1 - p.z0), new THREE.MeshStandardMaterial({ color: 0x38c8d8, emissive: 0x22b8cc, emissiveIntensity: 1.1, roughness: 0.1 }))
    pool.position.set((p.x0 + p.x1) / 2, roofTop + 0.27, (p.z0 + p.z1) / 2)
    g.add(pool)
    const mastH = spec.model.crown.mast ?? 0
    if (mastH) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.5, mastH, 10), steel)
      mast.position.set(c.mastBase.x, roofTop + mastH / 2, c.mastBase.z)
      g.add(mast)
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff4438, toneMapped: false }))
      beacon.position.set(c.mastBase.x, roofTop + mastH + 0.4, c.mastBase.z)
      g.add(beacon)
      tickers.push((t) => (beacon.material.color.setRGB(1, 0.2 + 0.1 * Math.sin(t * 3), 0.18).multiplyScalar(1.2 + 1.1 * (0.5 + 0.5 * Math.sin(t * 3)))))
    }
    // a slim light line under the crown slab and along the podium roof edge
    mesh(wall(c.outline, c.y - 0.01, c.y + 0.1, { closed: true }), led, g)

    // ---- the quay, the water and a skyline across the bay
    const quayZ = 46
    const land = new THREE.Mesh(
      new THREE.BoxGeometry(520, 4, 420),
      new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (cx, w, h) => {
        cx.fillStyle = '#2b2d33'
        cx.fillRect(0, 0, w, h)
        cx.strokeStyle = 'rgba(255,255,255,.07)'
        for (let i = 0; i <= w; i += 32) {
          cx.beginPath()
          cx.moveTo(i, 0)
          cx.lineTo(i, h)
          cx.moveTo(0, i)
          cx.lineTo(w, i)
          cx.stroke()
        }
      }, { repeat: true }), roughness: 0.7 }),
    )
    land.material.map.repeat.set(40, 32)
    land.position.set(0, -2.0, quayZ - 210)
    scene.add(land)
    const quayEdge = new THREE.Mesh(new THREE.BoxGeometry(520, 0.5, 1.2), new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.8 }))
    quayEdge.position.set(0, -0.2, quayZ + 0.4)
    scene.add(quayEdge)
    const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x0b1f33, roughness: 0.06, metalness: 0.15, normalMap: rippleNormal(), envMapIntensity: 1.6, transparent: true, opacity: 0.84 }))
    water.rotation.x = -Math.PI / 2
    water.position.y = waterY
    water.material.normalMap.repeat.set(120, 120)
    water.material.normalScale.set(0.35, 0.35)
    water.renderOrder = 2
    scene.add(water)
    tickers.push((t) => water.material.normalMap.offset.set(t * 0.004, t * 0.002))
    // street lights and trees along the quay
    const r = rng(spec.model.seed + 5)
    const bulb = new THREE.SphereGeometry(0.34, 8, 6)
    const lampsN = 26
    const lamps = new THREE.InstancedMesh(bulb, warm, lampsN)
    const m4 = new THREE.Matrix4()
    for (let i = 0; i < lampsN; i++) {
      m4.makeTranslation(lerp(-110, 110, i / (lampsN - 1)), 4.6, quayZ - 1.5)
      lamps.setMatrixAt(i, m4)
    }
    scene.add(lamps)
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 4.6, 6), darkSteel, lampsN)
    for (let i = 0; i < lampsN; i++) {
      m4.makeTranslation(lerp(-110, 110, i / (lampsN - 1)), 2.3, quayZ - 1.5)
      posts.setMatrixAt(i, m4)
    }
    scene.add(posts)
    const treeN = 16
    const crowns = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x24402d, roughness: 1, emissive: 0x0b1a10 }), treeN)
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 3.2, 6), darkSteel, treeN)
    const pos = new V3()
    const q = new THREE.Quaternion()
    const sc = new V3()
    for (let i = 0; i < treeN; i++) {
      const x = lerp(-70, 70, i / (treeN - 1)) + (r() - 0.5) * 3
      const z = quayZ - 7 - r() * 4
      const s = 2.3 + r() * 1.1
      m4.compose(pos.set(x, 3.6 + s * 0.5, z), q, sc.set(s, s * 1.15, s))
      crowns.setMatrixAt(i, m4)
      m4.makeTranslation(x, 1.6, z)
      trunks.setMatrixAt(i, m4)
    }
    scene.add(crowns, trunks)
    if (spec.model.skyline) {
      const sr = rng(spec.model.seed + 17)
      const skyG = new THREE.Group()
      const darkMat = glassBase()
      darkMat.emissiveIntensity = 0.9
      darkMat.metalness = 0.2
      darkMat.color = hex('#8896aa')
      const place = (x, z, w, d, h, row) => {
        const pts = [[x + w / 2, z + d / 2], [x - w / 2, z + d / 2], [x - w / 2, z - d / 2], [x + w / 2, z - d / 2]]
        const mat = darkMat.clone()
        mesh(wall(pts, 0, h, { closed: true, vRow: rowUV(row) }), mat, skyG)
        mesh(cap(pts, h), concrete, skyG)
      }
      for (let i = 0; i < 26; i++) {
        const side = i % 2 ? 1 : -1
        const x = side * (62 + sr() * 150)
        const z = -70 - sr() * 190
        place(x, z, 14 + sr() * 18, 14 + sr() * 16, 26 + sr() * 70 + (sr() < 0.12 ? 60 : 0), Math.floor(sr() * 6))
      }
      for (let i = 0; i < 14; i++) place(lerp(-300, 300, i / 13) + sr() * 12, -300 - sr() * 80, 24 + sr() * 20, 24, 50 + sr() * 100, Math.floor(sr() * 7))
      scene.add(skyG)
    }
    return { group: g, waterY }
  }

  // ============================================================== villa
  function buildVilla() {
    const m = spec.model
    const g = new THREE.Group()
    root.add(g)
    const { levels, slabs, n } = spec
    // ---- terrain: stepped shelves, the headland and its cliff, painted by slope
    const X0 = -120
    const X1 = 120
    const Z0 = -70
    const Z1 = 90
    const step = 1.25
    const nx = Math.round((X1 - X0) / step)
    const nz = Math.round((Z1 - Z0) / step)
    const tr = rng(m.seed + 2)
    const cols = []
    const terr = grid((u, v) => {
      const x = lerp(X0, X1, u)
      const z = lerp(Z0, Z1, v)
      return [x, spec.terrain(x, z), z]
    }, nx, nz)
    const P = terr.attributes.position
    const N = terr.attributes.normal
    const rock = [hex('#6c6252'), hex('#8c7b62'), hex('#574d42')]
    const grass = hex('#3c5a34')
    const sand = hex('#3a3f46')
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i)
      const slope = 1 - N.getY(i)
      const flat = y > -0.5 && slope < 0.18
      const c = rock[Math.floor(tr() * 3)].clone()
      if (flat && y > spec.shelf - 0.2) c.lerp(grass, 0.8)
      else if (slope < 0.3 && y > 1.5) c.lerp(grass, 0.45 * (1 - slope / 0.3))
      if (y < 1.2) c.lerp(sand, 0.7)
      c.multiplyScalar(0.78 + tr() * 0.3)
      cols.push(c.r, c.g, c.b)
    }
    terr.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
    g.add(new THREE.Mesh(terr, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })))

    // ---- slabs
    spec.slabs.forEach((s, i) => {
      const top = s.wave ? (t) => spec.roofY(t, s.top) : () => s.top
      const bottom = s.wave ? (t) => spec.roofY(t, s.bottom) : () => s.bottom
      mesh(arcSlab({ inner: s.inner, outer: s.outer, phi: s.phi, top, bottom, steps: s.wave ? 140 : 80 }), concrete, g)
      // blue light along the underside edge, and a soft wash on the soffit
      if (i > 0) {
        const arc = villaArc(spec, s.outer - 0.06, s.phi - 0.01, 60).map((a) => a.p)
        mesh(wall(arc, (k) => bottom(-s.phi + (2 * (s.phi - 0.01) * k) / 60) - 0.02, (k) => bottom(-s.phi + (2 * (s.phi - 0.01) * k) / 60) + 0.1), led, g)
        const low = levels[i - 1]
        const wash = arcPlane(low.glassR + 0.4, s.outer - 0.1, -s.phi, s.phi, (t) => bottom(t) - 0.03, 80, 6)
        const wp = wash.attributes.position
        const wc = []
        const ledc = hex(m.led)
        for (let k = 0; k < wp.count; k++) {
          const r = Math.hypot(wp.getX(k), wp.getZ(k))
          const f = Math.pow((r - low.glassR) / (s.outer - low.glassR), 2.2)
          wc.push(ledc.r * f * 0.9, ledc.g * f * 0.9, ledc.b * f * 0.9)
        }
        wash.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3))
        mesh(wash, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), g)
      }
    })

    // ---- the lowest terrace stands on a stone wall set into the cliff
    {
      const s0 = slabs[0]
      const wr = s0.outer - 1.5
      const arc = villaArc(spec, wr, s0.phi, 90).map((a) => a.p)
      const floorY = (k) => {
        const [x, z] = arc[k]
        const rr = Math.hypot(x, z)
        const fx = (x / rr) * (rr + 0.8)
        const fz = (z / rr) * (rr + 0.8)
        return Math.min(spec.terrain(x, z), spec.terrain(fx, fz)) - 1.6
      }
      const wallMesh = wall(arc, floorY, s0.bottom + 0.02, { uPer: 5, vPer: 4 })
      mesh(wallMesh, stone, g)
    }

    // ---- glass, mullions, end walls and balustrades per level
    levels.forEach((lv, i) => {
      const steps = 72
      const arc = villaArc(spec, lv.glassR, lv.phi, steps)
      const row = [3, 5, 2, 6][i % 4]
      const gm = glassFor(lv.level, row, 1.05)
      const topAt = (k) => spec.glassTop(i, arc[k].t) - 0.01
      mesh(wall(arc.map((a) => a.p), lv.floorTop, topAt, { vRow: rowUV(row) }), gm, g)
      // slim steel mullions
      const mull = Math.round((lv.phi * 2 * lv.glassR) / 2.3)
      const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 1, 0.14), darkSteel, mull + 1)
      const mt = new THREE.Matrix4()
      for (let k = 0; k <= mull; k++) {
        const t = -lv.phi + (2 * lv.phi * k) / mull
        const [x, z] = polar(lv.glassR + 0.02, t)
        const h = spec.glassTop(i, t) - lv.floorTop
        mt.compose(new V3(x, lv.floorTop + h / 2, z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), t), new V3(1, h, 1))
        inst.setMatrixAt(k, mt)
      }
      g.add(inst)
      // end walls close the sides of the house
      for (const sgn of [-1, 1]) {
        const t = sgn * lv.phi
        const [bx, bz] = polar(lv.back, t)
        const [fx, fz] = polar(lv.glassR, t)
        mesh(wall([[bx, bz], [fx, fz]], lv.floorTop, spec.glassTop(i, t), { uPer: 3, vPer: 1.2 }), stone, g)
      }
    })
    // balustrades on every terrace edge, glass with a slim rail; the lowest one stops short of the pool
    for (let i = 0; i < n; i++) {
      const s = slabs[i]
      const runs = villaArc(spec, s.outer - 0.1, s.phi - 0.02, 60).map((a) => a.p)
      rail(runs, s.top, 1.1, g)
    }
    // leaning columns under the first cantilever
    for (const c of spec.columns) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(c.r, c.r * 1.2, c.y1 - c.y0, 12), concrete)
      col.position.set(c.x, (c.y0 + c.y1) / 2, c.z)
      g.add(col)
    }
    // the drum
    {
      const d = spec.drum
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r, d.y1 - d.y0, 40, 1), concrete)
      cyl.position.set(d.x, (d.y0 + d.y1) / 2, d.z)
      g.add(cyl)
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(d.r + 0.25, d.r + 0.25, 0.4, 40), concrete)
      lid.position.set(d.x, d.y1 + 0.2, d.z)
      g.add(lid)
      const slit = new THREE.Mesh(new THREE.CylinderGeometry(d.r + 0.02, d.r + 0.02, 0.18, 40, 1, true), warm)
      slit.position.set(d.x, d.y1 - 0.5, d.z)
      g.add(slit)
    }
    // skylight louvres on the roof, set in a frame that sinks into the slab so nothing floats on the wave
    {
      const s = slabs[n]
      const t0 = -0.62 * s.phi
      const t1 = -0.22 * s.phi
      const rr = lerp(s.inner, s.outer, 0.55)
      for (let k = 0; k < 9; k++) {
        const t = lerp(t0, t1, k / 8)
        const [x, z] = polar(rr, t)
        const y = spec.roofY(t, s.top)
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 4.6), darkSteel)
        slat.position.set(x, y + 0.2, z)
        slat.rotation.y = t
        slat.rotation.z = 0.5
        g.add(slat)
      }
    }
    // pool, raised on a dark tiled plinth, infinity edge toward the sea
    {
      const p = spec.pool
      const waterMat = new THREE.MeshStandardMaterial({ color: 0x1ec0d2, emissive: 0x16b0c6, emissiveIntensity: 1.05, roughness: 0.04, metalness: 0, envMapIntensity: 1.6, side: THREE.DoubleSide })
      mesh(arcPlane(p.rIn, p.rOut, p.t0, p.t1, p.y), waterMat, g)
      const inner = Array.from({ length: 61 }, (_, k) => polar(p.rIn, lerp(p.t0, p.t1, k / 60)))
      const outer = Array.from({ length: 61 }, (_, k) => polar(p.rOut, lerp(p.t0, p.t1, k / 60)))
      const tile = new THREE.MeshStandardMaterial({ color: 0x1c2a31, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide })
      mesh(wall(outer, p.base, p.y), tile, g)
      mesh(wall(inner, p.base, p.y + 0.06), new THREE.MeshStandardMaterial({ color: 0xcfc8bb, roughness: 0.7, side: THREE.DoubleSide }), g)
      for (const t of [p.t0, p.t1]) mesh(wall([polar(p.rIn, t), polar(p.rOut, t)], p.base, p.y + 0.06), new THREE.MeshStandardMaterial({ color: 0xcfc8bb, roughness: 0.7, side: THREE.DoubleSide }), g)
      // light on the water: a warm halo on the terrace
      const light = new THREE.PointLight(0x35d0e0, 90, 26, 1.6)
      const [lx, lz] = polar((p.rIn + p.rOut) / 2, (p.t0 + p.t1) / 2)
      light.position.set(lx, p.y + 1.5, lz)
      g.add(light)
    }
    // lawn and boulders on the terrace beside the pool
    {
      const l = spec.lawn
      const lawn = arcPlane(l.rIn, l.rOut, l.t0, l.t1, l.y, 40, 4)
      mesh(lawn, new THREE.MeshStandardMaterial({ color: 0x3f6a34, roughness: 1, side: THREE.DoubleSide }), g)
      const br = rng(m.seed + 33)
      for (const b of spec.boulders) {
        const geo = new THREE.IcosahedronGeometry(b.s, 3)
        const bp = geo.attributes.position
        for (let i = 0; i < bp.count; i++) {
          const f = 0.86 + 0.28 * Math.abs(Math.sin(bp.getX(i) * 2.1 + bp.getZ(i) * 1.7 + b.x)) + (br() - 0.5) * 0.05
          bp.setXYZ(i, bp.getX(i) * f * 1.2, bp.getY(i) * f * 0.8, bp.getZ(i) * f)
        }
        geo.computeVertexNormals()
        const mm = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xb09b78, roughness: 0.95 }))
        mm.position.set(b.x, b.y + b.s * 0.45, b.z)
        mm.rotation.y = br() * 6
        g.add(mm)
      }
    }
    // ---- the sea and the far hills
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.MeshStandardMaterial({ color: 0x0a2236, roughness: 0.05, metalness: 0.1, normalMap: rippleNormal(), envMapIntensity: 1.5 }))
    sea.rotation.x = -Math.PI / 2
    sea.position.y = 0
    sea.material.normalMap.repeat.set(160, 160)
    sea.material.normalScale.set(0.4, 0.4)
    scene.add(sea)
    tickers.push((t) => sea.material.normalMap.offset.set(t * 0.003, t * 0.0015))
    const hr = rng(m.seed + 7)
    for (const [d, h, c] of [[-900, 210, '#3a3560'], [-620, 150, '#2c2a4a'], [-380, 100, '#1f2038']]) {
      const pts = []
      const nn = 90
      for (let k = 0; k <= nn; k++) pts.push([lerp(-1400, 1400, k / nn), (Math.sin(k * 0.37 + d) * 0.4 + Math.sin(k * 0.91) * 0.25 + 0.6) * h * (0.6 + 0.5 * hr())])
      const shape = new THREE.Shape()
      shape.moveTo(-1400, -40)
      for (const [x, y] of pts) shape.lineTo(x, y)
      shape.lineTo(1400, -40)
      const ridge = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: hex(c), fog: true }))
      ridge.position.set(0, 0, d)
      scene.add(ridge)
    }
    return { group: g, waterY: 0 }
  }

  const built = spec.kind === 'tower' ? buildTower() : buildVilla()

  // ---- a mirror image under the water so the tower reads as standing at the quay
  if (spec.kind === 'tower') {
    reflectionOf = built.group.clone(true)
    reflectionOf.scale.y = -1
    reflectionOf.position.y = 2 * built.waterY
    scene.add(reflectionOf)
  }

  // ---- interaction
  let focus = null
  function setFocus(level) {
    focus = level
    for (const [lv, m] of levelMats) {
      const base = m.userData.base
      m.emissiveIntensity = focus == null ? base : lv === focus ? base * 2.1 : base * 0.72
      m.emissive.setHex(lv === focus ? 0xfff0d0 : 0xffffff)
    }
    render()
  }

  // ---- loop
  let raf = 0
  let last = 0
  let t0 = performance.now()
  function render(now = performance.now()) {
    const t = (now - t0) / 1000
    for (const f of tickers) f(t)
    renderer.render(scene, camera)
  }
  function loop(now) {
    raf = requestAnimationFrame(loop)
    if (now - last < 40) return
    last = now
    render(now)
  }
  const api = {
    spec,
    canvas,
    render: () => render(),
    focus: setFocus,
    start() {
      if (!raf && !opts.still) raf = requestAnimationFrame(loop)
    },
    stop() {
      cancelAnimationFrame(raf)
      raf = 0
    },
    resize(w, h) {
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      render()
    },
    snapshot(w, h, type = 'image/jpeg', q = 0.82) {
      const cw = canvas.width
      const ch = canvas.height
      api.resize(w, h)
      const url = canvas.toDataURL(type, q)
      api.resize(cw, ch)
      return url
    },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
    dispose() {
      api.stop()
      renderer.dispose()
    },
  }
  return api
}
