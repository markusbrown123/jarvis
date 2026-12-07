"""Aurelle Tower lobby (level 1, double height) - one still.
  Blender -b --python build_lobby.py -- res=1920x1200 samples=96 out=DIR
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from al_core import *
import al_core as C
from al_context import *
from al_plans import Fr, build_glass_wall
from al_furn import *
from al_furn import _glow
from al_rooms import downlights, cove, curtains, _glow2

HP = math.pi / 2
ARG = args()
RES = tuple(int(v) for v in ARG.get("res", "960x600").split("x"))
SAMPLES = int(ARG.get("samples", 48))
OUT = ARG.get("out", "/tmp/aurelle-lobby")
os.makedirs(OUT, exist_ok=True)
reset()
st = style("B")
rnd = random.Random(4)
W, D, H = 24.0, 12.0, 5.0
f = Fr((0.0, W, -D, 0.0), "N")

world(sun_elev=-2.4, strength=2.0, rot_deg=180.0)
water(1.4)
skyline(1.4, seed=9)
box("quay", (W / 2, 22, -0.16), (120, 44, 0.3), flat("quay_stone", "#b9b09e", 0.4), 0, 0.0, "ctx")
box("slab", (W / 2, -D / 2, -0.22), (W + 0.4, D + 0.4, 0.4), plaster("slab", "#d9d1c2", 0.9), 0.01, 0.0, "both", 2)
box("floor", (W / 2, -D / 2, -0.01), (W, D, 0.02), stone_tile("L_floor", "#d9d0bc", "#cabfa8", 1.5, 0.75, 0.16, True, 0.0015), 0, 0.0, "both", 1)
box("ceil", (W / 2, -D / 2, H + 0.15), (W + 0.4, D + 0.4, 0.3), st.ceil, 0, 0.0, "room", 1)
box("w_rear", (W / 2, -D - 0.1, H / 2), (W + 0.4, 0.2, H), st.accent, 0.004, 0.0, "room", 1)
box("w_l", (-0.1, -D / 2, H / 2), (0.2, D, H), st.plaster, 0.004, 0.0, "room", 1)
box("w_r", (W + 0.1, -D / 2, H / 2), (0.2, D, H), st.plaster, 0.004, 0.0, "room", 1)
build_glass_wall(W / F, H, st.frame, st.glass, H, "room", bay=2.0)
box("terrace", (W / 2, 1.2, -0.12), (W + 0.4, 2.4, 0.25), plaster("slab", "#d9d1c2", 0.9), 0.01, 0.0, "both", 2)

# lift core on the rear wall: brass doors in a walnut surround, art on the travertine
for k, u in enumerate((3.2, 5.6)):
    f.box(f"lift{k}", u, D - 0.25, 0.0, (1.4, 0.06, 2.55), st.brass, 0.01, tag="room")
    f.box(f"liftf{k}", u, D - 0.28, 0.0, (1.7, 0.05, 2.75), st.wood, 0.01, tag="room")
f.box("core", 4.4, D - 0.3, 2.75, (3.8, 0.05, H - 2.75), st.wood, 0.01, tag="room")
art(f, 13.5, D - 0.3, 1.1, 4.2, 2.6, -HP, st, 3, "bigart")
art(f, 20.0, D - 0.3, 1.4, 1.6, 2.2, -HP, st, 5, "art2")
# reception desk: a curved stone counter with a brass edge
g = Grp(f, 17.2, 7.2, -HP)
g.arc("desk", 0, 3.4, 0.0, 2.6, 3.1, 1.05, math.pi * 0.62, math.pi * 1.38, st.top, 0.02)
g.arc("deskb", 0, 3.4, 1.05, 2.58, 3.12, 0.03, math.pi * 0.62, math.pi * 1.38, st.brass, 0.005)
g.arc("deskp", 0, 3.4, 0.0, 2.4, 2.6, 0.9, math.pi * 0.64, math.pi * 1.36, st.wood, 0.01)
# lounge
rug(f, 8.5, 4.2, 6.0, 4.4, st)
sofa(f, 8.5, 6.4, -HP, 3.4, st, name="lsofa")
sofa(f, 5.4, 3.7, 0.0, 2.2, st, name="lsofa2", pillows=False)
armchair(f, 11.6, 3.8, math.pi, st, st.chair, name="lch1")
armchair(f, 10.6, 2.0, math.pi / 2 + 0.3, st, st.chair, name="lch2")
round_table(f, 8.5, 3.7, 0.75, 0.38, st, top=st.top)
floor_lamp(f, 6.4, 6.3, st, 1.8)
plant(f, 22.8, 1.4, st, 4.4, "lt1", 3)
plant(f, 0.9, 1.4, st, 4.0, "lt2", 5)
plant(f, 22.8, 10.5, st, 3.0, "lt3", 7)
# chandelier: a cloud of glowing spheres on fine cords from the double-height ceiling
gl = M("chand_glow", lambda nb: _glow(nb, "#ffd9a8", 7.0))
for i in range(26):
    u, v = 12.0 + rnd.uniform(-1.6, 1.6), 5.0 + rnd.uniform(-1.4, 1.4)
    z = H - rnd.uniform(0.7, 2.6)
    f.cyl(f"cord{i}", u, v, z, 0.004, H - z, st.black, 0.0, seg=6)
    f.sph(f"orb{i}", u, v, z, 0.09 + rnd.random() * 0.05, gl, seg=14)
f.point("chandl", 12.0, 5.0, H - 1.6, 260, r=0.4)
curtains(f, st, H, [0.4, 1.4, W - 1.4, W - 0.4], 1.1)
cove(f, st, H, v=0.4, strength=6.0)
downlights(f, st, H, [(4, 3), (8, 2), (16, 3), (20, 5), (6, 8), (14, 9), (20, 9)], 80)
lamp_area("fill", (W / 2, -D / 2, H - 0.3), (W * 0.6, D * 0.5), 1400, (1.0, 0.92, 0.82), tag="room")
show(["both", "room", "ctx"], [])
cam = camera("lobby", f.p(2.2, 1.6, 1.55), f.p(14.5, 9.0, 1.9), lens=18)
setup(RES, SAMPLES, exposure=float(ARG.get("exp", -0.1)))
render(cam, f"{OUT}/lobby.png")
