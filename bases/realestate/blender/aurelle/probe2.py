import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from al_core import *
import al_core as C
from al_context import *
reset()
world(sun_elev=3.0, rot_deg=0)
setup((200, 120), 8, gpu=True)
for nm, tgt in (("posY", (0, 10, 0)), ("negY", (0, -10, 0)), ("posX", (10, 0, 0)), ("negX", (-10, 0, 0))):
    cam = camera(nm, (0, 0, 1.5), (tgt[0], tgt[1], 1.5), lens=24)
    render(cam, f"/tmp/sunprobe_{nm}.png")
