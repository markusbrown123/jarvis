"""Meridian's garage film: the overhead poster, the approach to one car and the walk to its driver's door.

Markus, 2026-12-10: the opening is the approved overhead image (~/Downloads/download (1).png, 1672x941, kept
in bases/sites/out/learning/meridian/film/approved-overhead.png): straight down on a compact covered garage,
two facing rows of three, warm wall lights on the short walls, slatted warm-lit openings along the long
edges. A tap on a car plays its approach (this script's frames) and lands on a low front three-quarter with
room for the booking panel; a deliberate scroll then walks along the driver's side to the door.

The set, the cars, their paint and their reflection rigs are garage_scene.py's (the Blender session's),
imported as a module and left untouched; this script swaps in the approved image's layout and perimeter,
and owns the cameras. Blender is Z-up: +Y is the top of the poster (the far row), +X its right.

    blender -b --python film.py -- shot=poster view=desktop res=1672x941 samples=64 out=PATH.png
    shots:  poster  (view=desktop|portrait)          the overhead (A); also writes PATH.json: each car's box
            land    (car=ID view=desktop|portrait)   the landing (B)
            approach (car=ID view=... frames=N out=DIR [range=a-b])   A -> B, N frames
            door    (car=ID view=... frames=N out=DIR [range=a-b])    B -> the driver's door
            boxes   (view=...)                       only the poster's car boxes (PATH.json), no render
"""
import bpy, math, os, sys, json
from mathutils import Vector, Matrix, Quaternion
from bpy_extras.object_utils import world_to_camera_view

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
if '--' in sys.argv and not any(a.startswith('layout=') for a in sys.argv):
    sys.argv.append('layout=film')            # not the live page's capture: the approved image's layout
import garage_scene as G                      # noqa: E402  (runs its module setup; main() is not called)

A = G.A
DEG = math.radians

# ----------------------------------------------------------------------------- the approved image's layout
# Measured on the approved overhead (1672x941; the G 63's 4.87 m is ~275 px, ~19 mm a pixel), centre (836, 470).
SPACING = 8.8          # car centres along a row
ROW = 4.6              # each row's car centre from the aisle's centre line
LINE_X = 1.95          # each car's pair of bay lines, either side of it
LINE_Y = (2.2, 6.8)    # the lines run from the bay mouth to its head
WALL_X = 13.9          # the short walls (warm lights)
EDGE_Y = 7.45          # the long edges: columns, then slatted openings onto the street
COL_X = (-7.9, -2.3, 2.0, 7.9)
CEIL = float(A.get('ceil', 3.4))
G.CEIL = CEIL
G.FIT_Z = CEIL - 0.08
G.NB = 0                                      # no unlit battens over empty bays (the image has none)
G.AISLE_STEP = 4.4
G.LAYOUT = [
    ('lamborghini-urus', -SPACING, ROW, 0), ('rolls-cullinan', 0.0, ROW, 0), ('amg-g63', SPACING, ROW, 0),
    ('mercedes-s580', -SPACING, -ROW, 180), ('range-rover-sport', 0.0, -ROW, 180), ('cadillac-escalade', SPACING, -ROW, 180),
]
VIEWS = {'desktop': 1672 / 941, 'portrait': 9 / 19.5}

# ----------------------------------------------------------------------------- cameras
# A, the poster: straight down from high on a long lens (the image's near-orthographic look). Desktop: +Y up
# the frame. Portrait: the same garage turned a quarter, the G 63's end of the aisle at the top, the far row
# on the left, so the two rows run up the screen (a separate composition, not a crop).
# From 26 m on a ~40 degree lens, like the approved image: the walls lean out a little and show their faces.
POSTER = {'desktop': {'h': float(A.get('poster_h', 26.0)), 'centre': (0.0, 0.0), 'up': (0, 1, 0), 'half_w': 15.9},
          'portrait': {'h': float(A.get('poster_h', 26.0)), 'centre': (2.0, 0.0), 'up': (1, 0, 0), 'half_w': 7.75}}
for k, v in {'pool': '140', 'amb': '0.6', 'lens_glossy': '0', 'spill': '0.2'}.items():
    A.setdefault(k, v)


def poster_pose(view):
    P = POSTER[view]
    aspect = VIEWS[view]
    half_h = P['half_w'] / aspect
    vfov = math.degrees(2 * math.atan(half_h / P['h']))
    pos = Vector((*P['centre'], P['h']))
    return pos, pos - Vector((0, 0, 1)), Vector(P['up']), vfov


