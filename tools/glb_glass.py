#!/usr/bin/env python3
"""Paint out the grey "reflection" patches an AI car model bakes onto its windows.

Image-to-3D models (Higgsfield/Hunyuan) paint the glass black but bake the
reflections from the source photo onto it as flat grey patches with almost
no roughness. Under the garage's lights they read as white blotches across
the windscreen. A patch is found in the base colour map as a sizeable,
fairly solid region of neutral grey whose roughness is near zero (badges,
chrome rings and thin trim are too small or too hollow to count), grown by
a few pixels to take the JPEG fringe, and painted as dark glass in both the
base colour and the metal-roughness map. Everything else is untouched.

    python3 tools/glb_glass.py public/rental/models/amg-g63.glb [more.glb ...]   # in place
    python3 tools/glb_glass.py --dry --preview out/ public/rental/models/*.glb  # report, and a mask image per model
    python3 tools/glb_glass.py --at 0.75,0.12 --at 0.53,0.57 model.glb          # only the patches at these UVs

A patch the automatic pass misses (small, or bluish) can be picked by its UV
coordinate: render the model with its UVs as colour and read the pixel under
the blotch.

Not for grey or silver cars: their paint is neutral grey too. Check the
preview first; the original stays in git.
"""
import io
import json
import struct
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

GLASS_RGB = (8, 9, 10)       # dark glass
GLASS_ROUGH = 40             # 0-255, the green channel of the metal-roughness map
MIN_AREA = 2500              # pixels at 2048: a window patch, not a badge
MIN_FILL = 0.35              # area / bounding box: solid patches, not rings or trim lines


def read(path):
    data = open(path, 'rb').read()
    magic, version, _ = struct.unpack('<III', data[:12])
    assert magic == 0x46546C67 and version == 2, f'{path}: not a glTF 2 binary'
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20 + jlen])
    bstart = 20 + jlen
    blen, btype = struct.unpack('<II', data[bstart:bstart + 8])
    assert btype == 0x004E4942 and len(j['buffers']) == 1, f'{path}: expected one BIN buffer'
    return data, j, data[bstart + 8:bstart + 8 + blen]


def image_of(j, binary, tex_index):
    img = j['images'][j['textures'][tex_index]['source']]
    bv = j['bufferViews'][img['bufferView']]
    o = bv.get('byteOffset', 0)
    return img['bufferView'], Image.open(io.BytesIO(binary[o:o + bv['byteLength']])).convert('RGB')


def components(mask):
    """4-connected regions of a boolean mask, as lists of (y, x)."""
    seen = np.zeros_like(mask)
    h, w = mask.shape
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        q = deque([(y0, x0)])
        pts = []
        while q:
            y, x = q.popleft()
            pts.append((y, x))
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = True
                    q.append((yy, xx))
        yield pts


def patches(base, mr, seeds=()):
    a = np.asarray(base).astype(int)
    rough = np.asarray(mr)[..., 1].astype(int)
    lum = a.mean(2)
    sat = a.max(2) - a.min(2)
    cand = (lum > 30) & (sat < 22) & (rough < 30)
    out = np.zeros(cand.shape, bool)
    kept = 0
    h, w = cand.shape
    at = [(int(v * h), int(u * w)) for u, v in seeds]
    for pts in components(cand):
        ys, xs = np.array(pts).T
        if at:
            # picked by hand: the patches under these texture coordinates, whatever their size
            if not any(np.min(np.abs(ys - y) + np.abs(xs - x)) <= 6 for y, x in at):
                continue
        else:
            if len(pts) < MIN_AREA:
                continue
            fill = len(pts) / ((np.ptp(ys) + 1) * (np.ptp(xs) + 1))
            if fill < MIN_FILL:
                continue
        out[ys, xs] = True
        kept += 1
    grown = np.asarray(Image.fromarray(out.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7))) > 0
    return grown, kept


def fix(path, dry=False, preview=None, seeds=()):
    data, j, binary = read(path)
    mat = j['materials'][0]
    pbr = mat['pbrMetallicRoughness']
    base_view, base = image_of(j, binary, pbr['baseColorTexture']['index'])
    mr_view, mr = image_of(j, binary, pbr['metallicRoughnessTexture']['index'])
    mask, kept = patches(base, mr, seeds)
    print(f'{path}: {kept} patches, {100 * mask.mean():.2f}% of the texture')
    if preview:
        vis = (np.asarray(base) * 0.45).astype(np.uint8)
        vis[mask] = (255, 0, 255)
        name = path.rsplit('/', 1)[-1].replace('.glb', '-glass.jpg')
        Image.fromarray(vis).resize((1024, 1024)).save(f'{preview.rstrip("/")}/{name}')
    if dry or not kept:
        return
    b = np.asarray(base).copy()
    b[mask] = GLASS_RGB
    m = np.asarray(mr).copy()
    m[mask, 1] = GLASS_ROUGH
    m[mask, 2] = 0
    replaced = {}
    for view, arr in ((base_view, b), (mr_view, m)):
        buf = io.BytesIO()
        Image.fromarray(arr).save(buf, 'JPEG', quality=90, optimize=True)
        replaced[view] = buf.getvalue()

    # Rebuild the buffer view by view, in offset order, 4-byte aligned (as tools/glb_jpeg.py does).
    views = j['bufferViews']
    out = bytearray()
    for k in sorted(range(len(views)), key=lambda k: views[k].get('byteOffset', 0)):
        bv = views[k]
        chunk = replaced.get(k)
        if chunk is None:
            o = bv.get('byteOffset', 0)
            chunk = binary[o:o + bv['byteLength']]
        while len(out) % 4:
            out.append(0)
        bv['byteOffset'] = len(out)
        bv['byteLength'] = len(chunk)
        out += chunk
    while len(out) % 4:
        out.append(0)
    j['buffers'][0]['byteLength'] = len(out)
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(out)
    glb = struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + bytes(out)
    open(path, 'wb').write(glb)
    print(f'  written, {len(data) / 1e6:.1f} MB -> {len(glb) / 1e6:.1f} MB')


if __name__ == '__main__':
    args = sys.argv[1:]
    dry = '--dry' in args
    preview = None
    seeds = []
    while '--at' in args:
        i = args.index('--at')
        seeds.append(tuple(map(float, args[i + 1].split(','))))
        del args[i:i + 2]
    if '--preview' in args:
        preview = args[args.index('--preview') + 1]
        args.remove('--preview')
        args.remove(preview)
    for p in [a for a in args if a != '--dry']:
        fix(p, dry, preview, seeds)
