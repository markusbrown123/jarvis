"""Styles and furniture for the Aurelle interiors. Everything is built in a room-local frame (al_plans.Fr)."""
import math, random
from types import SimpleNamespace as NS
from al_core import *
import al_core as C

PI = math.pi


def style(k):
    if k == "A":      # warm: smoked oak, honed travertine, ivory boucle, terracotta, brushed brass
        return NS(
            floor=planks("A_floor", "#b9a07d", "#a99070", 0.19, 1.9), wetfloor=stone_tile("A_trav", "#d9cbb0", "#c9b894", 1.2, 0.6),
            plaster=plaster("A_plaster", "#e9e1d3"), ext=plaster("A_ext", "#e4dccd"), accent=stone_tile("A_trav_wall", "#d6c6a8", "#c6b490", 1.2, 0.6, 0.35),
            top=stone_tile("A_top", "#e6dcc8", "#d8ccb4", 3.0, 1.4, 0.18, True, 0.0005), wood=wood("A_oak", "#a8906c"), wood2=wood("A_oakdark", "#7d5f3d"),
            sofa=fabric("A_boucle", "#ebe3d4", 0.92, 330, 0.6, 0.8), chair=velvet("A_terracotta", "#b2603f"), pillow=fabric("A_pillow", "#c9b79a"),
            pillow2=velvet("A_seaglass", "#7ea597"), rug=fabric("A_rug", "#cdb892", 0.95, 70, 0.9, 0.2), linen=M("A_linen", _linen("#f1e9da")),
            brass=flat("A_brass", "#b48e55", 0.28, 1.0), black=flat("A_black", "#15171a", 0.4, 0.6), frame=flat("A_frame", "#16181b", 0.35, 0.7),
            glass=glass_pane(), bed=fabric("A_bed", "#efe8db", 0.9, 220, 0.5, 0.5), bed2=fabric("A_bed2", "#b8a98c", 0.9, 150, 0.5, 0.5),
            accentc=("#7ea597", "#c97d5d", "#e8dcc4"), plant="#4f6b3a", cab=wood("A_cab", "#a08461", 0.38), ceil=plaster("A_ceil", "#f1ece2", 0.95),
            lamp="#ffc98a", art=("#d8c3a0", "#9fb5a7", "#c0714f"))
    if k == "B":      # cooler stone + walnut: limestone, fluted walnut, sand linen, rust leather, smoked brass
        return NS(
            floor=stone_tile("B_floor", "#d3c8b1", "#c4b89e", 1.2, 0.6, 0.28, True, 0.0025), wetfloor=stone_tile("B_wet", "#c9bda5", "#b9ad94", 0.6, 0.3, 0.3),
            plaster=plaster("B_plaster", "#e1d9c9"), ext=plaster("B_ext", "#ddd4c3"), accent=wood("B_walnut_wall", "#4d3624", 0.4, (1.0, 60, 1.0)),
            top=stone_tile("B_top", "#2e2b29", "#252321", 3.0, 1.4, 0.18, True, 0.0005), wood=wood("B_walnut", "#563b27"), wood2=wood("B_walnutlt", "#7a5a3c"),
            sofa=fabric("B_linen", "#cdbb9d", 0.9, 200, 0.5, 0.7), chair=leather("B_rust", "#8c4b2a"), pillow=fabric("B_pillow", "#8f7b5c"),
            pillow2=velvet("B_green", "#2f4b3d"), rug=fabric("B_rug", "#b6a584", 0.95, 60, 0.9, 0.2), linen=M("B_linen_c", _linen("#efe7d8")),
            brass=flat("B_brass", "#7a6445", 0.3, 1.0), black=flat("B_black", "#17181a", 0.4, 0.6), frame=flat("B_frame", "#17181a", 0.35, 0.7),
            glass=glass_pane(), bed=fabric("B_bed", "#e9e1d1", 0.9, 220, 0.5, 0.5), bed2=fabric("B_bed2", "#3a5a49", 0.9, 150, 0.5, 0.5),
            accentc=("#2f4b3d", "#8c4b2a", "#e6dcc6"), plant="#436233", cab=wood("B_cab", "#4e3624", 0.38), ceil=plaster("B_ceil", "#efe9dc", 0.95),
            lamp="#ffbf80", art=("#2f4b3d", "#d3b78a", "#8c4b2a"))
    return NS(      # P: white stone, dark bronze, oyster silk, cognac leather
        floor=stone_tile("P_floor", "#e8e5de", "#dcd8cf", 1.5, 0.75, 0.2, True, 0.0015), wetfloor=stone_tile("P_wet", "#e1ddd3", "#d3cec2", 1.2, 0.6, 0.22),
        plaster=plaster("P_plaster", "#e7e3da"), ext=plaster("P_ext", "#e3dfd5"), accent=stone_tile("P_trav", "#d9cdb4", "#c9bc9f", 1.2, 0.6, 0.3),
        top=stone_tile("P_top", "#ece8df", "#ddd8cc", 3.0, 1.4, 0.15, True, 0.0005), wood=wood("P_oak", "#8e6d47", 0.4), wood2=wood("P_oakdk", "#5f4730"),
        sofa=fabric("P_silk", "#d6cfc1", 0.7, 260, 0.35, 0.9), chair=leather("P_cognac", "#8e5731"), pillow=fabric("P_pillow", "#b4a88f"),
        pillow2=velvet("P_oyster", "#9a9484"), rug=fabric("P_rug", "#cfc7b6", 0.95, 80, 0.9, 0.2), linen=M("P_linen", _linen("#f3eee3")),
        brass=flat("P_bronze", "#3b2f27", 0.3, 1.0), black=flat("P_black", "#141516", 0.4, 0.6), frame=flat("P_frame", "#2a221d", 0.35, 0.8),
        glass=glass_pane(), bed=fabric("P_bed", "#e6e0d3", 0.85, 240, 0.4, 0.7), bed2=fabric("P_bed2", "#8d8473", 0.9, 150, 0.5, 0.5),
        accentc=("#8e5731", "#d9cdb4", "#3b2f27"), plant="#4a6a3a", cab=wood("P_cab", "#6b4f35", 0.38), ceil=plaster("P_ceil", "#f3efe6", 0.95),
        lamp="#ffc58a", art=("#d9cdb4", "#3b2f27", "#8e5731"))


