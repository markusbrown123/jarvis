"""
PBR texture sets for the garage behind the station (src/station/garage.tsx):
polished dark concrete, brushed steel, carbon fibre and studded rubber, each
as colour, ambient occlusion / roughness / metalness (glTF's order: red, green,
blue) and a normal map. All of them tile seamlessly.

  python3 tools/textures/garage.py

Writes public/station/garage_{concrete,steel,carbon,rubber}_{albedo,orm,normal}_{ultra,high,low}.jpg
(ultra 2048 px, high 1024, low 512). Glass has no texture; it is a material.
Needs numpy and Pillow.
"""

import os
import sys

import numpy as np
from PIL import Image

N = 2048
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'station')
SIZES = {'ultra': 2048, 'high': 1024, 'low': 512}
rng = np.random.default_rng(404)

y, x = np.mgrid[0:N, 0:N].astype(np.float32)


def fbm(beta, seed_shift=0):
    """Noise that tiles by construction (random spectrum, power-law falloff), 0..1."""
    fx = np.fft.fftfreq(N)[None, :]
    fy = np.fft.fftfreq(N)[:, None]
    r = np.sqrt(fx * fx + fy * fy)
    r[0, 0] = 1.0
    spec = (rng.normal(size=(N, N)) + 1j * rng.normal(size=(N, N))) / r**beta
    spec[0, 0] = 0
    a = np.fft.ifft2(spec).real.astype(np.float32)
    a = (a - a.mean()) / (a.std() + 1e-9)
    return np.clip(0.5 + a * 0.18, 0, 1)


def streaks(length_px, beta=0.0):
    """Anisotropic noise, long along x: brushing."""
    fx = np.fft.fftfreq(N)[None, :]
    fy = np.fft.fftfreq(N)[:, None]
    spec = (rng.normal(size=(N, N)) + 1j * rng.normal(size=(N, N)))
    spec *= np.exp(-((fx * length_px) ** 2)) * np.exp(-((fy * 3.0) ** 2) * 0.0) * (1.0 / (1 + (fy * N / 4) ** 2 * 0.002))
    a = np.fft.ifft2(spec).real.astype(np.float32)
    a = (a - a.mean()) / (a.std() + 1e-9)
    return np.clip(0.5 + a * 0.22, 0, 1)


def normal_from(h, strength):
    dx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
    dy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    nx, ny, nz = -dx * strength, dy * strength, np.ones_like(h)
    n = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.stack([nx / n, ny / n, nz / n], -1) * 0.5 + 0.5


def groove(period, width, offset=0):
    """1 on a grid of grooves `period` px apart, `width` px wide, soft edged."""
    dx = np.minimum((x - offset) % period, period - (x - offset) % period)
    dy = np.minimum((y - offset) % period, period - (y - offset) % period)
    d = np.minimum(dx, dy)
    return np.clip(1 - (d - width * 0.5) / 2.0, 0, 1)


def save(name, albedo, orm, normal):
    for label, a in (('albedo', albedo), ('orm', orm), ('normal', normal)):
        img = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
        for q, size in SIZES.items():
            out = img if size == N else img.resize((size, size), Image.LANCZOS)
            out.save(os.path.join(OUT, f'garage_{name}_{label}_{q}.jpg'), quality=90 if label != 'normal' else 93, optimize=True)
    print('wrote', name)


# ---------------------------------------------------------------- concrete

