"""Room builders and per-plan layouts. u runs along +X from the room's west edge; v runs from the window wall inward."""
import math, random
from al_core import *
import al_core as C
from al_plans import *
from al_furn import *
from al_furn import _glow

PI = math.pi
HP = PI / 2


# ------------------------------------------------------------------ shared bits
def curtains(f, st, H, us, w=1.0, v=0.2):
    for i, u in enumerate(us):
        f.cloth(f"curt{i}", u, v, 0.04, w, H - 0.12, st.linen, folds=9 + (i % 3), amp=0.055, ph=i * 1.3)
    f.box("curt_rail", f.w / 2, v, H - 0.1, (f.w - 0.2, 0.02, 0.02), st.black, 0.004, seg=1, tag="room")


def downlights(f, st, H, pts, watts=55):
    for i, (u, v) in enumerate(pts):
        f.cyl(f"dl{i}", u, v, H - 0.012, 0.055, 0.012, M("dl_glow", lambda nb: _glow(nb, "#ffe3c0", 14.0)), 0.0, seg=20, tag="room")
        f.spot(f"dls{i}", u, v, H - 0.05, u, v, 0.0, watts, angle=95, blend=1.0, r=0.06)


def cove(f, st, H, v=0.3, strength=7.0):
    mat = M("cove_glow", lambda nb: _glow2(nb, "#ffddb0", strength))
    f.box("cove", f.w / 2, v, H - 0.1, (f.w - 0.3, 0.05, 0.025), mat, 0.0, seg=1, tag="room")


def _glow2(nb, hexc, strength):
    e = nb.n("ShaderNodeEmission")
    e.inputs["Color"].default_value = (*lin(hexc), 1)
    e.inputs["Strength"].default_value = strength
    nb.L(e.outputs[0], nb.out.inputs["Surface"])


def shelf_wall(f, st, u, v, face, w, h, rnd, rows=4, name="shelf", tag="both"):
    g = Grp(f, u, v, face)
    g.box(name + "_back", 0.0, 0, 0.0, (0.34, w, h), st.cab, 0.004, tag=tag)
    rh = h / rows
    for r in range(rows + 1):
        g.box(f"{name}_sh{r}", 0.05, 0, r * rh - (0.02 if r == rows else 0), (0.32, w, 0.03), st.wood2, 0.004, seg=1, tag=tag)
    for r in range(rows):
        books(f, *g.o(0.08, 0), r * rh + 0.03, w - 0.1, face + HP, rnd, st, n=int(w / 0.04), h=rh * 0.7, tag=tag)


# ------------------------------------------------------------------ living (A: curved sofa + terracotta chairs)
def living_A(f, st, H, rnd):
    w, d = f.w, f.d
    rug(f, 3.7, 3.0, 4.4, 3.2, st)
    curved_sofa(f, 3.7, 5.0, -HP, 2.0, 0.78, st)
    round_table(f, 3.7, 3.0, 0.62, 0.38, st)
    f.cyl("bowl", 3.7, 3.0, 0.385, 0.16, 0.06, flat("bowl_c", "#d9cfbe", 0.4), 0.02)
    armchair(f, 1.25, 2.1, 0.0, st, st.chair, name="chairL")
    armchair(f, 6.2, 2.2, PI, st, st.chair, name="chairR")
    round_table(f, 1.2, 3.5, 0.28, 0.5, st, name="side1")
    table_lamp(f, 1.2, 3.5, 0.5, st, name="tl1")
    floor_lamp(f, 6.35, 4.2, st)
    plant(f, 0.45, 0.75, st, 1.9, "fig", 3)
    plant(f, w - 0.5, 6.7, st, 1.5, "fig2", 9)
    art(f, 3.7, d - 0.12, 1.05, 2.1, 1.25, -HP, st, 4, "art1")
    # long oak credenza on the rear wall between the two bedroom doors
    g = Grp(f, 5.0, d - 0.2, -HP)
    g.box("cred", 0, 0, 0.12, (0.42, 1.9, 0.66), st.wood, 0.01)
    g.box("cred_p", 0, 0, 0.0, (0.34, 1.7, 0.12), st.black, 0.004)
    g.cyl("vase", 0.0, 0.5, 0.78, 0.08, 0.3, flat("vase_c", "#c9b99c", 0.35), 0.03, r2=0.05)
    curtains(f, st, H, [0.5, 1.45, w - 0.25], 1.0)
    downlights(f, st, H, [(2.0, 2.0), (3.7, 2.0), (5.4, 2.0), (2.8, 4.8), (4.6, 4.8)])
    cove(f, st, H)


