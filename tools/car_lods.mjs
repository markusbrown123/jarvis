// Lighter copies of the garage car scans. Ultra draws the full scans in public/garage/hf.
//   high: from the full scans, 40% of the triangles, 1024 px maps            -> public/garage/hf/high
//   low:  from the high copies, a quarter of their triangles, 512 px maps,
//         and the underside nobody sees (low, facing the floor) left out       -> public/garage/hf/low
//   node tools/car_lods.mjs [high|low|all] [name ...]     (default: all tiers, every scan)
// Uses meshoptimizer's simplifier (already in node_modules) and macOS `sips` for the maps.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { MeshoptSimplifier } from 'meshoptimizer'

const HF = 'public/garage/hf'
const TIERS = {
  high: { src: HF, out: join(HF, 'high'), keep: 0.4, error: 0.01, map: 1024, under: 0 },
  // `error` lets the simplifier stop short of the target rather than close a bike's frame or a car's arches.
  low: { src: join(HF, 'high'), out: join(HF, 'low'), keep: 0.4, error: 0.015, map: 512, under: 0.14 },
}
const [which = 'all', ...only] = process.argv.slice(2)

await MeshoptSimplifier.ready
const tmp = mkdtempSync(join(tmpdir(), 'carlod-'))

function readGlb(buf) {
  const jsonLen = buf.readUInt32LE(12)
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const binStart = 20 + jsonLen + 8
  return { json, bin: buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jsonLen)) }
}

function writeGlb(json, bin) {
  let j = Buffer.from(JSON.stringify(json), 'utf8')
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)])
  const b = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)])
  const head = Buffer.alloc(12)
  head.writeUInt32LE(0x46546c67, 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8)
  const ch = (len, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(len, 0); c.writeUInt32LE(type, 4); return c }
  return Buffer.concat([head, ch(j.length, 0x4e4f534a), j, ch(b.length, 0x004e4942), b])
}

const viewBytes = (json, bin, i) => { const v = json.bufferViews[i]; return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength) }

function readAccessor(json, bin, i) {
  const a = json.accessors[i]
  const v = json.bufferViews[a.bufferView]
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]
  const size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType]
  const stride = v.byteStride || comps * size
  const base = (v.byteOffset || 0) + (a.byteOffset || 0)
  const out = a.componentType === 5126 ? new Float32Array(a.count * comps) : new Uint32Array(a.count * comps)
  for (let n = 0; n < a.count; n++)
    for (let c = 0; c < comps; c++) {
      const o = base + n * stride + c * size
      out[n * comps + c] = a.componentType === 5126 ? bin.readFloatLE(o) : size === 4 ? bin.readUInt32LE(o) : size === 2 ? bin.readUInt16LE(o) : bin[o]
    }
  return out
}