def _linen(hexc):
    def b(nb):
        d = nb.n("ShaderNodeBsdfDiffuse"); d.inputs["Color"].default_value = (*lin(hexc), 1)
        t = nb.n("ShaderNodeBsdfTranslucent"); t.inputs["Color"].default_value = (*lin(hexc), 1)
        m = nb.n("ShaderNodeMixShader"); m.inputs["Fac"].default_value = 0.55
        nb.L(d.outputs[0], m.inputs[1]); nb.L(t.outputs[0], m.inputs[2]); nb.L(m.outputs[0], nb.out.inputs["Surface"])
    return b


class Grp:
    """a piece of furniture with its own facing (radians, local frame: 0 = +u, 90deg = into the room)"""
    def __init__(s, f, u, v, face=0.0):
        s.f, s.u, s.v, s.face = f, u, v, face

    def o(s, du, dv):
        c, sn = math.cos(s.face), math.sin(s.face)
        return s.u + du * c - dv * sn, s.v + du * sn + dv * c

    def box(s, name, du, dv, z0, size, mat, bev=0.01, rot=0.0, seg=3, tag="both"):
        u, v = s.o(du, dv)
        return s.f.box(name, u, v, z0, size, mat, bev, s.face + rot, tag, seg)

    def cyl(s, name, du, dv, z0, r, h, mat, bev=0.004, seg=40, r2=None, tag="both", sx=1.0, sy=1.0):
        u, v = s.o(du, dv)
        return s.f.cyl(name, u, v, z0, r, h, mat, bev, tag, seg, r2, sx, sy, s.face)

    def sph(s, name, du, dv, z, r, mat, sx=1.0, sy=1.0, sz=1.0, tag="both", seg=20):
        u, v = s.o(du, dv)
        return s.f.sph(name, u, v, z, r, mat, sx, sy, sz, tag, seg, s.face)

    def arc(s, name, cdu, cdv, z0, r_in, r_out, h, a0, a1, mat, bev=0.03, tag="both"):
        u, v = s.o(cdu, cdv)
        return s.f.arc(name, u, v, z0, r_in, r_out, h, s.face + a0, s.face + a1, mat, bev, tag)