def concrete():
    """Dark, power-floated and sealed: faint mottle, pores, saw-cut joints, worn patches."""
    big = fbm(2.2)
    mid = fbm(1.4)
    fine = fbm(0.6)
    pores = np.clip((fine - 0.72) * 6, 0, 1) * np.clip((mid - 0.35) * 3, 0, 1)
    joints = groove(N // 2, 4)
    h = big * 0.4 + mid * 0.5 + fine * 0.25 - pores * 0.8 - joints * 0.7
    base = 0.165 + (big - 0.5) * 0.09 + (mid - 0.5) * 0.05 + (fine - 0.5) * 0.03
    cool = np.array([0.96, 1.0, 1.06], np.float32)
    albedo = base[..., None] * cool
    albedo = albedo * (1 - 0.55 * pores[..., None]) * (1 - 0.6 * joints[..., None])
    # Worn, polished patches where wheels roll: smoother, so the sheen is broader there.
    worn = np.clip((fbm(2.6) - 0.5) * 5 + 0.5, 0, 1)
    rough = 0.26 + 0.22 * (1 - worn) + 0.14 * (fine - 0.5) + 0.5 * pores + 0.3 * joints
    ao = np.clip(1 - 0.7 * pores - 0.5 * joints - 0.12 * (0.5 - big).clip(0), 0, 1)
    orm = np.stack([ao, np.clip(rough, 0.05, 1), np.zeros_like(ao)], -1)
    save('concrete', albedo, orm, normal_from(h, 5.0))


# ---------------------------------------------------------------- brushed steel

def steel():
    """Brushed steel plate: long streaks, panel seams, screws, a few scratches."""
    s1 = streaks(900)
    s2 = streaks(260)
    smudge = fbm(2.0)
    panel = N // 2
    seam = groove(panel, 5)
    scr = np.zeros((N, N), np.float32)
    for cx in (64, panel - 64):
        for cy in (64, panel - 64):
            for ox in (0, panel):
                for oy in (0, panel):
                    d = np.hypot(x - (cx + ox), y - (cy + oy))
                    scr = np.maximum(scr, np.clip(1 - (d / 12.0) ** 2, 0, 1))
    h = (s1 * 0.5 + s2 * 0.5 - 0.5) * 0.35 - seam * 0.8 + scr * 0.5
    tone = 0.56 + (s1 - 0.5) * 0.18 + (s2 - 0.5) * 0.1 + (smudge - 0.5) * 0.08
    albedo = tone[..., None] * np.array([0.96, 0.98, 1.0], np.float32)
    albedo = albedo * (1 - 0.65 * seam[..., None]) * (1 + 0.15 * scr[..., None])
    rough = 0.34 + (s2 - 0.5) * 0.18 + (smudge - 0.5) * 0.2 + seam * 0.3
    ao = np.clip(1 - 0.7 * seam - 0.25 * scr, 0, 1)
    orm = np.stack([ao, np.clip(rough, 0.1, 1), np.ones_like(ao)], -1)
    save('steel', albedo, orm, normal_from(h, 3.0))


# ---------------------------------------------------------------- carbon fibre

def carbon():
    """2x2 twill: 64 yarns across the tile, each yarn a rounded bundle."""
    cells = 64
    c = N / cells
    u = x / c
    v = y / c
    iu, iv = np.floor(u).astype(np.int32), np.floor(v).astype(np.int32)
    fu, fv = u - iu, v - iv
    warp_top = ((iu - iv) % 4) < 2
    # A yarn's cross-section: round across it, flat along it.
    warp = np.sin(np.pi * fu) ** 0.6
    weft = np.sin(np.pi * fv) ** 0.6
    dip = np.where(warp_top, np.sin(np.pi * fv) ** 0.35, np.sin(np.pi * fu) ** 0.35)
    h = np.where(warp_top, warp, weft) * (0.55 + 0.45 * dip)
    fine = fbm(0.8)
    base = np.where(warp_top, 0.030, 0.044) * (0.85 + 0.3 * h) * (0.9 + 0.2 * fine)
    albedo = np.stack([base, base, base * 1.08], -1)
    rough = 0.3 + 0.2 * (1 - h) + 0.05 * (fine - 0.5)
    ao = np.clip(0.55 + 0.45 * h, 0, 1)
    orm = np.stack([ao, np.clip(rough, 0.1, 1), np.zeros_like(ao)], -1)
    save('carbon', albedo, orm, normal_from(h, 14.0))


# ---------------------------------------------------------------- rubber

def rubber():
    """Anti-fatigue studded rubber: round studs on a 32 x 32 grid over fine grain."""
    cells = 32
    c = N / cells
    px = (x % c) - c / 2
    py = (y % c) - c / 2
    # Offset every other row so the studs sit in a staggered grid.
    row = (np.floor(y / c).astype(np.int32)) % 2
    px = np.where(row == 1, ((x + c / 2) % c) - c / 2, px)
    d = np.hypot(px, py) / (c * 0.36)
    stud = np.clip(1 - d**2, 0, 1) ** 0.7
    grain = fbm(0.5)
    wear = fbm(2.4)
    h = stud * 0.8 + (grain - 0.5) * 0.08
    base = 0.024 + 0.014 * stud + 0.012 * (wear - 0.5)
    albedo = np.stack([base, base, base * 1.03], -1)
    rough = 0.88 - 0.14 * stud + 0.06 * (grain - 0.5)
    ao = np.clip(0.45 + 0.55 * stud, 0, 1)
    orm = np.stack([ao, np.clip(rough, 0.3, 1), np.zeros_like(ao)], -1)
    save('rubber', albedo, orm, normal_from(h, 7.0))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    concrete()
    steel()
    carbon()
    rubber()
