#!/usr/bin/env python3
"""Layout understanding: from a listing's photos to a room graph, so the camera moves follow real connections.

A layout json (see layouts/ridge-rd.layout.json) lists rooms, which photo is taken where and facing which way,
and the openings between rooms, each tagged seen / inferred / guess. Free, offline, no model calls.

    python3 layout.py check  layouts/ridge-rd.layout.json
    python3 layout.py plan   layouts/ridge-rd.layout.json [--order photo|best] [--json]
    python3 layout.py svg    layouts/ridge-rd.layout.json --out out/ridge-rd/layout/floorplan.svg
    python3 layout.py blockout layouts/ridge-rd.layout.json --photos ~/RealEstate/Inbox/ridge-rd --out out/ridge-rd/layout/blockout
    python3 layout.py infer-prompt                  # the prompt that makes a layout json from photos (a vision model call, costed, never run here)

`plan` sorts every neighbouring photo pair into: reframe (same room, a turn or pan), through (a real opening,
camera travels through it), or cut (the rooms do not touch, so a hard cut, never a transition the model has to
invent through a wall). Only `through` and `reframe` need a Kling clip.
"""
from __future__ import annotations

import argparse
import itertools
import json
import math
import pathlib
import shutil
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from transitions import KEEP, MOVES  # noqa: E402

CONF = {"seen": 3, "inferred": 2, "guess": 1}
OPEN_PHRASE = {"door": "doorway", "arch": "archway", "open": "open connection", "french-door": "French doors"}
MOVES = {**MOVES, "left": "The camera moves to the left, maintaining smooth motion and stable framing, seamless blend."}
CREDITS_PER_CLIP = 6.25
USD_PER_CREDIT = 0.049
OPEN_W = {"door": 2.2, "arch": 3.2, "open": 5.0, "french-door": 4.0}
SCHEMA = {
    "rooms[].kind": "hall|room|bath|outdoor|stairs",
    "photos[].facing": "compass degrees the camera looks toward (N=0, E=90, S=180, W=270) or null when unknown",
    "openings[].evidence": "seen|inferred|guess",
}


def load(path) -> dict:
    return json.loads(pathlib.Path(path).read_text())


def validate(L: dict) -> tuple[list[str], list[str]]:
    errs, warns = [], []
    rooms = {r["id"]: r for r in L.get("rooms", [])}
    if len(rooms) != len(L.get("rooms", [])):
        errs.append("duplicate room id")
    if L.get("entry") not in rooms:
        errs.append(f"entry {L.get('entry')!r} is not a room")
    files = [p["file"] for p in L.get("photos", [])]
    if len(set(files)) != len(files):
        errs.append("a photo is listed twice")
    for p in L.get("photos", []):
        if p["room"] not in rooms:
            errs.append(f"{p['file']}: room {p['room']!r} does not exist")
        if p.get("facing") is None:
            warns.append(f"{p['file']}: facing unknown, move direction falls back to forward")
    seen_ids = set()
    for o in L.get("openings", []):
        if o["id"] in seen_ids:
            errs.append(f"duplicate opening {o['id']}")
        seen_ids.add(o["id"])
        for end in ("a", "b"):
            if o[end] not in rooms:
                errs.append(f"opening {o['id']}: {end}={o[end]!r} is not a room")
        if o.get("evidence") not in CONF:
            errs.append(f"opening {o['id']}: evidence must be one of {sorted(CONF)}")
        if o.get("evidence") == "seen" and not o.get("seen_in"):
            errs.append(f"opening {o['id']}: evidence 'seen' needs seen_in")
        if o.get("evidence") == "guess":
            warns.append(f"opening {o['id']} is a guess: confirm with the agent before relying on it")
    ids = list(rooms)
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            ra, rb = rooms[a]["rect"], rooms[b]["rect"]
            ox = min(ra[0] + ra[2], rb[0] + rb[2]) - max(ra[0], rb[0])
            oy = min(ra[1] + ra[3], rb[1] + rb[3]) - max(ra[1], rb[1])
            if ox > 0.01 and oy > 0.01:
                warns.append(f"rooms {a} and {b} overlap on the plan")
    if not errs:
        reach = reachable(L, L["entry"])
        for r in ids:
            if r not in reach:
                warns.append(f"room {r} cannot be reached from the entry")
    return errs, warns


