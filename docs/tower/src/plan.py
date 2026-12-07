"""Draw the Aurelle Tower ground-floor plan (level 1) to scale as SVG, from geom.py.
  python3 docs/tower/src/plan.py      -> docs/tower/ground-floor-plan.svg
North is up, the harbour is to the east (right). 1 m = S px."""
import math, os
import geom as g

S = 13.0
VX0, VY0, VX1, VY1 = -17.0, -15.0, 46.0, 62.0     # view box in metres
PAD_T, PAD_B, LEG_W = 72, 46, 350
MAP_W, MAP_H = (VX1 - VX0) * S, (VY1 - VY0) * S
W, H = MAP_W + LEG_W, MAP_H + PAD_T + PAD_B

BG, INK, MUTED, FRAME = "#1b1916", "#efe8dc", "#9a9081", "#3a342c"
AMBER, RED, GREEN, STEEL, STONE = "#d9a25b", "#d0705c", "#8fb996", "#a9bccb", "#cbb99d"
TRAV, BRONZE, WATER = "#b9ab92", "#6e5434", "#13232c"
FILL = {"lobby": "#4d4436", "circ": "#5a4528", "lift": "#6b5230", "service": "#2f3a42"}
FONT = "Barlow Condensed, 'Arial Narrow', sans-serif"
MONO = "'IBM Plex Mono', Menlo, monospace"


def P(x, y):
    return ((x - VX0) * S, PAD_T + (VY1 - y) * S)


def pts(seq):
    return " ".join("%.1f,%.1f" % P(x, y) for x, y in seq)


def rect(r, fill, stroke="none", sw=1, extra=""):
    x0, y0, x1, y1 = r
    a, b = P(x0, y1)
    return f'<rect x="{a:.1f}" y="{b:.1f}" width="{(x1 - x0) * S:.1f}" height="{(y1 - y0) * S:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" {extra}/>'


def text(x, y, s, size=12, fill=INK, anchor="middle", font=FONT, weight=600, rot=0, extra=""):
    a, b = P(x, y)
    tr = f' transform="rotate({rot} {a:.1f} {b:.1f})"' if rot else ""
    return f'<text x="{a:.1f}" y="{b:.1f}" font-family="{font}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}" dominant-baseline="middle"{tr} {extra}>{s}</text>'


def line(x0, y0, x1, y1, stroke, sw=1, extra=""):
    a, b = P(x0, y0); c, d = P(x1, y1)
    return f'<line x1="{a:.1f}" y1="{b:.1f}" x2="{c:.1f}" y2="{d:.1f}" stroke="{stroke}" stroke-width="{sw}" {extra}/>'


def circle(x, y, r, fill, stroke="none", sw=1, extra=""):
    a, b = P(x, y)
    return f'<circle cx="{a:.1f}" cy="{b:.1f}" r="{r * S:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" {extra}/>'


def path(seq, stroke, sw=2.6, extra=""):
    return f'<polyline points="{pts(seq)}" fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'


def door(x, y, w, axis, side=1):
    """a gap with a quarter swing. axis 'y': the wall runs north-south at x, the leaf opens to +x*side"""
    o = []
    if axis == "y":
        o.append(rect((x - 0.2, y, x + 0.2, y + w), BG))
        o.append(line(x, y, x + side * w, y, INK, 1))
        a, b = P(x + side * w, y); c, d = P(x, y + w)
        o.append(f'<path d="M{a:.1f},{b:.1f} A{w * S:.1f},{w * S:.1f} 0 0 {0 if side > 0 else 1} {c:.1f},{d:.1f}" fill="none" stroke="{MUTED}" stroke-width="0.8" stroke-dasharray="2 2"/>')
    else:
        o.append(rect((x, y - 0.2, x + w, y + 0.2), BG))
        o.append(line(x, y, x, y + side * w, INK, 1))
        a, b = P(x, y + side * w); c, d = P(x + w, y)
        o.append(f'<path d="M{a:.1f},{b:.1f} A{w * S:.1f},{w * S:.1f} 0 0 {1 if side > 0 else 0} {c:.1f},{d:.1f}" fill="none" stroke="{MUTED}" stroke-width="0.8" stroke-dasharray="2 2"/>')
    return "".join(o)


