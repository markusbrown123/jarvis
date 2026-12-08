"""
Clean the house's ceiling light: the roof's lightmaps
(public/station/roof_light_{low,high,ultra}.jpg), the coffer in its detail
maps (roof_detail_*.jpg), and the cove's band at the head of the walls
(wall_{left,front,right}_light_*.jpg).

Why: the ceiling's light is stored as light / 6 in 8 bits and drawn at
6π (lair.tsx LIGHT_SCALE), so a step of one level in the file is a visible
step on the ceiling. Two things in the bake show through that gain:

1. Every recessed downlight's can is a warm emitter 8 mm under the ceiling
   (lair.py `can{i}`), so the bake puts a hot dot of one or two texels on the
   ceiling over it. JPEG rings round a dot like that across its whole 8×8
   block, and the gain turns the ringing into a grey butterfly-shaped smudge
   about a metre wide round every fixture.
2. Everywhere else on the flat ceiling the JPEG blocks (a level or two
   apart) show as a mottle, and the coffer's JARVIS light (the green
   channel, from the halo strip at its foot) comes out uneven round the ring.

What this does, per map size, on the roof's own UV layout (lair.glb):
- the texels within about one JPEG block of each fixture are dropped and
  filled from the ceiling round them;
- the flat ceiling, inside and under the terrace's overhang, is smoothed
  with a normalised Gaussian of half a JPEG block, each surface on its own
  so nothing bleeds across an edge;
- in the coffer, each channel is replaced by its own average round the
  ring (by radius on the coffer's ceiling, by height on its wall), so the
  cove is one continuous ring of even light falling off smoothly, and the
  coffer's ceiling dims a little towards its middle for depth;
- the bake's 6-texel margin round each island is grown back from the new
  values;
- at the head of each wall, where the warm cove along the top lights it,
  the light is smoothed along the wall (not down it);
- below it, the uplights' cones (warm channel) are blended most of the way
  into a wide wash, so they light the wall and the art on it softly
  instead of cutting hard scallops round the pictures;
- the results are saved as PNG (*_light_*.png, which lair.tsx loads for
  the roof and the walls) with a half-level dither so the smooth gradients don't
  come out as bands. Not JPEG: its 8×8 blocks ring wherever an island of the
  UV layout meets a much brighter one (the coffer's ceiling against its
  cove), and at 6π that ringing is a cloudy mottle.

Run from the repo root (numpy and Pillow): python3 tools/house_light.py
It reads the bake's originals from git (commit ORIGINAL below), so it can
be run again and gives the same result. The real fix is upstream in lair.py (keep
the cans out of the bake); until the house is baked again, this is it.
"""

import io
import json
import math
import struct
import subprocess
import sys

import numpy as np
from PIL import Image

H = 4.6  # ceiling (lair.py H)
R = 15.0  # glass and back wall
COFFER_R = 4.2
CAP_Y = H + 1.2
SIZES = ('low', 'high', 'ultra')


def roof_edge(a):
    w = max(math.sin(a), 0.0) ** 1.3
    return 16.2 + 3.9 * w + 0.7 * math.sin(2 * a + 0.6) * w


def fixtures():
    """Downlight centres in scene x/z (lair.py's spots with loc z > 1; Blender y is scene −z)."""
    out = []
    for ring, count in ((6.6, 10), (11.6, 18)):
        for i in range(count):
            a = math.tau * (i + 0.5) / count
            out.append((ring * math.cos(a), -ring * math.sin(a)))
    for i in range(11):
        a = math.pi / 2 + math.radians(-60 + 12 * i)
        rr = (R + roof_edge(a)) / 2 + 0.4
        if roof_edge(a) - R > 2.2:
            out.append((rr * math.cos(a), -rr * math.sin(a)))
    return np.array(out)