def kitchen_A(f, st, H, rnd):
    w, d = f.w, f.d
    kitchen_run(f, w / 2, d - 0.02, -HP, 4.4, st, "run", upper=False)
    for k, u in enumerate((0.48, w - 0.48)):
        wardrobe(f, u, d - 0.32, -HP, 0.9, st, h=2.6, name=f"pantry{k}", mat=st.cab)
    g = Grp(f, w / 2, d - 0.14, -HP)
    for k in range(2):
        g.box(f"shelf{k}", 0.06, 0, 1.75 + 0.4 * k, (0.24, 3.4, 0.035), st.wood, 0.006)
    for i in range(7):
        g.cyl(f"cer{i}", 0.06, -1.4 + 0.45 * i, 1.78, 0.06, 0.1 + 0.03 * (i % 3), flat("cer", "#d9d1c0", 0.4), 0.02, r2=0.04)
    isl = Grp(f, w / 2, 3.95, 0.0)
    isl.box("isl_base", 0, 0, 0.0, (3.1, 1.05, 0.88), st.cab, 0.008)
    isl.box("isl_top", 0, 0, 0.88, (3.2, 1.15, 0.045), st.top, 0.004)
    for sgn in (-1, 1):
        isl.box("isl_wf", sgn * 1.6, 0, 0.0, (0.045, 1.15, 0.925), st.top, 0.004)
    for i in range(3):
        stool(f, w / 2 - 1.0 + i * 1.0, 3.0, st, name=f"stool{i}")
    for i in range(3):
        pendant(f, w / 2 - 1.0 + i * 1.0, 3.95, H, 1.25, st, 0.17, f"pend{i}")
    table(f, w / 2, 1.5, 0.0, 2.6, 1.05, 0.75, st, "dtab")
    for i in range(3):
        dining_chair(f, w / 2 - 0.85 + i * 0.85, 0.82, HP, st, f"dc_a{i}")
        dining_chair(f, w / 2 - 0.85 + i * 0.85, 2.18, -HP, st, f"dc_b{i}")
    f.cyl("fruit", w / 2, 1.5, 0.75, 0.2, 0.06, flat("fruitb", "#d8d0c0", 0.4), 0.02)
    pendant(f, w / 2, 1.5, H, 1.45, st, 0.32, "dpend")
    curtains(f, st, H, [0.4, w - 0.4], 0.9)
    downlights(f, st, H, [(1.5, 2.6), (w - 1.5, 2.6), (w / 2, 5.5), (1.2, 5.5), (w - 1.2, 5.5)])
    cove(f, st, H)


