"""Aurelle Tower (fictional) exterior: 29 storeys, stepped A / B / P tiers matching property.json, blue-hour hero, fly-around.

  Blender -b --python build_tower.py -- views=hero,fly res=1920x1080 samples=64 out=DIR [frames=0-239] [save=x.blend]
"""
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from al_core import *
import al_core as C
from al_context import *
from al_context import grid_windows

ARG = args()
RES = tuple(int(v) for v in ARG.get("res", "1920x1080").split("x"))
SAMPLES = int(ARG.get("samples", 64))
OUT = ARG.get("out", "/tmp/aurelle-tower")
VIEWS = ARG.get("views", "hero").split(",")
os.makedirs(OUT, exist_ok=True)

reset()
rnd = random.Random(21)
Fh = 3.4
# level -> floor height z (L1 lobby 5.0 m, L2 club 4.2 m, L3..L28 3.4 m, L29 sky terrace 4.4 m)
ZF = {1: 0.0, 2: 5.0}
for n in range(3, 30):
    ZF[n] = 9.2 + (n - 3) * Fh
ZTOP = ZF[29] + 4.4
TIERS = [("A", 3, 14, 92, 40), ("B", 15, 26, 104, 42), ("P", 27, 28, 118, 46)]

world(sun_elev=-2.4, strength=float(ARG.get("wstr", 1.0)), rot_deg=180.0)
QUAY_Y = 46.0
water(1.4, hexc="#06202d")
land = flat("land", "#0c1119", 0.55)
box("land", (0, (-3000 + QUAY_Y) / 2, -0.3), (6000, 3000 + QUAY_Y, 0.6), land, 0, 0.0, "ctx")

# ---- materials
def _w(nb):
    e = nb.n("ShaderNodeEmission")
    e.inputs["Color"].default_value = (*lin("#ffc983"), 1)
    e.inputs["Strength"].default_value = 6.0
    nb.L(e.outputs[0], nb.out.inputs["Surface"])


stone = plaster("T_lime", "#e8e1d2", 0.7)
bronze = flat("T_bronze", "#2a211b", 0.3, 0.9)
brass = flat("T_brass", "#b48e55", 0.3, 1.0)
glass_alpha = glass_pane("T_rail_glass", 0.12, "#bcd2e0")
fac = M("T_glass", lambda nb: grid_windows(nb, 5.1, Fh, 0.5, warm="#ffc07a", cool="#ffd6a3", strength=float(ARG.get("lit", 1.1)), base="#34506e", rough=0.025, refl=1.0, metal=0.55, ambient=0.2))
lobby_glass = M("T_lobby", lambda nb: grid_windows(nb, 2.4, 5.0, 1.0, warm="#ffcf94", cool="#ffd9a8", strength=2.6, base="#1b140e", rough=0.04, refl=1.0))
warm = M("T_warm", lambda nb: _w(nb))
# ---- structure
def tier_geom(name, lv0, lv1, wft, dft):
    W, D = wft * F, dft * F
    z0 = ZF[lv0]
    z1 = ZF[lv1] + Fh
    h = z1 - z0
    box(f"glass_{name}", (0, -D / 2, (z0 + z1) / 2), (W, D, h), fac, 0, 0.0, "tower")
    bays = round(W / 1.7)
    st = W / bays
    for i in range(bays + 1):
        box(f"mul_{name}{i}", (-W / 2 + i * st, 0.04, (z0 + z1) / 2), (0.07, 0.22, h), bronze, 0.004, 0.0, "tower", 2)
    for lv in range(lv0, lv1 + 1):
        z = ZF[lv]
        box(f"slab_{name}{lv}", (0, -D / 2 + 0.05, z - 0.18), (W + 0.5, D + 0.4, 0.36), stone, 0.01, 0.0, "tower", 2)
        # terrace on the harbor face
        box(f"ter_{name}{lv}", (0, 1.2, z - 0.2), (W + 0.5, 2.4, 0.3), stone, 0.01, 0.0, "tower", 2)
        box(f"rail_{name}{lv}", (0, 2.3, z + 0.55), (W + 0.3, 0.02, 1.1), glass_alpha, 0, 0.0, "tower", 1)
        box(f"top_{name}{lv}", (0, 2.3, z + 1.1), (W + 0.34, 0.06, 0.04), brass, 0.01, 0.0, "tower", 2)
    box(f"roof_{name}", (0, -D / 2 + 0.05, z1 + 0.18), (W + 0.5, D + 0.4, 0.36), stone, 0.01, 0.0, "tower", 2)
    return W, D, z1


for nm, a, b, w, d in TIERS:
    tier_geom(nm, a, b, w, d)

