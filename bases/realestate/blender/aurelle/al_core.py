"""Aurelle Tower (fictional) Blender kit: materials, primitives, render set-up. Blender 5.2, headless.
Units are metres. Blender frame: X along the floor's width, +Y = outside the glass (east, the harbor), interior at Y<0.
The explorer's plan (x right, y down the page) maps to Blender (x, -y); see al_plans.py."""
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix

F = 0.3048
SC = bpy.context.scene
_M = {}
TAGS = {}


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c)


def reset():
    global SC
    bpy.ops.wm.read_factory_settings(use_empty=True)
    SC = bpy.context.scene
    _M.clear(); TAGS.clear()
    return SC


# ----------------------------------------------------------------------------- nodes
class NB:
    def __init__(self, mat):
        self.nt = mat.node_tree
        self.nt.nodes.clear()
        self.out = self.nt.nodes.new("ShaderNodeOutputMaterial")
        self.out.location = (900, 0)

    def n(self, kind, **kw):
        nd = self.nt.nodes.new(kind)
        for k, v in kw.items():
            if k.startswith("i_"):
                nd.inputs[k[2:].replace("_", " ")].default_value = v
            else:
                setattr(nd, k, v)
        return nd

    def L(self, a, b):
        self.nt.links.new(a, b)

    def mix(self, fac, a, b, blend="MIX", dt="RGBA"):
        m = self.n("ShaderNodeMix", data_type=dt, blend_type=blend)
        ids = {s.identifier: s for s in m.inputs}
        outs = {s.identifier: s for s in m.outputs}
        sfx = "Color" if dt == "RGBA" else "Float"
        for sock, v in ((ids["Factor_Float"], fac), (ids["A_" + sfx], a), (ids["B_" + sfx], b)):
            if isinstance(v, bpy.types.NodeSocket):
                self.L(v, sock)
            elif v is not None:
                sock.default_value = v
        return outs["Result_" + sfx]

    def coords(self, scale=(1, 1, 1), rot=(0, 0, 0)):
        tc = self.n("ShaderNodeTexCoord")
        mp = self.n("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = scale
        mp.inputs["Rotation"].default_value = rot
        self.L(tc.outputs["Object"], mp.inputs["Vector"])
        return mp.outputs["Vector"]

    def bump(self, height, strength, dist=0.01):
        b = self.n("ShaderNodeBump")
        b.inputs["Strength"].default_value = strength
        b.inputs["Distance"].default_value = dist
        self.L(height, b.inputs["Height"])
        return b.outputs["Normal"]

    def ramp(self, fac, stops, interp="LINEAR"):
        r = self.n("ShaderNodeValToRGB")
        r.color_ramp.interpolation = interp
        el = r.color_ramp.elements
        while len(el) < len(stops):
            el.new(0.5)
        for e, (p, c) in zip(el, stops):
            e.position = p
            e.color = (*c[:3], 1.0) if len(c) == 3 else c
        self.L(fac, r.inputs["Fac"])
        return r.outputs["Color"]


def _new(name):
    if name in _M:
        return None
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    _M[name] = m
    return m


def psdf(nb, color, rough=0.5, metal=0.0, **kw):
    p = nb.n("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = (*color, 1.0) if len(color) == 3 else color
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    for k, v in kw.items():
        p.inputs[k.replace("_", " ")].default_value = v
    nb.L(p.outputs["BSDF"], nb.out.inputs["Surface"])
    return p


def M(name, builder=None):
    """Get-or-build a material. builder(nb) wires nodes."""
    if name in _M:
        return _M[name]
    m = _new(name)
    nb = NB(m)
    builder(nb)
    return m


def flat(name, hexc, rough=0.5, metal=0.0, **kw):
    return M(name, lambda nb: psdf(nb, lin(hexc), rough, metal, **kw))


def emit(name, hexc, strength=5.0):
    def b(nb):
        e = nb.n("ShaderNodeEmission")
        e.inputs["Color"].default_value = (*lin(hexc), 1)
        e.inputs["Strength"].default_value = strength
        nb.L(e.outputs["Emission"], nb.out.inputs["Surface"])
    return M(name, b)


def fabric(name, hexc, rough=0.9, loop=260.0, bump=0.35, sheen=0.6):
    def b(nb):
        p = psdf(nb, lin(hexc), rough, Sheen_Weight=sheen, Sheen_Roughness=0.5)
        n1 = nb.n("ShaderNodeTexNoise")
        nb.L(nb.coords((loop, loop, loop)), n1.inputs["Vector"])
        n1.inputs["Detail"].default_value = 3
        nb.L(nb.bump(n1.outputs["Fac"], bump, 0.004), p.inputs["Normal"])
    return M(name, b)


def velvet(name, hexc):
    return M(name, lambda nb: psdf(nb, lin(hexc), 0.75, Sheen_Weight=1.0, Sheen_Roughness=0.35))


def leather(name, hexc):
    def b(nb):
        p = psdf(nb, lin(hexc), 0.42, Coat_Weight=0.25, Coat_Roughness=0.3)
        n1 = nb.n("ShaderNodeTexVoronoi")
        nb.L(nb.coords((90, 90, 90)), n1.inputs["Vector"])
        nb.L(nb.bump(n1.outputs["Distance"], 0.25, 0.002), p.inputs["Normal"])
    return M(name, b)


def plaster(name, hexc, rough=0.88):
    def b(nb):
        p = psdf(nb, lin(hexc), rough)
        n1 = nb.n("ShaderNodeTexNoise")
        nb.L(nb.coords((6, 6, 6)), n1.inputs["Vector"])
        n1.inputs["Detail"].default_value = 8
        nb.L(nb.bump(n1.outputs["Fac"], 0.12, 0.02), p.inputs["Normal"])
    return M(name, b)


def planks(name, c1, c2, width=0.2, length=1.8, rough=0.38, mortar=0.0035):
    """wide-plank floor: Brick texture on object x/y, colour variation per plank, grain bump"""
    def b(nb):
        p = psdf(nb, lin(c1), rough, Coat_Weight=0.08, Coat_Roughness=0.2)
        br = nb.n("ShaderNodeTexBrick", offset=0.37, offset_frequency=2)
        nb.L(nb.coords((1, 1, 1)), br.inputs["Vector"])
        br.inputs["Color1"].default_value = (*lin(c1), 1)
        br.inputs["Color2"].default_value = (*lin(c2), 1)
        br.inputs["Mortar"].default_value = (*[v * 0.35 for v in lin(c2)], 1)
        br.inputs["Scale"].default_value = 1.0
        br.inputs["Mortar Size"].default_value = mortar
        br.inputs["Mortar Smooth"].default_value = 0.1
        br.inputs["Bias"].default_value = 0.0
        br.inputs["Brick Width"].default_value = length
        br.inputs["Row Height"].default_value = width
        g = nb.n("ShaderNodeTexNoise")
        nb.L(nb.coords((2.5, 55, 2.5), (0, 0, 0.0)), g.inputs["Vector"])
        g.inputs["Detail"].default_value = 6
        g.inputs["Roughness"].default_value = 0.65
        g2 = nb.n("ShaderNodeTexNoise")
        nb.L(nb.coords((9, 9, 9)), g2.inputs["Vector"])
        col = nb.mix(0.22, br.outputs["Color"], nb.ramp(g.outputs["Fac"], [(0.3, (0.55,) * 3), (0.7, (1.1,) * 3)]), "MULTIPLY")
        nb.L(col, p.inputs["Base Color"])
        h = nb.mix(0.5, g.outputs["Fac"], br.outputs["Fac"], dt="FLOAT")
        nb.L(nb.bump(h, 0.35, 0.004), p.inputs["Normal"])
    return M(name, b)


def stone_tile(name, c1, c2, tw=0.9, th=0.9, rough=0.3, vein=True, joint=0.003):
    def b(nb):
        p = psdf(nb, lin(c1), rough)
        br = nb.n("ShaderNodeTexBrick", offset=0.5, offset_frequency=2)
        nb.L(nb.coords(), br.inputs["Vector"])
        br.inputs["Color1"].default_value = (*lin(c1), 1)
        br.inputs["Color2"].default_value = (*lin(c2), 1)
        br.inputs["Mortar"].default_value = (*[v * 0.5 for v in lin(c2)], 1)
        br.inputs["Mortar Size"].default_value = joint
        br.inputs["Mortar Smooth"].default_value = 0.15
        br.inputs["Brick Width"].default_value = tw
        br.inputs["Row Height"].default_value = th
        col = br.outputs["Color"]
        if vein:
            w = nb.n("ShaderNodeTexWave", wave_type="BANDS", bands_direction="DIAGONAL")
            nb.L(nb.coords((0.8, 0.8, 0.8)), w.inputs["Vector"])
            w.inputs["Scale"].default_value = 1.6
            w.inputs["Distortion"].default_value = 9
            w.inputs["Detail"].default_value = 5
            col = nb.mix(0.35, col, nb.ramp(w.outputs["Fac"], [(0.35, (0.82,) * 3), (0.62, (1.04,) * 3)]), "MULTIPLY")
        nb.L(col, p.inputs["Base Color"])
        nb.L(nb.bump(br.outputs["Fac"], 0.3, 0.003), p.inputs["Normal"])
    return M(name, b)


def wood(name, hexc, rough=0.42, grain=(2.0, 40.0, 2.0)):
    def b(nb):
        p = psdf(nb, lin(hexc), rough, Coat_Weight=0.1, Coat_Roughness=0.25)
        g = nb.n("ShaderNodeTexNoise")
        nb.L(nb.coords(grain), g.inputs["Vector"])
        g.inputs["Detail"].default_value = 8
        nb.L(nb.mix(0.35, lin(hexc) and (*lin(hexc), 1), nb.ramp(g.outputs["Fac"], [(0.3, (0.62,) * 3), (0.7, (1.12,) * 3)]), "MULTIPLY"), p.inputs["Base Color"])
        nb.L(nb.bump(g.outputs["Fac"], 0.25, 0.002), p.inputs["Normal"])
    return M(name, b)


def glass_pane(name="glass", alpha=0.07, tint="#a9c3d6"):
    return M(name, lambda nb: psdf(nb, lin(tint), 0.02, 0.0, Alpha=alpha, IOR=1.5))


def mirror(name="mirror"):
    return flat(name, "#a9b4bd", 0.03, 0.85)


def art(name, hexes, seed=1):
    """abstract canvas: a coloured noise field through a 3-stop ramp"""
    def b(nb):
        p = psdf(nb, lin(hexes[0]), 0.7)
        n1 = nb.n("ShaderNodeTexNoise")
        nb.L(nb.coords((1.6, 1.6, 1.6), (0, 0, seed)), n1.inputs["Vector"])
        n1.inputs["Distortion"].default_value = 1.4
        n1.inputs["Detail"].default_value = 3
        stops = [(0.30, lin(hexes[0])), (0.50, lin(hexes[1 % len(hexes)])), (0.68, lin(hexes[2 % len(hexes)]))]
        nb.L(nb.ramp(n1.outputs["Fac"], stops), p.inputs["Base Color"])
    return M(name, b)


# ----------------------------------------------------------------------------- primitives
def _coll(tag):
    return SC.collection


def reg(ob, tag):
    if tag:
        TAGS.setdefault(tag, []).append(ob)
    return ob


def _obj(name, bm, mat, c, rz, tag, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    SC.collection.objects.link(ob)
    ob.location = c
    ob.rotation_euler = (0, 0, rz)
    if mat:
        me.materials.append(mat)
    if smooth:
        me.shade_smooth()
    return reg(ob, tag)


def bevel(ob, width, seg=3, angle=35):
    m = ob.modifiers.new("bv", "BEVEL")
    m.width = width
    m.segments = seg
    m.limit_method = "ANGLE"
    m.angle_limit = math.radians(angle)
    m.harden_normals = True
    return ob


def box(name, c, s, mat, bev=0.01, rz=0.0, tag=None, seg=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= s[0]; v.co.y *= s[1]; v.co.z *= s[2]
    ob = _obj(name, bm, mat, c, rz, tag)
    if bev > 0:
        bevel(ob, min(bev, 0.48 * min(s)), seg)
    return ob


def cyl(name, c, r, h, mat, bev=0.004, rz=0.0, tag=None, seg=48, r2=None, sx=1.0, sy=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=(r if r2 is None else r2), depth=h)
    for v in bm.verts:
        v.co.x *= sx; v.co.y *= sy
    ob = _obj(name, bm, mat, c, rz, tag)
    if bev > 0:
        bevel(ob, min(bev, 0.45 * h, 0.45 * r), 2)
    return ob


def sph(name, c, r, mat, sx=1.0, sy=1.0, sz=1.0, tag=None, seg=24, rz=0.0, rx=0.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(8, seg // 2), radius=r)
    for v in bm.verts:
        v.co.x *= sx; v.co.y *= sy; v.co.z *= sz
    return _obj(name, bm, mat, c, rz, tag)


def arc(name, c, r_in, r_out, h, a0, a1, mat, bev=0.03, tag=None, steps=28, z0=0.0):
    """annular block between angles a0..a1 (radians, ccw from +X), base at z0, height h"""
    bm = bmesh.new()
    top, bot = [], []
    for i in range(steps + 1):
        a = a0 + (a1 - a0) * i / steps
        ca, sa = math.cos(a), math.sin(a)
        row = []
        for r in (r_in, r_out):
            row.append((bm.verts.new((r * ca, r * sa, z0)), bm.verts.new((r * ca, r * sa, z0 + h))))
        bot.append(row)
    for i in range(steps):
        (i0b, i0t), (o0b, o0t) = bot[i]
        (i1b, i1t), (o1b, o1t) = bot[i + 1]
        bm.faces.new((i0b, o0b, o1b, i1b))      # bottom
        bm.faces.new((i0t, i1t, o1t, o0t))      # top
        bm.faces.new((o0b, o0t, o1t, o1b))      # outer
        bm.faces.new((i0b, i1b, i1t, i0t))      # inner
    (a, b), (c2, d) = bot[0]
    bm.faces.new((a, b, d, c2))
    (a, b), (c2, d) = bot[-1]
    bm.faces.new((a, c2, d, b))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _obj(name, bm, mat, c, 0.0, tag)
    if bev > 0:
        bevel(ob, bev, 3)
    return ob


def cloth(name, c, w, h, mat, folds=14, amp=0.05, nx=140, nz=2, tag=None, rz=0.0, ph=0.0):
    """curtain panel in the XZ plane (hangs from z=h to 0), pleated along X"""
    bm = bmesh.new()
    rows = []
    for j in range(nz + 1):
        row = []
        for i in range(nx + 1):
            x = (i / nx - 0.5) * w
            y = amp * math.sin(2 * math.pi * folds * i / nx + ph) * (0.7 + 0.3 * j / max(nz, 1))
            row.append(bm.verts.new((x, y, j / nz * h)))
        rows.append(row)
    for j in range(nz):
        for i in range(nx):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    return _obj(name, bm, mat, c, rz, tag)


def sheet(name, pts, mat, tag=None):
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    bm.faces.new(vs)
    return _obj(name, bm, mat, (0, 0, 0), 0.0, tag, smooth=False)


def lamp_area(name, c, size, watts, color=(1.0, 0.82, 0.62), rot=(0, 0, 0), shape="RECTANGLE", spot=None, tag=None, spread=None):
    d = bpy.data.lights.new(name, "AREA")
    d.energy = watts
    d.color = color
    d.shape = shape
    d.size = size[0]
    if shape == "RECTANGLE":
        d.size_y = size[1]
    if spread is not None:
        d.spread = math.radians(spread)
    ob = bpy.data.objects.new(name, d)
    SC.collection.objects.link(ob)
    ob.location = c
    ob.rotation_euler = rot
    return reg(ob, tag)


def lamp_point(name, c, watts, color=(1.0, 0.8, 0.58), r=0.05, tag=None):
    d = bpy.data.lights.new(name, "POINT")
    d.energy = watts
    d.color = color
    d.shadow_soft_size = r
    ob = bpy.data.objects.new(name, d)
    SC.collection.objects.link(ob)
    ob.location = c
    return reg(ob, tag)


def lamp_spot(name, c, target, watts, angle=70, blend=0.7, color=(1.0, 0.8, 0.58), r=0.05, tag=None):
    d = bpy.data.lights.new(name, "SPOT")
    d.energy = watts
    d.color = color
    d.spot_size = math.radians(angle)
    d.spot_blend = blend
    d.shadow_soft_size = r
    ob = bpy.data.objects.new(name, d)
    SC.collection.objects.link(ob)
    ob.location = c
    dv = Vector(target) - Vector(c)
    ob.rotation_euler = dv.to_track_quat("-Z", "Y").to_euler()
    return reg(ob, tag)


# ----------------------------------------------------------------------------- camera + render
def camera(name, loc, target, lens=20.0, shift=(0.0, 0.0), level=True, ortho=None, clip=(0.05, 4000.0), sensor=36.0, fit="AUTO"):
    cd = bpy.data.cameras.new(name)
    cd.sensor_width = sensor
    cd.sensor_fit = fit
    cd.clip_start, cd.clip_end = clip
    if ortho:
        cd.type = "ORTHO"
        cd.ortho_scale = ortho
    else:
        cd.lens = lens
    cd.shift_x, cd.shift_y = shift
    ob = bpy.data.objects.new(name, cd)
    SC.collection.objects.link(ob)
    ob.location = loc
    dv = Vector(target) - Vector(loc)
    if level and not ortho:
        dv = Vector((dv.x, dv.y, 0.0))
    ob.rotation_euler = dv.to_track_quat("-Z", "Y").to_euler()
    return ob


def setup(res, samples=128, gpu=True, exposure=0.0, look="AgX - Medium High Contrast", transparent=False, denoise=True):
    sc = SC
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = denoise
    sc.cycles.denoiser = "OPENIMAGEDENOISE"
    try:
        sc.cycles.denoising_use_gpu = True
    except Exception:
        pass
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.01
    sc.cycles.max_bounces = 8
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 4
    sc.cycles.transmission_bounces = 4
    sc.cycles.transparent_max_bounces = 16
    sc.cycles.sample_clamp_indirect = 8.0
    sc.cycles.device = "CPU"
    if gpu:
        cp = bpy.context.preferences.addons["cycles"].preferences
        cp.compute_device_type = "METAL"
        cp.get_devices()
        g = [d for d in cp.devices if d.type != "CPU"]
        if g:
            for d in cp.devices:
                d.use = d.type != "CPU"
            sc.cycles.device = "GPU"
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "AgX"
    try:
        sc.view_settings.look = look
    except Exception as e:
        print("LOOK", e)
    sc.view_settings.exposure = exposure
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    sc.render.image_settings.color_depth = "8"
    sc.render.use_persistent_data = False


def render(cam, path):
    SC.camera = cam
    SC.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("WROTE", path)


def show(tags_on, tags_off):
    for t in tags_off:
        for o in TAGS.get(t, []):
            o.hide_render = True
            o.hide_viewport = True
    for t in tags_on:
        for o in TAGS.get(t, []):
            o.hide_render = False
            o.hide_viewport = False


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    d = {}
    for x in a:
        k, _, v = x.lstrip("-").partition("=")
        d[k] = v or "1"
    return d
