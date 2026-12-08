#!/usr/bin/env python3
"""Add modelled glass panels to an image-to-3D car model.

Image-to-3D scans (Higgsfield/Hunyuan) bake the reflections of their source
photo into the window surfaces, as relief in the normal map and ripples in
the mesh. The glass also shares the body's near-black texture, so it can't be
told apart from black paint. Flattening the texture doesn't help. This adds
flat panels just outside each window opening, as their own primitive with a
material named "glass" (smooth, non-metal, near-black). The viewer gives that
material glass shading instead of the paint fixes.

The panels come from a JSON list measured off the model: each entry has
"name" and "pts", an outline of [x, y, z] points in the model's own space,
in order around the opening. See rental/OWNER_MEDIA.md for how the G 63's
panels were measured.

    python3 tools/glb_glass_panels.py model.glb panels.json out.glb

Running it again on a model that already has a "glass" material replaces
the old panels rather than adding a second set.
"""
import json
import struct
import sys

import numpy as np

GLASS = {
    'name': 'glass',
    'pbrMetallicRoughness': {'baseColorFactor': [0.012, 0.014, 0.016, 1.0], 'metallicFactor': 0.0, 'roughnessFactor': 0.05},
    'doubleSided': True,
}


def read(path):
    data = open(path, 'rb').read()
    magic, version, _ = struct.unpack('<III', data[:12])
    assert magic == 0x46546C67 and version == 2, f'{path}: not a glTF 2 binary'
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20 + jlen])
    bstart = 20 + jlen
    blen, btype = struct.unpack('<II', data[bstart:bstart + 8])
    assert btype == 0x004E4942 and len(j['buffers']) == 1, f'{path}: expected one BIN buffer'
    return j, bytearray(data[bstart + 8:bstart + 8 + blen])


def write(path, j, binary):
    while len(binary) % 4:
        binary.append(0)
    j['buffers'][0]['byteLength'] = len(binary)
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binary))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(binary), 0x004E4942) + bytes(binary)
    open(path, 'wb').write(out)


def fan(pts):
    """A panel outline as a triangle fan around its centre, with flat normals facing outward."""
    P = np.asarray(pts, np.float32)
    c = P.mean(0)
    n = np.cross(P[1] - P[0], P[2] - P[0])
    # outward: away from the car's vertical axis (the model is centred on x and z)
    if np.dot(n, np.array([c[0], 0, c[2]])) < 0:
        P = P[::-1]
        n = -n
    n = n / np.linalg.norm(n)
    pos = np.vstack([c, P]).astype(np.float32)
    nor = np.tile(n, (len(pos), 1)).astype(np.float32)
    idx = []
    for k in range(len(P)):
        idx += [0, 1 + k, 1 + (k + 1) % len(P)]
    return pos, nor, np.asarray(idx, np.uint32)


def add_view(j, binary, arr, target=None):
    while len(binary) % 4:
        binary.append(0)
    off = len(binary)
    binary.extend(arr.tobytes())
    view = {'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes}
    if target:
        view['target'] = target
    j['bufferViews'].append(view)
    return len(j['bufferViews']) - 1


def add_accessor(j, view, arr, kind):
    a = {'bufferView': view, 'componentType': 5126 if arr.dtype == np.float32 else 5125, 'count': len(arr), 'type': kind}
    if kind == 'VEC3':
        a['min'] = arr.min(0).tolist()
        a['max'] = arr.max(0).tolist()
    j['accessors'].append(a)
    return len(j['accessors']) - 1


def main(src, panels_path, dst):
    j, binary = read(src)
    panels = json.load(open(panels_path))
    pos, nor, idx = [], [], []
    for p in panels:
        a, n, i = fan(p['pts'])
        idx.append(i + sum(len(x) for x in pos))
        pos.append(a)
        nor.append(n)
    pos, nor, idx = np.vstack(pos), np.vstack(nor), np.concatenate(idx)
    mats = j.setdefault('materials', [])
    gi = next((k for k, m in enumerate(mats) if m.get('name') == 'glass'), None)
    if gi is None:
        mats.append(GLASS)
        gi = len(mats) - 1
    prims = j['meshes'][0]['primitives']
    prims[:] = [p for p in prims if p.get('material') != gi]   # a re-run replaces the old panels
    prims.append({
        'attributes': {
            'POSITION': add_accessor(j, add_view(j, binary, pos, 34962), pos, 'VEC3'),
            'NORMAL': add_accessor(j, add_view(j, binary, nor, 34962), nor, 'VEC3'),
        },
        'indices': add_accessor(j, add_view(j, binary, idx, 34963), idx, 'SCALAR'),
        'material': gi,
    })
    write(dst, j, binary)
    print(f'{dst}: {len(panels)} glass panels, {len(idx) // 3} triangles')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
