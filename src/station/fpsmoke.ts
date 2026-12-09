import * as THREE from 'three'

/**
 * The smoke off what is in your hands (balcony.tsx HandProps): a thin wisp off the ember that rises laminar,
 * then breaks up and spreads, and the breath out, a soft cloud pushed forward from the mouth that slows,
 * rises and thins. Camera-facing soft sprites from a small noise atlas (no hard edges), moved through a
 * curl-noise field with buoyancy and a drift of air (stronger outdoors), sorted back to front every frame.
 *
 * Two draws keep it right against both the room and the hands (which are drawn after a depth clear): smoke
 * nearer than the front of the hands and what they hold (the caller's `nearCut`) is drawn after them, so a
 * breath out clouds over the fingers; the rest is drawn with the room and tested against its depth, so a
 * wall in front of it hides it and the hands cover it. Everything fades out within its life: nothing
 * lingers. With Reduced motion on there is none.
 *
 * The bong's breath out is a plume instead: bigger, softer, slower sprites that carry forward and drift up,
 * thinning out over five seconds or more (see `plume`).
 */

const POOL = 288
const AW = 256

/** A 2 x 2 atlas's pixels (RGBA, AW x AW): two soft billows and two long, stringy wisps. Pure: fpbake.worker.ts makes it off the main thread. */
export function atlasPixels(): Uint8Array {
  const N = AW / 2
  const W = AW
  const data = new Uint8Array(W * W * 4)
  const hash = (x: number, y: number, s: number) => {
    const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453
    return h - Math.floor(h)
  }
  const noise = (x: number, y: number, s: number) => {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const fx = x - ix
    const fy = y - iy
    const ux = fx * fx * (3 - 2 * fx)
    const uy = fy * fy * (3 - 2 * fy)
    const a = hash(ix, iy, s)
    const b = hash(ix + 1, iy, s)
    const c = hash(ix, iy + 1, s)
    const d = hash(ix + 1, iy + 1, s)
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
  }
  const fbm = (x: number, y: number, s: number) => {
    let v = 0
    let amp = 0.5
    let f = 1
    for (let o = 0; o < 5; o++) {
      v += amp * noise(x * f, y * f, s + o * 13)
      f *= 2.03
      amp *= 0.5
    }
    return v
  }
  for (let cell = 0; cell < 4; cell++) {
    const cx = (cell % 2) * N
    const cy = Math.floor(cell / 2) * N
    const wisp = cell >= 2
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const u = (i + 0.5) / N - 0.5
        const v = (j + 0.5) / N - 0.5
        let d: number
        if (!wisp) {
          // A billow: noisy density inside a radius that the noise itself pushes in and out.
          // Domain-warped, so it is a ragged clump with gaps, not a disc.
          const wx = fbm(u * 2.5 + 7, v * 2.5 + 3, cell) - 0.5
          const wy = fbm(u * 2.5 + 1, v * 2.5 + 9, cell + 2) - 0.5
          const r = Math.hypot(u + 0.25 * wx, v + 0.25 * wy) * 2 * (1 + 0.8 * wx)
          const fall = Math.max(0, 1 - r * r)
          const body = Math.max(0, fbm(u * 4 + wx * 2 + cell * 3, v * 4 + wy * 2, cell + 4) * 1.9 - 0.22)
          d = Math.pow(fall, 1.4) * body
        } else {
          // A wisp: strands along v, narrow across u, wavering.
          const sway = (fbm(v * 2.5 + cell, 1.7, cell) - 0.5) * 0.35
          const across = (u - sway) / 0.24
          const along = Math.max(0, 1 - Math.pow(Math.abs(v) * 2, 2.2))
          const strands = fbm(across * 2.2 + 5, v * 7, cell + 9)
          d = Math.exp(-across * across * 2.2) * along * (0.25 + 1.1 * strands * strands)
        }
        const k = ((cy + j) * W + cx + i) * 4
        const b = Math.round(Math.min(1, Math.max(0, d)) * 255)
        data[k] = data[k + 1] = data[k + 2] = b
        data[k + 3] = 255
      }
  }
  return data
}

/** The atlas's pixels, made once (or handed over by fpbake.ts) and kept for every later mount. */
let atlasData: Uint8Array | null = null
export function setAtlasPixels(data: Uint8Array) {
  atlasData = data
}
export const atlasReady = () => atlasData !== null

