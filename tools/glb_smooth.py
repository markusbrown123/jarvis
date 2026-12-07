#!/usr/bin/env python3
"""Smooth the lumps out of a scanned GLB's surface (Taubin smoothing: no shrinking), in place.

Image-to-3D scans (the Higgsfield/Hunyuan cars) come back with a dented, rippled body: flat panels
that should catch one clean reflection catch a crumpled one. This low-passes every mesh's positions
over its edges, welding vertices that share a position (UV seams) so the seams don't open, then
recomputes smooth normals. UVs, textures and materials are untouched.

    python3 tools/glb_smooth.py public/garage/hf/m5cs.glb [--passes 12] [--out other.glb]

The originals stay in renders/hf_models/<item>/.
"""
import argparse
import json
import struct

import numpy as np

LAMBDA, MU = 0.5, -0.53


def read(path):
    b = open(path, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack('<I', b[off:off + 4])[0]
    return b, j, bytearray(b[off + 8:off + 8 + bl])


def view(j, binbuf, acc, dtype, width):
    a = j['accessors'][acc]
    bv = j['bufferViews'][a['bufferView']]
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    n = a['count'] * width
    return np.frombuffer(binbuf, dtype=dtype, count=n, offset=start).reshape(a['count'], width) if width > 1 else np.frombuffer(binbuf, dtype=dtype, count=n, offset=start), start


def smooth(pos, tris, passes):
    # Weld by position so a UV seam moves as one point.
    key = np.round(pos * 1e5).astype(np.int64)
    _, group, = np.unique(key, axis=0, return_inverse=True)[:2]
    group = group.ravel()
    g = group.max() + 1
    p = np.zeros((g, 3))
    np.add.at(p, group, pos)
    p /= np.bincount(group, minlength=g)[:, None]
    t = group[tris]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = np.unique(np.sort(e, axis=1), axis=0)
    e = e[e[:, 0] != e[:, 1]]
    deg = np.bincount(e.ravel(), minlength=g).astype(float)
    deg[deg == 0] = 1
    for _ in range(passes):
        for k in (LAMBDA, MU):
            s = np.zeros_like(p)
            np.add.at(s, e[:, 0], p[e[:, 1]])
            np.add.at(s, e[:, 1], p[e[:, 0]])
            p += k * (s / deg[:, None] - p)
    # Area-weighted smooth normals per welded point.
    a, b_, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
    fn = np.cross(b_ - a, c - a)
    n = np.zeros_like(p)
    for i in range(3):
        np.add.at(n, t[:, i], fn)
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    return p[group], n[group]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glb')
    ap.add_argument('--passes', type=int, default=12)
    ap.add_argument('--out')
    o = ap.parse_args()
    b, j, binbuf = read(o.glb)
    for m in j['meshes']:
        for pr in m['primitives']:
            at = pr['attributes']
            pos, ps = view(j, binbuf, at['POSITION'], np.float32, 3)
            tris, _ = view(j, binbuf, pr['indices'], np.uint32 if j['accessors'][pr['indices']]['componentType'] == 5125 else np.uint16, 1)
            newp, newn = smooth(pos.astype(float), tris.reshape(-1, 3).astype(np.int64), o.passes)
            binbuf[ps:ps + newp.size * 4] = newp.astype(np.float32).tobytes()
            if 'NORMAL' in at:
                _, ns = view(j, binbuf, at['NORMAL'], np.float32, 3)
                binbuf[ns:ns + newn.size * 4] = newn.astype(np.float32).tobytes()
            a = j['accessors'][at['POSITION']]
            a['min'], a['max'] = newp.min(0).tolist(), newp.max(0).tolist()
    jb = json.dumps(j, separators=(',', ':')).encode()
    jb += b' ' * (-len(jb) % 4)
    out = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(jb) + 8 + len(binbuf))
    out += struct.pack('<I', len(jb)) + b'JSON' + jb + struct.pack('<I', len(binbuf)) + b'BIN\x00' + bytes(binbuf)
    open(o.out or o.glb, 'wb').write(out)


if __name__ == '__main__':
    main()