def load_mesh(name, path='public/station/lair.glb'):
    f = open(path, 'rb').read()
    n = struct.unpack('<I', f[12:16])[0]
    j = json.loads(f[20:20 + n])
    blob = f[20 + n + 8:]
    mi = next(i for i, m in enumerate(j['meshes']) if m['name'] == name)
    node = next(nd for nd in j['nodes'] if nd.get('mesh') == mi)
    prim = j['meshes'][mi]['primitives'][0]

    def acc(i):
        a = j['accessors'][i]
        bv = j['bufferViews'][a['bufferView']]
        k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]
        arr = np.frombuffer(blob, dtype=dt, count=a['count'] * k, offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0))
        return arr.reshape(-1, k) if k > 1 else arr

    pos = acc(prim['attributes']['POSITION']).astype(np.float64) + np.array(node.get('translation', [0, 0, 0]))
    nrm = acc(prim['attributes']['NORMAL']).astype(np.float64)
    uv = acc(prim['attributes']['TEXCOORD_0']).astype(np.float64)
    tri = acc(prim['indices']).astype(np.int64).reshape(-1, 3)
    return pos, nrm, uv, tri


def rasterise(pos, nrm, uv, tri, size):
    """World position and normal of every texel a triangle covers (texel centres)."""
    world = np.zeros((size, size, 3))
    normal = np.zeros((size, size, 3))
    cover = np.zeros((size, size), bool)
    px = uv * size - 0.5
    for t in tri:
        a, b, c = px[t]
        x0, x1 = int(math.floor(min(a[0], b[0], c[0]))), int(math.ceil(max(a[0], b[0], c[0])))
        y0, y1 = int(math.floor(min(a[1], b[1], c[1]))), int(math.ceil(max(a[1], b[1], c[1])))
        x0, y0 = max(x0, 0), max(y0, 0)
        x1, y1 = min(x1, size - 1), min(y1, size - 1)
        if x1 < x0 or y1 < y0:
            continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-12:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        l0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
        l1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
        l2 = 1 - l0 - l1
        inside = (l0 >= -1e-6) & (l1 >= -1e-6) & (l2 >= -1e-6)
        if not inside.any():
            continue
        ys, xs = gy[inside], gx[inside]
        w = np.stack([l0[inside], l1[inside], l2[inside]], -1)
        world[ys, xs] = w @ pos[t]
        normal[ys, xs] = w @ nrm[t]
        cover[ys, xs] = True
    return world, normal, cover


def blur(img, weight, sigma):
    """Normalised Gaussian: the weighted mean round each texel, `weight` 0 where a texel doesn't count."""
    r = int(math.ceil(3 * sigma))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    num = img * weight[..., None]
    den = weight.astype(np.float64)
    for axis in (0, 1):
        pad = [(0, 0)] * num.ndim
        pad[axis] = (r, r)
        pn = np.pad(num, pad)
        pd = np.pad(den, pad[:2])
        num = sum(k[i] * np.take(pn, range(i, i + img.shape[axis]), axis=axis) for i in range(2 * r + 1))
        den = sum(k[i] * np.take(pd, range(i, i + img.shape[axis]), axis=axis) for i in range(2 * r + 1))
    return num / np.maximum(den, 1e-9)[..., None], den


def ring_profile(coord, value, lo, hi, step):
    """Mean of `value` binned along `coord` (round the ring), smoothed, then read back at each coord."""
    bins = np.arange(lo, hi + step, step)
    idx = np.clip(np.digitize(coord, bins) - 1, 0, len(bins) - 2)
    s = np.bincount(idx, value, len(bins) - 1)
    c = np.bincount(idx, None, len(bins) - 1)
    mean = np.where(c > 0, s / np.maximum(c, 1), np.nan)
    good = ~np.isnan(mean)
    centres = (bins[:-1] + bins[1:]) / 2
    mean = np.interp(centres, centres[good], mean[good])
    k = np.exp(-0.5 * (np.arange(-3, 4) / 1.5) ** 2)
    k /= k.sum()
    mean = np.convolve(np.pad(mean, 3, mode='edge'), k, mode='valid')
    return np.interp(coord, centres, mean)