def adjacency(L: dict) -> dict:
    adj: dict[str, dict] = {r["id"]: {} for r in L["rooms"]}
    for o in L["openings"]:
        for x, y in ((o["a"], o["b"]), (o["b"], o["a"])):
            if y not in adj[x] or CONF[o["evidence"]] > CONF[adj[x][y]["evidence"]]:
                adj[x][y] = o
    return adj


def reachable(L: dict, start: str) -> set:
    adj, seen, stack = adjacency(L), {start}, [start]
    while stack:
        for n in adj[stack.pop()]:
            if n not in seen:
                seen.add(n)
                stack.append(n)
    return seen


def link(L: dict, a: str, b: str):
    """Direct opening, or one hop through a room that has no photo of its own (kitchen glimpsed in the background)."""
    adj = adjacency(L)
    rooms = {r["id"]: r for r in L["rooms"]}
    if b in adj[a]:
        return {"via": None, "opening": adj[a][b], "evidence": adj[a][b]["evidence"]}
    best = None
    for mid, o1 in adj[a].items():
        if rooms[mid].get("no_photo") and rooms[mid]["kind"] != "outdoor" and b in adj[mid]:
            o2 = adj[mid][b]
            ev = min((o1["evidence"], o2["evidence"]), key=CONF.get)
            if best is None or CONF[ev] > CONF[best["evidence"]]:
                best = {"via": mid, "opening": o1, "evidence": ev}
    return best


def center(r):
    x, y, w, h = r["rect"]
    return (x + w / 2, y + h / 2)


def bearing(dx, dy):
    return math.degrees(math.atan2(dx, dy)) % 360


def rel(target, facing):
    return (target - facing + 180) % 360 - 180


def direction(rel_deg):
    if abs(rel_deg) <= 35:
        return "forward"
    if abs(rel_deg) > 135:
        return "turn"
    return "right" if rel_deg > 0 else "left"


def classify(L: dict, pa: dict, pb: dict) -> dict:
    rooms = {r["id"]: r for r in L["rooms"]}
    out = {"from": pa["file"], "to": pb["file"], "from_room": pa["room"], "to_room": pb["room"]}
    if pa["room"] == pb["room"]:
        fa, fb = pa.get("facing"), pb.get("facing")
        if fa is None or fb is None:
            move = "turn"
        else:
            move = direction(rel(fb, fa)) if abs(rel(fb, fa)) > 35 else "forward"
        out.update(kind="reframe", move=move, evidence="n/a", clip=True,
                   note="same room from another angle: the model can only turn, pan or push in")
        out["prompt"] = MOVES[move] + KEEP
        return out
    lk = link(L, pa["room"], pb["room"])
    if lk is None:
        out.update(kind="cut", move=None, evidence="none", clip=False, prompt=None,
                   note=f"{rooms[pa['room']]['name']} and {rooms[pb['room']]['name']} do not touch on the plan; a clip would have to invent a way through a wall")
        return out
    o = lk["opening"]
    cx, cy = center(rooms[pa["room"]])
    ox, oy = o["at"]
    fac = pa.get("facing")
    move = "forward" if fac is None else direction(rel(bearing(ox - cx, oy - cy), fac))
    phrase = OPEN_PHRASE[o["kind"]]
    via = f" and on through {rooms[lk['via']]['name'].lower()}" if lk["via"] else ""
    out.update(kind="through", move=move, evidence=lk["evidence"], opening=o["id"], via=lk["via"], clip=True,
               note=f"real connection ({lk['evidence']}): {o['id']}{' via ' + lk['via'] if lk['via'] else ''}")
    out["prompt"] = (MOVES[move] + f" The camera passes through the {phrase}{via} into the {rooms[pb['room']]['name'].lower()}." + KEEP)
    return out


def photo_order(L: dict) -> list[str]:
    return [p["file"] for p in L["photos"]]