# podium: lobby (L1, double height) and residents' club (L2)
PW, PD = 130 * F, 56 * F
box("lobby_glass", (0, 3.0 - 8.0, 2.5), (PW - 6.0, 16.0, 5.0), lobby_glass, 0, 0.0, "tower")
for i in range(int((PW - 6.0) / 2.4) + 1):
    box(f"lmul{i}", (-(PW - 6.0) / 2 + i * 2.4, 3.1, 2.5), (0.12, 0.3, 5.0), bronze, 0.004, 0.0, "tower", 2)
box("lobby_canopy", (0, 4.2, 5.15), (PW - 4.0, 4.6, 0.3), stone, 0.02, 0.0, "tower", 2)
box("club_glass", (0, 3.0 - 8.0, 7.1), (PW - 6.0, 16.0, 4.2), fac, 0, 0.0, "tower")
box("podium_roof", (0, -PD / 2 + 3.4, 9.35), (PW + 0.6, PD, 0.4), stone, 0.02, 0.0, "tower", 2)
box("podium_glow", (0, 3.15, 5.0), (PW - 4.0, 0.04, 0.05), warm, 0, 0.0, "tower", 1)
box("podium_base", (0, 4.0, -0.15), (PW + 6, 18, 0.3), flat("plaza", "#b9b0a0", 0.45), 0.0, 0.0, "tower")

# crown: the sky terrace (L29) set back on the roof of the P tier, thin white roof and a lit pergola
CW, CD = 74 * F, 32 * F
zc0 = ZF[29]
box("crown_glass", (0, -3.5 - CD / 2, zc0 + 2.2), (CW, CD, 4.4), lobby_glass, 0, 0.0, "tower")
for i in range(round(CW / 1.9) + 1):
    box(f"cmul{i}", (-CW / 2 + i * CW / round(CW / 1.9), -3.45, zc0 + 2.2), (0.08, 0.22, 4.4), bronze, 0.004, 0.0, "tower", 2)
box("crown_roof", (0, -3.5 - CD / 2 - 0.5, ZTOP + 0.2), (CW + 3.0, CD + 4.0, 0.4), flat("crown_white", "#f2eee6", 0.5), 0.03, 0.0, "tower", 2)
for i in range(11):
    box(f"perg{i}", (-CW / 2 - 1.0 + i * (CW + 2.0) / 10, 0.1, ZTOP + 0.55), (0.1, 5.0, 0.12), flat("crown_white", "#f2eee6", 0.5), 0.01, 0.0, "tower", 2)
box("crown_strip", (0, -2.2, ZTOP - 0.05), (CW + 2.0, 0.08, 0.05), warm, 0, 0.0, "tower", 1)
box("crown_rail", (0, 0.0, zc0 + 0.55), (CW + 6, 0.03, 1.1), glass_alpha, 0, 0.0, "tower", 1)

# ---- quay, palms, lamps, neighbours
box("quay", (0, QUAY_Y / 2 + 4.0, -0.15), (160, QUAY_Y - 4.0 + 0.0, 0.3), flat("quay_stone", "#c8bfae", 0.35), 0.0, 0.0, "ctx")
box("quay_edge", (0, QUAY_Y, -0.45), (160, 0.5, 0.9), stone, 0.02, 0.0, "ctx", 2)
box("pool", (0, 21.0, 0.02), (46, 9, 0.02), flat("pool_w", "#0b3b4a", 0.04), 0, 0.0, "ctx")
for i in range(17):
    x = -64 + i * 8.0
    box(f"bol{i}", (x, QUAY_Y - 1.2, 0.35), (0.25, 0.25, 0.7), M("bol_glow", lambda nb: _w(nb)), 0.02, 0.0, "ctx", 2)
leaf = M("palm_leaf", lambda nb: psdf(nb, lin("#2c4a28"), 0.55, 0.0, Subsurface_Weight=0.12))
trunk = wood("palm_trunk", "#6b5a45", 0.7)
for i in range(13):
    x = -50 + i * 8.5 + rnd.uniform(-1, 1)
    y = QUAY_Y - 9.0 + rnd.uniform(-1, 1)
    hh = rnd.uniform(7, 10.5)
    cyl(f"trk{i}", (x, y, hh / 2), 0.16, hh, trunk, 0, 0.0, "ctx", 10, r2=0.1)
    for k in range(13):
        a = k * 2 * math.pi / 13 + rnd.uniform(-0.15, 0.15)
        fr = sph(f"fr{i}_{k}", (x + 1.4 * math.cos(a), y + 1.4 * math.sin(a), hh + 0.1), 1.0, leaf, 1.5, 0.22, 0.05, "ctx", 8)
        fr.rotation_euler = (0.0, -0.45, a)
    lamp_point(f"palmlight{i}", (x, y, 0.4), 30, (1.0, 0.78, 0.5), 0.1, "ctx")