def primary_A(f, st, H, rnd, bw=1.95):
    w, d = f.w, f.d
    rug(f, 3.7, d - 2.0, 3.4, 3.0, st, mat=st.rug)
    bed(f, 3.7, d - 1.4, -HP, st, (bw, 2.15), name="bed")
    art(f, 3.7, d - 0.1, 1.15, 1.6, 0.95, -HP, st, 7, "bedart")
    g = Grp(f, 3.7, d - 2.95, -HP)
    g.box("bench", 0, 0, 0.0, (0.46, 1.7, 0.44), st.sofa, 0.07)
    armchair(f, 1.0, 1.7, 0.3, st, st.chair, name="winchair")
    round_table(f, 1.0, 3.2, 0.26, 0.5, st, name="side2")
    plant(f, w - 0.5, 3.7, st, 1.7, "fig3", 5)
    curtains(f, st, H, [0.4, 1.4, w - 1.2, w - 0.3], 1.0)
    g2 = Grp(f, w - 0.35, d - 1.6, PI)
    g2.box("dresser", 0, 0, 0.1, (0.5, 1.7, 0.74), st.wood, 0.01)
    downlights(f, st, H, [(2.2, 1.8), (5.2, 1.8), (3.7, 4.2), (1.5, 5.4)])
    cove(f, st, H)


def bath_A(f, st, H, rnd):
    w, d = f.w, f.d
    f.box("bath_panel", w / 2, d - 0.04, 0.0, (w, 0.05, H), st.accent, 0.0, tag="both", seg=1)
    tub(f, w / 2 - 0.3, 1.9, 0.0, st)
    f.cyl("tubrug", w / 2 - 0.3, 3.0, 0.0, 0.7, 0.012, st.rug, 0.003, sx=1.5)
    vanity(f, w - 0.32, 4.1, PI, 2.3, st, "van")
    shower(f, 1.0, d - 1.0, -HP, 1.5, 1.8, st, "shw")
    toilet(f, 3.5, d - 0.55, -HP)
    plant(f, 0.5, 0.7, st, 1.2, "fig4", 11)
    curtains(f, st, H, [0.35, w - 0.3], 0.9)
    downlights(f, st, H, [(1.8, 1.5), (3.8, 1.5), (2.6, 4.2), (4.2, 5.4)])


# ------------------------------------------------------------------ rear rooms (window on the outside wall, v=0)
def bedroom(f, st, H, rnd, name="bed2", size=(1.6, 2.05), head_end=False):
    w, d = f.w, f.d
    if head_end:
        bed(f, 0.2 + 1.05, d / 2, 0.0, st, size, name=name)
    else:
        bed(f, w / 2, 1.4, HP, st, size, name=name)
    rug(f, w / 2, 2.4, 2.8, 2.4, st)
    wardrobe(f, w - 0.35, d - 0.9, PI, 1.8, st, h=2.4, name=name + "_w")
    curtains(f, st, H, [0.5, w - 0.5], 1.0, v=0.12)
    downlights(f, st, H, [(w / 2, 1.5), (w / 2, d - 1.2)])


def bath_small(f, st, H, rnd, name="bath2", tub_on=False):
    w, d = f.w, f.d
    shower(f, 0.5, d - 0.6, -HP, 1.1, 1.3, st, name + "s")
    vanity(f, w - 0.32, d / 2, PI, min(1.2, d - 1.0), st, name + "v")
    toilet(f, w / 2, 0.45, HP, name + "wc")
    downlights(f, st, H, [(w / 2, d / 2)])


def lift_lobby(f, st, H, rnd):
    w, d = f.w, f.d
    f.box("lift_door", w / 2, d - 0.06, 0.0, (1.1, 0.06, 2.2), st.brass, 0.01, tag="both")
    f.box("lift_frame", w / 2, d - 0.07, 0.0, (1.3, 0.04, 2.3), st.black, 0.01, tag="both")
    g = Grp(f, w / 2, 0.45, HP)
    g.box("console", 0, 0, 0.1, (0.35, 1.5, 0.78), st.wood, 0.01)
    art(f, w / 2, 0.08, 1.1, 1.0, 1.3, HP, st, 11, "lart")
    downlights(f, st, H, [(w / 2, d / 2)])