function atlas(): THREE.DataTexture {
  atlasData ??= atlasPixels()
  const t = new THREE.DataTexture(atlasData, AW, AW, THREE.RGBAFormat)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const vert = /* glsl */ `
  attribute vec3 iPos;
  attribute vec4 iData;
  attribute vec2 iMisc;
  varying vec2 vUv;
  varying vec2 vCell;
  varying float vA;
  varying float vTint;
  varying float vSeed;
  void main() {
    vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
    float c = cos(iData.z), s = sin(iData.z);
    // No wider than about a third of the view however close it comes, so walking into a cloud never stacks
    // screen-filling quads.
    float size = min(iData.y, -mv.z * 0.4);
    vec2 q = position.xy * vec2(size, size * iMisc.x);
    mv.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    gl_Position = projectionMatrix * mv;
    // Fade it as it comes close to the eye, so a cloud never fills the view or pops through the near plane;
    // one all but faded out is not drawn at all (the quad is collapsed off screen), which keeps a breath cheap.
    vA = iData.x * smoothstep(0.1, 0.32, -mv.z);
    if (vA < 0.015) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vUv = uv;
    vCell = vec2(mod(iData.w, 2.0), floor(iData.w / 2.0)) * 0.5;
    vTint = iMisc.y;
    vSeed = iData.w * 1.7 + iData.z;
  }
`
const frag = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec3 uLit;
  uniform vec3 uShade;
  uniform float uTime;
  varying vec2 vUv;
  varying vec2 vCell;
  varying float vA;
  varying float vTint;
  varying float vSeed;
  void main() {
    vec2 uv = clamp(vUv, 0.004, 0.996);
    float d = texture2D(uTex, vCell + uv * 0.5).r;
    // A second, slowly drifting look at the other billow, so the inside churns as it goes.
    vec2 uv2 = clamp((vUv - 0.5) * 0.75 + 0.5 + 0.1 * vec2(sin(uTime * 0.35 + vSeed), cos(uTime * 0.27 + vSeed * 1.3)), 0.004, 0.996);
    float d2 = texture2D(uTex, vec2(0.5 - vCell.x, 0.0) + uv2 * 0.5).r;
    float dens = d * (0.45 + 0.9 * d2);
    float a = clamp(dens * vA, 0.0, 0.9);
    if (a < 0.002) discard;
    // Denser cores a touch darker (it shades itself); the ember's own smoke bluer, a breath out greyer.
    vec3 col = mix(uLit, uShade, clamp(dens * 0.55, 0.0, 1.0));
    col *= mix(vec3(0.9, 0.96, 1.1), vec3(1.0), vTint);
    gl_FragColor = vec4(col, a);
  }
`

export type Smoke = {
  far: THREE.Mesh
  near: THREE.Mesh
  /** A thin wisp off an ember (rate is per second, so a moving tip draws an even ribbon between `from` and `to`). */
  wisp: (from: THREE.Vector3, to: THREE.Vector3, rate: number, dt: number) => void
  /** A breath out: from the mouth (world), along `dir`, `rate` per second; `thick` 0..1 (a cart or a bong's hit is thicker). */
  breath: (mouth: THREE.Vector3, dir: THREE.Vector3, rate: number, dt: number, thick: number) => void
  /** A long, airy release (the bong's): from the mouth along `dir`, `rate` per second; larger, slower and longer-lived than a breath, drifting forward and up. */
  plume: (mouth: THREE.Vector3, dir: THREE.Vector3, rate: number, dt: number) => void
  /**
   * Moves it on and packs both draws. `nearCut`: the view depth of the front of the hands and what they hold
   * (0 with nothing in hand). `still`: Reduced motion; none is made, and what there is goes at once.
   */
  step: (dt: number, time: number, camera: THREE.Camera, air: number, lum: number, nearCut: number, still: boolean) => void
  /** How many are alive (for tests). */
  live: () => number
  dispose: () => void
}

export function buildSmoke(): Smoke {
  const tex = atlas()
  const quad = new THREE.PlaneGeometry(1, 1)
  const uniforms = {
    uTex: { value: tex },
    uLit: { value: new THREE.Color('#c8ccd4') },
    uShade: { value: new THREE.Color('#7c828e') },
    uTime: { value: 0 },
  }
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true, depthWrite: false })
  const layer = (order: number) => {
    const g = new THREE.InstancedBufferGeometry()
    g.index = quad.index
    g.setAttribute('position', quad.getAttribute('position'))
    g.setAttribute('uv', quad.getAttribute('uv'))
    const iPos = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 3), 3).setUsage(THREE.DynamicDrawUsage)
    const iData = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const iMisc = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 2), 2).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('iPos', iPos)
    g.setAttribute('iData', iData)
    g.setAttribute('iMisc', iMisc)
    g.instanceCount = 0
    const m = new THREE.Mesh(g, mat)
    m.frustumCulled = false
    m.renderOrder = order
    return { m, g, iPos, iData, iMisc }
  }
  // With the room (before the hands' depth clear at 999), and after the hands and what they hold.
  const far = layer(5)
  const near = layer(1020)

  const P = {
    pos: new Float32Array(POOL * 3),
    vel: new Float32Array(POOL * 3),
    age: new Float32Array(POOL).fill(1),
    life: new Float32Array(POOL).fill(1),
    s0: new Float32Array(POOL),
    a0: new Float32Array(POOL),
    rot: new Float32Array(POOL),
    spin: new Float32Array(POOL),
    cell: new Float32Array(POOL),
    tint: new Float32Array(POOL),
    /** 0 a wisp off an ember, 1 a breath, 2 a plume. */
    puff: new Uint8Array(POOL),
  }
  const alive = (i: number) => P.age[i] < P.life[i]
  /** A free slot, or the one furthest through its life (it has all but faded). */
  let cursor = 0
  const slot = () => {
    let best = cursor
    let bestU = -1
    for (let n = 0; n < POOL; n++) {
      const i = (cursor + n) % POOL
      if (!alive(i)) {
        cursor = (i + 1) % POOL
        return i
      }
      const u = P.age[i] / P.life[i]
      if (u > bestU) {
        bestU = u
        best = i
      }
    }
    cursor = (best + 1) % POOL
    return best
  }
  const spawn = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, a0: number, kind: 0 | 1 | 2, tint: number) => {
    const i = slot()
    P.pos[i * 3] = x
    P.pos[i * 3 + 1] = y
    P.pos[i * 3 + 2] = z
    P.vel[i * 3] = vx
    P.vel[i * 3 + 1] = vy
    P.vel[i * 3 + 2] = vz
    P.age[i] = 0
    P.life[i] = life
    P.s0[i] = s0
    P.a0[i] = a0
    P.rot[i] = Math.random() * Math.PI * 2
    P.spin[i] = (Math.random() - 0.5) * 0.6
    P.cell[i] = kind ? Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2)
    P.tint[i] = tint
    P.puff[i] = kind
  }
  const carry = { wisp: 0, breath: 0, plume: 0 }
  const tmp = new THREE.Vector3()

  // Curl of a smooth, slowly changing vector potential: a divergence-free swirl, so the smoke curls without bunching.
  const psi = (x: number, y: number, z: number, t: number, o: number[]) => {
    const a = 9
    const b = 23
    o[0] = Math.sin(a * y + t * 0.7) * Math.cos(a * 0.8 * z + 1.3) + 0.45 * Math.sin(b * y - t * 1.1 + 2) * Math.cos(b * z)
    o[1] = Math.sin(a * z + t * 0.5 + 4) * Math.cos(a * 0.9 * x) + 0.45 * Math.sin(b * z + t) * Math.cos(b * x + 1)
    o[2] = Math.sin(a * x - t * 0.6 + 2.5) * Math.cos(a * 1.1 * y + 0.4) + 0.45 * Math.sin(b * x - t * 0.9) * Math.cos(b * y + 3)
  }
  const p1 = [0, 0, 0]
  const p2 = [0, 0, 0]
  const curl = [0, 0, 0]
  const E = 0.01
  const curlAt = (x: number, y: number, z: number, t: number) => {
    psi(x, y + E, z, t, p1)
    psi(x, y - E, z, t, p2)
    const dzdy = (p1[2] - p2[2]) / (2 * E)
    const dxdy = (p1[0] - p2[0]) / (2 * E)
    psi(x, y, z + E, t, p1)
    psi(x, y, z - E, t, p2)
    const dydz = (p1[1] - p2[1]) / (2 * E)
    const dxdz = (p1[0] - p2[0]) / (2 * E)
    psi(x + E, y, z, t, p1)
    psi(x - E, y, z, t, p2)
    const dzdx = (p1[2] - p2[2]) / (2 * E)
    const dydx = (p1[1] - p2[1]) / (2 * E)
    curl[0] = (dzdy - dydz) / 14
    curl[1] = (dxdz - dzdx) / 14
    curl[2] = (dydx - dxdy) / 14
  }

  const order: number[] = []
  const depth = new Float32Array(POOL)
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const view = new THREE.Matrix4()

  return {
    far: far.m,
    near: near.m,
    wisp(from, to, rate, dt) {
      carry.wisp += rate * dt
      const n = Math.floor(carry.wisp)
      carry.wisp -= n
      for (let k = 0; k < n; k++) {
        // Along the tip's path this frame, so a moving hand leaves an even thread, not beads.
        tmp.lerpVectors(from, to, (k + Math.random()) / n)
        spawn(
          tmp.x + (Math.random() - 0.5) * 0.002,
          tmp.y,
          tmp.z + (Math.random() - 0.5) * 0.002,
          (Math.random() - 0.5) * 0.01,
          0.06 + Math.random() * 0.03,
          (Math.random() - 0.5) * 0.01,
          2.4 + Math.random() * 1.2,
          0.0055 + Math.random() * 0.002,
          0.3,
          0,
          0,
        )
      }
    },
    breath(mouth, dir, rate, dt, thick) {
      carry.breath += rate * dt
      const n = Math.floor(carry.breath)
      carry.breath -= n
      for (let k = 0; k < n; k++) {
        const sp = 0.7 + 0.5 * Math.random()
        spawn(
          mouth.x + (Math.random() - 0.5) * 0.015,
          mouth.y + (Math.random() - 0.5) * 0.01,
          mouth.z + (Math.random() - 0.5) * 0.015,
          dir.x * sp + (Math.random() - 0.5) * 0.26,
          dir.y * sp + (Math.random() - 0.5) * 0.18,
          dir.z * sp + (Math.random() - 0.5) * 0.26,
          2.8 + Math.random() * 1.8 + thick,
          (0.02 + Math.random() * 0.016) * (1 + 0.5 * thick),
          0.34 + 0.16 * thick + 0.5 * Math.max(0, thick - 0.5),
          1,
          1,
        )
      }
    },
    plume(mouth, dir, rate, dt) {
      carry.plume += rate * dt
      const n = Math.floor(carry.plume)
      carry.plume -= n
      for (let k = 0; k < n; k++) {
        const sp = 0.3 + 0.3 * Math.random()
        spawn(
          mouth.x + (Math.random() - 0.5) * 0.03,
          mouth.y + (Math.random() - 0.5) * 0.02,
          mouth.z + (Math.random() - 0.5) * 0.03,
          dir.x * sp + (Math.random() - 0.5) * 0.14,
          dir.y * sp + 0.05 + (Math.random() - 0.5) * 0.1,
          dir.z * sp + (Math.random() - 0.5) * 0.14,
          4.5 + Math.random() * 3,
          0.032 + Math.random() * 0.022,
          0.17 + Math.random() * 0.12,
          2,
          1,
        )
      }
    },
    step(dt, time, camera, air, lum, nearCut, still) {
      if (still) {
        P.age.fill(1)
        P.life.fill(1)
        carry.wisp = carry.breath = carry.plume = 0
        order.length = 0
        for (const L of [far, near]) {
          L.g.instanceCount = 0
          L.m.visible = false
        }
        return
      }
      uniforms.uTime.value = time
      uniforms.uLit.value.setRGB(lum * 1.0, lum * 1.02, lum * 1.07)
      uniforms.uShade.value.setRGB(lum * 0.62, lum * 0.65, lum * 0.72)
      // A drift of air through the room, and a breeze outdoors that gusts.
      const gust = 1 + 0.5 * Math.sin(time * 0.37) + 0.25 * Math.sin(time * 1.3 + 1)
      const wx = 0.025 + air * 0.32 * gust
      const wz = 0.008 + air * 0.12 * gust
      camera.updateMatrixWorld()
      view.copy(camera.matrixWorldInverse)
      right.setFromMatrixColumn(camera.matrixWorld, 0)
      up.setFromMatrixColumn(camera.matrixWorld, 1)
      order.length = 0
      for (let i = 0; i < POOL; i++) {
        if (!alive(i)) continue
        P.age[i] += dt
        if (!alive(i)) continue
        const u = P.age[i] / P.life[i]
        const o = i * 3
        const x = P.pos[o]
        const y = P.pos[o + 1]
        const z = P.pos[o + 2]
        curlAt(x, y, z, time)
        const puff = P.puff[i] !== 0
        const plume = P.puff[i] === 2
        // A wisp rises smooth for its first moments, then the swirl takes it; a breath is churned from the start; a plume curls gently and climbs.
        const turb = plume ? 0.1 + 0.2 * u : puff ? 0.2 + 0.25 * u : 0.015 + 0.3 * Math.min(1, Math.max(0, (u - 0.06) / 0.45))
        const rise = plume ? 0.08 + 0.12 * Math.min(1, u * 1.5) : puff ? 0.05 + 0.06 * u : 0.2 * (1 - 0.55 * u)
        const tx = curl[0] * turb + wx * Math.min(1, u * 3)
        const ty = curl[1] * turb + rise
        const tz = curl[2] * turb + wz * Math.min(1, u * 3)
        // A breath carries forward as a jet for its first moments before the air takes it.
        const k = 1 - Math.exp(-(plume ? 0.4 + 0.9 * Math.min(1, u * 3) : puff ? 0.7 + 2.2 * Math.min(1, u * 4) : 3) * dt)
        P.vel[o] += (tx - P.vel[o]) * k
        P.vel[o + 1] += (ty - P.vel[o + 1]) * k
        P.vel[o + 2] += (tz - P.vel[o + 2]) * k
        P.pos[o] += P.vel[o] * dt
        P.pos[o + 1] += P.vel[o + 1] * dt
        P.pos[o + 2] += P.vel[o + 2] * dt
        P.rot[i] += P.spin[i] * dt
        depth[i] = -(view.elements[2] * P.pos[o] + view.elements[6] * P.pos[o + 1] + view.elements[10] * P.pos[o + 2] + view.elements[14])
        if (depth[i] > 0.02) order.push(i)
      }
      // Back to front.
      order.sort((a, b) => depth[b] - depth[a])
      let nf = 0
      let nn = 0
      for (const i of order) {
        const u = P.age[i] / P.life[i]
        const puff = P.puff[i] !== 0
        const plume = P.puff[i] === 2
        const fadeIn = Math.min(1, u / (plume ? 0.1 : puff ? 0.05 : 0.04))
        const fadeOut = Math.pow(1 - u, plume ? 1.2 : puff ? 1.6 : 1.4)
        const a = P.a0[i] * fadeIn * fadeOut
        const size = P.s0[i] * (plume ? 1 + 7 * Math.pow(u, 0.55) : puff ? 1 + 5 * Math.pow(u, 0.6) : 1 + 9 * u)
        // A young wisp is a thread drawn out along its way up the screen; it loosens as it spreads.
        let rot = P.rot[i]
        let stretch = 1
        if (!puff) {
          const o = i * 3
          const sx = P.vel[o] * right.x + P.vel[o + 1] * right.y + P.vel[o + 2] * right.z
          const sy = P.vel[o] * up.x + P.vel[o + 1] * up.y + P.vel[o + 2] * up.z
          const along = Math.atan2(sy, sx) - Math.PI / 2
          const young = Math.max(0, 1 - u * 2.2)
          rot = along + (P.rot[i] - along) * 0.15 * (1 - young)
          stretch = 1 + 2.6 * young
        }
        const L = depth[i] < nearCut ? near : far
        const n = L === near ? nn++ : nf++
        L.iPos.setXYZ(n, P.pos[i * 3], P.pos[i * 3 + 1], P.pos[i * 3 + 2])
        L.iData.setXYZW(n, a, size, rot, P.cell[i])
        L.iMisc.setXY(n, stretch, P.tint[i])
      }
      for (const [L, n] of [
        [far, nf],
        [near, nn],
      ] as const) {
        L.g.instanceCount = n
        if (n) {
          L.iPos.clearUpdateRanges()
          L.iPos.addUpdateRange(0, n * 3)
          L.iData.clearUpdateRanges()
          L.iData.addUpdateRange(0, n * 4)
          L.iMisc.clearUpdateRanges()
          L.iMisc.addUpdateRange(0, n * 2)
          L.iPos.needsUpdate = L.iData.needsUpdate = L.iMisc.needsUpdate = true
        }
        L.m.visible = n > 0
      }
    },
    live: () => order.length,
    dispose() {
      tex.dispose()
      quad.dispose()
      far.g.dispose()
      near.g.dispose()
      mat.dispose()
    },
  }
}