# B, per view: the camera's bearing from the car's nose toward its driver's side (degrees), its distance from
# the car's middle (m), its height (m), the lens (vertical fov) and where the car's middle sits on the frame (0..1
# from the top left). Desktop: the car on the left, the booking panel on the right. Portrait: the car in the
# upper part, the sheet below.
# xl..xr, yt..yb: where the whole car must fit (desktop: left of the panel; portrait: above the booking sheet)
LAND = {'desktop': {'az': 30, 'd': 6.8, 'h': 1.1, 'fov': 38, 'sx': 0.40, 'sy': 0.52, 'xl': 0.03, 'xr': 0.66, 'yt': 0.03, 'yb': 0.97},
        'portrait': {'az': 20, 'd': 7.4, 'h': 1.25, 'fov': 66, 'sx': 0.5, 'sy': 0.34, 'xl': 0.03, 'xr': 0.97, 'yt': 0.03, 'yb': 0.6}}


def frame(mid, pos, vfov, aspect, sx, sy):
    """A target for a camera at pos so that the point mid lands at (sx, sy) on the frame."""
    fwd = (mid - pos)
    d = fwd.length
    fwd.normalize()
    right = fwd.cross(Vector((0, 0, 1))).normalized()
    up = right.cross(fwd)
    tv = math.tan(math.radians(vfov) / 2)
    th = tv * aspect
    return mid - right * ((sx - 0.5) * 2 * d * th) + up * ((sy - 0.5) * 2 * d * tv)


def land_pose(cid, view):
    """B: a low front three-quarter from the driver's side. The G 63 is left-hand drive and the cabin reference
    looks in through the driver's door, so the landing, the walk and the door are all on the car's left: +r
    here (nose to -Y, its left is +X; garage_scene's r)."""
    o, f, r = G.car_frame(cid)
    H = G.CARS[cid]['h']
    P = dict(LAND[view])
    for k in P:
        P[k] = float(A.get(f'land_{k}', P[k]))
    az = math.radians(P['az'])
    mid = o + Vector((0, 0, H * 0.45))
    pose = lambda c, d: _land_at(c, view, P, az, d)
    # each car its own distance: the G 63's locked one, or further back until its box sits inside the bounds the
    # G 63's box has at its distance (a long or low car reaches further toward the edge at the same distance)
    ref = _box(REF, pose(REF, P['d']), P, view)
    d = P['d']
    for _ in range(60):
        cam = pose(cid, d)
        xs, ys = _box(cid, cam, P, view)
        if cid == REF or (min(xs) >= min(ref[0]) - 1e-3 and max(xs) <= max(max(ref[0]), P['xr']) and
                          min(ys) >= min(min(ref[1]), P['yt']) and max(ys) <= max(max(ref[1]), P['yb'])):
            break
        d += 0.1
    print('LAND', cid, view, 'd', round(d, 2), 'x', round(min(xs), 3), round(max(xs), 3), 'y', round(min(ys), 3), round(max(ys), 3))
    return cam[0], cam[1], Vector((0, 0, 1)), P['fov']


REF = 'amg-g63'      # the locked landing (still B); the other cars are fitted to its framing


def _land_at(cid, view, P, az, d):
    o, f, r = G.car_frame(cid)
    mid = o + Vector((0, 0, G.CARS[cid]['h'] * 0.45))
    pos = o + (f * math.cos(az) + r * math.sin(az)) * d + Vector((0, 0, P['h']))
    return pos, frame(mid, pos, P['fov'], VIEWS[view], P['sx'], P['sy'])


def _box(cid, cam, P, view):
    o, f, r = G.car_frame(cid)
    L, W, H = G.CARS[cid]['len'], G.WIDTH[cid], G.CARS[cid]['h']
    pts = [project(o + f * (a * L / 2) + r * (b * W / 2) + Vector((0, 0, z)), cam[0], cam[1], P['fov'], VIEWS[view])
           for a in (-1, 1) for b in (-1, 1) for z in (0, H)]
    return [p[0] for p in pts], [p[1] for p in pts]


def project(p, pos, tgt, vfov, aspect):
    """p on the frame, 0..1 from the top left, for a camera at pos looking at tgt with z up."""
    fwd = (tgt - pos).normalized()
    right = fwd.cross(Vector((0, 0, 1))).normalized()
    up = right.cross(fwd)
    v = p - pos
    z = v.dot(fwd)
    th = math.tan(math.radians(vfov) / 2)
    return 0.5 + v.dot(right) / (z * th * aspect) / 2, 0.5 - v.dot(up) / (z * th) / 2