def best_order(L: dict) -> list[str]:
    """Order of photographed rooms with the fewest hard cuts; ties go to the listing's own photo order."""
    photos = L["photos"]
    rooms_in_order: list[str] = []
    for p in photos:
        if p["room"] not in rooms_in_order:
            rooms_in_order.append(p["room"])
    first = L["entry"]
    rest = [r for r in rooms_in_order if r != first]
    if len(rest) > 8:
        return photo_order(L)
    best = None
    for perm in itertools.permutations(rest):
        seq = [first, *perm]
        cuts = sum(1 for a, b in zip(seq, seq[1:]) if link(L, a, b) is None)
        weak = sum(1 for a, b in zip(seq, seq[1:]) if (lk := link(L, a, b)) and lk["evidence"] == "guess")
        seen = sum(1 for a, b in zip(seq, seq[1:]) if (lk := link(L, a, b)) and lk["evidence"] == "seen")
        disp = sum(abs(i - rooms_in_order.index(r)) for i, r in enumerate(seq))
        key = (cuts, weak, -seen, disp)
        if best is None or key < best[0]:
            best = (key, seq)
    by_room = {r: [p["file"] for p in photos if p["room"] == r] for r in rooms_in_order}
    return [f for r in best[1] for f in by_room[r]]


def plan(L: dict, order: str = "photo") -> dict:
    byfile = {p["file"]: p for p in L["photos"]}
    seq = photo_order(L) if order == "photo" else best_order(L)
    pairs = [classify(L, byfile[a], byfile[b]) for a, b in zip(seq, seq[1:])]
    clips = [p for p in pairs if p["clip"]]
    facts = L.get("facts", {})
    photographed = {p["room"] for p in L["photos"]}
    gaps = [r["name"] for r in L["rooms"] if r["id"] not in photographed and r["kind"] != "outdoor"]
    if facts.get("beds"):
        gaps.append(f"bedrooms and bathrooms: the listing has {facts['beds']} bed and {facts['baths']} bath, the photos show none of the bedrooms and one powder room")
    return {
        "listing": L["listing"], "order": seq, "pairs": pairs,
        "counts": {k: sum(1 for p in pairs if p["kind"] == k) for k in ("through", "reframe", "cut")},
        "kling_clips": len(clips), "credits": len(clips) * CREDITS_PER_CLIP,
        "usd": round(len(clips) * CREDITS_PER_CLIP * USD_PER_CREDIT, 2),
        "through_only_credits": sum(1 for p in pairs if p["kind"] == "through") * CREDITS_PER_CLIP,
        "weak_edges": [o["id"] for o in L["openings"] if o["evidence"] != "seen"],
        "photo_gaps": gaps,
    }


def cmd_plan(L, order, as_json):
    P = plan(L, order)
    if as_json:
        print(json.dumps(P, indent=1))
        return
    print(f"{L['listing']}: {len(P['order'])} photos, order = {order}")
    for i, p in enumerate(P["pairs"], 1):
        tag = {"through": "THROUGH", "reframe": "reframe", "cut": "CUT    "}[p["kind"]]
        mv = f" {p['move']}" if p["move"] else ""
        print(f"  {i:2d} {p['from']} -> {p['to']}  {tag}{mv:8s} {p['from_room']} -> {p['to_room']}  [{p['evidence']}]")
    c = P["counts"]
    print(f"\n{c['through']} through-opening moves, {c['reframe']} same-room reframes, {c['cut']} hard cuts.")
    print(f"Kling clips needed: {P['kling_clips']} = {P['credits']} credits, about ${P['usd']} at ${USD_PER_CREDIT}/credit "
          f"(through-only: {P['through_only_credits']} credits). Free quote only; nothing is bought.")
    print("Weak edges (confirm with the agent):", ", ".join(P["weak_edges"]) or "none")
    print("Photos to ask the agent for:")
    for g in P["photo_gaps"]:
        print("  -", g)


# ---------- floor plan ----------

KIND_FILL = {"outdoor": "#dfeedd", "hall": "#f3ead7", "room": "#f6f6f2", "bath": "#e3eef5", "stairs": "#eee"}
EV_COLOR = {"seen": "#1b7f3b", "inferred": "#c98a00", "guess": "#c0392b"}


