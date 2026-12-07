"""One floor plan -> a Blender scene -> the isometric cutaway and the room views, all from the same furniture.

  Blender -b --python build_plan.py -- plan=A views=cutaway,living res=960x600 samples=48 out=/tmp/x [save=file.blend]
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from al_core import *
import al_core as C
from al_context import *
from al_plans import *
from al_furn import style
import al_rooms as R

ARG = args()
PLAN = ARG.get("plan", "A")
RES = tuple(int(v) for v in ARG.get("res", "960x600").split("x"))
SAMPLES = int(ARG.get("samples", 48))
OUT = ARG.get("out", "/tmp/aurelle")
VIEWS = ARG.get("views", "cutaway").split(",")
os.makedirs(OUT, exist_ok=True)

ELEV = {"A": 33.0, "B": 74.0, "P": 94.0}          # window height above the harbor, metres
CFG = getattr(R, PLAN)

reset()
t, W, D, rooms = load(PLAN)
st = style(PLAN)
H = H_ROOM[PLAN]
rnd = random.Random(11)
Wm, Dm = W * F, D * F

# ---- world: blue hour, harbor, far shore
world(sun_elev=-2.2, strength=1.0, rot_deg=float(ARG.get("sun", 180)))
water(ELEV[PLAN])
skyline(ELEV[PLAN], seed=5)

# ---- structure
slab_mat = plaster("slab", "#d9d1c2", 0.9)
box("slab", (Wm / 2, -Dm / 2, -0.22), (Wm + 0.44, Dm + 0.44, 0.40), slab_mat, 0.01, 0.0, "both", 2)
for rid, r in rooms.items():
    x0, x1, y0, y1 = rect_m(r)
    wet = r["kind"] in ("bath", "laundry") or rid in ("lift",)
    box(f"fin_{rid}", ((x0 + x1) / 2, (y0 + y1) / 2, -0.01), (x1 - x0, y1 - y0, 0.02), st.wetfloor if wet else st.floor, 0.0, 0.0, "both", 1)
R_walls = build_walls(PLAN, rooms, W, D, CFG["opens"], CFG["doors"], st.plaster, st.ext, H, st.glass)
build_glass_wall(W, H, st.frame, st.glass, H, "room")
build_glass_wall(W, H, st.frame, st.glass, H_CUT_FAR, "cutaway")
build_terrace(W, slab_mat, st.brass, st.glass)
box("ceiling", (Wm / 2, -Dm / 2, H + 0.15), (Wm + 0.44, Dm + 0.44, 0.3), st.ceil, 0.0, 0.0, "room", 1)

# ---- furniture
frames = {}
for rid, r in rooms.items():
    fr = Fr(rect_m(r), "N" if r["rect"][1] == 0 else "S")
    frames[rid] = fr
    fn = CFG["furnish"].get(rid)
    if fn:
        fn(fr, st, H, rnd)

# ---- lights shared by both views are placed by the room builders; views add their own
def room_fill():
    lamp_area("fill", (Wm / 2, -Dm / 2, H - 0.3), (Wm * 0.7, Dm * 0.5), 900, (1.0, 0.92, 0.82), tag="room")


def cutaway_rig():
    def sun(name, s, energy, ang, col):
        d = bpy.data.lights.new(name, "SUN"); d.energy = energy; d.angle = math.radians(ang); d.color = col
        ob = bpy.data.objects.new(name, d); C.SC.collection.objects.link(ob)
        ob.rotation_euler = (-Vector(s)).to_track_quat("-Z", "Y").to_euler()
        TAGS.setdefault("cutaway", []).append(ob)
    sun("key", (0.6, -1.4, 1.8), 3.4, 6, (1.0, 0.93, 0.84))
    sun("fill", (-1.0, 0.5, 1.0), 1.1, 25, (0.78, 0.86, 1.0))
    sun("rim", (-0.2, 1.2, 0.8), 0.8, 10, (1.0, 0.95, 0.9))


room_fill()
cutaway_rig()

# ---- cameras
def iso_cam():
    """orthographic true-isometric camera matching the explorer's iso.mjs projection (1600x1000 canvas)"""
    Cc = math.cos(math.pi / 6)
    minX, maxX, minY, maxY = -D * Cc, W * Cc, -9.0, (W + D) * 0.5 + 1.5
    k = min(1600 * 0.86 / (maxX - minX), 1000 * 0.86 / (maxY - minY))
    ox = 800 - k * (minX + maxX) / 2
    oy = 500 - k * (minY + maxY) / 2
    sub = (800 - ox) / (Cc * k)                     # x - y   (plan feet) at the image centre, for z = 0
    sm = 2 * (500 - oy) / k                         # x + y
    px, py = (sm + sub) / 2, (sm - sub) / 2
    tgt = Vector((px * F, -py * F, 0.0))
    th = math.radians(35.2643897)
    hdir = Vector((1.0, -1.0, 0.0)).normalized()
    pos = tgt + (hdir * math.cos(th) + Vector((0, 0, math.sin(th)))) * 120.0
    scale = 1600 / (math.sqrt(1.5) * k) * F        # px per screen-ft is 1.2247*k  ->  canvas width in feet
    cam = camera("iso", pos, tgt, ortho=scale, clip=(1.0, 400.0))
    return cam, (k, ox, oy)


def room_cam(rid):
    c = CFG["plan_cams"][rid]
    fr = frames[rid]
    return camera("cam_" + rid, fr.p(*c["pos"]), fr.p(*c["tgt"]), lens=c["lens"]), c.get("exp", 0.0)


for v in VIEWS:
    if v == "cutaway":
        show(["both", "cutaway"], ["room", "ctx"])
        cam, info = iso_cam()
        setup(RES, SAMPLES, exposure=float(ARG.get("cutexp", 1.0)), transparent=True)
        studio_world("#0b1019", 0.35)
        bpy.context.view_layer.update()
        from bpy_extras.object_utils import world_to_camera_view as w2c
        k, ox, oy = info
        Cc = math.cos(math.pi / 6)
        worst = 0.0
        for rid, r in rooms.items():
            if not r.get("image"):
                continue
            x, y, w, d = r["rect"]
            cx, cy = x + w / 2, y + d / 2
            ex, ey = (ox + (cx - cy) * Cc * k) / 16.0, (oy + ((cx + cy) * 0.5 - 1.5) * k) / 10.0
            p = w2c(C.SC, cam, Vector((cx * F, -cy * F, 1.5 * F)))
            bx, by = p.x * 100, (1 - p.y) * 100
            worst = max(worst, abs(bx - ex), abs(by - ey))
            print(f"HOTSPOT {rid}: explorer {ex:.1f},{ey:.1f}  blender {bx:.1f},{by:.1f}")
        print("HOTSPOT worst error (percent of image):", round(worst, 2))
        render(cam, f"{OUT}/{PLAN}-cutaway.png")
    else:
        show(["both", "room", "ctx"], ["cutaway"])
        if v.startswith("dbg_"):
            _, rid, vals = v.split("_", 2)
            q = [float(x) for x in vals.split(";")]
            fr = frames[rid]
            cam, ex = camera("dbg", fr.p(*q[0:3]), fr.p(*q[3:6]), lens=q[6]), 0.0
        else:
            cam, ex = room_cam(v)
        world(sun_elev=-2.2, strength=float(ARG.get("wstr", 2.0)))
        setup(RES, SAMPLES, exposure=ex)
        render(cam, f"{OUT}/{PLAN}-{v.replace(',','_')[:30]}.png")

if ARG.get("save"):
    bpy.ops.wm.save_as_mainfile(filepath=ARG["save"])