def dressing(f, st, H, rnd):
    w, d = f.w, f.d
    wardrobe(f, w / 2, 0.35, HP, w - 1.2, st, h=2.55, name="dr_w")
    g = Grp(f, w / 2, d / 2 + 0.3, 0.0)
    g.box("dr_isl", 0, 0, 0.0, (1.9, 0.8, 0.9), st.cab, 0.01)
    g.box("dr_top", 0, 0, 0.9, (1.95, 0.85, 0.04), st.top, 0.004)
    downlights(f, st, H, [(w / 2, d / 2), (w / 2, 1.0)])


def laundry(f, st, H, rnd):
    w, d = f.w, f.d
    g = Grp(f, 0.4, d - 0.4, -HP)
    for i, u in enumerate((0.0, 0.7)):
        g2 = Grp(f, 0.55 + u, d - 0.35, -HP)
        g2.box(f"mach{i}", 0, 0, 0.0, (0.62, 0.62, 0.85), flat("white_app", "#e9e9e7", 0.3), 0.03)
        g2.cyl(f"drum{i}", 0.32, 0, 0.3, 0.2, 0.02, flat("drum", "#252a30", 0.1, 0.4), 0.0, seg=32)
    f.box("lcounter", w - 0.5, d / 2, 0.0, (0.6, d - 1.4, 0.9), st.cab, 0.008)
    downlights(f, st, H, [(w / 2, d / 2)])


def powder(f, st, H, rnd):
    w, d = f.w, f.d
    vanity(f, w - 0.3, d / 2, PI, min(0.9, d - 0.8), st, "pv")
    toilet(f, 0.5, d / 2, 0.0, "pwc")
    downlights(f, st, H, [(w / 2, d / 2)])


# ------------------------------------------------------------------ plan A
PW, PD = 7.92, 7.32
A = dict(
    doors=[("x", 48, 19, 3.2), ("x", 74, 12, 3.2), ("y", 24, 9, 3.0), ("y", 24, 23, 3.0), ("y", 24, 41, 2.8),
           ("x", 36, 32, 3.0), ("y", 24, 47.4, 2.8), ("y", 24, 71, 3.0), ("x", 74, 32, 3.0), ("x", 82, 32, 2.6),
           # windows
           ("x", 0, 12, 12, 0.0, 2.7), ("x", 0, 32, 6, 0.3, 2.4), ("y", 40, 9, 8, 0.3, 2.4), ("y", 40, 27, 8, 0.3, 2.4),
           ("y", 40, 41, 3, 0.9, 2.1), ("y", 40, 66, 6, 0.9, 2.2), ("y", 40, 87, 2.5, 0.9, 2.1), ("x", 92, 12, 5, 0.9, 2.2)],
    opens=[("x", 28, 0, 24)],
    plan_cams=dict(
        living=dict(pos=(1.3, 7.05, 1.4), tgt=(5.4, 0.6, 1.2), lens=18, exp=-0.15),
        kitchen=dict(pos=(0.5, 0.6, 1.5), tgt=(3.0, 6.0, 1.1), lens=20, exp=0.0),
        primary=dict(pos=(7.0, 0.95, 1.45), tgt=(2.4, 6.2, 1.0), lens=18, exp=0.0),
        bath=dict(pos=(4.9, 6.95, 1.5), tgt=(1.9, 0.8, 1.0), lens=18, exp=0.0),
    ),
    furnish=dict(living=living_A, kitchen=kitchen_A, primary=primary_A, bath=bath_A,
                 bed2=lambda f, st, H, r: bedroom(f, st, H, r, "bed2"), bed3=lambda f, st, H, r: bedroom(f, st, H, r, "bed3"),
                 bath2=lambda f, st, H, r: bath_small(f, st, H, r), lift=lift_lobby, dressing=dressing,
                 laundry=laundry, powder=powder),
)