# ------------------------------------------------------------------ seating, tables
def sofa(f, u, v, face, w, st, d=0.98, mat=None, cush=None, pillows=True, name="sofa"):
    g = Grp(f, u, v, face)
    mat = mat or st.sofa
    g.box(name + "_plinth", 0, 0, 0.0, (d - 0.12, w - 0.14, 0.09), st.black, 0.004)
    g.box(name + "_base", 0, 0, 0.09, (d, w, 0.30), mat, 0.07)
    g.box(name + "_back", -d / 2 + 0.14, 0, 0.39, (0.28, w, 0.46), mat, 0.09)
    for sgn in (-1, 1):
        g.box(name + "_arm", 0, sgn * (w / 2 - 0.15), 0.39, (d, 0.30, 0.30), mat, 0.09)
    n = max(1, round((w - 0.6) / 0.85))
    cw = (w - 0.6) / n
    for i in range(n):
        dv = -(w - 0.6) / 2 + cw * (i + 0.5)
        g.box(f"{name}_seat{i}", 0.08, dv, 0.39, (d - 0.3, cw - 0.015, 0.15), mat, 0.065)
        g.box(f"{name}_bk{i}", -d / 2 + 0.36, dv, 0.54, (0.2, cw - 0.03, 0.40), mat, 0.07)
    if pillows:
        g.box(name + "_p1", -d / 2 + 0.5, -(w / 2 - 0.55), 0.55, (0.14, 0.5, 0.46), cush or st.pillow, 0.07, rot=0.15)
        g.box(name + "_p2", -d / 2 + 0.5, (w / 2 - 0.55), 0.55, (0.14, 0.5, 0.46), st.pillow2, 0.07, rot=-0.12)
    return g


def curved_sofa(f, u, v, face, radius, spread, st, name="csofa"):
    """concave toward +facing; centre of the circle is `radius` ahead of (u,v)"""
    g = Grp(f, u, v, face)
    a0, a1 = PI - spread, PI + spread
    g.arc(name + "_base", radius, 0, 0.1, radius - 0.5, radius + 0.45, 0.30, a0, a1, st.sofa, 0.08)
    g.arc(name + "_back", radius, 0, 0.4, radius + 0.18, radius + 0.45, 0.45, a0, a1, st.sofa, 0.09)
    g.arc(name + "_seat", radius, 0, 0.4, radius - 0.38, radius + 0.2, 0.14, a0 + 0.04, a1 - 0.04, st.sofa, 0.06)
    g.arc(name + "_plinth", radius, 0, 0.0, radius - 0.4, radius + 0.35, 0.1, a0 + 0.05, a1 - 0.05, st.black, 0.004)
    return g


def armchair(f, u, v, face, st, mat=None, w=0.84, name="chair"):
    g = Grp(f, u, v, face)
    mat = mat or st.chair
    g.box(name + "_base", 0, 0, 0.12, (0.86, w, 0.28), mat, 0.1)
    g.box(name + "_back", -0.33, 0, 0.4, (0.2, w, 0.5), mat, 0.1)
    for sgn in (-1, 1):
        g.box(name + "_arm", 0.0, sgn * (w / 2 - 0.08), 0.4, (0.8, 0.16, 0.2), mat, 0.07)
    g.box(name + "_cush", 0.06, 0, 0.4, (0.58, w - 0.24, 0.13), mat, 0.06)
    for sgn in (-1, 1):
        g.box(name + "_leg", 0.3, sgn * (w / 2 - 0.1), 0.0, (0.05, 0.05, 0.12), st.brass, 0.01)
        g.box(name + "_leg", -0.3, sgn * (w / 2 - 0.1), 0.0, (0.05, 0.05, 0.12), st.brass, 0.01)
    return g


