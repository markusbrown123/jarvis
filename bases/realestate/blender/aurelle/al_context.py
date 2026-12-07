"""Blue-hour world, harbor water and the far skyline. +Y is east (the view side); the sun has set in the west (-Y)."""
import math, random
import bpy
from mathutils import Vector
from al_core import *
import al_core as C


def world(sun_elev=-2.0, strength=1.0, rot_deg=180.0, air=1.0, dust=1.0, dark=None):
    w = bpy.data.worlds.new("dusk")
    C.SC.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = strength
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_elevation = math.radians(sun_elev)
    sky.sun_rotation = math.radians(rot_deg)
    sky.sun_disc = sun_elev > 0.5
    sky.air_density = air
    for nm in ('aerosol_density','dust_density'):
        if hasattr(sky, nm):
            setattr(sky, nm, dust)
    sky.altitude = 40.0
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return sky


def studio_world(hexc="#0b1019", strength=1.0):
    w = bpy.data.worlds.new("studio")
    C.SC.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*lin(hexc), 1)
    bg.inputs["Strength"].default_value = strength


def grid_windows(nb, cw=3.6, ch=3.4, lit=0.5, warm="#ffd7a0", cool="#cfe2ff", strength=3.0, seed=0.0, base="#151c28", rough=0.35, refl=0.5, metal=0.0, ambient=0.0):
    """facade shader: lit/unlit window panes on a grid, driven by Object coordinates (u = x + y works for axis-aligned faces)"""
    p = psdf(nb, lin(base), rough, metal, Specular_IOR_Level=refl)
    tc = nb.n("ShaderNodeTexCoord")
    sep = nb.n("ShaderNodeSeparateXYZ")
    nb.L(tc.outputs["Object"], sep.inputs["Vector"])
    oi = nb.n("ShaderNodeObjectInfo")
    u = nb.n("ShaderNodeMath", operation="ADD")
    nb.L(sep.outputs["X"], u.inputs[0]); nb.L(sep.outputs["Y"], u.inputs[1])
    us = nb.n("ShaderNodeMath", operation="DIVIDE"); us.inputs[1].default_value = cw
    nb.L(u.outputs[0], us.inputs[0])
    vs = nb.n("ShaderNodeMath", operation="DIVIDE"); vs.inputs[1].default_value = ch
    nb.L(sep.outputs["Z"], vs.inputs[0])
    fu = nb.n("ShaderNodeMath", operation="FLOOR"); nb.L(us.outputs[0], fu.inputs[0])
    fv = nb.n("ShaderNodeMath", operation="FLOOR"); nb.L(vs.outputs[0], fv.inputs[0])
    ru = nb.n("ShaderNodeMath", operation="FRACT"); nb.L(us.outputs[0], ru.inputs[0])
    rv = nb.n("ShaderNodeMath", operation="FRACT"); nb.L(vs.outputs[0], rv.inputs[0])
    cmb = nb.n("ShaderNodeCombineXYZ")
    nb.L(fu.outputs[0], cmb.inputs["X"]); nb.L(fv.outputs[0], cmb.inputs["Y"])
    sd = nb.n("ShaderNodeMath", operation="MULTIPLY"); sd.inputs[1].default_value = 91.7
    nb.L(oi.outputs["Random"], sd.inputs[0])
    nb.L(sd.outputs[0], cmb.inputs["Z"])
    wn = nb.n("ShaderNodeTexWhiteNoise", noise_dimensions="3D")
    nb.L(cmb.outputs[0], wn.inputs["Vector"])
    lit_m = nb.n("ShaderNodeMath", operation="LESS_THAN"); lit_m.inputs[1].default_value = lit
    nb.L(wn.outputs["Value"], lit_m.inputs[0])

    def band(src, lo, hi):
        a = nb.n("ShaderNodeMath", operation="GREATER_THAN"); a.inputs[1].default_value = lo
        b = nb.n("ShaderNodeMath", operation="LESS_THAN"); b.inputs[1].default_value = hi
        nb.L(src.outputs[0], a.inputs[0]); nb.L(src.outputs[0], b.inputs[0])
        m = nb.n("ShaderNodeMath", operation="MULTIPLY")
        nb.L(a.outputs[0], m.inputs[0]); nb.L(b.outputs[0], m.inputs[1])
        return m
    bu, bv = band(ru, 0.12, 0.88), band(rv, 0.2, 0.82)
    pane = nb.n("ShaderNodeMath", operation="MULTIPLY"); nb.L(bu.outputs[0], pane.inputs[0]); nb.L(bv.outputs[0], pane.inputs[1])
    on = nb.n("ShaderNodeMath", operation="MULTIPLY"); nb.L(pane.outputs[0], on.inputs[0]); nb.L(lit_m.outputs[0], on.inputs[1])
    hue = nb.n("ShaderNodeMath", operation="GREATER_THAN"); hue.inputs[1].default_value = 0.45
    wn2 = nb.n("ShaderNodeTexWhiteNoise", noise_dimensions="3D")
    cmb2 = nb.n("ShaderNodeCombineXYZ")
    nb.L(fv.outputs[0], cmb2.inputs["X"]); nb.L(fu.outputs[0], cmb2.inputs["Y"])
    nb.L(cmb2.outputs[0], wn2.inputs["Vector"])
    nb.L(wn2.outputs["Value"], hue.inputs[0])
    col = nb.mix(hue.outputs[0], (*lin(warm), 1), (*lin(cool), 1))
    # dim the lower part of each pane a touch so lit rooms read as depth, not flat colour
    grad = nb.n("ShaderNodeMath", operation="MULTIPLY_ADD"); grad.inputs[1].default_value = -0.7; grad.inputs[2].default_value = 1.15
    nb.L(rv.outputs[0], grad.inputs[0])
    es = nb.n("ShaderNodeMath", operation="MULTIPLY"); es.inputs[1].default_value = strength
    nb.L(on.outputs[0], es.inputs[0])
    am = nb.n("ShaderNodeMath", operation="MULTIPLY"); am.inputs[1].default_value = ambient * strength
    nb.L(pane.outputs[0], am.inputs[0])
    es1 = nb.n("ShaderNodeMath", operation="ADD"); nb.L(es.outputs[0], es1.inputs[0]); nb.L(am.outputs[0], es1.inputs[1])
    es2 = nb.n("ShaderNodeMath", operation="MULTIPLY")
    nb.L(es1.outputs[0], es2.inputs[0]); nb.L(grad.outputs[0], es2.inputs[1])
    nb.L(col, p.inputs["Emission Color"])
    nb.L(es2.outputs[0], p.inputs["Emission Strength"])
    return p