def stairs(r, n=10):
    x0, y0, x1, y1 = r
    o = [line(x0 + 0.8, (y0 + y1) / 2, x1 - 0.8, (y0 + y1) / 2, MUTED, 1)]
    for i in range(n + 1):
        x = x0 + 0.8 + (x1 - x0 - 1.6) * i / n
        o.append(line(x, y0 + 0.3, x, y1 - 0.3, MUTED, 0.6))
    return "".join(o)


def palm(x, y):
    o = [circle(x, y, 1.5, "none", "#5b7350", 1)]
    for k in range(8):
        a = k * math.pi / 4
        o.append(line(x, y, x + 1.5 * math.cos(a), y + 1.5 * math.sin(a), "#5b7350", 1))
    return "".join(o)


def build():
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" height="{H:.0f}" viewBox="0 0 {W:.0f} {H:.0f}">',
         '<defs><marker id="ah" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker>'
         '<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#3a342c" stroke-width="2"/></pattern></defs>',
         f'<rect width="100%" height="100%" fill="{BG}"/>',
         f'<text x="24" y="34" font-family="{FONT}" font-size="26" font-weight="600" fill="{INK}" letter-spacing="0.5">AURELLE TOWER · GROUND FLOOR (LEVEL 1)</text>',
         f'<text x="24" y="57" font-family="{MONO}" font-size="11" fill="{MUTED}">Concept plan to scale. Fictional building, Meridian Quay. Podium 130 × 56 ft ({g.POD_W:.1f} × {g.POD_D:.1f} m), 29 levels, {g.ROOF:.0f} m to the roof.</text>',
         f'<clipPath id="map"><rect x="0" y="{PAD_T}" width="{MAP_W:.1f}" height="{MAP_H:.1f}"/></clipPath><g clip-path="url(#map)">']

    # ---- ground, water, roads
    o.append(rect((VX0, VY0, VX1, VY1), "#211e1a"))
    o.append(rect((g.QUAY_EDGE, VY0, VX1, VY1), WATER))
    for k in range(8):
        y = VY0 + 4 + k * 10
        o.append(line(g.QUAY_EDGE + 2.5, y, g.QUAY_EDGE + 6.5, y, "#24404e", 1.2))
    o.append(text(g.QUAY_EDGE + 3.4, 50, "HARBOUR", 13, "#5f8193", rot=90, extra='letter-spacing="3"'))
    o.append(rect(g.PROMENADE, "#2d2a25"))
    o.append(line(g.QUAY_EDGE, VY0, g.QUAY_EDGE, VY1, STONE, 1.6))
    o.append(text((g.PROMENADE[0] + g.PROMENADE[2]) / 2, -8, "QUAY PROMENADE", 10.5, MUTED, rot=90, extra='letter-spacing="1.5"'))
    for r in (g.QUAY_ROAD, g.SERVICE_LANE):
        o.append(rect(r, "#262320"))
    o.append(rect((g.SERVICE_LANE[0], g.QUAY_ROAD[1], g.SERVICE_LANE[2], g.QUAY_ROAD[3]), "#262320"))
    o.append(text(10, (g.QUAY_ROAD[1] + g.QUAY_ROAD[3]) / 2, "MERIDIAN QUAY ROAD", 12, MUTED, extra='letter-spacing="2"'))
    o.append(text((g.SERVICE_LANE[0] + g.SERVICE_LANE[2]) / 2, 28, "SERVICE LANE", 11.5, MUTED, rot=-90, extra='letter-spacing="2"'))
    o.append(rect(g.CAR_RAMP, "url(#hatch)", "#4a4339"))
    o.append(text((g.CAR_RAMP[0] + g.CAR_RAMP[2]) / 2, 14, "CAR PARK RAMP · DOWN", 10, MUTED, rot=-90))
    # forecourt: drop-off strip, drive, circle
    o.append(rect((g.FRONT, -2.0, g.PROMENADE[0], g.POD_W + 2.0), "#2f2b26"))
    o.append(rect(g.DRIVE, "#2f2b26"))
    o.append(circle(*g.COURT_C, g.COURT_R + 1.6, "#2f2b26"))
    o.append(circle(*g.COURT_C, g.COURT_R - 0.2, "none", "#4a443b", 1, 'stroke-dasharray="3 3"'))
    o.append(circle(*g.COURT_C, g.COURT_ISLAND, "#2f3a2c", "#4f6046"))
    o.append(circle(*g.COURT_C, 1.0, "none", STONE, 0.8))
    o.append(text(g.COURT_C[0], g.COURT_C[1] - g.COURT_R - 0.4, "MOTOR COURT", 10.5, MUTED))
    o.append(rect(g.DROP, "#3a352e"))
    o.append(line(g.DROP[2], -2.0, g.DROP[2], g.POD_W + 2.0, STONE, 1.2))
    for p in g.PLANTERS:
        o.append(rect(p, "#2f3a2c", TRAV, 1))
        x0, y0, x1, y1 = p
        o.append(palm((x0 + x1) / 2, y0 + 2.0)); o.append(palm((x0 + x1) / 2, y1 - 2.0))
    for y in (6.0, g.POD_W - 6.0):
        o.append(palm(g.PROMENADE[0] + 2.0, y))

    # ---- building
    o.append(rect((0, 0, g.POD_D, g.POD_W), TRAV))
    o.append(rect((g.WALL, g.WALL, g.FRONT - g.WALL, g.POD_W - g.WALL), FILL["lobby"]))
    for name, label, r, grp in g.ROOMS:
        o.append(rect(r, FILL[grp], BG, 1.2))
    R = {n: r for n, _, r, _ in g.ROOMS}
    o.append(stairs(R["stair_a"])); o.append(stairs(R["stair_b"]))
    for n in ("lift1", "lift2", "svc_lift"):
        x0, y0, x1, y1 = R[n]
        o.append(line(x0 + 0.3, y0 + 0.3, x1 - 0.3, y1 - 0.3, "#2a2219", 0.8))
        o.append(line(x0 + 0.3, y1 - 0.3, x1 - 0.3, y0 + 0.3, "#2a2219", 0.8))
    # back wall of the lobby (walnut feature wall facing the door), with the lift-lobby opening
    o.append(rect((g.BACK - 0.15, g.WALL, g.BACK + 0.25, g.POD_W - g.WALL), BRONZE))
    o.append(rect((g.BACK - 0.2, 15.0, g.BACK + 0.3, 19.4), FILL["circ"]))
    # glass front: bronze mullions; the tall centre bay
    o.append(rect((g.FRONT - 0.32, g.WALL, g.FRONT, g.POD_W - g.WALL), "#9fc4d8", "none", 0, 'opacity="0.85"'))
    n = 22
    for i in range(n + 1):
        y = g.WALL + (g.POD_W - 2 * g.WALL) * i / n
        o.append(rect((g.FRONT - 0.45, y - 0.12, g.FRONT + 0.05, y + 0.12), BRONZE))
    o.append(rect((g.FRONT - 0.5, g.CENTRE_BAY[0] - 0.4, g.FRONT + 0.1, g.CENTRE_BAY[0]), TRAV))
    o.append(rect((g.FRONT - 0.5, g.CENTRE_BAY[1], g.FRONT + 0.1, g.CENTRE_BAY[1] + 0.4), TRAV))
    # entrance: revolving door between two swing doors, draught lobby inside
    e0, e1 = g.ENTRY_Y
    yc = (e0 + e1) / 2
    o.append(rect((g.FRONT - 0.4, e0, g.FRONT + 0.1, e1), BG))
    o.append(circle(g.FRONT - 0.2, yc, 1.35, "none", INK, 1.2))
    o.append(line(g.FRONT - 0.2, yc - 1.35, g.FRONT - 0.2, yc + 1.35, INK, 1)); o.append(line(g.FRONT - 1.55, yc, g.FRONT + 1.15, yc, INK, 1))
    o.append(door(g.FRONT - 0.2, e0 + 0.1, 1.2, "y", -1)); o.append(door(g.FRONT - 0.2, e1 - 1.3, 1.2, "y", -1))
    vx = g.VESTIBULE[0]
    o.append(rect((vx - 0.06, e0, vx + 0.06, yc - 1.4), "#9fc4d8")); o.append(rect((vx - 0.06, yc + 1.4, vx + 0.06, e1), "#9fc4d8"))
    o.append(rect((vx, e0 - 0.06, g.FRONT - 0.3, e0 + 0.06), "#9fc4d8")); o.append(rect((vx, e1 - 0.06, g.FRONT - 0.3, e1 + 0.06), "#9fc4d8"))
    # canopy (dashed, overhead)
    o.append(rect(g.CANOPY, "none", STEEL, 1.2, 'stroke-dasharray="7 4"'))
    # doors in the back strip
    o.append(door(g.BACK, 20.6, 1.0, "y", 1))           # concierge office to the desk
    o.append(door(g.BACK, 11.6, 1.1, "y", 1))           # stair A to the lobby
    o.append(door(g.BACK, 26.0, 1.1, "y", 1))           # stair B to the lobby
    o.append(door(g.BACK, 30.6, 1.2, "y", 1))           # parcels to the lobby (residents collect)
    for y0 in (2.4, 7.6, 12.6, 23.0, 27.4, 31.2, 35.4):  # rooms to the service corridor
        o.append(door(1.8, y0, 0.95, "y", 1))
    o.append(rect((1.6, 20.4, 2.0, 21.8), BG))          # service lift opens to the corridor
    o.append(rect((-0.15, 1.2, 0.45, 4.8), BG)); o.append(line(0.15, 1.2, 0.15, 4.8, AMBER, 1.2, 'stroke-dasharray="3 2"'))
    o.append(door(0.15, 31.0, 1.2, "y", -1))
    o.append(door(0.15, 11.8, 1.1, "y", -1)); o.append(door(0.15, 26.4, 1.1, "y", -1))   # stair exits to the lane
    # lobby furniture
    d = g.DESK
    o.append(rect(d, STONE, "#0c0b0a", 1, 'rx="3"'))
    for L in (g.LOUNGE_S, g.LOUNGE_N):
        x0, y0, x1, y1 = L
        o.append(rect((x0 + 0.4, y0 + 0.6, x1 - 0.4, y1 - 0.6), "#5c5040", "#6b5e4e", 1, 'rx="4"'))
        o.append(rect((x0 + 1.0, y0 + 1.4, x0 + 2.0, y1 - 1.4), "#8a7a63", "none", 0, 'rx="3"'))
        o.append(rect((x1 - 2.4, y0 + 1.4, x1 - 1.4, y1 - 1.4), "#8a7a63", "none", 0, 'rx="3"'))
        o.append(circle((x0 + x1) / 2 - 0.2, (y0 + y1) / 2, 1.1, "#2a2520", STONE, 0.8))
    for x, y in g.OLIVES:
        o.append(circle(x, y, 1.0, "#3b4a34", "#5b7350"))
    # the typical floor above (tier A), dashed
    o.append(rect(g.plate("A"), "none", AMBER, 1.0, 'stroke-dasharray="2 4" opacity="0.7"'))

    # ---- labels
    for n, lab, r, grp in g.ROOMS:
        x0, y0, x1, y1 = r
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        if n == "spine":
            o.append(text(1.05, 37.0, "SERVICE CORRIDOR", 8.5, MUTED, rot=-90))
        elif n in ("lift1", "lift2"):
            o.append(text(cx, cy, lab, 10, INK))
        elif n == "svc_lift":
            o.append(text(cx, cy, "SVC", 9.5, INK))
        elif n == "concierge_bo":
            o.append(text(cx, cy + 0.55, "CONCIERGE", 8, INK)); o.append(text(cx, cy - 0.55, "OFFICE", 8, INK))
        elif n == "garbage":
            o.append(text(cx, cy, "CHUTE", 8.5, INK))
        elif n in ("stair_a", "stair_b"):
            o.append(text(cx, cy + 1.2, lab.upper(), 9, INK))
        elif n == "lift_lobby":
            o.append(text(cx, cy, "LIFTS", 9.5, INK))
        else:
            words = lab.upper().split(" + ")
            for k, w in enumerate(words):
                o.append(text(cx, cy + (len(words) - 1) * 0.55 - k * 1.1, w + (" +" if k < len(words) - 1 else ""), 9, INK))
    o.append(text(11.2, g.POD_W / 2 + 5.4, "LOBBY", 16, INK, extra='letter-spacing="3"'))
    o.append(text(11.4, g.POD_W / 2 - 5.2, "centre bay 9.2 m high", 8.5, MUTED, font=MONO, weight=400))
    o.append(text(d[0] - 0.9, (d[1] + d[3]) / 2, "CONCIERGE", 9, INK, rot=-90))
    o.append(text(12.0, 7.9, "LOUNGE", 10.5, INK)); o.append(text(12.0, 31.7, "LOUNGE", 10.5, INK))
    o.append(text(g.FRONT + 2.3, g.POD_W / 2 + 7.0, "CANOPY ABOVE", 9, STEEL, rot=90))
    o.append(text(g.FRONT + 1.8, 13.5, "DROP-OFF", 9, MUTED, rot=90))
    o.append(text(g.BACK + 0.8, g.plate("A")[3] + 0.7, "TOWER ABOVE (LEVELS 3–14)", 8.5, AMBER, anchor="start", weight=500))

    # ---- routes
    def route(seq, col, dash=None):
        o.append(path(seq, col, 2.6, 'marker-end="url(#ah)"' + (f' stroke-dasharray="{dash}"' if dash else "")))
    cx, cy = g.COURT_C
    rr = g.COURT_R - 1.4

    def ring(a0, a1, n=14):
        return [(cx + rr * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + rr * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
    route([(g.DRIVE[0] + 2.0, g.POD_W + 13.0), (g.DRIVE[0] + 2.0, cy + rr + 2.0)] + ring(120, 175, 6), STEEL)            # in: to the door
    route(ring(185, 420, 30) + [(g.DRIVE[2] - 2.0, cy + rr + 2.0), (g.DRIVE[2] - 2.0, g.POD_W + 13.0)], STEEL)             # round and out
    route([(g.PROMENADE[0] + 1.4, 52.0), (g.PROMENADE[0] + 1.4, cy + 1.0), (g.FRONT + 1.2, cy + 0.6)], AMBER)
    route([(g.FRONT - 2.8, cy), (g.DESK[2] + 1.2, cy + 0.3)], AMBER, "1 5")
    route([(g.DESK[2] + 1.2, cy - 1.6), (g.BACK + 3.4, 17.4), (g.BACK + 0.6, 17.2)], AMBER, "1 5")
    route([(-5.5, g.POD_W + 12.0), (-5.5, 3.0), (-1.0, 3.0)], RED)
    route([(1.0, 4.8), (1.0, 20.6), (1.6, 21.0)], RED, "1 5")
    route([(1.0, 29.6), (1.0, 31.6), (1.6, 31.6)], RED, "1 5")
    route([(-11.5, g.POD_W + 12.0), (-12.0, 24.5), (-12.0, 6.0)], STEEL)
    route([(g.BACK - 1.0, 12.6), (-1.0, 12.4)], GREEN, "4 3"); route([(g.BACK - 1.0, 27.0), (-1.0, 27.0)], GREEN, "4 3")
    route([(g.FRONT - 1.4, cy - 2.4), (g.FRONT + 3.6, cy - 4.0)], GREEN, "4 3")
    o.append("</g>")

    # ---- north arrow, scale bar
    nx, ny = P(VX0 + 3.0, VY1 - 4.0)
    o.append(f'<g transform="translate({nx:.1f},{ny:.1f})"><circle r="16" fill="{BG}" stroke="{MUTED}"/><path d="M0,-13 L6,8 L0,3 L-6,8 z" fill="{INK}"/><text y="-21" font-family="{FONT}" font-size="12" font-weight="600" fill="{INK}" text-anchor="middle">N</text></g>')
    sx, sy = 24, H - 30
    o.append(f'<g transform="translate({sx},{sy})">')
    for i in range(4):
        o.append(f'<rect x="{i * 5 * S:.1f}" y="0" width="{5 * S:.1f}" height="5" fill="{INK if i % 2 == 0 else BG}" stroke="{INK}" stroke-width="0.8"/>')
    for i, v in enumerate((0, 5, 10, 15, 20)):
        o.append(f'<text x="{i * 5 * S:.1f}" y="17" font-family="{MONO}" font-size="9" fill="{MUTED}" text-anchor="middle">{v}</text>')
    o.append(f'<text x="{20 * S + 14:.1f}" y="6" font-family="{MONO}" font-size="9" fill="{MUTED}">m</text></g>')

    # ---- legend
    lx, ly = MAP_W + 22, PAD_T + 4
    o.append(f'<line x1="{lx - 12}" y1="{PAD_T}" x2="{lx - 12}" y2="{H - PAD_B}" stroke="{FRAME}"/>')

    def head(t):
        nonlocal ly
        o.append(f'<text x="{lx}" y="{ly + 14}" font-family="{FONT}" font-size="15" font-weight="600" fill="{INK}" letter-spacing="1">{t}</text>')
        ly += 26

    def item(sw, t, kind="box"):
        nonlocal ly
        if kind == "box":
            o.append(f'<rect x="{lx}" y="{ly}" width="22" height="13" fill="{sw}" stroke="{BG}"/>')
        else:
            dash = {"solid": "", "dot": 'stroke-dasharray="1 5"', "dash": 'stroke-dasharray="4 3"', "long": 'stroke-dasharray="7 4"'}[kind]
            o.append(f'<line x1="{lx}" y1="{ly + 7}" x2="{lx + 22}" y2="{ly + 7}" stroke="{sw}" stroke-width="{1.2 if kind == "long" else 2.6}" stroke-linecap="round" {dash}/>')
        o.append(f'<text x="{lx + 32}" y="{ly + 7}" font-family="{FONT}" font-size="13" fill="{INK}" dominant-baseline="middle">{t}</text>')
        ly += 21

    def para(lines, font=FONT, size=12.5, step=17):
        nonlocal ly
        for t in lines:
            o.append(f'<text x="{lx}" y="{ly + 6}" font-family="{font}" font-size="{size}" fill="{MUTED}" dominant-baseline="middle">{t}</text>')
            ly += step

    head("ZONES")
    item(FILL["lobby"], "Lobby and lounges (travertine floor)")
    item(FILL["circ"], "Circulation: lift lobby, two stairs")
    item(FILL["lift"], "Lifts: 2 residents', 1 service")
    item(FILL["service"], "Service and back of house")
    item(TRAV, "Travertine podium walls")
    item(BRONZE, "Bronze mullions, walnut back wall")
    item(AMBER, "Tower above (levels 3–14)", "long")
    ly += 8
    head("ROUTES")
    item(STEEL, "Cars: forecourt loop, car park", "solid")
    item(AMBER, "On foot: quay promenade to the door", "solid")
    item(AMBER, "… door → concierge → lifts", "dot")
    item(RED, "Deliveries, parcels, refuse", "solid")
    item(RED, "… inside, along the service corridor", "dot")
    item(GREEN, "Fire exits", "dash")
    item(STEEL, "Canopy overhead", "long")
    ly += 8
    head("HOW IT WORKS")
    para(["Arrival is on the quay side, the side in the",
          "hero picture: round the motor court, under",
          "the travertine canopy, through the revolving",
          "door in the tall centre bay. Level, no steps.",
          "The concierge desk faces the door; the lifts",
          "open just behind it, off the walnut wall.",
          "Lounges either side look out at the harbour.",
          "Service never crosses the lobby: van in the",
          "lane → dock → corridor → service lift. Parcels",
          "come in at the back, residents collect them",
          "from the lobby side. Stairs exit to the lane.",
          "Each lift opens into one residence's own",
          "lift lobby on levels 3–28 (plan A: 46–58 ft",
          "along, 24–40 ft back), so the core sits at",
          "the back, centre, on every floor."])
    ly += 8
    head("KEY SIZES")
    para([f"Podium 130 × 56 ft; tower glass {g.FRONT - g.TOWER_FRONT:.1f} m behind it",
          "L1 5.0 m, centre bay through L2 to 9.2 m",
          "Levels 3–28 at 3.4 m; L29 sky terrace 4.4 m",
          "Plates: A 92×40, B 104×42, P 118×46 ft",
          f"Roof {g.ROOF:.0f} m above the quay"], MONO, 10.5, 16)
    o.append("</svg>")
    return "\n".join(o)


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.normpath(os.path.join(here, "..", "ground-floor-plan.svg"))
    open(out, "w").write(build())
    print("wrote", out, f"{W:.0f}x{H:.0f}")