# ------------------------------------------------------------------ plan B (walnut, limestone, sand linen)
def living_B(f, st, H, rnd):
    w, d = f.w, f.d
    cu = w * 0.46
    rug(f, cu, 3.1, 5.4, 3.7, st)
    sofa(f, cu, 5.0, -HP, 3.7, st, name="sofa1")
    sofa(f, cu + 3.5, 3.0, PI, 2.2, st, name="sofa2", pillows=False)
    table(f, cu, 3.05, 0.0, 1.6, 0.9, 0.38, st, "ct", top=st.wood2)
    armchair(f, cu - 2.3, 2.6, 0.35, st, st.chair, name="chairL")
    armchair(f, cu - 0.9, 1.4, HP - 0.35, st, st.chair, name="chairM")
    floor_lamp(f, cu - 2.4, 4.7, st)
    plant(f, 0.5, 0.8, st, 2.0, "fig", 3)
    plant(f, w - 0.6, 7.2, st, 1.6, "fig2", 8)
    f.box("walnut_wall", cu, d - 0.04, 0.0, (5.8, 0.06, H), st.accent, 0.0, seg=1, tag="room")
    art(f, cu, d - 0.12, 1.1, 2.4, 1.3, -HP, st, 5, "art1")
    g = Grp(f, cu + 3.4, d - 0.25, -HP)
    g.box("cred", 0, 0, 0.12, (0.45, 2.2, 0.6), st.wood2, 0.01)
    g.box("cred_p", 0, 0, 0.0, (0.36, 2.0, 0.12), st.black, 0.004)
    curtains(f, st, H, [0.5, 1.5, w - 0.3], 1.0)
    downlights(f, st, H, [(2.5, 2.0), (5.0, 2.0), (7.5, 2.0), (3.5, 5.2), (6.5, 5.2)])
    cove(f, st, H)


def kitchen_B(f, st, H, rnd):
    w, d = f.w, f.d
    kitchen_run(f, w / 2, d - 0.02, -HP, 5.0, st, "run", upper=False, H=H)
    for k, u in enumerate((0.48, w - 0.48)):
        wardrobe(f, u, d - 0.32, -HP, 0.9, st, h=2.7, name=f"pantry{k}", mat=st.cab)
    isl = Grp(f, w / 2, 4.2, 0.0)
    isl.box("isl_base", 0, 0, 0.0, (3.4, 1.05, 0.88), st.cab, 0.008)
    isl.box("isl_top", 0, 0, 0.88, (3.5, 1.2, 0.05), st.top, 0.004)
    for sgn in (-1, 1):
        isl.box("isl_wf", sgn * 1.75, 0, 0.0, (0.05, 1.2, 0.93), st.top, 0.004)
    for i in range(4):
        stool(f, w / 2 - 1.3 + i * 0.87, 3.2, st, name=f"stool{i}")
        pendant(f, w / 2 - 1.3 + i * 0.87, 4.2, H, 1.3, st, 0.15, f"pend{i}")
    table(f, w / 2, 1.5, 0.0, 2.8, 1.1, 0.75, st, "dtab")
    for i in range(3):
        dining_chair(f, w / 2 - 0.9 + i * 0.9, 0.8, HP, st, f"dc_a{i}")
        dining_chair(f, w / 2 - 0.9 + i * 0.9, 2.2, -HP, st, f"dc_b{i}")
    curtains(f, st, H, [0.4, w - 0.4], 0.9)
    downlights(f, st, H, [(1.5, 2.6), (w - 1.5, 2.6), (w / 2, 5.8), (1.2, 5.8), (w - 1.2, 5.8)])
    cove(f, st, H)


def primary_B(f, st, H, rnd):
    primary_A(f, st, H, rnd, bw=2.1)