def svg(L: dict, P: dict) -> str:
    S = 18
    pad = 30
    xs = [r["rect"][0] for r in L["rooms"]] + [r["rect"][0] + r["rect"][2] for r in L["rooms"]]
    ys = [r["rect"][1] for r in L["rooms"]] + [r["rect"][1] + r["rect"][3] for r in L["rooms"]]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    W, H = max((x1 - x0) * S + 2 * pad, 780), (y1 - y0) * S + 2 * pad + 70

    def X(x): return pad + (x - x0) * S
    def Y(y): return pad + (y1 - y) * S
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.0f} {H:.0f}" width="{W:.0f}" height="{H:.0f}" font-family="Helvetica,Arial,sans-serif">',
           f'<rect width="100%" height="100%" fill="#fff"/>']
    for r in L["rooms"]:
        x, y, w, h = r["rect"]
        dash = ' stroke-dasharray="5 4"' if r.get("no_photo") else ""
        out.append(f'<rect x="{X(x):.1f}" y="{Y(y + h):.1f}" width="{w * S}" height="{h * S}" fill="{KIND_FILL.get(r["kind"], "#fff")}" stroke="#444" stroke-width="2"{dash}/>')
        label = r["name"] + (" (no photo)" if r.get("no_photo") else "")
        out.append(f'<text x="{X(x + w / 2):.1f}" y="{Y(y + h / 2) + 4:.1f}" font-size="11" text-anchor="middle" fill="#222">{label}</text>')
    for o in L["openings"]:
        ox, oy = o["at"]
        out.append(f'<circle cx="{X(ox):.1f}" cy="{Y(oy):.1f}" r="6" fill="{EV_COLOR[o["evidence"]]}" stroke="#fff" stroke-width="1.5"><title>{o["id"]} ({o["kind"]}, {o["evidence"]})</title></circle>')
    pos = {p["file"]: p for p in L["photos"]}
    for i, f in enumerate(P["order"], 1):
        p = pos[f]
        px, py = p["at"]
        if p.get("facing") is not None:
            a = math.radians(p["facing"])
            tx, ty = px + 2.2 * math.sin(a), py + 2.2 * math.cos(a)
            out.append(f'<line x1="{X(px):.1f}" y1="{Y(py):.1f}" x2="{X(tx):.1f}" y2="{Y(ty):.1f}" stroke="#1d4ed8" stroke-width="2"/>')
        out.append(f'<circle cx="{X(px):.1f}" cy="{Y(py):.1f}" r="9" fill="#1d4ed8"/><text x="{X(px):.1f}" y="{Y(py) + 3.5:.1f}" font-size="10" text-anchor="middle" fill="#fff">{f.split("-")[1].split(".")[0].lstrip("0")}</text>')
    byf = {p["file"]: p for p in L["photos"]}
    for pr in P["pairs"]:
        a, b = byf[pr["from"]]["at"], byf[pr["to"]]["at"]
        col = {"through": "#1b7f3b", "reframe": "#777", "cut": "#c0392b"}[pr["kind"]]
        dash = "6 4" if pr["kind"] == "cut" else ""
        out.append(f'<line x1="{X(a[0]):.1f}" y1="{Y(a[1]):.1f}" x2="{X(b[0]):.1f}" y2="{Y(b[1]):.1f}" stroke="{col}" stroke-width="1.5" stroke-dasharray="{dash}" opacity="0.8"/>')
    ly = H - 58
    out.append(f'<text x="{pad}" y="{ly}" font-size="12" font-weight="bold">{L["listing"]}: schematic floor plan inferred from the photos (not to scale, not a measurement)</text>')
    items = [("#1b7f3b", "opening seen in a photo"), ("#c98a00", "inferred"), ("#c0392b", "guess"), ("#1d4ed8", "photo (number = walk order, line = facing)")]
    lx = pad
    for col, t in items:
        out.append(f'<circle cx="{lx + 5}" cy="{ly + 18}" r="5" fill="{col}"/><text x="{lx + 14}" y="{ly + 22}" font-size="11">{t}</text>')
        lx += 14 + len(t) * 6 + 18
    out.append(f'<text x="{pad}" y="{ly + 40}" font-size="11" fill="#444">route: green line = through an opening, grey = same room, red dashed = hard cut. dashed room = no photo of its own. north is up.</text>')
    out.append("</svg>")
    return "\n".join(out)


