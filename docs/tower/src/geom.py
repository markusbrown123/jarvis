"""Aurelle Tower ground floor (level 1): the numbers plan.py draws from.

Matches what already exists:
- bases/realestate/blender/aurelle/build_tower.py: podium 130 x 56 ft, the tower's glass 3.4 m behind the
  podium's front, L1 5.0 m, L2 (Residents' Club) 4.2 m, levels 3-28 at 3.4 m, L29 sky terrace 4.4 m;
  tiers A (L3-14, 92 x 40 ft), B (L15-26, 104 x 42 ft), P (L27-28, 118 x 46 ft).
- bases/sites/kit/public/explorer/aurelle/property.json: the private lift lobby of plan A sits at
  46-58 ft along the plate and 24-40 ft back from the glass, so the lifts land at the back, centre.
- img/hero.jpg and img/entrance.jpg: a travertine podium, a tall bronze-framed glass centre bay with a
  cantilevered canopy, palms in raised planters either side, a circular paved forecourt, the quay in front.

Metres. x runs east (towards the harbour), y runs north. Origin: the podium's south-west corner."""

FT = 0.3048

# podium and tower
POD_W = 130 * FT          # 39.62 m along the quay (north-south)
POD_D = 56 * FT           # 17.07 m deep (east-west)
FRONT = POD_D             # east face (glass, quay side)
TOWER_FRONT = FRONT - 3.4 # the tower's glass line above the podium
TIERS = [("A", 3, 14, 92, 40), ("B", 15, 26, 104, 42), ("P", 27, 28, 118, 46)]
L1_H, L2_H, FLOOR_H, L29_H = 5.0, 4.2, 3.4, 4.4
ZF = {1: 0.0, 2: 5.0}
for n in range(3, 30):
    ZF[n] = 9.2 + (n - 3) * FLOOR_H
ROOF = ZF[29] + L29_H     # about 101 m


def plate(tier):
    """(x0, y0, x1, y1) of a tier's floor plate on the ground plan"""
    _, _, _, w, d = next(t for t in TIERS if t[0] == tier)
    w, d = w * FT, d * FT
    yc = POD_W / 2
    return (TOWER_FRONT - d, yc - w / 2, TOWER_FRONT, yc + w / 2)


# back strip (west) and lobby (east)
BACK = 7.2                 # the back-of-house strip runs x 0.3..7.2
WALL = 0.3
SPINE = (WALL, WALL, 1.8, POD_W - WALL)      # service corridor along the back wall, end to end

ROOMS = [
    # name, label, (x0, y0, x1, y1), group
    ("loading", "Loading + refuse", (1.8, 0.3, BACK, 6.0), "service"),
    ("mep", "Electrical + water", (1.8, 6.0, BACK, 10.6), "service"),
    ("stair_a", "Stair A", (1.8, 10.6, BACK, 14.6), "circ"),
    ("lift1", "L1", (1.8, 14.6, 4.4, 17.2), "lift"),
    ("lift2", "L2", (1.8, 17.2, 4.4, 19.8), "lift"),
    ("lift_lobby", "Lift lobby", (4.4, 14.6, BACK, 19.8), "circ"),
    ("svc_lift", "Service lift", (1.8, 19.8, 4.4, 22.4), "lift"),
    ("concierge_bo", "Concierge office + luggage", (4.4, 19.8, BACK, 25.0), "service"),
    ("garbage", "Refuse chute room", (1.8, 22.4, 4.4, 25.0), "service"),
    ("stair_b", "Stair B", (1.8, 25.0, BACK, 29.0), "circ"),
    ("parcels", "Parcels + mail", (1.8, 29.0, BACK, 33.6), "service"),
    ("office", "Manager + staff", (1.8, 33.6, BACK, POD_W - WALL), "service"),
    ("spine", "Service corridor", SPINE, "service"),
]

# lobby pieces (all inside x BACK..FRONT)
ENTRY_Y = (POD_W / 2 - 3.0, POD_W / 2 + 3.0)     # 6 m centre bay: revolving door between swing doors
CENTRE_BAY = (POD_W / 2 - 7.5, POD_W / 2 + 7.5)   # the tall glass bay that rises through L2 (as in entrance.jpg)
VESTIBULE = (FRONT - 2.4, ENTRY_Y[0], FRONT - WALL, ENTRY_Y[1])
DESK = (BACK + 1.6, POD_W / 2 - 2.6, BACK + 2.4, POD_W / 2 + 2.6)   # straight ahead of the door
LOUNGE_S = (BACK + 1.0, 3.2, FRONT - 1.2, 12.6)
LOUNGE_N = (BACK + 1.0, 27.0, FRONT - 1.2, 36.4)
OLIVES = [(FRONT - 1.4, 13.6), (FRONT - 1.4, 26.0)]
CANOPY = (FRONT, POD_W / 2 - 8.5, FRONT + 4.6, POD_W / 2 + 8.5)    # travertine canopy over the centre bay

# outside
PLANTERS = [(FRONT + 0.4, 1.0, FRONT + 3.2, 9.0), (FRONT + 0.4, POD_W - 9.0, FRONT + 3.2, POD_W - 1.0)]
DROP = (FRONT, 0.0, FRONT + 4.6, POD_W)          # pedestrian strip and drop-off kerb in front of the podium
COURT_C, COURT_R, COURT_ISLAND = (FRONT + 10.6, POD_W / 2), 6.0, 2.6   # the circular forecourt
PROMENADE = (FRONT + 17.2, -14.0, FRONT + 21.2, POD_W + 14.0)
QUAY_EDGE = FRONT + 21.2
DRIVE = (FRONT + 6.0, POD_W - 1.0, FRONT + 14.0, POD_W + 14.0)   # two-lane drive north to the quay road
QUAY_ROAD = (-16.0, POD_W + 14.0, FRONT + 21.2, POD_W + 21.0)
SERVICE_LANE = (-9.0, -14.0, -2.0, POD_W + 14.0)   # behind the podium, off the quay road
CAR_RAMP = (-15.0, 4.0, -9.0, 24.0)              # down to the car park, entered off the service lane
SERVICE_DOORS = [("loading roller door", 1.2, 4.8), ("service door", 31.0, 32.2)]