DOOR_AT = {'desktop': (0.40, 0.42), 'portrait': (0.5, 0.3)}     # where the driver's window ends up on the frame
DOOR_FOV = {'desktop': 40, 'portrait': 52}                       # a tall frame needs more height to hold the window


def door_pose(cid, view, t):
    """The scroll walk: from the landing along the driver's side to its front door, the camera turning to look
    in through the side window toward the dashboard (the cabin image takes over from the last frame)."""
    p0, t0, _, f0 = land_pose(cid, view)
    o, f, r = G.car_frame(cid)
    L, H = G.CARS[cid]['len'], G.CARS[cid]['h']
    side = r
    door = o + f * (L * 0.12) + side * (G.WIDTH.get(cid, 2.1) / 2)      # the front door's skin, mid-height
    # the end: square to the driver's door, a step back from it, at eye height, the side window filling the
    # middle of the frame (the cabin image takes over through it)
    p1 = door + side * float(A.get('door_d', 1.9)) + f * (-0.25) + Vector((0, 0, float(A.get('door_h', 1.62))))
    # the side window placed where the view leaves room for it: left of the desktop panel, above the phone sheet
    # (the cabin push in film_media.py zooms toward the same point: WINDOW there)
    window = door + f * float(A.get('door_wf', -0.32)) + Vector((0, 0, H * 0.8))
    sx, sy = DOOR_AT[view]
    fov1 = float(A.get('door_fov', DOOR_FOV[view]))
    t1 = frame(window, p1, fov1, VIEWS[view], sx, sy)
    e = ease(t)
    # round the front corner on an arc (never through the bodywork), then in to the door
    mid = o + f * (L * 0.62) + side * (L * 0.72) + Vector((0, 0, 1.3))
    pos = (1 - e) ** 2 * p0 + 2 * e * (1 - e) * mid + e ** 2 * p1
    tgt = t0.lerp(t1, e)
    return pos, tgt, Vector((0, 0, 1)), f0 + (fov1 - f0) * e


def ease(t):
    return t * t * (3 - 2 * t)


def ease_io(t, k=2.2):
    """Slow out of the poster, slow into the landing."""
    return t ** k / (t ** k + (1 - t) ** k)


def catmull(P, u):
    """A uniform Catmull-Rom curve through the points P at u in 0..1 (the ends extended by reflection)."""
    pts = [P[0] * 2 - P[1]] + list(P) + [P[-1] * 2 - P[-2]]
    n = len(P) - 1
    x = min(max(u, 0.0), 1.0) * n
    i = min(int(x), n - 1)
    t = x - i
    p0, p1, p2, p3 = pts[i], pts[i + 1], pts[i + 2], pts[i + 3]
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)


def approach_keys(cid, view):
    """The approach's keys, (position, target): the poster; high over the aisle in front of the car, looking down
    at it (the grille turns to face the camera); low over the aisle, still pitched down (it passes the ceiling
    there, so nothing above is in frame); the landing."""
    pa, ta, _, _ = poster_pose(view)
    pb, tb, _, _ = land_pose(cid, view)
    o, f, r = G.car_frame(cid)
    ground = Vector((ta.x, ta.y, 0.0))
    land = pb - o
    land.z = 0
    k1 = o + f * float(A.get('k1_d', 7.5)) + land.normalized() * 1.5 + Vector((0, 0, float(A.get('k1_h', 11.0))))
    k2 = o + land * float(A.get('k2_s', 1.08)) + Vector((0, 0, float(A.get('k2_h', 2.9))))
    return ([pa, k1, k2, pb], [ground, o + Vector((0, 0, 0.0)), o + Vector((0, 0, 0.15)), tb])


def approach_pose(cid, view, t):
    """A -> B on one smooth curve; slow out of the poster, slow into the landing. The frame's top turns from the
    poster's far row (+Y) to the sky as the camera levels."""
    _, _, ua, fa = poster_pose(view)
    _, _, ub, fb = land_pose(cid, view)
    P, T = approach_keys(cid, view)
    s = ease_io(t, float(A.get('ease_k', 2.0)))
    pos = catmull(P, s)
    tgt = catmull(T, s)
    w = ease(min(1.0, max(0.0, (s - 0.1) / 0.6)))
    up = ua.slerp(ub, w) if ua.angle(ub) > 1e-4 else ub
    fov = fa + (fb - fa) * ease(s)
    return pos, tgt, up, fov