for (const [tier, T] of Object.entries(TIERS)) {
if (which !== 'all' && which !== tier) continue
mkdirSync(T.out, { recursive: true })
for (const name of readdirSync(T.src).filter((f) => f.endsWith('.glb') && (!only.length || only.includes(f.replace('.glb', ''))))) {
  const { json, bin } = readGlb(readFileSync(join(T.src, name)))
  const fresh = new Map() // bufferView index -> replacement bytes
  let before = 0
  let after = 0
  for (const mesh of json.meshes)
    for (const p of mesh.primitives) {
      if (p.indices === undefined || p.mode !== undefined && p.mode !== 4) continue
      let idx = readAccessor(json, bin, p.indices)
      const pos = readAccessor(json, bin, p.attributes.POSITION)
      before += idx.length / 3
      if (T.under && p.attributes.NORMAL !== undefined) {
        // The underside: triangles wholly in the bottom part of the model (scans stand on y 0) whose
        // normals face the floor. From standing height in the garage none of it is ever in view.
        const nrm = readAccessor(json, bin, p.attributes.NORMAL)
        let top = 0
        for (let v = 1; v < pos.length; v += 3) top = Math.max(top, pos[v])
        const low = top * T.under
        const kept = []
        for (let t = 0; t < idx.length; t += 3) {
          const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]
          const under = pos[a * 3 + 1] < low && pos[b * 3 + 1] < low && pos[c * 3 + 1] < low && nrm[a * 3 + 1] + nrm[b * 3 + 1] + nrm[c * 3 + 1] < -1.5
          if (!under) kept.push(a, b, c)
        }
        idx = Uint32Array.from(kept)
      }
      const [less] = MeshoptSimplifier.simplify(new Uint32Array(idx), pos, 3, Math.floor((before * 3 * T.keep) / 3) * 3, T.error, ['LockBorder'])
      after += less.length / 3
      // Keep only the vertices the lighter mesh still uses: each attribute gets a packed copy of its own,
      // in new views and accessors, so views shared with anything else are left alone.
      const keep = new Map()
      const order = []
      const tris = new Uint32Array(less.length)
      less.forEach((v, n) => {
        if (!keep.has(v)) { keep.set(v, order.length); order.push(v) }
        tris[n] = keep.get(v)
      })
      const add = (bytes, view, acc) => {
        json.bufferViews.push({ buffer: 0, byteLength: bytes.length, ...view })
        fresh.set(json.bufferViews.length - 1, bytes)
        json.accessors.push({ bufferView: json.bufferViews.length - 1, ...acc })
        return json.accessors.length - 1
      }
      for (const [k, ai] of Object.entries(p.attributes)) {
        const a = json.accessors[ai]
        const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]
        const src = readAccessor(json, bin, ai)
        const dst = new Float32Array(order.length * comps)
        order.forEach((v, n) => { for (let c = 0; c < comps; c++) dst[n * comps + c] = src[v * comps + c] })
        const acc = { componentType: 5126, count: order.length, type: a.type }
        if (a.componentType !== 5126) continue // integer attributes (joints) are not in these scans
        if (k === 'POSITION') {
          acc.min = [0, 1, 2].map((c) => Math.min(...order.map((_, n) => dst[n * 3 + c])))
          acc.max = [0, 1, 2].map((c) => Math.max(...order.map((_, n) => dst[n * 3 + c])))
        }
        p.attributes[k] = add(Buffer.from(dst.buffer), { target: 34962 }, acc)
      }
      p.indices = add(Buffer.from(tris.buffer), { target: 34963 }, { componentType: 5125, count: tris.length, type: 'SCALAR' })
    }
  for (const [n, img] of (json.images || []).entries()) {
    if (img.bufferView === undefined) continue
    const ext = img.mimeType === 'image/png' ? 'png' : 'jpg'
    const f = join(tmp, `${n}.${ext}`)
    writeFileSync(f, viewBytes(json, bin, img.bufferView))
    execFileSync('sips', ['-Z', String(T.map), ...(ext === 'jpg' ? ['-s', 'formatOptions', '82'] : []), f], { stdio: 'ignore' })
    fresh.set(img.bufferView, readFileSync(f))
  }
  // Drop the accessors no mesh uses any more (the full-detail ones), then repack only the views still
  // referenced, each 4-byte aligned.
  const live = [...new Set(json.meshes.flatMap((m) => m.primitives.flatMap((p) => [...Object.values(p.attributes), p.indices])).filter((a) => a !== undefined))]
  const accAt = new Map(live.map((a, n) => [a, n]))
  json.accessors = live.map((a) => json.accessors[a])
  for (const m of json.meshes)
    for (const p of m.primitives) {
      for (const k of Object.keys(p.attributes)) p.attributes[k] = accAt.get(p.attributes[k])
      if (p.indices !== undefined) p.indices = accAt.get(p.indices)
    }
  const used = new Set([...json.accessors.map((a) => a.bufferView), ...(json.images || []).map((i) => i.bufferView)].filter((v) => v !== undefined))
  const remap = new Map()
  const views = []
  const parts = []
  let at = 0
  json.bufferViews.forEach((v, i) => {
    if (!used.has(i)) return
    const bytes = fresh.get(i) || viewBytes(json, bin, i)
    const pad = (4 - (at % 4)) % 4
    if (pad) { parts.push(Buffer.alloc(pad)); at += pad }
    remap.set(i, views.length)
    views.push({ ...v, byteOffset: at, byteLength: bytes.length })
    parts.push(bytes)
    at += bytes.length
  })
  json.bufferViews = views
  for (const a of json.accessors) if (a.bufferView !== undefined) a.bufferView = remap.get(a.bufferView)
  for (const i of json.images || []) if (i.bufferView !== undefined) i.bufferView = remap.get(i.bufferView)
  const out = Buffer.concat(parts)
  json.buffers = [{ byteLength: out.length }]
  writeFileSync(join(T.out, name), writeGlb(json, out))
  console.log(`${tier} ${name}: ${before} -> ${after} triangles, ${(bin.length / 1e6).toFixed(2)} -> ${(out.length / 1e6).toFixed(2)} MB`)
}
}
rmSync(tmp, { recursive: true, force: true })