def round_table(f, u, v, r, h, st, name="ctable", top=None, base=None):
    f.cyl(name + "_top", u, v, h - 0.045, r, 0.045, top or st.wood, 0.01, seg=64)
    f.cyl(name + "_pedestal", u, v, 0.0, r * 0.45, h - 0.045, base or st.accent, 0.012, seg=48, r2=r * 0.55)


def table(f, u, v, face, w, d, h, st, name="table", top=None):
    g = Grp(f, u, v, face)
    g.box(name + "_top", 0, 0, h - 0.05, (w, d, 0.05), top or st.wood, 0.012)
    for sx in (-1, 1):
        g.box(name + "_leg", sx * (w / 2 - 0.18), 0, 0.0, (0.1, d - 0.25, h - 0.05), st.black if top is None else st.wood2, 0.01)
    return g


def dining_chair(f, u, v, face, st, name="dchair"):
    g = Grp(f, u, v, face)
    g.box(name + "_seat", 0, 0, 0.44, (0.46, 0.46, 0.05), st.chair if st.chair else st.wood, 0.02)
    g.box(name + "_back", -0.21, 0, 0.62, (0.05, 0.46, 0.4), st.chair, 0.025)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.box(name + "_l", sx * 0.2, sy * 0.2, 0.0, (0.035, 0.035, 0.44), st.black, 0.004, seg=2)


def stool(f, u, v, st, h=0.68, name="stool"):
    f.cyl(name + "_seat", u, v, h - 0.07, 0.19, 0.07, st.chair, 0.025)
    f.cyl(name + "_stem", u, v, 0.0, 0.025, h - 0.07, st.brass, 0.0, seg=16)
    f.cyl(name + "_foot", u, v, 0.0, 0.16, 0.02, st.brass, 0.005)


def rug(f, u, v, w, d, st, rot=0.0, mat=None):
    f.box("rug", u, v, 0.0, (w, d, 0.02), mat or st.rug, 0.008, rot)


def floor_lamp(f, u, v, st, h=1.55, name="flamp"):
    f.cyl(name + "_base", u, v, 0.0, 0.13, 0.025, st.black, 0.005)
    f.cyl(name + "_pole", u, v, 0.0, 0.011, h, st.black, 0.0, seg=12)
    sh = f.cyl(name + "_shade", u, v, h - 0.05, 0.19, 0.3, M("shade_glow", lambda nb: _glow(nb, "#ffc98a", 3.0)), 0.0, r2=0.15)
    f.point(name + "_l", u, v, h + 0.1, 45, r=0.12)


def _glow(nb, hexc, strength):
    e = nb.n("ShaderNodeEmission"); e.inputs["Color"].default_value = (*lin(hexc), 1); e.inputs["Strength"].default_value = strength
    t = nb.n("ShaderNodeBsdfTranslucent"); t.inputs["Color"].default_value = (*lin(hexc), 1)
    m = nb.n("ShaderNodeMixShader"); m.inputs["Fac"].default_value = 0.5
    nb.L(e.outputs[0], m.inputs[1]); nb.L(t.outputs[0], m.inputs[2]); nb.L(m.outputs[0], nb.out.inputs["Surface"])


def table_lamp(f, u, v, z, st, name="tlamp", watts=18):
    f.cyl(name + "_base", u, v, z, 0.07, 0.2, st.brass, 0.01, r2=0.045)
    f.cyl(name + "_shade", u, v, z + 0.17, 0.13, 0.22, M("shade_glow", lambda nb: _glow(nb, "#ffc98a", 3.0)), 0.0, r2=0.1)
    f.point(name + "_l", u, v, z + 0.3, watts, r=0.08)