for i in range(9):          # neighbours framing the tower, shorter than it
    side = -1 if i % 2 == 0 else 1
    x = side * (150 + 70 * (i // 2) + rnd.uniform(0, 20))
    y = rnd.uniform(-120, -30)
    hh = rnd.uniform(34, 62)
    nm = M("nbr_w", lambda nb: grid_windows(nb, 4.5, 3.6, 0.3, strength=0.45, base="#0e1620", rough=0.2, refl=0.6, metal=0.2))
    box(f"nbr{i}", (x, y, hh / 2), (rnd.uniform(34, 52), rnd.uniform(28, 44), hh), nm, 0, rnd.uniform(-0.1, 0.1), "ctx")
# city: west, north and south on land; far shore across the harbor
cityw = M("city_w", lambda nb: grid_windows(nb, 5.0, 3.8, 0.32, strength=0.5, base="#0d141d", rough=0.3))
for i in range(95):
    a = rnd.uniform(0, 2 * math.pi)
    if math.sin(a) > 0.1:
        continue                                     # nothing on the harbor side
    r = rnd.uniform(260, 1500)
    hh = rnd.uniform(25, 170) if rnd.random() < 0.2 else rnd.uniform(18, 75)
    box(f"cty{i}", (r * math.cos(a), r * math.sin(a) - 10, hh / 2), (rnd.uniform(25, 70), rnd.uniform(25, 60), hh), cityw, 0, rnd.uniform(-.3, .3), "ctx")
skyline(1.4, seed=8, n=44, r0=1300, r1=2800, arc_deg=170)

# ---- lights
lamp_area("crown_up", (0, -10, ZTOP - 0.5), (CW, CD * 0.6), 4000, (1.0, 0.8, 0.55), tag="tower")
lamp_area("lobby_l", (0, 4, 4.0), (PW * 0.6, 6), 6000, (1.0, 0.8, 0.55), rot=(math.pi, 0, 0), tag="tower")

# ---- cameras
def hero_cam():
    D = float(ARG.get("dist", 380))
    z = float(ARG.get("camz", 17))
    cam = camera("hero", (0, D, z), (0, 0, z), lens=float(ARG.get("lens", 50)), level=True, clip=(1, 8000))
    cam.data.sensor_fit = "HORIZONTAL"
    return cam


def fit_shift(cam, top_frac=0.135, base_frac=0.80):
    from bpy_extras.object_utils import world_to_camera_view as w2c
    bpy.context.view_layer.update()
    best = None
    for s in [i / 400 for i in range(-120, 120)]:
        cam.data.shift_y = s
        bpy.context.view_layer.update()
        top = 1 - w2c(C.SC, cam, Vector((0, 0, ZTOP))).y
        if best is None or abs(top - top_frac) < best[0]:
            best = (abs(top - top_frac), s)
    cam.data.shift_y = best[1]
    bpy.context.view_layer.update()


def hero_report(cam):
    from bpy_extras.object_utils import world_to_camera_view as w2c
    ys = []
    for lv in range(29, 0, -1):
        ys.append(1 - w2c(C.SC, cam, Vector((0, 2.4, ZF[lv] + (Fh if lv < 29 else 4.4)))).y)
    ys.append(1 - w2c(C.SC, cam, Vector((0, 2.4, 0.0))).y)
    xs = [w2c(C.SC, cam, Vector((s * 118 * F / 2, 0, ZF[27]))).x for s in (-1, 1)]
    json.dump({"edges": [round(v, 4) for v in ys], "x": [round(min(xs), 4), round(max(xs), 4)], "y": [round(ys[0], 4), round(ys[-1], 4)]},
              open(f"{OUT}/hero-fit.json", "w"), indent=1)
    print("HEROFIT", round(ys[0], 3), round(ys[-1], 3), [round(v, 3) for v in xs])


for v in VIEWS:
    if v == "hero":
        setup(RES, SAMPLES, exposure=float(ARG.get("exp", 0.6)))
        cam = hero_cam()
        fit_shift(cam)
        hero_report(cam)
        render(cam, f"{OUT}/hero.png")
    elif v == "fly":
        setup(RES, SAMPLES, exposure=float(ARG.get("exp", 0.6)))
        n = int(ARG.get("n", 240))
        a, b = [int(x) for x in ARG.get("frames", f"0-{n - 1}").split("-")]
        cam = camera("fly", (0, 300, 20), (0, -6, 50), lens=34, level=False, clip=(1, 8000))
        for i in range(a, b + 1):
            t = i / (n - 1)
            e = t * t * (3 - 2 * t)
            ang = math.radians(-70 + 140 * e)
            r = 330 - 55 * e
            cz = 14 + 78 * e
            pos = Vector((r * math.sin(ang), -6 + r * math.cos(ang), cz))
            tgt = Vector((0, -6, 36 + 30 * e))
            cam.location = pos
            cam.rotation_euler = (tgt - pos).to_track_quat("-Z", "Y").to_euler()
            render(cam, f"{OUT}/fly_{i:04d}.png")

if ARG.get("save"):
    bpy.ops.wm.save_as_mainfile(filepath=ARG["save"])
