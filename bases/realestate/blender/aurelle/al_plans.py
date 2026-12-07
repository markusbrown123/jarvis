"""Plan geometry from the explorer's own property.json, so the render and the hotspots share one set of rects.
Explorer plan (x right, y down the page, feet) -> Blender (X = x, Y = -y, metres). y=0 is the glass wall (east)."""
import json, math, os
from al_core import *
import al_core as C

PROP = os.path.expanduser("~/jarvis/bases/sites/kit/public/explorer/aurelle/property.json")
H_ROOM = {"A": 2.95, "B": 2.95, "P": 3.35}
H_CUT_FAR = 2.95
CUT = 3.4 * F                  # explorer's CUT: near walls and partitions are cut here in the cutaway
TERRACE = 2.4                  # m, outside the glass
WALL_T, EXT_T = 0.13, 0.22


def load(plan):
    d = json.load(open(PROP))
    t = d["types"][plan]
    W, D = t["footprint"]
    rooms = {r["id"]: r for r in t["rooms"]}
    return t, W, D, rooms


def rect_m(r):
    x, y, w, d = r["rect"]
    return (x * F, (x + w) * F, -(y + d) * F, -y * F)      # x0, x1, y0, y1  (y0 < y1 <= 0)


class Fr:
    """room-local frame: u along +X from the room's west edge, v from the window wall inward"""
    def __init__(self, rect, side):
        self.x0, self.x1, self.y0, self.y1 = rect
        self.w, self.d = self.x1 - self.x0, self.y1 - self.y0
        self.side = side

    def p(self, u, v, z=0.0):
        return (self.x0 + u, (self.y1 - v) if self.side == "N" else (self.y0 + v), z)

    def a(self, rot):
        return -rot if self.side == "N" else rot

    def box(self, name, u, v, z0, s, mat, bev=0.01, rot=0.0, tag="both", seg=3):
        x, y, _ = self.p(u, v)
        return box(name, (x, y, z0 + s[2] / 2), s, mat, bev, self.a(rot), tag, seg)

    def cyl(self, name, u, v, z0, r, h, mat, bev=0.004, tag="both", seg=40, r2=None, sx=1.0, sy=1.0, rot=0.0):
        x, y, _ = self.p(u, v)
        return cyl(name, (x, y, z0 + h / 2), r, h, mat, bev, self.a(rot), tag, seg, r2, sx, sy)

    def sph(self, name, u, v, z, r, mat, sx=1.0, sy=1.0, sz=1.0, tag="both", seg=20, rot=0.0):
        x, y, _ = self.p(u, v)
        return sph(name, (x, y, z), r, mat, sx, sy, sz, tag, seg, self.a(rot))

    def arc(self, name, u, v, z0, r_in, r_out, h, a0, a1, mat, bev=0.03, tag="both"):
        """angles are in the local frame (0 = +u, 90deg = into the room); converted for the mirrored N frame"""
        x, y, _ = self.p(u, v)
        if self.side == "N":
            a0, a1 = -a1, -a0
        return arc(name, (x, y, z0), r_in, r_out, h, a0, a1, mat, bev, tag)

    def cloth(self, name, u, v, z0, w, h, mat, rot=0.0, tag="both", **kw):
        x, y, _ = self.p(u, v)
        return cloth(name, (x, y, z0), w, h, mat, tag=tag, rz=self.a(rot), **kw)

    def spot(self, name, u, v, z, tu, tv, tz, watts, **kw):
        return lamp_spot(name, self.p(u, v, z), self.p(tu, tv, tz), watts, tag=kw.pop("tag", "both"), **kw)

    def point(self, name, u, v, z, watts, **kw):
        return lamp_point(name, self.p(u, v, z), watts, tag=kw.pop("tag", "both"), **kw)

    def area(self, name, u, v, z, size, watts, down=True, **kw):
        rot = (0, 0, 0) if down else kw.pop("rot", (0, 0, 0))
        return lamp_area(name, self.p(u, v, z), size, watts, rot=rot, tag=kw.pop("tag", "both"), **kw)


# ------------------------------------------------------------------ walls
def _merge(iv):
    iv = sorted(iv)
    out = []
    for a, b in iv:
        if out and a <= out[-1][1] + 1e-6:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def _subtract(iv, cuts):
    res = []
    for a, b in iv:
        cur = [[a, b]]
        for c0, c1 in cuts:
            nxt = []
            for x, y in cur:
                if c1 <= x or c0 >= y:
                    nxt.append([x, y])
                else:
                    if c0 > x:
                        nxt.append([x, c0])
                    if c1 < y:
                        nxt.append([c1, y])
            cur = nxt
        res += cur
    return res


