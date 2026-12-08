#!/usr/bin/env python3
"""Flatten the shading of a car model's flat side panels (the doors).

Image-to-3D scans (Higgsfield/Hunyuan) model a flat door as a slightly lumpy
surface, so reflections wobble across it where the real car's run straight.
The relief is in the mesh, not the textures: on the G 63 the normal map is flat
over the doors but the faces tilt a median 15 degrees off the side.

This fits one plane per side to the side-facing faces in a band of the car's
height (between the sill and the belt line, clear of the wheel arches) and
points the vertex normals of those faces along it. A vertex keeps its own
normal where it also belongs to a face that turns away from the plane (a door
handle, a shut line, an arch lip), and is blended where it borders one, so
those details keep their edges. Positions, UVs and textures are untouched, so
the outline doesn't change: only the way light runs across the panel.

The model's long axis is z, its height y, its sides +x and -x (as the rental
viewer loads them). Band and arch settings are shares of the car's height and
length, set for the G 63; check a new car's band in its renders first.

    python3 tools/glb_flat_panels.py model.glb out.glb [--report]
"""
import json
import struct
import sys

import numpy as np

# the band, as a share of the car's height: from just above the sill to just under the belt line
Y0, Y1 = 0.27, 0.575
# faces within this angle of the side count as panel; steeper ones are details and keep their normals
FLAT_DEG = 32
# the wheel arches: centres along z as a share of the half-length, radius as a share of the height
ARCH_Z, ARCH_R = (-0.555, 0.635), 0.30
# never the nose or tail
END = 0.9


def read(path):
    data = open(path, 'rb').read()
    magic, version, _ = struct.unpack('<III', data[:12])
    assert magic == 0x46546C67 and version == 2, f'{path}: not a glTF 2 binary'
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20 + jlen])
    bstart = 20 + jlen
    blen = struct.unpack('<I', data[bstart:bstart + 4])[0]
    return data[:12], data[12:bstart], bytearray(data[bstart + 8:bstart + 8 + blen]), j


def view(j, binary, idx, n):
    a = j['accessors'][idx]
    bv = j['bufferViews'][a['bufferView']]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    assert bv.get('byteStride', 0) in (0, n * np.dtype(dt).itemsize), 'interleaved buffers not handled'
    arr = np.frombuffer(binary, dt, a['count'] * n, off)
    return (arr.reshape(a['count'], n) if n > 1 else arr), off


def main(src, dst, report=False):
    head, jchunk, binary, j = read(src)
    prim = j['meshes'][0]['primitives'][0]          # the paint; the glass is its own primitive and is left alone
    P, _ = view(j, binary, prim['attributes']['POSITION'], 3)
    N, noff = view(j, binary, prim['attributes']['NORMAL'], 3)
    I, _ = view(j, binary, prim['indices'], 1)
    F = I.reshape(-1, 3).astype(np.int64)
    N = N.copy()

    lo, hi = P.min(0), P.max(0)
    H, half = hi[1] - lo[1], (hi[2] - lo[2]) / 2
    zc = (hi[2] + lo[2]) / 2
    A, B, C = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    fn = np.cross(B - A, C - A)
    area = np.linalg.norm(fn, axis=1) / 2
    fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    cen = (A + B + C) / 3
    y = (cen[:, 1] - lo[1]) / H
    s = (cen[:, 2] - zc) / half
    in_band = (y > Y0) & (y < Y1) & (np.abs(s) < END)
    for az in ARCH_Z:
        dz = (s - az) * half / H
        dy = y - 0.22
        in_band &= np.hypot(dz, dy) > ARCH_R

    cos_flat = np.cos(np.radians(FLAT_DEG))
    out = {}
    for side in (1, -1):
        cand = in_band & (np.sign(fn[:, 0]) == side) & (np.abs(fn[:, 0]) > 0.5)
        # the panel's plane: area-weighted mean of the clearly side-facing faces, refined once
        flat = cand & (fn[:, 0] * side > cos_flat)
        n0 = (fn[flat] * area[flat, None]).sum(0)
        n0 /= np.linalg.norm(n0)
        flat = cand & (fn @ n0 > cos_flat)
        n0 = (fn[flat] * area[flat, None]).sum(0)
        n0 /= np.linalg.norm(n0)
        flat = cand & (fn @ n0 > cos_flat)

        # per vertex: the share of its surrounding area that is flat panel
        tot = np.zeros(len(P))
        fl = np.zeros(len(P))
        for k in range(3):
            np.add.at(tot, F[:, k], area)
            np.add.at(fl, F[flat, k], area[flat])
        w = np.where(tot > 0, fl / np.maximum(tot, 1e-12), 0)
        verts = np.unique(F[flat])
        wv = np.clip((w[verts] - 0.5) / 0.4, 0, 1)    # all flat around it: the plane; half or less: its own
        before = np.degrees(np.arccos(np.clip(N[verts] @ n0, -1, 1)))
        nn = N[verts] * (1 - wv[:, None]) + n0 * wv[:, None]
        N[verts] = nn / np.linalg.norm(nn, axis=1, keepdims=True)
        after = np.degrees(np.arccos(np.clip(N[verts] @ n0, -1, 1)))
        out['+x' if side > 0 else '-x'] = {
            'plane normal': n0.round(4).tolist(), 'faces': int(flat.sum()), 'vertices': int(len(verts)),
            'set to the plane': int((wv >= 1).sum()), 'blended': int(((wv > 0) & (wv < 1)).sum()),
            'normal off the plane, median deg': [round(float(np.median(before)), 1), round(float(np.median(after)), 1)],
            'p90 deg': [round(float(np.percentile(before, 90)), 1), round(float(np.percentile(after, 90)), 1)],
        }

    binary[noff:noff + N.nbytes] = N.astype(np.float32).tobytes()
    body = bytes(binary)
    open(dst, 'wb').write(head[:8] + struct.pack('<I', 12 + len(jchunk) + 8 + len(body)) + jchunk
                          + struct.pack('<II', len(body), 0x004E4942) + body)
    if report:
        print(json.dumps(out, indent=1))


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 2:
        sys.exit(__doc__)
    main(*args, report='--report' in sys.argv)