# ---------- 3D blockout (three.js) ----------

def wall_segments(L: dict) -> list[dict]:
    segs = []
    for r in L["rooms"]:
        if r["kind"] == "outdoor":
            continue
        x, y, w, h = r["rect"]
        sides = [((x, y), (x + w, y)), ((x + w, y), (x + w, y + h)), ((x + w, y + h), (x, y + h)), ((x, y + h), (x, y))]
        for (ax, ay), (bx, by) in sides:
            horiz = ay == by
            cuts = []
            for o in L["openings"]:
                if r["id"] not in (o["a"], o["b"]):
                    continue
                ox, oy = o["at"]
                if horiz and abs(oy - ay) < 0.6 and min(ax, bx) <= ox <= max(ax, bx):
                    cuts.append((ox - OPEN_W[o["kind"]] / 2, ox + OPEN_W[o["kind"]] / 2))
                if not horiz and abs(ox - ax) < 0.6 and min(ay, by) <= oy <= max(ay, by):
                    cuts.append((oy - OPEN_W[o["kind"]] / 2, oy + OPEN_W[o["kind"]] / 2))
            lo, hi = (min(ax, bx), max(ax, bx)) if horiz else (min(ay, by), max(ay, by))
            cur = lo
            for c0, c1 in sorted(cuts):
                if c0 > cur:
                    segs.append({"h": horiz, "fixed": ay if horiz else ax, "a": cur, "b": c0})
                cur = max(cur, c1)
            if cur < hi:
                segs.append({"h": horiz, "fixed": ay if horiz else ax, "a": cur, "b": hi})
    return segs


def blockout(L: dict, P: dict, photos_dir: pathlib.Path | None, out: pathlib.Path):
    out.mkdir(parents=True, exist_ok=True)
    node = pathlib.Path(__file__).resolve().parents[2] / "node_modules/three/build"
    for f in ("three.module.min.js", "three.core.min.js"):
        if (node / f).exists():
            shutil.copy(node / f, out / f)
    (out / "photos").mkdir(exist_ok=True)
    if photos_dir:
        for p in L["photos"]:
            src = pathlib.Path(photos_dir).expanduser() / p["file"]
            if src.exists():
                shutil.copy(src, out / "photos" / p["file"])
    byf = {p["file"]: p for p in L["photos"]}
    rooms = {r["id"]: r for r in L["rooms"]}
    route = []
    for pr in P["pairs"]:
        a, b = byf[pr["from"]], byf[pr["to"]]
        route.append({"from": pr["from"], "to": pr["to"], "kind": pr["kind"],
                      "via": [o["at"] for o in L["openings"] if o["id"] == pr.get("opening")]})
    data = {"listing": L["listing"], "rooms": L["rooms"], "walls": wall_segments(L), "photos": L["photos"],
            "openings": L["openings"], "order": P["order"], "route": route,
            "names": {k: v["name"] for k, v in rooms.items()}}
    (out / "scene.json").write_text(json.dumps(data))
    (out / "index.html").write_text(BLOCKOUT_HTML)
    return out