def wall_set(rooms, W, D, opens, doors):
    """-> list of (axis, line_ft, a_ft, b_ft, kind, [door gaps ft]) in plan feet"""
    segs = {}
    for r in rooms.values():
        x, y, w, d = r["rect"]
        for ax, ln, a, b in (("y", y, x, x + w), ("y", y + d, x, x + w), ("x", x, y, y + d), ("x", x + w, y, y + d)):
            segs.setdefault((ax, round(ln, 3)), []).append((a, b))
    out = []
    for (ax, ln), iv in segs.items():
        iv = _merge(iv)
        iv = _subtract(iv, [(a, b) for (oax, oln, a, b) in opens if oax == ax and abs(oln - ln) < 1e-6])
        gaps = [(d[2] - d[3] / 2, d[2] + d[3] / 2, (d[4] if len(d) > 4 else 0.0), (d[5] if len(d) > 5 else 2.2)) for d in doors if d[0] == ax and abs(d[1] - ln) < 1e-6]
        for a, b in iv:
            if ax == "y" and ln == 0:
                kind = "glass"
            elif (ax == "x" and ln == 0):
                kind = "far"
            elif (ax == "x" and abs(ln - W) < 1e-6) or (ax == "y" and abs(ln - D) < 1e-6):
                kind = "near"
            else:
                kind = "part"
            out.append((ax, ln, a, b, kind, [g for g in gaps if g[1] > a and g[0] < b]))
    return out


def _piece(name, ax, line, a, b, z0, z1, t, mat, tag):
    """one wall block: along axis 'x' (line is a plan-x constant -> runs in plan y) or 'y'"""
    if b - a < 1e-3 or z1 - z0 < 1e-3:
        return
    L, hz = (b - a), z1 - z0
    if ax == "y":                       # runs along plan x at plan y=line  -> Blender (x, -line)
        c = ((a + b) / 2, -line, (z0 + z1) / 2)
        s = (L, t, hz)
    else:                               # runs along plan y at plan x=line
        c = (line, -(a + b) / 2, (z0 + z1) / 2)
        s = (t, L, hz)
    box(name, c, s, mat, 0.004, 0.0, tag, 2)


def build_walls(plan, rooms, W, D, opens, doors, wall_mat, ext_mat, H, glass_mat=None):
    ws = wall_set(rooms, W, D, opens, doors)
    n = 0
    for ax, ln, a, b, kind, gaps in ws:
        if kind == "glass":
            continue
        t = EXT_T if kind in ("far", "near") else WALL_T
        m = ext_mat if kind in ("far", "near") else wall_mat
        a_m, b_m, ln_m = a * F, b * F, ln * F
        for variant in ("room", "cutaway"):
            h = H if variant == "room" else (H_CUT_FAR if kind == "far" else CUT)
            cur = a_m
            for g0, g1, zlo, zhi in sorted(gaps):
                g0, g1 = max(g0 * F, a_m), min(g1 * F, b_m)
                _piece(f"w{n}", ax, ln_m, cur, g0, 0.0, h, t, m, variant)
                if zlo > 0:
                    _piece(f"ws{n}", ax, ln_m, g0, g1, 0.0, min(zlo, h), t, m, variant)
                _piece(f"wl{n}", ax, ln_m, g0, g1, min(zhi, h), h, t, m, variant)
                if glass_mat is not None and zlo > 0 and h > zhi:
                    _piece(f"wg{n}", ax, ln_m, g0, g1, zlo, zhi, 0.02, glass_mat, variant)
                cur = g1
                n += 1
            _piece(f"w{n}", ax, ln_m, cur, b_m, 0.0, h, t, m, variant)
            n += 1
    return ws


def build_glass_wall(W, H, frame_mat, glass_mat, variant_h, tag, bay=1.7):
    """east wall (y=0): floor-to-ceiling glazing between slender bronze mullions, a head beam and a sill"""
    L = W * F
    nb = max(2, round(L / bay))
    step = L / nb
    box(f"head_{tag}", (L / 2, 0, variant_h - 0.09), (L + 0.2, 0.2, 0.18), frame_mat, 0.004, 0.0, tag, 2)
    box(f"sill_{tag}", (L / 2, 0, 0.04), (L + 0.2, 0.2, 0.08), frame_mat, 0.004, 0.0, tag, 2)
    for i in range(nb + 1):
        box(f"mul_{tag}{i}", (i * step, 0, variant_h / 2), (0.07, 0.16, variant_h), frame_mat, 0.004, 0.0, tag, 2)
    box(f"pane_{tag}", (L / 2, 0, variant_h / 2), (L, 0.012, variant_h), glass_mat, 0, 0.0, tag, 2)


def build_terrace(W, slab_mat, rail_mat, glass_mat, tag="both", depth=TERRACE):
    L = W * F
    box("terrace", (L / 2, depth / 2, -0.16), (L + 0.4, depth, 0.26), slab_mat, 0.01, 0.0, tag, 2)
    # balustrade: frameless glass between posts, a slim brass-bronze top rail
    box("bal_glass", (L / 2, depth - 0.1, 0.55), (L, 0.02, 1.1), glass_mat, 0, 0.0, tag, 2)
    box("bal_rail", (L / 2, depth - 0.1, 1.11), (L + 0.1, 0.07, 0.04), rail_mat, 0.01, 0.0, tag, 2)
    box("bal_foot", (L / 2, depth - 0.1, 0.05), (L + 0.04, 0.09, 0.1), rail_mat, 0.01, 0.0, tag, 2)
    for i in (0, 1):
        box(f"bal_end{i}", (i * L + (-0.02 if i == 0 else 0.02), depth / 2 - 0.05, 0.55), (0.02, depth - 0.1, 1.1), glass_mat, 0, 0.0, tag, 2)