def grow_margin(img, cover, rounds=8):
    """Refill the bake's margin round each island from the island's new edge."""
    filled = cover.copy()
    out = img.copy()
    for _ in range(rounds):
        acc = np.zeros_like(out)
        cnt = np.zeros(cover.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            sh = np.roll(np.roll(filled, dy, 0), dx, 1)
            acc += np.roll(np.roll(out, dy, 0), dx, 1) * sh[..., None]
            cnt += sh
        new = (~filled) & (cnt > 0)
        out[new] = acc[new] / cnt[new][:, None]
        filled |= new
    return out, filled


def clean(size_name, roof, spots, original):
    img = original.astype(np.float64)
    size = img.shape[0]
    world, normal, cover = rasterise(*roof, size)
    r = np.hypot(world[..., 0], world[..., 2])
    y = world[..., 1]
    ny = normal[..., 1]
    down = cover & (ny < -0.9)
    ceil_in = down & (np.abs(y - H) < 0.03) & (r > COFFER_R + 0.02) & (r < R)
    ceil_out = down & (np.abs(y - H) < 0.03) & (r >= R)
    cap = down & (np.abs(y - CAP_Y) < 0.03) & (r < COFFER_R + 0.02)
    inward = (normal[..., 0] * -world[..., 0] + normal[..., 2] * -world[..., 2]) > 0.5 * np.maximum(r, 1e-6)
    cwall = cover & (np.abs(ny) < 0.3) & (r < COFFER_R + 0.05) & (y > H - 0.02) & (y < CAP_Y + 0.02) & inward

    # Texels per metre on the ceiling: one JPEG block is 8 texels.
    pair = ceil_in[:, :-1] & ceil_in[:, 1:]
    step = np.linalg.norm(world[:, 1:] - world[:, :-1], axis=-1)[pair]
    per_m = 1 / np.median(step)
    block = 8 / per_m
    hole = max(0.9 * block, 0.45)

    # The fixtures' dots and their ringing: dropped, then filled from round them.
    near = np.full(cover.shape, np.inf)
    for fx, fz in spots:
        near = np.minimum(near, np.hypot(world[..., 0] - fx, world[..., 2] - fz))
    keep = np.ones(cover.shape)
    keep[(ceil_in | ceil_out) & (near < hole)] = 0
    out = img.copy()
    for m in (ceil_in, ceil_out):
        sm, _ = blur(img, (m * keep).astype(np.float64), 4.0)
        out[m] = sm[m]
    for m in (cap, cwall):
        sm, _ = blur(img, m.astype(np.float64), 3.0)
        out[m] = sm[m]

    # The coffer: one even ring. Every channel is its own average round the
    # ring (the bake's JARVIS light varied by a quarter round its foot), and
    # the coffer's ceiling dims a little more towards the middle than the
    # bake had it, so the cove's light reads as falling off into a recess.
    for ch in range(3):
        out[cap, ch] = ring_profile(r[cap], out[cap, ch], 0.0, COFFER_R + 0.05, 0.05)
        out[cwall, ch] = ring_profile(y[cwall], out[cwall, ch], H - 0.02, CAP_Y + 0.02, 0.03)
    # Deeper still for the starlight headliner (starlight.tsx): dark in the middle, so the stars read.
    out[cap] *= (0.14 + 0.86 * np.clip(r[cap] / COFFER_R, 0, 1) ** 3)[:, None]

    touched = ceil_in | ceil_out | cap | cwall
    res = img.copy()
    res[touched] = out[touched]
    # Margin texels next to what was changed follow it.
    grown, _ = grow_margin(np.where(touched[..., None], res, 0), touched)
    margin = ~cover & ~touched
    near_touched = np.zeros(cover.shape, bool)
    t = touched.copy()
    for _ in range(8):
        t = t | np.roll(t, 1, 0) | np.roll(t, -1, 0) | np.roll(t, 1, 1) | np.roll(t, -1, 1)
    near_touched = t & margin
    res[near_touched] = grown[near_touched]
    rng = np.random.default_rng(7)
    res[touched | near_touched] += rng.uniform(-0.5, 0.5, res[touched | near_touched].shape)
    print(f'{size_name}: {size}px, {per_m:.1f} texels/m, block {block:.2f} m, hole {hole:.2f} m, {len(spots)} fixtures, '
          f'ceiling {ceil_in.sum()} + soffit {ceil_out.sum()} + coffer {cap.sum()}/{cwall.sum()} texels')
    return np.clip(np.round(res), 0, 255).astype(np.uint8)


def clean_detail(size_name, roof, original):
    """The coffer in the detail map (plaster colour and baked occlusion): its
    occlusion came out in dark clouds round the coffer's ceiling and a lighter
    patch at a UV seam on its wall. Smooth painted plaster instead: each
    channel its own average round the ring."""
    img = original.astype(np.float64)
    size = img.shape[0]
    world, normal, cover = rasterise(*roof, size)
    r = np.hypot(world[..., 0], world[..., 2])
    y = world[..., 1]
    ny = normal[..., 1]
    cap = cover & (ny < -0.9) & (np.abs(y - CAP_Y) < 0.03) & (r < COFFER_R + 0.02)
    inward = (normal[..., 0] * -world[..., 0] + normal[..., 2] * -world[..., 2]) > 0.5 * np.maximum(r, 1e-6)
    cwall = cover & (np.abs(ny) < 0.3) & (r < COFFER_R + 0.05) & (y > H - 0.02) & (y < CAP_Y + 0.02) & inward
    res = img.copy()
    for ch in range(3):
        res[cap, ch] = ring_profile(r[cap], img[cap, ch], 0.0, COFFER_R + 0.05, 0.05)
        res[cwall, ch] = ring_profile(y[cwall], img[cwall, ch], H - 0.02, CAP_Y + 0.02, 0.03)
    touched = cap | cwall
    grown, _ = grow_margin(np.where(touched[..., None], res, 0), touched)
    t = touched.copy()
    for _ in range(8):
        t = t | np.roll(t, 1, 0) | np.roll(t, -1, 0) | np.roll(t, 1, 1) | np.roll(t, -1, 1)
    near = t & ~cover & ~touched
    res[near] = grown[near]
    res[touched | near] += np.random.default_rng(11).uniform(-0.5, 0.5, res[touched | near].shape)
    print(f'{size_name} detail: {size}px, coffer {cap.sum()}/{cwall.sum()} texels')
    return np.clip(np.round(res), 0, 255).astype(np.uint8)


WALLS = ('wall_left', 'wall_front', 'wall_right')
BAND = 0.35  # the cove's band at the head of the wall
CONE_ARC, CONE_UP, CONE_MIX = 1.0, 0.6, 0.85  # the uplights' cones: blur along the wall and up it (m), and how much of the wash


def clean_wall(name, size_name, mesh, original):
    """The head of the concrete wall, lit by the warm cove along it: JPEG's
    blocks came out as a mottled band there. Smoothed along the wall only
    (by arc, half a metre), so its fall-off downwards and the uplights'
    scallops below it keep their shape."""
    img = original.astype(np.float64)
    size = img.shape[0]
    world, normal, cover = rasterise(*mesh, size)
    r = np.hypot(world[..., 0], world[..., 2])
    y = world[..., 1]
    inward = (normal[..., 0] * -world[..., 0] + normal[..., 2] * -world[..., 2]) > 0.5 * np.maximum(r, 1e-6)
    band = cover & inward & (np.abs(r - R) < 0.05) & (y > H - BAND) & (y < H + 0.06)
    if not band.any():
        return original
    s_arc = np.arctan2(-world[..., 2], world[..., 0]) % math.tau * R
    sv, yv = s_arc[band], y[band]
    ds, dy = 0.1, 0.02
    s0, y0 = sv.min(), H - BAND
    ns, ny_ = int((sv.max() - s0) / ds) + 2, int((BAND + 0.06) / dy) + 2
    si = np.clip(((sv - s0) / ds).astype(int), 0, ns - 1)
    yi = np.clip(((yv - y0) / dy).astype(int), 0, ny_ - 1)
    k = np.exp(-0.5 * (np.arange(-15, 16) / 5.0) ** 2)
    res = img.copy()
    for ch in range(3):
        acc = np.zeros((ns, ny_))
        cnt = np.zeros((ns, ny_))
        np.add.at(acc, (si, yi), img[band, ch])
        np.add.at(cnt, (si, yi), 1)
        sa = np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), 0, acc)
        sc = np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), 0, cnt)
        sm = sa / np.maximum(sc, 1e-9)
        w = np.clip((yv - (H - BAND)) / 0.1, 0, 1)
        res[band, ch] = img[band, ch] * (1 - w) + sm[si, yi] * w
    # The uplights' cones down the wall (warm channel): blended most of the way into a wide wash, so the
    # art between them is lit by the wall, not cut by hard-edged scallops with a hot spot at each foot.
    face = cover & inward & (np.abs(r - R) < 0.05) & (y > -0.05) & (y <= H - BAND)
    if face.any():
        fv, yv2 = s_arc[face], y[face]
        g = 0.05
        f0 = fv.min()
        nf, ny2 = int((fv.max() - f0) / g) + 2, int((H - BAND + 0.1) / g) + 2
        fi = np.clip(((fv - f0) / g).astype(int), 0, nf - 1)
        yi2 = np.clip(((yv2 + 0.05) / g).astype(int), 0, ny2 - 1)
        acc = np.zeros((nf, ny2))
        cnt = np.zeros((nf, ny2))
        np.add.at(acc, (fi, yi2), res[face, 0])
        np.add.at(cnt, (fi, yi2), 1)
        for axis, sig in ((0, CONE_ARC / g), (1, CONE_UP / g)):
            kk = np.exp(-0.5 * (np.arange(-int(3 * sig), int(3 * sig) + 1) / sig) ** 2)
            acc = np.apply_along_axis(lambda v: np.convolve(v, kk, mode='same'), axis, acc)
            cnt = np.apply_along_axis(lambda v: np.convolve(v, kk, mode='same'), axis, cnt)
        wash = (acc / np.maximum(cnt, 1e-9))[fi, yi2]
        res[face, 0] = res[face, 0] * (1 - CONE_MIX) + wash * CONE_MIX
    res[band] += np.random.default_rng(3).uniform(-0.5, 0.5, res[band].shape)
    print(f'{name} {size_name}: {size}px, cove band {band.sum()} texels, wall face {face.sum()}')
    return np.clip(np.round(res), 0, 255).astype(np.uint8)


# The last commit with the bake's own maps (before this tool's output replaced the detail maps).
ORIGINAL = 'bf66418'


def from_git(path):
    raw = subprocess.run(['git', 'show', f'{ORIGINAL}:{path}'], capture_output=True, check=True).stdout
    return np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'))


def main():
    roof = load_mesh('roof')
    walls = {w: load_mesh(w) for w in WALLS}
    spots = fixtures()
    for name in sys.argv[1:] or SIZES:
        for w in WALLS:
            src = f'public/station/{w}_light_{name}.jpg'
            Image.fromarray(clean_wall(w, name, walls[w], from_git(src))).save(src.replace('.jpg', '.png'), optimize=True)
        src = f'public/station/roof_light_{name}.jpg'
        Image.fromarray(clean(name, roof, spots, from_git(src))).save(src.replace('.jpg', '.png'), optimize=True)
        path = f'public/station/roof_detail_{name}.jpg'
        Image.fromarray(clean_detail(name, roof, from_git(path))).save(path, quality=92, subsampling=2, optimize=True)


if __name__ == '__main__':
    main()