def plant(f, u, v, st, h=1.7, name="plant", seed=1, pot=None):
    rnd = random.Random(seed)
    f.cyl(name + "_pot", u, v, 0.0, 0.24, 0.42, pot or st.accent, 0.03, r2=0.2)
    f.cyl(name + "_soil", u, v, 0.4, 0.2, 0.02, flat("soil", "#1a1410", 0.9), 0, seg=24)
    f.cyl(name + "_trunk", u, v, 0.4, 0.022, h - 0.4, wood("trunk", "#4a3a2a"), 0, seg=10)
    lf = M("leaf_" + st.plant, lambda nb: psdf(nb, lin(st.plant), 0.5, 0.0, Subsurface_Weight=0.15))
    for i in range(34):
        t = rnd.random()
        a = rnd.uniform(0, 2 * PI)
        r = 0.08 + 0.32 * math.sin(t * PI * 0.9) * (0.55 + 0.45 * rnd.random())
        z = 0.7 + (h - 0.7) * t
        o = f.sph(f"{name}_l{i}", u + r * math.cos(a), v + r * math.sin(a), z, 0.2, lf, 0.55, 0.17, 1.0, seg=10)
        o.rotation_euler = (rnd.uniform(-0.6, 0.6), rnd.uniform(-0.5, 0.5), a + rnd.uniform(-0.5, 0.5))


def art(f, u, v, z, w, h, face, st, seed=1, name="art"):
    """framed abstract canvas hung on a wall; `face` points away from the wall"""
    g = Grp(f, u, v, face)
    g.box(name + "_frame", 0, 0, z, (0.045, w, h), st.frame, 0.004, seg=2, tag="room")
    g.box(name + "_cv", 0.026, 0, z + 0.03, (0.012, w - 0.06, h - 0.06), art_mat(st, seed), 0, seg=2, tag="room")


def art_mat(st, seed):
    from al_core import art as _art
    return _art(f"art_{st.accentc[0]}_{seed}", list(st.art), seed)


def books(f, u, v, z, w, face, rnd, st, n=18, h=0.28, tag="both"):
    g = Grp(f, u, v, face)
    cols = ["#d9cdb4", "#8e6d47", "#3a4a44", "#b5603f", "#e8e0d0", "#22262a", "#7b8a7a", "#a89472"]
    mats = [flat("bk" + c, c, 0.7) for c in cols]
    x = -w / 2 + 0.03
    for i in range(n):
        t = rnd.uniform(0.022, 0.045)
        hh = h * rnd.uniform(0.78, 1.05)
        if x + t > w / 2 - 0.03:
            break
        g.box(f"bk{i}", 0, x + t / 2, z, (0.22, t, hh), rnd.choice(mats), 0.002, seg=1, tag=tag)
        x += t + 0.002


# ------------------------------------------------------------------ beds, wardrobes, baths
def bed(f, u, v, face, st, size=(1.9, 2.15), head=True, name="bed", throw=None):
    """face points from the headboard toward the foot of the bed; (u,v) is the centre of the mattress"""
    w, l = size
    g = Grp(f, u, v, face)
    g.box(name + "_plinth", 0, 0, 0.0, (l + 0.08, w - 0.1, 0.12), st.black, 0.004)
    g.box(name + "_frame", 0, 0, 0.12, (l + 0.06, w + 0.06, 0.22), st.wood, 0.03)
    g.box(name + "_matt", 0, 0, 0.34, (l, w, 0.26), st.bed, 0.07)
    if head:
        g.box(name + "_head", -l / 2 - 0.08, 0, 0.12, (0.14, w + 0.5, 1.15), st.accent if st.accent else st.wood, 0.03)
        g.box(name + "_pad", -l / 2 + 0.02, 0, 0.5, (0.1, w - 0.1, 0.52), st.pillow, 0.05)
    n = 2 if w < 2.1 else 3
    for i in range(n):
        dv = (i - (n - 1) / 2) * (w / n)
        g.box(f"{name}_pil{i}", -l / 2 + 0.3, dv, 0.6, (0.16, w / n - 0.07, 0.5), st.bed, 0.06, rot=0.02 * (i - 1))
        g.box(f"{name}_pil2{i}", -l / 2 + 0.52, dv, 0.6, (0.12, w / n - 0.2, 0.4), st.pillow, 0.055, rot=-0.03 * (i - 1))
    g.box(name + "_throw", l / 2 - 0.62, 0, 0.6, (0.62, w + 0.04, 0.045), throw or st.bed2, 0.02)
    g.box(name + "_throw2", l / 2 - 0.3, 0, 0.5, (0.04, w + 0.05, 0.3), throw or st.bed2, 0.02)
    for sgn in (-1, 1):
        dv = sgn * (w / 2 + 0.55)
        g.box(f"{name}_ns", -l / 2 + 0.1, dv, 0.0, (0.42, 0.5, 0.5), st.wood, 0.015)
        gg = Grp(f, *g.o(-l / 2 + 0.1, dv), face)
        table_lamp(f, *g.o(-l / 2 + 0.1, dv), 0.5, st, name=f"{name}_tl{sgn}", watts=14)
    return g


