#!/usr/bin/env python3
"""Re-encode a GLB's PNG textures as JPEG, same resolution, everything else untouched.

The Higgsfield/Hunyuan car models ship three 2048 px PNG maps each (base
colour, normal, metal-roughness), about three quarters of every file. As JPEG
they are a fraction of the size and look the same in the garage; the GPU
memory is unchanged (same pixels). Images with real alpha are left as PNG.

    python3 tools/glb_jpeg.py public/garage/hf/m5cs.glb [more.glb ...]   # in place
    python3 tools/glb_jpeg.py --dry public/garage/hf/*.glb               # sizes only

The originals stay in renders/hf_models/<item>/ (the _hi.glb and .blend).
"""
import io
import json
import struct
import sys

from PIL import Image

QUALITY = {'normalTexture': 95}  # normals keep more detail; colour and ORM use DEFAULT_Q
DEFAULT_Q = 90


def uses(j, image_index):
    """Which material slots read this image (to pick the JPEG quality)."""
    out = set()
    for m in j.get('materials', []):
        slots = list(m.items()) + list(m.get('pbrMetallicRoughness', {}).items())
        for k, v in slots:
            if isinstance(v, dict) and 'index' in v and j['textures'][v['index']]['source'] == image_index:
                out.add(k)
    return out


def convert(path, dry=False):
    data = open(path, 'rb').read()
    magic, version, _ = struct.unpack('<III', data[:12])
    assert magic == 0x46546C67 and version == 2, f'{path}: not a glTF 2 binary'
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20 + jlen])
    bstart = 20 + jlen
    blen, btype = struct.unpack('<II', data[bstart:bstart + 8])
    assert btype == 0x004E4942, f'{path}: second chunk is not BIN'
    binary = data[bstart + 8:bstart + 8 + blen]
    assert len(j['buffers']) == 1, f'{path}: more than one buffer'

    views = j['bufferViews']
    replaced = {}
    for i, img in enumerate(j.get('images', [])):
        if img.get('mimeType') != 'image/png' or 'bufferView' not in img:
            continue
        bv = views[img['bufferView']]
        o = bv.get('byteOffset', 0)
        im = Image.open(io.BytesIO(binary[o:o + bv['byteLength']]))
        if im.mode in ('RGBA', 'LA') and im.getextrema()[-1][0] < 255:
            continue  # real transparency: keep the PNG
        q = max([QUALITY.get(u, DEFAULT_Q) for u in uses(j, i)] or [DEFAULT_Q])
        buf = io.BytesIO()
        im.convert('RGB').save(buf, 'JPEG', quality=q, optimize=True, subsampling=0 if q >= 95 else 2)
        replaced[img['bufferView']] = buf.getvalue()
        img['mimeType'] = 'image/jpeg'

    # Rebuild the buffer view by view, in offset order, 4-byte aligned.
    order = sorted(range(len(views)), key=lambda k: views[k].get('byteOffset', 0))
    out = bytearray()
    for k in order:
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
    print(f'{path}: {len(data) / 1e6:.1f} MB -> {len(glb) / 1e6:.1f} MB ({len(replaced)} images)')
    if not dry:
        open(path, 'wb').write(glb)


if __name__ == '__main__':
    args = sys.argv[1:]
    dry = '--dry' in args
    for p in [a for a in args if a != '--dry']:
        convert(p, dry)