BLOCKOUT_HTML = """<!doctype html><meta charset=utf-8><title>Layout blockout</title>
<style>html,body{margin:0;height:100%;background:#10131a;color:#e8ecf3;font:13px Helvetica,Arial,sans-serif}
#hud{position:fixed;left:12px;top:10px;max-width:420px;line-height:1.45}button{font:inherit;padding:5px 10px;margin-right:6px}
#cap{position:fixed;left:12px;bottom:12px;font-size:15px}</style>
<div id=hud><b id=title></b><br>Schematic blockout, not to scale, inferred from photos. Drag = orbit, wheel = zoom.<br>
<button id=fly>Fly the walk</button><button id=top>Top view</button></div><div id=cap></div>
<script type=importmap>{"imports":{"three":"./three.module.min.js"}}</script>
<script type=module>
import * as T from 'three'
const D = await (await fetch('scene.json')).json()
document.getElementById('title').textContent = D.listing
const cap = document.getElementById('cap')
const scene = new T.Scene(); scene.background = new T.Color(0x10131a)
const ren = new T.WebGLRenderer({antialias:true}); ren.setSize(innerWidth, innerHeight); document.body.prepend(ren.domElement)
const cam = new T.PerspectiveCamera(55, innerWidth/innerHeight, .1, 500)
scene.add(new T.HemisphereLight(0xffffff, 0x445566, 1.6)); const sun = new T.DirectionalLight(0xffffff, 1.2); sun.position.set(20,40,10); scene.add(sun)
const FILL = {outdoor:0x3d5a3a, hall:0xd9c9a3, room:0xd8d8d0, bath:0xbcd3e3, stairs:0xcccccc}
const P = (x,y,z=0) => new T.Vector3(x, z, -y)      // plan x east, y north -> three x, -z
for (const r of D.rooms) { const [x,y,w,h] = r.rect
  const m = new T.Mesh(new T.BoxGeometry(w, .2, h), new T.MeshStandardMaterial({color: FILL[r.kind] ?? 0xdddddd, transparent: !!r.no_photo, opacity: r.no_photo ? .55 : 1}))
  m.position.copy(P(x+w/2, y+h/2, -.1)); scene.add(m) }
const H = 2.6
for (const s of D.walls) { const len = s.b - s.a, mid = (s.a + s.b)/2
  const m = new T.Mesh(new T.BoxGeometry(s.h ? len : .25, H, s.h ? .25 : len), new T.MeshStandardMaterial({color: 0xf2f2ee, transparent:true, opacity:.55}))
  m.position.copy(s.h ? P(mid, s.fixed, H/2) : P(s.fixed, mid, H/2)); scene.add(m) }
const EV = {seen:0x1b7f3b, inferred:0xc98a00, guess:0xc0392b}
for (const o of D.openings) { const m = new T.Mesh(new T.SphereGeometry(.5, 12, 12), new T.MeshBasicMaterial({color: EV[o.evidence]})); m.position.copy(P(o.at[0], o.at[1], 1)); scene.add(m) }
const loader = new T.TextureLoader(); const mark = {}
D.photos.forEach((p) => { const pos = P(p.at[0], p.at[1], 1.6); mark[p.file] = {p, pos}
  const cone = new T.Mesh(new T.ConeGeometry(.45, 1.1, 10), new T.MeshBasicMaterial({color: 0x3b82f6})); cone.position.copy(pos)
  if (p.facing != null) { const a = p.facing * Math.PI/180, d = new T.Vector3(Math.sin(a), 0, -Math.cos(a)); cone.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d); cone.position.add(d.clone().multiplyScalar(.5)) }
  scene.add(cone)
  const tex = loader.load('photos/' + p.file, undefined, undefined, () => {})
  const pl = new T.Mesh(new T.PlaneGeometry(3.2, 2.1), new T.MeshBasicMaterial({map: tex, side: T.DoubleSide})); pl.position.copy(pos).add(new T.Vector3(0, 2.4, 0)); pl.userData.look = true; scene.add(pl) })
let yaw = .6, pitch = .9, dist = 70, target = P(20, 14), drag = false, flying = null
addEventListener('pointerdown', () => drag = true); addEventListener('pointerup', () => drag = false)
addEventListener('pointermove', e => { if (!drag || flying) return; yaw -= e.movementX * .005; pitch = Math.min(1.5, Math.max(.15, pitch + e.movementY * .005)) })
addEventListener('wheel', e => { dist = Math.min(150, Math.max(8, dist * (1 + e.deltaY * .001))) })
document.getElementById('top').onclick = () => { flying = null; pitch = 1.5; dist = 75; cap.textContent = '' }
// the walk: along the route, through the opening points; a cut jumps
const stops = []
D.route.forEach((r, i) => { const a = mark[r.from].pos, b = mark[r.to].pos
  if (i === 0) stops.push({pos: a.clone(), look: a.clone().add(dir(mark[r.from].p)), label: r.from})
  if (r.kind === 'cut') { stops.push({cut: true, pos: b.clone(), look: b.clone().add(dir(mark[r.to].p)), label: r.to + '  (hard cut)'}); return }
  for (const v of r.via) stops.push({pos: P(v[0], v[1], 1.6), look: b.clone(), label: r.from + ' > ' + r.to + ' through opening'})
  stops.push({pos: b.clone(), look: b.clone().add(dir(mark[r.to].p)), label: r.to}) })
function dir(p) { const a = (p.facing ?? 0) * Math.PI/180; return new T.Vector3(Math.sin(a), 0, -Math.cos(a)).multiplyScalar(6) }
document.getElementById('fly').onclick = () => { flying = {i: 0, t: 0, from: null} }
const look = new T.Vector3()
function tick(dt) {
  if (flying) { const s = stops[flying.i + 1]; const cur = flying.i === 0 && !flying.from ? stops[0] : stops[flying.i]
    if (!s) { flying = null; return }
    if (s.cut) { flying.i++; flying.t = 0; cam.position.copy(s.pos); look.copy(s.look); cap.textContent = s.label; return }
    flying.t += dt / 1.8; const k = Math.min(1, flying.t)
    cam.position.lerpVectors(cur.pos, s.pos, k); look.lerpVectors(cur.look, s.look, k); cap.textContent = s.label
    if (k >= 1) { flying.i++; flying.t = 0; flying.from = true } ; cam.lookAt(look); return }
  cam.position.set(target.x + dist*Math.cos(pitch)*Math.sin(yaw), target.y + dist*Math.sin(pitch), target.z + dist*Math.cos(pitch)*Math.cos(yaw)); cam.lookAt(target) }
let last = performance.now()
ren.setAnimationLoop((now) => { tick((now - last)/1000); last = now
  scene.traverse(o => { if (o.userData.look) o.lookAt(cam.position) }); ren.render(scene, cam) })
addEventListener('resize', () => { ren.setSize(innerWidth, innerHeight); cam.aspect = innerWidth/innerHeight; cam.updateProjectionMatrix() })
window.__ready = true
</script>
"""