def skyline(elev, seed=3, n=46, r0=1300.0, r1=2700.0, arc_deg=150.0, hmax=190.0, east=True, density=0.5):
    """boxes on the far shore; ground plane is the water at z=-elev, buildings stand on a shore at z=-elev"""
    rnd = random.Random(seed)
    base = -elev
    mat = M("skyline_w", lambda nb: grid_windows(nb, 9.0, 7.0, density * 0.7, strength=1.1, base="#0f1520"))
    for i in range(n):
        a = math.radians(90 + (rnd.random() - 0.5) * arc_deg)         # around +Y (east)
        r = rnd.uniform(r0, r1)
        w, d = rnd.uniform(35, 95), rnd.uniform(35, 70)
        tall = rnd.random() < 0.18
        h = rnd.uniform(70, hmax) if tall else rnd.uniform(25, 85)
        box(f"sk{i}", (r * math.cos(a), r * math.sin(a), base + h / 2), (w, d, h), mat, bev=0.0, rz=rnd.uniform(-0.2, 0.2), tag="ctx")
    # shore strip + a few dark low blocks with lit windows between towers
    box("shore", (0, 1500, base - 1), (6000, 500, 3), flat("shore_m", "#0d121b", 0.9), bev=0, tag="ctx")


def water(elev, size=12000.0, hexc="#07202e", rough=0.035, wave=0.5):
    def b(nb):
        p = psdf(nb, lin(hexc), rough, 0.0, Specular_IOR_Level=0.5, IOR=1.333)
        n1 = nb.n("ShaderNodeTexNoise")
        nb.L(nb.coords((0.035, 0.012, 1.0)), n1.inputs["Vector"])
        n1.inputs["Detail"].default_value = 7
        n1.inputs["Roughness"].default_value = 0.6
        n2 = nb.n("ShaderNodeTexNoise")
        nb.L(nb.coords((0.5, 0.18, 1.0)), n2.inputs["Vector"])
        n2.inputs["Detail"].default_value = 4
        h = nb.mix(0.35, n1.outputs["Fac"], n2.outputs["Fac"], dt="FLOAT")
        nb.L(nb.bump(h, wave, 0.2), p.inputs["Normal"])
    m = M("harbor_water", b)
    bm = bmesh.new()
    s = size / 2
    vs = [bm.verts.new(p) for p in ((-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0))]
    bm.faces.new(vs)
    from al_core import _obj
    return _obj("water", bm, m, (0, 0, -elev), 0.0, "ctx", smooth=False)