def aim(camobj, pos, tgt, up, vfov, aspect):
    fwd = (tgt - pos).normalized()
    upn = up.normalized()
    if abs(fwd.dot(upn)) > 0.999:
        upn = Vector((0, 1, 0))
    right = fwd.cross(upn).normalized()
    true_up = right.cross(fwd)
    m = Matrix((right, true_up, -fwd)).transposed()
    camobj.location = pos
    camobj.rotation_mode = 'QUATERNION'
    camobj.rotation_quaternion = m.to_quaternion()
    d = camobj.data
    d.sensor_fit = 'VERTICAL'
    d.angle_y = DEG(vfov)
    d.clip_start, d.clip_end = 0.05, 400


# ----------------------------------------------------------------------------- the set
OVERHEAD = []   # what only shows from under the slab: hidden from the camera above it


def city(name):
    """Night towers: a dark facade grid with a scatter of warm and cool lit windows (brick texture: each
    brick a window, its random shade picks lit or dark), dimmer further up."""
    m, nt, out = G.node_mat(name)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    # a window every 1.6 m across and 1.2 m up: the cell picks lit or dark (white noise), the glass is the
    # middle 65% of the cell
    cell = nt.nodes.new('ShaderNodeVectorMath'); cell.operation = 'DIVIDE'; cell.inputs[1].default_value = (0.9, 1.0, 0.75)
    nt.links.new(tc.outputs['Object'], cell.inputs[0])
    fl = nt.nodes.new('ShaderNodeVectorMath'); fl.operation = 'FLOOR'; nt.links.new(cell.outputs[0], fl.inputs[0])
    wn = nt.nodes.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '3D'; nt.links.new(fl.outputs[0], wn.inputs['Vector'])
    fr = nt.nodes.new('ShaderNodeVectorMath'); fr.operation = 'FRACTION'; nt.links.new(cell.outputs[0], fr.inputs[0])
    sx = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(fr.outputs[0], sx.inputs[0])
    def band(sock):
        d = nt.nodes.new('ShaderNodeMath'); d.operation = 'SUBTRACT'; d.inputs[1].default_value = 0.5
        nt.links.new(sock, d.inputs[0])
        ab = nt.nodes.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; nt.links.new(d.outputs[0], ab.inputs[0])
        lt = nt.nodes.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = 0.33
        nt.links.new(ab.outputs[0], lt.inputs[0])
        return lt.outputs[0]
    glass = nt.nodes.new('ShaderNodeMath'); glass.operation = 'MULTIPLY'
    nt.links.new(band(sx.outputs['X']), glass.inputs[0]); nt.links.new(band(sx.outputs['Z']), glass.inputs[1])
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs[0])
    # towers: 26 m columns, the last quarter of each a gap; each its own height, 12 to 62 m above the street
    def mnode(op, a, b=None):
        n = nt.nodes.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                nt.links.new(v, n.inputs[i])
        return n.outputs[0]
    tx = mnode('DIVIDE', sep.outputs['X'], 26.0)
    tw = nt.nodes.new('ShaderNodeTexWhiteNoise'); tw.noise_dimensions = '1D'
    nt.links.new(mnode('FLOOR', tx), tw.inputs['W'])
    height = mnode('ADD', mnode('MULTIPLY', tw.outputs['Value'], 50.0), 12.0)
    zw = mnode('ADD', sep.outputs['Z'], 30.0)                      # the plane's centre is 30 m up
    under = mnode('LESS_THAN', zw, height)
    body = mnode('LESS_THAN', mnode('FRACT', tx), 0.75)
    tower = mnode('MULTIPLY', under, body)
    gate = nt.nodes.new('ShaderNodeMath'); gate.operation = 'MULTIPLY'; gate.inputs[1].default_value = 1.0
    nt.links.new(tower, gate.inputs[0])
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.05
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    lit = nt.nodes.new('ShaderNodeMath'); lit.operation = 'GREATER_THAN'; lit.inputs[1].default_value = float(A.get('city_lit', 0.8))
    nt.links.new(wn.outputs['Value'], lit.inputs[0])
    m0 = nt.nodes.new('ShaderNodeMath'); m0.operation = 'MULTIPLY'
    nt.links.new(lit.outputs[0], m0.inputs[0]); nt.links.new(glass.outputs[0], m0.inputs[1])
    m1 = nt.nodes.new('ShaderNodeMath'); m1.operation = 'MULTIPLY'
    nt.links.new(m0.outputs[0], m1.inputs[0]); nt.links.new(gate.outputs[0], m1.inputs[1])
    tower_out = gate.outputs[0]
    col = nt.nodes.new('ShaderNodeMix'); col.data_type = 'RGBA'
    col.inputs[6].default_value = (1.0, 0.62, 0.32, 1); col.inputs[7].default_value = (0.65, 0.8, 1.0, 1)
    nt.links.new(nz.outputs['Fac'], col.inputs['Factor'])
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(col.outputs[2], em.inputs['Color'])
    k = nt.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = float(A.get('city', 0.55))
    fac = nt.nodes.new('ShaderNodeMath'); fac.operation = 'MULTIPLY_ADD'
    nt.links.new(tower_out, fac.inputs[0]); fac.inputs[1].default_value = 0.012
    nt.links.new(m1.outputs[0], k.inputs[0]); nt.links.new(k.outputs[0], fac.inputs[2])
    nt.links.new(fac.outputs[0], em.inputs['Strength'])
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def foliage(m):
    """Break a glowing plane up with dark frond shapes (noise, thresholded): lit planting seen from above."""
    nt = m.node_tree
    em = next(n for n in nt.nodes if n.type == 'EMISSION')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.6; nz.inputs['Detail'].default_value = 6
    nz.inputs['Distortion'].default_value = 2.5
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    cr = nt.nodes.new('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].position, cr.color_ramp.elements[1].position = 0.45, 0.6
    cr.color_ramp.elements[0].color = (0.04, 0.04, 0.04, 1)
    nt.links.new(nz.outputs['Fac'], cr.inputs[0])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    mix.inputs[6].default_value = em.inputs['Color'].default_value
    nt.links.new(cr.outputs[0], mix.inputs[7])
    nt.links.new(mix.outputs[2], em.inputs['Color'])
    return m


def film_garage():
    c = G.coll('garage')
    floor = G.concrete('floor', A.get('floor_dark', '#252b2c'), A.get('floor_light', '#353d3e'), rough=(0.42, 0.16), scale=float(A.get('floor_scale', 1.6)))
    wallm = G.concrete('wall', '#34383a', '#454a4c', rough=(0.8, 0.7), scale=0.8, bump=0.08)
    slab = G.concrete('ceiling', '#24272a', '#303336', rough=(0.85, 0.8), scale=0.7, bump=0.1)
    line = G.principled('bay-line', A.get('line', '#7a7d79'), rough=0.75)
    drain = G.principled('drain', '#0b0c0d', rough=0.6, metal=0.6)
    slat = G.principled('slat', '#1c1e20', rough=0.5, metal=0.4)
    X, Y = WALL_X, EDGE_Y
    G.box('floor', (0, 0, -0.05), (2 * X + 2.4, 2 * Y + 10, 0.1), floor, c)
    slab_o = G.box('ceiling', (0, 0, CEIL + 0.15), (2 * X + 2, 2 * Y + 2, 0.3), slab, c)
    OVERHEAD.append(slab_o)
    # the short walls, thick, with pilasters and a recess between, and the warm wall lights in the recesses
    for s in (1, -1):
        G.box(f'wall-{s}', (s * (X + 0.6), 0, CEIL / 2), (1.2, 2 * Y + 2, CEIL), wallm, c)
        for y in (-7.0, -4.6, 0.0, 4.6, 7.0):
            G.box(f'pilaster-{s}-{y}', (s * (X - 0.15), y, CEIL / 2), (0.3, 0.7, CEIL), wallm, c)
        for y in (5.6, 1.8, -1.8, -5.6):       # the approved image's warm lights
            lamp = G.emission(f'sconce-{s}-{y}', (1.0, 0.7, 0.4, 1), float(A.get('sconce_glow', 5.0)))
            G.box(f'sconce-{s}-{y}', (s * (X - 0.06), y, 1.9), (0.08, 0.14, 0.9), lamp, c)
            # grazing down and up the wall from just in front of it: the wall glows warm, the floor barely
            G.area(f'sconce-{s}-{y}-wash', (s * (X - 0.2), y, 1.9), (0.15, 0.5), float(A.get('sconce', 25)),
                   (1.0, 0.7, 0.42), aim=(s * (X + 0.4), y, 1.9), spread=120, glossy=False, c=c)
    # the long edges: a concrete lip, columns, slatted screens and the warm street light behind them
    for s in (1, -1):
        G.box(f'lip-{s}', (0, s * (Y + 0.2), 0.18), (2 * X, 0.4, 0.36), wallm, c)
        OVERHEAD.append(G.box(f'spandrel-{s}', (0, s * (Y + 0.2), CEIL - 0.35), (2 * X, 0.4, 0.7), wallm, c))
        for x in COL_X:
            G.box(f'col-{s}-{x}', (x, s * (Y + 0.15), CEIL / 2), (0.85, 0.85, CEIL), wallm, c)
        # the opening: a rail at waist height and a short louvre under the spandrel, the night beyond
        # (from above they would read as a band: hidden with the ceiling there)
        OVERHEAD.append(G.box(f'rail-{s}', (0, s * (Y + 0.3), 1.05), (2 * X, 0.06, 0.06), slat, c))
        for k in range(4):
            OVERHEAD.append(G.box(f'slat-{s}-{k}', (0, s * (Y + 0.55), CEIL - 0.85 + k * 0.13), (2 * X, 0.05, 0.035), slat, c))
        # beyond the screen a grating over a lit planting trench (palms below): from above, a band of bars
        # with warm light between them along each long edge, as in the approved image
        for k in range(int(2 * X / 0.2)):
            G.box(f'grate-{s}-{k}', (-X + 0.1 + k * 0.2, s * (Y + 1.3), 0.9), (0.05, 1.3, 0.05), slat, c)
        for dy in (0.7, 1.3, 1.9):
            G.box(f'grate-rail-{s}-{dy}', (0, s * (Y + dy), 0.9), (2 * X, 0.06, 0.06), slat, c)
        # beyond: Brickell at night, towers of lit windows across the street (a procedural stand-in, kept dark)
        G.box(f'city-{s}', (0, s * (Y + 170), 30), (2 * X + 900, 0.1, 120), city(f'city-{s}'), c)
        G.area(f'street-{s}-light', (0, s * (Y + 2.2), 2.0), (2 * X, 1.0), float(A.get('street_p', 260)),
               (1.0, 0.68, 0.4), aim=(0, s * (Y - 2), 0.0), spread=100, glossy=False, c=c)
        # the lit planting trench under the grating: warm from above, the palms' fronds dark against it
        trench = foliage(G.emission(f'trench-{s}', (1.0, 0.55, 0.25, 1), float(A.get('trench', 0.6))))
        G.box(f'trench-{s}', (0, s * (Y + 1.3), 0.25), (2 * X, 1.4, 0.02), trench, c)
        # a drain channel along the edge, inside the lip
        G.box(f'drain-{s}', (0, s * (Y - 0.25), 0.003), (2 * X - 0.6, 0.22, 0.006), drain, c)
    for s in (1, -1):
        G.box(f'drain-x-{s}', (s * (X - 0.55), 0, 0.003), (0.22, 2 * Y - 0.6, 0.006), drain, c)
    # bay lines: a pair either side of each car, mouth to head
    for _, x, y, _ in G.LAYOUT:
        s = 1 if y > 0 else -1
        for dx in (-LINE_X, LINE_X):
            G.box(f'line-{x}-{y}-{dx}', (x + dx, s * sum(LINE_Y) / 2, 0.002), (0.11, LINE_Y[1] - LINE_Y[0], 0.004), line, c)
    # beams overhead, between the cars
    for x in (-13.2, -4.4, 4.4, 13.2):
        OVERHEAD.append(G.box(f'beam-{x}', (x, 0, CEIL - 0.21), (0.5, 2 * Y + 1, 0.42), slab, c))
    # a broad soft fill from the slab, diffuse only (no blobs on the roofs): the concrete reads all over,
    # with the pools under the cars a little brighter (the approved image's even, cool light)
    for x in (-9.0, 0.0, 9.0):
        for y in (-3.6, 3.6):
            G.area(f'fill-{x}-{y}', (x, y, CEIL - 0.05), (8.5, 7.0), float(A.get('fill', 160)), (0.72, 0.86, 0.9),
                   aim=(x, y, 0), spread=150, glossy=False, c=c)
    G.CEILING.extend(OVERHEAD)
    return c


def tail_lamps():
    """The near row's tail lamps lit red, as in the approved image: thin red strips on each car's rear face,
    found by casting at it from behind at lamp height, and a faint red pool on the floor behind."""
    c = G.coll('tail-lamps')
    red = G.emission('tail-red', (1.0, 0.04, 0.02, 1), float(A.get('tail', 12.0)))
    for cid, d in G.CARS.items():
        if d['y'] > 0:
            continue
        o, f, r = G.car_frame(cid)
        L, W = d['len'], G.WIDTH.get(cid, 2.1)
        for side in (1, -1):
            hit = None
            for z in (0.95, 0.9, 1.0, 0.85, 1.05):
                hit = G.probe(o - f * (L / 2 + 1.0) + r * side * (W / 2 - 0.3) + Vector((0, 0, z)), f)
                if hit:
                    break
            if not hit:
                print('NO tail', cid, side)
                continue
            p = hit[0] - f * 0.012
            G.box(f'{cid}-tail-{side}', p, (0.5, 0.03, 0.05), red, c, rot_z=math.atan2(r.y, r.x))
        G.area(f'{cid}-tail-pool', o - f * (L / 2 + 0.25) + Vector((0, 0, 0.9)), (1.6, 0.2), float(A.get('tail_pool', 6)),
               (1.0, 0.08, 0.04), aim=o - f * (L / 2 + 1.2), spread=120, glossy=False, c=c)


def flank_lights():
    """A long soft strip high on each car's driver's side, lighting that car only: it draws one long line down
    the black flanks (doors and window line) for the landing and the walk to the door."""
    c = G.coll('flank')
    for cid, d in G.CARS.items():
        o, f, r = G.car_frame(cid)
        own = bpy.data.collections.get(f'recv-{cid}')
        at = o + r * float(A.get('flank_d', 3.4)) + Vector((0, 0, float(A.get('flank_h', 2.7))))
        a = G.area(f'{cid}-flank', at, (0.35, d['len'] * 0.9), float(A.get('flank_p', 70)), (0.8, 0.9, 1.0),
                   spread=60, c=c, only=own)
        G.orient(a, (o + Vector((0, 0, 1.1)) - at).normalized(), f)
        RIG_EXTRA.append(a.name)


def roof_strips():
    """One long thin cool strip above every roof, seen only in reflections: the line along each roof in the
    approved image, and the G 63's long readable roof reflection."""
    c = G.coll('roof-strips')
    for cid, d in G.CARS.items():
        o, f, r = G.car_frame(cid)
        # black paint shows only what it reflects: the black cars get a stronger, wider line
        dark = cid in ('amg-g63', 'cadillac-escalade')
        # where the roof mirrors the overhead camera: up the reflected ray from the roof's middle
        roof = o + Vector((0, 0, d['h']))
        cam = poster_pose('desktop')[0]
        v = roof - cam
        rr = Vector((v.x, v.y, -v.z)).normalized()
        gap = float(A.get('roof_gap', 1.0))           # under the slab (it blocks light, not only the camera)
        a = G.area(f'{cid}-roof', roof + rr * (gap / rr.z), (0.035 if dark else 0.02, d['len'] * 0.6),
                   float(A.get('roof_' + cid, 45 if dark else 8)), (0.8, 0.9, 1.0), aim=o, spread=30, diffuse=False, c=c)
        G.orient(a, -rr, f)              # facing back down the ray (its spread is narrow)


G.garage = film_garage


# the reflection rigs are aimed at the opening and the landing: give them this film's cameras
def _open_pose(view):
    p, t, _, fov = poster_pose('desktop')
    return p, t, fov


def _end_pose(cid, view):
    p, t, _, fov = land_pose(cid, 'desktop' if view != 'phone' else 'portrait')
    return p, t, fov


G.open_pose = _open_pose
G.end_pose = _end_pose


RIG = {}   # the per-car reflection rigs (aimed for the landing): name -> full power
RIG_EXTRA = []


def rig(k):
    """Scale the cars' reflection rigs: off from above (they flare on the roofs), full at the landing. A rig light
    is any light linked to one car only (garage_scene's car_light, and the flank strips here), whatever its name."""
    if not RIG:
        for o in bpy.data.objects:
            if o.type == 'LIGHT' and (o.light_linking.receiver_collection is not None or o.name in RIG_EXTRA):
                RIG[o.name] = o.data.energy
        print('RIG', len(RIG), sorted({n.split('-', 2)[-1] for n in RIG}))
    for name, e in RIG.items():
        bpy.data.objects[name].data.energy = e * k


def build():
    G.build()
    roof_strips()
    tail_lamps()
    flank_lights()
    # the fittings hang from the slab: hide them with it from above
    for o in bpy.data.objects:
        if o.name.endswith(('-case', '-lens')):
            OVERHEAD.append(o)
        if o.name.endswith('-lens') and A.get('lens_glossy', '1') == '0':
            o.visible_glossy = False
    G.CEILING[:] = list(dict.fromkeys(G.CEILING + OVERHEAD))
    fadeable()


OVER_MATS = []


def fadeable():
    """Give everything over the cars its own copies of its materials, each able to fade for camera rays only
    (shadows, bounce and reflections keep it whole): the cutaway fades in as the camera comes under the slab."""
    done = {}
    for o in G.CEILING:
        o.visible_camera = True
        if o.type != 'MESH':
            continue
        for slot in o.material_slots:
            m = slot.material
            if m is None:
                continue
            if m.name not in done:
                c = m.copy()
                c.name = m.name + '.over'
                nt = c.node_tree
                out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
                link = next((l for l in nt.links if l.to_socket == out.inputs['Surface']), None)
                if link is None:
                    continue
                src = link.from_socket
                fade = nt.nodes.new('ShaderNodeValue'); fade.name = 'fade'; fade.outputs[0].default_value = 0.0
                lp = nt.nodes.new('ShaderNodeLightPath')
                inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
                nt.links.new(fade.outputs[0], inv.inputs[1])
                hide = nt.nodes.new('ShaderNodeMath'); hide.operation = 'MULTIPLY'
                nt.links.new(lp.outputs['Is Camera Ray'], hide.inputs[0]); nt.links.new(inv.outputs[0], hide.inputs[1])
                mix = nt.nodes.new('ShaderNodeMixShader')
                nt.links.new(hide.outputs[0], mix.inputs['Fac'])
                nt.links.new(src, mix.inputs[1])
                nt.links.new(nt.nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[2])
                nt.links.new(mix.outputs[0], out.inputs['Surface'])
                done[m.name] = c
                OVER_MATS.append(c)
            slot.material = done[m.name]


def above(pos):
    """The cutaway: whatever is over the cars is invisible to the camera above the slab and fades in over the
    first metre under it."""
    k = min(1.0, max(0.0, (CEIL - 0.02 - pos.z) / float(A.get('fade_m', 1.0))))
    for m in OVER_MATS:
        m.node_tree.nodes['fade'].outputs[0].default_value = k


def car_boxes(camobj, view):
    """Each car's outline on the frame, 0..1 from the top left, for the page's buttons."""
    SC = bpy.context.scene
    out = {}
    for cid, d in G.CARS.items():
        pts = [m.matrix_world @ Vector(q) for m in d['meshes'] for q in m.bound_box]
        uv = [world_to_camera_view(SC, camobj, p) for p in pts]
        xs = [v.x for v in uv]
        ys = [1 - v.y for v in uv]
        out[cid] = [round(min(xs), 4), round(min(ys), 4), round(max(xs), 4), round(max(ys), 4)]
    return out


def main():
    build()
    view = A.get('view', 'desktop')
    aspect = VIEWS[view]
    res = tuple(int(v) for v in A.get('res', '836x470' if view == 'desktop' else '360x780').split('x'))
    G.setup(res, int(A.get('samples', 48)))
    print('DEVICE', bpy.context.scene.cycles.device, [(d.name, d.type, d.use) for d in bpy.context.preferences.addons['cycles'].preferences.devices])
    shot = A.get('shot', 'poster')
    out = A.get('out', os.path.join(HERE, 'film.png'))
    cam = G.cam('film', Vector((0, 0, 10)), Vector((0, 0, 0)), 30, aspect)
    if shot in ('poster', 'boxes'):
        p, t, u, f = poster_pose(view)
        aim(cam, p, t, u, f, aspect)
        above(p)
        rig(0.0)
        bpy.context.scene.camera = cam
        bpy.context.view_layer.update()
        boxes = car_boxes(cam, view)
        meta = {'view': view, 'res': res, 'camera': {'position': list(p), 'target': list(t), 'up': list(u), 'fovV': f}, 'cars': boxes}
        with open(os.path.splitext(out)[0] + '.json', 'w') as fh:
            json.dump(meta, fh, indent=1)
        print('BOXES', json.dumps(boxes))
        if shot == 'poster':
            G.render_still(cam, out)
    elif shot == 'land':
        p, t, u, f = land_pose(A['car'], view)
        aim(cam, p, t, u, f, aspect)
        above(p)
        rig(1.0)
        G.render_still(cam, out)
    elif shot in ('approach', 'door'):
        cid = A['car']
        n = int(A.get('frames', 48))
        os.makedirs(out, exist_ok=True)
        a, b = (int(v) for v in A.get('range', f'0-{n - 1}').split('-'))
        pose = approach_pose if shot == 'approach' else door_pose
        path = []
        for i in range(n):
            p, t, u, f = pose(cid, view, i / (n - 1))
            path.append({'i': i, 'pos': [round(v, 3) for v in p], 'tgt': [round(v, 3) for v in t], 'fov': round(f, 2)})
        with open(os.path.join(out, 'path.json'), 'w') as fh:
            json.dump(path, fh)
        for i in range(a, b + 1):
            p, t, u, f = pose(cid, view, i / (n - 1))
            aim(cam, p, t, u, f, aspect)
            above(p)
            tt = i / (n - 1)
            rig(1.0 if shot == 'door' else ease(min(1.0, max(0.0, (tt - 0.3) / 0.55))))
            G.render_still(cam, os.path.join(out, f'{i:03d}.png'))


if __name__ == '__main__':
    main()