def wardrobe(f, u, v, face, w, st, h=2.5, d=0.62, name="ward", mat=None):
    g = Grp(f, u, v, face)
    mat = mat or st.cab
    g.box(name + "_body", 0, 0, 0.0, (d, w, h), mat, 0.006)
    n = int(w / 0.09)
    for i in range(n):
        g.box(f"{name}_fl{i}", d / 2 + 0.008, -w / 2 + (i + 0.5) * w / n, 0.04, (0.016, 0.06, h - 0.08), mat, 0.004, seg=1)
    for sgn in (-1, 1):
        g.box(f"{name}_pull", d / 2 + 0.04, sgn * 0.03, h * 0.45, (0.02, 0.02, 0.5), st.brass, 0.004, seg=1)


def tub(f, u, v, face, st, name="tub", L=1.75, Wd=0.82):
    g = Grp(f, u, v, face)
    mat = flat("tub_stone", "#efece5", 0.28, 0.0)
    g.box(name + "_out", 0, 0, 0.0, (L, Wd, 0.58), mat, 0.28, seg=8)
    g.box(name + "_water", 0, 0, 0.5, (L - 0.2, Wd - 0.2, 0.07), flat("tub_in", "#d7dfe0", 0.12, 0.0), 0.16, seg=6)
    g.cyl(name + "_tap", -L / 2 - 0.1, 0, 0.0, 0.015, 0.8, st.brass, 0.0, seg=12)
    g.box(name + "_arm", -L / 2 - 0.02, 0, 0.78, (0.18, 0.02, 0.02), st.brass, 0.0, seg=1)


def vanity(f, u, v, face, w, st, name="van"):
    g = Grp(f, u, v, face)
    g.box(name + "_cab", 0, 0, 0.1, (0.55, w, 0.7), st.wood, 0.012)
    g.box(name + "_plinth", 0, 0, 0.0, (0.45, w - 0.1, 0.1), st.black, 0.004)
    g.box(name + "_top", 0.02, 0, 0.8, (0.6, w + 0.04, 0.04), st.top, 0.006)
    n = 2 if w > 1.5 else 1
    for i in range(n):
        dv = (i - (n - 1) / 2) * (w / n)
        g.cyl(name + f"_bowl{i}", 0.04, dv, 0.84, 0.19, 0.12, flat("bowl", "#f3f0ea", 0.15), 0.03, r2=0.17)
        g.cyl(name + f"_tap{i}", -0.2, dv, 0.84, 0.014, 0.26, st.brass, 0.0, seg=12)
        g.box(name + f"_spout{i}", -0.12, dv, 1.06, (0.16, 0.022, 0.022), st.brass, 0.0, seg=1)
        g.box(name + f"_mir{i}", -0.285, dv, 1.05, (0.02, w / n - 0.12, 1.15), mirror(), 0.0, seg=1)
        g.box(name + f"_scn{i}", -0.265, dv + (w / n) / 2 - 0.05, 1.5, (0.05, 0.04, 0.3), M("sconce", lambda nb: _glow(nb, "#ffd9a8", 6.0)), 0.01)


def toilet(f, u, v, face, name="wc"):
    g = Grp(f, u, v, face)
    w = flat("porc", "#f2f0ea", 0.12)
    g.box(name + "_bowl", 0.08, 0, 0.0, (0.5, 0.36, 0.4), w, 0.13)
    g.box(name + "_tank", -0.2, 0, 0.0, (0.2, 0.36, 0.78), w, 0.05)