INFER_PROMPT = """You are given all the photos of one real estate listing, in the agent's order, plus the listing facts. Do not invent. Produce ONE json
object in the layout schema (see layouts/ridge-rd.layout.json) describing the property as the photos show it:
- rooms: one per distinct room or outdoor area, including rooms that appear only in the background of another photo (mark those "no_photo": true).
  Photos of the same room from different angles belong to ONE room (decide by furniture, windows, finishes). kind = hall|room|bath|outdoor|stairs.
  rect = a schematic [x,y,w,h] on an invented grid, north up; it must not imply real dimensions.
- photos: for each file, its room, a schematic position "at", and "facing" in compass degrees (N=0,E=90,S=180,W=270) or null if you cannot tell.
- openings: every door, arch, open connection or French door between two rooms, with "at" on the shared wall and evidence:
  "seen" (list the photo ids that show it), "inferred" (say why), or "guess" (nothing shows it). Never mark an opening "seen" unless a photo shows it.
- Anything you are unsure of goes in "note". Prefer fewer, honest openings over a fully connected plan.
Return only the json."""


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["check", "plan", "svg", "blockout", "infer-prompt"])
    ap.add_argument("layout", nargs="?")
    ap.add_argument("--order", choices=["photo", "best"], default="photo")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--out")
    ap.add_argument("--photos")
    a = ap.parse_args(argv)
    if a.cmd == "infer-prompt":
        print(INFER_PROMPT)
        return 0
    if not a.layout:
        ap.error("layout json required")
    L = load(a.layout)
    errs, warns = validate(L)
    if a.cmd == "check" or errs:
        for e in errs:
            print("ERROR", e)
        for w in warns:
            print("warn ", w)
        if a.cmd == "check":
            print(f"{len(L['rooms'])} rooms, {len(L['photos'])} photos, {len(L['openings'])} openings: {'INVALID' if errs else 'ok'}")
        if errs:
            return 1
        return 0
    if a.cmd == "plan":
        cmd_plan(L, a.order, a.json)
    elif a.cmd == "svg":
        out = pathlib.Path(a.out or "floorplan.svg")
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(svg(L, plan(L, a.order)))
        print(out)
    elif a.cmd == "blockout":
        out = blockout(L, plan(L, a.order), pathlib.Path(a.photos) if a.photos else None, pathlib.Path(a.out or "blockout"))
        print(f"{out}/index.html  (serve it: cd {out} && python3 -m http.server 8765, then open http://localhost:8765/)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