B = dict(
    doors=[("x", 54, 20, 3.2), ("x", 82, 13, 3.2), ("y", 26, 9, 3.0), ("y", 26, 27, 3.0), ("y", 26, 45, 3.0), ("y", 26, 58, 2.8),
           ("y", 26, 66, 2.8), ("y", 26, 76, 3.4), ("y", 26, 88, 3.0), ("y", 26, 99, 2.8), ("x", 36, 34, 3.0), ("x", 54, 34, 3.0),
           ("x", 94, 34, 3.0),
           ("x", 0, 13, 14, 0.0, 2.7), ("x", 0, 34, 6, 0.3, 2.4), ("y", 42, 9, 8, 0.3, 2.4), ("y", 42, 27, 8, 0.3, 2.4), ("y", 42, 45, 8, 0.3, 2.4),
           ("y", 42, 58, 3, 0.9, 2.1), ("y", 42, 66, 3, 0.9, 2.1), ("y", 42, 88, 6, 0.9, 2.2), ("x", 104, 13, 5, 0.9, 2.2)],
    opens=[("x", 32, 0, 26)],
    plan_cams=dict(
        living=dict(pos=(1.4, 7.4, 1.4), tgt=(6.2, 0.6, 1.2), lens=18, exp=-0.15),
        kitchen=dict(pos=(0.5, 0.6, 1.5), tgt=(3.4, 6.0, 1.1), lens=20, exp=0.0),
        primary=dict(pos=(7.6, 1.0, 1.45), tgt=(3.0, 6.4, 1.0), lens=18, exp=0.0),
        bath=dict(pos=(5.9, 7.2, 1.5), tgt=(2.0, 0.8, 1.0), lens=18, exp=0.0),
    ),
    furnish=dict(living=living_B, kitchen=kitchen_B, primary=primary_B, bath=bath_A,
                 bed2=lambda f, st, H, r: bedroom(f, st, H, r, "bed2"), bed3=lambda f, st, H, r: bedroom(f, st, H, r, "bed3"),
                 bed4=lambda f, st, H, r: bedroom(f, st, H, r, "bed4"),
                 bath2=lambda f, st, H, r: bath_small(f, st, H, r, "b2"), bath3=lambda f, st, H, r: bath_small(f, st, H, r, "b3"),
                 lift=lift_lobby, dressing=dressing, laundry=laundry),
)


# ------------------------------------------------------------------ plan P (white stone, bronze, cognac)
def living_P(f, st, H, rnd):
    w, d = f.w, f.d
    cu = w * 0.5
    rug(f, cu, 3.4, 6.2, 4.4, st)
    sofa(f, cu, 5.4, -HP, 3.4, st, name="sofa1")
    sofa(f, cu - 2.9, 3.2, 0.0, 2.6, st, name="sofa2", pillows=False)
    sofa(f, cu + 2.9, 3.2, PI, 2.6, st, name="sofa3", pillows=False)
    round_table(f, cu, 3.2, 0.7, 0.36, st, top=st.top)
    armchair(f, cu - 1.2, 1.35, HP, st, st.chair, name="chairL")
    armchair(f, cu + 1.2, 1.35, HP, st, st.chair, name="chairR")
    g = Grp(f, cu + 4.6, d - 0.2, -HP)
    g.box("hearth", 0, 0, 0.0, (0.5, 3.0, 0.42), st.accent, 0.01)
    g.box("firewall", 0.18, 0, 0.42, (0.1, 3.0, H - 0.42), st.accent, 0.0)
    g.box("fire", 0.12, 0, 0.5, (0.04, 2.2, 0.28), M("fire_glow", lambda nb: _glow(nb, "#ff9a4a", 9.0)), 0.0, seg=1)
    floor_lamp(f, cu - 2.9, 5.0, st, 1.7)
    plant(f, 0.6, 0.9, st, 2.4, "fig", 3)
    plant(f, w - 0.7, 0.9, st, 2.1, "fig2", 8)
    art(f, cu - 1.2, d - 0.12, 1.2, 2.6, 1.6, -HP, st, 6, "art1")
    curtains(f, st, H, [0.6, 1.6, w - 1.0, w - 0.1], 1.0)
    downlights(f, st, H, [(2.5, 2.0), (5.2, 2.0), (7.9, 2.0), (3.5, 5.2), (7.0, 5.2)], 70)
    cove(f, st, H)