def shower(f, u, v, face, w, d, st, name="shw", H=2.3):
    """glass-fronted stone recess; face points out of the shower toward the room"""
    g = Grp(f, u, v, face)
    g.box(name + "_tray", 0, 0, 0.0, (d, w, 0.03), st.wetfloor, 0.004)
    g.box(name + "_glass", d / 2, 0, 0.03, (0.012, w, H - 0.03), st.glass, 0.0, seg=1)
    g.box(name + "_glass2", 0, w / 2, 0.03, (d, 0.012, H - 0.03), st.glass, 0.0, seg=1)
    g.box(name + "_rail", d / 2, 0, H - 0.04, (0.03, w, 0.03), st.brass, 0.004, seg=1)
    g.cyl(name + "_head", -d / 2 + 0.3, 0, H - 0.2, 0.12, 0.02, st.brass, 0.004)
    g.cyl(name + "_arm", -d / 2 + 0.05, 0, H - 0.18, 0.012, 0.01, st.brass, 0.0, seg=10)
    g.box(name + "_niche", -d / 2 + 0.02, w / 2 - 0.4, 1.1, (0.04, 0.45, 0.28), flat("niche", "#1c1a18", 0.9), 0.0)


# ------------------------------------------------------------------ kitchen
def kitchen_run(f, u, v, face, w, st, name="kit", sink=True, cook=True, upper=True, H=2.95):
    """a base-cabinet run with a stone top; (u,v) is the centre of the back face, face points into the room"""
    g = Grp(f, u, v, face)
    d = 0.62
    g.box(name + "_plinth", d / 2 + 0.0, 0, 0.0, (d - 0.08, w - 0.02, 0.1), st.black, 0.004)
    g.box(name + "_base", d / 2, 0, 0.1, (d, w, 0.78), st.cab, 0.006)
    n = int(w / 0.6)
    for i in range(1, n):
        g.box(f"{name}_gap{i}", d + 0.003, -w / 2 + i * w / n, 0.12, (0.006, 0.006, 0.74), st.black, 0.0, seg=1)
    g.box(name + "_top", d / 2 + 0.02, 0, 0.88, (d + 0.04, w + 0.02, 0.04), st.top, 0.004)
    g.box(name + "_splash", 0.012, 0, 0.92, (0.02, w, 0.62), st.accent, 0.0, seg=1)
    if sink:
        g.box(name + "_sink", d / 2 + 0.04, -w * 0.18, 0.885, (0.5, 0.7, 0.012), flat("steel", "#8d9195", 0.25, 1.0), 0.0, seg=1)
        g.cyl(name + "_tap", 0.15, -w * 0.18, 0.9, 0.014, 0.3, st.brass, 0.0, seg=12)
        g.box(name + "_spout", 0.24, -w * 0.18, 1.18, (0.18, 0.022, 0.022), st.brass, 0.0, seg=1)
    if cook:
        g.box(name + "_hob", d / 2 + 0.02, w * 0.2, 0.905, (0.52, 0.78, 0.008), flat("glass_black", "#0c0d0f", 0.08, 0.2), 0.0, seg=1)
        for i in range(4):
            g.cyl(f"{name}_ring{i}", d / 2 + 0.02 + (-0.12 if i < 2 else 0.12), w * 0.2 + (-0.2 if i % 2 else 0.2), 0.909, 0.08, 0.002, flat("ring", "#2a2c30", 0.3, 0.8), 0.0, seg=24)
    if upper:
        g.box(name + "_up", 0.17, 0, H - 0.65 - 0.35, (0.34, w, 0.65), st.cab, 0.006)


def pendant(f, u, v, z_top, drop, st, r=0.2, name="pend"):
    f.cyl(name + "_cord", u, v, z_top - drop, 0.004, drop, st.black, 0.0, seg=6, tag="room")
    f.cyl(name + "_shade", u, v, z_top - drop - 0.2, r, 0.22, M("pend_glow", lambda nb: _glow(nb, "#ffcf99", 4.0)), 0.0, r2=r * 0.35, tag="room")
    f.point(name + "_l", u, v, z_top - drop - 0.12, 40, r=0.1)