def library_P(f, st, H, rnd):
    w, d = f.w, f.d
    shelf_wall(f, st, 0.1, d / 2, 0.0, d - 1.0, 2.6, rnd, 6, "shA")
    shelf_wall(f, st, w / 2, d - 0.1, -HP, w - 1.2, 2.6, rnd, 6, "shB", tag="room")
    rug(f, w / 2 + 0.3, 3.2, 3.6, 3.0, st)
    armchair(f, w / 2 - 0.9, 3.4, -0.3, st, st.chair, name="rd1")
    armchair(f, w / 2 + 1.5, 3.4, PI + 0.3, st, st.chair, name="rd2")
    round_table(f, w / 2 + 0.3, 3.4, 0.4, 0.5, st, name="rt")
    table(f, w / 2 + 0.3, 1.2, HP, 1.8, 0.8, 0.76, st, "desk")
    floor_lamp(f, 1.1, 1.2, st, 1.6)
    curtains(f, st, H, [0.4, w - 0.4], 0.9)
    downlights(f, st, H, [(w / 2, 2.0), (w / 2, 5.0), (w / 2, 7.0)])


def primary_P(f, st, H, rnd):
    primary_A(f, st, H, rnd, bw=2.1)


P = dict(
    doors=[("x", 22, 14, 6.0), ("x", 78, 21, 3.4), ("x", 100, 14, 3.4), ("y", 28, 10, 3.0), ("y", 28, 30, 3.0), ("y", 28, 50, 3.0),
           ("y", 28, 63.5, 2.8), ("y", 28, 70.5, 2.8), ("y", 28, 87, 3.4), ("y", 28, 98, 3.0), ("y", 28, 111, 3.0),
           ("x", 20, 37, 3.0), ("x", 40, 37, 3.0),
           ("x", 0, 14, 16, 0.0, 2.9), ("x", 0, 37, 7, 0.3, 2.4), ("y", 46, 10, 9, 0.3, 2.4), ("y", 46, 30, 9, 0.3, 2.4), ("y", 46, 50, 9, 0.3, 2.4),
           ("y", 46, 98, 6, 0.9, 2.2), ("x", 118, 14, 14, 0.0, 2.9)],
    opens=[("x", 56, 0, 28)],
    plan_cams=dict(
        library=dict(pos=(6.0, 1.0, 1.45), tgt=(0.8, 7.0, 1.3), lens=17, exp=0.0),
        living=dict(pos=(1.6, 8.0, 1.5), tgt=(6.8, 0.6, 1.3), lens=17, exp=-0.15),
        kitchen=dict(pos=(0.5, 0.6, 1.5), tgt=(3.4, 6.0, 1.1), lens=20, exp=0.0),
        primary=dict(pos=(5.6, 1.0, 1.45), tgt=(2.2, 6.4, 1.0), lens=18, exp=0.0),
        bath=dict(pos=(3.7, 8.2, 1.5), tgt=(2.0, 0.8, 1.0), lens=17, exp=0.0),
    ),
    furnish=dict(library=library_P, living=living_P, kitchen=kitchen_B, primary=primary_P, bath=bath_A,
                 bed2=lambda f, st, H, r: bedroom(f, st, H, r, "bed2"), bed3=lambda f, st, H, r: bedroom(f, st, H, r, "bed3"),
                 bed4=lambda f, st, H, r: bedroom(f, st, H, r, "bed4"),
                 bath2=lambda f, st, H, r: bath_small(f, st, H, r, "b2"), bath3=lambda f, st, H, r: bath_small(f, st, H, r, "b3"),
                 bath4=lambda f, st, H, r: bath_small(f, st, H, r, "b4"),
                 lift=lift_lobby, dressing=dressing, laundry=laundry),
)
